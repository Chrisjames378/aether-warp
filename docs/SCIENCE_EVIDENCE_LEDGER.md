# Science Evidence Ledger and Learning Assessments

## Purpose

The evidence ledger gives Aether Warp specialists a common, auditable way to distinguish source material, scientific claims, assumptions, model outputs and agent assertions. The learning assessment contract records whether a specialist has demonstrated a curriculum objective against evidence.

This is a source-code contract and validation layer only. It is not a live literature crawler, a database, a digital signature system, an accreditation scheme, or proof that a claim is true.

## Evidence source record

Each source record captures:

- Stable source ID, title, authors or issuing organisation, and HTTPS URL.
- Publication date where known and the date the project retrieved/reviewed the source.
- DOI where available, evidence type, and whether peer review is confirmed.
- Methods or source methodology, the population/system studied, and sample size where applicable.
- Explicit limitations and current lifecycle status (active, needs-review, superseded, retracted).
- Optional SHA-256 digest of the captured source content.

The digest is useful for detecting later byte changes only when the project actually computes it from captured content. A supplied digest is not independently authenticated by this module. Metadata validation does not prove that a URL is authoritative, that a paper exists, or that the content supports a claim.

## Claim and evidence rules

Claims are labelled as observations, measured results, derived results, hypotheses, simulation outputs or agent assertions. Each claim carries linked source IDs, assumptions, uncertainty, review status and reviewer metadata.

The assessment function:

- Blocks missing source references and claims linked to retracted sources.
- Excludes non-active sources from the usable-source count.
- Flags superseded or stale-review sources, non-peer-reviewed research sources, agent assertions, missing assumptions and undocumented uncertainty.
- Returns review-required rather than a numerical confidence score. A linked source is not proof, and this module does not automatically promote claims to supported status.

Specialists must inspect the full source, check methods and limitations, seek independent evidence, reproduce consequential calculations and retain contradictory findings. Engineering safety decisions remain subject to authorised human review and applicable standards.

## Learning assessments

Every curriculum objective can be assessed against a stable objective ID. A passing recorded demonstration requires:

- A result for every objective in the module.
- A demonstrated outcome and score of at least 3/4.
- At least one evidence reference and written feedback for each objective.
- A named assessor and assessment date.

A passed record is labelled assessed, not mastered. It does not fine-tune model weights, establish persistent provider memory, prove transfer to unseen tasks, or certify engineering competence. A due date can force reassessment. Evidence and assessments should be refreshed when source status changes, standards are revised, or the agent fails a later benchmark.

## Current integration boundary

The current implementation is deliberately storage-agnostic and process-independent. It provides typed records, metadata validation, claim-linkage screening and learning-assessment evaluation. It does not write to Supabase or another persistent store.

Before persistent activation, implement a reviewed migration and API with:

1. Authenticated project membership and role-based read/write policies.
2. Append-only version history for source records, claims, assessments and reviewer dispositions.
3. Immutable event/audit records with server-generated timestamps and actor identity.
4. Private storage for captured source documents, checksum calculation on ingestion and retention controls.
5. Row-level tenant/project isolation, same-project foreign-key constraints and tests for anonymous/cross-project access.
6. Explicit human review workflow for contested/retracted evidence and high-consequence engineering claims.

Do not store provider secrets, raw prompts, private personal data or unrestricted full-text copyrighted papers in the ledger. Store metadata and permitted excerpts/links; respect source licences and retention terms.

## Completion measures

Report separate counts for source metadata completeness, claims with traceable evidence, claims awaiting review, curriculum objectives assessed, overdue assessments and unresolved contradictions. Do not collapse these into a single percentage that could be mistaken for scientific certainty, spacecraft readiness or cryosleep success.
