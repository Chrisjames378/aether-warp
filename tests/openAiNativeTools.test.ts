import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOpenAiResponsesPayload,
  callOpenAiResponses,
} from '../server/openAiResponses';
import type { NativeAgentToolBundle } from '../server/nativeAgentTools';

const nativeTools: NativeAgentToolBundle = {
  tools: [{
    type: 'function',
    name: 'physics_solver',
    description: 'Run deterministic physics simulation.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
      additionalProperties: false,
    },
    strict: true,
  }],
  execute: async (name) => {
    if (name !== 'physics_solver') throw new Error('unauthorized tool');
    return { evidenceClass: 'simulated', temperatureK: 1200 };
  },
  maxCalls: 3,
  maxRounds: 2,
  timeoutMs: 5_000,
};

test('Responses payload merges research search and role-scoped function tools', () => {
  const payload = buildOpenAiResponsesPayload({
    modelId: 'openai-gpt-6.3-astra',
    providerModelId: 'gpt-6.3-astra',
    prompt: 'Run deep research and calculate the current simulation values.',
    systemInstruction: 'You are the propulsion specialist.',
    nativeTools,
  });
  const tools = payload.tools as Array<{ type: string; name?: string }>;
  assert.ok(tools.some((tool) => tool.type === 'web_search'));
  assert.ok(tools.some((tool) => tool.type === 'function' && tool.name === 'physics_solver'));
  assert.equal(payload.tool_choice, 'auto');
});

test('Responses API executes a validated native tool and feeds result back to model', async () => {
  const requestBodies: Array<Record<string, unknown>> = [];
  let callCount = 0;
  const fetcher: typeof fetch = async (_input, init) => {
    callCount += 1;
    requestBodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    if (callCount === 1) {
      return new Response(JSON.stringify({
        output: [{
          type: 'function_call',
          call_id: 'call_physics_1',
          name: 'physics_solver',
          arguments: '{}',
        }],
        usage: { input_tokens: 200, output_tokens: 15, input_tokens_details: { cached_tokens: 20 } },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({
      output_text: 'The simulated result is 1200 K; this is not verified physical performance.',
      usage: { input_tokens: 250, output_tokens: 40, input_tokens_details: { cached_tokens: 60 } },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  const result = await callOpenAiResponses({
    modelId: 'openai-gpt-6.3-astra',
    providerModelId: 'gpt-6.3-astra',
    apiKey: 'test-key',
    prompt: 'Calculate the active simulation envelope.',
    systemInstruction: 'Use native tools and label evidence carefully.',
    nativeTools,
  }, undefined, fetcher);

  assert.equal(callCount, 2);
  assert.match(result.text, /not verified physical performance/i);
  assert.deepEqual(result.toolCallsExecuted, ['physics_solver']);
  assert.equal(result.inputTokens, 450);
  assert.equal(result.outputTokens, 55);

  const secondInput = requestBodies[1].input as Array<Record<string, unknown>>;
  assert.ok(secondInput.some((item) => item.type === 'function_call_output'));
  const toolOutput = secondInput.find((item) => item.type === 'function_call_output');
  assert.equal(toolOutput?.call_id, 'call_physics_1');
  assert.match(String(toolOutput?.output), /simulated/);
});

test('Responses API rejects function-call loops when no executor is supplied', async () => {
  const fetcher: typeof fetch = async () =>
    new Response(JSON.stringify({
      output: [{
        type: 'function_call',
        call_id: 'call_1',
        name: 'physics_solver',
        arguments: '{}',
      }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });

  await assert.rejects(
    callOpenAiResponses({
      modelId: 'openai-gpt-6.3-astra',
      providerModelId: 'gpt-6.3-astra',
      apiKey: 'test-key',
      prompt: 'Solve the problem.',
      systemInstruction: 'Use tools.',
    }, undefined, fetcher),
    /no application tool dispatcher/i,
  );
});

test('OpenAI streaming fails closed when native tools are supplied', async () => {
  let providerCalls = 0;
  const fetcher: typeof fetch = async () => {
    providerCalls += 1;
    return new Response('unexpected provider request', { status: 200 });
  };

  await assert.rejects(
    callOpenAiResponses({
      modelId: 'openai-gpt-6.3-astra',
      providerModelId: 'gpt-6.3-astra',
      apiKey: 'test-key',
      prompt: 'Use the physics solver.',
      systemInstruction: 'Use tools.',
      nativeTools,
    }, () => undefined, fetcher),
    /Native agent tools currently require the non-streaming Responses execution path/,
  );
  assert.equal(providerCalls, 0);
});
