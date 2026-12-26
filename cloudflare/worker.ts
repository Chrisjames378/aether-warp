const DEFAULT_ORIGIN = 'https://aether-warp.vercel.app';
const HEALTH_PATH = '/.well-known/aether-warp-edge';

function parseOrigin(value: string): URL {
  let origin: URL;
  try { origin = new URL(value); }
  catch { throw new TypeError('AETHER_WARP_ORIGIN must be a valid HTTPS origin.'); }
  if (origin.protocol !== 'https:' || !origin.hostname || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
    throw new TypeError('AETHER_WARP_ORIGIN must be a bare HTTPS origin.');
  }
  return origin;
}

export interface EdgeProxyOptions { origin?: string; fetcher?: typeof fetch; }

export function createEdgeProxy(options: EdgeProxyOptions = {}) {
  const origin = parseOrigin(options.origin ?? DEFAULT_ORIGIN);
  const fetcher = options.fetcher ?? fetch;
  return {
    async fetch(request: Request): Promise<Response> {
      const incoming = new URL(request.url);
      if (incoming.pathname === HEALTH_PATH) {
        return Response.json({ status: 'ok', service: 'AETHER-WARP edge', mode: 'fixed-origin reverse proxy', upstream: origin.origin }, {
          headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
        });
      }
      const target = new URL(incoming.pathname + incoming.search, origin);
      const headers = new Headers(request.headers);
      headers.delete('host');
      headers.set('x-forwarded-host', incoming.host);
      headers.set('x-forwarded-proto', incoming.protocol.slice(0, -1));
      const init: RequestInit = { method: request.method, headers, redirect: 'manual',
        ...(request.method === 'GET' || request.method === 'HEAD' ? {} : { body: request.body }),
      };
      try {
        const upstream = await fetcher(new Request(target, init));
        const responseHeaders = new Headers(upstream.headers);
        responseHeaders.set('x-aether-warp-edge', 'cloudflare-workers');
        responseHeaders.set('x-content-type-options', 'nosniff');
        const location = responseHeaders.get('location');
        if (location) {
          try {
            const redirectTarget = new URL(location, origin);
            if (redirectTarget.origin === origin.origin) {
              redirectTarget.protocol = 'https:';
              redirectTarget.host = incoming.host;
              responseHeaders.set('location', redirectTarget.toString());
            }
          } catch { /* Preserve non-URL Location values. */ }
        }
        return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: responseHeaders });
      } catch {
        console.error(JSON.stringify({ event: 'aether_warp_edge_upstream_failure', method: request.method, path: incoming.pathname }));
        return Response.json({ error: 'AETHER-WARP upstream is temporarily unavailable.' }, {
          status: 502, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
        });
      }
    },
  };
}

const proxy = createEdgeProxy();
export default { fetch(request: Request): Promise<Response> { return proxy.fetch(request); } };