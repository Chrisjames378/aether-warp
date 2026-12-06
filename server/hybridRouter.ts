import { GoogleGenAI } from '@google/genai';
import { isProviderCircuitOpen, recordProviderAttempt, type FleetProvider } from './aiFleetControl';
import {
  AgentRole,
  HybridModelDescriptor,
  HybridModelId,
  HybridStrategy,
  RoutingDecision,
  TaskComplexityTier,
} from '../src/shared/warpTypes';

export class HybridRouterError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'HybridRouterError';
    this.statusCode = statusCode;
  }
}

export const VALID_HYBRID_MODEL_IDS: readonly HybridModelId[] = [
  'openai-gpt-4o-mini',
  'openai-gpt-4.1-mini',
  'openai-gpt-4o',
  'openai-o3-mini',
  'openrouter-auto',
  'groq-llama-3.3-70b',
  'groq-deepseek-r1',
  'anthropic-claude-haiku',
  'anthropic-claude-sonnet',
  'deepseek-chat',
  'deepseek-reasoner',
  'mistral-large',
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen-low',
  'gemini-4-hydrogen-medium',
  'gemini-4-hydrogen-high',
  'gemini-4-hydrogen-xhigh',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-argon',
  'ollama-local',
];

const BASE_MODEL_CATALOG: Omit<HybridModelDescriptor, 'available'>[] = [
  {
    id: 'openai-gpt-4o-mini',
    label: 'OpenAI GPT-4o Mini (Lightweight)',
    provider: 'OpenAI',
    tier: 'eco',
    thinkingDepth: 'Fast Low-Cost',
    costPer1kUsd: 0.0006,
    description:
      'Primary lightweight OpenAI model for fast summaries, telemetry formatting, and quick triage.',
  },
  {
    id: 'openai-gpt-4.1-mini',
    label: 'OpenAI GPT-4.1 Mini (Standard)',
    provider: 'OpenAI',
    tier: 'fast',
    thinkingDepth: 'Balanced Synthesis',
    costPer1kUsd: 0.0014,
    description:
      'Fast structured engineering model for CAD synthesis, bio-med validation, and comparison.',
  },
  {
    id: 'openai-gpt-4o',
    label: 'OpenAI GPT-4o (Coding & STEM)',
    provider: 'OpenAI',
    tier: 'reasoning',
    thinkingDepth: 'Frontier Reasoning',
    costPer1kUsd: 0.0075,
    description:
      'Capable larger OpenAI model for quantitative propulsion equations, coding, and technical synthesis.',
  },
  {
    id: 'openai-o3-mini',
    label: 'OpenAI o3-mini (Deep Proofs)',
    provider: 'OpenAI',
    tier: 'deep-reasoning',
    thinkingDepth: 'Extended Chain-of-Thought',
    costPer1kUsd: 0.0044,
    description:
      'Dedicated OpenAI reasoning model for formal relativistic proofs, debugging, and red-team audits.',
  },
  {
    id: 'openrouter-auto',
    label: 'OpenRouter Auto 24/7 Gateway',
    provider: 'OpenRouter',
    tier: 'reasoning',
    thinkingDepth: 'Multi-Model Failover',
    costPer1kUsd: 0.003,
    description:
      'Unified multi-provider 24/7 gateway when OPENROUTER_API_KEY is configured.',
  },
  {
    id: 'groq-llama-3.3-70b',
    label: 'Groq Llama 3.3 70B',
    provider: 'Groq',
    tier: 'fast',
    thinkingDepth: 'LPU Instant',
    costPer1kUsd: 0.0009,
    description: 'Ultra-low-latency LPU failover when GROQ_API_KEY is configured.',
  },
  {
    id: 'groq-deepseek-r1',
    label: 'Groq DeepSeek R1 Distill 70B',
    provider: 'Groq',
    tier: 'reasoning',
    thinkingDepth: 'LPU Chain-of-Thought',
    costPer1kUsd: 0.0014,
    description: 'High-speed reasoning distillation on Groq LPUs when GROQ_API_KEY is set.',
  },
  {
    id: 'anthropic-claude-haiku',
    label: 'Anthropic Claude 3.5 Haiku',
    provider: 'Anthropic',
    tier: 'fast',
    thinkingDepth: 'Fast Concise',
    costPer1kUsd: 0.0022,
    description: 'Rapid structured synthesis failover when ANTHROPIC_API_KEY is configured.',
  },
  {
    id: 'anthropic-claude-sonnet',
    label: 'Anthropic Claude Sonnet 4',
    provider: 'Anthropic',
    tier: 'deep-reasoning',
    thinkingDepth: 'Extended Analysis',
    costPer1kUsd: 0.015,
    description: 'Deep scientific & coding cross-audit when ANTHROPIC_API_KEY is configured.',
  },
  {
    id: 'deepseek-chat',
    label: 'DeepSeek V3 Chat',
    provider: 'DeepSeek',
    tier: 'eco',
    thinkingDepth: 'Low-Cost General',
    costPer1kUsd: 0.0007,
    description: 'Cost-efficient 24/7 failover model when DEEPSEEK_API_KEY is configured.',
  },
  {
    id: 'deepseek-reasoner',
    label: 'DeepSeek R1 Reasoner',
    provider: 'DeepSeek',
    tier: 'deep-reasoning',
    thinkingDepth: 'Formal Reasoning',
    costPer1kUsd: 0.0024,
    description: 'Step-by-step math verification when DEEPSEEK_API_KEY is set.',
  },
  {
    id: 'mistral-large',
    label: 'Mistral Large',
    provider: 'Mistral',
    tier: 'reasoning',
    thinkingDepth: 'European Frontier',
    costPer1kUsd: 0.008,
    description: 'STEM cross-verification failover when MISTRAL_API_KEY is configured.',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini Flash (Fast route)',
    provider: 'Google Gemini',
    tier: 'eco',
    thinkingDepth: 'Minimal Latency',
    costPer1kUsd: 0.0004,
    description: 'Secondary lightweight failover when GEMINI_API_KEY is active.',
  },
  {
    id: 'gemini-4-hydrogen-low',
    label: 'Gemini Flash (Low-latency route)',
    provider: 'Google Gemini',
    tier: 'fast',
    thinkingDepth: 'Configured Gemini fast route',
    costPer1kUsd: 0.0004,
    description: 'Alias for the configured Gemini fast model; shares its cost estimate with other fast-route aliases.',
  },
  {
    id: 'gemini-4-hydrogen-medium',
    label: 'Gemini Flash (Balanced route)',
    provider: 'Google Gemini',
    tier: 'fast',
    thinkingDepth: 'Configured Gemini fast route',
    costPer1kUsd: 0.0004,
    description: 'Alias for the configured Gemini fast model; shares its cost estimate with other fast-route aliases.',
  },
  {
    id: 'gemini-4-hydrogen-high',
    label: 'Gemini Pro (High-reasoning route)',
    provider: 'Google Gemini',
    tier: 'reasoning',
    thinkingDepth: 'Configured Gemini reasoning route',
    costPer1kUsd: 0.0045,
    description: 'Alias for the configured Gemini reasoning model; shares its cost estimate with other reasoning-route aliases.',
  },
  {
    id: 'gemini-4-hydrogen-xhigh',
    label: 'Gemini Pro (Extended reasoning route)',
    provider: 'Google Gemini',
    tier: 'deep-reasoning',
    thinkingDepth: 'Configured Gemini reasoning route',
    costPer1kUsd: 0.0045,
    description: 'Alias for the configured Gemini reasoning model; shares its cost estimate with other reasoning-route aliases.',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini Flash (Coding & STEM route)',
    provider: 'Google Gemini',
    tier: 'reasoning',
    thinkingDepth: 'Configured Gemini fast route',
    costPer1kUsd: 0.0004,
    description: 'Coding/STEM alias for the configured Gemini fast model; no separate model-specific reasoning mode is enabled.',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini Pro (Deep-analysis route)',
    provider: 'Google Gemini',
    tier: 'deep-reasoning',
    thinkingDepth: 'Configured Gemini reasoning route',
    costPer1kUsd: 0.0045,
    description: 'Alias for the configured Gemini reasoning model; shares its cost estimate with other reasoning-route aliases.',
  },
  {
    id: 'gemini-4-argon',
    label: 'Gemini Pro (Advanced reasoning route)',
    provider: 'Google Gemini',
    tier: 'deep-reasoning',
    thinkingDepth: 'Configured Gemini reasoning route',
    costPer1kUsd: 0.0045,
    description: 'Alias for the configured Gemini reasoning model; shares its cost estimate with other reasoning-route aliases.',
  },
  {
    id: 'ollama-local',
    label: 'Ollama Local Llama 3',
    provider: 'Local Ollama',
    tier: 'eco',
    thinkingDepth: 'Local Edge (0 Cost)',
    costPer1kUsd: 0.0,
    description:
      'Zero-cost 24/7 local inference when an Ollama node is reachable via OLLAMA_URL.',
  },
];

