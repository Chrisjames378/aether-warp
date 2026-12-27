# Supabase Science Evidence Schema — RLS Review Plan

**Target:** `sfxfzkrzuhveplcvvrix`  
**Current state:** six existing engineering workspace tables; RLS enabled; tables currently contain zero rows.  
**Proposal:** `docs/SUPABASE_SCIENCE_EVIDENCE_SCHEMA_PROPOSAL.sql`  
**Status:** draft only; not applied to the live database.

## Required migration workflow

1. Recheck the project schema and migration history immediately before implementation.
2. Create a proper migration using the installed Supabase CLI's `supabase migration new` workflow. Do not rename the proposal SQL into a migration or invent a timestamp.
3. Apply only to an isolated local/test database or an explicitly approved development branch.
4. Run the database test suite and advisors. Do not apply to the production project without separate explicit approval.
5. Confirm Data API exposure settings and explicit grants; RLS alone does not grant table access.
6. Generate and review TypeScript database types after the schema is accepted.

## Authorization cases that must pass

| Request context | Expected result |
|---|---|
| Anonymous SELECT/INSERT/UPDATE/DELETE | Denied or no rows |
| Authenticated project owner SELECT | Own project records only |
| Authenticated project owner INSERT | Allowed only when `owner_id = auth.uid()` and project ownership matches |
| Authenticated project owner UPDATE | Allowed only within the same owned project; ownership cannot be reassigned |
| Authenticated project owner DELETE | Allowed for ordinary evidence records only |
| Authenticated non-owner | No read or write access to another owner's project |
| Cross-project claim/source link | Rejected by composite foreign keys |
| Event UPDATE/DELETE | Denied by table grants and absence of policies |
| Retracted evidence linked to a claim | Application assessment must block it |
| Service role / privileged server access | Never exposed to the browser; audited server-side use only |

## Additional checks

- RLS enabled on every new table in the exposed `public` schema.
- No policy relies on editable `user_metadata`.
- No `SECURITY DEFINER` function is required by the proposal.
- Verify UPDATE operations also have a matching SELECT policy.
- Ensure all same-project foreign-key constraints use a composite project key.
- Confirm `science_evidence_events` has SELECT/INSERT grants only for authenticated clients.
- Check JSONB payload size and array lengths at the API boundary; database type checks alone do not enforce all application limits.
- Add storage policies separately if source documents are ever captured; keep private documents out of public buckets.
- Test concurrent updates and append-only history semantics; a table named events is not cryptographically tamper-proof.
- Run advisors and inspect indexes against actual query plans before adding speculative indexes.

## Important limitations

The proposal's initial authorization model is project-owner-only. It does not implement shared team membership. If the product later supports collaborators, define a membership table and explicit role model before broadening policies.

Append-only client grants prevent ordinary client UPDATE/DELETE, but database owners and privileged service roles can still alter data. For stronger tamper evidence, add server-side signatures or an independently stored hash chain and audit privileged access. A SHA-256 value supplied by a client does not prove source authenticity.
