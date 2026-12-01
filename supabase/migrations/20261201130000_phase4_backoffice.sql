alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('member', 'desk', 'admin', 'super_admin'));

alter table public.profiles
  add column desk_office_id bigint references public.drop_off_points (id);

create index profiles_desk_office_id_idx on public.profiles (desk_office_id);

create or replace function private.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  if not private.is_super_admin() then
    new.role := old.role;
    new.desk_office_id := old.desk_office_id;
    new.staff_application_status := old.staff_application_status;
    new.staff_application_office_id := old.staff_application_office_id;
  end if;
  if not private.is_admin() then
    new.email := old.email;
    new.id := old.id;
  end if;
  return new;
end;
$$;

update public.profiles
set role = 'super_admin'
where lower(email) = 'jithinmathewpalackal@gmail.com';

alter table public.items add column returned_at timestamptz;
alter table public.items add column archived_at timestamptz;
create index items_archived_at_idx on public.items (archived_at);
create index items_returned_at_idx on public.items (returned_at);

update public.items as item
set returned_at = claim.reviewed_at
from public.claims as claim
where claim.item_id = item.id
  and claim.status = 'collected'
  and item.status = 'returned'
  and item.returned_at is null;

alter table public.claims add column review_note text;

create table public.activity_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id bigint,
  office_id bigint references public.drop_off_points (id),
  summary text not null,
  created_at timestamptz not null default now()
);

create index activity_log_actor_id_idx on public.activity_log (actor_id);
create index activity_log_office_id_idx on public.activity_log (office_id);
create index activity_log_created_at_idx on public.activity_log (created_at desc);

alter table public.activity_log enable row level security;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role in ('admin', 'super_admin')
  );
$$;

create or replace function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'super_admin'
  );
$$;

revoke all on function private.is_super_admin() from public, anon;
grant execute on function private.is_super_admin() to authenticated;

create or replace function private.my_desk_office()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select desk_office_id
  from public.profiles
  where id = (select auth.uid())
    and role = 'desk';
$$;

revoke all on function private.my_desk_office() from public, anon;
grant execute on function private.my_desk_office() to authenticated;

create or replace function private.can_manage_item(p_item_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin()
    or exists (
      select 1
      from public.items
      where id = p_item_id
        and drop_off_id is not null
        and drop_off_id = private.my_desk_office()
    );
$$;

revoke all on function private.can_manage_item(bigint) from public, anon, authenticated;

create or replace function private.log_activity(
  p_action text,
  p_entity text,
  p_entity_id bigint,
  p_summary text,
  p_office_id bigint
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.activity_log (actor_id, action, entity, entity_id, office_id, summary)
  values ((select auth.uid()), p_action, p_entity, p_entity_id, p_office_id, p_summary);
$$;

revoke all on function private.log_activity(text, text, bigint, text, bigint) from public, anon, authenticated;

create policy activity_log_read on public.activity_log
  for select to authenticated
  using (
    (select private.is_admin())
    or office_id = (select private.my_desk_office())
  );

revoke all on public.activity_log from anon, authenticated;
grant select on public.activity_log to authenticated;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  kind text := coalesce(new.raw_user_meta_data ->> 'account_kind', 'student');
  office_text text := new.raw_user_meta_data ->> 'desk_office_id';
  office_id bigint := null;
begin
  if kind <> 'staff' then
    kind := 'student';
  end if;
  if office_text ~ '^[0-9]+$' then
    office_id := office_text::bigint;
    if not exists (select 1 from public.drop_off_points where id = office_id) then
      office_id := null;
    end if;
  end if;

  insert into public.profiles (
    id, name, email, role, account_kind,
    staff_application_status, staff_application_office_id
  )
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'name'), ''), 'Student'),
    coalesce(new.email, ''),
    case
      when lower(new.email) = 'jithinmathewpalackal@gmail.com' then 'super_admin'
      else 'member'
    end,
    kind,
    case when office_id is not null then 'pending' else 'none' end,
    office_id
  );
  return new;
end;
$$;

drop policy items_read on public.items;

create policy items_read on public.items
  for select to anon, authenticated
  using (
    archived_at is null
    or (select private.is_admin())
    or posted_by = (select auth.uid())
    or (
      drop_off_id is not null
      and drop_off_id = (select private.my_desk_office())
    )
  );

