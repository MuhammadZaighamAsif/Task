-- Saved AI assistant conversations ("chat history")
-- Table: chat_threads
--
-- One row per conversation. `dataset_id` is null for the general assistant and
-- set for a conversation about one spreadsheet (deleted with it). The messages
-- are one jsonb array per thread; their shape is owned by the app
-- (src/components/copilot/storage.ts) and always read defensively, so the
-- database only checks that it is an array. The server caps a thread at 40
-- messages / about 200 KB and keeps the newest conversations per plan
-- (free 5, pro 100) per context.
--
-- Apply after 20261218140000_dataset_slugs.sql. Idempotent.

create table if not exists public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  dataset_id uuid references public.datasets (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  messages jsonb not null default '[]'::jsonb check (jsonb_typeof(messages) = 'array'),
  -- Lets the history list show "6 messages" without reading every thread's jsonb.
  message_count integer generated always as (jsonb_array_length(messages)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists chat_threads_owner_context_idx
  on public.chat_threads (owner_id, dataset_id, updated_at desc);

-- Deleting a dataset cascades through this column.
create index if not exists chat_threads_dataset_id_idx
  on public.chat_threads (dataset_id)
  where dataset_id is not null;

drop trigger if exists chat_threads_set_updated_at on public.chat_threads;
create trigger chat_threads_set_updated_at
  before update on public.chat_threads
  for each row execute function public.set_updated_at();

alter table public.chat_threads enable row level security;

-- Signed-in users only; anonymous (not signed in) callers get nothing.
revoke all on public.chat_threads from anon;

drop policy if exists "Owners can read their chat threads" on public.chat_threads;
create policy "Owners can read their chat threads"
  on public.chat_threads for select
  to authenticated
  using ((select auth.uid()) = owner_id);

-- A thread about a dataset must point at a dataset the caller owns.
drop policy if exists "Owners can create chat threads" on public.chat_threads;
create policy "Owners can create chat threads"
  on public.chat_threads for insert
  to authenticated
  with check (
    (select auth.uid()) = owner_id
    and (
      dataset_id is null
      or exists (
        select 1 from public.datasets d
        where d.id = dataset_id and d.owner_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Owners can update their chat threads" on public.chat_threads;
create policy "Owners can update their chat threads"
  on public.chat_threads for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and (
      dataset_id is null
      or exists (
        select 1 from public.datasets d
        where d.id = dataset_id and d.owner_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Owners can delete their chat threads" on public.chat_threads;
create policy "Owners can delete their chat threads"
  on public.chat_threads for delete
  to authenticated
  using ((select auth.uid()) = owner_id);
