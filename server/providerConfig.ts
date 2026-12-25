import { HybridModelId, HybridProviderName } from '../src/shared/warpTypes';

export interface ProviderEndpointConfig {
  provider: HybridProviderName;
  envKey: string;
  baseUrl?: string;
  targetModel?: string;
  offline?: boolean;
}

const PLACEHOLDER_TOKENS = new Set([
  'MY_OPENAI_API_KEY',
  'MY_GEMINI_API_KEY',
  'MY_APP_URL',
  'YOUR_API_KEY',
  'CHANGEME',
  'REPLACE_ME',
  'TODO',
]);

export function readValidEnvSecret(envVar: string): string | null {
  const raw = process.env[envVar]?.trim();
  if (!raw) return null;
  if (PLACEHOLDER_TOKENS.has(raw.toUpperCase())) return null;
  if (raw.startsWith('MY_') && raw.endsWith('_KEY')) return null;
  return raw;
}

export function isSafeProviderUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const ALL_MANAGED_PROVIDERS: readonly HybridProviderName[] = [
  'OpenAI',
  'OpenRouter',
  'Groq',
  'Anthropic',
  'DeepSeek',
  'Mistral',
  'xAI',
  'Cohere',
  'Together AI',
  'Google Gemini',
  'Local Ollama',
  'Local Diagnostic',
  'Offline Evaluator',
];