export const STRATEGY_AGENT_PRESETS: Record<
  Exclude<HybridStrategy, 'custom'>,
  Record<AgentRole, HybridModelId>
> = {
  eco: {
    Director: 'openai-gpt-4o-mini',
    'Propulsion Physicist': 'openai-gpt-4.1-mini',
    'Red-Team Critic': 'openai-gpt-4.1-mini',
    'Naval CAD': 'openai-gpt-4o-mini',
    'Exo-Suit BioMed': 'openai-gpt-4o-mini',
    'Astrophysics Nav': 'openai-gpt-4o-mini',
    'Colony Robotics': 'openai-gpt-4o-mini',
  },
  balanced: {
    Director: 'openai-gpt-4o-mini',
    'Propulsion Physicist': 'openai-gpt-4o',
    'Red-Team Critic': 'openai-o3-mini',
    'Naval CAD': 'openai-gpt-4.1-mini',
    'Exo-Suit BioMed': 'openai-gpt-4o-mini',
    'Astrophysics Nav': 'openai-gpt-4o',
    'Colony Robotics': 'openai-gpt-4o-mini',
  },
  rigor: {
    Director: 'openai-gpt-4.1-mini',
    'Propulsion Physicist': 'openai-o3-mini',
    'Red-Team Critic': 'openai-o3-mini',
    'Naval CAD': 'openai-gpt-4o',
    'Exo-Suit BioMed': 'openai-gpt-4.1-mini',
    'Astrophysics Nav': 'openai-gpt-4o',
    'Colony Robotics': 'openai-gpt-4.1-mini',
  },
};

function hasConfiguredSecret(value: string | undefined): boolean {
  const secret = value?.trim();
  if (!secret) return false;
  return !/^(my_|your_|replace[_-]?me|changeme|placeholder)/i.test(secret);
}

function hasOpenAiKey(): boolean {
  return hasConfiguredSecret(process.env.OPENAI_API_KEY);
}

