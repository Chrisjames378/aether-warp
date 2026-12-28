import { createHash, randomUUID } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import {
  AGENT_ROLES,
  AgentRole,
  EnsembleRunResult,
  FleetAgentStatus,
  FleetDeployReport,
  HybridModelDescriptor,
  HybridModelId,
  HybridStrategy,
  RoutingDecision,
  TaskComplexityTier,
  USD_TO_NZD,
} from '../src/shared/warpTypes';
import {
  ALL_MANAGED_PROVIDERS,
  isModelConfiguredInEnv,
  isSafeProviderUrl,
  MODEL_PROVIDER_CONFIG,
  readValidEnvSecret,
} from './providerConfig';
import { executeWithResilience, providerResilience } from './resilience';
import { agentMemory, AGENT_TOOL_ALLOWLISTS } from './agentMemory';
import { calculateModelCostUsd } from './modelPricing';
import { callOpenAiResponses } from './openAiResponses';
import { shouldAllowOfflineDiagnosticFallback } from './modelSafetyPolicy';
import { callGeminiInteraction } from './geminiInteractions';
import { calculateGeminiModelCostUsd, getGeminiPublishedPricing } from './geminiPricing';
import { buildNativeToolSystemInstruction, type NativeAgentToolBundle } from './nativeAgentTools';
import { readAiGatewayEnvironment, resolveAiGatewayConfig } from './cloudflareAiGatewayConfig';
import { AgentWorkflowBudget } from './agentWorkflowBudget';
import { recordModelCallFailure, recordModelCallSuccess } from './modelCallTelemetry';
import { canAttemptProvider, DEFAULT_MAX_PROVIDER_ATTEMPTS, resolveProviderAttemptLimit } from './providerAttemptPolicy';

export class HybridRouterError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'HybridRouterError';
    this.statusCode = statusCode;
  }
}

export const VALID_HYBRID_MODEL_IDS: readonly HybridModelId[] = [
  'openai-gpt-6.3-astra',
  'openai-gpt-6.2-sol',
  'openai-gpt-6.1-terra',
  'openai-gpt-6-luna',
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
  'xai-grok-3-mini',
  'cohere-command-r-plus',
  'together-mixtral-8x22b',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-4-hydrogen-low',
  'gemini-4-hydrogen-medium',
  'gemini-4-hydrogen-high',
  'gemini-4-hydrogen-xhigh',
  'gemini-4-neon',
  'gemini-helium',
  'gemini-4-carbon',
  'gemini-4-argon',
  'ollama-local',
  'local-echo',
  'mock-reasoner',
];

