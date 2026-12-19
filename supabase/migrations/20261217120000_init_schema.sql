-- Initial schema, written for this project's first product (EchoReflex). The worlds, world_secrets
-- and scene-art objects below are not used by SheetPilot and are dropped by 20261218120000_drop_legacy_worlds.sql.
-- Tables: profiles, worlds, world_secrets, usage_counters, stripe_events
-- Storage: scene-art bucket (Pro uploads)

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles: one row per auth user (anonymous guests included)
-- Plan fields are written only by the Stripe webhook (service role).
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 60),
  plan text not null default 'free' check (plan in ('free', 'pro')),
  stripe_customer_id text unique,
  stripe_subscription_id text,
  plan_renews_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

create policy "Users can read their own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Users may only change display_name; plan and Stripe fields stay server-only.
revoke update on public.profiles from authenticated, anon;
grant update (display_name) on public.profiles to authenticated;

-- Create a profile automatically for every new auth user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- worlds: player-safe world data (GM secrets live in world_secrets)
-- ---------------------------------------------------------------------------
create table public.worlds (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  pitch text not null default '' check (char_length(pitch) <= 280),
  genre text not null,
  visual_theme text not null,
  visibility text not null default 'public' check (visibility in ('public', 'unlisted', 'private')),
  share_slug text not null unique default substr(md5(gen_random_uuid()::text), 1, 12),
  remixed_from_world_id uuid references public.worlds (id) on delete set null,
  remixed_from_demo text,
  world_data jsonb not null,
  cover_scene_art_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index worlds_owner_id_idx on public.worlds (owner_id, created_at desc);
create index worlds_public_idx on public.worlds (created_at desc) where visibility = 'public';
create index worlds_remixed_from_idx on public.worlds (remixed_from_world_id);

create trigger worlds_set_updated_at
  before update on public.worlds
  for each row execute function public.set_updated_at();

alter table public.worlds enable row level security;

-- Public worlds are readable by anyone. Unlisted worlds are served only by the
-- server via share_slug (service role), never listed through the API.
create policy "Anyone can read public worlds"
  on public.worlds for select
  to anon, authenticated
  using (visibility = 'public');

create policy "Owners can read their own worlds"
  on public.worlds for select
  to authenticated
  using ((select auth.uid()) = owner_id);

create policy "Owners can create worlds"
  on public.worlds for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "Owners can update their own worlds"
  on public.worlds for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "Owners can delete their own worlds"
  on public.worlds for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

-- ---------------------------------------------------------------------------
-- world_secrets: GM-only notes, owner access only
-- ---------------------------------------------------------------------------
create table public.world_secrets (
  world_id uuid primary key references public.worlds (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  secrets jsonb not null default '{"hotspots": {}, "npcs": {}}'::jsonb,
  updated_at timestamptz not null default now()
);

create index world_secrets_owner_id_idx on public.world_secrets (owner_id);

create trigger world_secrets_set_updated_at
  before update on public.world_secrets
  for each row execute function public.set_updated_at();

alter table public.world_secrets enable row level security;

create policy "Owners can manage their world secrets"
  on public.world_secrets for all
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and exists (
      select 1 from public.worlds w
      where w.id = world_id and w.owner_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- usage_counters: daily usage per user, changed only through consume_usage()
-- ---------------------------------------------------------------------------
create table public.usage_counters (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('generation', 'npc_message', 'regeneration')),
  day date not null default (now() at time zone 'utc')::date,
  count integer not null default 0 check (count >= 0),
  primary key (user_id, kind, day)
);

alter table public.usage_counters enable row level security;

create policy "Users can read their own usage"
  on public.usage_counters for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Atomically consume one unit of usage for the calling user if under p_limit.
-- Returns whether it was allowed and the count after the call.
create or replace function public.consume_usage(p_kind text, p_limit integer)
returns table (allowed boolean, used integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_day date := (now() at time zone 'utc')::date;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  if p_kind not in ('generation', 'npc_message', 'regeneration') then
    raise exception 'invalid usage kind';
  end if;

  insert into public.usage_counters (user_id, kind, day, count)
  values (v_uid, p_kind, v_day, 0)
  on conflict (user_id, kind, day) do nothing;

  update public.usage_counters
     set count = count + 1
   where user_id = v_uid and kind = p_kind and day = v_day and count < p_limit
  returning count into v_count;

  if v_count is null then
    select c.count into v_count from public.usage_counters c
     where c.user_id = v_uid and c.kind = p_kind and c.day = v_day;
    return query select false, v_count;
  else
    return query select true, v_count;
  end if;
end;
$$;

revoke execute on function public.consume_usage(text, integer) from public, anon;
grant execute on function public.consume_usage(text, integer) to authenticated;

-- Give back one unit of today's usage (for example when AI generation failed
-- after the unit was consumed). Never goes below zero.
create or replace function public.refund_usage(p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  update public.usage_counters
     set count = greatest(count - 1, 0)
   where user_id = auth.uid()
     and kind = p_kind
     and day = (now() at time zone 'utc')::date;
end;
$$;

revoke execute on function public.refund_usage(text) from public, anon;
grant execute on function public.refund_usage(text) to authenticated;

-- ---------------------------------------------------------------------------
-- stripe_events: processed webhook ids, for idempotency (service role only)
-- ---------------------------------------------------------------------------
create table public.stripe_events (
  event_id text primary key,
  type text not null,
  processed_at timestamptz not null default now()
);

alter table public.stripe_events enable row level security;
-- No policies: only the service role (which bypasses RLS) can read or write.

-- ---------------------------------------------------------------------------
-- Storage: scene-art bucket. Public read; uploads only by Pro users into
-- their own folder: {user_id}/{world_id}/{file}
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('scene-art', 'scene-art', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "Pro users can upload scene art to their folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'scene-art'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.plan = 'pro'
    )
  );

create policy "Users can delete their own scene art"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'scene-art'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
