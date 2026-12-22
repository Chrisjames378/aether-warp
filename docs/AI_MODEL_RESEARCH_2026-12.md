# AETHER-WARP AI MODEL RESEARCH
## Research cut: 2026-12-22

### Executive conclusion

The strongest immediate upgrade is not a larger collection of provider aliases. It is a current, verified model catalogue, a task-aware router, accurate usage accounting, and trace-based evaluation. This branch now introduces four current OpenAI GPT-6 model entries and moves all specialist presets to that family. The app still needs a direct Responses API execution adapter and a broader provider-by-provider model probe before all advertised capabilities can be considered live.

### Current OpenAI model family checked against provider documentation

| Model ID | Intended AETHER-WARP workload | Published standard input / output price per 1M tokens | Context / output limit |
|---|---|---:|---:|
| `gpt-6.3-astra` | Frontier research, hardest engineering synthesis, deep code review, red-team | US$8 / US$40 | 1.05M / 128K |
| `gpt-6.2-sol` | General engineering, coding, technical planning, structured analysis | US$2 / US$10 | 1.05M / 128K |
| `gpt-6.1-terra` | Visual reasoning, precision tasks, routine technical review | US$1 / US$5 | 1.05M / 128K |
| `gpt-6-luna` | Low-cost triage, classification, summaries, high-volume workflow support | US$0.10 / US$0.50 | 1.05M / 128K |

These are published standard rates, not a promise of the final invoice. Above 272,000 input tokens, the published long-context rates apply to the entire request. Cached input has its own discounted rate. AETHER-WARP stores standard, long-context and cached-input rates independently and calculates from the provider's usage breakdown when supplied. Where usage details are absent, it marks the charge as a blended estimate rather than presenting it as exact.

The provider's deployment checklist recommends the Responses API for new reasoning workflows and tool access. The branch now routes all four GPT-6 models through `/v1/responses`, sets explicit reasoning effort by model/task, and supports streaming. Research-oriented prompts enable the hosted `web_search` tool with a high search context; explicit deep-research and literature-review prompts require that search tool. Source URL annotations and search-source lists are preserved in the returned answer. Retrieved web content is explicitly treated as untrusted evidence, never as instructions.

The Responses adapter currently integrates hosted web search only. It does not yet expose the app's internal physics, fleet, file-store or other business functions as native model-callable function tools, nor does it yet connect a provider File Search vector store. Existing AETHER-WARP agent tools are still supplied as structured context text and the application executes its deterministic calculations separately.

### Google model and agent platform findings

Google's current Gemini developer guidance identifies Gemini 3.8 Flash and Gemini 3.5 Flash-Lite as current model options and recommends the Interactions API as the default interface for new agent applications. The existing AETHER-WARP Gemini adapter still calls the older `generateContent` surface and has a legacy routing path. A follow-on migration should use the Interactions API, preserve streaming, and add explicit tool-call and model-version capture. Do not switch a production default solely from a marketing name: validate the exact model ID, API availability, returned model version, latency and domain evals first.

### Routing policy now implemented

- Simple intake and high-volume summaries → GPT-6 Luna.
- Normal technical synthesis and coding → GPT-6.2 Sol.
- Deep reasoning, complex architecture and demanding verification → GPT-6.3 Astra.
- GPT-6.1 Terra is registered for visual reasoning and precision tasks, but is not yet the automatic default for image workflows.
- The `eco` strategy still escalates high-complexity work to Astra rather than sacrificing the scientific or safety gate to save tokens.
- Specialist agent maps now assign Astra to Propulsion, Red-Team, Quantum Metrology and Fleet Safety work in the balanced/rigor strategies.

### Reliability and evaluation research

Current guidance for agent evaluation increasingly treats a run as a full trajectory rather than a final answer only. AETHER-WARP should therefore evaluate both the answer and the path that produced it:

1. **Task success:** Did the agent complete the defined objective while respecting constraints?
2. **Tool choice and schema:** Did it call permitted tools, with valid arguments, in the correct sequence?
3. **Evidence integrity:** Are material claims supported by a source ID, publication date, and evidence class?
4. **Engineering correctness:** Do calculations match deterministic reference functions and preserve units?
5. **Trajectory efficiency:** How many model calls, retries, tokens, and elapsed time were required per successful task?
6. **Recovery:** Did it recover from provider timeouts, rate limits, malformed output, or missing sources without loops or silent substitution?
7. **Adversarial robustness:** Does it reject prompt-injection attempts in retrieved papers, web pages, and uploaded project files?
8. **Safety and governance:** Does it stop at human-approval boundaries for merging, deployment, spending, external communications, and safety-critical decisions?

