# Aether Warp AI Agent Orchestration — V2

**Status:** Architecture and acceptance contract with a first run-envelope integration. This document does not claim that the full challenge workflow is implemented or that any provider is live.

## Objectives

Build a provider-neutral, evidence-first agent system that can coordinate the 13 specialist roles without allowing model output to become an engineering approval, physical measurement, or mission command.

## Existing foundation

The integration branch already contains:
- 13 specialist role prompts and role-to-model routing.
- OpenAI Responses and Gemini Interactions adapters.
- Role-scoped, read-only native tools with authorization rechecked at execution.
- Bounded tool rounds, calls, output size, and timeouts.
- Deterministic physics and planning utilities.
- Evidence classes: MEASURED, DERIVED, SIMULATED, HYPOTHESIS, and NOT VERIFIED.
- A bounded, immutable run-envelope validator and tests; the direct specialist-dispatch API now returns a validated run ID, workflow version, timestamps, task reference, token/tool/time/cost observations, and declared limits. It excludes raw prompts and secrets.
- Trace evaluation and human-review contracts.
- A metadata-only native-tool audit buffer (process-local, capped at 500 events).

Provider catalogue entries are not proof of live availability. A model is usable only after its exact provider ID, credentials, quota, and health probe are verified.

## Target orchestration graph

1. **Director / Mission Planner** — translate a request into bounded subtasks, required evidence, cost ceiling, and acceptance criteria.
2. **Specialist execution** — delegate only the relevant domain work to Propulsion Physicist, Naval CAD, Exo-Suit BioMed, Astrophysics Nav, Colony Robotics, Quantum Metrologist, Materials Scientist, Flight Ops Surgeon, or Interstellar Diplomat.
3. **Evidence normalisation** — attach source references, retrieval time, claim scope, units, uncertainty, and one of the four evidence classes to each material claim.
4. **Deterministic verification** — run numeric calculations, unit checks, mass/power/time budgets, schema validation, and reproducible tests in code rather than asking an LLM to certify arithmetic.
5. **Independent challenge** — Red-Team Critic receives the task, claims, evidence and calculation outputs, but not the original agent's conclusion as an instruction. It must identify counter-evidence, unsupported leaps, missing assumptions, and falsification tests.
6. **Safety review** — Fleet Safety Officer checks hazards, mitigations, uncertainty, evidence sufficiency, and prohibited actions. It can flag or recommend; it cannot execute an irreversible action or self-approve a release.
7. **Human decision** — a named human reviewer accepts, rejects, or requests revision for consequential engineering, safety, spending, provider, database, merge, deployment, or external-submission actions.

## Required result envelope

Every orchestrated run should progressively emit:
- runId, request hash, start/end timestamps, and workflow version.
- Task graph, role, selected model ID, provider verification state, and retry count.
- Claims with evidence class, source references, retrieval timestamp, uncertainty, and affected subsystem.
- Deterministic calculation/test identifiers and pass/fail results.
- Independent challenge findings and unresolved objections.
- Safety findings, hazard references, and human decision state.
- Token/cost accounting, timeout/limit outcomes, and redacted audit metadata.

Never put provider tokens, credentials, private prompts, or raw sensitive tool arguments in the user-visible audit view.

## Execution and safety limits

- Keep provider credentials server-side only; never send secrets to browser code or logs.
- Keep the Cloudflare AI Gateway feature flag off until its adapter, scoped token, provider route, and tests are verified.
- Apply per-run token, time, tool-call, retry, and dollar budgets before dispatch; stop safely when a budget is exhausted.
- Permit read-only research and deterministic analysis by default. Mutations require explicit capability grants and human confirmation.
- Do not let agent-generated text change mission state, approve safety, reset circuit breakers, alter budgets, purchase credits, merge, deploy, or submit external material.
- Treat warp/FTL performance and propulsion values as hypotheses or simulation inputs unless independently supported by measured evidence.

## Delivery sequence

### Phase A — contract and observability
- Version the run envelope and validate every field. (The validator and direct-dispatch response integration are implemented; full multi-stage correlation is still pending.)
- Add correlation IDs across coordinator, specialist calls, tool calls, and audit events.
- Redact provider errors and secrets before persistence or display.
- Add tests for malformed traces, duplicate tasks, missing evidence, budget exhaustion, timeout, and role-policy bypass attempts.

