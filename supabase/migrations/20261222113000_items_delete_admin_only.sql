-- Deleting other people's items is admin and super admin only.
-- Desk staff can no longer delete items.
-- Members still have no table-level delete on items; delete_own_account is unchanged.

drop policy if exists items_delete_desk on public.items;

drop policy if exists items_delete_admin on public.items;
create policy items_delete_admin on public.items
  for delete to authenticated
  using ((select private.is_admin()));
