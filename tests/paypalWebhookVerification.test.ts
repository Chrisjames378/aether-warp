import assert from 'node:assert/strict';
import testCase from 'node:test';
import { verifyPayPalWebhookSignature } from '../server/paypalWebhookVerification';

const headers = {
  authAlgo: 'SHA256withRSA',
  certUrl: 'https://api-m.paypal.com/v1/notifications/certs/CERT-123',
  transmissionId: 'transmission-123',
  transmissionSignature: 'signature-value',
  transmissionTime: '2026-12-27T00:00:00Z',
};
const config = {
  clientId: 'client-id',
  clientSecret: 'client-secret',
  webhookId: 'WEBHOOK123',
  environment: 'sandbox',
};
const event = { id: 'event-123', event_type: 'BILLING.SUBSCRIPTION.ACTIVATED' };

function response(payload: unknown, ok = true): Response {
  return new Response(JSON.stringify(payload), {
    status: ok ? 200 : 503,
    headers: { 'Content-Type': 'application/json' },
  });
}

testCase('fails closed when PayPal verification credentials are incomplete', async () => {
  const result = await verifyPayPalWebhookSignature(headers, event, { ...config, webhookId: '' }, async () => {
    throw new Error('fetch must not run');
  });
  assert.deepEqual(result, { verified: false, reason: 'not-configured' });
});

testCase('requires all PayPal transmission headers', async () => {
  const result = await verifyPayPalWebhookSignature({ ...headers, transmissionId: '' }, event, config);
  assert.deepEqual(result, { verified: false, reason: 'missing-headers' });
});

testCase('obtains OAuth token and accepts only PayPal SUCCESS verification', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    return url.endsWith('/v1/oauth2/token')
      ? response({ access_token: 'access-token-long-enough' })
      : response({ verification_status: 'SUCCESS' });
  };
  const result = await verifyPayPalWebhookSignature(headers, event, config, fakeFetch);
  assert.deepEqual(result, { verified: true });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://api-m.sandbox.paypal.com/v1/oauth2/token');
  assert.equal(calls[1].url, 'https://api-m.sandbox.paypal.com/v1/notifications/verify-webhook-signature');
  const payload = JSON.parse(String(calls[1].init?.body));
  assert.equal(payload.webhook_id, config.webhookId);
  assert.deepEqual(payload.webhook_event, event);
});

testCase('rejects invalid signatures and provider errors', async () => {
  let call = 0;
  const invalidFetch: typeof fetch = async () => {
    call += 1;
    return call === 1 ? response({ access_token: 'access-token-long-enough' }) : response({ verification_status: 'FAILURE' });
  };
  assert.deepEqual(await verifyPayPalWebhookSignature(headers, event, config, invalidFetch), {
    verified: false, reason: 'invalid-signature',
  });

  const failingFetch: typeof fetch = async () => response({ error: 'unavailable' }, false);
  assert.deepEqual(await verifyPayPalWebhookSignature(headers, event, config, failingFetch), {
    verified: false, reason: 'provider-error',
  });
});
