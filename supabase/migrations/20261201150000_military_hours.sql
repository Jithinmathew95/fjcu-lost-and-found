-- Overnight ranges (close earlier than open) stay open past midnight.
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
  open_at time;
  close_at time;
begin
  for slot in
    select value
    from public.drop_off_points office
    cross join lateral jsonb_array_elements(office.hours_weekly) as value
    where office.id = p_office_id
  loop
    if not ((slot -> 'days') @> jsonb_build_array(dow)) then
      continue;
    end if;
    open_at := (slot ->> 'open')::time;
    close_at := (slot ->> 'close')::time;
    if close_at > open_at and tod >= open_at and tod < close_at then
      return true;
    end if;
    if close_at < open_at and (tod >= open_at or tod < close_at) then
      return true;
    end if;
  end loop;
  return false;
end;
$$;

revoke all on function private.within_office_hours(bigint, timestamptz) from public, anon, authenticated;

update public.drop_off_points
set
  hours = 'Weekdays from 16:30 to 08:00 the next morning; weekends all day',
  hours_weekly = '[
    {"days":[1,2,3,4,5],"open":"16:30","close":"08:00"},
    {"days":[0,6],"open":"00:00","close":"24:00"}
  ]'::jsonb
where name = 'Military Training Office';
