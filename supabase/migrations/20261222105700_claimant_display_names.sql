-- Desk staff can read claims for items at their office, but profiles_read
-- only returns a profile to its owner or an admin. This returns the claimant
-- display name (no email) for claims on items the caller can manage.

create or replace function public.claimant_display_names(p_claim_ids bigint[] default null)
returns table (
  claim_id bigint,
  display_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    claim.id,
    profile.name
  from public.claims as claim
  join public.profiles as profile on profile.id = claim.user_id
  where (select auth.uid()) is not null
    and private.can_manage_item(claim.item_id)
    and (p_claim_ids is null or claim.id = any (p_claim_ids));
$$;

revoke all on function public.claimant_display_names(bigint[]) from public, anon;
grant execute on function public.claimant_display_names(bigint[]) to authenticated;