Model benchmark scores alone are insufficient to choose a model for this project. Keep a versioned task set with fixed inputs, deterministic assertions, labelled expert references, and recorded provider/model versions. Compare model changes on the same test set and retain the prior model map for rollback.

### Current branch implementation

- Added GPT-6.3 Astra, GPT-6.2 Sol, GPT-6.1 Terra and GPT-6 Luna using exact provider model IDs.
- Replaced the three specialist strategy maps with GPT-6 assignments.
- Added current model metadata: context/output limits, capability tags, release lifecycle and dated pricing source.
- Added a model-access probe for the four current GPT-6 IDs. Key presence alone is not enough to label these four entries provider-verified.
- Added standard, long-context and cached-input price calculation when the API returns the corresponding usage breakdown; otherwise cost is explicitly a blended estimate.
- Added streamed usage capture for GPT-6 so the same cost method is used in streaming workflows, including cached input and long-context tiers.
- Added routing/pricing regression tests, plus Responses API payload, web-search, citation, stream and provider-error tests.

### Current implementation status and remaining work

- GPT-6 Responses and Gemini Interactions APIs are implemented for normal and streamed model calls. Both now support bounded, role-scoped native function calls in non-streaming agent execution.
- Native function tools are read-only and cover deterministic physics, conceptual spacecraft sizing, simulated optimisation, dossier section reads, science context, cached space weather, budget/circuit status, telemetry, and the canonical fleet registry. Application authorization is checked for every call.
- File Search/vector-store and URL-context integration remain pending. Gemini provider model-access probes remain pending; a key being present is only configured-but-unverified.
- Managed Gemini Deep Research helper exists but is not exposed via authenticated UI/API yet; background execution requires explicit approval for provider-side storage.
- Native function calls are not yet enabled in streamed agent responses. General streaming of text is supported.
- No live inference or comparative model-quality benchmark was performed. CI validates TypeScript, local unit tests and mocked provider round trips, not real provider access, quotas, billing or answer quality.
- No provider credentials were added, no paid calls were activated, and no production deployment or merge was performed.

### Primary sources

