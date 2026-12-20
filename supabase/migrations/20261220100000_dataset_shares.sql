-- Share links: an owner can switch on a read-only public link for one spreadsheet.
--
-- dataset_shares  one row per shared spreadsheet; the row IS the link (delete it and the link stops working).
--                 `token` is a long random string made by the app. It is the only thing a visitor needs.
--
-- Visitors are anonymous and have no table access at all. They can only call the two functions below,
-- which answer for an exact token and return the sheet's name, columns and rows, nothing else
-- (no owner, no email, no history). Both are SECURITY DEFINER with an empty search_path, take no
-- user-controlled SQL, and cap how many rows one call returns.

create table if not exists public.dataset_shares (
  dataset_id uuid primary key references public.datasets (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  token text not null unique check (char_length(token) between 24 and 64 and token ~ '^[A-Za-z0-9_-]+$'),
  created_at timestamptz not null default now()
);

create index if not exists dataset_shares_owner_idx on public.dataset_shares (owner_id);

alter table public.dataset_shares enable row level security;

drop policy if exists "Owners can read their share links" on public.dataset_shares;
create policy "Owners can read their share links"
  on public.dataset_shares for select
  to authenticated
  using ((select auth.uid()) = owner_id);

-- A link can only be created for a spreadsheet the caller owns.
drop policy if exists "Owners can create share links" on public.dataset_shares;
create policy "Owners can create share links"
  on public.dataset_shares for insert
  to authenticated
  with check (
    (select auth.uid()) = owner_id
    and exists (
      select 1 from public.datasets d
      where d.id = dataset_id and d.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Owners can remove their share links" on public.dataset_shares;
create policy "Owners can remove their share links"
  on public.dataset_shares for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

-- No updates: to change a link, remove it and create a new one.
revoke all on public.dataset_shares from anon;
revoke update on public.dataset_shares from authenticated;

-- ---------------------------------------------------------------------------
-- shared_dataset: what a visitor may know about a shared spreadsheet.
-- ---------------------------------------------------------------------------
create or replace function public.shared_dataset(p_token text)
returns table (
  name text,
  columns jsonb,
  row_count integer,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select d.name, d.columns, d.row_count, d.updated_at
  from public.dataset_shares s
  join public.datasets d on d.id = s.dataset_id
  where s.token = p_token
  limit 1;
$$;

-- ---------------------------------------------------------------------------
-- shared_dataset_rows: one page of rows, in sheet order. At most 200 per call.
-- ---------------------------------------------------------------------------
create or replace function public.shared_dataset_rows(
  p_token text,
  p_offset integer default 0,
  p_limit integer default 100
)
returns table (
  "position" integer,
  data jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.position, r.data
  from public.dataset_shares s
  join public.dataset_rows r on r.dataset_id = s.dataset_id
  where s.token = p_token
  order by r.position, r.id
  offset greatest(coalesce(p_offset, 0), 0)
  limit least(greatest(coalesce(p_limit, 100), 1), 200);
$$;

revoke execute on function public.shared_dataset(text) from public;
revoke execute on function public.shared_dataset_rows(text, integer, integer) from public;
grant execute on function public.shared_dataset(text) to anon, authenticated;
grant execute on function public.shared_dataset_rows(text, integer, integer) to anon, authenticated;