function hasGeminiKey(): boolean {
  return hasConfiguredSecret(process.env.GEMINI_API_KEY);
}

function getGeminiClient(): GoogleGenAI | null {
  if (!hasGeminiKey()) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY!.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getDecisionsClient(): GoogleGenAI | null {
  if (!hasGeminiKey()) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY!.trim(),
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isSafeOllamaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatUpstreamApiError(err: unknown): {
  statusCode: number;
  message: string;
} {
  if (err instanceof HybridRouterError) {
    return { statusCode: err.statusCode, message: err.message };
  }

  const rawMsg = err instanceof Error ? err.message : String(err || 'Unknown API error');
  const sdkStatus =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : NaN;

  let extractedMessage = rawMsg;
  let extractedCode = '';
  let extractedStatus = Number.isFinite(sdkStatus) ? sdkStatus : 0;

  const jsonStart = rawMsg.indexOf('{');
  if (jsonStart !== -1) {
    const jsonCandidate = rawMsg.slice(jsonStart);
    try {
      const parsed = JSON.parse(jsonCandidate) as {
        error?: {
          message?: string;
          code?: number | string;
          status?: string;
        };
        message?: string;
      };
      if (parsed.error?.message) {
        extractedMessage = parsed.error.message;
      } else if (parsed.message) {
        extractedMessage = parsed.message;
      }
      if (parsed.error?.code !== undefined) {
        extractedCode = String(parsed.error.code);
      }
      if (parsed.error?.status) {
        extractedCode = `${extractedCode} ${parsed.error.status}`.trim();
      }
    } catch {
      // Ignore malformed JSON substring
    }
  }

  const statusMatch = rawMsg.match(/\b(400|401|402|403|404|429|500|502|503|504)\b/);
  if (!extractedStatus && statusMatch) {
    extractedStatus = Number(statusMatch[1]);
  }

  const combined = `${extractedCode} ${extractedMessage} ${rawMsg}`.toLowerCase();

  if (
    extractedStatus === 402 ||
    combined.includes('payment_required') ||
    combined.includes('prepayment credits') ||
    combined.includes('credits are depleted')
  ) {
    return {
      statusCode: 402,
      message:
        'The selected AI provider has no available billing credits (402). Check that provider’s billing balance or configure another provider.',
    };
  }

  if (
    extractedStatus === 429 ||
    combined.includes('resource_exhausted') ||
    combined.includes('rate limit') ||
    combined.includes('quota exceeded') ||
    combined.includes('insufficient_quota')
  ) {
    return {
      statusCode: 429,
      message:
        'The selected AI provider reached its quota or rate limit (429). Retry later or use another configured provider.',
    };
  }

  if (
    extractedStatus === 401 ||
    extractedStatus === 403 ||
    combined.includes('permission_denied') ||
    combined.includes('api key not valid') ||
    combined.includes('invalid api key') ||
    combined.includes('incorrect api key') ||
    combined.includes('unauthorized')
  ) {
    return {
      statusCode: 403,
      message:
        'The selected AI provider rejected its credentials (401/403). Check that provider’s server-side API key.',
    };
  }

  if (extractedStatus === 404 || combined.includes('not_found')) {
    return {
      statusCode: 404,
      message: `Upstream model unavailable (404): ${extractedMessage}`,
    };
  }

  if (extractedStatus === 400 || combined.includes('invalid_argument')) {
    return {
      statusCode: 400,
      message: `Invalid model request (400): ${extractedMessage}`,
    };
  }

  return {
    statusCode: extractedStatus >= 400 && extractedStatus < 600 ? extractedStatus : 502,
    message: extractedMessage.replace(/\s+/g, ' ').trim().slice(0, 260),
  };
}

export async function getAvailableHybridModels(): Promise<HybridModelDescriptor[]> {
  const hasOpenAI = hasOpenAiKey();
  const hasGemini = hasGeminiKey();
  const hasOpenRouter = hasConfiguredSecret(process.env.OPENROUTER_API_KEY);
  const hasGroq = hasConfiguredSecret(process.env.GROQ_API_KEY);
  const hasAnthropic = hasConfiguredSecret(process.env.ANTHROPIC_API_KEY);
  const hasDeepSeek = hasConfiguredSecret(process.env.DEEPSEEK_API_KEY);
  const hasMistral = hasConfiguredSecret(process.env.MISTRAL_API_KEY);

  let hasOllama = false;
  const ollamaUrl = process.env.OLLAMA_URL?.trim();
  if (ollamaUrl && isSafeOllamaUrl(ollamaUrl)) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 900);
    try {
      const res = await fetch(`${ollamaUrl.replace(/\/$/, '')}/api/tags`, {
        signal: controller.signal,
      });
      hasOllama = res.ok;
    } catch {
      hasOllama = false;
    } finally {
      clearTimeout(timer);
    }
  }

  return BASE_MODEL_CATALOG.map((item) => {
    let available = false;
    if (item.provider === 'OpenAI') available = hasOpenAI;
    else if (item.provider === 'OpenRouter') available = hasOpenRouter;
    else if (item.provider === 'Groq') available = hasGroq;
    else if (item.provider === 'Anthropic') available = hasAnthropic;
    else if (item.provider === 'DeepSeek') available = hasDeepSeek;
    else if (item.provider === 'Mistral') available = hasMistral;
    else if (item.provider === 'Google Gemini') available = hasGemini;
    else if (item.provider === 'Local Ollama') available = hasOllama;
    return { ...item, available };
  });
}

