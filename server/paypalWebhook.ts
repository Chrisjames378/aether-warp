export interface PayPalVerificationHeaders {
  transmissionId: string;
  transmissionTime: string;
  transmissionSignature: string;
  certUrl: string;
  authAlgorithm: string;
}

export interface PayPalVerifierConfig {
  clientId?: string;
  clientSecret?: string;
  webhookId?: string;
  apiBaseUrl?: string;
}

export type FetchLike = typeof fetch;

function required(value: string | undefined): string | null {
  const cleaned = value?.trim();
  return cleaned ? cleaned : null;
}

export async function verifyPayPalWebhook(
  headers: PayPalVerificationHeaders,
  event: unknown,
  config: PayPalVerifierConfig,
  fetcher: FetchLike = fetch,
): Promise<boolean> {
  const clientId = required(config.clientId);
  const clientSecret = required(config.clientSecret);
  const webhookId = required(config.webhookId);
  if (!clientId || !clientSecret || !webhookId) return false;

  const transmissionId = required(headers.transmissionId);
  const transmissionTime = required(headers.transmissionTime);
  const transmissionSignature = required(headers.transmissionSignature);
  const certUrl = required(headers.certUrl);
  const authAlgorithm = required(headers.authAlgorithm);
  if (!transmissionId || !transmissionTime || !transmissionSignature || !certUrl || !authAlgorithm) {
    return false;
  }

  const baseUrl = (required(config.apiBaseUrl) ?? 'https://api-m.paypal.com').replace(/\\/+$/, '');
  if (!/^https:\\/\\/api-m\\.paypal\\.com$|^https:\\/\\/api-m\\.sandbox\\.paypal\\.com$/.test(baseUrl)) {
    return false;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const tokenResponse = await fetcher(`${baseUrl}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      signal: controller.signal,
    });
    if (!tokenResponse.ok) return false;
    const tokenBody = await tokenResponse.json() as { access_token?: string };
    if (!tokenBody.access_token) return false;

    const verificationResponse = await fetcher(`${baseUrl}/v1/notifications/verify-webhook-signature`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenBody.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        auth_algo: authAlgorithm,
        cert_url: certUrl,
        transmission_id: transmissionId,
        transmission_sig: transmissionSignature,
        transmission_time: transmissionTime,
        webhook_id: webhookId,
        webhook_event: event,
      }),
      signal: controller.signal,
    });
    if (!verificationResponse.ok) return false;
    const verification = await verificationResponse.json() as { verification_status?: string };
    return verification.verification_status === 'SUCCESS';
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
