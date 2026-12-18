-- Datasets: uploaded spreadsheets turned into editable tables
-- Tables: datasets, dataset_rows, dataset_changes
-- Function: query_dataset_rows (paged read with search + safe sorting)

-- ---------------------------------------------------------------------------
-- datasets: one row per uploaded sheet; `columns` is an array of
-- {key, label, type} and rows are keyed by `key`.
-- ---------------------------------------------------------------------------
create table if not exists public.datasets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  source_filename text check (char_length(source_filename) <= 255),
  columns jsonb not null default '[]'::jsonb check (jsonb_typeof(columns) = 'array'),
  row_count integer not null default 0 check (row_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists datasets_owner_id_idx on public.datasets (owner_id, created_at desc);

drop trigger if exists datasets_set_updated_at on public.datasets;
create trigger datasets_set_updated_at
  before update on public.datasets
  for each row execute function public.set_updated_at();

alter table public.datasets enable row level security;

drop policy if exists "Owners can read their datasets" on public.datasets;
create policy "Owners can read their datasets"
  on public.datasets for select
  to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Owners can create datasets" on public.datasets;
create policy "Owners can create datasets"
  on public.datasets for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Owners can update their datasets" on public.datasets;
create policy "Owners can update their datasets"
  on public.datasets for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Owners can delete their datasets" on public.datasets;
create policy "Owners can delete their datasets"
  on public.datasets for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

-- ---------------------------------------------------------------------------
-- dataset_rows: one row per spreadsheet row, cells stored as jsonb
-- ---------------------------------------------------------------------------
create table if not exists public.dataset_rows (
  id uuid primary key default gen_random_uuid(),
  dataset_id uuid not null references public.datasets (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  position integer not null default 0,
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists dataset_rows_dataset_position_idx on public.dataset_rows (dataset_id, position);
create index if not exists dataset_rows_owner_id_idx on public.dataset_rows (owner_id);

drop trigger if exists dataset_rows_set_updated_at on public.dataset_rows;
create trigger dataset_rows_set_updated_at
  before update on public.dataset_rows
  for each row execute function public.set_updated_at();

alter table public.dataset_rows enable row level security;

drop policy if exists "Owners can read their dataset rows" on public.dataset_rows;
create policy "Owners can read their dataset rows"
  on public.dataset_rows for select
  to authenticated
  using ((select auth.uid()) = owner_id);

-- Inserts and updates must point at a dataset the caller owns.
drop policy if exists "Owners can create dataset rows" on public.dataset_rows;
create policy "Owners can create dataset rows"
  on public.dataset_rows for insert
  to authenticated
  with check (
    (select auth.uid()) = owner_id
    and exists (
      select 1 from public.datasets d
      where d.id = dataset_id and d.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Owners can update their dataset rows" on public.dataset_rows;
create policy "Owners can update their dataset rows"
  on public.dataset_rows for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and exists (
      select 1 from public.datasets d
      where d.id = dataset_id and d.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Owners can delete their dataset rows" on public.dataset_rows;
create policy "Owners can delete their dataset rows"
  on public.dataset_rows for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

-- ---------------------------------------------------------------------------
-- dataset_changes: audit trail + undo data. Append-only for users: they can
-- add records and mark one as undone, but never edit or delete history
-- (records are removed only when the dataset or account is deleted).
-- ---------------------------------------------------------------------------
create table if not exists public.dataset_changes (
  id uuid primary key default gen_random_uuid(),
  dataset_id uuid not null references public.datasets (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  actor text not null check (actor in ('user', 'assistant', 'system')),
  kind text not null check (kind in ('import', 'insert', 'update', 'delete', 'undo')),
  summary text not null check (char_length(summary) <= 500),
  affected integer not null default 0 check (affected >= 0),
  changes jsonb not null default '[]'::jsonb check (jsonb_typeof(changes) = 'array'),
  created_at timestamptz not null default now(),
  undone_at timestamptz
);

create index if not exists dataset_changes_dataset_created_idx on public.dataset_changes (dataset_id, created_at desc);
create index if not exists dataset_changes_owner_id_idx on public.dataset_changes (owner_id);

alter table public.dataset_changes enable row level security;

drop policy if exists "Owners can read their dataset changes" on public.dataset_changes;
create policy "Owners can read their dataset changes"
  on public.dataset_changes for select
  to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Owners can record dataset changes" on public.dataset_changes;
create policy "Owners can record dataset changes"
  on public.dataset_changes for insert
  to authenticated
  with check (
    (select auth.uid()) = owner_id
    and exists (
      select 1 from public.datasets d
      where d.id = dataset_id and d.owner_id = (select auth.uid())
    )
  );

-- Only `undone_at` can be changed after a record is written.
drop policy if exists "Owners can mark their changes undone" on public.dataset_changes;
create policy "Owners can mark their changes undone"
  on public.dataset_changes for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

revoke update on public.dataset_changes from authenticated, anon;
grant update (undone_at) on public.dataset_changes to authenticated;

-- ---------------------------------------------------------------------------
-- query_dataset_rows: paged read with search and sorting.
-- SECURITY INVOKER, so row-level security applies: callers only ever see rows
-- of their own datasets. The sort key is a bound value used with `->` / `->>`
-- (never concatenated into SQL), so it cannot inject anything; an unknown key
-- simply sorts as all-empty. p_numeric sorts numbers numerically and ignores
-- non-numeric text; empty values always sort last.
-- total_count is the full number of matches (before paging).
-- ---------------------------------------------------------------------------
create or replace function public.query_dataset_rows(
  p_dataset_id uuid,
  p_search text default null,
  p_sort_key text default null,
  p_sort_dir text default 'asc',
  p_offset integer default 0,
  p_limit integer default 50,
  p_numeric boolean default false
)
returns table (
  id uuid,
  "position" integer,
  data jsonb,
  updated_at timestamptz,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select
      nullif(btrim(coalesce(p_search, '')), '') as search,
      case
        when p_sort_key is null or p_sort_key = '' then null
        else p_sort_key
      end as sort_key,
      (lower(coalesce(p_sort_dir, 'asc')) = 'desc') as sort_desc,
      greatest(coalesce(p_offset, 0), 0) as off,
      least(greatest(coalesce(p_limit, 50), 1), 200) as lim
  ),
  matched as (
    select r.id, r.position, r.data, r.updated_at
    from public.dataset_rows r, params p
    where r.dataset_id = p_dataset_id
      and (
        p.search is null
        or exists (
          select 1
          from jsonb_each_text(r.data) e
          where e.value ilike '%' || replace(replace(replace(p.search, '\', '\\'), '%', '\%'), '_', '\_') || '%'
        )
      )
  ),
  keyed as (
    select
      m.*,
      case
        when p_numeric and jsonb_typeof(m.data -> p.sort_key) = 'number'
          then (m.data ->> p.sort_key)::numeric
      end as num_key,
      case
        when not p_numeric and p.sort_key is not null
          then lower(m.data ->> p.sort_key)
      end as txt_key
    from matched m, params p
  )
  select
    k.id,
    k.position,
    k.data,
    k.updated_at,
    count(*) over () as total_count
  from keyed k, params p
  order by
    -- rows with no value for the sort key always go last
    (case when p.sort_key is null then false when p_numeric then k.num_key is null else k.txt_key is null or k.txt_key = '' end) asc,
    case when not p.sort_desc then k.num_key end asc,
    case when p.sort_desc then k.num_key end desc,
    case when not p.sort_desc then k.txt_key end asc,
    case when p.sort_desc then k.txt_key end desc,
    k.position asc,
    k.id asc
  offset (select off from params)
  limit (select lim from params);
$$;

revoke execute on function public.query_dataset_rows(uuid, text, text, text, integer, integer, boolean) from public, anon;
grant execute on function public.query_dataset_rows(uuid, text, text, text, integer, integer, boolean) to authenticated;
