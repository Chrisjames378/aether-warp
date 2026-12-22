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

These are published standard rates, not a promise of the final invoice. Cached input, context tiers, batch processing, regional processing and account terms may change charges. AETHER-WARP now stores input and output rates independently and calculates from the provider's usage breakdown when supplied. Where usage details are absent, it marks the charge as a blended estimate rather than presenting it as exact.

The provider model catalogue says these current models support the Responses API and Chat Completions. The current application adapter is Chat-Completion-compatible. GPT-6.3 Astra exposes more capable first-party tool affordances in the Responses API; a dedicated Responses adapter is the next architectural upgrade rather than pretending those tools are already wired into the current adapter.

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
- Added input/output token price calculation when the API returns a usage breakdown; otherwise cost is explicitly a blended estimate.
- Added streamed usage capture for GPT-6 so the same cost method is used in streaming workflows.
- Added routing/pricing regression tests.

### Not yet complete

- The native OpenAI Responses API adapter, including first-party web/file search and function tools, is not yet implemented.
- Gemini still uses the legacy `generateContent` adapter; Interactions API migration remains pending.
- Non-OpenAI providers currently show configured-but-unverified when their credential exists; provider-specific model probes are still needed.
- No live provider call was made as part of this code change. API credentials, quotas, model access and actual inference quality remain unverified in this environment.
- The test workflow must complete successfully on the resulting branch commit before this pass is marked CI-verified.
- No provider credentials were added, no paid calls were activated, and no production deployment or merge was performed.

### Primary sources

- [OpenAI model catalogue](https://developers.openai.com/api/docs/models) — model IDs, model selection, limits, and standard token prices.
- [OpenAI model release notes](https://help.openai.com/en/articles/9624314-model-release-notes) — GPT-6.3 Astra API release, 2026-12-11.
- [OpenAI API changelog](https://developers.openai.com/api/docs/changelog) — API endpoint availability and model feature changes.
- [OpenAI evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices) — task-specific evals and continuous evaluation.
- [Google Gemini API documentation](https://ai.google.dev/gemini-api/docs) — current model platform, Interactions API and agent capabilities.
- [Google agent evaluation guidance](https://developers.googleblog.com/evaluating-ai-agents-moving-past-the-vibe-check/) — trajectory-aware evaluation, 2026-10-15.
- [NVIDIA: From tool calls to task completion](https://developer.nvidia.com/blog/how-to-evaluate-ai-agents-from-tool-calls-to-task-completion) — task-level agent evaluation, 2026-09-21.
- [TraceTrial-Bench](https://arxiv.org/abs/2610.32285) — trace-based harness reliability and failure attribution, 2026-10-23.

### Decision rule

A model is promoted to a default only after provider access is verified, task-specific quality improves on the fixed eval set, token cost and latency are measured, and evidence/safety scores do not regress. Model IDs, costs and capabilities must be rechecked before each release; this document is a dated research snapshot, not a permanent provider guarantee.