export const BASE_MODEL_CATALOG: Omit<HybridModelDescriptor, 'available'>[] = [
  {
    id: 'openai-gpt-6.3-astra',
    label: 'OpenAI GPT-6.3 Astra (Frontier Research & Engineering)',
    provider: 'OpenAI',
    tier: 'deep-reasoning',
    thinkingDepth: 'High / XHigh / Max reasoning',
    costPer1kUsd: 0.024,
    inputUsdPerMillion: 8,
    outputUsdPerMillion: 40,
    cachedInputUsdPerMillion: 0.4,
    longContextThresholdTokens: 272_000,
    longInputUsdPerMillion: 16,
    longOutputUsdPerMillion: 60,
    longCachedInputUsdPerMillion: 0.8,
    maxInputTokens: 922_000,
    pricingSource: 'https://developers.openai.com/api/docs/pricing',
    pricingVerifiedAt: '2026-12-22',
    contextWindowTokens: 1_050_000,
    maxOutputTokens: 128_000,
    capabilities: ['deep-analysis', 'coding', 'mathematics', 'science', 'web-search', 'file-search', 'computer-use', 'multimodal'],
    lifecycle: 'current',
    description: 'Current flagship for the hardest research, complex engineering synthesis, code review, and independent red-team work. Provider access must be verified at runtime.',
  },
  {
    id: 'openai-gpt-6.2-sol',
    label: 'OpenAI GPT-6.2 Sol (Advanced Generalist & Coding)',
    provider: 'OpenAI',
    tier: 'reasoning',
    thinkingDepth: 'Low / Medium / High / XHigh / Max reasoning',
    costPer1kUsd: 0.006,
    inputUsdPerMillion: 2,
    outputUsdPerMillion: 10,
    cachedInputUsdPerMillion: 0.1,
    longContextThresholdTokens: 272_000,
    longInputUsdPerMillion: 4,
    longOutputUsdPerMillion: 15,
    longCachedInputUsdPerMillion: 0.2,
    maxInputTokens: 922_000,
    pricingSource: 'https://developers.openai.com/api/docs/pricing',
    pricingVerifiedAt: '2026-12-22',
    contextWindowTokens: 1_050_000,
    maxOutputTokens: 128_000,
    capabilities: ['analysis', 'coding', 'mathematics', 'functions', 'web-search', 'file-search', 'computer-use', 'multimodal'],
    lifecycle: 'current',
    description: 'High-capability everyday model for software engineering, technical planning, structured synthesis, and specialist work.',
  },
  {
    id: 'openai-gpt-6.1-terra',
    label: 'OpenAI GPT-6.1 Terra (Visual Reasoning & Fast Precision)',
    provider: 'OpenAI',
    tier: 'fast',
    thinkingDepth: 'None / Low / Medium / High / XHigh / Max reasoning',
    costPer1kUsd: 0.003,
    inputUsdPerMillion: 1,
    outputUsdPerMillion: 5,
    cachedInputUsdPerMillion: 0.05,
    longContextThresholdTokens: 272_000,
    longInputUsdPerMillion: 2,
    longOutputUsdPerMillion: 7.5,
    longCachedInputUsdPerMillion: 0.1,
    maxInputTokens: 922_000,
    pricingSource: 'https://developers.openai.com/api/docs/pricing',
    pricingVerifiedAt: '2026-12-22',
    contextWindowTokens: 1_050_000,
    maxOutputTokens: 128_000,
    capabilities: ['visual-reasoning', 'structured-writing', 'functions', 'web-search', 'file-search', 'computer-use', 'multimodal'],
    lifecycle: 'current',
    description: 'Efficient model for visual inspection, routine technical review, and precision workflows where latency and cost matter.',
  },
  {
    id: 'openai-gpt-6-luna',
    label: 'OpenAI GPT-6 Luna (Low-Cost High-Volume)',
    provider: 'OpenAI',
    tier: 'eco',
    thinkingDepth: 'Fast / focused reasoning',
    costPer1kUsd: 0.0003,
    inputUsdPerMillion: 0.1,
    outputUsdPerMillion: 0.5,
    cachedInputUsdPerMillion: 0.01,
    longContextThresholdTokens: 272_000,
    longInputUsdPerMillion: 0.2,
    longOutputUsdPerMillion: 0.75,
    longCachedInputUsdPerMillion: 0.02,
    maxInputTokens: 922_000,
    pricingSource: 'https://developers.openai.com/api/docs/pricing',
    pricingVerifiedAt: '2026-12-22',
    contextWindowTokens: 1_050_000,
    maxOutputTokens: 128_000,
    capabilities: ['summarization', 'classification', 'structured-output', 'functions', 'web-search', 'file-search', 'computer-use', 'multimodal'],
    lifecycle: 'current',
    description: 'Low-cost model for intake, classification, triage, routine summaries, and high-volume assistant tasks.',
  },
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
    id: 'xai-grok-3-mini',
    label: 'xAI Grok 3 Mini',
    provider: 'xAI',
    tier: 'fast',
    thinkingDepth: 'Fast Aerospace Reasoning',
    costPer1kUsd: 0.0015,
    description: 'High-speed xAI model via api.x.ai when XAI_API_KEY is configured.',
  },
  {
    id: 'cohere-command-r-plus',
    label: 'Cohere Command R+',
    provider: 'Cohere',
    tier: 'reasoning',
    thinkingDepth: 'Enterprise RAG & Synthesis',
    costPer1kUsd: 0.003,
    description:
      'Grounded synthesis model via Cohere OpenAI-compat API when COHERE_API_KEY is set.',
  },
  {
    id: 'together-mixtral-8x22b',
    label: 'Together Mixtral 8x22B MoE',
    provider: 'Together AI',
    tier: 'reasoning',
    thinkingDepth: 'Mixture-of-Experts',
    costPer1kUsd: 0.0012,
    description:
      'Open-weight MoE synthesis via api.together.xyz when TOGETHER_API_KEY is configured.',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Google Gemini 3.5 Flash-Lite (High-Volume Multimodal)',
    provider: 'Google Gemini',
    tier: 'eco',
    thinkingDepth: 'Minimal / Low / Medium / High',
    costPer1kUsd: 0.0014,
    inputUsdPerMillion: 0.3,
    outputUsdPerMillion: 2.5,
    cachedInputUsdPerMillion: 0.03,
    pricingSource: 'https://aistudio.google.com/docs/models/gemini-3.5-flash-lite',
    pricingVerifiedAt: '2026-12-22',
    contextWindowTokens: 1_048_576,
    maxInputTokens: 1_048_576,
    maxOutputTokens: 65_536,
    capabilities: ['multimodal', 'document-parsing', 'function-calling', 'google-search', 'file-search', 'structured-output'],
    lifecycle: 'current',
    description: 'Current low-latency, low-cost subagent model for extraction, triage, routing and high-throughput multimodal tasks.',
  },
  {
    id: 'gemini-3.8-flash',
    label: 'Google Gemini 3.8 Flash (Long-Horizon Agents & Coding)',
    provider: 'Google Gemini',
    tier: 'reasoning',
    thinkingDepth: 'Low / Medium / High',
    costPer1kUsd: 0.00225,
    inputUsdPerMillion: 0.75,
    outputUsdPerMillion: 3.75,
    cachedInputUsdPerMillion: 0.075,
    pricingSource: 'https://aistudio.google.com/docs/models/gemini-3.8-flash',
    pricingVerifiedAt: '2026-12-22',
    contextWindowTokens: 1_048_576,
    maxInputTokens: 1_048_576,
    maxOutputTokens: 65_536,
    capabilities: ['long-horizon-agents', 'coding', 'multimodal', 'function-calling', 'google-search', 'file-search', 'code-execution', 'computer-use', 'structured-output'],
    lifecycle: 'current',
    description: 'Google’s most intelligent Flash model for long-horizon software engineering, autonomous agent workflows and complex enterprise tasks. Paid-tier price rises from USD 0.75/3.75 to 1.50/7.50 per million input/output tokens on 2027-01-01.',
  },
  {
    id: 'gemini-4-hydrogen-low',
    label: 'Gemini 4 Hydrogen (Legacy · Low)',
    provider: 'Google Gemini',
    tier: 'fast',
    thinkingDepth: 'Legacy thinking level: low',
    costPer1kUsd: 0.0012,
    lifecycle: 'legacy',
    description: 'Legacy Hydrogen option retained for existing configurations; prefer Helium, Neon or Carbon for new work.',
  },
  {
    id: 'gemini-4-hydrogen-medium',
    label: 'Gemini 4 Hydrogen (Legacy · Medium)',
    provider: 'Google Gemini',
    tier: 'fast',
    thinkingDepth: 'Legacy thinking level: medium',
    costPer1kUsd: 0.0026,
    lifecycle: 'legacy',
    description: 'Legacy Hydrogen option retained for existing configurations; prefer Helium, Neon or Carbon for new work.',
  },
  {
    id: 'gemini-4-hydrogen-high',
    label: 'Gemini 4 Hydrogen (Legacy · High)',
    provider: 'Google Gemini',
    tier: 'reasoning',
    thinkingDepth: 'Legacy thinking level: high',
    costPer1kUsd: 0.0045,
    lifecycle: 'legacy',
    description: 'Legacy Hydrogen option retained for existing configurations; prefer Helium, Neon or Carbon for new work.',
  },
  {
    id: 'gemini-4-hydrogen-xhigh',
    label: 'Gemini 4 Hydrogen (Legacy · XHigh)',
    provider: 'Google Gemini',
    tier: 'deep-reasoning',
    thinkingDepth: 'Legacy thinking level: xhigh',
    costPer1kUsd: 0.0085,
    lifecycle: 'legacy',
    description: 'Legacy Hydrogen option retained for existing configurations; prefer Helium, Neon or Carbon for new work.',
  },
  {
    id: 'gemini-4-neon',
    label: 'Google Gemini 4 Neon (Frontier Coding & Science)',
    provider: 'Google Gemini',
    tier: 'reasoning',
    thinkingDepth: 'Low / Medium / High / XHigh',
    costPer1kUsd: 0.009,
    inputUsdPerMillion: 3,
    outputUsdPerMillion: 15,
    cachedInputUsdPerMillion: 0.15,
    pricingSource: 'https://aistudio.google.com/docs/models/gemini-4-neon',
    pricingVerifiedAt: '2026-12-22',
    contextWindowTokens: 1_048_576,
    maxInputTokens: 1_048_576,
    maxOutputTokens: 65_536,
    capabilities: ['deep-reasoning', 'coding', 'mathematics', 'science', 'multimodal', 'function-calling', 'google-search', 'file-search', 'computer-use'],
    lifecycle: 'current',
    description: 'Frontier model for complex engineering, knowledge work and science with a 1M-token context window.',
  },
  {
    id: 'gemini-helium',
    label: 'Google Gemini Helium (Advanced Fast Agent)',
    provider: 'Google Gemini',
    tier: 'reasoning',
    thinkingDepth: 'Minimal / Low / Medium / High / XHigh',
    costPer1kUsd: 0.0045,
    inputUsdPerMillion: 1.5,
    outputUsdPerMillion: 7.5,
    cachedInputUsdPerMillion: 0.075,
    pricingSource: 'https://aistudio.google.com/docs/models/gemini-helium',
    pricingVerifiedAt: '2026-12-22',
    contextWindowTokens: 1_048_576,
    maxInputTokens: 1_048_576,
    maxOutputTokens: 65_536,
    capabilities: ['multimodal', 'parallel-subagents', 'function-calling', 'google-search', 'file-search', 'computer-use', 'structured-output'],
    lifecycle: 'current',
    description: 'Fast advanced model for high-volume workloads, parallel subagents and complex everyday tasks.',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Google Gemini 4 Carbon (Deep Science & Engineering)',
    provider: 'Google Gemini',
    tier: 'deep-reasoning',
    thinkingDepth: 'Low / Medium / High',
    costPer1kUsd: 0.012,
    inputUsdPerMillion: 4,
    outputUsdPerMillion: 20,
    cachedInputUsdPerMillion: 0.2,
    pricingSource: 'https://aistudio.google.com/docs/models/gemini-4-carbon',
    pricingVerifiedAt: '2026-12-22',
    contextWindowTokens: 1_048_576,
    maxInputTokens: 1_048_576,
    maxOutputTokens: 65_536,
    capabilities: ['deep-reasoning', 'coding', 'mathematics', 'science', 'multimodal', 'function-calling', 'google-search', 'file-search', 'computer-use'],
    lifecycle: 'current',
    description: 'Google’s most capable reasoning model for demanding software engineering, mathematics and scientific problem solving.',
  },
  {
    id: 'gemini-4-argon',
    label: 'Gemini 4 Argon (Legacy / Specialised)',
    provider: 'Google Gemini',
    tier: 'deep-reasoning',
    thinkingDepth: 'XHigh',
    costPer1kUsd: 0.026,
    lifecycle: 'legacy',
    description: 'Specialised legacy long-decode model retained for compatibility; not a default routing target.',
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
  {
    id: 'local-echo',
    label: 'Local Diagnostic Loopback (Key-Free)',
    provider: 'Local Diagnostic',
    tier: 'eco',
    thinkingDepth: 'Deterministic Loopback ($0)',
    costPer1kUsd: 0.0,
    description:
      'Always-available deterministic diagnostic loopback channel for key-free connectivity drills.',
    offline: true,
  },
  {
    id: 'mock-reasoner',
    label: 'Offline Evaluator (Drill Channel)',
    provider: 'Offline Evaluator',
    tier: 'eco',
    thinkingDepth: 'Structured Drill Verdict ($0)',
    costPer1kUsd: 0.0,
    description:
      'Key-free deterministic evaluator channel for structured offline safety/ensemble drill checks.',
    offline: true,
  },
];

export const STRATEGY_AGENT_PRESETS: Record<
  Exclude<HybridStrategy, 'custom'>,
  Record<AgentRole, HybridModelId>
