-- Alerts and recipes.
--
-- sheet_alerts  a number worth watching on one spreadsheet ("rows with Status Unpaid", "sum of Amount") and the
--               level that should raise a flag. Only the question (`plan`) is stored; the number is counted from the
--               live rows. The daily check (service role) keeps `triggered` and `last_*`, so an email goes out once
--               when an alert trips and again only after it has cleared and tripped anew.
-- recipes       a prompt a person reuses with the assistant. Belongs to the person, works on any sheet.

create table if not exists public.sheet_alerts (
  id uuid primary key default gen_random_uuid(),
  dataset_id uuid not null references public.datasets (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  plan jsonb not null check (jsonb_typeof(plan) = 'object'),
  op text not null check (op in ('gt', 'gte', 'lt', 'lte', 'eq')),
  threshold double precision not null,
  active boolean not null default true,
  notify_email boolean not null default true,
  -- Kept by the daily check.
  triggered boolean not null default false,
  last_value double precision,
  last_checked_at timestamptz,
  last_notified_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists sheet_alerts_dataset_idx on public.sheet_alerts (dataset_id, created_at);
create index if not exists sheet_alerts_owner_idx on public.sheet_alerts (owner_id);
create index if not exists sheet_alerts_active_idx on public.sheet_alerts (active) where active;

alter table public.sheet_alerts enable row level security;

drop policy if exists "Owners can read their alerts" on public.sheet_alerts;
create policy "Owners can read their alerts"
  on public.sheet_alerts for select
  to authenticated
  using ((select auth.uid()) = owner_id);

-- An alert can only be created for a spreadsheet the caller owns.
drop policy if exists "Owners can create alerts" on public.sheet_alerts;
create policy "Owners can create alerts"
  on public.sheet_alerts for insert
  to authenticated
  with check (
    (select auth.uid()) = owner_id
    and exists (
      select 1 from public.datasets d
      where d.id = dataset_id and d.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Owners can change their alerts" on public.sheet_alerts;
create policy "Owners can change their alerts"
  on public.sheet_alerts for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Owners can delete their alerts" on public.sheet_alerts;
create policy "Owners can delete their alerts"
  on public.sheet_alerts for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

-- A person can switch an alert on or off and choose whether it emails. The rest, including what the daily check
-- records, is not theirs to edit.
revoke all on public.sheet_alerts from anon;
revoke update on public.sheet_alerts from authenticated;
grant update (active, notify_email) on public.sheet_alerts to authenticated;

create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  prompt text not null check (char_length(prompt) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists recipes_owner_idx on public.recipes (owner_id, created_at);

alter table public.recipes enable row level security;

drop policy if exists "Owners can read their recipes" on public.recipes;
create policy "Owners can read their recipes"
  on public.recipes for select
  to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Owners can create recipes" on public.recipes;
create policy "Owners can create recipes"
  on public.recipes for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Owners can delete their recipes" on public.recipes;
create policy "Owners can delete their recipes"
  on public.recipes for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

revoke all on public.recipes from anon;
revoke update on public.recipes from authenticated;
