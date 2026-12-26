import { randomUUID } from 'node:crypto';
import { HybridModelId } from '../src/shared/warpTypes';
import {
  getModelCostRate,
  HybridCallResult,
  HybridRouterError,
  invokeSingleModel,
  isModelRouteEligible,
} from './hybridRouter';
import {
  isModelConfiguredInEnv,
  isSafeProviderUrl,
  MODEL_PROVIDER_CONFIG,
  readValidEnvSecret,
} from './providerConfig';
import { providerResilience } from './resilience';
import { calculateModelCostUsd } from './modelPricing';
import { callOpenAiResponses } from './openAiResponses';
import { callGeminiInteraction } from './geminiInteractions';
import { calculateGeminiModelCostUsd } from './geminiPricing';
import { shouldAllowOfflineDiagnosticFallback } from './modelSafetyPolicy';
import { recordModelCallFailure, recordModelCallSuccess } from './modelCallTelemetry';
import { readAiGatewayEnvironment, resolveAiGatewayConfig } from './cloudflareAiGatewayConfig';

const STREAM_FAILOVER_ORDER: readonly HybridModelId[] = [
  'openai-gpt-6.3-astra',
  'openai-gpt-6.2-sol',
  'openai-gpt-6.1-terra',
  'openai-gpt-6-luna',
  'gemini-3.8-flash',
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-helium',
  'gemini-3.5-flash-lite',
  'xai-grok-3-mini',
  'openrouter-auto',
  'groq-llama-3.3-70b',
  'groq-deepseek-r1',
  'cohere-command-r-plus',
  'together-mixtral-8x22b',
  'deepseek-chat',
  'deepseek-reasoner',
  'anthropic-claude-haiku',
  'anthropic-claude-sonnet',
  'mistral-large',
  'openai-gpt-4o-mini',
  'openai-gpt-4.1-mini',
  'openai-gpt-4o',
  'openai-o3-mini',
  'gemini-4-hydrogen-low',
  'ollama-local',
];

async function* iterateSseLines(stream: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed) yield trimmed;
      }
    }
    if (buffer.trim()) yield buffer.trim();
  } finally {
    reader.releaseLock();
  }
}

