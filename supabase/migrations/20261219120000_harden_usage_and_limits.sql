-- Closes two ways around the plan limits.
--
-- 1. refund_usage() was callable by any signed-in user through the public API, so a user could give
--    themselves back as much daily usage as they liked. Refunds now go through refund_usage_for(),
--    which only the server (service role) can run.
--
-- 2. The limits on spreadsheets and rows were only checked by the Next.js routes. Row-level security
--    lets a user write to their own tables directly, so the database now refuses an insert that would go
--    over the plan. The routes still check first and give the friendly message; this is the backstop.
--
-- The numbers below must match src/lib/plans.ts (Free: 1 spreadsheet, 500 rows; Pro: 100 and 20,000).
-- If you change FREE_DATASET_LIMIT, change plan_limit() too.
--
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Refunds are server-only
-- ---------------------------------------------------------------------------
revoke execute on function public.refund_usage(text) from public, anon, authenticated;

create or replace function public.refund_usage_for(p_user uuid, p_kind text, p_day date default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.usage_counters
     set count = greatest(count - 1, 0)
   where user_id = p_user
     and kind = p_kind
     and day = coalesce(p_day, (now() at time zone 'utc')::date);
end;
$$;

revoke execute on function public.refund_usage_for(uuid, text, date) from public, anon, authenticated;
grant execute on function public.refund_usage_for(uuid, text, date) to service_role;

-- ---------------------------------------------------------------------------
-- 2. Plan limits enforced in the database
-- ---------------------------------------------------------------------------
create or replace function public.plan_limit(p_user uuid, p_what text)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when coalesce((select p.plan from public.profiles p where p.id = p_user), 'free') = 'pro' then
      case p_what when 'datasets' then 100 else 20000 end
    else
      case p_what when 'datasets' then 1 else 500 end
  end;
$$;

revoke execute on function public.plan_limit(uuid, text) from public, anon, authenticated;

create or replace function public.enforce_dataset_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- One signed-in user's inserts are checked one at a time, so two uploads at once cannot both slip in.
  perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text, 1));
  if (select count(*) from public.datasets d where d.owner_id = new.owner_id) >= public.plan_limit(new.owner_id, 'datasets') then
    raise exception 'dataset_limit_reached' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists datasets_enforce_limit on public.datasets;
create trigger datasets_enforce_limit
  before insert on public.datasets
  for each row execute function public.enforce_dataset_limit();

create or replace function public.enforce_row_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in select distinct n.dataset_id, n.owner_id from new_rows n loop
    perform pg_advisory_xact_lock(hashtextextended(r.dataset_id::text, 2));
    if (select count(*) from public.dataset_rows x where x.dataset_id = r.dataset_id) > public.plan_limit(r.owner_id, 'rows') then
      raise exception 'row_limit_reached' using errcode = 'P0001';
    end if;
  end loop;
  return null;
end;
$$;

drop trigger if exists dataset_rows_enforce_limit on public.dataset_rows;
create trigger dataset_rows_enforce_limit
  after insert on public.dataset_rows
  referencing new table as new_rows
  for each statement execute function public.enforce_row_limit();