> = {
  eco: {
    'Mission Planner': 'openai-gpt-6-luna',
    Director: 'openai-gpt-6-luna',
    'Propulsion Physicist': 'openai-gpt-6.2-sol',
    'Red-Team Critic': 'openai-gpt-6.3-astra',
    'Naval CAD': 'openai-gpt-6.2-sol',
    'Exo-Suit BioMed': 'openai-gpt-6.2-sol',
    'Astrophysics Nav': 'openai-gpt-6.2-sol',
    'Colony Robotics': 'openai-gpt-6-luna',
    'Quantum Metrologist': 'openai-gpt-6.2-sol',
    'Materials Scientist': 'openai-gpt-6.2-sol',
    'Flight Ops Surgeon': 'openai-gpt-6.2-sol',
    'Interstellar Diplomat': 'openai-gpt-6-luna',
    'Fleet Safety Officer': 'openai-gpt-6.3-astra',
    'Cryobiology Research': 'openai-gpt-6.2-sol',
    'Organ Preservation Engineer': 'openai-gpt-6.2-sol',
    'Rewarming Systems Engineer': 'openai-gpt-6.2-sol',
    'Radiation Biology Specialist': 'openai-gpt-6.2-sol',
    'Life Support Reliability Engineer': 'openai-gpt-6.2-sol',
    'Cryosleep Red-Team': 'openai-gpt-6.2-sol',
    'Orbital Mechanics Specialist': 'openai-gpt-6.2-sol',
    'Propulsion & Fuel Analyst': 'openai-gpt-6.2-sol',
    'Spacecraft Systems Integrator': 'openai-gpt-6.2-sol',
    'CAD Manufacturing Engineer': 'openai-gpt-6.2-sol',
  },
  balanced: {
    'Mission Planner': 'openai-gpt-6.2-sol',
    Director: 'openai-gpt-6.2-sol',
    'Propulsion Physicist': 'openai-gpt-6.3-astra',
    'Red-Team Critic': 'openai-gpt-6.3-astra',
    'Naval CAD': 'openai-gpt-6.2-sol',
    'Exo-Suit BioMed': 'openai-gpt-6.2-sol',
    'Astrophysics Nav': 'openai-gpt-6.3-astra',
    'Colony Robotics': 'openai-gpt-6.2-sol',
    'Quantum Metrologist': 'openai-gpt-6.3-astra',
    'Materials Scientist': 'openai-gpt-6.2-sol',
    'Flight Ops Surgeon': 'openai-gpt-6.2-sol',
    'Interstellar Diplomat': 'openai-gpt-6-luna',
    'Fleet Safety Officer': 'openai-gpt-6.3-astra',
    'Cryobiology Research': 'openai-gpt-6.2-sol',
    'Organ Preservation Engineer': 'openai-gpt-6.2-sol',
    'Rewarming Systems Engineer': 'openai-gpt-6.2-sol',
    'Radiation Biology Specialist': 'openai-gpt-6.2-sol',
    'Life Support Reliability Engineer': 'openai-gpt-6.2-sol',
    'Cryosleep Red-Team': 'openai-gpt-6.3-astra',
    'Orbital Mechanics Specialist': 'openai-gpt-6.2-sol',
    'Propulsion & Fuel Analyst': 'openai-gpt-6.2-sol',
    'Spacecraft Systems Integrator': 'openai-gpt-6.2-sol',
    'CAD Manufacturing Engineer': 'openai-gpt-6.2-sol',
  },
  rigor: {
    'Mission Planner': 'openai-gpt-6.3-astra',
    Director: 'openai-gpt-6.2-sol',
    'Propulsion Physicist': 'openai-gpt-6.3-astra',
    'Red-Team Critic': 'openai-gpt-6.3-astra',
    'Naval CAD': 'openai-gpt-6.2-sol',
    'Exo-Suit BioMed': 'openai-gpt-6.3-astra',
    'Astrophysics Nav': 'openai-gpt-6.3-astra',
    'Colony Robotics': 'openai-gpt-6.2-sol',
    'Quantum Metrologist': 'openai-gpt-6.3-astra',
    'Materials Scientist': 'openai-gpt-6.3-astra',
    'Flight Ops Surgeon': 'openai-gpt-6.3-astra',
    'Interstellar Diplomat': 'openai-gpt-6.2-sol',
    'Fleet Safety Officer': 'openai-gpt-6.3-astra',
    'Cryobiology Research': 'openai-gpt-6.3-astra',
    'Organ Preservation Engineer': 'openai-gpt-6.3-astra',
    'Rewarming Systems Engineer': 'openai-gpt-6.3-astra',
    'Radiation Biology Specialist': 'openai-gpt-6.3-astra',
    'Life Support Reliability Engineer': 'openai-gpt-6.3-astra',
    'Cryosleep Red-Team': 'openai-gpt-6.3-astra',
    'Orbital Mechanics Specialist': 'openai-gpt-6.3-astra',
    'Propulsion & Fuel Analyst': 'openai-gpt-6.3-astra',
    'Spacecraft Systems Integrator': 'openai-gpt-6.3-astra',
    'CAD Manufacturing Engineer': 'openai-gpt-6.3-astra',
  },
};

export interface SpecialistRoutingRisk {
  safetyCritical?: boolean;
  securitySensitive?: boolean;
  novelPhysics?: boolean;
  lowConfidence?: boolean;
  independentVerification?: boolean;
}

export interface SpecialistRoutingDecision {
  selectedModel: HybridModelId;
  baseModel: HybridModelId;
  escalated: boolean;
  escalationReasons: string[];
  rationale: string;
}

/**
 * Risk-aware specialist selection. This is a deterministic policy layer,
 * not a claim that a model is available or that its output is correct.
 */
export function selectModelForSpecialist(
  strategy: Exclude<HybridStrategy, 'custom'>,
  role: AgentRole,
  complexityTier: TaskComplexityTier,
  complexityScore: number,
  confidence: number,
  risk: SpecialistRoutingRisk = {},
): SpecialistRoutingDecision {
  const baseModel = STRATEGY_AGENT_PRESETS[strategy][role];
  const reasons: string[] = [];
  if (risk.safetyCritical) reasons.push('safety-critical task');
  if (risk.securitySensitive) reasons.push('security-sensitive task');
  if (risk.novelPhysics) reasons.push('unvalidated or novel physics');
  if (risk.lowConfidence || !Number.isFinite(confidence) || confidence < 0.65) reasons.push('low or invalid classifier confidence');
  if (risk.independentVerification) reasons.push('independent verification requested');
  if (complexityTier === 'deep_reasoning' || !Number.isFinite(complexityScore) || complexityScore >= 0.85) {
    reasons.push('deep reasoning complexity');
  }

  const escalated = reasons.length > 0;
  const selectedModel = escalated ? 'openai-gpt-6.3-astra' : baseModel;
  return {
    selectedModel,
    baseModel,
    escalated,
    escalationReasons: reasons,
    rationale: escalated
      ? `Escalated ${role} from its ${strategy} preset to the frontier review model: ${reasons.join('; ')}.`
      : `Retained ${role}'s ${strategy} preset; no configured escalation trigger was detected.`,
  };
}

function getDecisionsClient(): GoogleGenAI | null {
  const apiKey = readValidEnvSecret('GEMINI_API_KEY');
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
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
        'Upstream billing credits depleted (402). Add OPENAI_API_KEY (or another active provider secret) in Settings -> Secrets.',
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
        'OpenAI / AI provider quota or rate limit reached (429). Verify your OpenAI billing balance or backup failover key in Settings -> Secrets.',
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
        'API key rejected or unauthorized (403). Verify OPENAI_API_KEY in Settings -> Secrets.',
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


// Every OpenAI catalogue entry must pass the same exact model-identity
// and generation-capability probe. Do not leave legacy/fallback models on a
// configured-key-only path.
const OPENAI_MODEL_IDS = new Set<HybridModelId>(
  Object.entries(MODEL_PROVIDER_CONFIG)
    .filter(([, config]) => config.provider === 'OpenAI')
    .map(([modelId]) => modelId as HybridModelId),
);

const GEMINI_CURRENT_MODEL_IDS = new Set<HybridModelId>([
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-helium',
  'gemini-4-neon',
  'gemini-4-carbon',
]);

const openAiModelProbeCache = new Map<string, { state: HybridModelDescriptor['availabilityState']; checkedAt: number }>();
const geminiModelProbeCache = new Map<string, { state: HybridModelDescriptor['availabilityState']; checkedAt: number }>();
const catalogueModelProbeCache = new Map<string, { state: HybridModelDescriptor['availabilityState']; checkedAt: number }>();
const ollamaModelProbeCache = new Map<string, { state: HybridModelDescriptor['availabilityState']; checkedAt: number }>();

type CatalogueProvider = 'Anthropic' | 'Groq' | 'DeepSeek' | 'Mistral' | 'xAI' | 'Cohere' | 'OpenRouter';

const CATALOGUE_PROBES: Record<CatalogueProvider, {
  url: string;
  collection: 'data' | 'models';
  idField: 'id' | 'name';
  capabilityField?: 'endpoints' | 'capabilities' | 'output_modalities';
  requiredCapability?: string;
  anthropicVersion?: string;
}> = {
  Anthropic: {
    url: 'https://api.anthropic.com/v1/models?limit=100',
    collection: 'data',
    idField: 'id',
    anthropicVersion: '2023-06-01',
  },
  Groq: { url: 'https://api.groq.com/openai/v1/models', collection: 'data', idField: 'id' },
  DeepSeek: {
    url: 'https://api.deepseek.com/models',
    collection: 'data',
    idField: 'id',
    capabilityField: 'output_modalities',
    requiredCapability: 'text',
  },
  Mistral: {
    url: 'https://api.mistral.ai/v1/models',
    collection: 'data',
    idField: 'id',
    capabilityField: 'capabilities',
    requiredCapability: 'completion_chat',
  },
  xAI: { url: 'https://api.x.ai/v1/models', collection: 'data', idField: 'id' },
  Cohere: {
    url: 'https://api.cohere.com/v1/models',
    collection: 'models',
    idField: 'name',
    capabilityField: 'endpoints',
    requiredCapability: 'chat',
  },
  OpenRouter: {
    url: 'https://openrouter.ai/api/v1/models/user',
    collection: 'data',
    idField: 'id',
  },
};

const CATALOGUE_PROVIDER_MODELS = new Set<HybridModelId>([
  'openrouter-auto',
  'groq-llama-3.3-70b',
  'groq-deepseek-r1',
  'anthropic-claude-haiku',
  'anthropic-claude-sonnet',
  'deepseek-chat',
  'deepseek-reasoner',
  'mistral-large',
  'xai-grok-3-mini',
  'cohere-command-r-plus',
]);

function readNestedStringArray(value: unknown, field: string): string[] | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const candidate = (value as Record<string, unknown>)[field];
  if (!Array.isArray(candidate) || !candidate.every((entry) => typeof entry === 'string')) return null;
  return candidate as string[];
}

/**
 * Verify a Local Ollama model through its OpenAI-compatible model metadata
 * endpoint. A successful HTTP status is insufficient: the returned ID must
 * exactly match the configured model name.
 */