async function streamSingleModelInternal(
  modelId: HybridModelId,
  prompt: string,
  systemInstruction: string,
  onToken: (delta: string) => void,
): Promise<HybridCallResult> {
  const started = Date.now();
  const costRate = getModelCostRate(modelId);
  const cfg = MODEL_PROVIDER_CONFIG[modelId];
  if (!cfg) {
    throw new HybridRouterError(`Unsupported hybrid model: ${modelId}`, 400);
  }

  // Diagnostic channels stream word-by-word deterministically at $0 cost
  if (modelId === 'local-echo' || modelId === 'mock-reasoner') {
    const res = await invokeSingleModel(modelId, prompt, systemInstruction);
    const tokens = res.text.split(/(\s+)/);
    for (const part of tokens) {
      if (!part) continue;
      onToken(part);
      await new Promise((r) => setTimeout(r, 12));
    }
    return { ...res, latencyMs: Date.now() - started };
  }

  if (modelId.startsWith('openai-gpt-6')) {
    const apiKey = readValidEnvSecret('OPENAI_API_KEY');
    if (!apiKey) throw new HybridRouterError('OPENAI_API_KEY is unset.', 400);
    if (!providerResilience.canExecute('OpenAI')) {
      throw new HybridRouterError('Circuit breaker OPEN for OpenAI.', 503);
    }

    const gatewayEnvironment = readAiGatewayEnvironment();
    const gatewayResult = resolveAiGatewayConfig(gatewayEnvironment);
    if (gatewayEnvironment.enabled?.trim().toLowerCase() === 'true' && !gatewayResult.config) {
      throw new HybridRouterError(
        'Cloudflare AI Gateway is enabled but its server-only configuration is invalid or incomplete. Direct-provider fallback is blocked.',
        503,
      );
    }

    try {
      const response = await callOpenAiResponses(
        {
          modelId,
          providerModelId: cfg.targetModel!,
          apiKey,
          ...(gatewayResult.config
            ? {
                endpointUrl: `${gatewayResult.config.baseUrl}/responses`,
                gatewayAuthToken: gatewayResult.config.token,
              }
            : {}),
          prompt,
          systemInstruction,
        },
        onToken,
      );
      const hasUsage =
        Number.isFinite(response.inputTokens) && Number.isFinite(response.outputTokens);
      const tokens = hasUsage
        ? Number(response.inputTokens) + Number(response.outputTokens)
        : Math.max(20, Math.round((prompt.length + response.text.length) / 4));
      const cost = calculateModelCostUsd(
        modelId,
        hasUsage ? response.inputTokens : undefined,
        hasUsage ? response.outputTokens : undefined,
        costRate,
        hasUsage ? undefined : tokens,
        { cachedInputTokens: response.cachedInputTokens },
      );
      const sourceBlock = response.citations.length
        ? `\n\nSources retrieved:\n${response.citations.map((citation) => `- ${citation.title}: ${citation.url}`).join('\n')}`
        : '';
      providerResilience.recordSuccess('OpenAI');
      return {
        text: `${response.text}${sourceBlock}`,
        modelId,
        provider: 'OpenAI',
        tokens,
        inputTokens: hasUsage ? response.inputTokens : undefined,
        outputTokens: hasUsage ? response.outputTokens : undefined,
        costUsd: cost.costUsd,
        costBasis: cost.basis,
        citations: response.citations,
        usedWebSearch: response.usedWebSearch,
        latencyMs: Date.now() - started,
      };
    } catch (err) {
      providerResilience.recordFailure(
        'OpenAI',
        err instanceof Error ? err.message : 'Responses API stream failed',
      );
      throw err;
    }
  }

  // OpenAI-compatible SSE streaming (OpenAI, xAI, Cohere, Together AI, OpenRouter, Groq, DeepSeek, Mistral)
  if (
    cfg.baseUrl &&
    cfg.targetModel &&
    cfg.provider !== 'Anthropic' &&
    cfg.provider !== 'Google Gemini' &&
    cfg.provider !== 'Local Ollama'
  ) {
    const apiKey = readValidEnvSecret(cfg.envKey);
    if (!apiKey) {
      throw new HybridRouterError(`${cfg.envKey} is unset.`, 400);
    }
    if (!providerResilience.canExecute(cfg.provider)) {
      throw new HybridRouterError(`Circuit breaker OPEN for ${cfg.provider}.`, 503);
    }

    try {
      const res = await fetch(cfg.baseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          ...(cfg.provider === 'OpenRouter' ? { 'X-Title': 'AETHER-WARP Hybrid R&D' } : {}),
        },
        signal: AbortSignal.timeout(45_000),
        body: JSON.stringify({
          model: cfg.targetModel,
          stream: true,
          ...(modelId.startsWith('openai-gpt-6')
            ? { stream_options: { include_usage: true } }
            : {}),
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: prompt },
          ],
        }),
      });
      if (!res.ok || !res.body) {
        const msg = await res.text().catch(() => '');
        throw new HybridRouterError(
          `${cfg.provider} stream error (${res.status}): ${msg.slice(0, 160)}`,
          res.status || 502,
        );
      }

      let fullText = '';
      let inputTokens: number | undefined;
      let outputTokens: number | undefined;
      let cachedInputTokens: number | undefined;
      for await (const line of iterateSseLines(res.body)) {
        if (!line.startsWith('data:')) continue;
        const raw = line.slice(5).trim();
        if (!raw || raw === '[DONE]') break;
        try {
          const parsed = JSON.parse(raw) as {
            choices?: Array<{ delta?: { content?: string } }>;
            usage?: {
              prompt_tokens?: number;
              completion_tokens?: number;
              prompt_tokens_details?: { cached_tokens?: number };
            };
          };
          if (
            Number.isFinite(parsed.usage?.prompt_tokens) &&
            Number.isFinite(parsed.usage?.completion_tokens)
          ) {
            inputTokens = parsed.usage?.prompt_tokens;
            outputTokens = parsed.usage?.completion_tokens;
            cachedInputTokens = parsed.usage?.prompt_tokens_details?.cached_tokens;
          }
          const delta = parsed.choices?.[0]?.delta?.content ?? '';
          if (delta) {
            fullText += delta;
            onToken(delta);
          }
        } catch {
          // Skip malformed partial frame
        }
      }

      const finalText = fullText.trim();
      if (!finalText) {
        throw new HybridRouterError(`Model ${modelId} produced empty stream.`, 502);
      }
      providerResilience.recordSuccess(cfg.provider);
      const usagePresent =
        Number.isFinite(inputTokens) && Number.isFinite(outputTokens);
      const tokens = usagePresent
        ? Number(inputTokens) + Number(outputTokens)
        : Math.max(20, Math.round((prompt.length + finalText.length) / 4));
      const cost = calculateModelCostUsd(
        modelId,
        usagePresent ? inputTokens : undefined,
        usagePresent ? outputTokens : undefined,
        costRate,
        usagePresent ? undefined : tokens,
        { cachedInputTokens },
      );
      return {
        text: finalText,
        modelId,
        provider: cfg.provider,
        tokens,
        inputTokens: usagePresent ? inputTokens : undefined,
        outputTokens: usagePresent ? outputTokens : undefined,
        costUsd: cost.costUsd,
        costBasis: cost.basis,
        latencyMs: Date.now() - started,
      };
    } catch (err) {
      providerResilience.recordFailure(
        cfg.provider,
        err instanceof Error ? err.message : 'Stream failure',
      );
      throw err;
    }
  }

  // Anthropic SSE streaming
  if (modelId === 'anthropic-claude-haiku' || modelId === 'anthropic-claude-sonnet') {
    const apiKey = readValidEnvSecret('ANTHROPIC_API_KEY');
    if (!apiKey) throw new HybridRouterError('ANTHROPIC_API_KEY is unset.', 400);
    if (!providerResilience.canExecute('Anthropic')) {
      throw new HybridRouterError('Circuit breaker OPEN for Anthropic.', 503);
    }

    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        signal: AbortSignal.timeout(45_000),
        body: JSON.stringify({
          model: cfg.targetModel,
          max_tokens: 1024,
          stream: true,
          system: systemInstruction,
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      if (!res.ok || !res.body) {
        const msg = await res.text().catch(() => '');
        throw new HybridRouterError(`Anthropic stream error (${res.status}): ${msg.slice(0, 160)}`, res.status);
      }

      let fullText = '';
      for await (const line of iterateSseLines(res.body)) {
        if (!line.startsWith('data:')) continue;
        const raw = line.slice(5).trim();
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw) as {
            type?: string;
            delta?: { type?: string; text?: string };
          };
          if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
            fullText += parsed.delta.text;
            onToken(parsed.delta.text);
          }
        } catch {
          // Skip non-JSON SSE events
        }
      }

      const finalText = fullText.trim();
      if (!finalText) throw new HybridRouterError(`Model ${modelId} produced empty stream.`, 502);
      providerResilience.recordSuccess('Anthropic');
      const tokens = Math.max(20, Math.round((prompt.length + finalText.length) / 4));
      return {
        text: finalText,
        modelId,
        provider: 'Anthropic',
        tokens,
        costUsd: Number(((tokens / 1000) * costRate).toFixed(4)),
        latencyMs: Date.now() - started,
      };
    } catch (err) {
      providerResilience.recordFailure('Anthropic', err instanceof Error ? err.message : 'Stream failure');
      throw err;
    }
  }

  // Google Gemini Interactions API streaming
  if (modelId.startsWith('gemini-')) {
    const apiKey = readValidEnvSecret('GEMINI_API_KEY');
    if (!apiKey) throw new HybridRouterError('GEMINI_API_KEY is unset.', 400);
    if (!providerResilience.canExecute('Google Gemini')) {
      throw new HybridRouterError('Circuit breaker OPEN for Google Gemini.', 503);
    }

    try {
      const response = await callGeminiInteraction(
        {
          apiKey,
          modelId,
          providerModelId: cfg.targetModel ?? 'gemini-helium',
          prompt,
          systemInstruction,
        },
        onToken,
      );
      const hasUsage =
        Number.isFinite(response.inputTokens) && Number.isFinite(response.outputTokens);
      const tokens = hasUsage
        ? Number(response.inputTokens) + Number(response.outputTokens)
        : Math.max(20, Math.round((prompt.length + response.text.length) / 4));
      const cost = calculateGeminiModelCostUsd(
        modelId,
        hasUsage ? response.inputTokens : undefined,
        hasUsage ? response.outputTokens : undefined,
        response.cachedInputTokens,
        costRate,
        tokens,
      );
      const sourceBlock = response.citations.length
        ? `\n\nSources retrieved:\n${response.citations.map((citation) => `- ${citation.title}: ${citation.url}`).join('\n')}`
        : '';
      providerResilience.recordSuccess('Google Gemini');
      return {
        text: `${response.text}${sourceBlock}`,
        modelId,
        provider: 'Google Gemini',
        tokens,
        inputTokens: hasUsage ? response.inputTokens : undefined,
        outputTokens: hasUsage ? response.outputTokens : undefined,
        costUsd: cost.costUsd,
        costBasis: cost.basis,
        citations: response.citations,
        usedWebSearch: response.usedGoogleSearch,
        googleSearchQueriesObserved: response.visibleGoogleSearchQueries,
        costNote: response.usedGoogleSearch
          ? 'Google Search grounding charges are separate from token charges; observed visible queries may not equal billable queries.'
          : undefined,
        latencyMs: Date.now() - started,
      };
    } catch (err) {
      providerResilience.recordFailure(
        'Google Gemini',
        err instanceof Error ? err.message : 'Interactions API stream failure',
      );
      throw err;
    }
  }

  // Local Ollama streaming
  if (modelId === 'ollama-local') {
    const ollamaUrl = readValidEnvSecret('OLLAMA_URL');
    if (!ollamaUrl || !isSafeProviderUrl(ollamaUrl)) {
      throw new HybridRouterError('OLLAMA_URL is unset or invalid.', 400);
    }
    const res = await fetch(`${ollamaUrl.replace(/\/$/, '')}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        model: 'llama3',
        prompt: `${systemInstruction}\n\n${prompt}`,
        stream: true,
      }),
    });
    if (!res.ok || !res.body) {
      throw new HybridRouterError(`Ollama returned ${res.status}`, res.status || 502);
    }
    let fullText = '';
    for await (const line of iterateSseLines(res.body)) {
      try {
        const parsed = JSON.parse(line) as { response?: string };
        if (parsed.response) {
          fullText += parsed.response;
          onToken(parsed.response);
        }
      } catch {
        // Ignore partial chunk
      }
    }
    const finalText = fullText.trim();
    if (!finalText) throw new HybridRouterError('Ollama produced empty stream.', 502);
    const tokens = Math.max(20, Math.round((prompt.length + finalText.length) / 4));
    return {
      text: finalText,
      modelId: 'ollama-local',
      provider: 'Local Ollama',
      tokens,
      costUsd: 0,
      latencyMs: Date.now() - started,
    };
  }

  throw new HybridRouterError(`Streaming unsupported for model: ${modelId}`, 400);
}

/**
 * Capture stream execution metadata. Diagnostic streams delegate to the
 * non-streaming router, which already records the underlying model call.
 */
export async function streamSingleModel(
  modelId: HybridModelId,
  prompt: string,
  systemInstruction: string,
  onToken: (delta: string) => void,
  telemetryRequestId?: string,
): Promise<HybridCallResult> {
  const started = Date.now();
  try {
    const result = await streamSingleModelInternal(modelId, prompt, systemInstruction, onToken);
    if (modelId !== 'local-echo' && modelId !== 'mock-reasoner') {
      recordModelCallSuccess(result, telemetryRequestId);
    }
    return result;
  } catch (error) {
    if (modelId !== 'local-echo' && modelId !== 'mock-reasoner') {
      recordModelCallFailure(
        modelId,
        MODEL_PROVIDER_CONFIG[modelId]?.provider ?? 'Unknown',
        Date.now() - started,
        error,
        telemetryRequestId,
      );
    }
    throw error;
  }
}

export async function streamHybridModelWithFallback(
  preferredModel: HybridModelId,
  prompt: string,
  systemInstruction: string,
  onToken: (delta: string) => void,
  options: { allowOfflineFallback?: boolean } = {},
): Promise<HybridCallResult> {
  if (preferredModel === 'local-echo' || preferredModel === 'mock-reasoner') {
    return streamSingleModel(preferredModel, prompt, systemInstruction, onToken);
  }

  const ordered: HybridModelId[] = [preferredModel];
  for (const id of STREAM_FAILOVER_ORDER) {
    if (!ordered.includes(id)) ordered.push(id);
  }
  if (shouldAllowOfflineDiagnosticFallback(
    Boolean(options.allowOfflineFallback),
    systemInstruction,
    prompt,
  )) {
    ordered.push('mock-reasoner', 'local-echo');
  }

  const candidates = ordered.filter(isModelConfiguredInEnv);
  if (candidates.length === 0) {
    throw new HybridRouterError(
      'OPENAI_API_KEY is not configured. Add OPENAI_API_KEY (or enable offline diagnostics) to stream responses.',
      400,
    );
  }

  // Correlate every provider attempt in this fallback chain without retaining
  // prompts, outputs, or provider error messages in telemetry.
  const telemetryRequestId = randomUUID();
  let firstErr: Error | null = null;
  let hasVerifiedCandidate = false;
  for (const candidate of candidates) {
    // Streaming must apply the same exact provider-identity/capability gate
    // as non-streaming dispatch; a configured key alone is not sufficient.
    if (candidate !== 'local-echo' && candidate !== 'mock-reasoner'
      && !(await isModelRouteEligible(candidate))) continue;
    hasVerifiedCandidate = true;
    let emittedOutput = false;
    try {
      return await streamSingleModel(candidate, prompt, systemInstruction, (delta) => {
        emittedOutput = true;
        onToken(delta);
      }, telemetryRequestId);
    } catch (err) {
      const candidateError = err instanceof Error ? err : new Error('Stream failed');
      // Once bytes have reached the caller, switching providers would splice
      // two independent model responses into one stream. Fail closed instead.
      if (emittedOutput) {
        throw new HybridRouterError(
          `Streaming provider ${candidate} failed after output began; automatic fallback was stopped to prevent a mixed response.`,
          502,
        );
      }
      if (!firstErr) firstErr = candidateError;
    }
  }

  if (!hasVerifiedCandidate) {
    throw new HybridRouterError(
      'No configured and verified streaming model route is available. Check server-side provider keys, exact model IDs, and provider access before retrying.',
      400,
    );
  }

  throw new HybridRouterError(
    firstErr?.message || 'All configured streaming models failed.',
    502,
  );
}