create policy items_update_desk on public.items
  for update to authenticated
  using (
    drop_off_id is not null
    and drop_off_id = (select private.my_desk_office())
  )
  with check (
    drop_off_id is not null
    and drop_off_id = (select private.my_desk_office())
  );

create policy items_delete_desk on public.items
  for delete to authenticated
  using (
    drop_off_id is not null
    and drop_off_id = (select private.my_desk_office())
  );

drop policy claims_read on public.claims;

create policy claims_read on public.claims
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.is_admin())
    or exists (
      select 1
      from public.items
      where items.id = claims.item_id
        and items.drop_off_id = (select private.my_desk_office())
    )
  );

drop policy pickup_bookings_read on public.pickup_bookings;

create policy pickup_bookings_read on public.pickup_bookings
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.is_admin())
    or office_id = (select private.my_desk_office())
  );

drop policy item_photos_read on public.item_photos;

create policy item_photos_read on public.item_photos
  for select to anon, authenticated
  using (
    (select private.is_admin())
    or exists (
      select 1
      from public.items
      where items.id = item_photos.item_id
        and items.drop_off_id = (select private.my_desk_office())
    )
    or (
      position('/id/' in photo_path) = 0
      and not exists (
        select 1
        from public.items i
        join public.categories c on c.id = i.category_id
        where i.id = item_photos.item_id
          and c.slug = 'id_cards'
      )
    )
  );

create policy categories_write on public.categories
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy places_write on public.places
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy drop_off_write on public.drop_off_points
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy notices_write on public.notices
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

grant insert, update, delete on public.categories to authenticated;
grant insert, update, delete on public.places to authenticated;
grant insert, update, delete on public.drop_off_points to authenticated;
grant insert, update, delete on public.notices to authenticated;
grant usage, select on sequence public.notices_id_seq to authenticated;

create policy item_photos_desk_storage_read
  on storage.objects
  for select to authenticated
  using (
    bucket_id = 'item-photos'
    and exists (
      select 1
      from public.items i
      where i.drop_off_id = (select private.my_desk_office())
        and (
          i.photo_path = storage.objects.name
          or exists (
            select 1
            from public.item_photos p
            where p.item_id = i.id
              and p.photo_path = storage.objects.name
          )
        )
    )
  );

