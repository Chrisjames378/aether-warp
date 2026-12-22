import type { HybridModelId } from '../src/shared/warpTypes';

export interface GeminiPublishedPricing {
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
  cachedInputUsdPerMillion: number;
  source: string;
  verifiedAt: string;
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
};

export interface GeminiModelCost {
  costUsd: number;
  basis: 'published-input-output-rates' | 'blended-fallback-estimate';
}

export function calculateGeminiModelCostUsd(
  modelId: HybridModelId,
  inputTokens: number | undefined,
  outputTokens: number | undefined,
  cachedInputTokens: number | undefined,
  fallbackCostPer1kUsd: number,
  estimatedTotalTokens: number,
): GeminiModelCost {
  const pricing = GEMINI_PUBLISHED_PRICING[modelId];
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
    };
  }

  return {
    costUsd: Number(
      ((Math.max(0, estimatedTotalTokens) / 1000) * Math.max(0, fallbackCostPer1kUsd)).toFixed(8),
    ),
    basis: 'blended-fallback-estimate',
  };
}
