-- Free trial tracking and the weekly data health report.
--
-- profiles.trial_used_at     set by the Stripe webhook (service role) when a subscription
--                            with a trial is created; a user who has it is not offered another.
-- profiles.weekly_report     the user's opt-in for the weekly health report email (Pro only;
--                            the cron job checks the plan again before sending).
-- profiles.last_report_sent_at  stamped by the cron job (service role) after a send.
--
-- Users may change only weekly_report; plan, trial and report bookkeeping stay server-only.
-- The app treats a missing column as "trial not offered / reports off", so it keeps working
-- before this is applied.

alter table public.profiles add column if not exists trial_used_at timestamptz;
alter table public.profiles add column if not exists weekly_report boolean not null default false;
alter table public.profiles add column if not exists last_report_sent_at timestamptz;

-- The existing row-level policies still apply (own row only). Column grants are additive.
grant update (weekly_report) on public.profiles to authenticated;

-- The cron job looks up opted-in users; keep that cheap as the table grows.
create index if not exists profiles_weekly_report_idx
  on public.profiles (last_report_sent_at)
  where weekly_report;
