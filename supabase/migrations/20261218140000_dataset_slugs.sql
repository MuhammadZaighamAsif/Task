-- Readable URLs for spreadsheets: /dashboard/data/customers-and-invoices
-- instead of /dashboard/data/<uuid>.
--
-- Adds datasets.slug (unique per owner), fills it from each existing name
-- ("Customers & invoices" -> "customers-and-invoices", duplicates get -2, -3, ...),
-- then makes it required. The app generates the slug for new and renamed datasets.
-- Old links that use the id keep working (the page redirects them).

alter table public.datasets add column if not exists slug text;

-- Backfill without touching updated_at (the "recently updated" order must not change).
alter table public.datasets disable trigger datasets_set_updated_at;

with named as (
  select
    id,
    owner_id,
    created_at,
    coalesce(
      nullif(
        trim(both '-' from left(
          regexp_replace(replace(lower(name), '&', ' and '), '[^a-z0-9]+', '-', 'g'),
          60
        )),
        ''
      ),
      'spreadsheet'
    ) as base
  from public.datasets
  where slug is null
),
ranked as (
  select id, base, row_number() over (partition by owner_id, base order by created_at, id) as n
  from named
)
update public.datasets d
set slug = case when r.n = 1 then r.base else r.base || '-' || r.n end
from ranked r
where d.id = r.id;

alter table public.datasets enable trigger datasets_set_updated_at;

alter table public.datasets alter column slug set not null;

alter table public.datasets
  add constraint datasets_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80);

create unique index if not exists datasets_owner_slug_key on public.datasets (owner_id, slug);
