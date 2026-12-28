-- DESIGN PROPOSAL ONLY — NOT A LIVE MIGRATION.
-- Target project: sfxfzkrzuhveplcvvrix
-- Do not apply without an isolated Supabase branch, schema review, and explicit approval.
--
-- Security model:
-- * Browser roles receive no table privileges and no RLS policies.
-- * A trusted server adapter may append/read with a server-only service-role credential.
-- * The server must authenticate both reviewer access tokens independently before INSERT.
-- * A transaction-scoped advisory lock serializes appends per project.
-- * The trigger checks the expected chain head and assigns a monotonically increasing sequence.
-- * Unique constraints provide database-enforced event and idempotency uniqueness.
-- * UPDATE/DELETE are rejected by a trigger; TRUNCATE is not granted.
-- * The trigger is SECURITY INVOKER; no SECURITY DEFINER function is introduced.

create table public.engineering_review_audit_events (
  project_id uuid not null references public.engineering_projects(id) on delete restrict,
  sequence_no bigint not null check (sequence_no > 0),
  event_id uuid not null,
  idempotency_key text not null check (idempotency_key ~ '^[A-Za-z0-9._:-]{16,128}$'),
  reviewer_ids uuid[] not null check (
    cardinality(reviewer_ids) = 2
    and array_position(reviewer_ids, null) is null
    and reviewer_ids[1] <> reviewer_ids[2]
  ),
  review_payload jsonb not null check (jsonb_typeof(review_payload) = 'object'),
  occurred_at timestamptz not null,
  previous_hash text not null check (previous_hash ~ '^[a-f0-9]{64}$'),
  event_hash text not null check (event_hash ~ '^[a-f0-9]{64}$'),
  inserted_at timestamptz not null default now(),
  primary key (project_id, sequence_no),
  unique (project_id, event_id),
  unique (project_id, idempotency_key)
);

alter table public.engineering_review_audit_events enable row level security;

-- No anon/authenticated policies and no browser grants. Server access is through
-- a server-only credential; never ship the service-role key to a browser/client.
revoke all on public.engineering_review_audit_events from public, anon, authenticated;
grant select, insert on public.engineering_review_audit_events to service_role;
revoke update, delete, truncate, references, trigger
  on public.engineering_review_audit_events from service_role;

create or replace function public.enforce_engineering_review_audit_append()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  latest_sequence bigint;
  latest_hash text;
begin
  -- Serialize all appends for this project within the current transaction.
  perform pg_advisory_xact_lock(hashtextextended(new.project_id::text, 0));

  select sequence_no, event_hash
    into latest_sequence, latest_hash
    from public.engineering_review_audit_events
   where project_id = new.project_id
   order by sequence_no desc
   limit 1;

  if latest_sequence is null then
    latest_sequence := 0;
    latest_hash := repeat('0', 64);
  end if;

  if new.sequence_no is not null and new.sequence_no <> latest_sequence + 1 then
    raise exception 'Audit sequence conflict; reload the chain head and retry.';
  end if;
  if new.previous_hash <> latest_hash then
    raise exception 'Audit previous hash does not match the current project chain head.';
  end if;

  new.sequence_no := latest_sequence + 1;
  return new;
end;
$$;

create trigger engineering_review_audit_append_guard
before insert on public.engineering_review_audit_events
for each row execute function public.enforce_engineering_review_audit_append();

create or replace function public.reject_engineering_review_audit_mutation()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  raise exception 'Engineering review audit events are append-only.';
end;
$$;

create trigger engineering_review_audit_no_update_delete
before update or delete on public.engineering_review_audit_events
for each row execute function public.reject_engineering_review_audit_mutation();

-- IMPORTANT:
-- 1. This does not authenticate reviewers. The application must call Supabase
--    Auth for each bearer token and enforce operator/admin roles before INSERT.
-- 2. The server must calculate event_hash from the exact canonical event payload and
--    use the returned sequence/head for the next append.
-- 3. The trigger serializes writes and checks the previous hash, but it does not
--    recompute SHA-256 in PostgreSQL. The independent verifier must check hashes.
-- 4. A privileged database owner/superuser can disable triggers or rewrite rows.
--    Add signed checkpoints stored outside this database for stronger assurance.
-- 5. Review the project's actual grants/default privileges and run the RLS,
--    concurrency, retry, replay, and restore tests in an isolated branch first.
