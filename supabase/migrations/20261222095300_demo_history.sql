-- Demo found-item history for the management dashboard.
-- These rows are fictional. They must not notify real users or appear in public counts.

alter table public.items
  add column if not exists is_demo boolean not null default false;

alter table public.items
  add column if not exists description text;

-- Found items normally need a photo. Demo history has none.
alter table public.items drop constraint if exists items_found_photo;
alter table public.items add constraint items_found_photo check (
  kind = 'lost' or photo_path is not null or is_demo
);

create index if not exists items_is_demo_idx on public.items (is_demo);

-- Public pages must not read demo rows. Admins see every item.
-- Desk staff still see items held at their own office, including demo rows.
drop policy if exists items_read on public.items;
create policy items_read on public.items
  for select to anon, authenticated
  using (
    (
      not is_demo
      and (
        archived_at is null
        or posted_by = (select auth.uid())
      )
    )
    or (select private.is_admin())
    or (
      drop_off_id is not null
      and drop_off_id = (select private.my_desk_office())
    )
  );

-- A demo item cannot be claimed.
drop policy if exists claims_insert on public.claims;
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
        and not is_demo
        and (posted_by is null or posted_by <> (select auth.uid()))
    )
  );

-- Inserting an open found item notifies the owner of a matching lost report.
-- Demo inserts skip that, so no real user gets a notification.
create or replace function private.notify_found_matches()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  match_row record;
begin
  if new.is_demo or new.kind <> 'found' or new.status <> 'open' then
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

-- Updates and deletes write the activity log. Demo rows stay out of that log.
create or replace function private.log_item_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.is_demo then
      return old;
    end if;
    perform private.log_activity('deleted', 'item', old.id, 'Deleted ' || old.title, old.drop_off_id);
    return old;
  end if;

  if new.is_demo then
    return new;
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

