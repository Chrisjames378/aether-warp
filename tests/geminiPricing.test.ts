import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateGeminiModelCostUsd,
  getGeminiPublishedPricing,
  GEMINI_PUBLISHED_PRICING,
} from '../server/geminiPricing';

test('Gemini Carbon uses separate published input and output rates', () => {
  const result = calculateGeminiModelCostUsd(
    'gemini-4-carbon',
    100_000,
    100_000,
    0,
    0,
    200_000,
  );
  assert.equal(result.costUsd, 2.4);
  assert.equal(result.basis, 'published-input-output-rates');
});

test('Gemini cached input tokens use their discounted rate', () => {
  const result = calculateGeminiModelCostUsd(
    'gemini-4-carbon',
    100_000,
    100_000,
    10_000,
    0,
    200_000,
  );
  assert.equal(result.costUsd, 2.362);
});

test('Gemini Flash-Lite standard rates are applied independently', () => {
  const result = calculateGeminiModelCostUsd(
    'gemini-3.5-flash-lite',
    100_000,
    100_000,
    0,
    0,
    200_000,
  );
  assert.equal(result.costUsd, 0.28);
});

test('Gemini 3.8 Flash applies current rates through 2026-12-31', () => {
  const result = calculateGeminiModelCostUsd(
    'gemini-3.8-flash',
    1_000_000,
    1_000_000,
    0,
    0,
    2_000_000,
    new Date('2026-12-31T23:59:59.000Z'),
  );
  assert.equal(result.costUsd, 4.5);
  assert.equal(result.pricingEffectiveDate, '2026-12-22');
});

test('Gemini 3.8 Flash scheduled rate change applies from 2027-01-01', () => {
  const before = getGeminiPublishedPricing('gemini-3.8-flash', new Date('2026-12-31T23:59:59Z'));
  const after = getGeminiPublishedPricing('gemini-3.8-flash', new Date('2027-01-01T00:00:00Z'));
  assert.equal(before?.inputUsdPerMillion, 0.75);
  assert.equal(before?.outputUsdPerMillion, 3.75);
  assert.equal(after?.inputUsdPerMillion, 1.5);
  assert.equal(after?.outputUsdPerMillion, 7.5);
  assert.equal(after?.cachedInputUsdPerMillion, 0.15);
  assert.equal(after?.effectiveFrom, '2027-01-01');

  const result = calculateGeminiModelCostUsd(
    'gemini-3.8-flash',
    1_000_000,
    1_000_000,
    0,
    0,
    2_000_000,
    new Date('2027-01-01T00:00:00Z'),
  );
  assert.equal(result.costUsd, 9);
  assert.equal(result.pricingEffectiveDate, '2027-01-01');
});

test('Gemini pricing falls back clearly when provider usage is missing', () => {
  const result = calculateGeminiModelCostUsd(
    'gemini-4-neon',
    undefined,
    undefined,
    undefined,
    0.009,
    1_000,
  );
  assert.equal(result.costUsd, 0.009);
  assert.equal(result.basis, 'blended-fallback-estimate');
});

test('all priced Gemini models point to dated primary pricing sources', () => {
  for (const [modelId, item] of Object.entries(GEMINI_PUBLISHED_PRICING)) {
    assert.ok(item.source.startsWith('https://aistudio.google.com/'));
    assert.equal(item.verifiedAt, '2026-12-22');
    assert.ok(modelId.startsWith('gemini-'));
  }
});