export function getModelCostRate(modelId: HybridModelId): number {
  return BASE_MODEL_CATALOG.find((m) => m.id === modelId)?.costPer1kUsd ?? 0.0014;
}

const COMPLEXITY_RUBRIC_CRITERIA = [
  'Trivial lookup, greeting, or one-sentence summary.',
  'Moderate multi-point explanation or parameter comparison.',
  'Technical coding, algorithm implementation, or quantitative STEM calculation.',
  'Deep architectural design, formal physics proof, or complex root-cause debugging.',
];

export function resolveConfiguredModel(
  preferred: HybridModelId,
  available: readonly HybridModelId[],
): HybridModelId {
  const set = new Set(available);
  const deep: HybridModelId[] = [preferred, 'openai-o3-mini', 'deepseek-reasoner',
    'anthropic-claude-sonnet', 'groq-deepseek-r1', 'gemini-4-hydrogen-xhigh',
    'gemini-4-carbon', 'gemini-4-argon', 'openai-gpt-4o', 'mistral-large',
    'openrouter-auto', 'gemini-4-hydrogen-high', 'openai-gpt-4.1-mini', 'ollama-local'];
  const coding: HybridModelId[] = [preferred, 'openai-gpt-4o', 'gemini-4-hydrogen-high',
    'anthropic-claude-sonnet', 'deepseek-reasoner', 'groq-deepseek-r1',
    'mistral-large', 'openrouter-auto', 'openai-gpt-4.1-mini',
    'gemini-4-hydrogen-high', 'gemini-4-neon', 'groq-llama-3.3-70b', 'ollama-local'];
  const fast: HybridModelId[] = [preferred, 'openai-gpt-4o-mini', 'gemini-3.1-flash-lite',
    'groq-llama-3.3-70b', 'anthropic-claude-haiku', 'deepseek-chat',
    'mistral-large', 'openrouter-auto', 'ollama-local', 'openai-gpt-4.1-mini'];
  const preferredTier = BASE_MODEL_CATALOG.find((model) => model.id === preferred)?.tier;
  const isDeep = preferredTier === 'deep-reasoning';
  const isCoding = preferredTier === 'reasoning';
  return (isDeep ? deep : isCoding ? coding : fast).find((id) => set.has(id)) ?? preferred;
}

function selectModelForClassification(
  strategy: HybridStrategy,
  complexityTier: TaskComplexityTier,
  requiresCodingOrMath: boolean,
  complexityScore: number,
  confidence: number,
): { selectedModel: HybridModelId; rationale: string } {
  let preferred: HybridModelId;
  let rationale: string;

  if (strategy === 'eco') {
    if (complexityTier === 'deep_reasoning' || (requiresCodingOrMath && complexityScore > 0.72)) {
      preferred = 'openai-gpt-4o';
      rationale = 'Complex task escalated above the eco tier for safer technical analysis.';
    } else if (complexityTier === 'complex_coding' || complexityTier === 'standard') {
      preferred = 'openai-gpt-4.1-mini';
      rationale = 'Moderate or coding task routed to a capable low-latency model.';
    } else {
      preferred = 'openai-gpt-4o-mini';
      rationale = 'Simple task routed to a lightweight low-cost model.';
    }
  } else if (strategy === 'rigor') {
    if (complexityTier === 'simple' && !requiresCodingOrMath && confidence >= 0.85) {
      preferred = 'openai-gpt-4.1-mini';
      rationale = 'High-confidence simple request routed efficiently under rigor policy.';
    } else if (complexityTier === 'deep_reasoning' || complexityScore >= 0.75) {
      preferred = 'openai-o3-mini';
      rationale = 'Deep reasoning or architectural task escalated to a reasoning-class model.';
    } else {
      preferred = 'openai-gpt-4o';
      rationale = 'Complex STEM or coding task routed to a stronger general model.';
    }
  } else if (complexityTier === 'simple' && !requiresCodingOrMath && complexityScore < 0.35) {
    preferred = 'openai-gpt-4o-mini';
    rationale = 'Simple request routed to a lightweight model for low latency and cost.';
  } else if (complexityTier === 'deep_reasoning' || complexityScore >= 0.8) {
    preferred = 'openai-o3-mini';
    rationale = 'High-complexity task routed to a reasoning-class model.';
  } else if (complexityTier === 'complex_coding' || requiresCodingOrMath) {
    preferred = 'openai-gpt-4o';
    rationale = 'Coding or quantitative STEM task routed to a capable technical model.';
  } else {
    preferred = 'openai-gpt-4.1-mini';
    rationale = 'Standard multi-factor synthesis routed to a balanced model.';
  }

  const configured = VALID_HYBRID_MODEL_IDS.filter(isProviderConfigured);
  const selectedModel = resolveConfiguredModel(preferred, configured);
  if (selectedModel !== preferred) {
    rationale += ` Preferred model unavailable; failover selected ${selectedModel}.`;
  }
  return { selectedModel, rationale };
}

const CHAT_CLASSIFIER_PRIORITY: HybridModelId[] = [
  'openai-gpt-4o-mini',
  'groq-llama-3.3-70b',
  'openrouter-auto',
  'deepseek-chat',
  'anthropic-claude-haiku',
  'mistral-large',
  'gemini-3.1-flash-lite',
  'ollama-local',
];

