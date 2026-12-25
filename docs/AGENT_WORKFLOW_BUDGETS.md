# Aggregate Agent Workflow Budgets

## Purpose

The AgentWorkflowBudget utility provides a workflow-scoped admission ledger for coordinating reservations across multiple agent stages, including parallel primary, verifier, red-team, and reviewer calls. It is designed to complement per-provider response ceilings and per-dispatch admission checks.

## Accounting model

- A caller creates one ledger for one workflow and supplies aggregate limits for total tokens, native tool calls, and USD cost.
- Each stage reserves estimated maximum usage before it starts. Reservations count against capacity immediately, so concurrent stages cannot independently spend the same remaining headroom.
- A successful stage settles its reservation with provider-reported usage. Unused reservation capacity is released.
- A failed or cancelled stage releases its reservation in a finally path.
- Actual usage is recorded even when it exceeds its reservation. The settlement result reports both reservation overrun and aggregate-limit breach; it never hides provider-reported usage.
- Unknown, duplicate, malformed, or already-settled reservation IDs are rejected.
- Snapshots separate committed actual usage from outstanding estimates. Estimates are never represented as actual consumption.

## Important limitations

This is currently a tested accounting primitive, not yet wired into every agent route, council stage, autonomous cycle, streaming dispatch, or native-tool round. Existing route-specific safeguards remain separate until each workflow is migrated and covered by integration tests.

The ledger is in-memory and scoped to the object instance. It is not durable across process restarts, shared across multiple server instances, a provider-enforced spend cap, a billing source of truth, or a guarantee that a provider will stop generation at the reserved amount. Provider-reported token and cost values may be unavailable or approximate; callers must preserve unknown values as unknown rather than inventing usage.

The existing per-response output-token ceiling remains a separate control. Aggregate token/cost limits require explicit reservation estimates and settlement from the caller.

## Integration acceptance criteria

1. Create one ledger at the authenticated workflow boundary, not one per agent stage.
2. Derive limits from server-side policy; never trust client-supplied limits.
3. Reserve each stage before provider inference and include input/output estimates, tool-call ceilings, and a conservative cost ceiling.
4. Settle from provider-reported usage; if a provider does not report a field, mark it unavailable and do not silently substitute zero.
5. Release every outstanding reservation on failure, timeout, cancellation, and disconnect.
6. Propagate budget exhaustion as a non-success workflow state and prevent subsequent stages from starting.
7. Cover primary/verifier/critic concurrency, retries, fallback, tool rounds, streaming, and autonomous-cycle paths with integration tests.
8. Add durable, authenticated accounting only after a dedicated Aether Warp data environment and reviewer identity controls are approved.

## Safety boundary

Budget accounting limits resource admission and improves observability. It does not validate physics, establish scientific evidence, certify a spacecraft design, or prove any warp/FTL capability. Hypotheses and simulations must remain labelled as such.
