-- Workbook tabs: sheets imported together from one workbook stay linked, so the sheet page can show them as tabs
-- and the assistant can see the other tabs.
--
-- workbook_id   shared by every tab of one workbook (null for an ordinary spreadsheet)
-- tab_name      the sheet's own name in the workbook ("Orders"), shown on its tab
-- tab_position  left-to-right order of the tabs
--
-- Nothing else changes: each tab is still a spreadsheet of its own, with its own rows, history and undo.

alter table public.datasets add column if not exists workbook_id uuid;
alter table public.datasets add column if not exists tab_name text;
alter table public.datasets add column if not exists tab_position smallint not null default 0;

create index if not exists datasets_workbook_idx on public.datasets (owner_id, workbook_id) where workbook_id is not null;
