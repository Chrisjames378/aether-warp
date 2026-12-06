import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyPromptHeuristically,
  formatUpstreamApiError,
  getModelCostRate,
  resolveConfiguredModel,
  isConfiguredSecret,
  getAvailableHybridModels,
  isProviderConfigured,
} from '../server/hybridRouter.ts';

test('configured provider selection honours a preferred available model', () => {
  assert.equal(
    resolveConfiguredModel('deepseek-reasoner', ['deepseek-reasoner', 'openai-gpt-4o-mini']),
    'deepseek-reasoner',
  );
});

test('deep reasoning uses the best available OpenAI reasoning model', () => {
  assert.equal(
    resolveConfiguredModel('openai-o3-mini', ['openai-o3-mini', 'openai-gpt-4o-mini']),
    'openai-o3-mini',
  );
});

test('coding route stays on OpenAI models when OpenAI is the configured provider', () => {
  assert.equal(
    resolveConfiguredModel('openai-gpt-4o', ['openai-gpt-4o', 'openai-gpt-4.1-mini']),
    'openai-gpt-4o',
  );
});

test('classifier heuristic identifies code and mathematics requests', () => {
  const result = classifyPromptHeuristically('Debug this TypeScript API and derive the numerical equation.');
  assert.equal(result.requiresCodingOrMath, true);
  assert.ok(['complex_coding', 'deep_reasoning'].includes(result.complexityTier));
  assert.ok(result.complexityScore > 0.5);
});

test('classifier heuristic keeps simple prose in the simple tier', () => {
  const result = classifyPromptHeuristically('Summarise the mission objective in one sentence.');
  assert.equal(result.complexityTier, 'simple');
  assert.equal(result.requiresCodingOrMath, false);
});

test('upstream errors are normalised without provider-specific credential assumptions', () => {
  const result = formatUpstreamApiError({ status: 429, message: 'rate limit exceeded' });
  assert.equal(result.statusCode, 429);
  assert.match(result.message, /selected AI provider/i);
});


test('reasoning routes fall back to the strongest configured OpenAI model', () => {
  assert.equal(
    resolveConfiguredModel('openai-o3-mini', ['openai-gpt-4o-mini', 'openai-gpt-4o']),
    'openai-gpt-4o',
  );
});

test('OpenAI model cost estimates are defined', () => {
  assert.ok(getModelCostRate('openai-gpt-4o-mini') > 0);
  assert.ok(getModelCostRate('openai-gpt-4o') > getModelCostRate('openai-gpt-4o-mini'));
});

test('reasoning selection does not require a secondary provider', () => {
  assert.equal(
    resolveConfiguredModel('openai-o3-mini', ['openai-o3-mini']),
    'openai-o3-mini',
  );
});


test('API credential readiness rejects empty and common placeholder values', () => {
  for (const value of [undefined, '', '   ', 'your-api-key', 'my_secret', 'replace-me', 'changeme', 'placeholder-value']) {
    assert.equal(isConfiguredSecret(value), false, String(value));
  }
});

test('API credential readiness accepts non-placeholder secrets without exposing them', () => {
  assert.equal(isConfiguredSecret('sk-proj-example-realistic-secret-value'), true);
  assert.equal(isConfiguredSecret('AIzaSyExampleRealisticSecretValue'), true);
});


test('provider availability is restricted to OpenAI models with one OpenAI key', async () => {
  const previous = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'sk-proj-test-key-for-unit-tests';
  try {
    assert.equal(isProviderConfigured('openai-gpt-4o-mini'), true);
    assert.equal(isProviderConfigured('gemini-3.1-flash-lite'), false);
    assert.equal(isProviderConfigured('groq-llama-3.3-70b'), false);
    const models = await getAvailableHybridModels();
    assert.equal(models.length, 4);
    assert.ok(models.every((model) => model.provider === 'OpenAI' && model.available));
  } finally {
    if (previous === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previous;
  }
});
