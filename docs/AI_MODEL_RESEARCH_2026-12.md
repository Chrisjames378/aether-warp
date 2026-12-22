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

### Not yet complete

- The Responses API adapter and hosted web search are implemented for GPT-6, but internal function tools and File Search vector-store integration remain pending.
- Gemini still uses the legacy `generateContent` adapter; Interactions API migration remains pending.
- Non-OpenAI providers currently show configured-but-unverified when their credential exists; provider-specific model probes are still needed.
- No live inference call was made as part of this code change. The runtime model-list probe can verify API-key access to model IDs when a key is present, but generation quality, quota, billing and hosted search remain unverified until a provider test run is explicitly enabled.
- The test workflow must complete successfully on the resulting branch commit before this pass is marked CI-verified.
- No provider credentials were added, no paid calls were activated, and no production deployment or merge was performed.

### Primary sources

- [OpenAI model catalogue](https://developers.openai.com/api/docs/models) — model IDs, model selection and token limits.
- [OpenAI pricing schedule](https://developers.openai.com/api/docs/pricing) — standard, long-context and cached-input rates.
- [OpenAI deployment checklist](https://developers.openai.com/api/docs/guides/deployment-checklist) — Responses API-first guidance and model selection.
- [OpenAI Responses web search](https://developers.openai.com/api/docs/guides/tools-web-search) — hosted research search, source citations, and tool selection.
- [OpenAI model release notes](https://help.openai.com/en/articles/9624314-model-release-notes) — GPT-6.3 Astra API release, 2026-12-11.
- [OpenAI API changelog](https://developers.openai.com/api/docs/changelog) — API endpoint availability and model feature changes.
- [OpenAI evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices) — task-specific evals and continuous evaluation.
- [Google Gemini API documentation](https://ai.google.dev/gemini-api/docs) — Interactions API guidance; the current code is still on legacy generateContent and should be migrated separately.
- [Google agent evaluation guidance](https://developers.googleblog.com/evaluating-ai-agents-moving-past-the-vibe-check/) — trajectory-aware evaluation, 2026-10-15.
- [NVIDIA: From tool calls to task completion](https://developer.nvidia.com/blog/how-to-evaluate-ai-agents-from-tool-calls-to-task-completion) — task-level agent evaluation, 2026-09-21.
- [TraceTrial-Bench](https://arxiv.org/abs/2610.32285) — trace-based harness reliability and failure attribution, 2026-10-23.

### Decision rule

A model is promoted to a default only after provider access is verified, task-specific quality improves on the fixed eval set, token cost and latency are measured, and evidence/safety scores do not regress. Model IDs, costs and capabilities must be rechecked before each release; this document is a dated research snapshot, not a permanent provider guarantee.
