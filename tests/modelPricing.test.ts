import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateModelCostUsd, PUBLISHED_MODEL_PRICING } from '../server/modelPricing';

test('frontier model pricing uses published input and output rates independently', () => {
  assert.equal(
    calculateModelCostUsd('openai-gpt-6.3-astra', 1_000_000, 1_000_000, 0).costUsd,
    48,
  );
  assert.equal(
    calculateModelCostUsd('openai-gpt-6.2-sol', 1_000_000, 1_000_000, 0).costUsd,
    12,
  );
  assert.equal(
    calculateModelCostUsd('openai-gpt-6.1-terra', 1_000_000, 1_000_000, 0).costUsd,
    6,
  );
  assert.equal(
    calculateModelCostUsd('openai-gpt-6-luna', 1_000_000, 1_000_000, 0).costUsd,
    0.6,
  );
});

test('published rates only apply when separate input and output usage is known', () => {
  const estimated = calculateModelCostUsd('openai-gpt-6.3-astra', undefined, undefined, 0.024, 1_000);
  assert.equal(estimated.costUsd, 0.024);
  assert.equal(estimated.basis, 'blended-fallback-estimate');
});

test('all published rates include source and verification date', () => {
  for (const pricing of Object.values(PUBLISHED_MODEL_PRICING)) {
    assert.ok(pricing?.source.startsWith('https://'));
    assert.match(pricing?.verifiedAt ?? '', /^2026-12-22$/);
  }
});

test('long-context pricing applies the published long rates to the entire request', () => {
  const result = calculateModelCostUsd(
    'openai-gpt-6.3-astra',
    272_001,
    1_000_000,
    0,
  );
  const expected = ((272_001 * 16) + (1_000_000 * 60)) / 1_000_000;
  assert.equal(result.costUsd, Number(expected.toFixed(8)));
  assert.equal(result.basis, 'published-long-context-rates');
});

test('cached input tokens use the discounted cached rate', () => {
  const result = calculateModelCostUsd(
    'openai-gpt-6.3-astra',
    1_000_000,
    1_000_000,
    0,
    0,
    { cachedInputTokens: 500_000 },
  );
  assert.equal(result.costUsd, 44.2);
  assert.equal(result.basis, 'published-input-output-rates');
});
