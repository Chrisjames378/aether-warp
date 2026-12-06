import test from 'node:test';
import assert from 'node:assert/strict';
import { resetPayPalAccessTokenCache, verifyPayPalWebhook } from '../server/paypalWebhook.ts';

const headers = {
  transmissionId: 'transmission-id',
  transmissionTime: '2026-12-01T12:00:00Z',
  transmissionSignature: 'signature',
  certUrl: 'https://api.paypal.com/cert',
  authAlgorithm: 'SHA256withRSA',
};
const config = {
  clientId: 'client-id',
  clientSecret: 'client-secret',
  webhookId: 'webhook-id',
  apiBaseUrl: 'https://api-m.sandbox.paypal.com',
};

test('PayPal verification fails closed when credentials or headers are missing', async () => {
  assert.equal(await verifyPayPalWebhook(headers, {}, {}), false);
  assert.equal(await verifyPayPalWebhook({ ...headers, certUrl: '' }, {}, config), false);
});

test('PayPal verification obtains OAuth token and delegates signature validation to PayPal', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.endsWith('/v1/oauth2/token')) {
      return new Response(JSON.stringify({ access_token: 'access-token' }), { status: 200 });
    }
    return new Response(JSON.stringify({ verification_status: 'SUCCESS' }), { status: 200 });
  }) as typeof fetch;

  assert.equal(await verifyPayPalWebhook(headers, { event_type: 'BILLING.SUBSCRIPTION.ACTIVATED' }, config, fetcher), true);
  assert.equal(calls.length, 2);
  assert.match(calls[0].url, /oauth2\/token$/);
  assert.match(calls[1].url, /verify-webhook-signature$/);
  const body = JSON.parse(String(calls[1].init?.body));
  assert.equal(body.webhook_id, 'webhook-id');
  assert.equal(body.transmission_sig, headers.transmissionSignature);
  assert.equal(body.webhook_event.event_type, 'BILLING.SUBSCRIPTION.ACTIVATED');
});

test('PayPal verification rejects non-success responses and refuses untrusted API hosts', async () => {
  const rejectedFetcher = (async () => new Response(JSON.stringify({ verification_status: 'FAILURE' }), { status: 200 })) as typeof fetch;
  assert.equal(await verifyPayPalWebhook(headers, {}, config, rejectedFetcher), false);
  assert.equal(await verifyPayPalWebhook(headers, {}, { ...config, apiBaseUrl: 'https://attacker.example' }, rejectedFetcher), false);
});

test('PayPal OAuth access tokens are reused across webhook verification calls', async () => {
  resetPayPalAccessTokenCache();
  let tokenRequests = 0;
  let verificationRequests = 0;
  const fetcher = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/v1/oauth2/token')) {
      tokenRequests += 1;
      return new Response(JSON.stringify({ access_token: 'cached-token', expires_in: 3600 }), { status: 200 });
    }
    verificationRequests += 1;
    return new Response(JSON.stringify({ verification_status: 'SUCCESS' }), { status: 200 });
  }) as typeof fetch;

  assert.equal(await verifyPayPalWebhook(headers, {}, config, fetcher), true);
  assert.equal(await verifyPayPalWebhook({ ...headers, transmissionId: 'second-id' }, {}, config, fetcher), true);
  assert.equal(tokenRequests, 1);
  assert.equal(verificationRequests, 2);
  resetPayPalAccessTokenCache();
});
