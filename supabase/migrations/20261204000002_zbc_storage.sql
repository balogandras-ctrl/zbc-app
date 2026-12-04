-- Image storage.
--   avatars         profile photos and card backgrounds. Public bucket: the file names are random, so a URL is only
--                   known to someone the API handed it to. shortcut: no expiring links for profile images; switch the
--                   bucket to private + signed URLs if the club wants photos to be unreachable after an exchange is undone.
--   message-images  private; only the two sides of a message can read its image (signed URLs made by the client).
-- Both: JPEG / PNG / WebP up to 5 MB, and a member can only write into the folder named after their own user id.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('message-images', 'message-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "members upload into their own folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('avatars', 'message-images') and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "members list and delete their own files" on storage.objects for select to authenticated
  using (bucket_id in ('avatars', 'message-images') and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "members delete their own files" on storage.objects for delete to authenticated
  using (bucket_id in ('avatars', 'message-images') and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "both sides of a message read its image" on storage.objects for select to authenticated
  using (bucket_id = 'message-images' and public.can_read_message_image(name));