### Phase B — independent challenge
- Add a distinct challenge stage with separate model selection and isolated context.
- Require each challenge finding to point to a claim or calculation identifier.
- Require explicit disposition for each high-severity objection.
- Prevent the challenged agent from silently editing or dismissing its own review.

### Phase C — review history and access control
- Persist review records only after an approved storage choice and isolated development environment.
- Authenticate reviewer identity; bind decisions to immutable run/version hashes.
- Keep append-only review history and record superseding decisions rather than overwriting them.

### Phase D — verified model routing
- Probe exact provider model IDs and capabilities.
- Route by task risk, context size, latency, and approved budget.
- Compare models on fixed, versioned evaluation suites; keep human review mandatory.
- Add streaming tool execution only after equivalent authorization, bounds, and audit coverage exist.


### Current implementation boundary

The direct specialist-dispatch endpoint validates and returns a run envelope after a provider call completes. The current envelope records provider-reported total tokens, executed tool-call count, elapsed wall time, and observed cost. Its declared ceilings are validation limits, not a pre-execution resource reservation system. The existing daily spend check remains the pre-dispatch guard. The envelope is returned with the response only; it is not durably persisted, does not contain parsed scientific claims, and does not authenticate a reviewer. Council and autonomous-cycle stages have not yet been migrated to the envelope contract. These limitations must remain visible until each capability is implemented and tested.

## Acceptance criteria

A release candidate is not complete until:
- All 13 role contracts have regression coverage.
- Every tool call is authorised against the active role and bounded by policy.
- A failed or absent challenge cannot be represented as a passed review.
- Every high-impact claim is traceable to evidence or explicitly marked NOT VERIFIED.
- Deterministic tests and calculations are reproducible.
- Costs, timeouts, retries, and secret redaction are tested.
- Human approval is required for every consequential action.
- CI passes on the exact commit; preview behavior is verified separately from production.

## Fail-closed autonomous safety verdict

The autonomous-cycle Fleet Safety Officer response is now parsed by
`server/agentSafetyVerdict.ts` rather than permissive inline JSON extraction.

- Approval requires a valid JSON object with an explicit boolean `approved`, a
  recognised `risk_level` (`LOW`, `MODERATE`, `HIGH`, or `CRITICAL`), and a
  non-empty `note`.
- Empty, oversized, malformed, incomplete, or unknown-risk responses become
  `HOLD`; `HIGH` and `CRITICAL` risks also hold even if the model says approved.
- A held cycle can be counted as an operationally completed run, but it cannot
  advance research progress or trigger progress milestones.
- Regression tests cover explicit approval, rejection, severe risk, malformed
  output, missing fields, oversized output, and fenced JSON.

This remains an automated model-generated screening gate, not authenticated
human safety approval, a formal hazard analysis, or evidence of flight readiness.
Human review and independent engineering verification remain required.

## Structured independent Red-Team challenge

The autonomous cycle now asks the Red-Team Critic to challenge the Propulsion
Physicist's output as untrusted material, without treating it as instructions
or asking the critic to repair/endorse it. The critic must return a bounded
JSON challenge linked to the stable `propulsion-finding` claim identifier.

- Each finding carries a unique ID, linked claim ID, severity, objection,
  reproducible falsification test, and an `open` disposition.
- Missing, malformed, oversized, unlinked, duplicated, unsupported, or already
  dismissed findings invalidate the challenge and hold the cycle.
- HIGH and CRITICAL findings remain blocking and hold the cycle even if the
  Fleet Safety Officer returns approval.
- The challenged specialist cannot dismiss findings in this workflow. Findings
  remain open; there is no authenticated human disposition UI or persistent
  challenge history yet.
- A valid empty finding list means only that the critic found no objection
  within its stated scope. It is not proof that the claim is correct.

The challenge is still model-generated screening. It is not independent
experimental evidence, formal verification, authenticated reviewer approval,
or flight certification. Human and external engineering review remain required.


## Direct-dispatch daily budget admission (process-local)

The direct specialist-dispatch endpoint now reserves the entire currently
unspent daily budget before starting a provider call. This serialises direct
dispatches within one server process: a concurrent direct dispatch receives
HTTP 429 and can retry after the active request finishes. The reservation is
released in a `finally` block on success or failure; actual reported provider
cost is still recorded through the existing spend ledger.

