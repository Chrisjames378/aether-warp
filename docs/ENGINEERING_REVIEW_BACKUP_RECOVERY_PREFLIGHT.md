# Engineering review backup recovery preflight

## Purpose

`server/engineeringReviewBackupRecovery.ts` adds a bounded, read-only verifier for a versioned engineering-review backup. It bridges the immutable backup artifact contract to the signed checkpoint-history and audit-chain verifiers.

## Verification sequence

1. Reject empty payloads and payloads larger than 25 MiB.
2. Validate artifact schema, project UUID, positive sequence, checkpoint digest, payload SHA-256, exact byte length, UTC creation time and deterministic storage key.
3. Compare the artifact project, sequence and checkpoint digest with a separately supplied independent anchor; require its UTC update time to exactly match the artifact creation time.
4. Decode UTF-8 in fatal mode and parse JSON.
5. Require a version-1 envelope containing non-empty event and checkpoint arrays.
6. Require the first event and latest checkpoint to match the artifact project; require the latest checkpoint sequence to match the artifact sequence.
7. Verify the complete event hash-chain, contiguous signed checkpoint history, trusted public-key validity and exact latest checkpoint fingerprint against the independent anchor.

The result distinguishes verified, invalid artifact, invalid JSON, invalid envelope, anchor mismatch and recovery failure. It returns no success state when any verification stage fails.

## Explicit limits

- This is a local preflight verifier, not a restore engine. It does not write data, fetch remote objects, authenticate a storage provider, perform database transactions or replace live records.
- The trusted public-key list and independent anchor are caller-supplied; their independent custody and authenticity are not established by this function.
- The checkpoint's signed issue time is not an independently trusted timestamp.
- JSON parsing does not authenticate the truth of engineering evidence or reviewer statements.
- No storage provider, Supabase bucket, Cloudflare R2, KMS/HSM, restore scheduler or production recovery endpoint is wired.
- A successful result means the supplied bytes are internally consistent and match the supplied anchor/trust inputs; it is not a spacecraft safety approval or a claim that the application can be restored in production.

## Validation

The focused tests cover a valid signed export, altered payload bytes, project/sequence anchor mismatch, invalid UTF-8, malformed JSON, unsupported/empty envelope and untrusted signing key. CI on the branch remains the authority for TypeScript, full test-suite and production-build status.