export const MODEL_PROVIDER_CONFIG: Record<HybridModelId, ProviderEndpointConfig> = {
  'openai-gpt-6.3-astra': {
    provider: 'OpenAI',
    envKey: 'OPENAI_API_KEY',
    baseUrl: 'https://api.openai.com/v1/responses',
    targetModel: 'gpt-6.3-astra',
  },
  'openai-gpt-6.2-sol': {
    provider: 'OpenAI',
    envKey: 'OPENAI_API_KEY',
    baseUrl: 'https://api.openai.com/v1/responses',
    targetModel: 'gpt-6.2-sol',
  },
  'openai-gpt-6.1-terra': {
    provider: 'OpenAI',
    envKey: 'OPENAI_API_KEY',
    baseUrl: 'https://api.openai.com/v1/responses',
    targetModel: 'gpt-6.1-terra',
  },
  'openai-gpt-6-luna': {
    provider: 'OpenAI',
    envKey: 'OPENAI_API_KEY',
    baseUrl: 'https://api.openai.com/v1/responses',
    targetModel: 'gpt-6-luna',
  },
  'openai-gpt-4o-mini': {
    provider: 'OpenAI',
    envKey: 'OPENAI_API_KEY',
    baseUrl: 'https://api.openai.com/v1/chat/completions',
    targetModel: 'gpt-4o-mini',
  },
  'openai-gpt-4.1-mini': {
    provider: 'OpenAI',
    envKey: 'OPENAI_API_KEY',
    baseUrl: 'https://api.openai.com/v1/chat/completions',
    targetModel: 'gpt-4.1-mini',
  },
  'openai-gpt-4o': {
    provider: 'OpenAI',
    envKey: 'OPENAI_API_KEY',
    baseUrl: 'https://api.openai.com/v1/chat/completions',
    targetModel: 'gpt-4o',
  },
  'openai-o3-mini': {
    provider: 'OpenAI',
    envKey: 'OPENAI_API_KEY',
    baseUrl: 'https://api.openai.com/v1/chat/completions',
    targetModel: 'o3-mini',
  },
  'openrouter-auto': {
    provider: 'OpenRouter',
    envKey: 'OPENROUTER_API_KEY',
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    targetModel: 'openrouter/auto',
  },
  'groq-llama-3.3-70b': {
    provider: 'Groq',
    envKey: 'GROQ_API_KEY',
    baseUrl: 'https://api.groq.com/openai/v1/chat/completions',
    targetModel: 'llama-3.3-70b-versatile',
  },
  'groq-deepseek-r1': {
    provider: 'Groq',
    envKey: 'GROQ_API_KEY',
    baseUrl: 'https://api.groq.com/openai/v1/chat/completions',
    targetModel: 'deepseek-r1-distill-llama-70b',
  },
  'anthropic-claude-haiku': {
    provider: 'Anthropic',
    envKey: 'ANTHROPIC_API_KEY',
    baseUrl: 'https://api.anthropic.com/v1/messages',
    targetModel: 'claude-3-5-haiku-latest',
  },
  'anthropic-claude-sonnet': {
    provider: 'Anthropic',
    envKey: 'ANTHROPIC_API_KEY',
    baseUrl: 'https://api.anthropic.com/v1/messages',
    targetModel: 'claude-sonnet-4-20250514',
  },
  'deepseek-chat': {
    provider: 'DeepSeek',
    envKey: 'DEEPSEEK_API_KEY',
    baseUrl: 'https://api.deepseek.com/chat/completions',
    targetModel: 'deepseek-chat',
  },
  'deepseek-reasoner': {
    provider: 'DeepSeek',
    envKey: 'DEEPSEEK_API_KEY',
    baseUrl: 'https://api.deepseek.com/chat/completions',
    targetModel: 'deepseek-reasoner',
  },
  'mistral-large': {
    provider: 'Mistral',
    envKey: 'MISTRAL_API_KEY',
    baseUrl: 'https://api.mistral.ai/v1/chat/completions',
    targetModel: 'mistral-large-latest',
  },
  'xai-grok-3-mini': {
    provider: 'xAI',
    envKey: 'XAI_API_KEY',
    baseUrl: 'https://api.x.ai/v1/chat/completions',
    targetModel: 'grok-3-mini-beta',
  },
  'cohere-command-r-plus': {
    provider: 'Cohere',
    envKey: 'COHERE_API_KEY',
    baseUrl: 'https://api.cohere.com/compatibility/v1/chat/completions',
    targetModel: 'command-r-plus',
  },
  'together-mixtral-8x22b': {
    provider: 'Together AI',
    envKey: 'TOGETHER_API_KEY',
    baseUrl: 'https://api.together.xyz/v1/chat/completions',
    targetModel: 'mistralai/Mixtral-8x22B-Instruct-v0.1',
  },
  'gemini-3.5-flash-lite': {
    provider: 'Google Gemini',
    envKey: 'GEMINI_API_KEY',
    targetModel: 'gemini-3.5-flash-lite',
  },
  'gemini-3.8-flash': {
    provider: 'Google Gemini',
    envKey: 'GEMINI_API_KEY',
    targetModel: 'gemini-3.8-flash',
  },
  'gemini-4-hydrogen-low': {
    provider: 'Google Gemini',
    envKey: 'GEMINI_API_KEY',
    targetModel: 'gemini-4-hydrogen',
  },
  'gemini-4-hydrogen-medium': {
    provider: 'Google Gemini',
    envKey: 'GEMINI_API_KEY',
    targetModel: 'gemini-4-hydrogen',
  },
  'gemini-4-hydrogen-high': {
    provider: 'Google Gemini',
    envKey: 'GEMINI_API_KEY',
    targetModel: 'gemini-4-hydrogen',
  },
  'gemini-4-hydrogen-xhigh': {
    provider: 'Google Gemini',
    envKey: 'GEMINI_API_KEY',
    targetModel: 'gemini-4-hydrogen',
  },
  'gemini-4-neon': {
    provider: 'Google Gemini',
    envKey: 'GEMINI_API_KEY',
    targetModel: 'gemini-4-neon',
  },
  'gemini-helium': {
    provider: 'Google Gemini',
    envKey: 'GEMINI_API_KEY',
    targetModel: 'gemini-helium',
  },
  'gemini-4-carbon': {
    provider: 'Google Gemini',
    envKey: 'GEMINI_API_KEY',
    targetModel: 'gemini-4-carbon',
  },
  'gemini-4-argon': {
    provider: 'Google Gemini',
    envKey: 'GEMINI_API_KEY',
    targetModel: 'gemini-4-argon',
  },
  'ollama-local': {
    provider: 'Local Ollama',
    envKey: 'OLLAMA_URL',
    targetModel: 'llama3:latest',
  },
  'local-echo': {
    provider: 'Local Diagnostic',
    envKey: 'NONE',
    offline: true,
  },
  'mock-reasoner': {
    provider: 'Offline Evaluator',
    envKey: 'NONE',
    offline: true,
  },
};

export function isModelConfiguredInEnv(modelId: HybridModelId): boolean {
  const cfg = MODEL_PROVIDER_CONFIG[modelId];
  if (!cfg) return false;
  if (cfg.offline) return true;
  if (cfg.envKey === 'OLLAMA_URL') {
    const url = readValidEnvSecret('OLLAMA_URL');
    return Boolean(url && isSafeProviderUrl(url));
  }
  return Boolean(readValidEnvSecret(cfg.envKey));
}
