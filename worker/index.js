/**
 * Catalog Plus Cloudflare Worker — Same-Origin API Proxy
 *
 * Proxies `/api/*`, `/sanctum/*`, and `/storage/*` from `https://catalogplus.app`
 * over Cloudflare's dual-stack (IPv4 + IPv6 / HTTP/3) edge directly to the Railway
 * Laravel backend.
 *
 * Why: Mobile carriers (such as MTN Uganda and Airtel Uganda data bundles) often run
 * IPv6-only/NAT64 cellular APNs or filter/drop direct requests to IPv4-only `*.up.railway.app`
 * domains while connecting reliably to Cloudflare (`catalogplus.app`). Serving the API
 * same-origin through Cloudflare also eliminates cross-origin CORS preflights.
 */

const DEFAULT_UPSTREAM_ORIGIN = 'https://backend-production-2984.up.railway.app';

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  'cf-connecting-ip',
  'cf-ipcountry',
  'cf-ray',
  'cf-visitor',
  'cf-worker',
]);

export function shouldProxyPath(pathname) {
  return (
    pathname === '/api' ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/sanctum/') ||
    pathname.startsWith('/storage/')
  );
}

export function buildUpstreamRequest(request, upstreamOrigin = DEFAULT_UPSTREAM_ORIGIN) {
  const incomingUrl = new URL(request.url);
  const cleanOrigin = String(upstreamOrigin || DEFAULT_UPSTREAM_ORIGIN).trim().replace(/\/+$/, '');
  const targetUrl = new URL(`${incomingUrl.pathname}${incomingUrl.search}`, cleanOrigin);

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    if (!HOP_BY_HOP_HEADERS.has(key.toLowerCase())) {
      headers.set(key, value);
    }
  });

  // Preserve real end-user IP and public host for Laravel's TrustProxies & rate limiting
  const cfConnectingIp = request.headers.get('cf-connecting-ip');
  const existingXff = request.headers.get('x-forwarded-for');
  if (cfConnectingIp) {
    headers.set('x-forwarded-for', existingXff ? `${existingXff}, ${cfConnectingIp}` : cfConnectingIp);
    headers.set('x-real-ip', cfConnectingIp);
  }
  headers.set('x-forwarded-proto', incomingUrl.protocol.replace(':', '') || 'https');
  headers.set('x-forwarded-host', incomingUrl.host);

  const method = request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';

  return new Request(targetUrl.toString(), {
    method,
    headers,
    ...(hasBody && request.body ? { body: request.body, duplex: 'half' } : {}),
    redirect: 'manual',
  });
}

const worker = {
  async fetch(request, env) {
    const incomingUrl = new URL(request.url);

    if (!shouldProxyPath(incomingUrl.pathname)) {
      return new Response('Not Found', { status: 404 });
    }

    // Handle preflight cleanly if any client still sends OPTIONS
    if (request.method.toUpperCase() === 'OPTIONS') {
      const origin = request.headers.get('origin') || incomingUrl.origin;
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD',
          'Access-Control-Allow-Headers': request.headers.get('access-control-request-headers') || 'Authorization, Content-Type, Accept, X-Idempotency-Key, X-Correlation-ID',
          'Access-Control-Allow-Credentials': 'true',
          'Access-Control-Max-Age': '86400',
          'Vary': 'Origin',
        },
      });
    }

    const upstreamOrigin = env?.API_UPSTREAM_URL || DEFAULT_UPSTREAM_ORIGIN;

    try {
      const upstreamRequest = buildUpstreamRequest(request, upstreamOrigin);
      const upstreamResponse = await fetch(upstreamRequest);

      const responseHeaders = new Headers(upstreamResponse.headers);
      // Avoid stale proxy caching of dynamic API responses while preserving media cache headers
      if (!incomingUrl.pathname.startsWith('/api/media/') && !responseHeaders.has('cache-control')) {
        responseHeaders.set('cache-control', 'no-store');
      }
      responseHeaders.set('x-catalogplus-proxy', 'cloudflare-edge');

      return new Response(upstreamResponse.body, {
        status: upstreamResponse.status,
        statusText: upstreamResponse.statusText,
        headers: responseHeaders,
      });
    } catch {
      return new Response(
        JSON.stringify({
          success: false,
          code: 'UPSTREAM_UNREACHABLE',
          message: 'Could not reach the backend server right now. Please try again in a moment.',
        }),
        {
          status: 502,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        }
      );
    }
  },
};

export default worker;
