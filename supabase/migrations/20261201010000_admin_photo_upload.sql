drop policy if exists item_photos_insert_own on storage.objects;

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
