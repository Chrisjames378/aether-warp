# Engineering review backup restore rehearsal planner

## Purpose

`server/engineeringReviewRestoreRehearsal.ts` converts a successful read-only backup recovery verification into a bounded, manual rehearsal checklist. It is a planning gate only: it does not fetch a backup, create a destination, import records, write application data, or execute a restore.

## Fail-closed gates

A plan is available only when all of the following are true:

- Recovery status is exactly `verified` and `valid` is true.
- Recovery payload SHA-256 and byte length match the supplied artifact metadata.
- The operator explicitly confirms the `isolated-rehearsal` mode.
- The destination is explicitly `isolated-nonproduction`.
- Destination and backup project IDs match exactly.
- Destination state is either empty with no anchor, or already anchored to the exact project, sequence, checkpoint digest and timestamp.
- Occupied, unknown, production, cross-project, and mismatched-anchor destinations are blocked.

## Plan contents

The returned manual steps require independent isolation confirmation, a fresh destination-state check, use of a disposable copy only, post-import read-back/hash verification if a separately authorised rehearsal is later performed, and independent human review.

Every result explicitly reports `execution: plan-only`, `mayWriteApplicationData: false`, and `mayOverwriteExistingData: false`. The planner never changes those guarantees. A ready plan is not production restore authorization, not a working restore engine, and not evidence of spacecraft engineering or safety approval.

## Validation

Tests cover the valid empty-target path, exact-anchor idempotent path, failed recovery, metadata mismatch, missing operator confirmation, production/unknown environment, cross-project target, occupied/unknown state, timestamp mismatch and inconsistent empty-target anchor. The branch CI workflow remains authoritative for type checking, the full test suite and production build.
