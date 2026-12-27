export interface PayPalWebhookHeaders {
  authAlgo?: string;
  certUrl?: string;
  transmissionId?: string;
  transmissionSignature?: string;
  transmissionTime?: string;
}

export interface PayPalWebhookVerificationConfig {
  clientId?: string;
  clientSecret?: string;
  webhookId?: string;
  environment?: string;
}

export type PayPalWebhookVerificationResult =
  | { verified: true }
  | { verified: false; reason: 'not-configured' | 'missing-headers' | 'invalid-signature' | 'provider-error' };

type FetchLike = typeof fetch;

const MAX_HEADER_LENGTH = 500;
const REQUEST_TIMEOUT_MS = 5_000;

function validHeader(value: string | undefined, maxLength = MAX_HEADER_LENGTH): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLength && !/[\r\n]/.test(value);
}

/**
 * Verifies PayPal notifications with PayPal's official verification API.
 * No event may be processed unless PayPal returns verification_status=SUCCESS.
 */
export async function verifyPayPalWebhookSignature(
  headers: PayPalWebhookHeaders,
  event: unknown,
  config: PayPalWebhookVerificationConfig,
  fetchImpl: FetchLike = fetch,
): Promise<PayPalWebhookVerificationResult> {
  const clientId = config.clientId?.trim();
  const clientSecret = config.clientSecret?.trim();
  const webhookId = config.webhookId?.trim();
  if (!clientId || !clientSecret || !webhookId || !/^[a-zA-Z0-9]{1,50}$/.test(webhookId)) {
    return { verified: false, reason: 'not-configured' };
  }

  const { authAlgo, certUrl, transmissionId, transmissionSignature, transmissionTime } = headers;
  if (
    !validHeader(authAlgo, 100) ||
    !validHeader(certUrl) ||
    !validHeader(transmissionId, 50) ||
    !validHeader(transmissionSignature) ||
    !validHeader(transmissionTime, 100) ||
    !Number.isFinite(Date.parse(transmissionTime))
  ) {
    return { verified: false, reason: 'missing-headers' };
  }

  const environment = config.environment?.trim().toLowerCase() || 'live';
  if (environment !== 'live' && environment !== 'sandbox') {
    return { verified: false, reason: 'not-configured' };
  }

  const baseUrl = environment === 'sandbox'
    ? 'https://api-m.sandbox.paypal.com'
    : 'https://api-m.paypal.com';

  try {
    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const tokenResponse = await fetchImpl(`${baseUrl}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!tokenResponse.ok) return { verified: false, reason: 'provider-error' };
    const tokenPayload = await tokenResponse.json() as { access_token?: unknown };
    if (typeof tokenPayload.access_token !== 'string' || tokenPayload.access_token.length < 10) {
      return { verified: false, reason: 'provider-error' };
    }

    const verificationResponse = await fetchImpl(
      `${baseUrl}/v1/notifications/verify-webhook-signature`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenPayload.access_token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          auth_algo: authAlgo,
          cert_url: certUrl,
          transmission_id: transmissionId,
          transmission_sig: transmissionSignature,
          transmission_time: transmissionTime,
          webhook_id: webhookId,
          webhook_event: event,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );
    if (!verificationResponse.ok) return { verified: false, reason: 'provider-error' };
    const verificationPayload = await verificationResponse.json() as { verification_status?: unknown };
    return verificationPayload.verification_status === 'SUCCESS'
      ? { verified: true }
      : { verified: false, reason: 'invalid-signature' };
  } catch {
    return { verified: false, reason: 'provider-error' };
  }
}
