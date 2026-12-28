# Fleet requirement traceability baseline

## Scope

The requirement baseline creates 14 stable engineering requirement shells for each of the six Aegis-Yard vessel records: 84 total. Domains cover identity, geometry, mass, crew, propulsion, electrical power, thermal control, communications, structures/loads, CAD revision, life support, radiation protection, mission profile and verification.

## Status and controls

- All 84 records start at `needs-evidence`, with empty evidence references and `sourceBasis: hypothesis`.
- No record is marked verified. The baseline does not infer actual requirements or acceptance values from illustrative calculator defaults.
- Each requirement includes a verification method and a draft acceptance criterion that must be tailored and approved by the project engineering authority.
- Evidence references require HTTPS, SHA-256, evidence class and revision metadata.
- Defect records have stable vessel/requirement links, severity and open/contained/awaiting-review states.
- Review records require two distinct reviewer identifiers, evidence references and rationale. The data shape explicitly does not authenticate those identities.
- This is an in-memory/static baseline only. No durable review history, access control or authenticated reviewer identity is wired. Agents must not mark requirements verified or close defects.

## Release boundary

A requirement may only progress after project-specific acceptance criteria, revision-bound evidence, independent human review and authenticated audit storage are implemented. A successful schema validation is not a design verification, safety approval, or flight-readiness statement.


## Scoped evidence ownership checks

- `ScopedRequirementEvidenceRecord` adds an explicit vessel ID and requirement ID to each evidence metadata record.
- `validateScopedRequirementEvidenceBindings` resolves each evidence ID against a supplied registry, rejects missing or duplicate records, validates the source metadata, and enforces exact vessel and requirement ownership.
- `validateIndependentReviewRecord` and `validateEngineeringDefectRecord` accept an optional registered-source collection. When supplied, their evidence IDs are resolved and scope-checked; callers that omit the registry receive only the original structural checks.
- This remains in-memory validation. It does not authenticate source publishers/reviewers, fetch or hash artifact bytes, or persist an audit trail. A durable, authenticated evidence registry remains a release requirement.


## Authenticated independent-review validation

- Added `server/engineeringReviewAuth.ts` with `validateAuthenticatedIndependentReview`.
- The helper accepts only two server-verified Supabase workspace identities, requires distinct user UUIDs, requires operator/admin roles, and checks that the recorded reviewer IDs match those identities in the same order.
- It also invokes the scoped evidence validator, so every review source must resolve to exactly one registered record for the same vessel and requirement.
- Security boundary: the helper is not yet wired into an HTTP review-submission endpoint or durable audit store. Callers must obtain each identity by independently verifying a separate Supabase access token with `verifySupabaseAccessToken`; never pass client-supplied identity objects. Until endpoint integration and persistence are complete, existing review records remain self-attested.


### Independent token verification helper

- Extended `server/engineeringReviewAuth.ts` with `authenticateAndValidateIndependentReview`.
- The helper rejects identical or missing access tokens, performs two separate fresh Supabase Auth `/auth/v1/user` lookups, and fails closed if either lookup fails.
- Only the two returned server-verified identities are passed into the reviewer-role, distinct-user, ordered-ID and scoped-evidence checks.
- The helper is a validation primitive, not a deployed review endpoint. It does not itself persist records, authenticate the HTTP caller, prevent replay, or create an immutable audit trail. Do not treat a successful validation result as a saved review.


### Review audit-chain integrity primitives

- Added `server/engineeringReviewAudit.ts` with deterministic canonical JSON hashing, SHA-256 event hashes, previous-event hash linking, distinct reviewer identity checks, review/actor matching, UTC timestamp validation and idempotency-key format checks.
- Added chain verification for event-content tampering, broken links, duplicate event IDs and duplicate idempotency keys.
- Tests cover valid multi-event chains, payload tampering, duplicate identities, mismatched actor IDs and duplicate keys.
- This is a tamper-evidence primitive, not durable storage or a digital signature. A privileged database operator could rewrite the entire chain; production use needs transactional database uniqueness, server-held signing/HMAC keys or an independently anchored checkpoint, access logging and concurrency tests. No endpoint or database migration was added or applied.
