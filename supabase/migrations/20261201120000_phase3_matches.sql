create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in (
    'claim_approved', 'claim_rejected', 'possible_match', 'pickup_reminder', 'item_returned'
  )),
  item_id bigint references public.items (id) on delete cascade,
  claim_id bigint references public.claims (id) on delete cascade,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_id_idx on public.notifications (user_id);
create index notifications_item_id_idx on public.notifications (item_id);
create index notifications_claim_id_idx on public.notifications (claim_id);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;

create policy notifications_read on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy notifications_update on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.notifications from anon, authenticated;
grant select, update on public.notifications to authenticated;

create or replace function private.keep_notification_body()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.user_id := old.user_id;
  new.kind := old.kind;
  new.item_id := old.item_id;
  new.claim_id := old.claim_id;
  new.body := old.body;
  new.created_at := old.created_at;
  return new;
end;
$$;

revoke all on function private.keep_notification_body() from public, anon, authenticated;

create trigger keep_notification_body
  before update on public.notifications
  for each row execute function private.keep_notification_body();

create table public.pickup_bookings (
  id bigint generated always as identity primary key,
  claim_id bigint not null unique references public.claims (id) on delete cascade,
  item_id bigint not null references public.items (id) on delete cascade,
  office_id bigint not null references public.drop_off_points (id),
  user_id uuid not null references public.profiles (id) on delete cascade,
  starts_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index pickup_bookings_item_id_idx on public.pickup_bookings (item_id);
create index pickup_bookings_office_id_idx on public.pickup_bookings (office_id);
create index pickup_bookings_user_id_idx on public.pickup_bookings (user_id);
create index pickup_bookings_starts_at_idx on public.pickup_bookings (starts_at);

alter table public.pickup_bookings enable row level security;

create policy pickup_bookings_read on public.pickup_bookings
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.is_admin())
  );

create policy pickup_bookings_insert on public.pickup_bookings
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.claims c
      join public.items i on i.id = c.item_id
      where c.id = claim_id
        and c.user_id = (select auth.uid())
        and c.status = 'approved'
        and i.id = item_id
        and i.drop_off_id = office_id
    )
  );

create policy pickup_bookings_update on public.pickup_bookings
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.claims c
      join public.items i on i.id = c.item_id
      where c.id = claim_id
        and c.user_id = (select auth.uid())
        and c.status = 'approved'
        and i.id = item_id
        and i.drop_off_id = office_id
    )
  );

revoke all on public.pickup_bookings from anon, authenticated;
grant select, insert, update on public.pickup_bookings to authenticated;
grant usage, select on sequence public.pickup_bookings_id_seq to authenticated;

create or replace function private.distance_m(
  lat1 double precision,
  lng1 double precision,
  lat2 double precision,
  lng2 double precision
)
returns double precision
language sql
immutable
set search_path = ''
as $$
  select 6371000 * 2 * asin(least(1::double precision, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  )));
$$;

revoke all on function private.distance_m(double precision, double precision, double precision, double precision)
  from public, anon, authenticated;

create or replace function private.match_ids(p_item_id bigint)
returns setof bigint
language sql
stable
security definer
set search_path = ''
as $$
  select other.id
  from public.items source
  join public.items other
    on other.id <> source.id
   and other.category_id = source.category_id
   and other.kind <> source.kind
   and other.status = 'open'
   and abs(other.happened_on - source.happened_on) <= 14
  join public.places source_place on source_place.id = source.place_id
  join public.places other_place on other_place.id = other.place_id
  where source.id = p_item_id
    and (
      source.place_id = other.place_id
      or source_place.name = 'Other'
      or other_place.name = 'Other'
      or (
        source_place.latitude is not null
        and source_place.longitude is not null
        and other_place.latitude is not null
        and other_place.longitude is not null
        and private.distance_m(
          source_place.latitude,
          source_place.longitude,
          other_place.latitude,
          other_place.longitude
        ) <= 300
      )
    );
$$;

revoke all on function private.match_ids(bigint) from public, anon, authenticated;

create or replace function public.matching_item_ids(p_item_id bigint)
returns setof bigint
language sql
stable
security definer
set search_path = ''
as $$
  select private.match_ids(p_item_id)
  where exists (
    select 1 from public.items where id = p_item_id
  );
$$;

revoke all on function public.matching_item_ids(bigint) from public;
grant execute on function public.matching_item_ids(bigint) to anon, authenticated;

create or replace function private.notify_found_matches()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  match_row record;
begin
  if new.kind <> 'found' or new.status <> 'open' then
    return new;
  end if;

  for match_row in
    select i.id, i.posted_by
    from public.items i
    where i.id in (select private.match_ids(new.id))
      and i.posted_by is not null
      and (new.posted_by is null or i.posted_by <> new.posted_by)
  loop
    insert into public.notifications (user_id, kind, item_id, body)
    values (
      match_row.posted_by,
      'possible_match',
      new.id,
      'A found item may match your lost report.'
    );
  end loop;
  return new;
end;
$$;

revoke all on function private.notify_found_matches() from public, anon, authenticated;

create trigger notify_found_matches
  after insert on public.items
  for each row execute function private.notify_found_matches();

create or replace function private.within_office_hours(p_office_id bigint, p_starts timestamptz)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  local_ts timestamp := p_starts at time zone 'Asia/Taipei';
  dow integer := extract(dow from local_ts)::integer;
  tod time := local_ts::time;
  slot jsonb;
begin
  for slot in
    select value
    from public.drop_off_points office
    cross join lateral jsonb_array_elements(office.hours_weekly) as value
    where office.id = p_office_id
  loop
    if (slot -> 'days') @> jsonb_build_array(dow)
      and tod >= (slot ->> 'open')::time
      and tod < (slot ->> 'close')::time
    then
      return true;
    end if;
  end loop;
  return false;
end;
$$;

revoke all on function private.within_office_hours(bigint, timestamptz) from public, anon, authenticated;

create or replace function private.check_pickup_booking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.within_office_hours(new.office_id, new.starts_at) then
    raise exception 'pick a time during opening hours';
  end if;
  if new.starts_at < now() then
    raise exception 'pick a time that has not already passed';
  end if;
  return new;
end;
$$;

revoke all on function private.check_pickup_booking() from public, anon, authenticated;

create trigger check_pickup_booking
  before insert or update on public.pickup_bookings
  for each row execute function private.check_pickup_booking();

create or replace function private.remind_pickup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (user_id, kind, item_id, claim_id, body)
  values (
    new.user_id,
    'pickup_reminder',
    new.item_id,
    new.claim_id,
    'Pick-up booked for ' || to_char(new.starts_at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI')
  );
  return new;
end;
$$;

revoke all on function private.remind_pickup() from public, anon, authenticated;

create trigger remind_pickup
  after insert on public.pickup_bookings
  for each row execute function private.remind_pickup();

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
