create schema if not exists private;

revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  email text not null,
  role text not null default 'member' check (role in ('member', 'admin')),
  created_at timestamptz not null default now()
);

create table public.categories (
  id bigint generated always as identity primary key,
  name text not null unique,
  slug text not null unique,
  sort_order integer not null
);

create table public.places (
  id bigint generated always as identity primary key,
  name text not null unique,
  sort_order integer not null
);

create table public.drop_off_points (
  id bigint generated always as identity primary key,
  name text not null unique,
  building text not null,
  room text not null,
  hours text not null,
  phone text not null,
  note text,
  sort_order integer not null
);

create table public.items (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('found', 'lost')),
  title text not null check (char_length(btrim(title)) > 0),
  category_id bigint not null references public.categories (id),
  place_id bigint not null references public.places (id),
  happened_on date not null,
  drop_off_id bigint references public.drop_off_points (id),
  photo_path text,
  status text not null default 'open' check (status in ('open', 'claimed', 'returned')),
  posted_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint items_found_dropoff check (
    (kind = 'found' and drop_off_id is not null)
    or (kind = 'lost' and drop_off_id is null)
  ),
  constraint items_found_photo check (
    kind = 'lost' or photo_path is not null
  )
);

create table public.claims (
  id bigint generated always as identity primary key,
  item_id bigint not null references public.items (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  proof text not null check (char_length(btrim(proof)) > 0),
  show_id_at_pickup boolean not null check (show_id_at_pickup),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'collected')),
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index items_category_id_idx on public.items (category_id);
create index items_place_id_idx on public.items (place_id);
create index items_drop_off_id_idx on public.items (drop_off_id);
create index items_posted_by_idx on public.items (posted_by);
create index items_kind_status_date_idx on public.items (kind, status, happened_on);
create index claims_item_id_idx on public.claims (item_id);
create index claims_user_id_idx on public.claims (user_id);
create index claims_reviewed_by_idx on public.claims (reviewed_by);
create index claims_status_idx on public.claims (status);

create unique index claims_one_active_per_user
  on public.claims (item_id, user_id)
  where status in ('pending', 'approved', 'collected');

insert into public.categories (name, slug, sort_order) values
  ('Electronics', 'electronics', 1),
  ('Bags', 'bags', 2),
  ('Wallets', 'wallets', 3),
  ('Keys', 'keys', 4),
  ('ID / student cards', 'id_cards', 5),
  ('Water bottles', 'water_bottles', 6),
  ('Umbrellas', 'umbrellas', 7),
  ('Clothing', 'clothing', 8),
  ('Books', 'books', 9),
  ('Other', 'other', 10);

insert into public.places (name, sort_order) values
  ('Library', 1),
  ('Gym', 2),
  ('Main Gate', 3),
  ('Cafeteria', 4),
  ('Chapel', 5),
  ('Dormitory', 6),
  ('Liberal Arts Building', 7),
  ('Foreign Languages Building', 8),
  ('Science and Engineering Building', 9),
  ('Human Ecology Building', 10),
  ('Law Building', 11),
  ('Social Sciences Building', 12),
  ('Management Building', 13),
  ('Medicine Building', 14),
  ('Education Building', 15),
  ('Communication Building', 16),
  ('Arts Building', 17),
  ('Fashion and Textiles Building', 18),
  ('MRT Fu Jen University Station', 19),
  ('Other', 20);

insert into public.drop_off_points (name, building, room, hours, phone, note, sort_order) values
  (
    'Life Guidance Section, Office of Student Affairs',
    'Yesheng Building 野聲樓',
    '1F YP104',
    'Mon–Fri 08:00–12:00 and 13:00–16:30, except national holidays',
    '02-2905-3100',
    null,
    1
  ),
  (
    'Life Guidance Section, School of Continuing Education',
    'School of Continuing Education 進修部',
    '2F ES201',
    'Mon–Fri 15:00–22:00, except national holidays',
    '02-2905-3890',
    null,
    2
  ),
  (
    'Military Training Office',
    'Yesheng Building 野聲樓',
    '2F YP217',
    'Weekends, national holidays, and after office hours',
    '02-2905-2885',
    null,
    3
  ),
  (
    'Information Center, Network and Resource Management',
    'Shengyan Building 聖言樓',
    '4F SF416',
    'Working days 08:00–12:00 and 13:00–16:30',
    '02-2905-2118',
    'Computer-classroom items only. During term, non-valuables may be left in open labs ES400, LE404, and SF340-1.',
    4
  );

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
      and role = 'admin'
  );
$$;

revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name, email, role)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'name'), ''), 'Student'),
    coalesce(new.email, ''),
    case
      when lower(new.email) = 'jithinmathewpalackal@gmail.com' then 'admin'
      else 'member'
    end
  );
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;
grant execute on function private.handle_new_user() to supabase_auth_admin;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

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
  end if;
  return new;
end;
$$;

revoke all on function private.protect_profile_role() from public, anon;
grant execute on function private.protect_profile_role() to authenticated;

create trigger protect_profile_role
  before update on public.profiles
  for each row execute function private.protect_profile_role();

create or replace function public.approve_claim(p_claim_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_item_id bigint;
  target_status text;
begin
  if not private.is_admin() then
    raise exception 'not allowed';
  end if;

  select item_id, status
    into target_item_id, target_status
  from public.claims
  where id = p_claim_id
  for update;

  if target_item_id is null then
    raise exception 'claim not found';
  end if;
  if target_status <> 'pending' then
    raise exception 'claim is not pending';
  end if;

  perform 1 from public.items where id = target_item_id for update;

  update public.claims
    set status = 'rejected',
        reviewed_by = (select auth.uid()),
        reviewed_at = now()
  where item_id = target_item_id
    and status = 'pending'
    and id <> p_claim_id;

  update public.claims
    set status = 'approved',
        reviewed_by = (select auth.uid()),
        reviewed_at = now()
  where id = p_claim_id;

  update public.items
    set status = 'claimed'
  where id = target_item_id;
end;
$$;

create or replace function public.reject_claim(p_claim_id bigint)
returns void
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

  update public.claims
    set status = 'rejected',
        reviewed_by = (select auth.uid()),
        reviewed_at = now()
  where id = p_claim_id
    and status = 'pending';

  get diagnostics updated_count = row_count;
  if updated_count = 0 then
    raise exception 'claim is not pending';
  end if;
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
begin
  if not private.is_admin() then
    raise exception 'not allowed';
  end if;

  update public.items
    set status = 'returned'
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
    and status = 'approved';
end;
$$;

revoke all on function public.approve_claim(bigint) from public, anon;
revoke all on function public.reject_claim(bigint) from public, anon;
revoke all on function public.mark_returned(bigint) from public, anon;
grant execute on function public.approve_claim(bigint) to authenticated;
grant execute on function public.reject_claim(bigint) to authenticated;
grant execute on function public.mark_returned(bigint) to authenticated;

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.places enable row level security;
alter table public.drop_off_points enable row level security;
alter table public.items enable row level security;
alter table public.claims enable row level security;

create policy categories_read on public.categories
  for select to anon, authenticated
  using (true);

create policy places_read on public.places
  for select to anon, authenticated
  using (true);

create policy drop_off_read on public.drop_off_points
  for select to anon, authenticated
  using (true);

create policy profiles_read on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy items_read on public.items
  for select to anon, authenticated
  using (true);

create policy items_insert on public.items
  for insert to authenticated
  with check (
    posted_by = (select auth.uid())
    and status = 'open'
  );

create policy items_update_admin on public.items
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy items_delete_admin on public.items
  for delete to authenticated
  using ((select private.is_admin()));

create policy claims_read on public.claims
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.is_admin())
  );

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
        and posted_by <> (select auth.uid())
    )
  );

revoke all on public.profiles from anon, authenticated;
revoke all on public.categories from anon, authenticated;
revoke all on public.places from anon, authenticated;
revoke all on public.drop_off_points from anon, authenticated;
revoke all on public.items from anon, authenticated;
revoke all on public.claims from anon, authenticated;

grant select on public.categories, public.places, public.drop_off_points to anon, authenticated;
grant select on public.items to anon, authenticated;
grant insert, update, delete on public.items to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert on public.claims to authenticated;
grant usage, select on all sequences in schema public to authenticated;

insert into storage.buckets (id, name, public)
values ('item-photos', 'item-photos', false);

create policy item_photos_public_read
  on storage.objects
  for select
  to anon, authenticated
  using (
    bucket_id = 'item-photos'
    and coalesce((storage.foldername(name))[2], '') <> 'id'
    and not exists (
      select 1
      from public.items
      join public.categories on public.categories.id = public.items.category_id
      where public.items.photo_path = storage.objects.name
        and public.categories.slug = 'id_cards'
    )
  );

create policy item_photos_admin_read
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'item-photos'
    and (select private.is_admin())
  );

create policy item_photos_insert_own
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'item-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select private.is_admin())
    )
  );

create policy item_photos_delete_own_or_admin
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'item-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select private.is_admin())
    )
  );
