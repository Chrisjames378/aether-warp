import type { NextFunction, Request, Response } from 'express';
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
    if (policySegments.every((segment, index) => segment.startsWith(':') ? segments[index].length > 0 : segment === segments[index])) return access;
  }
  return null;
}

export async function authorizeWorkspaceApiRequest(input: {
  method: string; path: string; authorizationHeader?: string;
  authConfig?: SupabaseAuthConfig; cookieHeader?: string; fetcher?: AuthFetch;
}): Promise<WorkspaceAuthorizationDecision> {
  const access = resolveApiRouteAccess(input.method, input.path);
  if (!access) return { status: 'deny', access: null, httpStatus: 404, reason: 'Route is not in the reviewed API access inventory.' };
  if (access === 'public') return { status: 'allow', access };
  if (access === 'service-token' || access === 'provider-webhook') return { status: 'delegated', access };
  const token = readBearerToken(input.authorizationHeader) ?? readWorkspaceSessionCookie(input.cookieHeader);
  if (!token) return { status: 'deny', access, httpStatus: 401, reason: 'A valid bearer access token is required.' };
  if (!input.authConfig) return { status: 'deny', access, httpStatus: 503, reason: 'Workspace authentication is not configured; protected access is unavailable.' };
  const identity = await verifySupabaseAccessToken(token, input.authConfig, input.fetcher);
  if (!identity) return { status: 'deny', access, httpStatus: 401, reason: 'The access token could not be verified by Supabase Auth.' };
  if (!isWorkspaceRoleAllowed(identity.role, access)) return { status: 'deny', access, httpStatus: 403, reason: `The verified workspace role "${identity.role}" is not permitted for this route.` };
  return { status: 'allow', access, identity };
}

/** Read a single HttpOnly session cookie without accepting duplicate names or malformed encodings. */
export function readWorkspaceSessionCookie(cookieHeader: string | undefined): string | null {
  if (!cookieHeader || cookieHeader.length > 16_384) return null;
  const matches = cookieHeader.split(';').map((part) => part.trim()).filter((part) => part.startsWith('aether_access_token='));
  if (matches.length !== 1) return null;
  const raw = matches[0].slice('aether_access_token='.length);
  let token: string;
  try { token = decodeURIComponent(raw); } catch { return null; }
  return token && token.length <= 8192 && /^[A-Za-z0-9._~+/-]+=*$/.test(token) ? token : null;
}

export async function authorizeWorkspaceWebSocketRequest(input: {
  path: string;
  origin?: string;
  expectedOrigin?: string;
  authorizationHeader?: string;
  cookieHeader?: string;
  authConfig?: SupabaseAuthConfig;
  fetcher?: AuthFetch;
}): Promise<WorkspaceAuthorizationDecision> {
  if (input.path !== '/ws/telemetry') {
    return { status: 'deny', access: null, httpStatus: 404, reason: 'WebSocket route is not in the reviewed access inventory.' };
  }
  if (!input.expectedOrigin || !input.origin) {
    return { status: 'deny', access: 'authenticated-read', httpStatus: 403, reason: 'A configured public origin and matching browser Origin are required.' };
  }
  let actualOrigin: URL, expectedOrigin: URL;
  try {
    actualOrigin = new URL(input.origin);
    expectedOrigin = new URL(input.expectedOrigin);
  } catch {
    return { status: 'deny', access: 'authenticated-read', httpStatus: 403, reason: 'WebSocket Origin is invalid.' };
  }
  const localHttp = expectedOrigin.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(expectedOrigin.hostname);
  if ((!localHttp && expectedOrigin.protocol !== 'https:') || actualOrigin.origin !== expectedOrigin.origin
    || actualOrigin.username || actualOrigin.password || actualOrigin.pathname !== '/' || actualOrigin.search || actualOrigin.hash) {
    return { status: 'deny', access: 'authenticated-read', httpStatus: 403, reason: 'WebSocket Origin does not match the configured public origin.' };
  }
  const cookieToken = readWorkspaceSessionCookie(input.cookieHeader);
  const authorizationHeader = input.authorizationHeader ?? (cookieToken ? `Bearer ${cookieToken}` : undefined);
  return authorizeWorkspaceApiRequest({
    method: 'WS',
    path: input.path,
    authorizationHeader,
    authConfig: input.authConfig,
    fetcher: input.fetcher,
  });
}

/**
 * Express middleware for /api. It remains disabled unless explicitly enabled
 * after the frontend session flow is available. Unknown API routes fail closed
 * while enabled; service-token routes continue to their own verifier.
 */
export function createWorkspaceAuthorizationMiddleware(input: {
  enabled: boolean;
  authConfig?: SupabaseAuthConfig;
  fetcher?: AuthFetch;
}) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!input.enabled) { next(); return; }
    void authorizeWorkspaceApiRequest({
      method: req.method,
      path: req.path,
      authorizationHeader: req.get('authorization') ?? undefined,
      cookieHeader: req.get('cookie') ?? undefined,
      authConfig: input.authConfig,
      fetcher: input.fetcher,
    }).then((decision) => {
      if (decision.status === 'allow') {
        if (decision.identity) res.locals.workspaceIdentity = decision.identity;
        next();
        return;
      }
      if (decision.status === 'delegated') { next(); return; }
      if (decision.httpStatus === 401) res.setHeader('WWW-Authenticate', 'Bearer');
      res.status(decision.httpStatus).json({ error: decision.reason });
    }).catch(() => {
      res.status(503).json({ error: 'Workspace authorization could not be completed.' });
    });
  };
}