create or replace function public.board_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'waiting', (
      select count(*)::integer
      from public.items
      where kind = 'found'
        and status = 'open'
        and archived_at is null
    ),
    'returned_this_month', (
      select count(*)::integer
      from public.items
      where status = 'returned'
        and returned_at >= (date_trunc('month', now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei')
    ),
    'avg_days_to_return', (
      select round(avg((returned_at at time zone 'Asia/Taipei')::date - happened_on))::integer
      from public.items
      where status = 'returned'
        and returned_at is not null
    ),
    'offices', (select count(*)::integer from public.drop_off_points)
  );
$$;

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
   and other.archived_at is null
   and abs(other.happened_on - source.happened_on) <= 14
  join public.places source_place on source_place.id = source.place_id
  join public.places other_place on other_place.id = other.place_id
  where source.id = p_item_id
    and source.archived_at is null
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

drop function if exists public.approve_claim(bigint);
drop function if exists public.reject_claim(bigint);

create or replace function public.approve_claim(p_claim_id bigint, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_item_id bigint;
  target_status text;
  target_user uuid;
  office_id bigint;
  rejected_user uuid;
begin
  select item_id, status, user_id
    into target_item_id, target_status, target_user
  from public.claims
  where id = p_claim_id
  for update;

  if target_item_id is null then
    raise exception 'claim not found';
  end if;
  if not private.can_manage_item(target_item_id) then
    raise exception 'not allowed';
  end if;
  if target_status <> 'pending' then
    raise exception 'claim is not pending';
  end if;

  select drop_off_id into office_id from public.items where id = target_item_id for update;

  for rejected_user in
    select user_id
    from public.claims
    where item_id = target_item_id
      and status = 'pending'
      and id <> p_claim_id
  loop
    update public.claims
      set status = 'rejected',
          reviewed_by = (select auth.uid()),
          reviewed_at = now()
    where item_id = target_item_id
      and user_id = rejected_user
      and status = 'pending'
      and id <> p_claim_id;

    insert into public.notifications (user_id, kind, item_id, body)
    values (rejected_user, 'claim_rejected', target_item_id, 'Another claim was approved for this item.');
  end loop;

  update public.claims
    set status = 'approved',
        review_note = nullif(btrim(p_note), ''),
        reviewed_by = (select auth.uid()),
        reviewed_at = now()
  where id = p_claim_id;

  update public.items set status = 'claimed' where id = target_item_id;

  insert into public.notifications (user_id, kind, item_id, claim_id, body)
  values (
    target_user,
    'claim_approved',
    target_item_id,
    p_claim_id,
    coalesce(nullif(btrim(p_note), ''), 'Your claim was approved. Book a pick-up time.')
  );

  perform private.log_activity('approved', 'claim', p_claim_id, 'Approved a claim', office_id);
end;
$$;

create or replace function public.reject_claim(p_claim_id bigint, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_item_id bigint;
  target_user uuid;
  office_id bigint;
  updated_count integer;
begin
  select item_id, user_id
    into target_item_id, target_user
  from public.claims
  where id = p_claim_id
    and status = 'pending';

  if target_item_id is null then
    raise exception 'claim is not pending';
  end if;
  if not private.can_manage_item(target_item_id) then
    raise exception 'not allowed';
  end if;

  select drop_off_id into office_id from public.items where id = target_item_id;

  update public.claims
    set status = 'rejected',
        review_note = nullif(btrim(p_note), ''),
        reviewed_by = (select auth.uid()),
        reviewed_at = now()
  where id = p_claim_id
    and status = 'pending';

  get diagnostics updated_count = row_count;
  if updated_count = 0 then
    raise exception 'claim is not pending';
  end if;

  insert into public.notifications (user_id, kind, item_id, claim_id, body)
  values (
    target_user,
    'claim_rejected',
    target_item_id,
    p_claim_id,
    coalesce(nullif(btrim(p_note), ''), 'Your claim was not approved.')
  );

  perform private.log_activity('rejected', 'claim', p_claim_id, 'Rejected a claim', office_id);
end;
$$;

create or replace function public.mark_returned(p_item_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_count integer;
  office_id bigint;
  claimer uuid;
  poster uuid;
begin
  if not private.can_manage_item(p_item_id) then
    raise exception 'not allowed';
  end if;

  select drop_off_id, posted_by into office_id, poster
  from public.items
  where id = p_item_id
  for update;

  update public.items
    set status = 'returned',
        returned_at = now()
  where id = p_item_id
    and status in ('open', 'claimed');

  get diagnostics updated_count = row_count;
  if updated_count = 0 then
    raise exception 'item cannot be marked returned';
  end if;

  update public.claims
    set status = 'collected',
        reviewed_by = coalesce(reviewed_by, (select auth.uid())),
        reviewed_at = coalesce(reviewed_at, now())
  where item_id = p_item_id
    and status = 'approved'
  returning user_id into claimer;

  if claimer is not null then
    insert into public.notifications (user_id, kind, item_id, body)
    values (claimer, 'item_returned', p_item_id, 'The item was marked returned.');
  end if;
  if poster is not null and poster is distinct from claimer then
    insert into public.notifications (user_id, kind, item_id, body)
    values (poster, 'item_returned', p_item_id, 'The item you posted was marked returned.');
  end if;

  perform private.log_activity('returned', 'item', p_item_id, 'Marked an item returned', office_id);
end;
$$;

revoke all on function public.approve_claim(bigint, text) from public, anon;
revoke all on function public.reject_claim(bigint, text) from public, anon;
grant execute on function public.approve_claim(bigint, text) to authenticated;
grant execute on function public.reject_claim(bigint, text) to authenticated;

create or replace function public.archive_unclaimed(p_days integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_count integer;
begin
  if not private.is_admin() then
    raise exception 'not allowed';
  end if;
  if p_days is null or p_days < 1 then
    raise exception 'days must be at least 1';
  end if;

  update public.items
    set archived_at = now()
  where kind = 'found'
    and status = 'open'
    and archived_at is null
    and created_at < now() - make_interval(days => p_days)
    and not exists (
      select 1
      from public.claims
      where claims.item_id = items.id
        and claims.status in ('pending', 'approved')
    );

  get diagnostics updated_count = row_count;
  perform private.log_activity(
    'archived',
    'item',
    null,
    'Archived ' || updated_count || ' unclaimed items older than ' || p_days || ' days',
    null
  );
  return updated_count;
end;
$$;

revoke all on function public.archive_unclaimed(integer) from public, anon;
grant execute on function public.archive_unclaimed(integer) to authenticated;

create or replace function public.set_user_role(
  p_user_id uuid,
  p_role text,
  p_office_id bigint default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_super_admin() then
    raise exception 'not allowed';
  end if;
  if p_role not in ('member', 'desk', 'admin', 'super_admin') then
    raise exception 'invalid role';
  end if;
  if p_role = 'desk' and p_office_id is null then
    raise exception 'desk staff need an office';
  end if;
  if p_role = 'desk' and not exists (select 1 from public.drop_off_points where id = p_office_id) then
    raise exception 'office not found';
  end if;

  update public.profiles
    set role = p_role,
        desk_office_id = case when p_role = 'desk' then p_office_id else null end,
        staff_application_status = case
          when p_role = 'desk' then 'approved'
          else staff_application_status
        end
  where id = p_user_id;

  if not found then
    raise exception 'user not found';
  end if;

  perform private.log_activity('role', 'profile', null, 'Changed a back-office role to ' || p_role, p_office_id);
end;
$$;

revoke all on function public.set_user_role(uuid, text, bigint) from public, anon;
grant execute on function public.set_user_role(uuid, text, bigint) to authenticated;

create or replace function public.reject_desk_application(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_super_admin() then
    raise exception 'not allowed';
  end if;

  update public.profiles
    set staff_application_status = 'rejected'
  where id = p_user_id
    and staff_application_status = 'pending';

  if not found then
    raise exception 'no pending application';
  end if;

  perform private.log_activity('rejected', 'profile', null, 'Rejected a desk application', null);
end;
$$;

revoke all on function public.reject_desk_application(uuid) from public, anon;
grant execute on function public.reject_desk_application(uuid) to authenticated;

create or replace function private.log_item_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.log_activity('deleted', 'item', old.id, 'Deleted ' || old.title, old.drop_off_id);
    return old;
  end if;

  if old.archived_at is null and new.archived_at is not null then
    perform private.log_activity('archived', 'item', new.id, 'Archived ' || new.title, new.drop_off_id);
  elsif old.title is distinct from new.title
    or old.category_id is distinct from new.category_id
    or old.place_id is distinct from new.place_id
    or old.drop_off_id is distinct from new.drop_off_id
    or old.photo_path is distinct from new.photo_path
    or old.happened_on is distinct from new.happened_on
    or old.latitude is distinct from new.latitude
    or old.longitude is distinct from new.longitude
  then
    perform private.log_activity('edited', 'item', new.id, 'Edited ' || new.title, new.drop_off_id);
  end if;
  return new;
end;
$$;

revoke all on function private.log_item_change() from public, anon, authenticated;

create trigger log_item_change
  after update or delete on public.items
  for each row execute function private.log_item_change();

create or replace function private.log_notice_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.log_activity('deleted', 'notice', old.id, 'Deleted a notice', null);
    return old;
  end if;
  perform private.log_activity(
    case when tg_op = 'INSERT' then 'created' else 'edited' end,
    'notice',
    new.id,
    case when tg_op = 'INSERT' then 'Posted a notice' else 'Edited a notice' end,
    null
  );
  return new;
end;
$$;

revoke all on function private.log_notice_change() from public, anon, authenticated;

create trigger log_notice_change
  after insert or update or delete on public.notices
  for each row execute function private.log_notice_change();

create or replace function private.log_list_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.log_activity('edited', tg_table_name, new.id, 'Edited a ' || tg_table_name || ' row', null);
  return new;
end;
$$;

revoke all on function private.log_list_change() from public, anon, authenticated;

create trigger log_category_change
  after update on public.categories
  for each row execute function private.log_list_change();

create trigger log_place_change
  after update on public.places
  for each row execute function private.log_list_change();

create trigger log_office_change
  after update on public.drop_off_points
  for each row execute function private.log_list_change();