export async function verifyOllamaModelAccess(
  baseUrl: string,
  modelId: string,
  fetcher: typeof fetch = fetch,
): Promise<HybridModelDescriptor['availabilityState']> {
  let endpoint: URL;
  try {
    endpoint = new URL(baseUrl);
    if (!isSafeProviderUrl(baseUrl) || endpoint.username || endpoint.password
      || endpoint.search || endpoint.hash || !modelId.trim()) {
      return 'configured-unverified';
    }
    endpoint.pathname = '/v1/models/' + encodeURIComponent(modelId);
  } catch {
    return 'configured-unverified';
  }

  const requestUrl = endpoint.toString();
  const cacheKey = createHash('sha256').update(requestUrl).digest('hex');
  const cached = ollamaModelProbeCache.get(cacheKey);
  if (cached && Date.now() - cached.checkedAt < 30_000) return cached.state;

  let state: HybridModelDescriptor['availabilityState'] = 'configured-unverified';
  try {
    const response = await fetcher(requestUrl, { signal: AbortSignal.timeout(3_000) });
    state = classifyProviderModelProbeStatus(response.status);
    if (state === 'model-verified') {
      const payload: unknown = await response.json().catch(() => null);
      const returnedId = payload && typeof payload === 'object' && !Array.isArray(payload)
        ? (payload as Record<string, unknown>).id
        : undefined;
      if (returnedId !== modelId) state = 'model-unavailable';
    }
  } catch {
    state = 'configured-unverified';
  }
  ollamaModelProbeCache.set(cacheKey, { state, checkedAt: Date.now() });
  return state;
}

/** Verify exact provider catalogue identity; never infer availability from HTTP 200 alone. */
export async function verifyProviderModelAccess(
  provider: CatalogueProvider,
  modelId: string,
  apiKey: string,
  fetcher: typeof fetch = fetch,
): Promise<HybridModelDescriptor['availabilityState']> {
  const credentialFingerprint = createHash('sha256').update(apiKey).digest('hex');
  const cacheKey = provider + ':' + modelId + ':' + credentialFingerprint;
  const cached = catalogueModelProbeCache.get(cacheKey);
  if (cached && Date.now() - cached.checkedAt < 30_000) return cached.state;

  const probe = CATALOGUE_PROBES[provider];
  let state: HybridModelDescriptor['availabilityState'] = 'configured-unverified';
  try {
    const response = await fetcher(probe.url, {
      headers: provider === 'Anthropic'
        ? {
            'x-api-key': apiKey,
            'anthropic-version': probe.anthropicVersion ?? '2023-06-01',
          }
        : { Authorization: 'Bearer ' + apiKey },
      signal: AbortSignal.timeout(3_000),
    });
    state = classifyProviderModelProbeStatus(response.status);
    if (state === 'model-verified') {
      const payload: unknown = await response.json().catch(() => null);
      const root = payload && typeof payload === 'object' && !Array.isArray(payload)
        ? payload as Record<string, unknown>
        : null;
      const records = root?.[probe.collection];
      if (!Array.isArray(records)) {
        state = 'configured-unverified';
      } else {
        const exact = records.find((entry) => {
          if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
          const record = entry as Record<string, unknown>;
          const exactId = record[probe.idField] === modelId;
          const documentedAlias = provider === 'Mistral'
            && Array.isArray(record.aliases)
            && record.aliases.includes(modelId);
          return exactId || documentedAlias;
        });
        if (!exact || typeof exact !== 'object' || Array.isArray(exact)) {
          state = 'model-unavailable';
        } else if (probe.capabilityField) {
          const fieldValue = (exact as Record<string, unknown>)[probe.capabilityField];
          const supportsCapability = Array.isArray(fieldValue)
            ? fieldValue.includes(probe.requiredCapability)
            : Boolean(fieldValue && typeof fieldValue === 'object'
              && !Array.isArray(fieldValue)
              && (fieldValue as Record<string, unknown>)[probe.requiredCapability ?? ''] === true);
          if (!supportsCapability) state = 'model-unavailable';
        }
      }
    }
  } catch {
    state = 'configured-unverified';
  }
  catalogueModelProbeCache.set(cacheKey, { state, checkedAt: Date.now() });
  return state;
}

export function classifyProviderModelProbeStatus(status: number): HybridModelDescriptor['availabilityState'] {
  if (status >= 200 && status < 300) return 'model-verified';
  if (status === 401 || status === 403) return 'credential-rejected';
  if (status === 404) return 'model-unavailable';
  return 'configured-unverified';
}

export async function verifyOpenAiModelAccess(
  modelId: string,
  apiKey: string,
  fetcher: typeof fetch = fetch,
): Promise<HybridModelDescriptor['availabilityState']> {
  const credentialFingerprint = createHash('sha256').update(apiKey).digest('hex');
  const cacheKey = modelId + ':' + credentialFingerprint;
  const cached = openAiModelProbeCache.get(cacheKey);
  if (cached && Date.now() - cached.checkedAt < 30_000) return cached.state;

  let state: HybridModelDescriptor['availabilityState'] = 'configured-unverified';
  try {
    const response = await fetcher('https://api.openai.com/v1/models/' + encodeURIComponent(modelId), {
      headers: { Authorization: 'Bearer ' + apiKey },
      signal: AbortSignal.timeout(2_500),
    });
    state = classifyProviderModelProbeStatus(response.status);
    if (state === 'model-verified') {
      const payload: unknown = await response.json().catch(() => null);
      const returnedId = payload && typeof payload === 'object' && !Array.isArray(payload)
        ? (payload as Record<string, unknown>).id
        : undefined;
      if (returnedId !== modelId) state = 'model-unavailable';
    }
  } catch {
    state = 'configured-unverified';
  }
  openAiModelProbeCache.set(cacheKey, { state, checkedAt: Date.now() });
  return state;
}