async function classifyViaChatClassifier(
  prompt: string,
  strategy: HybridStrategy,
): Promise<{ decision: RoutingDecision | null; lastError: HybridRouterError | null }> {
  const candidates = CHAT_CLASSIFIER_PRIORITY.filter(isProviderConfigured);
  if (candidates.length === 0) {
    return { decision: null, lastError: null };
  }

  const started = Date.now();
  const sys =
    'Return ONLY valid compact JSON with keys: "task_tier" (one of "simple","standard","complex_coding","deep_reasoning"), "needs_coding_or_math" (boolean), "complexity_score" (number 0..1), "confidence" (number 0..1).';

  let lastError: HybridRouterError | null = null;

  for (const candidate of candidates) {
    try {
      const res = await invokeSingleModel(candidate, `Classify this request:\n${prompt}`, sys);
      const jsonMatch = res.text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) continue;
      const parsed = JSON.parse(jsonMatch[0]) as {
        task_tier?: string;
        needs_coding_or_math?: boolean;
        complexity_score?: number;
        confidence?: number;
      };
      const tier = (['simple', 'standard', 'complex_coding', 'deep_reasoning'].includes(
        String(parsed.task_tier),
      )
        ? parsed.task_tier
        : 'standard') as TaskComplexityTier;
      const rawConfidence = Number(parsed.confidence ?? 0.85);
      const confidence = Number.isFinite(rawConfidence)
        ? Math.max(0.5, Math.min(0.99, rawConfidence))
        : 0.75;
      const rawComplexity = Number(parsed.complexity_score ?? 0.5);
      const complexityScore = Number.isFinite(rawComplexity)
        ? Math.max(0, Math.min(1, rawComplexity))
        : 0.5;
      const requiresCodingOrMath = Boolean(parsed.needs_coding_or_math);

      const { selectedModel, rationale } = selectModelForClassification(
        strategy,
        tier,
        requiresCodingOrMath,
        complexityScore,
        confidence,
      );

      const probs: Record<string, number> = {
        simple: 0.05,
        standard: 0.05,
        complex_coding: 0.05,
        deep_reasoning: 0.05,
      };
      probs[tier] = confidence;

      return {
        decision: {
          classifierModel: candidate,
          complexityTier: tier,
          confidence: Number(confidence.toFixed(3)),
          probabilities: probs,
          complexityScore: Number(complexityScore.toFixed(3)),
          requiresCodingOrMath,
          selectedModel,
          rationale,
          classifierLatencyMs: Date.now() - started,
        },
        lastError: null,
      };
    } catch (err) {
      const formatted = formatUpstreamApiError(err);
      if (!lastError) {
        lastError = new HybridRouterError(formatted.message, formatted.statusCode);
      }
    }
  }
  return { decision: null, lastError };
}

export function classifyPromptHeuristically(prompt: string): {
  complexityTier: TaskComplexityTier;
  requiresCodingOrMath: boolean;
  complexityScore: number;
} {
  const text = prompt.toLowerCase();
  const codeSignals = /\b(code|coding|typescript|javascript|python|sql|compile|debug|refactor|algorithm|function|class|api|stack trace|exception|test suite)\b/.test(text);
  const mathSignals = /\b(equation|derive|integral|differential|matrix|proof|calculate|numerical|physics|quantum|relativistic)\b/.test(text);
  const deepSignals = /\b(architecture|root cause|formal proof|security audit|threat model|multi[- ]step|optimise|optimize|system design|failure analysis)\b/.test(text);
  const complexityScore = Math.min(0.98,
    0.18 + (codeSignals ? 0.28 : 0) + (mathSignals ? 0.24 : 0) + (deepSignals ? 0.28 : 0) +
    (text.length > 1800 ? 0.12 : text.length > 700 ? 0.06 : 0));
  const requiresCodingOrMath = codeSignals || mathSignals;
  const complexityTier: TaskComplexityTier = deepSignals || complexityScore >= 0.78
    ? 'deep_reasoning'
    : codeSignals && mathSignals ? 'complex_coding'
    : complexityScore >= 0.42 ? 'standard' : 'simple';
  return { complexityTier, requiresCodingOrMath, complexityScore };
}

export async function classifyAndSelectModel(
  prompt: string,
  strategy: HybridStrategy,
): Promise<RoutingDecision> {
  const started = Date.now();
  const chatAttempt = await classifyViaChatClassifier(prompt, strategy);
  if (chatAttempt.decision) return chatAttempt.decision;

  // Deterministic local fallback keeps routing available when classifier APIs are
  // unavailable, unconfigured, rate-limited, or return malformed JSON.
  const heuristic = classifyPromptHeuristically(prompt);
  const confidence = 0.62;
  const { selectedModel, rationale } = selectModelForClassification(
    strategy,
    heuristic.complexityTier,
    heuristic.requiresCodingOrMath,
    heuristic.complexityScore,
    confidence,
  );
  const probabilities: Record<string, number> = {
    simple: 0, standard: 0, complex_coding: 0, deep_reasoning: 0,
  };
  probabilities[heuristic.complexityTier] = confidence;
  return {
    classifierModel: 'local-heuristic-fallback',
    complexityTier: heuristic.complexityTier,
    confidence,
    probabilities,
    complexityScore: Number(heuristic.complexityScore.toFixed(3)),
    requiresCodingOrMath: heuristic.requiresCodingOrMath,
    selectedModel,
    rationale: `Local heuristic fallback used because live classifier providers were unavailable or returned invalid output. ${rationale}`,
    classifierLatencyMs: Date.now() - started,
  };
}

export interface HybridCallResult {
  text: string;
  modelId: HybridModelId;
  provider: string;
  tokens: number;
  costUsd: number;
  latencyMs: number;
}

