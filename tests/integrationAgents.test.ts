import test from 'node:test';
import assert from 'node:assert/strict';
import { INTEGRATION_AGENT_CATALOG, buildIntegrationAgentStatuses } from '../server/integrationAgents';

test('integration agent catalogue contains all 15 requested provider roles exactly once', () => {
  assert.equal(INTEGRATION_AGENT_CATALOG.length, 15);
  assert.equal(new Set(INTEGRATION_AGENT_CATALOG.map((agent) => agent.id)).size, 15);
  assert.deepEqual(
    INTEGRATION_AGENT_CATALOG.map((agent) => agent.provider),
    ['Canva', 'Figma', 'Railway', 'Netlify', 'Vercel', 'Render', 'Neon', 'PostHog', 'TinyFish', 'Notion', 'Cloudflare', 'DNS Inspector', 'Supabase', 'GitHub', 'Supermetrics Marketing Agent'],
  );
});

test('every integration agent has a defined capability and explicit approval boundary', () => {
  for (const agent of INTEGRATION_AGENT_CATALOG) {
    assert.ok(agent.agentRole.trim().length > 0);
    assert.ok(agent.capability.trim().length > 0);
    assert.ok(agent.capabilities.length >= 2);
    assert.ok(agent.approvalBoundary.trim().length > 0);
  }
});

test('ChatGPT connector availability is never represented as an app runtime integration', () => {
  const items = buildIntegrationAgentStatuses('2026-12-25T10:00:00.000Z');
  assert.equal(items.length, 15);
  for (const item of items.filter((candidate) => candidate.id !== 'integration_agent_cloudflare')) {
    assert.equal(item.runtimeIntegrated, false);
    assert.equal(item.healthState, 'disabled');
    assert.equal(item.configured, false);
    assert.equal(item.connectionScope, 'ChatGPT connector session only');
  }
});

test('Cloudflare Gateway status reflects only explicit app-side configuration and enablement', () => {
  const items = buildIntegrationAgentStatuses('2026-12-25T10:00:00.000Z', {
    configured: true,
    enabled: false,
    state: 'configured-disabled',
    detail: 'Gateway token is not enabled for app routing.',
  });
  const cloudflare = items.find((item) => item.id === 'integration_agent_cloudflare');
  assert.ok(cloudflare);
  assert.equal(cloudflare.configured, true);
  assert.equal(cloudflare.runtimeIntegrated, false);
  assert.equal(cloudflare.healthState, 'disabled');
  assert.match(cloudflare.detail, /not enabled/i);
});

test('integration status output contains no credentials or provider secrets', () => {
  const serialized = JSON.stringify(buildIntegrationAgentStatuses('2026-12-25T10:00:00.000Z'));
  assert.doesNotMatch(serialized, /api[_-]?key|bearer\s|password|secret\s*[:=]|connection[_-]?string/i);
});

test('enabled Cloudflare Gateway reports its app-side scope rather than a ChatGPT connector session', () => {
  const items = buildIntegrationAgentStatuses('2026-12-26T00:00:00.000Z', {
    configured: true,
    enabled: true,
    state: 'configured-unverified',
    detail: 'Gateway configuration is present; live provider verification has not run.',
  });
  const cloudflare = items.find((item) => item.id === 'integration_agent_cloudflare');
  assert.ok(cloudflare);
  assert.equal(cloudflare.runtimeIntegrated, true);
  assert.equal(cloudflare.connectionScope, 'Aether Warp server-side Cloudflare AI Gateway configuration');
  assert.equal(cloudflare.healthState, 'configured-unverified');
  assert.equal(cloudflare.verification, 'not-run');
});
