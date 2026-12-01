alter table public.profiles
  add column account_kind text not null default 'student' check (account_kind in ('student', 'staff')),
  add column staff_application_status text not null default 'none' check (staff_application_status in ('none', 'pending', 'approved', 'rejected')),
  add column staff_application_office_id bigint references public.drop_off_points (id);

create index profiles_staff_application_office_id_idx
  on public.profiles (staff_application_office_id);

alter table public.places
  add column latitude double precision,
  add column longitude double precision;

alter table public.items
  add column latitude double precision,
  add column longitude double precision;

alter table public.items alter column posted_by drop not null;

update public.places set latitude = lat, longitude = lng
from (values
  ('Library', 25.0362::float8, 121.4318::float8),
  ('Gym', 25.0375, 121.4305),
  ('Main Gate', 25.0328, 121.4350),
  ('Cafeteria', 25.0355, 121.4330),
  ('Chapel', 25.0348, 121.4324),
  ('Dormitory', 25.0388, 121.4310),
  ('Liberal Arts Building', 25.0342, 121.4338),
  ('Foreign Languages Building', 25.0340, 121.4342),
  ('Science and Engineering Building', 25.0368, 121.4308),
  ('Human Ecology Building', 25.0350, 121.4312),
  ('Law Building', 25.0336, 121.4332),
  ('Social Sciences Building', 25.0338, 121.4326),
  ('Management Building', 25.0344, 121.4348),
  ('Medicine Building', 25.0372, 121.4295),
  ('Education Building', 25.0332, 121.4320),
  ('Communication Building', 25.0358, 121.4340),
  ('Arts Building', 25.0360, 121.4336),
  ('Fashion and Textiles Building', 25.0352, 121.4346),
  ('MRT Fu Jen University Station', 25.0326, 121.4356)
) as seed(name, lat, lng)
where public.places.name = seed.name;

create table public.item_photos (
  id bigint generated always as identity primary key,
  item_id bigint not null references public.items (id) on delete cascade,
  photo_path text not null,
  sort_order integer not null check (sort_order between 0 and 2),
  created_at timestamptz not null default now(),
  unique (item_id, sort_order)
);

create index item_photos_item_id_idx on public.item_photos (item_id);

insert into public.item_photos (item_id, photo_path, sort_order)
select id, photo_path, 0
from public.items
where photo_path is not null;

alter table public.item_photos enable row level security;

create policy item_photos_read on public.item_photos
  for select to anon, authenticated
  using (
    (
      position('/id/' in photo_path) = 0
      and not exists (
        select 1
        from public.items i
        join public.categories c on c.id = i.category_id
        where i.id = item_photos.item_id
          and c.slug = 'id_cards'
      )
    )
    or (select private.is_admin())
  );

create policy item_photos_insert on public.item_photos
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.items i
      where i.id = item_id
        and (i.posted_by = (select auth.uid()) or (select private.is_admin()))
    )
  );

create policy item_photos_delete on public.item_photos
  for delete to authenticated
  using (
    exists (
      select 1
      from public.items i
      where i.id = item_id
        and (i.posted_by = (select auth.uid()) or (select private.is_admin()))
    )
  );

revoke all on public.item_photos from anon, authenticated;
grant select on public.item_photos to anon, authenticated;
grant insert, delete on public.item_photos to authenticated;
grant usage, select on sequence public.item_photos_id_seq to authenticated;

create or replace function private.limit_item_photos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (
    select count(*)
    from public.item_photos
    where item_id = new.item_id
  ) >= 3 then
    raise exception 'an item can have at most 3 photos';
  end if;
  return new;
end;
$$;

revoke all on function private.limit_item_photos() from public, anon, authenticated;

create trigger limit_item_photos
  before insert on public.item_photos
  for each row execute function private.limit_item_photos();

drop policy claims_insert on public.claims;

create policy claims_insert on public.claims
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending'
    and show_id_at_pickup
    and exists (
      select 1
      from public.items
      where id = item_id
        and kind = 'found'
        and status = 'open'
        and (posted_by is null or posted_by <> (select auth.uid()))
    )
  );

create or replace function private.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    new.role := old.role;
    new.email := old.email;
    new.id := old.id;
    new.staff_application_status := old.staff_application_status;
    new.staff_application_office_id := old.staff_application_office_id;
  end if;
  return new;
end;
$$;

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
      when lower(new.email) = 'jithinmathewpalackal@gmail.com' then 'admin'
      else 'member'
    end,
    kind,
    case when office_id is not null then 'pending' else 'none' end,
    office_id
  );
  return new;
end;
$$;

create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  lost_paths text[];
begin
  if uid is null then
    raise exception 'not allowed';
  end if;

  select coalesce(array_agg(path), '{}')
    into lost_paths
  from (
    select photo_path as path
    from public.items
    where posted_by = uid
      and kind = 'lost'
      and photo_path is not null
    union
    select p.photo_path
    from public.item_photos p
    join public.items i on i.id = p.item_id
    where i.posted_by = uid
      and i.kind = 'lost'
  ) photos;

  update public.items as item
    set status = 'open'
  where item.status = 'claimed'
    and exists (
      select 1
      from public.claims c
      where c.item_id = item.id
        and c.user_id = uid
        and c.status = 'approved'
    );

  delete from public.claims where user_id = uid;

  update public.claims
    set reviewed_by = null
  where reviewed_by = uid;

  update public.items
    set posted_by = null
  where posted_by = uid
    and kind = 'found';

  delete from public.items
  where posted_by = uid
    and kind = 'lost';

  begin
    delete from storage.objects
    where bucket_id = 'item-photos'
      and name = any(lost_paths);
  exception when others then
    null;
  end;

  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'items'
  ) then
    alter publication supabase_realtime add table public.items;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'claims'
  ) then
    alter publication supabase_realtime add table public.claims;
  end if;
end $$;