function isProviderConfigured(modelId: HybridModelId): boolean {
  if (
    modelId === 'openai-gpt-4o-mini' ||
    modelId === 'openai-gpt-4.1-mini' ||
    modelId === 'openai-gpt-4o' ||
    modelId === 'openai-o3-mini'
  ) {
    return hasOpenAiKey();
  }
  if (modelId === 'openrouter-auto') return hasConfiguredSecret(process.env.OPENROUTER_API_KEY);
  if (modelId === 'groq-llama-3.3-70b' || modelId === 'groq-deepseek-r1') {
    return hasConfiguredSecret(process.env.GROQ_API_KEY);
  }
  if (modelId === 'anthropic-claude-haiku' || modelId === 'anthropic-claude-sonnet') {
    return hasConfiguredSecret(process.env.ANTHROPIC_API_KEY);
  }
  if (modelId === 'deepseek-chat' || modelId === 'deepseek-reasoner') {
    return hasConfiguredSecret(process.env.DEEPSEEK_API_KEY);
  }
  if (modelId === 'mistral-large') {
    return hasConfiguredSecret(process.env.MISTRAL_API_KEY);
  }
  if (modelId.startsWith('gemini-')) return hasGeminiKey();
  if (modelId === 'ollama-local') {
    const ollamaUrl = process.env.OLLAMA_URL?.trim();
    return Boolean(ollamaUrl && isSafeOllamaUrl(ollamaUrl));
  }
  return false;
}

async function parseErrorResponseMessage(res: Response): Promise<string> {
  try {
    const raw = await res.text();
    if (!raw) return `HTTP ${res.status}`;
    const parsed = JSON.parse(raw) as {
      error?: { message?: string } | string;
      message?: string;
    };
    if (typeof parsed.error === 'string') return parsed.error;
    if (parsed.error?.message) return parsed.error.message;
    if (parsed.message) return parsed.message;
    return raw.slice(0, 160);
  } catch {
    return `HTTP ${res.status}`;
  }
}

async function callOpenAiCompatibleProvider(params: {
  url: string;
  apiKey: string;
  targetModel: string;
  modelId: HybridModelId;
  provider: string;
  prompt: string;
  systemInstruction: string;
  costRate: number;
  started: number;
  extraHeaders?: Record<string, string>;
}): Promise<HybridCallResult> {
  const res = await fetch(params.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
      ...(params.extraHeaders ?? {}),
    },
    signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({
      model: params.targetModel,
      messages: [
        { role: 'system', content: params.systemInstruction },
        { role: 'user', content: params.prompt },
      ],
    }),
  });
  if (!res.ok) {
    const detail = await parseErrorResponseMessage(res);
    throw new HybridRouterError(
      `${params.provider} upstream error (${res.status}): ${detail}`,
      res.status,
    );
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { total_tokens?: number };
  };
  const text = (data.choices?.[0]?.message?.content ?? '').trim();
  if (!text) {
    throw new HybridRouterError(
      `Model ${params.modelId} returned an empty response.`,
      502,
    );
  }
  const tokens =
    data.usage?.total_tokens ?? Math.round((params.prompt.length + text.length) / 4);
  return {
    text,
    modelId: params.modelId,
    provider: params.provider,
    tokens,
    costUsd: Number(((tokens / 1000) * params.costRate).toFixed(4)),
    latencyMs: Date.now() - params.started,
  };
}

