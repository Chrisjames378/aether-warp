import type { HybridModelId } from '../src/shared/warpTypes';

export interface PublishedTokenPricing {
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
  source: string;
  verifiedAt: string;
}

/**
 * Published standard text-token rates checked against the provider's model
 * catalogue on 2026-12-22. Actual invoices may differ by cached input,
 * context tier, batch processing, region, and other provider terms.
 */
export const PUBLISHED_MODEL_PRICING: Partial<Record<HybridModelId, PublishedTokenPricing>> = {
  'openai-gpt-6.3-astra': {
    inputUsdPerMillion: 8,
    outputUsdPerMillion: 40,
    source: 'https://developers.openai.com/api/docs/models',
    verifiedAt: '2026-12-22',
  },
  'openai-gpt-6.2-sol': {
    inputUsdPerMillion: 2,
    outputUsdPerMillion: 10,
    source: 'https://developers.openai.com/api/docs/models',
    verifiedAt: '2026-12-22',
  },
  'openai-gpt-6.1-terra': {
    inputUsdPerMillion: 1,
    outputUsdPerMillion: 5,
    source: 'https://developers.openai.com/api/docs/models',
    verifiedAt: '2026-12-22',
  },
  'openai-gpt-6-luna': {
    inputUsdPerMillion: 0.1,
    outputUsdPerMillion: 0.5,
    source: 'https://developers.openai.com/api/docs/models',
    verifiedAt: '2026-12-22',
  },
};

export interface ModelCostEstimate {
  costUsd: number;
  basis: 'published-input-output-rates' | 'blended-fallback-estimate';
}

export function calculateModelCostUsd(
  modelId: HybridModelId,
  inputTokens: number | null | undefined,
  outputTokens: number | null | undefined,
  fallbackCostPer1kUsd: number,
  estimatedTotalTokens = 0,
): ModelCostEstimate {
  const validInput = Number.isFinite(inputTokens) && Number(inputTokens) >= 0;
  const validOutput = Number.isFinite(outputTokens) && Number(outputTokens) >= 0;
  const published = PUBLISHED_MODEL_PRICING[modelId];

  if (published && validInput && validOutput) {
    const costUsd =
      (Number(inputTokens) * published.inputUsdPerMillion +
        Number(outputTokens) * published.outputUsdPerMillion) /
      1_000_000;
    return { costUsd: Number(costUsd.toFixed(8)), basis: 'published-input-output-rates' };
  }

  const totalTokens = Number.isFinite(estimatedTotalTokens)
    ? Math.max(0, estimatedTotalTokens)
    : (validInput ? Number(inputTokens) : 0) + (validOutput ? Number(outputTokens) : 0);
  const costUsd = (totalTokens / 1000) * Math.max(0, fallbackCostPer1kUsd);
  return { costUsd: Number(costUsd.toFixed(8)), basis: 'blended-fallback-estimate' };
}
