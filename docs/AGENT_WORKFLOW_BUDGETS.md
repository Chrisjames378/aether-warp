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

The ledger is now wired into the direct specialist-dispatch route as a first integration: the route reserves its 100,000-token ceiling, native-tool call ceiling, and remaining daily USD allowance before inference, then settles using the provider-reported token count, executed tool-call count, and cost. The response exposes committed usage, remaining capacity, and whether the reservation or aggregate limits were exceeded. The existing daily admission ledger remains a separate concurrency safeguard. This first integration is per direct dispatch; it does not yet share one ledger across a multi-stage council or autonomous cycle.

The ledger is in-memory and scoped to the object instance. It is not durable across process restarts, shared across multiple server instances, a provider-enforced spend cap, a billing source of truth, or a guarantee that a provider will stop generation at the reserved amount. Provider-reported token and cost values may be unavailable or approximate; callers must preserve unknown values as unknown rather than inventing usage. A failed ensemble request still settles any already committed primary-stage cost into the daily spend counter before returning an error.

The existing per-response output-token ceiling remains a separate control. Aggregate token/cost limits require explicit reservation estimates and settlement from the caller.

## Current integration status

- Direct specialist dispatch: integrated with one workflow-scoped reservation and provider-reported settlement.
- Council stages: integrated with one shared in-memory ledger across the sequential specialist stages. Each stage reserves token/tool/cost capacity before inference, settles with reported usage, and stops later stages when a reservation is exceeded or aggregate capacity is exhausted.
- Dual-model ensemble: integrated with one shared ledger across the sequential primary and verifier calls. The primary reserves token/tool/cost capacity before inference; the verifier reserves from the remaining balance. A reservation overrun halts the ensemble, and partial primary-stage cost is retained in daily spend if verification fails. The verifier is sequential, not parallel, and this endpoint does not add a separate Red-Team Critic stage.
- Autonomous research cycles: integrated with one shared in-memory ledger across the 13 sequential specialist stages. Each stage reserves capacity before inference and settles with provider-reported usage; overruns halt the cycle, and a budget halt cannot advance research progress or milestones.
- Streaming, retries, fallback attempts, and per-native-tool-round accounting: not yet integrated as one aggregate workflow. The current ensemble ledger settles the returned provider call result; failed intermediate fallback attempts are not yet individually charged to the workflow ledger.
- Budget snapshots are returned with direct-dispatch responses; they are ephemeral and do not persist after the request.



### Dual-model ensemble details

The `/api/fleet/ensemble` route creates one 50,000-token ledger with the role's configured native-tool call ceiling and the remaining daily USD allowance. The primary call reserves up to 25,000 tokens, its role-scoped tool ceiling, and half of the available cost allowance. The verifier then reserves up to 25,000 tokens, zero native-tool calls, and the remaining cost allowance. Both stages settle using the returned provider-reported usage. A reservation overrun blocks the next stage. If the primary succeeds but the verifier fails, the primary's committed cost is still added to the daily spend counter. The response includes an ephemeral budget snapshot. This is sequential verification, not parallel consensus, and does not introduce a separate Red-Team Critic stage.

### Autonomous-cycle workflow details

The autonomous research cycle now uses one ledger across Mission Planner, Director, Propulsion Physicist, Red-Team Critic, Naval CAD, Exo-Suit BioMed, Astrophysics Nav, Colony Robotics, Quantum Metrologist, Materials Scientist, Flight Ops Surgeon, Interstellar Diplomat, and Fleet Safety Officer. The ledger reserves from a 100,000-token ceiling, the sum of each role's configured native-tool call ceilings, and the remaining daily USD allowance. Before each stage, it reserves up to 25,000 tokens, the role's native-tool ceiling, and an equal share of the remaining cost allowance. Actual usage is settled after each provider call. If a stage exceeds its reservation or aggregate capacity, the cycle halts; the cycle cannot increment completed-cycle research progress or trigger milestones. The ledger is request-local and does not provide provider-side hard spend enforcement or durable cross-process accounting.

### Council workflow details

The council route creates one ledger for the entire request, with a 100,000-token ceiling, the sum of configured role tool-call ceilings, and the remaining daily USD allowance. Before each sequential specialist call it reserves up to 25,000 tokens, that role's native-tool ceiling, and an equal share of the remaining cost allowance. Provider-reported usage is settled after each call. A reservation overrun halts subsequent council stages even when the aggregate limit has not yet been crossed; exhausted capacity also prevents the next stage from starting. The returned `workflowBudget` is an ephemeral snapshot, not durable accounting. The safety verdict remains independently fail-closed and is not replaced by budget status.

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