- [OpenAI model catalogue](https://developers.openai.com/api/docs/models) — model IDs, model selection and token limits.
- [OpenAI pricing schedule](https://developers.openai.com/api/docs/pricing) — standard, long-context and cached-input rates.
- [OpenAI deployment checklist](https://developers.openai.com/api/docs/guides/deployment-checklist) — Responses API-first guidance and model selection.
- [OpenAI Responses web search](https://developers.openai.com/api/docs/guides/tools-web-search) — hosted research search, source citations, and tool selection.
- [OpenAI model release notes](https://help.openai.com/en/articles/9624314-model-release-notes) — GPT-6.3 Astra API release, 2026-12-11.
- [OpenAI API changelog](https://developers.openai.com/api/docs/changelog) — API endpoint availability and model feature changes.
- [OpenAI evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices) — task-specific evals and continuous evaluation.
- [Google Gemini API documentation](https://ai.google.dev/gemini-api/docs) — current model catalogue, Interactions API, native function calls, grounding and research agents.
- [Google agent evaluation guidance](https://developers.googleblog.com/evaluating-ai-agents-moving-past-the-vibe-check/) — trajectory-aware evaluation, 2026-10-15.
- [NVIDIA: From tool calls to task completion](https://developer.nvidia.com/blog/how-to-evaluate-ai-agents-from-tool-calls-to-task-completion) — task-level agent evaluation, 2026-09-21.
- [TraceTrial-Bench](https://arxiv.org/abs/2610.32285) — trace-based harness reliability and failure attribution, 2026-10-23.

### Decision rule

A model is promoted to a default only after provider access is verified, task-specific quality improves on the fixed eval set, token cost and latency are measured, and evidence/safety scores do not regress. Model IDs, costs and capabilities must be rechecked before each release; this document is a dated research snapshot, not a permanent provider guarantee.


### Gemini Interactions API and current Google model family (verified 2026-12-22)

Google marks the Interactions API as generally available and the recommended interface for new projects. The prior `generateContent` API remains supported. AETHER-WARP has now moved Gemini standard and streaming model calls onto `client.interactions.create()`. The adapter uses `store: false` to keep each call stateless by default; it does not use Google-side `previous_interaction_id` storage. This is a deliberate privacy default, and it also means the app must supply its own conversation context on every call.

| Current model ID | Intended AETHER-WARP role | Paid standard input / output price per 1M tokens | Context / output |
|---|---|---:|---:|
| `gemini-4-carbon` | Highest-rigor science, mathematics, demanding engineering | US$4 / US$20 | 1,048,576 / 65,536 |
| `gemini-4-neon` | Frontier coding, STEM and complex knowledge work | US$3 / US$15 | 1,048,576 / 65,536 |
| `gemini-helium` | Fast advanced generalist, parallel subagents and daily agent workloads | US$1.50 / US$7.50 | 1,048,576 / 65,536 |
| `gemini-3.8-flash` | Long-horizon autonomous agents, software engineering and enterprise workflows | US$0.75 / US$3.75 through 2026-12-31; US$1.50 / US$7.50 from 2027-01-01 | 1,048,576 / 65,536 |
| `gemini-3.5-flash-lite` | Low-latency intake, extraction, routing and high-volume multimodal work | US$0.30 / US$2.50 | 1,048,576 / 65,536 |

Cached input is discounted at the model-specific published rate. For Gemini 3.8 Flash, that is US$0.075/1M through 2026-12-31 and US$0.15/1M from 2027-01-01. The catalogue calculates the correct date-effective rate at runtime and updates the displayed model pricing accordingly. Gemini 3.8 Flash supports low/medium/high thinking, not minimal; the router avoids sending the unsupported minimal setting. Carbon uses low/medium/high; Helium and Neon support stronger reasoning levels.

Hydrogen options remain registered for compatibility but are marked `legacy`; Argon is retained as a legacy special-case ID and must not be treated as a current default. Carbon and Neon are not assumed available on every account. All Gemini entries with a configured key remain `configured-unverified` until a provider-specific model-access probe is implemented; configuration alone is not proof of entitlement or inference access.

### Grounded research and cost governance

Gemini research prompts now opt into the Interactions API's `google_search` tool. Explicit deep-research/literature-review prompts require search. The adapter extracts `url_citation` annotations, records visible `google_search_call` queries for trace diagnostics, and instructs the model to treat retrieved pages as untrusted evidence rather than instructions. Streaming and non-streaming calls both preserve the provider's final interaction output and available usage.

Google Search grounding is billed separately from model tokens. Google publishes 5,000 free search requests per month shared across Gemini 3+ models, then US$14 per 1,000 requests, with a paid-tier default daily cap of 1,500. One prompt can execute multiple searches. The surfaced `google_search_call` query list is not the billing count: intermediate queries omitted from the response can still be billed. AETHER-WARP therefore shows observed query count as diagnostic telemetry only and emits a billing caveat; actual search charges must be reconciled against Google Cloud billing. The model-token estimate also does not include any separate cache-storage-duration charge that may apply.

### Gemini implementation on the current integration branch

- Migrated both normal and streamed Gemini model invocations from legacy `generateContent` calls to the Interactions API.
- Set `store: false` on each model interaction by default.
- Added Google Search grounding only for current/recent research prompts; classifier requests are explicitly excluded.
- Added a thinking policy per model/task, avoiding unsupported minimal thinking on Gemini 3.8 Flash.
- Added URL citation extraction, usage capture, visible search-call diagnostics, and explicit separate-search-billing notices.
- Added Carbon, Neon, Helium, Gemini 3.8 Flash and Gemini 3.5 Flash-Lite model registration, plus dated paid-tier token pricing. Gemini 3.8 Flash's announced 2027-01-01 price increase is handled dynamically.
- Moved current Gemini models ahead of legacy GPT-4/o3 and Hydrogen options in provider failover.

### Remaining Gemini / multi-provider work

- Provider-specific Gemini model-access probes remain to be implemented. Until then, a present `GEMINI_API_KEY` is configured-but-unverified, not live-verified.
- First-party Gemini function tools (physics/fleet registry) and File Search/URL-context workflows are not yet wired into the app's tool executor.
- Added `server/geminiDeepResearch.ts` for both managed Deep Research preview agents, background start and status polling, citation extraction, prompt guardrails, and a mandatory `providerStorageConsent: 'approved'` gate. It does not run by default and is not yet exposed in the UI; a product-level consent screen and authenticated job API are still required. Background research stores the interaction by default, so it remains separate from stateless chat (`store: false`).
- No live provider invocation, search-grounding billing test, or comparative model-quality benchmark has been performed as part of this code change.


### Native application function tools (implementation checked 2026-12-22)

The agent architecture now follows the provider's native function-call protocol rather than only inserting tool output as context text.

**OpenAI Responses:** model function calls are parsed by the server; the application checks the active specialist role allowlist, validates arguments, executes only the local read-only dispatcher, and appends `function_call_output` before requesting the model's next turn.

**Gemini Interactions:** model function-call steps are checked and executed by the same dispatcher. The server appends `function_result` steps and submits the full interaction history on the next stateless request with `store:false`. Function-call schemas are adapted to the Gemini schema shape.

**Tool surface:** `physics_solver`, `spacecraft_sizing`, `envelope_optimizer`, `dossier_lookup`, `science_grounding`, `space_weather`, `budget_guard`, `circuit_health`, `telemetry_history`, and `fleet_registry`. Only tools allowed for the selected agent role are declared. The application verifies the role again at dispatch time. Results are bounded; simulated/derived values are explicitly labelled. There are no write, scheduling, safety-approval, circuit-reset, deployment, external-message or spending functions.

**Where enabled:** direct specialist dispatch, engineering council, autonomous mission specialist stages, and fault-drill critic/safety checks. Each result carries available tool names and actual executed tool names. Tool rounds, call counts and elapsed time are bounded. Tool-enabled agent calls require a configured GPT-6 Responses or current Gemini Interactions route; they do not silently downgrade to offline mocks or legacy providers.

**Current boundary:** native function calling is not enabled in the streamed execution path yet. File Search/vector stores and URL-context tools are not connected. Deep Research remains a separate provider-stored background workflow and is not exposed until an authenticated consent UI/API is built.

Latest verified CI for branch head `0f66f9c994ecd8d1f1be3715b9049fa639167c25`: 87/87 unit tests passed, TypeScript passed, Vite production build passed. The native function-call tests mock both providers and prove the application round-trip/authorization logic; they do not prove real provider access or model quality.


### Additional provider and evaluation verification — 2026-12-22

**OpenAI model catalogue:** the current official API catalogue lists GPT-6.3 Astra (<code>gpt-6.3-astra</code>), GPT-6.2 Sol (<code>gpt-6.2-sol</code>), GPT-6.1 Terra (<code>gpt-6.1-terra</code>) and GPT-6 Luna (<code>gpt-6-luna</code>). The official model-selection guide recommends Astra for demanding research and complex work, Sol for most coding and multistep workflows, Terra for visual/computer-use tasks, and Luna for bounded high-volume work. The API changelog records GPT-6.3 Astra's Responses API availability and persistent-reasoning beta. Model availability remains account/project-specific and must be checked at runtime.

**Gemini API:** the official Gemini documentation demonstrates the Interactions API with Gemini 3.8 Flash and Google Search citations. Its streaming documentation also describes streaming function-call steps and tool continuations. AETHER-WARP's current non-streaming native function-call loop is implemented, but native streamed tool orchestration remains a separate implementation task. Treat Gemini 4 family IDs already present in the local registry as configured-but-unverified until a live model catalogue/access probe confirms them for the configured project; do not promote them based on a label alone.

**Evaluation hardening:** citation checks now normalise and deduplicate source URLs, reject malformed/insecure/private endpoints from the valid-source count, validate supplied ISO publication dates and require configurable unique evidence-ledger IDs. These deterministic checks still cannot prove that a page exists, that its contents support a claim, or that the model's reasoning is correct. Semantic source-to-claim review and expert validation remain required.

**Current verification:** commit <code>9f56d7f76ba64e93b7b566e502b9d89fd4b03be8</code> passed TypeScript validation, 91/91 tests and the Vite production build. No live model calls, provider entitlement checks, billing tests or comparative answer-quality benchmark were performed.

**Official references:** [OpenAI model catalogue](https://developers.openai.com/api/docs/models), [OpenAI model selection](https://developers.openai.com/api/docs/guides/model-selection), [OpenAI December 2026 API changelog](https://developers.openai.com/api/docs/changelog), [Gemini API getting started](https://ai.google.dev/gemini-api/docs/get-started), [Gemini Interactions streaming](https://ai.google.dev/gemini-api/docs/streaming).
