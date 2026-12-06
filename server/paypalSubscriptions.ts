import { createHash } from 'node:crypto';

export type PayPalPlanKey = 'explorer' | 'commander' | 'enterprise';
export interface PayPalSubscriptionConfig {
  clientId?: string;
  clientSecret?: string;
  apiBaseUrl?: string;
  appUrl?: string;
  planIds?: Partial<Record<PayPalPlanKey, string>>;
}
export interface PayPalSubscriptionResult {
  id: string;
  status: string;
  approvalUrl: string;
}
type FetchLike = typeof fetch;
interface TokenEntry { token: string; expiresAt: number; }
const tokenCache = new Map<string, TokenEntry>();

export function resetPayPalSubscriptionTokenCache(): void { tokenCache.clear(); }

function clean(value?: string): string { return value?.trim() ?? ''; }
function apiBase(config: PayPalSubscriptionConfig): string {
  const value = (clean(config.apiBaseUrl) || 'https://api-m.paypal.com').replace(/\\/+$/, '');
  if (value !== 'https://api-m.paypal.com' && value !== 'https://api-m.sandbox.paypal.com') {
    throw new Error('PayPal API host is not allowed.');
  }
  return value;
}
function appOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'https:' && url.hostname !== 'localhost') {
    throw new Error('APP_URL must use HTTPS.');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('APP_URL must be a clean application origin.');
  }
  return url.origin;
}
function validReference(value: string): boolean {
  return /^[A-Za-z0-9_-]{1,127}$/.test(value);
}
function validRequestId(value: string): boolean {
  return /^[A-Za-z0-9_-]{1,38}$/.test(value);
}

async function accessToken(config: PayPalSubscriptionConfig, base: string, fetcher: FetchLike, signal: AbortSignal): Promise<string> {
  const clientId = clean(config.clientId);
  const secret = clean(config.clientSecret);
  if (!clientId || !secret) throw new Error('PayPal credentials are not configured.');
  const fingerprint = createHash('sha256').update(secret).digest('hex');
  const key = base + ':' + clientId + ':' + fingerprint;
  const cached = tokenCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.token;
  const credentials = Buffer.from(clientId + ':' + secret).toString('base64');
  const response = await fetcher(base + '/v1/oauth2/token', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + credentials, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
    signal,
  });
  if (!response.ok) throw new Error('PayPal OAuth request failed.');
  const body = await response.json() as { access_token?: string; expires_in?: number };
  if (!body.access_token) throw new Error('PayPal OAuth response did not include an access token.');
  const ttl = Number.isFinite(body.expires_in) ? Math.max(1, Number(body.expires_in) - 60) : 240;
  tokenCache.set(key, { token: body.access_token, expiresAt: Date.now() + ttl * 1000 });
  if (tokenCache.size > 100) {
    const oldest = tokenCache.keys().next().value as string | undefined;
    if (oldest) tokenCache.delete(oldest);
  }
  return body.access_token;
}

/**
 * Creates a PayPal subscription for a previously authenticated account.
 * accountReference must be an opaque internal account ID, never client-supplied email.
 */
export async function createPayPalSubscription(
  planKey: PayPalPlanKey,
  accountReference: string,
  requestId: string,
  config: PayPalSubscriptionConfig,
  fetcher: FetchLike = fetch,
): Promise<PayPalSubscriptionResult> {
  if (!['explorer', 'commander', 'enterprise'].includes(planKey)) throw new Error('Unsupported PayPal plan.');
  if (!validReference(accountReference)) throw new Error('Invalid authenticated account reference.');
  if (!validRequestId(requestId)) throw new Error('Invalid PayPal idempotency request ID.');
  const planId = clean(config.planIds?.[planKey]);
  if (!planId) throw new Error('The selected PayPal plan is not configured.');
  const base = apiBase(config);
  const origin = appOrigin(clean(config.appUrl));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const token = await accessToken(config, base, fetcher, controller.signal);
    const response = await fetcher(base + '/v1/billing/subscriptions', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
        'PayPal-Request-Id': requestId,
        Prefer: 'return=representation',
      },
      body: JSON.stringify({
        plan_id: planId,
        custom_id: accountReference,
        application_context: {
          brand_name: 'AETHER-WARP',
          user_action: 'SUBSCRIBE_NOW',
          shipping_preference: 'NO_SHIPPING',
          return_url: origin + '/billing/success',
          cancel_url: origin + '/billing/cancel',
        },
      }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error('PayPal subscription creation failed.');
    const body = await response.json() as {
      id?: string; status?: string; links?: Array<{ rel?: string; href?: string }>;
    };
    const id = clean(body.id);
    const approval = body.links?.find(link => link.rel === 'approve')?.href;
    if (!id || !approval) throw new Error('PayPal response is missing subscription approval details.');
    const approvalUrl = new URL(approval);
    const allowedHosts = base.includes('sandbox')
      ? ['www.sandbox.paypal.com']
      : ['www.paypal.com'];
    if (approvalUrl.protocol !== 'https:' || !allowedHosts.includes(approvalUrl.hostname)) {
      throw new Error('PayPal returned an untrusted approval URL.');
    }
    return { id, status: clean(body.status) || 'APPROVAL_PENDING', approvalUrl: approvalUrl.toString() };
  } finally {
    clearTimeout(timer);
  }
}
