-- Members can close their own lost report. This function is the only way
-- they can do that. It does not add a general update or delete policy.
-- close_reason is stored so the owner can still see why the report was closed.

alter table public.items
  add column if not exists close_reason text;

alter table public.items
  drop constraint if exists items_close_reason_check;

alter table public.items
  add constraint items_close_reason_check
  check (
    close_reason is null
    or (
      kind = 'lost'
      and close_reason in ('found_it', 'no_longer_needed')
    )
  );

-- Keep staff archive logging as it is. A member close writes its own
-- activity row, so the trigger must not add a second archive entry.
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
    if new.close_reason is null then
      perform private.log_activity('archived', 'item', new.id, 'Archived ' || new.title, new.drop_off_id);
    end if;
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

create or replace function public.close_own_lost_report(p_item_id bigint, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  report public.items%rowtype;
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'Sign in to close a lost report.';
  end if;

  if p_reason is null or p_reason not in ('found_it', 'no_longer_needed') then
    raise exception 'Reason must be found_it or no_longer_needed.';
  end if;

  select item.*
    into report
  from public.items as item
  where item.id = p_item_id
  for update;

  if not found then
    raise exception 'Lost report not found.';
  end if;

  if report.posted_by is distinct from uid then
    raise exception 'Only the person who posted this lost report can close it.';
  end if;

  if report.kind is distinct from 'lost' then
    raise exception 'Only a lost report can be closed this way.';
  end if;

  if report.archived_at is not null then
    raise exception 'This lost report is already closed.';
  end if;

  update public.items as item
    set archived_at = now(),
        close_reason = p_reason
  where item.id = p_item_id;

  perform private.log_activity(
    'archived',
    'item',
    p_item_id,
    'Closed a lost report (' || p_reason || '): ' || report.title,
    null
  );
end;
$$;

revoke all on function public.close_own_lost_report(bigint, text) from public, anon;
grant execute on function public.close_own_lost_report(bigint, text) to authenticated;
