import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_MODEL_CATALOG,
  buildTaskTierProbabilities,
  getAvailableHybridModels,
  classifyProviderModelProbeStatus,
  verifyGeminiModelAccess,
  verifyOpenAiModelAccess,
  isModelRouteEligible,
  STRATEGY_AGENT_PRESETS,
  VALID_HYBRID_MODEL_IDS,
  selectModelForClassification,
  selectModelForSpecialist,
  runAgentEnsemble,
  verifyProviderModelAccess,
  verifyOllamaModelAccess,
} from '../server/hybridRouter';
import { MODEL_PROVIDER_CONFIG } from '../server/providerConfig';
import { AGENT_ROLES } from '../src/shared/warpTypes';
import { AgentWorkflowBudget } from '../server/agentWorkflowBudget';


const frontierIds = [
  'openai-gpt-6.3-astra',
  'openai-gpt-6.2-sol',
  'openai-gpt-6.1-terra',
  'openai-gpt-6-luna',
] as const;

test('current GPT-6 catalogue entries map to exact provider model identifiers', () => {
  const expected = [
    ['openai-gpt-6.3-astra', 'gpt-6.3-astra'],
    ['openai-gpt-6.2-sol', 'gpt-6.2-sol'],
    ['openai-gpt-6.1-terra', 'gpt-6.1-terra'],
    ['openai-gpt-6-luna', 'gpt-6-luna'],
  ] as const;

  for (const [id, providerModel] of expected) {
    assert.ok(VALID_HYBRID_MODEL_IDS.includes(id));
    assert.equal(MODEL_PROVIDER_CONFIG[id].targetModel, providerModel);
    assert.equal(MODEL_PROVIDER_CONFIG[id].envKey, 'OPENAI_API_KEY');
    assert.equal(MODEL_PROVIDER_CONFIG[id].baseUrl, 'https://api.openai.com/v1/responses');
  }
});

test('frontier models expose verified pricing, context, and capability metadata', () => {
  for (const id of frontierIds) {
    const model = BASE_MODEL_CATALOG.find((entry) => entry.id === id);
    assert.ok(model, `Missing catalogue entry for ${id}`);
    assert.ok(model?.inputUsdPerMillion !== undefined);
    assert.ok(model?.outputUsdPerMillion !== undefined);
    assert.ok(model?.cachedInputUsdPerMillion !== undefined);
    assert.equal(model?.longContextThresholdTokens, 272_000);
    assert.ok(model?.longInputUsdPerMillion !== undefined);
    assert.equal(model?.maxInputTokens, 922_000);
    assert.equal(model?.pricingVerifiedAt, '2026-12-22');
    assert.equal(model?.contextWindowTokens, 1_050_000);
    assert.equal(model?.maxOutputTokens, 128_000);
    assert.ok((model?.capabilities?.length ?? 0) >= 4);
  }
});

test('current Gemini model IDs map to exact Interactions API model identifiers', () => {
  const expected = [
    ['gemini-3.8-flash', 'gemini-3.8-flash'],
    ['gemini-helium', 'gemini-helium'],
    ['gemini-4-neon', 'gemini-4-neon'],
    ['gemini-4-carbon', 'gemini-4-carbon'],
    ['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite'],
  ] as const;

  for (const [id, providerModel] of expected) {
    assert.ok(VALID_HYBRID_MODEL_IDS.includes(id));
    assert.equal(MODEL_PROVIDER_CONFIG[id].targetModel, providerModel);
    assert.equal(MODEL_PROVIDER_CONFIG[id].envKey, 'GEMINI_API_KEY');
  }

  const geminiModels = expected.map(([id]) => BASE_MODEL_CATALOG.find((entry) => entry.id === id));
  for (const model of geminiModels) {
    assert.ok(model, 'Gemini model is registered in the catalog');
    assert.equal(model?.contextWindowTokens, 1_048_576);
    assert.equal(model?.maxInputTokens, 1_048_576);
    assert.equal(model?.maxOutputTokens, 65_536);
    assert.equal(model?.lifecycle, 'current');
    assert.ok((model?.capabilities?.length ?? 0) >= 5);
  }
});

test('routing escalates hard engineering and verification tasks to Astra', () => {
  assert.equal(
    selectModelForClassification('balanced', 'deep_reasoning', true, 0.95, 0.9).selectedModel,
    'openai-gpt-6.3-astra',
  );
  assert.equal(
    selectModelForClassification('rigor', 'complex_coding', true, 0.6, 0.5).selectedModel,
    'openai-gpt-6.3-astra',
  );
});

