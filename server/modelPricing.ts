import type { HybridModelId } from '../src/shared/warpTypes';

export interface PublishedTokenPricing {
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
  cachedInputUsdPerMillion: number;
  longContextThresholdTokens: number;
  longInputUsdPerMillion: number;
  longOutputUsdPerMillion: number;
  longCachedInputUsdPerMillion: number;
  source: string;
  verifiedAt: string;
}

/**
 * Standard public rates checked against the provider's live pricing table
 * on 2026-12-22. Above the long-context threshold, long rates apply to all
 * input and output tokens in that request. Cached input is separated from
 * uncached input when the provider reports its usage breakdown.
 */
export const PUBLISHED_MODEL_PRICING: Partial<Record<HybridModelId, PublishedTokenPricing>> = {
  'openai-gpt-6.3-astra': {
    inputUsdPerMillion: 8, outputUsdPerMillion: 40, cachedInputUsdPerMillion: 0.4,
    longContextThresholdTokens: 272_000, longInputUsdPerMillion: 16,
    longOutputUsdPerMillion: 60, longCachedInputUsdPerMillion: 0.8,
    source: 'https://developers.openai.com/api/docs/pricing', verifiedAt: '2026-12-22',
  },
  'openai-gpt-6.2-sol': {
    inputUsdPerMillion: 2, outputUsdPerMillion: 10, cachedInputUsdPerMillion: 0.1,
    longContextThresholdTokens: 272_000, longInputUsdPerMillion: 4,
    longOutputUsdPerMillion: 15, longCachedInputUsdPerMillion: 0.2,
    source: 'https://developers.openai.com/api/docs/pricing', verifiedAt: '2026-12-22',
  },
  'openai-gpt-6.1-terra': {
    inputUsdPerMillion: 1, outputUsdPerMillion: 5, cachedInputUsdPerMillion: 0.05,
    longContextThresholdTokens: 272_000, longInputUsdPerMillion: 2,
    longOutputUsdPerMillion: 7.5, longCachedInputUsdPerMillion: 0.1,
    source: 'https://developers.openai.com/api/docs/pricing', verifiedAt: '2026-12-22',
  },
  'openai-gpt-6-luna': {
    inputUsdPerMillion: 0.1, outputUsdPerMillion: 0.5, cachedInputUsdPerMillion: 0.01,
    longContextThresholdTokens: 272_000, longInputUsdPerMillion: 0.2,
    longOutputUsdPerMillion: 0.75, longCachedInputUsdPerMillion: 0.02,
    source: 'https://developers.openai.com/api/docs/pricing', verifiedAt: '2026-12-22',
  },
};

export interface ModelCostEstimate {
  costUsd: number;
  basis:
    | 'published-input-output-rates'
    | 'published-long-context-rates'
    | 'blended-fallback-estimate';
}

export function calculateModelCostUsd(
  modelId: HybridModelId,
  inputTokens: number | null | undefined,
  outputTokens: number | null | undefined,
  fallbackCostPer1kUsd: number,
  estimatedTotalTokens = 0,
  options: { cachedInputTokens?: number | null } = {},
): ModelCostEstimate {
  const validInput = Number.isFinite(inputTokens) && Number(inputTokens) >= 0;
  const validOutput = Number.isFinite(outputTokens) && Number(outputTokens) >= 0;
  const published = PUBLISHED_MODEL_PRICING[modelId];

  if (published && validInput && validOutput) {
    const input = Number(inputTokens);
    const output = Number(outputTokens);
    const cached = Math.min(
      input,
      Number.isFinite(options.cachedInputTokens) && Number(options.cachedInputTokens) >= 0
        ? Number(options.cachedInputTokens)
        : 0,
    );
    const longContext = input > published.longContextThresholdTokens;
    const inputRate = longContext
      ? published.longInputUsdPerMillion
      : published.inputUsdPerMillion;
    const outputRate = longContext
      ? published.longOutputUsdPerMillion
      : published.outputUsdPerMillion;
    const cachedRate = longContext
      ? published.longCachedInputUsdPerMillion
      : published.cachedInputUsdPerMillion;
    const uncached = input - cached;
    const costUsd =
      (uncached * inputRate + cached * cachedRate + output * outputRate) / 1_000_000;
    return {
      costUsd: Number(costUsd.toFixed(8)),
      basis: longContext ? 'published-long-context-rates' : 'published-input-output-rates',
    };
  }

  const totalTokens = Number.isFinite(estimatedTotalTokens)
    ? Math.max(0, estimatedTotalTokens)
    : (validInput ? Number(inputTokens) : 0) + (validOutput ? Number(outputTokens) : 0);
  const costUsd = (totalTokens / 1000) * Math.max(0, fallbackCostPer1kUsd);
  return { costUsd: Number(costUsd.toFixed(8)), basis: 'blended-fallback-estimate' };
}
