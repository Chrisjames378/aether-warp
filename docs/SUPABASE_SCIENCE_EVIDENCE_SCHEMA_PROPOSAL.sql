-- DESIGN PROPOSAL ONLY — NOT APPLIED TO SUPABASE.
-- Review against the current project schema and migration workflow before use.
-- Project: sfxfzkrzuhveplcvvrix
--
-- Intended to extend the existing engineering_projects ownership model.
-- Every exposed table enables RLS and scopes rows to the owning project owner.
-- No SECURITY DEFINER functions are introduced.

create table public.science_evidence_sources (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.engineering_projects(id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users(id),
  source_key text not null,
  title text not null check (char_length(title) between 1 and 500),
  authors_or_organisation text not null,
  source_url text not null check (source_url ~ '^https://'),
  doi text,
  published_at date,
  retrieved_at date not null default current_date,
  evidence_type text not null check (evidence_type in ('primary-study','systematic-review','peer-reviewed-review','standard','official-guidance','dataset','preprint','technical-report','other')),
  peer_reviewed boolean not null default false,
  methods text not null,
  population_or_system text not null,
  sample_size text,
  limitations jsonb not null default '[]'::jsonb check (jsonb_typeof(limitations) = 'array' and jsonb_array_length(limitations) > 0),
  content_sha256 text check (content_sha256 is null or content_sha256 ~ '^[a-fA-F0-9]{64}$'),
  source_status text not null default 'active' check (source_status in ('active','needs-review','superseded','retracted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, id),
  unique (project_id, source_key)
);

create table public.science_claims (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.engineering_projects(id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users(id),
  claim_key text not null,
  statement text not null check (char_length(statement) between 1 and 8000),
  claim_kind text not null check (claim_kind in ('observation','measured-result','derived-result','hypothesis','simulation-output','agent-assertion')),
  assumptions jsonb not null default '[]'::jsonb check (jsonb_typeof(assumptions) = 'array'),
  uncertainty text not null,
  review_status text not null default 'not-verified' check (review_status in ('draft','not-verified','supported-by-cited-evidence','contested','rejected')),
  reviewer_id uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, id),
  unique (project_id, claim_key)
);

create table public.science_claim_sources (
  project_id uuid not null references public.engineering_projects(id) on delete cascade,
  claim_id uuid not null,
  source_id uuid not null,
  owner_id uuid not null default auth.uid() references auth.users(id),
  relation_note text not null default '',
  created_at timestamptz not null default now(),
  primary key (project_id, claim_id, source_id),
  foreign key (project_id, claim_id) references public.science_claims(project_id, id) on delete cascade,
  foreign key (project_id, source_id) references public.science_evidence_sources(project_id, id) on delete cascade
);

create table public.science_learning_assessments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.engineering_projects(id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users(id),
  module_id text not null,
  objective_results jsonb not null default '[]'::jsonb check (jsonb_typeof(objective_results) = 'array'),
  assessment_status text not null default 'not-reviewed' check (assessment_status in ('not-reviewed','in-progress','assessed','needs-refresh')),
  assessor_id uuid references auth.users(id),
  assessed_at timestamptz,
  next_review_due date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.cryosleep_evidence_reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.engineering_projects(id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users(id),
  workstream_id text not null,
  reviewed_criteria jsonb not null default '[]'::jsonb check (jsonb_typeof(reviewed_criteria) = 'array'),
  evidence_source_ids jsonb not null default '[]'::jsonb check (jsonb_typeof(evidence_source_ids) = 'array'),
  independent_reviewer_ids jsonb not null default '[]'::jsonb check (jsonb_typeof(independent_reviewer_ids) = 'array'),
  unresolved_contradictions integer not null default 0 check (unresolved_contradictions >= 0),
  limitations_and_negative_findings jsonb not null default '[]'::jsonb check (jsonb_typeof(limitations_and_negative_findings) = 'array'),
  review_date date not null default current_date,
  human_cryosleep_status text not null default 'not-demonstrated' check (human_cryosleep_status = 'not-demonstrated'),
  created_at timestamptz not null default now()
);

-- Append-only event record. Clients may read/insert their project events but may not
-- update or delete them. Server-side event signing/actor verification remains a
-- separate application responsibility.
create table public.science_evidence_events (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.engineering_projects(id) on delete cascade,
  actor_id uuid not null default auth.uid() references auth.users(id),
  event_type text not null,
  entity_type text not null,
  entity_id uuid,
  event_payload jsonb not null default '{}'::jsonb check (jsonb_typeof(event_payload) = 'object'),
  created_at timestamptz not null default now()
);

alter table public.science_evidence_sources enable row level security;
alter table public.science_claims enable row level security;
alter table public.science_claim_sources enable row level security;
alter table public.science_learning_assessments enable row level security;
alter table public.cryosleep_evidence_reviews enable row level security;
alter table public.science_evidence_events enable row level security;

-- Owner-only policies. Shared team membership is deliberately not assumed.
create policy "project owners manage science sources" on public.science_evidence_sources
  for all to authenticated
  using (exists (select 1 from public.engineering_projects p where p.id = project_id and p.owner_id = (select auth.uid())))
  with check (owner_id = (select auth.uid()) and exists (select 1 from public.engineering_projects p where p.id = project_id and p.owner_id = (select auth.uid())));

create policy "project owners manage science claims" on public.science_claims
  for all to authenticated
  using (exists (select 1 from public.engineering_projects p where p.id = project_id and p.owner_id = (select auth.uid())))
  with check (owner_id = (select auth.uid()) and exists (select 1 from public.engineering_projects p where p.id = project_id and p.owner_id = (select auth.uid())));

create policy "project owners manage claim source links" on public.science_claim_sources
  for all to authenticated
  using (exists (select 1 from public.engineering_projects p where p.id = project_id and p.owner_id = (select auth.uid())))
  with check (owner_id = (select auth.uid()) and exists (select 1 from public.engineering_projects p where p.id = project_id and p.owner_id = (select auth.uid())));

create policy "project owners manage learning assessments" on public.science_learning_assessments
  for all to authenticated
  using (exists (select 1 from public.engineering_projects p where p.id = project_id and p.owner_id = (select auth.uid())))
  with check (owner_id = (select auth.uid()) and exists (select 1 from public.engineering_projects p where p.id = project_id and p.owner_id = (select auth.uid())));

create policy "project owners manage cryosleep reviews" on public.cryosleep_evidence_reviews
  for all to authenticated
  using (exists (select 1 from public.engineering_projects p where p.id = project_id and p.owner_id = (select auth.uid())))
  with check (owner_id = (select auth.uid()) and exists (select 1 from public.engineering_projects p where p.id = project_id and p.owner_id = (select auth.uid())));

create policy "project owners read evidence events" on public.science_evidence_events
  for select to authenticated
  using (exists (select 1 from public.engineering_projects p where p.id = project_id and p.owner_id = (select auth.uid())));
create policy "project owners append evidence events" on public.science_evidence_events
  for insert to authenticated
  with check (actor_id = (select auth.uid()) and exists (select 1 from public.engineering_projects p where p.id = project_id and p.owner_id = (select auth.uid())));

-- Grant only the operations required by these policies. In particular, audit events
-- have no UPDATE/DELETE grants. Validate Data API exposure settings separately.
revoke all on public.science_evidence_sources, public.science_claims, public.science_claim_sources,
  public.science_learning_assessments, public.cryosleep_evidence_reviews, public.science_evidence_events
  from anon, authenticated;
grant select, insert, update, delete on public.science_evidence_sources, public.science_claims,
  public.science_claim_sources, public.science_learning_assessments, public.cryosleep_evidence_reviews
  to authenticated;
grant select, insert on public.science_evidence_events to authenticated;
