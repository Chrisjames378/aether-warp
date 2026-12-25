import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { streamHybridModelWithFallback } from '../server/modelStream';

const PROVIDER_ENV_KEYS = [
  'OPENAI_API_KEY',
  'OPENROUTER_API_KEY',
  'GROQ_API_KEY',
  'ANTHROPIC_API_KEY',
  'DEEPSEEK_API_KEY',
  'MISTRAL_API_KEY',
  'XAI_API_KEY',
  'COHERE_API_KEY',
  'TOGETHER_API_KEY',
  'GEMINI_API_KEY',
  'OLLAMA_URL',
] as const;

test('streaming refuses configured provider keys when no exact model identity is verified', async () => {
  const previous = new Map<string, string | undefined>();
  const originalFetch = globalThis.fetch;

  for (const key of PROVIDER_ENV_KEYS) {
    previous.set(key, process.env[key]);
    delete process.env[key];
  }
  // Use a unique credential fingerprint so a prior model-probe cache entry
  // from another test cannot make this deliberately unverified route eligible.
  process.env.OPENAI_API_KEY = `stream-route-unverified-${randomUUID()}`;

  globalThis.fetch = async () => new Response(JSON.stringify({
    id: 'different-model-than-requested',
    object: 'model',
  }), { status: 200 });

  try {
    await assert.rejects(
      streamHybridModelWithFallback(
        'openai-gpt-6.3-astra',
        'Return a short test response.',
        'You are a test assistant.',
        () => undefined,
      ),
      /No configured and verified streaming model route is available/,
    );
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
