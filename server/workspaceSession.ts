import type { SupabaseAuthConfig } from './supabaseAuth';

export function isAllowedWorkspaceOrigin(originHeader: string | undefined, configuredOrigin: string | undefined): boolean {
  if (!originHeader || !configuredOrigin || originHeader.length > 2048 || configuredOrigin.length > 2048) return false;
  try {
    const expected = new URL(configuredOrigin);
    const actual = new URL(originHeader);
    const localHttp = expected.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(expected.hostname);
    return (expected.protocol === 'https:' || localHttp)
      && !expected.username && !expected.password && expected.pathname === '/' && !expected.search && !expected.hash
      && !actual.username && !actual.password && actual.pathname === '/' && !actual.search && !actual.hash
      && actual.origin === expected.origin;
  } catch { return false; }
}

export interface SupabaseSessionTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}
export interface SupabaseGrantResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}
export type SupabaseGrantFetch = (url: string, init: {
  method: 'POST';
  headers: Record<string, string>;
  body: string;
  signal: AbortSignal;
  cache: 'no-store';
}) => Promise<SupabaseGrantResponse>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function authBase(config: SupabaseAuthConfig): URL {
  const url = new URL(config.projectUrl);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash
    || !config.publishableKey || config.publishableKey.length > 512) {
    throw new Error('Supabase Auth configuration is invalid.');
  }
  return url;
}
async function tokenGrant(
  config: SupabaseAuthConfig,
  grantType: 'password' | 'refresh_token',
  credentials: Record<string, string>,
  fetcher: SupabaseGrantFetch = fetch as unknown as SupabaseGrantFetch,
): Promise<SupabaseSessionTokens> {
  const base = authBase(config);
  const endpoint = new URL('/auth/v1/token', base);
  endpoint.searchParams.set('grant_type', grantType);
  const response = await fetcher(endpoint.toString(), {
    method: 'POST',
    headers: { apikey: config.publishableKey, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(credentials),
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  });
  let payload: unknown;
  try { payload = await response.json(); } catch { throw new Error('Supabase Auth returned an unreadable response.'); }
  if (!response.ok || !isRecord(payload)) throw new Error('Supabase Auth rejected the sign-in or session refresh.');
  const accessToken = payload.access_token;
  const refreshToken = payload.refresh_token;
  const expiresIn = payload.expires_in;
  if (typeof accessToken !== 'string' || accessToken.length < 20 || accessToken.length > 8192
    || typeof refreshToken !== 'string' || refreshToken.length < 10 || refreshToken.length > 8192
    || typeof expiresIn !== 'number' || !Number.isInteger(expiresIn) || expiresIn < 60 || expiresIn > 86_400) {
    throw new Error('Supabase Auth returned an invalid session token payload.');
  }
  return { accessToken, refreshToken, expiresIn };
}

export function requestSupabasePasswordGrant(
  config: SupabaseAuthConfig, email: string, password: string, fetcher?: SupabaseGrantFetch,
): Promise<SupabaseSessionTokens> {
  if (typeof email !== 'string' || email.length < 3 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || typeof password !== 'string' || password.length < 1 || password.length > 1024) {
    throw new Error('A valid email address and password are required.');
  }
  return tokenGrant(config, 'password', { email: email.trim(), password }, fetcher);
}

export function requestSupabaseRefreshGrant(
  config: SupabaseAuthConfig, refreshToken: string, fetcher?: SupabaseGrantFetch,
): Promise<SupabaseSessionTokens> {
  if (typeof refreshToken !== 'string' || refreshToken.length < 10 || refreshToken.length > 8192) {
    throw new Error('A valid refresh token is required.');
  }
  return tokenGrant(config, 'refresh_token', { refresh_token: refreshToken }, fetcher);
}

export function readWorkspaceRefreshCookie(cookieHeader: string | undefined): string | null {
  if (!cookieHeader || cookieHeader.length > 16_384) return null;
  const matches = cookieHeader.split(';').map((part) => part.trim()).filter((part) => part.startsWith('aether_refresh_token='));
  if (matches.length !== 1) return null;
  const raw = matches[0].slice('aether_refresh_token='.length);
  let token: string;
  try { token = decodeURIComponent(raw); } catch { return null; }
  return token.length >= 10 && token.length <= 8192 ? token : null;
}

export function serializeWorkspaceSessionCookies(tokens: SupabaseSessionTokens, secure: boolean): string[] {
  const secureAttribute = secure ? '; Secure' : '';
  const accessAge = Math.max(60, Math.min(3600, tokens.expiresIn));
  const refreshAge = 60 * 60 * 24 * 30;
  return [
    `aether_access_token=${encodeURIComponent(tokens.accessToken)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${accessAge}${secureAttribute}`,
    `aether_refresh_token=${encodeURIComponent(tokens.refreshToken)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${refreshAge}${secureAttribute}`,
  ];
}

export async function revokeSupabaseSession(
  config: SupabaseAuthConfig, accessToken: string,
  fetcher: SupabaseGrantFetch = fetch as unknown as SupabaseGrantFetch,
): Promise<boolean> {
  if (!accessToken || accessToken.length > 8192) return false;
  const base = authBase(config);
  const endpoint = new URL('/auth/v1/logout', base);
  endpoint.searchParams.set('scope', 'local');
  const response = await fetcher(endpoint.toString(), {
    method: 'POST',
    headers: {
      apikey: config.publishableKey,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  });
  return response.ok;
}

export function clearWorkspaceAccessCookie(secure: boolean): string {
  return `aether_access_token=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`;
}

export function clearWorkspaceSessionCookies(secure: boolean): string[] {
  const secureAttribute = secure ? '; Secure' : '';
  return [
    `aether_access_token=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secureAttribute}`,
    `aether_refresh_token=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secureAttribute}`,
  ];
}