test('routing uses Sol for coding and Luna for simple high-volume tasks', () => {
  assert.equal(
    selectModelForClassification('balanced', 'complex_coding', true, 0.6, 0.9).selectedModel,
    'openai-gpt-6.2-sol',
  );
  assert.equal(
    selectModelForClassification('eco', 'simple', false, 0.1, 0.95).selectedModel,
    'openai-gpt-6-luna',
  );
});

test('every specialist preset uses the new GPT-6 model family', () => {
  for (const strategy of ['eco', 'balanced', 'rigor'] as const) {
    for (const role of AGENT_ROLES) {
      assert.ok(
        frontierIds.includes(STRATEGY_AGENT_PRESETS[strategy][role] as (typeof frontierIds)[number]),
        `${strategy} preset for ${role} still uses a legacy model`,
      );
    }
  }
});


test('configured Gemini credentials are verified against the model catalogue, not assumed available', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY = 'test-placeholder-valid-shape';
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.endsWith('/models/gemini-3.8-flash')) return new Response(JSON.stringify({ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }), { status: 200 });
    if (url.includes('/models/gemini-')) return new Response('{}', { status: 404 });
    return new Response('{}', { status: 503 });
  };
  try {
    const models = await getAvailableHybridModels();
    const gemini = models.find((model) => model.id === 'gemini-3.8-flash');
    assert.ok(gemini);
    assert.equal(gemini?.availabilityState, 'model-verified');
    assert.equal(gemini?.available, true);
    const unavailable = models.find((model) => model.id === 'gemini-4-carbon');
    assert.equal(unavailable?.availabilityState, 'model-unavailable');
    assert.equal(unavailable?.available, false);
    const offline = models.find((model) => model.id === 'local-echo');
    assert.equal(offline?.availabilityState, 'offline');
    assert.equal(offline?.available, true);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});


test('classifier tier probabilities are finite and sum to one', () => {
  for (const tier of ['simple', 'standard', 'complex_coding', 'deep_reasoning'] as const) {
    const probabilities = buildTaskTierProbabilities(tier, 0.82);
    assert.equal(probabilities[tier], 0.82);
    assert.ok(Object.values(probabilities).every((value) => Number.isFinite(value) && value >= 0));
    assert.ok(Math.abs(Object.values(probabilities).reduce((sum, value) => sum + value, 0) - 1) < 1e-12);
  }
  const invalid = buildTaskTierProbabilities('standard', Number.NaN);
  assert.deepEqual(invalid, { simple: 1/3, standard: 0, complex_coding: 1/3, deep_reasoning: 1/3 });
});


test('specialist routing escalates safety, security and novel-physics work', () => {
  const cases = [
    { safetyCritical: true },
    { securitySensitive: true },
    { novelPhysics: true },
    { independentVerification: true },
    { lowConfidence: true },
  ] as const;
  for (const risk of cases) {
    const decision = selectModelForSpecialist('eco', 'Mission Planner', 'standard', 0.4, 0.9, risk);
    assert.equal(decision.baseModel, 'openai-gpt-6-luna');
    assert.equal(decision.selectedModel, 'openai-gpt-6.3-astra');
    assert.equal(decision.escalated, true);
    assert.ok(decision.escalationReasons.length > 0);
  }
});

test('specialist routing retains presets for routine tasks and escalates invalid metrics', () => {
  const routine = selectModelForSpecialist('balanced', 'Mission Planner', 'standard', 0.4, 0.9);
  assert.equal(routine.baseModel, 'openai-gpt-6.2-sol');
  assert.equal(routine.selectedModel, 'openai-gpt-6.2-sol');
  assert.equal(routine.escalated, false);

  const invalidConfidence = selectModelForSpecialist('balanced', 'Mission Planner', 'standard', 0.4, Number.NaN);
  assert.equal(invalidConfidence.selectedModel, 'openai-gpt-6.3-astra');
  assert.equal(invalidConfidence.escalated, true);

  const invalidComplexity = selectModelForSpecialist('eco', 'Mission Planner', 'standard', Number.NaN, 0.9);
  assert.equal(invalidComplexity.selectedModel, 'openai-gpt-6.3-astra');
  assert.equal(invalidComplexity.escalated, true);
});


