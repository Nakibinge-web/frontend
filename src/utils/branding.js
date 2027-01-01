import { API_BASE_URL } from '../config/api';

// Default application logo generated from frontend/src/assets/CP logo 2.png
// Precached in public/icons/icon-192.png for online and offline PWA use.
export const DEFAULT_APP_LOGO = '/icons/icon-192.png';
export const DEFAULT_NAVBAR_LOGO = '/icons/cp-logo-nobg.png';

const DEFAULT_LOGO_PATHS = new Set([
  DEFAULT_APP_LOGO,
  DEFAULT_NAVBAR_LOGO,
  '/icons/icon-512.png',
  '/icons/icon-maskable-192.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
]);

const LOOPBACK_HOST_RE = /^(localhost|127\.0\.0\.1|::1)$/i;

/**
 * Normalizes backend-served tenant branding URLs (logos & signatures) so they
 * load reliably across desktop, mobile/tablet LAN clients, HTTPS proxies, and
 * production deployments without breaking on stale localhost or mixed-content URLs.
 */
export function resolveMediaUrl(rawUrl, apiBaseUrl = API_BASE_URL) {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/')) return trimmed;

  const base = String(apiBaseUrl || '').trim().replace(/\/+$/, '');

  const normalizeMediaPath = (pathname) => {
    const match = pathname.match(/^\/storage\/((?:logos|signatures|products)\/[^?#]+)$/i);
    if (match) {
      return `/api/media/public/${match[1]}`;
    }
    return pathname;
  };

  // Root-relative API or storage paths
  if (trimmed.startsWith('/api/media/') || trimmed.startsWith('/storage/')) {
    const qIdx = trimmed.indexOf('?');
    const pathPart = qIdx >= 0 ? trimmed.slice(0, qIdx) : trimmed;
    const searchPart = qIdx >= 0 ? trimmed.slice(qIdx) : '';
    const normalized = `${normalizeMediaPath(pathPart)}${searchPart}`;
    return base ? `${base}${normalized}` : normalized;
  }

  // Absolute HTTP(S) URLs pointing to backend media/storage paths
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const isAppMediaPath =
        parsed.pathname.startsWith('/api/media/') ||
        parsed.pathname.startsWith('/storage/');

      if (isAppMediaPath) {
        const normalizedPath = normalizeMediaPath(parsed.pathname);
        const isLoopback = LOOPBACK_HOST_RE.test(parsed.hostname);
        const pageProtocol =
          typeof window !== 'undefined' && window.location?.protocol
            ? window.location.protocol
            : '';
        const pageHost =
          typeof window !== 'undefined' && window.location?.hostname
            ? window.location.hostname
            : '';
        const isBrowserOnNonLoopback = Boolean(pageHost) && !LOOPBACK_HOST_RE.test(pageHost);
        const isMixedContent = pageProtocol === 'https:' && parsed.protocol === 'http:';
        const isRailwayHost = parsed.hostname.toLowerCase().endsWith('.up.railway.app');

        // When using the Cloudflare same-origin API proxy (`base === ''`), rewrite Railway media URLs
        // to same-origin `/api/media/...` so logos, signatures & product images load on MTN/Airtel mobile data.
        if (isRailwayHost && !base && isBrowserOnNonLoopback) {
          return `${normalizedPath}${parsed.search}`;
        }

        if ((isLoopback && isBrowserOnNonLoopback) || isMixedContent) {
          if (base) {
            return `${base}${normalizedPath}${parsed.search}`;
          }
          if (isLoopback) {
            return `${normalizedPath}${parsed.search}`;
          }
          return `https://${parsed.host}${normalizedPath}${parsed.search}`;
        }

        // If configured API_BASE_URL differs from a loopback backend URL (e.g. production VITE_API_URL)
        if (isLoopback && base && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(base)) {
          return `${base}${normalizedPath}${parsed.search}`;
        }

        // Rewrite /storage/(logos|signatures)/... to /api/media/public/... even on the same origin
        if (normalizedPath !== parsed.pathname) {
          return `${parsed.origin}${normalizedPath}${parsed.search}`;
        }
      }
    } catch {
      // Leave unparseable strings untouched
    }
  }

  return trimmed;
}

/**
 * Returns the logo URL to display inside the application UI (navbar, overview,
 * settings profile banner, etc.): uses the tenant's uploaded logo when present,
 * falling back to the default application logo otherwise.
 */
export function getAppLogoUrl(tenant) {
  const custom = resolveMediaUrl(tenant?.logo_url);
  return custom || DEFAULT_APP_LOGO;
}

/**
 * Returns ONLY a user-uploaded tenant logo URL for printable/shared business
 * documents (invoices, quotations, and receipts). Never falls back to the
 * default application logo.
 */
export function getDocumentLogoUrl(tenantOrUrl) {
  const raw =
    typeof tenantOrUrl === 'string'
      ? tenantOrUrl
      : tenantOrUrl?.logo_url || '';
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) return '';
  if (DEFAULT_LOGO_PATHS.has(trimmed)) return '';
  for (const path of DEFAULT_LOGO_PATHS) {
    if (trimmed.endsWith(path)) return '';
  }
  return resolveMediaUrl(trimmed);
}

/**
 * Returns a resolved URL for the tenant's uploaded/drawn authorized signature
 * so it appears consistently on invoices, quotations, and receipts across all
 * devices and production environments.
 */
export function getDocumentSignatureUrl(tenantOrUrl) {
  const raw =
    typeof tenantOrUrl === 'string'
      ? tenantOrUrl
      : tenantOrUrl?.signature_url || '';
  return resolveMediaUrl(raw);
}

/**
 * Resolves a product's uploaded photo URL reliably across desktop, mobile,
 * and cross-origin Cloudflare + Railway deployments. Handles API media routes,
 * offline data/blob URLs, and legacy/stale loopback or /storage/products/ URLs.
 */
export function getProductImageUrl(productOrUrl, apiBaseUrl = API_BASE_URL) {
  if (!productOrUrl) return '';

  if (typeof productOrUrl === 'string') {
    const trimmed = productOrUrl.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('data:image/') || trimmed.startsWith('blob:')) return trimmed;
    if (trimmed.startsWith('products/')) {
      return resolveMediaUrl(`/storage/${trimmed}`, apiBaseUrl);
    }
    return resolveMediaUrl(trimmed, apiBaseUrl);
  }

  const rawUrl = typeof productOrUrl.image_url === 'string' ? productOrUrl.image_url.trim() : '';
  const rawPath = typeof productOrUrl.image_path === 'string' ? productOrUrl.image_path.trim() : '';

  if (rawUrl) {
    if (rawUrl.startsWith('data:image/') || rawUrl.startsWith('blob:')) {
      return rawUrl;
    }
    const resolved = resolveMediaUrl(rawUrl, apiBaseUrl);
    if (resolved) return resolved;
  }

  if (rawPath) {
    if (rawPath.startsWith('data:image/') || rawPath.startsWith('blob:')) {
      return rawPath;
    }
    if (productOrUrl.id && !/^https?:\/\//i.test(rawPath)) {
      return resolveMediaUrl(`/api/media/products/${productOrUrl.id}`, apiBaseUrl);
    }
    const normalizedInput = /^https?:\/\//i.test(rawPath) || rawPath.startsWith('/')
      ? rawPath
      : `/storage/${rawPath}`;
    return resolveMediaUrl(normalizedInput, apiBaseUrl);
  }

  return '';
}
