export type AgentCycleJournalBackend = 'local' | 'cloudflare';

export interface AgentCycleJournalRuntimeConfig {
  backend: AgentCycleJournalBackend;
  workerUrl: string | null;
  authToken: string | null;
}

/**
 * Resolve the journal backend without silently weakening a requested remote
 * configuration. Local remains the default until an operator explicitly opts in.
 */
export function resolveAgentCycleJournalRuntimeConfig(
  env: Record<string, string | undefined> = process.env,
): AgentCycleJournalRuntimeConfig {
  const rawBackend = (env.AGENT_JOURNAL_BACKEND ?? 'local').trim().toLowerCase();
  if (rawBackend !== 'local' && rawBackend !== 'cloudflare') {
    throw new TypeError('AGENT_JOURNAL_BACKEND must be either "local" or "cloudflare".');
  }

  if (rawBackend === 'local') {
    return { backend: 'local', workerUrl: null, authToken: null };
  }

  const workerUrlValue = env.AGENT_JOURNAL_WORKER_URL?.trim() ?? '';
  const authToken = env.AGENT_JOURNAL_AUTH_TOKEN ?? '';
  let workerUrl: URL;
  try {
    workerUrl = new URL(workerUrlValue);
  } catch {
    throw new TypeError('Cloudflare agent journal requires a valid HTTPS Worker origin.');
  }

  if (
    workerUrl.protocol !== 'https:' ||
    !workerUrl.hostname ||
    workerUrl.username ||
    workerUrl.password ||
    workerUrl.search ||
    workerUrl.hash ||
    (workerUrl.pathname !== '/' && workerUrl.pathname !== '')
  ) {
    throw new TypeError('Cloudflare agent journal URL must be a bare HTTPS origin without credentials, path, query, or fragment.');
  }
  if (authToken.length < 32 || authToken.trim() !== authToken) {
    throw new TypeError('Cloudflare agent journal auth token must contain at least 32 characters and no surrounding whitespace.');
  }

  return {
    backend: 'cloudflare',
    workerUrl: workerUrl.origin,
    authToken,
  };
}