async function invokeSingleModel(
  modelId: HybridModelId,
  prompt: string,
  systemInstruction: string,
): Promise<HybridCallResult> {
  const started = Date.now();
  const costRate = getModelCostRate(modelId);

  if (
    modelId === 'openai-gpt-4o-mini' ||
    modelId === 'openai-gpt-4.1-mini' ||
    modelId === 'openai-gpt-4o' ||
    modelId === 'openai-o3-mini'
  ) {
    const openaiKey = process.env.OPENAI_API_KEY?.trim();
    if (!hasConfiguredSecret(openaiKey)) {
      throw new HybridRouterError(
        'OPENAI_API_KEY is not configured in Settings -> Secrets on the server.',
        400,
      );
    }
    const targetModel =
      modelId === 'openai-gpt-4o-mini'
        ? 'gpt-4o-mini'
        : modelId === 'openai-gpt-4.1-mini'
          ? 'gpt-4.1-mini'
          : modelId === 'openai-o3-mini'
            ? 'o3-mini'
            : 'gpt-4o';

    return callOpenAiCompatibleProvider({
      url: 'https://api.openai.com/v1/chat/completions',
      apiKey: openaiKey!,
      targetModel,
      modelId,
      provider: 'OpenAI',
      prompt,
      systemInstruction,
      costRate,
      started,
    });
  }

  if (modelId === 'openrouter-auto') {
    const key = process.env.OPENROUTER_API_KEY?.trim();
    if (!key) throw new HybridRouterError('OPENROUTER_API_KEY not configured.', 400);
    return callOpenAiCompatibleProvider({
      url: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey: key,
      targetModel: 'openrouter/auto',
      modelId,
      provider: 'OpenRouter',
      prompt,
      systemInstruction,
      costRate,
      started,
      extraHeaders: { 'X-Title': 'AETHER-WARP Hybrid R&D' },
    });
  }

  if (modelId === 'groq-llama-3.3-70b' || modelId === 'groq-deepseek-r1') {
    const groqKey = process.env.GROQ_API_KEY?.trim();
    if (!groqKey) {
      throw new HybridRouterError('GROQ_API_KEY is not configured on the server.', 400);
    }
    return callOpenAiCompatibleProvider({
      url: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey: groqKey,
      targetModel:
        modelId === 'groq-deepseek-r1'
          ? process.env.GROQ_MODEL_REASONING?.trim() || 'deepseek-r1-distill-llama-70b'
          : process.env.GROQ_MODEL_FAST?.trim() || 'llama-3.3-70b-versatile',
      modelId,
      provider: 'Groq',
      prompt,
      systemInstruction,
      costRate,
      started,
    });
  }

  if (modelId === 'deepseek-chat' || modelId === 'deepseek-reasoner') {
    const dsKey = process.env.DEEPSEEK_API_KEY?.trim();
    if (!dsKey) {
      throw new HybridRouterError('DEEPSEEK_API_KEY is not configured on the server.', 400);
    }
    return callOpenAiCompatibleProvider({
      url: 'https://api.deepseek.com/chat/completions',
      apiKey: dsKey,
      targetModel: modelId === 'deepseek-reasoner' ? 'deepseek-reasoner' : 'deepseek-chat',
      modelId,
      provider: 'DeepSeek',
      prompt,
      systemInstruction,
      costRate,
      started,
    });
  }

  if (modelId === 'mistral-large') {
    const mistralKey = process.env.MISTRAL_API_KEY?.trim();
    if (!mistralKey) {
      throw new HybridRouterError('MISTRAL_API_KEY is not configured on the server.', 400);
    }
    return callOpenAiCompatibleProvider({
      url: 'https://api.mistral.ai/v1/chat/completions',
      apiKey: mistralKey,
      targetModel: 'mistral-large-latest',
      modelId,
      provider: 'Mistral',
      prompt,
      systemInstruction,
      costRate,
      started,
    });
  }

  if (modelId === 'anthropic-claude-haiku' || modelId === 'anthropic-claude-sonnet') {
    const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
    if (!anthropicKey) {
      throw new HybridRouterError(
        'ANTHROPIC_API_KEY is not configured on the server.',
        400,
      );
    }
    const targetModel =
      modelId === 'anthropic-claude-sonnet'
        ? process.env.ANTHROPIC_MODEL_REASONING?.trim() || 'claude-sonnet-4-20250514'
        : process.env.ANTHROPIC_MODEL_FAST?.trim() || 'claude-3-5-haiku-latest';
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': anthropicKey,
        'anthropic-version': '2023-06-01',
      },
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        model: targetModel,
        max_tokens: 1024,
        system: systemInstruction,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!res.ok) {
      const detail = await parseErrorResponseMessage(res);
      throw new HybridRouterError(`Anthropic upstream error (${res.status}): ${detail}`, res.status);
    }
    const data = (await res.json()) as {
      content?: Array<{ type?: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const text = (data.content?.find((c) => c.type === 'text')?.text ?? '').trim();
    if (!text) {
      throw new HybridRouterError(`Model ${modelId} returned an empty response.`, 502);
    }
    const tokens =
      (data.usage?.input_tokens ?? 0) + (data.usage?.output_tokens ?? 0) ||
      Math.round((prompt.length + text.length) / 4);
    return {
      text,
      modelId,
      provider: 'Anthropic',
      tokens,
      costUsd: Number(((tokens / 1000) * costRate).toFixed(4)),
      latencyMs: Date.now() - started,
    };
  }

  if (modelId.startsWith('gemini-')) {
    const ai = getGeminiClient();
    if (!ai) {
      throw new HybridRouterError(
        'GEMINI_API_KEY is not configured on the server.',
        400,
      );
    }

    const fastGeminiModel = process.env.GEMINI_MODEL_FAST?.trim() || 'gemini-2.5-flash';
    const reasoningGeminiModel = process.env.GEMINI_MODEL_REASONING?.trim() || 'gemini-2.5-pro';
    const actualModel =
      modelId === 'gemini-4-hydrogen-high' ||
      modelId === 'gemini-4-hydrogen-xhigh' ||
      modelId === 'gemini-4-carbon' ||
      modelId === 'gemini-4-argon'
        ? reasoningGeminiModel
        : fastGeminiModel;



    let response;
    try {
      response = await ai.models.generateContent({
        model: actualModel,
        contents: prompt,
        config: { systemInstruction },
      });
    } catch (err) {
      const formatted = formatUpstreamApiError(err);
      throw new HybridRouterError(formatted.message, formatted.statusCode);
    }

    const text = (response.text ?? '').trim();
    if (!text) {
      throw new HybridRouterError(`Model ${modelId} returned an empty response.`, 502);
    }

    const tokens =
      response.usageMetadata?.totalTokenCount ??
      Math.max(120, Math.round((prompt.length + text.length) / 4));
    const costUsd = Number(((tokens / 1000) * costRate).toFixed(4));

    return {
      text,
      modelId,
      provider: 'Google Gemini',
      tokens,
      costUsd,
      latencyMs: Date.now() - started,
    };
  }

  if (modelId === 'ollama-local') {
    const ollamaUrl = process.env.OLLAMA_URL?.trim();
    if (!ollamaUrl || !isSafeOllamaUrl(ollamaUrl)) {
      throw new HybridRouterError('OLLAMA_URL is not configured on the server.', 400);
    }
    const res = await fetch(`${ollamaUrl.replace(/\/$/, '')}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        model: process.env.OLLAMA_MODEL?.trim() || 'llama3',
        prompt: `${systemInstruction}\n\n${prompt}`,
        stream: false,
      }),
    });
    if (!res.ok) {
      throw new HybridRouterError(`Ollama returned status ${res.status}`, res.status);
    }
    const data = (await res.json()) as { response?: string; eval_count?: number };
    const text = (data.response ?? '').trim();
    if (!text) {
      throw new HybridRouterError('Ollama returned an empty response.', 502);
    }
    const tokens = data.eval_count ?? Math.round((prompt.length + text.length) / 4);
    return {
      text,
      modelId,
      provider: 'Local Ollama',
      tokens,
      costUsd: 0,
      latencyMs: Date.now() - started,
    };
  }

  throw new HybridRouterError(`Unsupported hybrid model: ${modelId}`, 400);
}

export async function callHybridModelWithFallback(
  preferredModel: HybridModelId,
  prompt: string,
  systemInstruction: string,
): Promise<HybridCallResult> {
  const ordered: HybridModelId[] = [preferredModel];

  const pushUnique = (id: HybridModelId) => {
    if (!ordered.includes(id)) ordered.push(id);
  };

  // Primary OpenAI tier failover first
  pushUnique('openai-gpt-4o-mini');
  pushUnique('openai-gpt-4.1-mini');
  pushUnique('openai-gpt-4o');
  pushUnique('openai-o3-mini');

  // External 24/7 failover pool
  pushUnique('openrouter-auto');
  pushUnique('groq-llama-3.3-70b');
  pushUnique('groq-deepseek-r1');
  pushUnique('deepseek-chat');
  pushUnique('deepseek-reasoner');
  pushUnique('anthropic-claude-haiku');
  pushUnique('anthropic-claude-sonnet');
  pushUnique('mistral-large');
  pushUnique('ollama-local');

  // Gemini secondary failover only after OpenAI / configured gateways
  pushUnique('gemini-3.1-flash-lite');
  pushUnique('gemini-4-hydrogen-low');
  pushUnique('gemini-4-hydrogen-medium');
  pushUnique('gemini-4-hydrogen-high');
  pushUnique('gemini-4-hydrogen-xhigh');
  pushUnique('gemini-4-neon');
  pushUnique('gemini-4-carbon');
  pushUnique('gemini-4-argon');

  const configuredCandidates = ordered.filter(isProviderConfigured);
  if (configuredCandidates.length === 0) {
    throw new HybridRouterError(
      'OPENAI_API_KEY is not configured. Add OPENAI_API_KEY (or an optional failover key) in Settings -> Secrets.',
      400,
    );
  }

  const resolvedPreferred = resolveConfiguredModel(preferredModel, configuredCandidates);
  const executionOrder = [
    resolvedPreferred,
    ...configuredCandidates.filter((candidate) => candidate !== resolvedPreferred),
  ];

  let firstUpstreamError: HybridRouterError | null = null;
  let attemptedCount = 0;
  const providersAlreadyCountedForCircuit = new Set<FleetProvider>();
  const providerByModel: Record<string, FleetProvider> = {
    'openai-gpt-4o-mini': 'OpenAI', 'openai-gpt-4.1-mini': 'OpenAI',
    'openai-gpt-4o': 'OpenAI', 'openai-o3-mini': 'OpenAI',
    'openrouter-auto': 'OpenRouter', 'groq-llama-3.3-70b': 'Groq',
    'groq-deepseek-r1': 'Groq', 'deepseek-chat': 'DeepSeek',
    'deepseek-reasoner': 'DeepSeek', 'anthropic-claude-haiku': 'Anthropic',
    'anthropic-claude-sonnet': 'Anthropic', 'mistral-large': 'Mistral',
    'ollama-local': 'Local Ollama',
  };
  for (const candidate of executionOrder) {
    const candidateProvider = providerByModel[candidate] ?? 'Google Gemini';
    if (isProviderCircuitOpen(candidateProvider)) continue;
    attemptedCount += 1;
    const attemptStarted = Date.now();
    try {
      const result = await invokeSingleModel(candidate, prompt, systemInstruction);
      recordProviderAttempt({
        provider: result.provider as import('./aiFleetControl').FleetProvider,
        modelId: candidate,
        success: true,
        latencyMs: result.latencyMs,
        at: new Date().toISOString(),
      });
      return result;
    } catch (err) {
      const formatted = formatUpstreamApiError(err);
      const isTransientProviderFailure =
        formatted.statusCode === 408 ||
        formatted.statusCode === 429 ||
        formatted.statusCode >= 500;
      const countsTowardCircuit =
        isTransientProviderFailure &&
        !providersAlreadyCountedForCircuit.has(candidateProvider);
      if (countsTowardCircuit) {
        providersAlreadyCountedForCircuit.add(candidateProvider);
      }
      recordProviderAttempt({
        provider: candidateProvider,
        modelId: candidate,
        success: false,
        latencyMs: Date.now() - attemptStarted,
        statusCode: formatted.statusCode,
        countsTowardCircuit,
        at: new Date().toISOString(),
      });
      if (!firstUpstreamError) {
        firstUpstreamError = new HybridRouterError(
          formatted.message,
          formatted.statusCode,
        );
      }
    }
  }

  if (attemptedCount === 0) {
    throw new HybridRouterError(
      'All configured AI provider circuits are temporarily open after repeated failures. Retry after the cooldown or inspect GET /api/ai-fleet/health.',
      503,
    );
  }
  throw (
    firstUpstreamError ??
    new HybridRouterError('All attempted hybrid model routes failed.', 502)
  );
}
