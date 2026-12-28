export type WorkspaceRole = 'authenticated' | 'operator' | 'admin';

export interface SupabaseAuthConfig {
  projectUrl: string;
  publishableKey: string;
}

export interface VerifiedWorkspaceIdentity {
  userId: string;
  role: WorkspaceRole;
}

export interface AuthFetchResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

export type AuthFetch = (input: string, init: {
  method: 'GET';
  headers: Record<string, string>;
  signal: AbortSignal;
  cache: 'no-store';
}) => Promise<AuthFetchResponse>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readBearerToken(header: string | undefined): string | null {
  if (!header || header.length > 8192) return null;
  const match = /^Bearer ([A-Za-z0-9._~+/-]+=*)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

/**
 * Verifies a Supabase access token against the Auth user endpoint. This makes
 * a server-side, fresh identity lookup; it never trusts decoded JWT claims,
 * user_metadata, a client-supplied user ID, or a cached session object.
 */
export async function verifySupabaseAccessToken(
  token: string,
  config: SupabaseAuthConfig,
  fetcher: AuthFetch = fetch as unknown as AuthFetch,
): Promise<VerifiedWorkspaceIdentity | null> {
  if (!token || token.length > 8192) return null;
  let base: URL;
  try {
    base = new URL(config.projectUrl);
  } catch {
    return null;
  }
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash) {
    return null;
  }
  if (!config.publishableKey || config.publishableKey.length > 512) return null;

  const endpoint = new URL('/auth/v1/user', base);
  let response: AuthFetchResponse;
  try {
    response = await fetcher(endpoint.toString(), {
      method: 'GET',
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5000),
      cache: 'no-store',
    });
  } catch {
    return null;
  }
  if (!response.ok) return null;

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return null;
  }
  if (!isRecord(payload) || typeof payload.id !== 'string' || !UUID_PATTERN.test(payload.id)) {
    return null;
  }

  const appMetadata = isRecord(payload.app_metadata) ? payload.app_metadata : {};
  const roleList = Array.isArray(appMetadata.roles)
    ? appMetadata.roles.filter((role): role is string => typeof role === 'string')
    : [];
  const declaredRole = typeof appMetadata.role === 'string' ? appMetadata.role : '';
  const isAdmin = declaredRole === 'admin' || roleList.includes('admin');
  const isOperator = isAdmin || declaredRole === 'operator' || roleList.includes('operator');

  return {
    userId: payload.id,
    role: isAdmin ? 'admin' : isOperator ? 'operator' : 'authenticated',
  };
}

export function isWorkspaceRoleAllowed(
  actual: WorkspaceRole,
  required: 'authenticated-read' | 'operator' | 'admin',
): boolean {
  if (required === 'authenticated-read') return true;
  if (required === 'operator') return actual === 'operator' || actual === 'admin';
  return actual === 'admin';
}
