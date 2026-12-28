# Engineering review audit storage — isolated database test plan

**Status:** design and test plan only. The SQL in `ENGINEERING_REVIEW_AUDIT_STORAGE_PROPOSAL.sql` has not been applied.
**Target project:** `sfxfzkrzuhveplcvvrix`.

## Required preconditions

1. Create a disposable Supabase branch or local database from the current reviewed schema.
2. Generate a formal migration with the installed Supabase CLI; do not treat the proposal file as a migration.
3. Inspect existing role grants, default privileges, RLS state, project ownership constraints and migration history.
4. Confirm the server-only credential is stored only in the backend environment and never exposed through Vite/client variables.
5. Add an adapter that authenticates both reviewer access tokens independently before it uses the service-role connection. The service role itself does not prove the two reviewers' identities.

## Database tests

| Case | Expected result |
|---|---|
| Anonymous SELECT/INSERT | Denied |
| Authenticated browser SELECT/INSERT/UPDATE/DELETE | Denied |
| Server insert for a valid project, first event | Sequence 1, genesis previous hash |
| Server insert with matching previous hash | Next sequential event |
| Wrong previous hash | Rejected by append trigger |
| Caller supplies stale sequence | Rejected |
| Concurrent appends for same project | Serialized; one stale-head attempt must reload/retry |
| Concurrent appends for different projects | Independent chains |
| Repeated project/event ID | Unique constraint rejects duplicate |
| Repeated project/idempotency key | Unique constraint rejects replay |
| Reviewer array contains NULL or duplicate UUIDs | Rejected by table constraint |
| UPDATE/DELETE | Rejected by append-only trigger |
| TRUNCATE by service role | Denied by grant |
| Project does not exist | Foreign key rejects event |
| Review actor IDs do not match authenticated reviewers | Application rejects before insert |
| Altered payload/hash on readback | Application chain verifier reports integrity failure |

## Application and recovery tests

- Test two fresh Auth lookups; invalid/expired token, network timeout, duplicate token, same user on two tokens, and insufficient app_metadata role must all fail closed.
- Bind each review to a project and validate every evidence reference against the registered project/vessel/requirement scope before persistence.
- Calculate the event digest from the exact canonical event representation and compare the stored event on readback.
- Make retry behavior idempotent: on a unique-key conflict, fetch the existing event and return it only if its canonical payload exactly matches the attempted event; otherwise report a conflict.
- Test client disconnects and transaction rollback; no partially appended event may be visible.
- Restore a database backup into an isolated environment and verify every project chain from the genesis hash.
- Add external signed checkpoints (KMS/HMAC or asymmetric signature) and store them outside this database before describing the audit as resistant to privileged database rewriting.

## Release gate

Do not wire a public submission endpoint or apply this proposal to production until the isolated migration, database concurrency/replay tests, backend credential boundary, two-person identity checks, readback verification, restore test and independent checkpoint design are reviewed and pass. A successful SHA-256 chain check alone is not a signature or proof that the underlying evidence is true.
