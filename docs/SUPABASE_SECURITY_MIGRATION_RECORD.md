# Supabase engineering workspace security migration record

Project: `sfxfzkrzuhveplcvvrix`  
Database: PostgreSQL 17  
Applied migration versions: `20261227105220`, `20261227105309`

This file records the SQL applied to the selected Supabase project. It is a source ledger, not a substitute for CLI-generated files under `supabase/migrations/`. The formal migration files should be generated with the Supabase CLI and committed when that CLI workflow is available.

## 20261227105220 — enforce same-project links for child records

```sql
drop policy if exists "owners manage blueprint annotations" on public.blueprint_annotations;
create policy "owners manage blueprint annotations"
on public.blueprint_annotations
for all
to authenticated
using (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.engineering_projects p
    where p.id = blueprint_annotations.project_id
      and p.owner_id = (select auth.uid())
  )
  and exists (
    select 1 from public.blueprint_sheets s
    where s.id = blueprint_annotations.sheet_id
      and s.project_id = blueprint_annotations.project_id
      and s.owner_id = (select auth.uid())
  )
)
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.engineering_projects p
    where p.id = blueprint_annotations.project_id
      and p.owner_id = (select auth.uid())
  )
  and exists (
    select 1 from public.blueprint_sheets s
    where s.id = blueprint_annotations.sheet_id
      and s.project_id = blueprint_annotations.project_id
      and s.owner_id = (select auth.uid())
  )
);

drop policy if exists "owners manage engineering reviews" on public.engineering_reviews;
create policy "owners manage engineering reviews"
on public.engineering_reviews
for all
to authenticated
using (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.engineering_projects p
    where p.id = engineering_reviews.project_id
      and p.owner_id = (select auth.uid())
  )
  and (
    model_id is null
    or exists (
      select 1 from public.spacecraft_models m
      where m.id = engineering_reviews.model_id
        and m.project_id = engineering_reviews.project_id
        and m.owner_id = (select auth.uid())
    )
  )
)
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.engineering_projects p
    where p.id = engineering_reviews.project_id
      and p.owner_id = (select auth.uid())
  )
  and (
    model_id is null
    or exists (
      select 1 from public.spacecraft_models m
      where m.id = engineering_reviews.model_id
        and m.project_id = engineering_reviews.project_id
        and m.owner_id = (select auth.uid())
    )
  )
);
```

## 20261227105309 — revoke excess workspace table privileges

```sql
revoke all privileges on table
  public.engineering_projects,
  public.spacecraft_models,
  public.blueprint_sheets,
  public.blueprint_annotations,
  public.engineering_reviews,
  public.project_activity
from anon, authenticated, service_role;

grant select, insert, update, delete on table
  public.engineering_projects,
  public.spacecraft_models,
  public.blueprint_sheets,
  public.blueprint_annotations,
  public.engineering_reviews,
  public.project_activity
to authenticated, service_role;

alter default privileges in schema public
  revoke all on tables from anon, authenticated;

alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated, service_role;
```

## Verification performed

- Read back `pg_policies` for the two changed policies; confirmed annotation → sheet project equality and review → model project equality.
- Queried `information_schema.role_table_grants` for all six tables; no `anon` grants remain. `authenticated` and `service_role` have CRUD only; no TRUNCATE, REFERENCES or TRIGGER grants.
- Queried Supabase project issues after the migrations. Security and health checks completed without findings. Performance returned 13 informational unused-index notices because the workspace tables are currently empty; no indexes were removed.
- No rows were inserted, updated or deleted during these checks.
- Application-level Supabase Auth, owner-isolation browser tests, private CAD Storage policies and app data synchronization remain unimplemented release gates.
