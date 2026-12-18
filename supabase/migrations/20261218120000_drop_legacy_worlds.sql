-- Remove database objects left over from the original product (EchoReflex).
-- SheetPilot does not use them: worlds, world_secrets and the scene-art upload policies.
--
-- NOT APPLIED AUTOMATICALLY. Review it, then run it in the Supabase SQL editor
-- (or `supabase db push`). It only drops objects that SheetPilot never reads.
-- The empty `scene-art` storage bucket cannot be removed with SQL: delete it in
-- the dashboard under Storage if you want it gone.

-- world_secrets references worlds, so it goes first.
drop table if exists public.world_secrets;
drop table if exists public.worlds;

drop policy if exists "Pro users can upload scene art to their folder" on storage.objects;
drop policy if exists "Users can delete their own scene art" on storage.objects;
