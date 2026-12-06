import test from 'node:test';
import assert from 'node:assert/strict';
import { createPayPalSubscription, resetPayPalSubscriptionTokenCache } from '../server/paypalSubscriptions.ts';

const config = {
  clientId: 'sandbox-client',
  clientSecret: 'sandbox-secret',
  apiBaseUrl: 'https://api-m.sandbox.paypal.com',
  appUrl: 'https://aether.example',
  planIds: { commander: 'P-PLAN-COMMANDER' },
};

test('creates a subscription with a server-selected plan, account reference and idempotency key', async () => {
  resetPayPalSubscriptionTokenCache();
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.endsWith('/v1/oauth2/token')) {
      return new Response(JSON.stringify({ access_token: 'sandbox-token', expires_in: 3600 }), { status: 200 });
    }
    return new Response(JSON.stringify({
      id: 'I-SUBSCRIPTION-123',
      status: 'APPROVAL_PENDING',
      links: [{ rel: 'approve', href: 'https://www.sandbox.paypal.com/webapps/billing/subscriptions?ba=123' }],
    }), { status: 201 });
  }) as typeof fetch;

  const result = await createPayPalSubscription('commander', 'acct_123', 'request_123', config, fetcher);
  assert.equal(result.id, 'I-SUBSCRIPTION-123');
  assert.equal(result.status, 'APPROVAL_PENDING');
  assert.match(result.approvalUrl, /^https:\/\/www\.sandbox\.paypal\.com\//);
  const request = calls[1];
  assert.equal(request.init?.headers && (request.init.headers as Record<string, string>)['PayPal-Request-Id'], 'request_123');
  const body = JSON.parse(String(request.init?.body));
  assert.equal(body.plan_id, 'P-PLAN-COMMANDER');
  assert.equal(body.custom_id, 'acct_123');
  assert.equal(body.application_context.return_url, 'https://aether.example/billing/success');
  assert.equal(body.application_context.cancel_url, 'https://aether.example/billing/cancel');
  resetPayPalSubscriptionTokenCache();
});

test('rejects missing plan mapping, unsafe account references and malformed app URLs', async () => {
  await assert.rejects(() => createPayPalSubscription('commander', 'acct_1', 'req_1', { ...config, planIds: {} }));
  await assert.rejects(() => createPayPalSubscription('commander', 'customer@example.com', 'req_1', config));
  await assert.rejects(() => createPayPalSubscription('commander', 'acct_1', 'req_1', { ...config, appUrl: 'http://public.example' }));
});

test('rejects untrusted PayPal approval links', async () => {
  resetPayPalSubscriptionTokenCache();
  const fetcher = (async (input: RequestInfo | URL) => String(input).endsWith('/v1/oauth2/token')
    ? new Response(JSON.stringify({ access_token: 'token' }), { status: 200 })
    : new Response(JSON.stringify({ id: 'I-123', links: [{ rel: 'approve', href: 'https://attacker.example/steal' }] }), { status: 201})) as typeof fetch;
  await assert.rejects(() => createPayPalSubscription('commander', 'acct_1', 'req_1', config, fetcher), /untrusted approval URL/);
  resetPayPalSubscriptionTokenCache();
});
