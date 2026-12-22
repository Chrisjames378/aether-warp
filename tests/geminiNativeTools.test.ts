import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGeminiInteractionRequest,
  callGeminiInteraction,
  type GeminiInteractionsClient,
  type GeminiInteractionRequest,
} from '../server/geminiInteractions';
import type { NativeAgentToolBundle } from '../server/nativeAgentTools';

const nativeTools: NativeAgentToolBundle = {
  tools: [{
    type: 'function',
    name: 'spacecraft_sizing',
    description: 'Run conceptual spacecraft sizing.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
      additionalProperties: false,
    },
    strict: true,
  }],
  execute: async (name) => {
    if (name !== 'spacecraft_sizing') throw new Error('unauthorized tool');
    return { evidenceClass: 'derived', massKg: 42_800 };
  },
  maxCalls: 3,
  maxRounds: 2,
  timeoutMs: 5_000,
};

function fakeClient(responses: unknown[]) {
  const requests: GeminiInteractionRequest[] = [];
  const client: GeminiInteractionsClient = {
    interactions: {
      create: async (request) => {
        requests.push(request);
        const response = responses.shift();
        if (response === undefined) throw new Error('Unexpected extra interaction.');
        return response;
      },
    },
  };
  return { client, requests };
}

test('Gemini request includes role-scoped native tools and remains stateless', () => {
  const request = buildGeminiInteractionRequest({
    modelId: 'gemini-4-carbon',
    providerModelId: 'gemini-4-carbon',
    prompt: 'Review this conceptual engineering design.',
    systemInstruction: 'You are Naval CAD.',
    nativeTools,
  });
  assert.equal(request.store, false);
  assert.ok(request.tools?.some((tool) => tool.type === 'function' && tool.name === 'spacecraft_sizing'));
});

test('Gemini Interactions executes function call and submits stateless function_result step', async () => {
  const { client, requests } = fakeClient([
    {
      id: 'interaction-1',
      steps: [{
        type: 'function_call',
        id: 'call_sizing_1',
        name: 'spacecraft_sizing',
        arguments: {},
      }],
      usage: { total_input_tokens: 200, total_output_tokens: 20, total_cached_tokens: 10 },
    },
    {
      id: 'interaction-2',
      output_text: 'The conceptual mass estimate is 42,800 kg; this is not a qualified design.',
      steps: [{
        type: 'model_output',
        content: [{
          type: 'text',
          text: 'The conceptual mass estimate is 42,800 kg; this is not a qualified design.',
        }],
      }],
      usage: { total_input_tokens: 300, total_output_tokens: 45, total_cached_tokens: 25 },
    },
  ]);

  const result = await callGeminiInteraction({
    apiKey: 'test-key',
    modelId: 'gemini-4-carbon',
    providerModelId: 'gemini-4-carbon',
    prompt: 'Estimate the vessel mass using the local engineering tool.',
    systemInstruction: 'You are Naval CAD. Use the provided tool.',
    nativeTools,
  }, undefined, client);

  assert.equal(requests.length, 2);
  assert.equal(requests[0].store, false);
  assert.equal(requests[1].store, false);
  assert.deepEqual(result.toolCallsExecuted, ['spacecraft_sizing']);
  assert.equal(result.inputTokens, 500);
  assert.equal(result.outputTokens, 65);
  assert.match(result.text, /not a qualified design/i);

  const secondInput = requests[1].input as Array<Record<string, unknown>>;
  const functionResult = secondInput.find((step) => step.type === 'function_result');
  assert.ok(functionResult);
  assert.equal(functionResult?.call_id, 'call_sizing_1');
  assert.equal(functionResult?.name, 'spacecraft_sizing');
  assert.match(JSON.stringify(functionResult?.result), /derived/);
});

test('Gemini does not execute a function call without an application dispatcher', async () => {
  const { client } = fakeClient([{
    id: 'interaction-1',
    steps: [{
      type: 'function_call',
      id: 'call_1',
      name: 'spacecraft_sizing',
      arguments: {},
    }],
  }]);
  await assert.rejects(
    callGeminiInteraction({
      apiKey: 'test-key',
      modelId: 'gemini-4-carbon',
      providerModelId: 'gemini-4-carbon',
      prompt: 'Estimate mass.',
      systemInstruction: 'Use a tool.',
    }, undefined, client),
    /no application tool dispatcher/i,
  );
});

test('Gemini streaming fails closed when native tools are supplied instead of silently skipping tool calls', async () => {
  let providerCalls = 0;
  const client: GeminiInteractionsClient = {
    interactions: {
      create: async () => {
        providerCalls += 1;
        return (async function* () {
          yield { event_type: 'interaction.completed' };
        })();
      },
    },
  };

  await assert.rejects(
    callGeminiInteraction({
      apiKey: 'test-key',
      modelId: 'gemini-4-carbon',
      providerModelId: 'gemini-4-carbon',
      prompt: 'Use the spacecraft sizing tool.',
      systemInstruction: 'Use tools.',
      nativeTools,
    }, () => undefined, client),
    /Native agent tools currently require the non-streaming Gemini Interactions execution path/,
  );
  assert.equal(providerCalls, 0);
});
