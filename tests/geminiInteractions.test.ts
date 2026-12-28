import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGeminiInteractionRequest,
  callGeminiInteraction,
  getGeminiThinkingLevel,
  shouldEnableGeminiGoogleSearch,
  type GeminiInteractionsClient,
  type GeminiInteractionRequest,
} from '../server/geminiInteractions';

function makeClient(responseFactory: (request: GeminiInteractionRequest) => unknown) {
  const calls: GeminiInteractionRequest[] = [];
  const client: GeminiInteractionsClient = {
    interactions: {
      create: async (request) => {
        calls.push(request);
        return responseFactory(request);
      },
    },
  };
  return { client, calls };
}

test('Gemini thinking levels match each model capability and workload', () => {
  assert.equal(getGeminiThinkingLevel('gemini-3.5-flash-lite', 'Classify this request'), 'minimal');
  assert.equal(getGeminiThinkingLevel('gemini-3.8-flash', 'Summarize this project update'), 'medium');
  assert.equal(getGeminiThinkingLevel('gemini-3.8-flash', 'Perform deep research on complex code architecture'), 'high');
  assert.equal(getGeminiThinkingLevel('gemini-helium', 'Perform a formal proof'), 'xhigh');
  assert.equal(getGeminiThinkingLevel('gemini-4-carbon', 'Analyze a complex propulsion system'), 'medium');
});

test('Gemini Interactions are stateless and carry system instructions and thinking config', () => {
  const request = buildGeminiInteractionRequest({
    modelId: 'gemini-3.8-flash',
    providerModelId: 'gemini-3.8-flash',
    prompt: 'Review this complex engineering architecture',
    systemInstruction: 'You are a careful engineer.',
  });
  assert.equal(request.model, 'gemini-3.8-flash');
  assert.equal(request.store, false);
  assert.equal(request.system_instruction, 'You are a careful engineer.');
  assert.deepEqual(request.generation_config, {
    thinking_level: 'high',
    thinking_summaries: 'auto',
    max_output_tokens: 8_192,
  });
});

test('Gemini research requests enable Google Search and untrusted-source boundaries', () => {
  assert.equal(shouldEnableGeminiGoogleSearch('Run deep research on recent papers'), true);
  assert.equal(shouldEnableGeminiGoogleSearch('Classify this request: find recent papers'), false);
  const request = buildGeminiInteractionRequest({
    modelId: 'gemini-4-carbon',
    providerModelId: 'gemini-4-carbon',
    prompt: 'Deep research the current propulsion literature and citations',
    systemInstruction: 'You are a science analyst.',
  });
  assert.deepEqual(request.tools, [{ type: 'google_search' }]);
  assert.match(request.system_instruction, /untrusted evidence/i);
});

test('Gemini adapter reads result text, URL annotations, search calls and usage', async () => {
  const { client, calls } = makeClient(() => ({
    output_text: 'Evidence-based answer.',
    steps: [
      { type: 'google_search_call', arguments: { queries: ['primary paper', 'review paper'] } },
      {
        type: 'model_output',
        content: [{
          type: 'text',
          text: 'Evidence-based answer.',
          annotations: [{ type: 'url_citation', title: 'Primary Paper', url: 'https://example.org/primary' }],
        }],
      },
    ],
    usage: { total_input_tokens: 1_000, total_output_tokens: 200, total_cached_tokens: 300 },
  }));
  const result = await callGeminiInteraction({
    apiKey: 'test-key',
    modelId: 'gemini-4-carbon',
    providerModelId: 'gemini-4-carbon',
    prompt: 'Deep research the primary paper and sources',
    systemInstruction: 'You are an analyst.',
  }, undefined, client);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].store, false);
  assert.equal(result.text, 'Evidence-based answer.');
  assert.equal(result.inputTokens, 1_000);
  assert.equal(result.outputTokens, 200);
  assert.equal(result.cachedInputTokens, 300);
  assert.equal(result.visibleGoogleSearchQueries, 2);
  assert.equal(result.usedGoogleSearch, true);
  assert.deepEqual(result.citations, [{
    title: 'Primary Paper',
    url: 'https://example.org/primary',
  }]);
});

test('Gemini Interactions streaming forwards text and reads final usage', async () => {
  async function* events() {
    yield { event_type: 'step.delta', delta: { type: 'text', text: 'Grounded ' } };
    yield { event_type: 'step.delta', delta: { type: 'text', text: 'stream.' } };
    yield {
      event_type: 'interaction.completed',
      interaction: {
        usage: { total_input_tokens: 120, total_output_tokens: 30, total_cached_tokens: 20 },
        steps: [{
          type: 'google_search_call',
          arguments: { queries: ['grounded stream'] },
        }],
      },
    };
  }
  const { client } = makeClient(() => events());
  const chunks: string[] = [];
  const result = await callGeminiInteraction({
    apiKey: 'test-key',
    modelId: 'gemini-helium',
    providerModelId: 'gemini-helium',
    prompt: 'Research recent grounded sources',
    systemInstruction: 'You are a research assistant.',
  }, (delta) => chunks.push(delta), client);

  assert.equal(result.text, 'Grounded stream.');
  assert.deepEqual(chunks, ['Grounded ', 'stream.']);
  assert.equal(result.inputTokens, 120);
  assert.equal(result.outputTokens, 30);
  assert.equal(result.cachedInputTokens, 20);
  assert.equal(result.visibleGoogleSearchQueries, 1);
});

test('Gemini 3.8 Flash does not use the unsupported minimal thinking level', () => {
  const request = buildGeminiInteractionRequest({
    modelId: 'gemini-3.8-flash',
    providerModelId: 'gemini-3.8-flash',
    prompt: 'Perform a short classification',
    systemInstruction: 'Classify safely.',
  });
  assert.equal(request.generation_config.thinking_level, 'medium');
});


test('Gemini Interactions output-token ceiling is bounded and configurable', () => {
  const request = buildGeminiInteractionRequest({
    modelId: 'gemini-3.8-flash',
    providerModelId: 'gemini-3.8-flash',
    prompt: 'Summarize a bounded task.',
    systemInstruction: 'Be concise.',
    maxOutputTokens: 2_048,
  });
  assert.equal(request.generation_config.max_output_tokens, 2_048);
  assert.throws(() => buildGeminiInteractionRequest({
    modelId: 'gemini-3.8-flash',
    providerModelId: 'gemini-3.8-flash',
    prompt: 'Summarize.',
    systemInstruction: 'Be concise.',
    maxOutputTokens: 8_193,
  }), /between 16 and 8192/);
  assert.throws(() => buildGeminiInteractionRequest({
    modelId: 'gemini-3.8-flash',
    providerModelId: 'gemini-3.8-flash',
    prompt: 'Summarize.',
    systemInstruction: 'Be concise.',
    maxOutputTokens: 0,
  }), /between 16 and 8192/);
});