test('provider model probe classifies auth, missing-model and transient responses conservatively', () => {
  assert.equal(classifyProviderModelProbeStatus(200), 'model-verified');
  assert.equal(classifyProviderModelProbeStatus(401), 'credential-rejected');
  assert.equal(classifyProviderModelProbeStatus(403), 'credential-rejected');
  assert.equal(classifyProviderModelProbeStatus(404), 'model-unavailable');
  assert.equal(classifyProviderModelProbeStatus(429), 'configured-unverified');
  assert.equal(classifyProviderModelProbeStatus(503), 'configured-unverified');
});

test('Gemini probe sends the API key in a header and does not leak it in the URL', async () => {
  let requestedUrl = '';
  let sentKey = '';
  const state = await verifyGeminiModelAccess('gemini-test-probe', 'probe-key-unique-01', async (input, init) => {
    requestedUrl = String(input);
    sentKey = new Headers(init?.headers).get('x-goog-api-key') ?? '';
    return new Response(JSON.stringify({ name: 'models/gemini-test-probe', supportedGenerationMethods: ['generateContent'] }), { status: 200 });
  });
  assert.equal(state, 'model-verified');
  assert.equal(sentKey, 'probe-key-unique-01');
  assert.equal(requestedUrl.includes('probe-key-unique-01'), false);
  assert.equal(requestedUrl, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-test-probe');
});

test('OpenAI probe verifies the exact returned model identity and keeps credentials in headers', async () => {
  let requestedUrl = '';
  let sentKey = '';
  const state = await verifyOpenAiModelAccess('gpt-probe-model', 'openai-probe-key-unique-01', async (input, init) => {
    requestedUrl = String(input);
    sentKey = new Headers(init?.headers).get('authorization') ?? '';
    return new Response(JSON.stringify({ id: 'gpt-probe-model', object: 'model' }), { status: 200 });
  });
  assert.equal(state, 'model-verified');
  assert.equal(sentKey, 'Bearer openai-probe-key-unique-01');
  assert.equal(requestedUrl, 'https://api.openai.com/v1/models/gpt-probe-model');
  assert.equal(requestedUrl.includes('openai-probe-key-unique-01'), false);
});

test('provider probes reject successful HTTP responses with a mismatched or incomplete model identity', async () => {
  const openAiMismatch = await verifyOpenAiModelAccess('gpt-expected-model', 'openai-mismatch-key-01', async () =>
    new Response(JSON.stringify({ id: 'gpt-different-model' }), { status: 200 }));
  assert.equal(openAiMismatch, 'model-unavailable');

  const geminiMismatch = await verifyGeminiModelAccess('gemini-expected-model', 'gemini-mismatch-key-01', async () =>
    new Response(JSON.stringify({ name: 'models/gemini-different-model', supportedGenerationMethods: ['generateContent'] }), { status: 200 }));
  assert.equal(geminiMismatch, 'model-unavailable');

  const geminiNoGeneration = await verifyGeminiModelAccess('gemini-no-generation', 'gemini-no-generation-key-01', async () =>
    new Response(JSON.stringify({ name: 'models/gemini-no-generation', supportedGenerationMethods: ['embedContent'] }), { status: 200 }));
  assert.equal(geminiNoGeneration, 'model-unavailable');
});


test('provider probe caches are isolated by full credential fingerprint, not a shared key suffix', async () => {
  let calls = 0;
  const first = await verifyOpenAiModelAccess('gpt-cache-isolation-model', 'credential-A-same-suffix', async () => {
    calls += 1;
    return new Response(JSON.stringify({ id: 'gpt-cache-isolation-model' }), { status: 200 });
  });
  const second = await verifyOpenAiModelAccess('gpt-cache-isolation-model', 'credential-B-same-suffix', async () => {
    calls += 1;
    return new Response(JSON.stringify({ id: 'different-model' }), { status: 200 });
  });
  assert.equal(first, 'model-verified');
  assert.equal(second, 'model-unavailable');
  assert.equal(calls, 2);
});


test('catalogue-gated providers are excluded until exact model identity and capability are verified', async () => {
  const oldOpenAi = process.env.OPENAI_API_KEY;
  const oldGemini = process.env.GEMINI_API_KEY;
  const oldGroq = process.env.GROQ_API_KEY;
  const oldFetch = globalThis.fetch;
  try {
    process.env.OPENAI_API_KEY = 'openai-route-probe-unavailable-key';
    process.env.GEMINI_API_KEY = 'gemini-route-probe-unavailable-key';
    process.env.GROQ_API_KEY = 'groq-configured-route-key';
    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url.endsWith('/models/gpt-6.3-astra')) {
        return new Response(JSON.stringify({ id: 'different-openai-model' }), { status: 200 });
      }
      if (url.endsWith('/models/gemini-3.8-flash')) {
        return new Response(JSON.stringify({
          name: 'models/gemini-3.8-flash',
          supportedGenerationMethods: ['embedContent'],
        }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    };

    assert.equal(await isModelRouteEligible('openai-gpt-6.3-astra'), false);
    assert.equal(await isModelRouteEligible('gemini-3.8-flash'), false);
    // Groq now has an exact catalogue probe too; a 404/missing model must fail closed.
    assert.equal(await isModelRouteEligible('groq-llama-3.3-70b'), false);

    process.env.OPENAI_API_KEY = 'openai-route-probe-verified-key';
    process.env.GEMINI_API_KEY = 'gemini-route-probe-verified-key';
    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url.endsWith('/models/gpt-6.3-astra')) {
        return new Response(JSON.stringify({ id: 'gpt-6.3-astra' }), { status: 200 });
      }
      if (url.endsWith('/models/gemini-3.8-flash')) {
        return new Response(JSON.stringify({
          name: 'models/gemini-3.8-flash',
          supportedGenerationMethods: ['generateContent'],
        }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    };
    assert.equal(await isModelRouteEligible('openai-gpt-6.3-astra'), true);
    assert.equal(await isModelRouteEligible('gemini-3.8-flash'), true);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldOpenAi === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldOpenAi;
    if (oldGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = oldGemini;
    if (oldGroq === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = oldGroq;
  }
});


test('dual-model ensemble settles primary and verifier usage in one shared workflow budget', async () => {
  const budget = new AgentWorkflowBudget({
    maxTotalTokens: 50_000,
    maxToolCalls: 20,
    maxCostUsd: 0.01,
  });
  const result = await runAgentEnsemble({
    role: 'Propulsion Physicist',
    prompt: 'Summarize the distinction between a hypothesis and an experimentally verified result.',
    primaryModel: 'local-echo',
    verifierModel: 'local-echo',
    workflowBudget: budget,
  });
  const snapshot = budget.snapshot();
  assert.equal(result.primary.modelId, 'local-echo');
  assert.equal(result.verifier.modelId, 'local-echo');
  assert.ok(snapshot.committed.totalTokens > 0);
  assert.equal(snapshot.committed.toolCalls, 0);
  assert.equal(snapshot.committed.costUsd, 0);
  assert.equal(snapshot.activeReservations, 0);
  assert.equal(snapshot.exhausted, false);
});

test('dual-model ensemble halts before verification when primary exceeds its reservation', async () => {
  const budget = new AgentWorkflowBudget({
    maxTotalTokens: 20,
    maxToolCalls: 20,
    maxCostUsd: 0.01,
  });
  await assert.rejects(
    runAgentEnsemble({
      role: 'Propulsion Physicist',
      prompt: 'A deliberately long prompt '.repeat(40),
      primaryModel: 'local-echo',
      verifierModel: 'local-echo',
      workflowBudget: budget,
    }),
    /exceeded its reserved workflow budget/,
  );
  const snapshot = budget.snapshot();
  assert.ok(snapshot.committed.totalTokens > snapshot.limits.maxTotalTokens);
  assert.equal(snapshot.activeReservations, 0);
});


test('Anthropic catalogue probe verifies exact model identity with provider-specific auth headers', async () => {
  let observedUrl = '';
  let observedHeaders: HeadersInit | undefined;
  const state = await verifyProviderModelAccess(
    'Anthropic',
    'claude-test-verified',
    'anthropic-secret-test',
    async (input, init) => {
      observedUrl = String(input);
      observedHeaders = init?.headers;
      return new Response(JSON.stringify({
        data: [{ id: 'claude-test-verified', type: 'model' }],
        has_more: false,
      }), { status: 200 });
    },
  );
  const headers = new Headers(observedHeaders);
  assert.equal(state, 'model-verified');
  assert.equal(observedUrl, 'https://api.anthropic.com/v1/models?limit=100');
  assert.equal(headers.get('x-api-key'), 'anthropic-secret-test');
  assert.equal(headers.get('anthropic-version'), '2023-06-01');
  assert.equal(headers.get('authorization'), null);
});

test('provider catalogue probes reject mismatched model IDs and missing chat capability', async () => {
  const mismatch = await verifyProviderModelAccess(
    'Groq',
    'groq-test-model',
    'groq-secret-test',
    async () => new Response(JSON.stringify({
      data: [{ id: 'different-groq-model', object: 'model' }],
    }), { status: 200 }),
  );
  const missingChat = await verifyProviderModelAccess(
    'Mistral',
    'mistral-test-model',
    'mistral-secret-test',
    async () => new Response(JSON.stringify({
      data: [{
        id: 'mistral-test-model',
        capabilities: { completion_chat: false, completion_fim: true },
      }],
    }), { status: 200 }),
  );
  assert.equal(mismatch, 'model-unavailable');
  assert.equal(missingChat, 'model-unavailable');
});

test('provider catalogue probe requires a valid collection and Cohere chat capability', async () => {
  const malformed = await verifyProviderModelAccess(
    'DeepSeek',
    'deepseek-test-model',
    'deepseek-secret-test',
    async () => new Response(JSON.stringify({ items: [] }), { status: 200 }),
  );
  const cohere = await verifyProviderModelAccess(
    'Cohere',
    'cohere-test-model',
    'cohere-secret-test',
    async () => new Response(JSON.stringify({
      models: [{ name: 'cohere-test-model', endpoints: ['chat', 'embed'] }],
    }), { status: 200 }),
  );
  assert.equal(malformed, 'configured-unverified');
  assert.equal(cohere, 'model-verified');
});


test('Groq model routes require exact catalogue visibility before inference', async () => {
  const oldKey = process.env.GROQ_API_KEY;
  const oldFetch = globalThis.fetch;
  process.env.GROQ_API_KEY = 'groq-route-probe-secret';
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({
      data: [{ id: 'llama-3.3-70b-versatile', object: 'model' }],
    }), { status: 200 });
    assert.equal(await isModelRouteEligible('groq-llama-3.3-70b'), true);
    assert.equal(await isModelRouteEligible('groq-deepseek-r1'), false);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = oldKey;
  }
});


test('Ollama model probe requires exact model metadata and rejects malformed or missing models', async () => {
  let requestedUrl = '';
  const exact = await verifyOllamaModelAccess('http://127.0.0.1:11434', 'llama3:latest', async (input) => {
    requestedUrl = String(input);
    return new Response(JSON.stringify({ id: 'llama3:latest', object: 'model' }), { status: 200 });
  });
  assert.equal(exact, 'model-verified');
  assert.equal(requestedUrl, 'http://127.0.0.1:11434/v1/models/llama3%3Alatest');

  const mismatch = await verifyOllamaModelAccess('http://127.0.0.1:11435', 'llama3', async () =>
    new Response(JSON.stringify({ id: 'another-model' }), { status: 200 }));
  assert.equal(mismatch, 'model-unavailable');

  const missing = await verifyOllamaModelAccess('http://127.0.0.1:11436', 'llama3', async () =>
    new Response(JSON.stringify({ error: 'model not found' }), { status: 404 }));
  assert.equal(missing, 'model-unavailable');

  const malformed = await verifyOllamaModelAccess('not-a-url', 'llama3', async () => {
    throw new Error('must not be called');
  });
  assert.equal(malformed, 'configured-unverified');
});

test('Ollama routes remain ineligible until the configured local model is verified', async () => {
  const oldUrl = process.env.OLLAMA_URL;
  const oldModel = process.env.OLLAMA_MODEL;
  const oldFetch = globalThis.fetch;
  process.env.OLLAMA_URL = 'http://127.0.0.1:11437';
  process.env.OLLAMA_MODEL = 'llama3:latest';
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ id: 'wrong-model' }), { status: 200 });
    assert.equal(await isModelRouteEligible('ollama-local'), false);

    process.env.OLLAMA_URL = 'http://127.0.0.1:11438';
    globalThis.fetch = async () => new Response(JSON.stringify({ id: 'llama3:latest' }), { status: 200 });
    assert.equal(await isModelRouteEligible('ollama-local'), true);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldUrl === undefined) delete process.env.OLLAMA_URL;
    else process.env.OLLAMA_URL = oldUrl;
    if (oldModel === undefined) delete process.env.OLLAMA_MODEL;
    else process.env.OLLAMA_MODEL = oldModel;
  }
});

test('Mistral catalogue probe accepts a documented alias only when chat capability is present', async () => {
  const state = await verifyProviderModelAccess(
    'Mistral',
    'mistral-large-latest',
    'mistral-alias-secret',
    async () => new Response(JSON.stringify({
      data: [{
        id: 'mistral-large-2026-12',
        aliases: ['mistral-large-latest'],
        capabilities: { completion_chat: true },
      }],
    }), { status: 200 }),
  );
  assert.equal(state, 'model-verified');
});