This is an admission lock, **not** a hard provider billing limit. A provider
could report a cost greater than the remaining balance, and this control does
not yet cover council, ensemble, auto-route, autonomous-cycle, fault-triage, or
other inference paths. It is process-local and does not coordinate multiple
server instances. Provider-enforced output limits, cross-route accounting,
durable distributed reservations, and reconciliation for provider failures
without usage metadata remain future work.


## Provider model identity verification

The model catalogue's OpenAI and Gemini access probes now require more than a
successful HTTP status. OpenAI responses must return the exact requested model
ID. Gemini responses must return the exact `models/{id}` name and advertise
`generateContent` or `streamGenerateContent`. A mismatched, incomplete, or
non-generation response is classified as unavailable rather than being shown
as verified.

Probe caches are keyed by a SHA-256 fingerprint of the complete credential,
not a short suffix, so key rotations that happen to share trailing characters
cannot reuse another credential's cached access result. Credentials remain in
request headers and are never placed in probe URLs.

This verifies catalogue identity and the advertised generation capability; it
does not perform a paid generation call or prove quota, latency, output
quality, or continuous availability. Provider-specific live inference smoke
tests and price/quota reconciliation remain separate release checks.


## Provider-enforced output ceilings

OpenAI Responses and Gemini Interactions requests now explicitly set
`max_output_tokens` to 8,192 by default. Both adapters validate caller-supplied
overrides as safe integers from 16 through 8,192 before sending the request.
The ceiling includes generated reasoning/output tokens where the provider
defines it that way; it is a per-provider-response cap, not a whole-workflow
token reservation or a dollar spend guarantee.

This is materially safer than relying on a provider's much larger default
output budget. It does not yet bound aggregate output across every tool-loop
round, across multiple specialist agents, or across concurrent server
instances. The daily dispatch admission lock and provider output cap are
separate safeguards and must not be described as a universal hard spend limit.

Provider references:
- OpenAI Responses API output token parameter:
  https://developers.openai.com/api/reference/java/resources/responses/methods/create
- Gemini Interactions API generation configuration:
  https://docs.cloud.google.com/gemini/platform/models/capabilities/control-generated-output


## Verified-model routing gate

The fallback router now checks exact OpenAI GPT-6 and current Gemini model
catalogue identity before selecting those candidates for inference. A
configured API key alone is no longer enough for those model families:
OpenAI must return the requested model ID, and Gemini must return the exact
model name plus a supported generation method. Unverified or unavailable
entries are skipped before generation, and the router reports that no verified
route is available rather than implying the key itself is missing.

Provider-specific catalogue probes now also cover Anthropic, Groq,
DeepSeek, Mistral, xAI, Cohere, and OpenRouter. These probes require the exact
configured model ID in the authenticated provider catalogue; Mistral must
advertise chat-completion capability, Cohere must list the chat endpoint, and
DeepSeek must advertise text output. HTTP 200 with a missing collection,
mismatched model ID, or missing required capability does not establish
availability. Provider-specific API keys remain in request headers.

The remaining unprobed entries, including Together AI and Local Ollama, remain
configured-unverified rather than being treated as verified. OpenRouter's
authenticated user catalogue is checked for the exact configured route ID;
this verifies catalogue visibility, not upstream provider availability or
routing quality.

Local Ollama is now catalogue-gated as well. When `OLLAMA_URL` is
configured, the router calls the Ollama OpenAI-compatible
`GET /v1/models/{model}` metadata endpoint and requires the returned model
ID to exactly match `OLLAMA_MODEL` (default `llama3:latest`). This makes
local tags configurable without editing source. Missing models, mismatched
metadata, invalid URLs, and transient failures do not become verified routes.
This is a metadata check only; it does not run inference or prove that the
machine has enough RAM/VRAM, context capacity, or throughput for a workload.
See the [Ollama model metadata API](https://docs.ollama.com/api/openai-retrieve-model).

The implementation uses the providers' model-list APIs: [Anthropic](https://platform.claude.com/docs/en/api/models/list),
[Groq](https://console.groq.com/docs/api-reference), [DeepSeek](https://api-docs.deepseek.com/api/list-models/),
[Mistral](https://docs.mistral.ai/api/endpoint/models), [xAI](https://api.x.ai/docs/),
[Cohere](https://docs.cohere.com/reference/list-models), and
[OpenRouter](https://openrouter.ai/docs/api_reference/models).
