-- Pinned charts: a chart the owner keeps on a spreadsheet's page.
--
-- Only the question is stored (`plan`, the same validated query the assistant and the Charts panel run), never
-- the numbers. They are counted from the live rows every time the sheet opens, so a pinned chart cannot go stale.
--
--   title     heading shown on the card
--   plan      the query (groupBy / aggregate / filters), re-checked against the columns when it is read
--   kind      how it is drawn: bars, columns, line, area or donut
--   position  left-to-right, top-to-bottom order

create table if not exists public.pinned_charts (
  id uuid primary key default gen_random_uuid(),
  dataset_id uuid not null references public.datasets (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  plan jsonb not null check (jsonb_typeof(plan) = 'object'),
  kind text check (kind in ('bars', 'columns', 'line', 'area', 'donut')),
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists pinned_charts_dataset_idx on public.pinned_charts (dataset_id, position, created_at);
create index if not exists pinned_charts_owner_idx on public.pinned_charts (owner_id);

alter table public.pinned_charts enable row level security;

drop policy if exists "Owners can read their pinned charts" on public.pinned_charts;
create policy "Owners can read their pinned charts"
  on public.pinned_charts for select
  to authenticated
  using ((select auth.uid()) = owner_id);

-- A chart can only be pinned to a spreadsheet the caller owns.
drop policy if exists "Owners can pin charts" on public.pinned_charts;
create policy "Owners can pin charts"
  on public.pinned_charts for insert
  to authenticated
  with check (
    (select auth.uid()) = owner_id
    and exists (
      select 1 from public.datasets d
      where d.id = dataset_id and d.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Owners can change their pinned charts" on public.pinned_charts;
create policy "Owners can change their pinned charts"
  on public.pinned_charts for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Owners can unpin their charts" on public.pinned_charts;
create policy "Owners can unpin their charts"
  on public.pinned_charts for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

-- Only how a chart is drawn and where it sits can change after it is pinned.
revoke update on public.pinned_charts from authenticated, anon;
grant update (kind, position) on public.pinned_charts to authenticated;
revoke all on public.pinned_charts from anon;
