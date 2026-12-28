# Deep Research Integration Gate

Status: implementation-ready design; not yet exposed as a live application feature.

## Verified current state

- `server/geminiDeepResearch.ts` contains managed background interaction start and status helpers.
- `tests/geminiDeepResearch.test.ts` covers explicit provider-storage consent, prompt bounds, status parsing, citation extraction, provider errors, and interaction-ID validation.
- The helper requires `providerStorageConsent: 'approved'` before starting a run. Managed background interactions are stored by the provider; the UI must not imply stateless processing.
- The current `src/App.tsx` has the hybrid-model and agent console, but no Deep Research workflow was found in the application component.
- No API route calling the start/status helpers was found in the inspected server route inventory.

## Required architecture before activation

1. **Identity first**
   - Establish a real authenticated user/session model and operator recovery path.
   - Authorize every start and status request against the authenticated user.
   - Do not expose provider credentials, interaction IDs belonging to other users, or a shared frontend bearer token.

2. **Explicit informed consent**
   - Before a run starts, show that background interaction data is stored by Google and that retention depends on the provider project tier/settings.
   - Require a deliberate per-run approval; default to not approved.
   - Offer the stateless Gemini + Search alternative when storage consent is declined.
   - Do not send secrets, credentials, personal data, or restricted project content.

3. **Server-side execution**
   - Keep the Google API key server-side only.
   - Validate prompt length and content type on the server.
   - Enforce per-user concurrency, daily budget admission, request timeouts, and bounded polling.
   - Persist only the minimum job metadata needed for ownership, recovery, and audit; define retention and deletion behavior before persistence is enabled.
   - Do not accept an arbitrary provider interaction ID without verifying ownership.

4. **Safe UI workflow**
   - Add a dedicated Research workspace entry with prompt, agent tier, consent disclosure, estimated-cost warning, and explicit Start action.
   - Show queued / in-progress / completed / failed / cancelled states.
   - Render the final report and source citations as untrusted research output; sanitize rendered content and never execute returned instructions or markup.
   - Clearly distinguish provider search-call telemetry from invoice-grade billing.

5. **Acceptance tests**
   - Anonymous requests cannot start or inspect jobs.
   - User A cannot inspect User B's job.
   - No provider call occurs without per-run storage consent.
   - Empty, oversized, malformed, and abusive prompts are rejected.
   - Concurrency and budget limits are enforced before provider invocation.
   - API keys and secrets never appear in browser bundles, responses, logs, or error messages.
   - Polling is bounded and handles provider errors / unknown statuses safely.
   - Citations are deduplicated, validated as URLs, and rendered safely.
   - The stateless alternative remains available when storage consent is declined.

## Release boundary

Do not advertise Deep Research as available until the identity/session design, ownership checks, consent UI, budget controls, tests, and deployment verification are complete. Keep this work on the integration branch and behind a feature flag until then. No production deployment or provider spend is authorized by this document.
