-- Read-only dashboard numbers for staff. Archived items are included.
-- Dates are Asia/Taipei. Desk staff are limited to their own office.

create or replace function public.dashboard_summary(
  p_start date,
  p_end date,
  p_office bigint default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_role text;
  v_desk bigint;
  v_office bigint;
  v_today date := (pg_catalog.now() at time zone 'Asia/Taipei')::date;
  v_bucket text;
  v_found integer;
  v_returned integer;
  v_rate numeric;
  v_avg numeric;
  v_pending integer;
  v_categories jsonb;
  v_status jsonb;
  v_series jsonb;
  v_pending_old integer;
  v_open_old integer;
  v_pickups integer;
  v_applications integer;
begin
  if v_uid is null then
    raise exception 'Sign in to open the dashboard.';
  end if;

  select profile.role, profile.desk_office_id
    into v_role, v_desk
  from public.profiles as profile
  where profile.id = v_uid;

  if v_role is null or v_role = 'member' then
    raise exception 'The dashboard is only for staff.';
  end if;

  if p_start is null or p_end is null then
    raise exception 'Choose a start date and an end date.';
  end if;

  if p_start > p_end then
    raise exception 'The start date is after the end date.';
  end if;

  if (p_end - p_start + 1) > 366 then
    raise exception 'The date range cannot be longer than 366 days.';
  end if;

  if v_role = 'desk' then
    if v_desk is null then
      raise exception 'This desk account has no office.';
    end if;
    v_office := v_desk;
  elsif v_role in ('admin', 'super_admin') then
    if p_office is not null and not exists (
      select 1 from public.drop_off_points as office where office.id = p_office
    ) then
      raise exception 'That office does not exist.';
    end if;
    v_office := p_office;
  else
    raise exception 'The dashboard is only for staff.';
  end if;

  select count(*)::integer
    into v_found
  from public.items as item
  where item.kind = 'found'
    and item.happened_on between p_start and p_end
    and (v_office is null or item.drop_off_id = v_office);

  select count(*)::integer
    into v_returned
  from public.items as item
  where item.kind = 'found'
    and item.status = 'returned'
    and item.happened_on between p_start and p_end
    and (v_office is null or item.drop_off_id = v_office);

  if v_found = 0 then
    v_rate := null;
  else
    v_rate := round((v_returned::numeric / v_found::numeric) * 100, 1);
  end if;

  select round(avg(
      (item.returned_at at time zone 'Asia/Taipei')::date - item.happened_on
    ), 1)
    into v_avg
  from public.items as item
  where item.kind = 'found'
    and item.returned_at is not null
    and (item.returned_at at time zone 'Asia/Taipei')::date between p_start and p_end
    and (v_office is null or item.drop_off_id = v_office);

  select count(*)::integer
    into v_pending
  from public.claims as claim
  join public.items as item on item.id = claim.item_id
  where claim.status = 'pending'
    and (v_office is null or item.drop_off_id = v_office);

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'name', grouped.name,
        'name_zh', grouped.name_zh,
        'count', grouped.count
      )
      order by grouped.count desc, grouped.name
    ),
    '[]'::jsonb
  )
    into v_categories
  from (
    select category.name, category.name_zh, count(*)::integer as count
    from public.items as item
    join public.categories as category on category.id = item.category_id
    where item.kind = 'found'
      and item.happened_on between p_start and p_end
      and (v_office is null or item.drop_off_id = v_office)
    group by category.name, category.name_zh
  ) as grouped;

  select jsonb_build_array(
    jsonb_build_object('status', 'open', 'count', count(*) filter (
      where item.archived_at is null and item.status = 'open'
    )),
    jsonb_build_object('status', 'claimed', 'count', count(*) filter (
      where item.archived_at is null and item.status = 'claimed'
    )),
    jsonb_build_object('status', 'returned', 'count', count(*) filter (
      where item.archived_at is null and item.status = 'returned'
    )),
    jsonb_build_object('status', 'archived', 'count', count(*) filter (
      where item.archived_at is not null
    ))
  )
    into v_status
  from public.items as item
  where item.kind = 'found'
    and item.happened_on between p_start and p_end
    and (v_office is null or item.drop_off_id = v_office);

  if (p_end - p_start + 1) > 62 then
    v_bucket := 'week';
  else
    v_bucket := 'day';
  end if;

  if v_bucket = 'day' then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'date', day.bucket,
          'found', coalesce(found_counts.count, 0),
          'returned', coalesce(returned_counts.count, 0)
        )
        order by day.bucket
      ),
      '[]'::jsonb
    )
      into v_series
    from (
      select generated::date as bucket
      from pg_catalog.generate_series(p_start::timestamp, p_end::timestamp, interval '1 day') as generated
    ) as day
    left join (
      select item.happened_on as bucket, count(*)::integer as count
      from public.items as item
      where item.kind = 'found'
        and item.happened_on between p_start and p_end
        and (v_office is null or item.drop_off_id = v_office)
      group by item.happened_on
    ) as found_counts on found_counts.bucket = day.bucket
    left join (
      select (item.returned_at at time zone 'Asia/Taipei')::date as bucket, count(*)::integer as count
      from public.items as item
      where item.kind = 'found'
        and item.returned_at is not null
        and (item.returned_at at time zone 'Asia/Taipei')::date between p_start and p_end
        and (v_office is null or item.drop_off_id = v_office)
      group by (item.returned_at at time zone 'Asia/Taipei')::date
    ) as returned_counts on returned_counts.bucket = day.bucket;
  else
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'date', week.bucket,
          'found', coalesce(found_counts.count, 0),
          'returned', coalesce(returned_counts.count, 0)
        )
        order by week.bucket
      ),
      '[]'::jsonb
    )
      into v_series
    from (
      select generated::date as bucket
      from pg_catalog.generate_series(
        pg_catalog.date_trunc('week', p_start::timestamp),
        pg_catalog.date_trunc('week', p_end::timestamp),
        interval '7 days'
      ) as generated
    ) as week
    left join (
      select pg_catalog.date_trunc('week', item.happened_on::timestamp)::date as bucket, count(*)::integer as count
      from public.items as item
      where item.kind = 'found'
        and item.happened_on between p_start and p_end
        and (v_office is null or item.drop_off_id = v_office)
      group by pg_catalog.date_trunc('week', item.happened_on::timestamp)::date
    ) as found_counts on found_counts.bucket = week.bucket
    left join (
      select pg_catalog.date_trunc('week', (item.returned_at at time zone 'Asia/Taipei')::date::timestamp)::date as bucket,
        count(*)::integer as count
      from public.items as item
      where item.kind = 'found'
        and item.returned_at is not null
        and (item.returned_at at time zone 'Asia/Taipei')::date between p_start and p_end
        and (v_office is null or item.drop_off_id = v_office)
      group by pg_catalog.date_trunc('week', (item.returned_at at time zone 'Asia/Taipei')::date::timestamp)::date
    ) as returned_counts on returned_counts.bucket = week.bucket;
  end if;

  select count(*)::integer
    into v_pending_old
  from public.claims as claim
  join public.items as item on item.id = claim.item_id
  where claim.status = 'pending'
    and claim.created_at < (pg_catalog.now() - interval '2 days')
    and (v_office is null or item.drop_off_id = v_office);

  select count(*)::integer
    into v_open_old
  from public.items as item
  where item.kind = 'found'
    and item.status = 'open'
    and item.archived_at is null
    and item.happened_on < (v_today - 30)
    and (v_office is null or item.drop_off_id = v_office);

  select count(*)::integer
    into v_pickups
  from public.pickup_bookings as booking
  where (booking.starts_at at time zone 'Asia/Taipei')::date = v_today
    and (v_office is null or booking.office_id = v_office);

  if v_role = 'super_admin' then
    select count(*)::integer
      into v_applications
    from public.profiles as profile
    where profile.staff_application_status = 'pending';
  else
    v_applications := null;
  end if;

  return jsonb_build_object(
    'start', p_start,
    'end', p_end,
    'office_id', v_office,
    'bucket', v_bucket,
    'kpis', jsonb_build_object(
      'found_items', v_found,
      'return_rate', v_rate,
      'avg_days_to_return', v_avg,
      'pending_claims', v_pending
    ),
    'by_category', v_categories,
    'by_status', v_status,
    'series', v_series,
    'alerts', jsonb_build_object(
      'pending_claims_over_2_days', v_pending_old,
      'open_over_30_days', v_open_old,
      'pickups_today', v_pickups,
      'staff_applications', v_applications
    )
  );
end;
$$;

revoke all on function public.dashboard_summary(date, date, bigint) from public, anon;
grant execute on function public.dashboard_summary(date, date, bigint) to authenticated;