export async function verifyGeminiModelAccess(
  modelId: string,
  apiKey: string,
  fetcher: typeof fetch = fetch,
): Promise<HybridModelDescriptor['availabilityState']> {
  const credentialFingerprint = createHash('sha256').update(apiKey).digest('hex');
  const cacheKey = modelId + ':' + credentialFingerprint;
  const cached = geminiModelProbeCache.get(cacheKey);
  if (cached && Date.now() - cached.checkedAt < 30_000) return cached.state;

  let state: HybridModelDescriptor['availabilityState'] = 'configured-unverified';
  try {
    const response = await fetcher(
      'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(modelId),
      {
        headers: { 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(2_500),
      },
    );
    state = classifyProviderModelProbeStatus(response.status);
    if (state === 'model-verified') {
      const payload: unknown = await response.json().catch(() => null);
      const model = payload && typeof payload === 'object' && !Array.isArray(payload)
        ? payload as Record<string, unknown>
        : null;
      const returnedName = model?.name;
      const methods = model?.supportedGenerationMethods;
      const exactName = returnedName === 'models/' + modelId;
      const canGenerate = Array.isArray(methods)
        && methods.some((method) => method === 'generateContent' || method === 'streamGenerateContent');
      if (!exactName || !canGenerate) state = 'model-unavailable';
    }
  } catch {
    state = 'configured-unverified';
  }
  geminiModelProbeCache.set(cacheKey, { state, checkedAt: Date.now() });
  return state;
}

/**
 * Route only to OpenAI/Gemini catalogue entries whose exact provider model
 * identity and generation capability have been verified. Other providers
 * retain the existing configured-key behavior until provider-specific probes
 * are implemented; configured does not mean verified in the model catalogue.
 */
export async function isModelRouteEligible(modelId: HybridModelId): Promise<boolean> {
  if (!isModelConfiguredInEnv(modelId)) return false;

  if (OPENAI_MODEL_IDS.has(modelId)) {
    const apiKey = readValidEnvSecret('OPENAI_API_KEY');
    if (!apiKey) return false;
    return (await verifyOpenAiModelAccess(
      MODEL_PROVIDER_CONFIG[modelId].targetModel ?? '',
      apiKey,
    )) === 'model-verified';
  }

  if (GEMINI_CURRENT_MODEL_IDS.has(modelId)) {
    const apiKey = readValidEnvSecret('GEMINI_API_KEY');
    if (!apiKey) return false;
    return (await verifyGeminiModelAccess(
      MODEL_PROVIDER_CONFIG[modelId].targetModel ?? '',
      apiKey,
    )) === 'model-verified';
  }

  if (modelId === 'ollama-local') {
    const ollamaUrl = readValidEnvSecret('OLLAMA_URL');
    const targetModel = readValidEnvSecret('OLLAMA_MODEL') ?? MODEL_PROVIDER_CONFIG[modelId].targetModel;
    if (!ollamaUrl || !targetModel) return false;
    return (await verifyOllamaModelAccess(ollamaUrl, targetModel)) === 'model-verified';
  }

  if (CATALOGUE_PROVIDER_MODELS.has(modelId)) {
    const provider = MODEL_PROVIDER_CONFIG[modelId].provider as CatalogueProvider;
    const apiKey = readValidEnvSecret(MODEL_PROVIDER_CONFIG[modelId].envKey);
    if (!apiKey) return false;
    return (await verifyProviderModelAccess(
      provider,
      MODEL_PROVIDER_CONFIG[modelId].targetModel ?? '',
      apiKey,
    )) === 'model-verified';
  }

  return true;
}

export async function getAvailableHybridModels(): Promise<HybridModelDescriptor[]> {
  return Promise.all(BASE_MODEL_CATALOG.map(async (item) => {
    const geminiPricing = getGeminiPublishedPricing(item.id);
    const pricingFields = geminiPricing
      ? {
          inputUsdPerMillion: geminiPricing.inputUsdPerMillion,
          outputUsdPerMillion: geminiPricing.outputUsdPerMillion,
          cachedInputUsdPerMillion: geminiPricing.cachedInputUsdPerMillion,
          pricingSource: geminiPricing.source,
          pricingVerifiedAt: geminiPricing.verifiedAt,
          costPer1kUsd:
            (geminiPricing.inputUsdPerMillion + geminiPricing.outputUsdPerMillion) /
            2_000,
        }
      : {};
    const decorated = { ...item, ...pricingFields };

    if (item.offline) {
      return { ...decorated, available: true, availabilityState: 'offline' as const };
    }

    const configured = isModelConfiguredInEnv(item.id);
    if (!configured) {
      return { ...decorated, available: false, availabilityState: 'credential-missing' as const };
    }

    if (OPENAI_MODEL_IDS.has(item.id) && item.provider === 'OpenAI') {
      const apiKey = readValidEnvSecret('OPENAI_API_KEY');
      const availabilityState = apiKey
        ? await verifyOpenAiModelAccess(MODEL_PROVIDER_CONFIG[item.id].targetModel ?? '', apiKey)
        : 'credential-missing';
      return {
        ...decorated,
        available: availabilityState === 'model-verified',
        availabilityState,
      };
    }

    if (GEMINI_CURRENT_MODEL_IDS.has(item.id) && item.provider === 'Google Gemini') {
      const apiKey = readValidEnvSecret('GEMINI_API_KEY');
      const availabilityState = apiKey
        ? await verifyGeminiModelAccess(MODEL_PROVIDER_CONFIG[item.id].targetModel ?? '', apiKey)
        : 'credential-missing';
      return {
        ...decorated,
        available: availabilityState === 'model-verified',
        availabilityState,
      };
    }

    if (item.id === 'ollama-local') {
      const ollamaUrl = readValidEnvSecret('OLLAMA_URL');
      const targetModel = readValidEnvSecret('OLLAMA_MODEL') ?? MODEL_PROVIDER_CONFIG[item.id].targetModel;
      const availabilityState = ollamaUrl && targetModel
        ? await verifyOllamaModelAccess(ollamaUrl, targetModel)
        : 'credential-missing';
      return {
        ...decorated,
        available: availabilityState === 'model-verified',
        availabilityState,
      };
    }

    if (CATALOGUE_PROVIDER_MODELS.has(item.id)) {
      const cfg = MODEL_PROVIDER_CONFIG[item.id];
      const apiKey = readValidEnvSecret(cfg.envKey);
      const availabilityState = apiKey
        ? await verifyProviderModelAccess(
            cfg.provider as CatalogueProvider,
            cfg.targetModel ?? '',
            apiKey,
          )
        : 'credential-missing';
      return {
        ...decorated,
        available: availabilityState === 'model-verified',
        availabilityState,
      };
    }

    // Providers without an implemented catalogue probe remain configured-unverified.
    return { ...decorated, available: false, availabilityState: 'configured-unverified' as const };
  }));
}

export function getModelCostRate(modelId: HybridModelId): number {
  const geminiPricing = getGeminiPublishedPricing(modelId);
  if (geminiPricing) {
    return (geminiPricing.inputUsdPerMillion + geminiPricing.outputUsdPerMillion) / 2_000;
  }
  return BASE_MODEL_CATALOG.find((m) => m.id === modelId)?.costPer1kUsd ?? 0.0014;
}

export function buildTaskTierProbabilities(
  tier: TaskComplexityTier,
  rawConfidence: number,
): Record<TaskComplexityTier, number> {
  const confidence = Number.isFinite(rawConfidence)
    ? Math.max(0, Math.min(1, rawConfidence))
    : 0;
  const alternatives = (1 - confidence) / 3;
  return {
    simple: tier === 'simple' ? confidence : alternatives,
    standard: tier === 'standard' ? confidence : alternatives,
    complex_coding: tier === 'complex_coding' ? confidence : alternatives,
    deep_reasoning: tier === 'deep_reasoning' ? confidence : alternatives,
  };
}

const COMPLEXITY_RUBRIC_CRITERIA = [
  'Trivial lookup, greeting, or one-sentence summary.',
  'Moderate multi-point explanation or parameter comparison.',
  'Technical coding, algorithm implementation, or quantitative STEM calculation.',
  'Deep architectural design, formal physics proof, or complex root-cause debugging.',
];

export function selectModelForClassification(
  strategy: HybridStrategy,
  complexityTier: TaskComplexityTier,
  requiresCodingOrMath: boolean,
  complexityScore: number,
  confidence: number,
): { selectedModel: HybridModelId; rationale: string } {
  const deepTask = complexityTier === 'deep_reasoning' || complexityScore >= 0.78;
  const codeTask = complexityTier === 'complex_coding' || requiresCodingOrMath;

  if (deepTask) {
    return {
      selectedModel: 'openai-gpt-6.3-astra',
      rationale: 'Frontier model selected for deep reasoning, complex engineering analysis, or high-risk technical review.',
    };
  }

  if (strategy === 'eco') {
    if (codeTask || complexityTier === 'standard') {
      return {
        selectedModel: 'openai-gpt-6.2-sol',
        rationale: 'Cost-aware policy uses GPT-6.2 Sol for coding and multi-step analysis; deep tasks still escalate to Astra.',
      };
    }
    return {
      selectedModel: 'openai-gpt-6-luna',
      rationale: 'Low-complexity task routed to GPT-6 Luna for high-volume, low-cost handling.',
    };
  }

  if (strategy === 'rigor') {
    if (codeTask || complexityScore >= 0.55 || confidence < 0.75) {
      return {
        selectedModel: 'openai-gpt-6.3-astra',
        rationale: 'Rigor policy escalates coding, uncertain, or technically dense work to GPT-6.3 Astra.',
      };
    }
    return {
      selectedModel: 'openai-gpt-6.2-sol',
      rationale: 'Moderate, high-confidence task routed to GPT-6.2 Sol under the rigor policy.',
    };
  }

  if (complexityTier === 'simple' && !requiresCodingOrMath && complexityScore < 0.35) {
    return {
      selectedModel: 'openai-gpt-6-luna',
      rationale: 'Simple request routed to low-cost GPT-6 Luna.',
    };
  }

  if (codeTask) {
    return {
      selectedModel: 'openai-gpt-6.2-sol',
      rationale: 'Coding or quantitative STEM task routed to GPT-6.2 Sol, with Astra reserved for deeper or higher-risk work.',
    };
  }

  return {
    selectedModel: 'openai-gpt-6.2-sol',
    rationale: 'Standard multi-factor synthesis routed to GPT-6.2 Sol.',
  };
}

const CHAT_CLASSIFIER_PRIORITY: HybridModelId[] = [
  'openai-gpt-6-luna',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'openai-gpt-4o-mini',
  'groq-llama-3.3-70b',
  'xai-grok-3-mini',
  'openrouter-auto',
  'deepseek-chat',
  'cohere-command-r-plus',
  'together-mixtral-8x22b',
  'anthropic-claude-haiku',
  'mistral-large',
  'ollama-local',
];

async function classifyViaChatClassifier(
  prompt: string,
  strategy: HybridStrategy,
): Promise<{ decision: RoutingDecision | null; lastError: HybridRouterError | null }> {
  const candidates = CHAT_CLASSIFIER_PRIORITY.filter(isModelConfiguredInEnv);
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
        : 0.5;
      const rawComplexityScore = Number(parsed.complexity_score ?? 0.5);
      const complexityScore = Number.isFinite(rawComplexityScore)
        ? Math.max(0, Math.min(1, rawComplexityScore))
        : 0.5;
      // Treat only a JSON boolean true as a positive coding/math signal.
      // Strings such as "false" must never become truthy through coercion.
      const requiresCodingOrMath = parsed.needs_coding_or_math === true;

      const { selectedModel, rationale } = selectModelForClassification(
        strategy,
        tier,
        requiresCodingOrMath,
        complexityScore,
        confidence,
      );

      const probs = buildTaskTierProbabilities(tier, confidence);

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

export async function classifyAndSelectModel(
  prompt: string,
  strategy: HybridStrategy,
): Promise<RoutingDecision> {
  const chatAttempt = await classifyViaChatClassifier(prompt, strategy);
  if (chatAttempt.decision) {
    return chatAttempt.decision;
  }

  const decisionsAi = getDecisionsClient();
  let secondaryError: HybridRouterError | null = null;
  if (decisionsAi) {
    const started = Date.now();
    try {
      const result = await decisionsAi.decisions.create({
        model: 'gemini-decision-1',
        input: prompt,
        questions: {
          task_tier: {
            type: 'choice',
            instructions:
              'Classify the incoming engineering or general request into the optimal compute tier based on required reasoning depth and coding complexity.',
            criteria: {
              complex_coding:
                'Writing, debugging, optimizing, or refactoring code, algorithms, numerical solvers, or multi-step STEM equations.',
              deep_reasoning:
                'First-principles physics proofs, system-wide architectural trade-offs, security auditing, or multi-constraint failure analysis.',
              simple:
                'Simple Q&A, brief summaries, single-metric lookups, formatting, greetings, or straightforward prose.',
              standard:
                'Moderate multi-factor comparisons, structured explanations, or synthesis without heavy code or formal proofs.',
            },
          },
          needs_coding_or_math: {
            type: 'noul',
            instructions:
              'Does fulfilling this request require generating executable code, numerical algorithms, or formal mathematical derivations?',
            criteria: {
              true_description:
                'Requires code generation, debugging, numerical integration, or formal mathematical equations.',
              false_description:
                'Natural-language explanation, summary, status check, or conceptual overview.',
            },
          },
          complexity_rubric: {
            type: 'score',
            instructions:
              'Rate the intrinsic reasoning and technical complexity of this request.',
            criteria: COMPLEXITY_RUBRIC_CRITERIA,
          },
        },
      });

      const classifierLatencyMs = Date.now() - started;
      const tierAnswer = result.answers?.task_tier;
      const codingAnswer = result.answers?.needs_coding_or_math;
      const scoreAnswer = result.answers?.complexity_rubric;

      if (!tierAnswer || tierAnswer.type !== 'choice') {
        throw new HybridRouterError(
          'Classifier returned an incomplete routing decision.',
          502,
        );
      }

      const complexityTier = tierAnswer.choice as TaskComplexityTier;
      const confidence = Number(tierAnswer.confidence.toFixed(3));
      const probabilities = tierAnswer.probabilities;
      const requiresCodingOrMath =
        codingAnswer?.type === 'noul' ? codingAnswer.noul > 0.55 : false;
      const complexityScore =
        scoreAnswer?.type === 'score'
          ? Number(
              (scoreAnswer.score / (COMPLEXITY_RUBRIC_CRITERIA.length - 1)).toFixed(3),
            )
          : 0.5;

      const { selectedModel, rationale } = selectModelForClassification(
        strategy,
        complexityTier,
        requiresCodingOrMath,
        complexityScore,
        confidence,
      );

      return {
        classifierModel: 'gemini-decision-1',
        complexityTier,
        confidence,
        probabilities,
        complexityScore,
        requiresCodingOrMath,
        selectedModel,
        rationale,
        classifierLatencyMs,
      };
    } catch (err) {
      const formatted = formatUpstreamApiError(err);
      secondaryError = new HybridRouterError(formatted.message, formatted.statusCode);
    }
  }

  if (chatAttempt.lastError) {
    throw chatAttempt.lastError;
  }
  if (secondaryError) {
    throw secondaryError;
  }

  throw new HybridRouterError(
    'OPENAI_API_KEY is not configured. Add OPENAI_API_KEY in Settings -> Secrets on the server.',
    400,
  );
}

export interface HybridCallResult {
  text: string;
  modelId: HybridModelId;
  provider: string;
  tokens: number;
  costUsd: number;
  latencyMs: number;
  inputTokens?: number;
  outputTokens?: number;
  costBasis?: 'published-input-output-rates' | 'published-long-context-rates' | 'blended-fallback-estimate';
  citations?: Array<{ title: string; url: string }>;
  usedWebSearch?: boolean;
  googleSearchQueriesObserved?: number;
  costNote?: string;
  toolCallsExecuted?: string[];
  toolsAvailable?: string[];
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

export async function callOpenAiCompatibleProvider(params: {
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
    usage?: {
      total_tokens?: number;
      prompt_tokens?: number;
      completion_tokens?: number;
      prompt_tokens_details?: { cached_tokens?: number };
    };
  };
  const text = (data.choices?.[0]?.message?.content ?? '').trim();
  if (!text) {
    throw new HybridRouterError(
      `Model ${params.modelId} returned an empty response.`,
      502,
    );
  }
  const inputTokens = data.usage?.prompt_tokens;
  const outputTokens = data.usage?.completion_tokens;
  const hasUsageBreakdown =
    Number.isFinite(inputTokens) && Number.isFinite(outputTokens);
  const tokens =
    data.usage?.total_tokens ??
    (hasUsageBreakdown
      ? Number(inputTokens) + Number(outputTokens)
      : Math.round((params.prompt.length + text.length) / 4));
  const estimatedCost = calculateModelCostUsd(
    params.modelId,
    hasUsageBreakdown ? inputTokens : undefined,
    hasUsageBreakdown ? outputTokens : undefined,
    params.costRate,
    hasUsageBreakdown ? undefined : tokens,
    { cachedInputTokens: data.usage?.prompt_tokens_details?.cached_tokens },
  );
  return {
    text,
    modelId: params.modelId,
    provider: params.provider,
    tokens,
    inputTokens: hasUsageBreakdown ? inputTokens : undefined,
    outputTokens: hasUsageBreakdown ? outputTokens : undefined,
    costUsd: estimatedCost.costUsd,
    costBasis: estimatedCost.basis,
    latencyMs: Date.now() - params.started,
  };
}

async function invokeSingleModelInternal(
  modelId: HybridModelId,
  prompt: string,
  systemInstruction: string,
  options: { nativeTools?: NativeAgentToolBundle } = {},
): Promise<HybridCallResult> {
  const started = Date.now();
  const costRate = getModelCostRate(modelId);
  const cfg = MODEL_PROVIDER_CONFIG[modelId];
  if (!cfg) {
    throw new HybridRouterError(`Unsupported hybrid model: ${modelId}`, 400);
  }

  if (options.nativeTools && !modelId.startsWith('openai-gpt-6') && ![
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-helium',
    'gemini-4-neon',
    'gemini-4-carbon',
  ].includes(modelId)) {
    throw new HybridRouterError('Native read-only agent tools require an OpenAI GPT-6 or current Gemini Interactions model.', 400);
  }

  // Deterministic key-free local diagnostic channels
  if (modelId === 'local-echo') {
    const summary = `[Diagnostic Loopback] ${prompt.replace(/\s+/g, ' ').trim().slice(0, 180)}`;
    const tokens = Math.max(16, Math.round((prompt.length + summary.length) / 4));
    providerResilience.recordSuccess('Local Diagnostic');
    return {
      text: summary,
      modelId: 'local-echo',
      provider: 'Local Diagnostic',
      tokens,
      costUsd: 0,
      latencyMs: Date.now() - started,
    };
  }

  if (modelId === 'mock-reasoner') {
    const expectsJson =
      systemInstruction.toLowerCase().includes('json') ||
      prompt.toLowerCase().includes('verdict');
    const isSafetyReview =
      /fleet safety officer|safety review|go\s*\/\s*no-go|flight safety|safety-critical/i.test(
        `${systemInstruction}\n${prompt}`,
      );
    const text = expectsJson
      ? JSON.stringify({
          approved: false,
          risk_level: 'HIGH',
          note: isSafetyReview
            ? 'NOT VERIFIED: offline diagnostics cannot independently assess hazards or approve safety-critical operations; obtain a live independent review.'
            : 'NOT VERIFIED: offline diagnostic output is not an independent model evaluation and cannot approve an engineering decision.',
        })
      : `[Offline Diagnostic Only] Evaluated "${prompt.replace(/\s+/g, ' ').trim().slice(0, 120)}" without external model inference; no approval or verification is implied.`;
    const tokens = Math.max(24, Math.round((prompt.length + text.length) / 4));
    providerResilience.recordSuccess('Offline Evaluator');
    return {
      text,
      modelId: 'mock-reasoner',
      provider: 'Offline Evaluator',
      tokens,
      costUsd: 0,
      latencyMs: Date.now() - started,
    };
  }

  if (modelId.startsWith('openai-gpt-6')) {
    const apiKey = readValidEnvSecret('OPENAI_API_KEY');
    if (!apiKey) {
      throw new HybridRouterError('OPENAI_API_KEY is not configured in Settings -> Secrets on the server.', 400);
    }

    const gatewayEnvironment = readAiGatewayEnvironment();
    const gatewayResult = resolveAiGatewayConfig(gatewayEnvironment);
    if (gatewayEnvironment.enabled?.trim().toLowerCase() === 'true' && !gatewayResult.config) {
      throw new HybridRouterError(
        'Cloudflare AI Gateway is enabled but its server-only configuration is invalid or incomplete. Direct-provider fallback is blocked.',
        503,
      );
    }

    return executeWithResilience('OpenAI', async () => {
      const response = await callOpenAiResponses({
        modelId,
        providerModelId: cfg.targetModel!,
        apiKey,
        ...(gatewayResult.config
          ? {
              endpointUrl: `${gatewayResult.config.baseUrl}/responses`,
              gatewayAuthToken: gatewayResult.config.token,
            }
          : {}),
        prompt,
        systemInstruction: options.nativeTools
          ? buildNativeToolSystemInstruction(systemInstruction, options.nativeTools)
          : systemInstruction,
        nativeTools: options.nativeTools,
      });
      const hasUsage =
        Number.isFinite(response.inputTokens) && Number.isFinite(response.outputTokens);
      const tokens = hasUsage
        ? Number(response.inputTokens) + Number(response.outputTokens)
        : Math.max(20, Math.round((prompt.length + response.text.length) / 4));
      const cost = calculateModelCostUsd(
        modelId,
        hasUsage ? response.inputTokens : undefined,
        hasUsage ? response.outputTokens : undefined,
        costRate,
        hasUsage ? undefined : tokens,
        { cachedInputTokens: response.cachedInputTokens },
      );
      const sourceBlock = response.citations.length
        ? `\n\nSources retrieved:\n${response.citations.map((citation) => `- ${citation.title}: ${citation.url}`).join('\n')}`
        : '';
      return {
        text: `${response.text}${sourceBlock}`,
        modelId,
        provider: 'OpenAI',
        tokens,
        inputTokens: hasUsage ? response.inputTokens : undefined,
        outputTokens: hasUsage ? response.outputTokens : undefined,
        costUsd: cost.costUsd,
        costBasis: cost.basis,
        citations: response.citations,
        usedWebSearch: response.usedWebSearch,
        toolCallsExecuted: response.toolCallsExecuted,
        toolsAvailable: options.nativeTools?.tools.map((tool) => tool.name) ?? [],
        latencyMs: Date.now() - started,
      };
    });
  }

  if (
    cfg.baseUrl &&
    cfg.targetModel &&
    cfg.provider !== 'Anthropic' &&
    cfg.provider !== 'Google Gemini' &&
    cfg.provider !== 'Local Ollama'
  ) {
    const apiKey = readValidEnvSecret(cfg.envKey);
    if (!apiKey) {
      throw new HybridRouterError(
        `${cfg.envKey} is not configured in Settings -> Secrets on the server.`,
        400,
      );
    }
    const extraHeaders =
      cfg.provider === 'OpenRouter' ? { 'X-Title': 'AETHER-WARP Hybrid R&D' } : undefined;
    return executeWithResilience(cfg.provider, () =>
      callOpenAiCompatibleProvider({
        url: cfg.baseUrl!,
        apiKey,
        targetModel: cfg.targetModel!,
        modelId,
        provider: cfg.provider,
        prompt,
        systemInstruction,
        costRate,
        started,
        extraHeaders,
      }),
    );
  }

  if (modelId === 'anthropic-claude-haiku' || modelId === 'anthropic-claude-sonnet') {
    const anthropicKey = readValidEnvSecret('ANTHROPIC_API_KEY');
    if (!anthropicKey) {
      throw new HybridRouterError(
        'ANTHROPIC_API_KEY is not configured on the server.',
        400,
      );
    }
    const targetModel = cfg.targetModel!;
    return executeWithResilience('Anthropic', async () => {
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
        throw new HybridRouterError(
          `Anthropic upstream error (${res.status}): ${detail}`,
          res.status,
        );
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
        inputTokens: Number.isFinite(data.usage?.input_tokens) ? data.usage!.input_tokens : undefined,
        outputTokens: Number.isFinite(data.usage?.output_tokens) ? data.usage!.output_tokens : undefined,
        costUsd: Number(((tokens / 1000) * costRate).toFixed(4)),
        latencyMs: Date.now() - started,
      };
    });
  }

  if (modelId.startsWith('gemini-')) {
    const apiKey = readValidEnvSecret('GEMINI_API_KEY');
    if (!apiKey) {
      throw new HybridRouterError('GEMINI_API_KEY is not configured on the server.', 400);
    }

    return executeWithResilience('Google Gemini', async () => {
      let response;
      try {
        response = await callGeminiInteraction({
          apiKey,
          modelId,
          providerModelId: cfg.targetModel ?? 'gemini-helium',
          prompt,
          systemInstruction: options.nativeTools
            ? buildNativeToolSystemInstruction(systemInstruction, options.nativeTools)
            : systemInstruction,
          nativeTools: options.nativeTools,
        });
      } catch (err) {
        const formatted = formatUpstreamApiError(err);
        throw new HybridRouterError(formatted.message, formatted.statusCode);
      }

      const hasUsage =
        Number.isFinite(response.inputTokens) && Number.isFinite(response.outputTokens);
      const tokens = hasUsage
        ? Number(response.inputTokens) + Number(response.outputTokens)
        : Math.max(120, Math.round((prompt.length + response.text.length) / 4));
      const cost = calculateGeminiModelCostUsd(
        modelId,
        hasUsage ? response.inputTokens : undefined,
        hasUsage ? response.outputTokens : undefined,
        response.cachedInputTokens,
        costRate,
        tokens,
      );
      const sourceBlock = response.citations.length
        ? `\n\nSources retrieved:\n${response.citations.map((citation) => `- ${citation.title}: ${citation.url}`).join('\n')}`
        : '';
      return {
        text: `${response.text}${sourceBlock}`,
        modelId,
        provider: 'Google Gemini',
        tokens,
        inputTokens: hasUsage ? response.inputTokens : undefined,
        outputTokens: hasUsage ? response.outputTokens : undefined,
        costUsd: cost.costUsd,
        costBasis: cost.basis,
        citations: response.citations,
        usedWebSearch: response.usedGoogleSearch,
        googleSearchQueriesObserved: response.visibleGoogleSearchQueries,
        toolCallsExecuted: response.toolCallsExecuted,
        toolsAvailable: options.nativeTools?.tools.map((tool) => tool.name) ?? [],
        costNote: [
          response.usedGoogleSearch
            ? 'Google Search is billed per executed search query: the first 5,000 requests per month are shared free across Gemini 3+ models, then USD 14 per 1,000 requests. One prompt may trigger multiple queries, and visible query counts are not the billing count.'
            : '',
          response.cachedInputTokens
            ? 'The estimate applies cached-input token discounts but does not include any separate cache-storage duration charges that may apply.'
            : '',
        ].filter(Boolean).join(' ') || undefined,
        latencyMs: Date.now() - started,
      };
    });
  }

  if (modelId === 'ollama-local') {
    const ollamaUrl = readValidEnvSecret('OLLAMA_URL');
    if (!ollamaUrl || !isSafeProviderUrl(ollamaUrl)) {
      throw new HybridRouterError('OLLAMA_URL is not configured on the server.', 400);
    }
    return executeWithResilience('Local Ollama', async () => {
      const res = await fetch(`${ollamaUrl.replace(/\/$/, '')}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(30_000),
        body: JSON.stringify({
          model: readValidEnvSecret('OLLAMA_MODEL') ?? cfg.targetModel ?? 'llama3:latest',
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
    });
  }

  throw new HybridRouterError(`Unsupported hybrid model: ${modelId}`, 400);
}

/**
 * Records operational metadata only. Prompts, instructions, model output,
 * citations, native-tool arguments/results and credentials are never retained.
 * Cost is explicitly labelled as an estimate; no provider-reported dollar
 * charge is available in the current adapters.
 */
export async function invokeSingleModel(
  modelId: HybridModelId,
  prompt: string,
  systemInstruction: string,
  options: { nativeTools?: NativeAgentToolBundle; telemetryRequestId?: string } = {},
): Promise<HybridCallResult> {
  const started = Date.now();
  try {
    const result = await invokeSingleModelInternal(modelId, prompt, systemInstruction, options);
    recordModelCallSuccess(result, options.telemetryRequestId);
    return result;
  } catch (error) {
    const provider = MODEL_PROVIDER_CONFIG[modelId]?.provider ?? 'Unknown';
    recordModelCallFailure(modelId, provider, Date.now() - started, error, options.telemetryRequestId);
    throw error;
  }
}

const FAILOVER_ORDER: readonly HybridModelId[] = [
  // Current frontier-capable provider fallbacks precede legacy GPT-4/o3 routes.
  'gemini-3.8-flash',
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-helium',
  'openai-gpt-6.2-sol',
  'openai-gpt-6.1-terra',
  'gemini-3.5-flash-lite',
  'xai-grok-3-mini',
  'openrouter-auto',
  'groq-llama-3.3-70b',
  'groq-deepseek-r1',
  'cohere-command-r-plus',
  'together-mixtral-8x22b',
  'deepseek-chat',
  'deepseek-reasoner',
  'anthropic-claude-haiku',
  'anthropic-claude-sonnet',
  'mistral-large',
  'openai-gpt-4o-mini',
  'openai-gpt-4.1-mini',
  'openai-gpt-4o',
  'openai-o3-mini',
  'gemini-4-hydrogen-low',
  'ollama-local',
];

export async function callHybridModelWithFallback(
  preferredModel: HybridModelId,
  prompt: string,
  systemInstruction: string,
  options: { allowOfflineFallback?: boolean; nativeTools?: NativeAgentToolBundle; maxProviderAttempts?: number } = {},
): Promise<HybridCallResult> {
  // Direct diagnostic invocation never simulates native tool execution.
  if (preferredModel === 'local-echo' || preferredModel === 'mock-reasoner') {
    if (options.nativeTools) {
      throw new HybridRouterError('Offline diagnostic models cannot execute native agent tools.', 400);
    }
    return invokeSingleModel(preferredModel, prompt, systemInstruction);
  }

  const ordered: HybridModelId[] = [preferredModel];
  for (const id of FAILOVER_ORDER) {
    if (!ordered.includes(id)) ordered.push(id);
  }

  if (shouldAllowOfflineDiagnosticFallback(
    Boolean(options.allowOfflineFallback),
    systemInstruction,
    prompt,
  )) {
    ordered.push('mock-reasoner', 'local-echo');
  }

  const supportsNativeTools = (id: HybridModelId) =>
    id.startsWith('openai-gpt-6') ||
    [
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash',
      'gemini-helium',
      'gemini-4-neon',
      'gemini-4-carbon',
    ].includes(id);

  const maxProviderAttempts = options.maxProviderAttempts ?? DEFAULT_MAX_PROVIDER_ATTEMPTS;
  if (!Number.isSafeInteger(maxProviderAttempts) || maxProviderAttempts < 1 || maxProviderAttempts > 12) {
    throw new HybridRouterError('Provider failover attempt limit must be an integer from 1 to 12.', 400);
  }
  const telemetryRequestId = randomUUID();
  let attemptedProviders = 0;
  let hasEligibleCandidate = false;
  let firstUpstreamError: HybridRouterError | null = null;
  for (const candidate of ordered) {
    if (options.nativeTools && !supportsNativeTools(candidate)) continue;
    // Verify each candidate just before use instead of probing every configured
    // provider concurrently. This preserves fallback order and avoids a burst
    // of unnecessary catalogue requests when the preferred route is healthy.
    if (!(await isModelRouteEligible(candidate))) continue;
    hasEligibleCandidate = true;
    if (!canAttemptProvider(attemptedProviders, maxProviderAttempts)) break;
    attemptedProviders += 1;
    try {
      return await invokeSingleModel(candidate, prompt, systemInstruction, {
        ...options,
        telemetryRequestId,
      });
    } catch (err) {
      const formatted = formatUpstreamApiError(err);
      if (!firstUpstreamError) {
        firstUpstreamError = new HybridRouterError(
          formatted.message,
          formatted.statusCode,
        );
      }
    }
  }

  if (!hasEligibleCandidate && options.nativeTools) {
    throw new HybridRouterError(
      'No verified OpenAI GPT-6 or current Gemini model is available for native agent tools. Check the provider key, exact model ID, and generation access; no silent downgrade was made.',
      400,
    );
  }
  if (!hasEligibleCandidate) {
    throw new HybridRouterError(
      'No configured and verified provider model route is available. Check server-side provider keys, exact model IDs, and provider access before retrying.',
      400,
    );
  }

  if (attemptedProviders >= maxProviderAttempts) {
    throw new HybridRouterError(
      `Provider failover stopped after ${attemptedProviders} attempted routes to bound latency and unplanned inference spend. Configure a deliberate higher limit only when required.`,
      firstUpstreamError?.statusCode ?? 502,
    );
  }
  throw firstUpstreamError ?? new HybridRouterError('All configured hybrid model routes failed.', 502);
}

function tokenJaccardSimilarity(a: string, b: string): number {
  const toSet = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2),
    );
  const setA = toSet(a);
  const setB = toSet(b);
  if (setA.size === 0 && setB.size === 0) return 1;
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 1 : intersection / union;
}

export async function runAgentEnsemble(params: {
  role: AgentRole;
  prompt: string;
  primaryModel: HybridModelId;
  verifierModel: HybridModelId;
  divergenceTolerance?: number;
  allowOfflineFallback?: boolean;
  nativeTools?: NativeAgentToolBundle;
  workflowBudget?: AgentWorkflowBudget;
}): Promise<EnsembleRunResult> {
  const tolerance = Math.max(0, Math.min(1, params.divergenceTolerance ?? 0.35));
  // One unique scope per ensemble prevents concurrent runs sharing a budget
  // from colliding on otherwise identical primary/verifier reservation IDs.
  const workflowRunId = randomUUID();
  const runStage = async (
    stage: 'primary' | 'verifier',
    invoke: () => Promise<HybridCallResult>,
    toolCallCeiling: number,
  ): Promise<HybridCallResult> => {
    if (!params.workflowBudget) return invoke();
    const snapshot = params.workflowBudget.snapshot();
    const reservationId = `ensemble-${workflowRunId}-${stage}`;
    const tokenEstimate = Math.min(25_000, snapshot.remaining.totalTokens);
    const costEstimate = snapshot.remaining.costUsd / (stage === 'primary' ? 2 : 1);
    const toolEstimate = Math.min(toolCallCeiling, snapshot.remaining.toolCalls);
    if (snapshot.exhausted || tokenEstimate < 1 || costEstimate <= 0) {
      throw new HybridRouterError('Ensemble halted: aggregate workflow budget exhausted before the next model stage.', 429);
    }
    params.workflowBudget.reserve(reservationId, {
      totalTokens: tokenEstimate,
      toolCalls: toolEstimate,
      costUsd: costEstimate,
    });
    let settled = false;
    try {
      const result = await invoke();
      const settlement = params.workflowBudget.settle(reservationId, {
        totalTokens: result.tokens,
        toolCalls: (result.toolCallsExecuted ?? []).length,
        costUsd: result.costUsd,
      });
      settled = true;
      if (!settlement.withinReservation || !settlement.workflowWithinLimits) {
        throw new HybridRouterError('Ensemble halted: a model stage exceeded its reserved workflow budget.', 429);
      }
      return result;
    } catch (error) {
      // A rejected provider request may still have incurred billable work.
      // Without trustworthy partial usage, charge the full reservation rather
      // than releasing capacity and allowing unmetered retries.
      if (!settled) params.workflowBudget.settleFailure(reservationId);
      throw error;
    }
  };
  const systemPrimary = `You are the AETHER-WARP ${params.role}. Deliver a concise, authoritative engineering verdict without markdown.`;
  const primary = await runStage(
    'primary',
    () => callHybridModelWithFallback(
      params.primaryModel,
      params.prompt,
      systemPrimary,
      {
        allowOfflineFallback: params.allowOfflineFallback ?? true,
        nativeTools: params.nativeTools,
        // Failed intermediate attempts have no reliable partial usage. Until
        // adapters report it, a budgeted stage gets one provider attempt only.
        maxProviderAttempts: resolveProviderAttemptLimit(DEFAULT_MAX_PROVIDER_ATTEMPTS, Boolean(params.workflowBudget)),
      },
    ),
    params.nativeTools?.maxCalls ?? 0,
  );

  const systemVerifier = `You are an independent AETHER-WARP Verifier auditing the ${params.role}. Challenge assumptions and deliver a crisp verification verdict.`;
  const verifier = await runStage(
    'verifier',
    () => callHybridModelWithFallback(
      params.verifierModel,
      `Prompt: ${params.prompt}\n\nPrimary (${primary.modelId}) Response: ${primary.text}`,
      systemVerifier,
      {
        allowOfflineFallback: params.allowOfflineFallback ?? true,
        maxProviderAttempts: resolveProviderAttemptLimit(DEFAULT_MAX_PROVIDER_ATTEMPTS, Boolean(params.workflowBudget)),
      },
    ),
    0,
  );

  const similarity = tokenJaccardSimilarity(primary.text, verifier.text);
  const divergence = 1 - similarity;
  const diverged = divergence > tolerance;
  const winner: 'primary' | 'verifier' = diverged ? 'verifier' : 'primary';
  const finalOutput = winner === 'verifier' ? verifier.text : primary.text;

  const totalCostUsd = Number((primary.costUsd + verifier.costUsd).toFixed(4));
  agentMemory.record(params.role, finalOutput, winner === 'verifier' ? verifier.modelId : primary.modelId);

  return {
    role: params.role,
    prompt: params.prompt,
    divergenceTolerance: tolerance,
    diverged,
    winner,
    finalOutput,
    primary: {
      modelId: primary.modelId,
      provider: primary.provider,
      output: primary.text,
      tokens: primary.tokens,
      latencyMs: primary.latencyMs,
      costUsd: primary.costUsd,
      toolsAvailable: primary.toolsAvailable ?? [],
      nativeToolsExecuted: primary.toolCallsExecuted ?? [],
    },
    verifier: {
      modelId: verifier.modelId,
      provider: verifier.provider,
      output: verifier.text,
      tokens: verifier.tokens,
      latencyMs: verifier.latencyMs,
      costUsd: verifier.costUsd,
    },
    totalCostUsd,
    totalCostNzd: Number((totalCostUsd * USD_TO_NZD).toFixed(4)),
    timestamp: new Date().toISOString(),
  };
}

export function resetProviderCircuits(provider?: string): void {
  providerResilience.reset(provider);
}

export async function buildFleetDeployReport(
  agentModelMap: Record<AgentRole, HybridModelId>,
): Promise<FleetDeployReport> {
  const models = await getAvailableHybridModels();
  const byId = new Map(models.map((m) => [m.id, m]));

  const agents: FleetAgentStatus[] = AGENT_ROLES.map((role) => {
    const assigned = agentModelMap[role] ?? STRATEGY_AGENT_PRESETS.balanced[role];
    const descriptor = byId.get(assigned);
    return {
      role,
      assignedModel: assigned,
      provider: descriptor?.provider ?? 'OpenAI',
      available: Boolean(descriptor?.available),
      memoryDepth: agentMemory.depth(role),
      tools: AGENT_TOOL_ALLOWLISTS[role] ?? [],
      recentMemories: agentMemory.recall(role, 3),
    };
  });

  const modelsReadyCount = models.filter((m) => m.available).length;
  const cloudReadyCount = models.filter((m) => m.available && !m.offline).length;
  const offlineChannelsCount = models.filter((m) => m.offline).length;

  const circuitBreakers = providerResilience.listAllSnapshots(ALL_MANAGED_PROVIDERS);
  const warnings: string[] = [];

  if (!readValidEnvSecret('OPENAI_API_KEY')) {
    warnings.push(
      'OPENAI_API_KEY is unset; cloud primary OpenAI models require Settings -> Secrets configuration.',
    );
  }
  if (cloudReadyCount === 0) {
    warnings.push(
      'Zero external cloud provider keys configured; only key-free diagnostic channels (local-echo / mock-reasoner) are currently active.',
    );
  }
  for (const cb of circuitBreakers) {
    if (cb.state === 'open') {
      warnings.push(
        `Circuit breaker OPEN for ${cb.provider} (${cb.lastError ?? 'repeated failures'}).`,
      );
    }
  }

  return {
    status: cloudReadyCount > 0 ? 'READY' : 'DEGRADED',
    generatedAt: new Date().toISOString(),
    modelsRegistered: models.length,
    modelsReadyCount,
    agentsRegistered: agents.length,
    offlineChannelsCount,
    models,
    agents,
    circuitBreakers,
    warnings,
  };
}
