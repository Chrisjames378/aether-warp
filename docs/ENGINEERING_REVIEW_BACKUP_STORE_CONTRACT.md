# Engineering review backup store contract

Status: implementation contract and deterministic tests only. No storage provider is connected.

## Publication order

1. The caller prepares an immutable payload from an audit export that has already passed the event-chain and signed-checkpoint verification workflow.
2. `prepareEngineeringReviewBackupArtifact` validates project UUID, positive sequence, checkpoint digest, UTC creation time and a non-empty payload no larger than 25 MiB. It computes SHA-256 over the exact bytes and derives a content-addressed object key.
3. `publishEngineeringReviewBackup` reads the current independent project anchor. It accepts only the next sequence (or an idempotent retry of the already-published same anchor).
4. The adapter writes the object immutably. Reusing an object key with different bytes must fail.
5. The publisher reads the object back and verifies exact byte length and SHA-256 before attempting anchor advancement.
6. The adapter atomically compare-and-sets the anchor from the exact previously observed value to the new project/sequence/checkpoint digest.
7. If compare-and-set loses a race, the object remains an unanchored candidate. It must not be presented as the current backup; a later recovery/cleanup workflow can inspect it.

## Required adapter guarantees

- Immutable object writes, including collision detection.
- Durable read-after-write for the written object.
- Atomic per-project anchor compare-and-set.
- Strongly consistent anchor reads for conflict resolution.
- Private access controls and encryption at rest/in transit.
- Independent administrative/security boundary for the anchor, separate from the backup object and ordinary application database credentials.
- Auditable retention, versioning and deletion controls.

A generic object store plus an ordinary row in the same database does not automatically meet the independent-anchor threat model. The anchor needs a separate trust boundary, such as a separately administered account/service or externally witnessed append-only publication.

## Explicit limitations

This module defines a provider-neutral TypeScript contract and publication sequence. It does not connect Supabase, Cloudflare R2, S3, a KMS/HSM, a timestamp authority or any cloud provider. It does not authenticate the caller, encrypt payloads, verify review signatures, schedule backups, restore a database or prove the truth of engineering evidence. The caller must verify the exported event chain and checkpoint signatures before preparing a backup. A checkpoint signature's issue time is not an independently trusted timestamp.

## Tests

The in-memory reference adapter is checked by a reusable conformance harness in `tests/helpers/engineeringReviewBackupStoreContract.ts`. It exercises per-project anchor isolation, immutable-key collision rejection, exact readback, cross-project compare-and-set isolation and a concurrent compare-and-set race in which exactly one writer must win. Publisher tests additionally cover deterministic payload binding, successful publication and idempotent retry, readback failure, compare-and-set conflict, sequence skips, stale sequence handling, oversize/invalid metadata, payload tampering and rejection of a retry whose anchor timestamp differs. Run the same conformance harness against every future provider adapter before enabling it. These tests validate contract logic, not the durability, IAM, encryption or independent trust boundary of a real provider.
