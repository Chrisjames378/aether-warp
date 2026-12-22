import type { HybridModelId } from '../src/shared/warpTypes';

export interface GeminiPublishedPricing {
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
  cachedInputUsdPerMillion: number;
  source: string;
  verifiedAt: string;
  effectiveFrom?: string;
}

export const GEMINI_PUBLISHED_PRICING: Partial<Record<HybridModelId, GeminiPublishedPricing>> = {
  'gemini-4-carbon': {
    inputUsdPerMillion: 4,
    outputUsdPerMillion: 20,
    cachedInputUsdPerMillion: 0.2,
    source: 'https://aistudio.google.com/docs/models/gemini-4-carbon',
    verifiedAt: '2026-12-22',
  },
  'gemini-4-neon': {
    inputUsdPerMillion: 3,
    outputUsdPerMillion: 15,
    cachedInputUsdPerMillion: 0.15,
    source: 'https://aistudio.google.com/docs/models/gemini-4-neon',
    verifiedAt: '2026-12-22',
  },
  'gemini-helium': {
    inputUsdPerMillion: 1.5,
    outputUsdPerMillion: 7.5,
    cachedInputUsdPerMillion: 0.075,
    source: 'https://aistudio.google.com/docs/models/gemini-helium',
    verifiedAt: '2026-12-22',
  },
  'gemini-3.5-flash-lite': {
    inputUsdPerMillion: 0.3,
    outputUsdPerMillion: 2.5,
    cachedInputUsdPerMillion: 0.03,
    source: 'https://aistudio.google.com/docs/models/gemini-3.5-flash-lite',
    verifiedAt: '2026-12-22',
  },
  'gemini-3.8-flash': {
    inputUsdPerMillion: 0.75,
    outputUsdPerMillion: 3.75,
    cachedInputUsdPerMillion: 0.075,
    source: 'https://aistudio.google.com/docs/models/gemini-3.8-flash',
    verifiedAt: '2026-12-22',
    effectiveFrom: '2026-12-22',
  },
};

export interface GeminiModelCost {
  costUsd: number;
  basis: 'published-input-output-rates' | 'blended-fallback-estimate';
  pricingEffectiveDate?: string;
}

export function getGeminiPublishedPricing(
  modelId: HybridModelId,
  asOf: Date = new Date(),
): GeminiPublishedPricing | undefined {
  const pricing = GEMINI_PUBLISHED_PRICING[modelId];
  if (!pricing) return undefined;
  if (modelId !== 'gemini-3.8-flash') return pricing;

  // Google has announced a scheduled price step on 2027-01-01.
  const dateKey = asOf.toISOString().slice(0, 10);
  if (dateKey >= '2027-01-01') {
    return {
      ...pricing,
      inputUsdPerMillion: 1.5,
      outputUsdPerMillion: 7.5,
      cachedInputUsdPerMillion: 0.15,
      effectiveFrom: '2027-01-01',
    };
  }
  return pricing;
}

export function calculateGeminiModelCostUsd(
  modelId: HybridModelId,
  inputTokens: number | undefined,
  outputTokens: number | undefined,
  cachedInputTokens: number | undefined,
  fallbackCostPer1kUsd: number,
  estimatedTotalTokens: number,
  asOf: Date = new Date(),
): GeminiModelCost {
  const pricing = getGeminiPublishedPricing(modelId, asOf);
  const validUsage =
    Number.isFinite(inputTokens) &&
    Number(inputTokens) >= 0 &&
    Number.isFinite(outputTokens) &&
    Number(outputTokens) >= 0;

  if (pricing && validUsage) {
    const input = Number(inputTokens);
    const output = Number(outputTokens);
    const cached = Math.min(
      input,
      Number.isFinite(cachedInputTokens) && Number(cachedInputTokens) >= 0
        ? Number(cachedInputTokens)
        : 0,
    );
    const uncachedInput = input - cached;
    const costUsd =
      (uncachedInput * pricing.inputUsdPerMillion +
        cached * pricing.cachedInputUsdPerMillion +
        output * pricing.outputUsdPerMillion) /
      1_000_000;
    return {
      costUsd: Number(costUsd.toFixed(8)),
      basis: 'published-input-output-rates',
      pricingEffectiveDate: pricing.effectiveFrom ?? pricing.verifiedAt,
    };
  }

  return {
    costUsd: Number(
      ((Math.max(0, estimatedTotalTokens) / 1000) * Math.max(0, fallbackCostPer1kUsd)).toFixed(8),
    ),
    basis: 'blended-fallback-estimate',
  };
}
