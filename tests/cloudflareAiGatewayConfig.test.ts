import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAiGatewayConfig } from '../server/cloudflareAiGatewayConfig';

const valid = {
  enabled: 'true',
  accountId: 'be2e4e2839fd6468826697924d025767',
  gatewayId: 'aether-warp-core',
  token: 'x'.repeat(48),
  baseUrl: 'https://gateway.example.net/v1/account/gateway',
};

test('gateway remains disabled unless the explicit enable flag is true', () => {
  const result = resolveAiGatewayConfig({ ...valid, enabled: 'false' });
  assert.equal(result.status.state, 'disabled');
  assert.equal(result.config, null);
});

test('enabled gateway with missing settings is not configured', () => {
  const result = resolveAiGatewayConfig({ enabled: 'true', gatewayId: 'aether-warp-core' });
  assert.equal(result.status.state, 'missing-config');
  assert.equal(result.config, null);
});

test('valid server-only settings become ready to probe, not healthy', () => {
  const result = resolveAiGatewayConfig(valid);
  assert.equal(result.status.state, 'ready-to-probe');
  assert.equal(result.status.configured, true);
  assert.equal(result.config?.gatewayId, 'aether-warp-core');
  assert.match(result.status.detail, /not been verified/i);
});

test('status output never contains the bearer token or account identifier', () => {
  const result = resolveAiGatewayConfig(valid);
  const serialized = JSON.stringify(result.status);
  assert.doesNotMatch(serialized, new RegExp(valid.token));
  assert.doesNotMatch(serialized, new RegExp(valid.accountId));
});

test('invalid account identifiers, gateway IDs and short tokens are rejected', () => {
  assert.equal(resolveAiGatewayConfig({ ...valid, accountId: 'not-an-account' }).status.state, 'invalid-config');
  assert.equal(resolveAiGatewayConfig({ ...valid, gatewayId: '../other' }).status.state, 'invalid-config');
  assert.equal(resolveAiGatewayConfig({ ...valid, token: 'short' }).status.state, 'invalid-config');
});

test('non-HTTPS, credential-bearing and query-bearing base URLs are rejected', () => {
  for (const baseUrl of [
    'http://gateway.example.net/v1',
    'https://user:password@gateway.example.net/v1',
    'https://gateway.example.net/v1?token=leak',
    'https://gateway.example.net/v1#fragment',
    'not a URL',
  ]) {
    assert.equal(resolveAiGatewayConfig({ ...valid, baseUrl }).status.state, 'invalid-config');
  }
});

test('whitespace around secrets and identifiers is rejected instead of normalized', () => {
  assert.equal(resolveAiGatewayConfig({ ...valid, token: ` ${valid.token}` }).status.state, 'invalid-config');
  assert.equal(resolveAiGatewayConfig({ ...valid, accountId: ` ${valid.accountId}` }).status.state, 'invalid-config');
});

test('trailing slash is normalized without changing the configured origin or path', () => {
  const result = resolveAiGatewayConfig({ ...valid, baseUrl: `${valid.baseUrl}/` });
  assert.equal(result.config?.baseUrl, valid.baseUrl);
});
