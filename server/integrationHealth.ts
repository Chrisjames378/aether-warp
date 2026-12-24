export type ConnectorHealthState =
  | 'disabled'
  | 'missing-config'
  | 'configured-unverified'
  | 'healthy'
  | 'degraded'
  | 'blocked';

export type ConnectorVerification = 'not-run' | 'passed' | 'failed';

export interface ConnectorHealthInput {
  id: string;
  provider: string;
  capability: string;
  enabled: boolean;
  configured: boolean;
  checkedAt: string;
  lastVerifiedAt?: string | null;
  lastFailureAt?: string | null;
  blocked?: boolean;
}

export interface ConnectorHealthRecord {
  id: string;
  provider: string;
  capability: string;
  state: ConnectorHealthState;
  checkedAt: string;
  verification: ConnectorVerification;
  detail: string;
  evidence: {
    configurationPresent: boolean;
    lastVerifiedAt: string | null;
    lastFailureAt: string | null;
  };
}

function timestamp(value?: string | null): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Converts configuration and probe metadata into a safe, non-secret health
 * record. Provider error text and credential values are intentionally not
 * accepted by this contract, so callers cannot accidentally expose them.
 */
export function resolveConnectorHealth(
  input: ConnectorHealthInput,
): ConnectorHealthRecord {
  const verifiedAt = timestamp(input.lastVerifiedAt);
  const failureAt = timestamp(input.lastFailureAt);
  let state: ConnectorHealthState;
  let verification: ConnectorVerification;
  let detail: string;

  if (!input.enabled) {
    state = 'disabled';
    verification = 'not-run';
    detail = 'Connector is intentionally disabled.';
  } else if (input.blocked) {
    state = 'blocked';
    verification = failureAt === null ? 'not-run' : 'failed';
    detail = 'Connector is blocked by a policy or authorization gate.';
  } else if (!input.configured) {
    state = 'missing-config';
    verification = 'not-run';
    detail = 'Required configuration is not present.';
  } else if (failureAt !== null && (verifiedAt === null || failureAt >= verifiedAt)) {
    state = 'degraded';
    verification = 'failed';
    detail = 'The latest recorded verification failed; dependent writes must remain disabled.';
  } else if (verifiedAt !== null) {
    state = 'healthy';
    verification = 'passed';
    detail = 'A connector verification succeeded; feature access and data correctness remain separately scoped.';
  } else {
    state = 'configured-unverified';
    verification = 'not-run';
    detail = 'Configuration is present, but successful authentication has not been verified.';
  }

  return {
    id: input.id,
    provider: input.provider,
    capability: input.capability,
    state,
    checkedAt: input.checkedAt,
    verification,
    detail,
    evidence: {
      configurationPresent: input.configured,
      lastVerifiedAt: input.lastVerifiedAt ?? null,
      lastFailureAt: input.lastFailureAt ?? null,
    },
  };
}
