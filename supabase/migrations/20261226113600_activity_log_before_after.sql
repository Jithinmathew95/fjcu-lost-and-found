-- Item and claim activity rows keep the values before and after the change.
-- Existing rows stay as they are. New rows fill old_values and new_values.

alter table public.activity_log
  add column if not exists old_values jsonb,
  add column if not exists new_values jsonb;

create or replace function private.item_log_values(p_item public.items)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'title', p_item.title,
    'kind', p_item.kind,
    'description', p_item.description,
    'status', p_item.status,
    'category_id', p_item.category_id,
    'place_id', p_item.place_id,
    'drop_off_id', p_item.drop_off_id,
    'happened_on', p_item.happened_on,
    'photo_path', p_item.photo_path,
    'latitude', p_item.latitude,
    'longitude', p_item.longitude,
    'archived_at', p_item.archived_at,
    'returned_at', p_item.returned_at,
    'close_reason', p_item.close_reason
  );
$$;

create or replace function private.claim_log_values(p_claim public.claims)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'item_id', p_claim.item_id,
    'status', p_claim.status,
    'review_note', p_claim.review_note
  );
$$;

revoke all on function private.item_log_values(public.items) from public, anon, authenticated;
revoke all on function private.claim_log_values(public.claims) from public, anon, authenticated;

drop function if exists private.log_activity(text, text, bigint, text, bigint);

create or replace function private.log_activity(
  p_action text,
  p_entity text,
  p_entity_id bigint,
  p_summary text,
  p_office_id bigint,
  p_old_values jsonb default null,
  p_new_values jsonb default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.activity_log (
    actor_id, action, entity, entity_id, office_id, summary, old_values, new_values
  )
  values (
    (select auth.uid()), p_action, p_entity, p_entity_id, p_office_id, p_summary, p_old_values, p_new_values
  );
$$;

revoke all on function private.log_activity(text, text, bigint, text, bigint, jsonb, jsonb) from public, anon, authenticated;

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
    perform private.log_activity(
      'deleted',
      'item',
      old.id,
      'Deleted ' || old.title,
      old.drop_off_id,
      private.item_log_values(old),
      null
    );
    return old;
  end if;

  if new.is_demo then
    return new;
  end if;

  if old.archived_at is null and new.archived_at is not null then
    if new.close_reason is null then
      perform private.log_activity(
        'archived',
        'item',
        new.id,
        'Archived ' || new.title,
        new.drop_off_id,
        private.item_log_values(old),
        private.item_log_values(new)
      );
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
    perform private.log_activity(
      'edited',
      'item',
      new.id,
      'Edited ' || new.title,
      new.drop_off_id,
      private.item_log_values(old),
      private.item_log_values(new)
    );
  end if;
  return new;
end;
$$;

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
  before_claim public.claims%rowtype;
  after_claim public.claims%rowtype;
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

  select claim.*
    into before_claim
  from public.claims as claim
  where claim.id = p_claim_id;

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
  where id = p_claim_id
  returning * into after_claim;

  update public.items set status = 'claimed' where id = target_item_id;

  insert into public.notifications (user_id, kind, item_id, claim_id, body)
  values (
    target_user,
    'claim_approved',
    target_item_id,
    p_claim_id,
    coalesce(nullif(btrim(p_note), ''), 'Your claim was approved. Book a pick-up time.')
  );

  perform private.log_activity(
    'approved',
    'claim',
    p_claim_id,
    'Approved a claim',
    office_id,
    private.claim_log_values(before_claim),
    private.claim_log_values(after_claim)
  );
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
  before_claim public.claims%rowtype;
  after_claim public.claims%rowtype;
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

  select claim.*
    into before_claim
  from public.claims as claim
  where claim.id = p_claim_id;

  select drop_off_id into office_id from public.items where id = target_item_id;

  update public.claims
    set status = 'rejected',
        review_note = nullif(btrim(p_note), ''),
        reviewed_by = (select auth.uid()),
        reviewed_at = now()
  where id = p_claim_id
    and status = 'pending'
  returning * into after_claim;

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

  perform private.log_activity(
    'rejected',
    'claim',
    p_claim_id,
    'Rejected a claim',
    office_id,
    private.claim_log_values(before_claim),
    private.claim_log_values(after_claim)
  );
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
  demo boolean;
  before_item public.items%rowtype;
  after_item public.items%rowtype;
begin
  if not private.can_manage_item(p_item_id) then
    raise exception 'not allowed';
  end if;

  select item.*
    into before_item
  from public.items as item
  where item.id = p_item_id
  for update;

  office_id := before_item.drop_off_id;
  poster := before_item.posted_by;
  demo := before_item.is_demo;

  update public.items
    set status = 'returned',
        returned_at = now()
  where id = p_item_id
    and status in ('open', 'claimed')
  returning * into after_item;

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
    perform private.log_activity(
      'returned',
      'item',
      p_item_id,
      'Marked an item returned',
      office_id,
      private.item_log_values(before_item),
      private.item_log_values(after_item)
    );
  end if;
end;
$$;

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
    null,
    jsonb_build_object('archived_at', null, 'status', 'open'),
    jsonb_build_object('archived_count', updated_count, 'older_than_days', p_days)
  );
  return updated_count;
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
  closed public.items%rowtype;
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
  where item.id = p_item_id
  returning * into closed;

  perform private.log_activity(
    'archived',
    'item',
    p_item_id,
    'Closed a lost report (' || p_reason || '): ' || report.title,
    null,
    private.item_log_values(report),
    private.item_log_values(closed)
  );
end;
$$;
