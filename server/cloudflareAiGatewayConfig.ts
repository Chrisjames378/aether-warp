export type AiGatewayConfigState = 'disabled' | 'missing-config' | 'invalid-config' | 'ready-to-probe';

export interface AiGatewayEnvironment {
  enabled?: string;
  accountId?: string;
  gatewayId?: string;
  token?: string;
  baseUrl?: string;
  billingModeConfirmed?: string;
}

export interface AiGatewayRuntimeConfig {
  accountId: string;
  gatewayId: string;
  token: string;
  baseUrl: string;
}

export interface AiGatewayConfigStatus {
  state: AiGatewayConfigState;
  enabled: boolean;
  configured: boolean;
  detail: string;
  gatewayId: string | null;
  baseHost: string | null;
}

export type AiGatewayConfigResult =
  | { status: AiGatewayConfigStatus; config: AiGatewayRuntimeConfig | null };

const ACCOUNT_ID_PATTERN = /^[a-f0-9]{32}$/i;
const GATEWAY_ID_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const MIN_TOKEN_LENGTH = 32;

function isEnabled(value?: string): boolean {
  return value?.trim().toLowerCase() === 'true';
}

function readBaseUrl(value?: string): URL | null {
  if (!value || value !== value.trim()) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'https:' ||
      url.hostname !== 'gateway.ai.cloudflare.com' ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) return null;
    return url;
  } catch {
    return null;
  }
}

/**
 * Validates server-only Cloudflare AI Gateway configuration. Secrets are
 * returned only in the private runtime config and never in the status view.
 * This function does not make a network request or prove provider access.
 */
export function resolveAiGatewayConfig(env: AiGatewayEnvironment): AiGatewayConfigResult {
  const enabled = isEnabled(env.enabled);
  const gatewayId = env.gatewayId?.trim() || null;
  const url = readBaseUrl(env.baseUrl);
  const baseHost = url?.hostname ?? null;
  const billingModeConfirmed = env.billingModeConfirmed?.trim().toLowerCase() ?? '';

  if (!enabled) {
    return {
      config: null,
      status: {
        state: 'disabled',
        enabled: false,
        configured: false,
        detail: 'AI Gateway routing is intentionally disabled.',
        gatewayId,
        baseHost,
      },
    };
  }

  const missing = !env.accountId?.trim() || !gatewayId || !env.token?.trim() || !env.baseUrl?.trim() || !billingModeConfirmed;
  if (missing) {
    return {
      config: null,
      status: {
        state: 'missing-config',
        enabled: true,
        configured: false,
        detail: 'One or more required server-only gateway settings are missing, including explicit BYOK-only billing confirmation.',
        gatewayId,
        baseHost,
      },
    };
  }

  const accountId = env.accountId!.trim();
  const token = env.token!.trim();
  const expectedBaseUrl = `https://gateway.ai.cloudflare.com/v1/${accountId}/${gatewayId}/openai`;
  const normalizedBaseUrl = url?.toString().endsWith('/')
    ? url.toString().slice(0, -1)
    : url?.toString();
  if (
    accountId !== env.accountId ||
    !ACCOUNT_ID_PATTERN.test(accountId) ||
    gatewayId !== env.gatewayId ||
    !GATEWAY_ID_PATTERN.test(gatewayId) ||
    token !== env.token ||
    token.length < MIN_TOKEN_LENGTH ||
    billingModeConfirmed !== 'byok-only' ||
    !url ||
    normalizedBaseUrl !== expectedBaseUrl
  ) {
    return {
      config: null,
      status: {
        state: 'invalid-config',
        enabled: true,
        configured: false,
        detail: 'Gateway settings failed validation or BYOK-only billing mode was not explicitly confirmed; routing remains unavailable.',
        gatewayId: GATEWAY_ID_PATTERN.test(gatewayId) ? gatewayId : null,
        baseHost,
      },
    };
  }

  return {
    config: { accountId, gatewayId, token, baseUrl: normalizedBaseUrl! },
    status: {
      state: 'ready-to-probe',
      enabled: true,
      configured: true,
      detail: 'Gateway configuration is structurally valid; authentication and provider routing have not been verified.',
      gatewayId,
      baseHost,
    },
  };
}

export function readAiGatewayEnvironment(
  env: Record<string, string | undefined> = process.env,
): AiGatewayEnvironment {
  return {
    enabled: env.AI_GATEWAY_ENABLED,
    accountId: env.CLOUDFLARE_ACCOUNT_ID,
    gatewayId: env.CF_AIG_GATEWAY_ID,
    token: env.CF_AIG_TOKEN,
    baseUrl: env.CF_AIG_BASE_URL,
    billingModeConfirmed: env.CF_AIG_BILLING_MODE_CONFIRMED,
  };
}
