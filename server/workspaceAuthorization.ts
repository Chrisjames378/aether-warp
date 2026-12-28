import { API_ROUTE_POLICY, type ApiRouteAccess } from './apiRoutePolicy';
import {
  isWorkspaceRoleAllowed,
  readBearerToken,
  verifySupabaseAccessToken,
  type AuthFetch,
  type SupabaseAuthConfig,
  type VerifiedWorkspaceIdentity,
} from './supabaseAuth';

export type WorkspaceAuthorizationDecision =
  | { status: 'allow'; access: ApiRouteAccess; identity?: VerifiedWorkspaceIdentity }
  | { status: 'deny'; access: ApiRouteAccess | null; httpStatus: 401 | 403 | 404 | 503; reason: string }
  | { status: 'delegated'; access: 'service-token' | 'provider-webhook' };

/** Resolve an exact route or a declared colon-parameter route; unknown routes fail closed. */
export function resolveApiRouteAccess(method: string, requestPath: string): ApiRouteAccess | null {
  const verb = method.toUpperCase();
  const rawPath = requestPath.split(/[?#]/, 1)[0] ?? '';
  // All reviewed routes are ASCII literals or named path parameters. Reject
  // encoded separators, backslashes and duplicate slashes before URL parsing
  // can normalize an ambiguous path into an authorized route.
  if (!rawPath.startsWith('/') || rawPath.includes('\\') || rawPath.includes('%') || rawPath.includes('//')) return null;
  const normalized = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : rawPath;
  const exact = API_ROUTE_POLICY[`${verb} ${normalized}` as keyof typeof API_ROUTE_POLICY];
  if (exact) return exact;

  const segments = normalized.split('/');
  for (const [key, access] of Object.entries(API_ROUTE_POLICY)) {
    const split = key.indexOf(' ');
    if (key.slice(0, split) !== verb) continue;
    const policySegments = key.slice(split + 1).split('/');
    if (policySegments.length !== segments.length) continue;
    const matches = policySegments.every((segment, index) =>
      segment.startsWith(':') ? segments[index].length > 0 : segment === segments[index],
    );
    if (matches) return access;
  }
  return null;
}

/**
 * Authorization decision for an API request. Service-token and webhook
 * endpoints retain their dedicated handler-level verification; this helper
 * never treats those delegated routes as authenticated user requests.
 */
export async function authorizeWorkspaceApiRequest(input: {
  method: string;
  path: string;
  authorizationHeader?: string;
  authConfig?: SupabaseAuthConfig;
  fetcher?: AuthFetch;
}): Promise<WorkspaceAuthorizationDecision> {
  const access = resolveApiRouteAccess(input.method, input.path);
  if (!access) return { status: 'deny', access: null, httpStatus: 404, reason: 'Route is not in the reviewed API access inventory.' };
  if (access === 'public') return { status: 'allow', access };
  if (access === 'service-token' || access === 'provider-webhook') return { status: 'delegated', access };

  const token = readBearerToken(input.authorizationHeader);
  if (!token) return { status: 'deny', access, httpStatus: 401, reason: 'A valid bearer access token is required.' };
  if (!input.authConfig) return { status: 'deny', access, httpStatus: 503, reason: 'Workspace authentication is not configured; protected access is unavailable.' };

  const identity = await verifySupabaseAccessToken(token, input.authConfig, input.fetcher);
  if (!identity) return { status: 'deny', access, httpStatus: 401, reason: 'The access token could not be verified by Supabase Auth.' };
  if (!isWorkspaceRoleAllowed(identity.role, access)) {
    return { status: 'deny', access, httpStatus: 403, reason: `The verified workspace role "${identity.role}" is not permitted for this route.` };
  }
  return { status: 'allow', access, identity };
}