-- Home-page numbers. Demo rows are left out.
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
        and not is_demo
    ),
    'returned_this_month', (
      select count(*)::integer
      from public.items
      where status = 'returned'
        and not is_demo
        and returned_at >= (date_trunc('month', now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei')
    ),
    'avg_days_to_return', (
      select round(avg((returned_at at time zone 'Asia/Taipei')::date - happened_on))::integer
      from public.items
      where status = 'returned'
        and returned_at is not null
        and not is_demo
    ),
    'offices', (select count(*)::integer from public.drop_off_points)
  );
$$;

-- Possible matches on item pages and My dashboard. Demo rows are left out.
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
   and not other.is_demo
   and abs(other.happened_on - source.happened_on) <= 14
  join public.places source_place on source_place.id = source.place_id
  join public.places other_place on other_place.id = other.place_id
  where source.id = p_item_id
    and source.archived_at is null
    and not source.is_demo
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

-- Staff marking a demo item returned must not write the activity log.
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
  demo boolean;
begin
  if not private.can_manage_item(p_item_id) then
    raise exception 'not allowed';
  end if;

  select drop_off_id, posted_by, is_demo into office_id, poster, demo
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

  if not demo then
    perform private.log_activity('returned', 'item', p_item_id, 'Marked an item returned', office_id);
  end if;
end;
$$;

-- The bulk archive must leave the open demo items in place for the 30-day alert.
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
    and not is_demo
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

-- 45 demo found items. 27 returned, 11 archived without a return, 7 still open.
-- The insert does nothing if demo rows are already present.
insert into public.items (
  kind, title, description, category_id, place_id, happened_on, drop_off_id,
  photo_path, status, posted_by, created_at, returned_at, archived_at,
  latitude, longitude, is_demo
)
select
  'found',
  seed.title,
  'Demo history record for the management dashboard.',
  category.id,
  place.id,
  seed.happened_on,
  office.id,
  null,
  case when seed.returned then 'returned' else 'open' end,
  null,
  (seed.happened_on + time '11:00') at time zone 'Asia/Taipei',
  case
    when seed.returned then
      (least(seed.happened_on + seed.return_after, date '2026-11-15') + time '15:00') at time zone 'Asia/Taipei'
    else null
  end,
  case
    when seed.archived then
      (least(seed.happened_on + seed.archive_after, current_date) + time '16:00') at time zone 'Asia/Taipei'
    else null
  end,
  place.latitude,
  place.longitude,
  true
from (
  values
    -- First two weeks of term, mostly weekdays.
    ('Black folding umbrella / 黑色折疊傘', 'umbrellas', 'Main Gate', 1, date '2026-09-01', true, 4, false, 0),
    ('Blue water bottle / 藍色水壺', 'water_bottles', 'Library', 1, date '2026-09-02', true, 6, false, 0),
    ('White earphones / 白色耳機', 'electronics', 'Science and Engineering Building', 4, date '2026-09-03', true, 3, false, 0),
    ('Student ID card / 學生證', 'id_cards', 'Cafeteria', 1, date '2026-09-04', true, 8, false, 0),
    ('Dorm keys on a red ring / 紅色鑰匙圈', 'keys', 'Dormitory', 3, date '2026-09-05', false, 0, true, 35),
    ('Brown wallet / 咖啡色皮夾', 'wallets', 'Library', 1, date '2026-09-07', true, 5, false, 0),
    ('Calculus notebook / 微積分筆記本', 'books', 'Science and Engineering Building', 1, date '2026-09-08', true, 7, false, 0),
    ('USB-C charger / USB-C 充電器', 'electronics', 'Science and Engineering Building', 4, date '2026-09-09', true, 2, false, 0),
    ('Grey hoodie / 灰色帽T', 'clothing', 'Gym', 3, date '2026-09-10', true, 9, false, 0),
    ('Clear umbrella / 透明雨傘', 'umbrellas', 'Chapel', 1, date '2026-09-11', true, 4, false, 0),
    ('EasyCard / 悠遊卡', 'id_cards', 'MRT Fu Jen University Station', 1, date '2026-09-14', true, 6, false, 0),
    -- Quieter weeks.
    ('Wired mouse / 有線滑鼠', 'electronics', 'Science and Engineering Building', 4, date '2026-09-15', false, 0, true, 40),
    ('Steel water bottle / 不鏽鋼水壺', 'water_bottles', 'Human Ecology Building', 1, date '2026-09-16', true, 5, false, 0),
    ('House keys / 家裡鑰匙', 'keys', 'Dormitory', 3, date '2026-09-18', true, 3, false, 0),
    ('Navy card holder / 深藍卡夾', 'wallets', 'Cafeteria', 1, date '2026-09-22', true, 10, false, 0),
    ('English textbook / 英文課本', 'books', 'Foreign Languages Building', 2, date '2026-09-24', false, 0, true, 38),
    ('Phone charger / 手機充電器', 'electronics', 'Liberal Arts Building', 4, date '2026-09-25', true, 7, false, 0),
    ('Green umbrella / 綠色雨傘', 'umbrellas', 'Library', 1, date '2026-10-01', true, 8, false, 0),
    ('Health insurance card / 健保卡', 'id_cards', 'Medicine Building', 1, date '2026-10-06', true, 5, false, 0),
    ('USB drive / USB 隨身碟', 'electronics', 'Management Building', 4, date '2026-10-08', false, 0, true, 42),
    ('Scooter key / 機車鑰匙', 'keys', 'Main Gate', 3, date '2026-10-09', true, 2, false, 0),
    ('Small black wallet / 黑色小皮夾', 'wallets', 'Law Building', 1, date '2026-10-13', true, 11, false, 0),
    ('Lab notebook / 實驗筆記本', 'books', 'Science and Engineering Building', 1, date '2026-10-15', false, 0, true, 33),
    ('Wireless earbuds / 無線耳機', 'electronics', 'Science and Engineering Building', 4, date '2026-10-16', true, 9, false, 0),
    -- Midterms, late October.
    ('Striped umbrella / 條紋雨傘', 'umbrellas', 'Library', 1, date '2026-10-19', true, 5, false, 0),
    ('Student ID and EasyCard / 學生證與悠遊卡', 'id_cards', 'Library', 1, date '2026-10-20', true, 3, false, 0),
    ('Laptop charger / 筆電充電器', 'electronics', 'Science and Engineering Building', 4, date '2026-10-21', true, 6, false, 0),
    ('Midterm notes / 期中筆記', 'books', 'Library', 1, date '2026-10-22', false, 0, true, 33),
    ('Grey water bottle / 灰色水壺', 'water_bottles', 'Social Sciences Building', 2, date '2026-10-23', true, 7, false, 0),
    ('Dorm access card / 宿舍門禁卡', 'id_cards', 'Dormitory', 3, date '2026-10-26', true, 4, false, 0),
    ('Set of three keys / 三把鑰匙', 'keys', 'Education Building', 1, date '2026-10-27', false, 0, true, 36),
    ('Beige wallet / 米色皮夾', 'wallets', 'Cafeteria', 1, date '2026-10-28', true, 8, false, 0),
    ('Statistics textbook / 統計學課本', 'books', 'Management Building', 1, date '2026-10-29', true, 5, false, 0),
    ('Black earphones / 黑色耳機', 'electronics', 'Science and Engineering Building', 4, date '2026-10-30', true, 6, false, 0),
    -- Early November, through 8 Nov.
    ('Yellow umbrella / 黃色雨傘', 'umbrellas', 'Main Gate', 3, date '2026-11-01', false, 0, true, 34),
    ('White water bottle / 白色水壺', 'water_bottles', 'Arts Building', 1, date '2026-11-02', false, 0, true, 39),
    ('Library card / 借書證', 'id_cards', 'Library', 1, date '2026-11-03', false, 0, true, 41),
    ('USB drive with a blue tag / 藍色標籤隨身碟', 'electronics', 'Communication Building', 4, date '2026-11-04', false, 0, true, 37),
    ('Bike lock key / 自行車鎖鑰匙', 'keys', 'Gym', 3, date '2026-11-05', false, 0, false, 0),
    ('Coin purse / 零錢包', 'wallets', 'Fashion and Textiles Building', 2, date '2026-11-05', false, 0, false, 0),
    ('Notebook with a green cover / 綠色封面筆記本', 'books', 'Liberal Arts Building', 2, date '2026-11-06', false, 0, false, 0),
    ('Phone charging cable / 手機充電線', 'electronics', 'Science and Engineering Building', 4, date '2026-11-06', false, 0, false, 0),
    ('Rain jacket / 雨衣外套', 'clothing', 'Chapel', 3, date '2026-11-08', false, 0, false, 0),
    ('Folding umbrella, navy / 深藍折疊傘', 'umbrellas', 'Library', 1, date '2026-11-03', false, 0, false, 0),
    ('Wireless mouse / 無線滑鼠', 'electronics', 'Science and Engineering Building', 4, date '2026-11-04', false, 0, false, 0)
) as seed(title, category_slug, place_name, office_sort, happened_on, returned, return_after, archived, archive_after)
join public.categories as category on category.slug = seed.category_slug
join public.places as place on place.name = seed.place_name
join public.drop_off_points as office on office.sort_order = seed.office_sort
where not exists (
  select 1 from public.items where is_demo
);

do $$
begin
  if (select count(*) from public.items where is_demo) <> 45 then
    raise exception 'Expected 45 demo items after this migration.';
  end if;
end;
$$;
