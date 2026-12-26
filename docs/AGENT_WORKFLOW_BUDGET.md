# Agent Workflow Budget Enforcement

## Aggregate admission and fail-closed behaviour

`AgentWorkflowBudget` is a process-local admission ledger for one workflow. It accounts for token estimates, tool-call ceilings and estimated USD cost across sequential and concurrent stages.

- Reservations are admitted only when committed usage plus all outstanding reservations fit every configured aggregate limit.
- Settlements use the usage supplied by the caller. Estimates are not relabelled as provider-reported consumption.
- Budgeted ensemble stages currently make at most one provider attempt. Intermediate fallback failures do not expose trustworthy partial usage in the current adapters, so silently retrying would make the stage's eventual successful settlement undercount possible billable work. Failed stages are conservatively charged at the full reservation. Direct, non-budgeted calls retain the normal bounded provider fallback chain.
- When a provider stage fails before trustworthy usage is available, the ensemble conservatively settles the full reservation instead of releasing it. This may overstate actual consumption, but prevents failed/partially billed requests from reopening budget headroom. If accounting itself cannot be completed safely, the reservation remains active and blocks further admission.
- If a stage exceeds its reservation, or its settlement plus other active reservations breaches any aggregate limit, the workflow latches a breach.
- Once latched, the workflow rejects every new reservation, even if later settlements or releases would make the arithmetic appear to fit again. A breached workflow must be stopped and reviewed rather than silently resumed.
- Existing reservations may still be settled or released for accurate reconciliation.
- Snapshots expose `breachDetected`; `exhausted` is also true after a breach.

This is an application-level fail-closed control, not a provider-enforced spend cap. It is process-local and does not coordinate separate server instances or survive restarts. Provider-reported usage and confirmed billing may be unavailable; do not substitute estimates for either.

## Validation

The unit tests cover concurrent over-reservation, a breach latch that remains active after the other concurrent stage settles, overflow protection, reservation limits, strict usage validation and release behaviour.
