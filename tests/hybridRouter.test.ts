import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyPromptHeuristically,
  formatUpstreamApiError,
  getModelCostRate,
  resolveConfiguredModel,
  isConfiguredSecret,
} from '../server/hybridRouter.ts';

test('configured provider selection honours a preferred available model', () => {
  assert.equal(
    resolveConfiguredModel('deepseek-reasoner', ['deepseek-reasoner', 'openai-gpt-4o-mini']),
    'deepseek-reasoner',
  );
});

test('deep reasoning fails over to a reasoning-capable configured provider', () => {
  assert.equal(
    resolveConfiguredModel('openai-o3-mini', ['deepseek-reasoner', 'openai-gpt-4o-mini']),
    'deepseek-reasoner',
  );
});

test('coding route can use a configured technical provider without OpenAI', () => {
  assert.equal(
    resolveConfiguredModel('openai-gpt-4o', ['gemini-4-neon', 'groq-llama-3.3-70b']),
    'gemini-4-neon',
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


test('reasoning-tier aliases retain reasoning-capable fallback candidates', () => {
  assert.equal(
    resolveConfiguredModel('mistral-large', ['openai-gpt-4o-mini', 'openai-gpt-4o']),
    'openai-gpt-4o',
  );
  assert.equal(
    resolveConfiguredModel('gemini-4-hydrogen-high', ['openai-gpt-4o-mini', 'openai-gpt-4o']),
    'openai-gpt-4o',
  );
});

test('Gemini aliases sharing one configured model use aligned cost estimates', () => {
  assert.equal(getModelCostRate('gemini-3.1-flash-lite'), getModelCostRate('gemini-4-neon'));
  assert.equal(getModelCostRate('gemini-4-hydrogen-low'), getModelCostRate('gemini-4-hydrogen-medium'));
  assert.equal(getModelCostRate('gemini-4-hydrogen-high'), getModelCostRate('gemini-4-argon'));
});

test('reasoning fallback prefers the reasoning-backed Gemini alias over Flash-backed neon', () => {
  assert.equal(
    resolveConfiguredModel('mistral-large', ['gemini-4-neon', 'gemini-4-hydrogen-high']),
    'gemini-4-hydrogen-high',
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
