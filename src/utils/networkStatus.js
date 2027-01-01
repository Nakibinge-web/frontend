/**
 * Mobile-Data & Wi-Fi Resilient Network Connectivity Engine
 *
 * Mobile browsers (especially Android Chrome / iOS Safari / standalone PWAs on metered
 * cellular bundles such as Airtel daily data bundles) frequently report `navigator.onLine === false`
 * or fire transient `offline` events during Wi-Fi <-> cellular handovers, dual-SIM switching,
 * tower changes, or Android captive-portal validation delays — even while HTTPS requests to our
 * backend work normally.
 *
 * This module treats `navigator.onLine` as a hint only and verifies real server reachability via
 * a lightweight, zero-preflight `GET /api/health` probe before flagging the user offline.
 */

import { API_URL } from '../config/api';

const PROBE_TIMEOUT_MS = 8000;
const RETRY_DELAY_MS = 1000;

let verifiedOnlineOverride = false;
let confirmedOffline = false;
let inFlightProbe = null;
const listeners = new Set();

function rawNavigatorOffline() {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export function getEffectiveOnline() {
  if (verifiedOnlineOverride) return true;
  if (confirmedOffline) return false;
  return !rawNavigatorOffline();
}

export function isEffectiveOffline() {
  return !getEffectiveOnline();
}

function notifyListeners() {
  const online = getEffectiveOnline();
  listeners.forEach((fn) => {
    try {
      fn(online);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function subscribeNetworkStatus(listener) {
  if (typeof listener !== 'function') return () => {};
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Call whenever any real backend HTTP response succeeds (login, dashboard load, health probe, etc.).
 * Immediately clears any false-offline state reported by mobile OS / browser on cellular data.
 */
export function markNetworkReachable() {
  const prev = getEffectiveOnline();
  verifiedOnlineOverride = true;
  confirmedOffline = false;
  if (!prev) {
    notifyListeners();
  }
}

/**
 * Call only when real connectivity verification confirms the server cannot be reached.
 */
export function markNetworkUnreachable() {
  const prev = getEffectiveOnline();
  verifiedOnlineOverride = false;
  confirmedOffline = true;
  if (prev) {
    notifyListeners();
  }
}

/**
 * Called when the browser fires a native `online` event.
 */
export function markBrowserOnlineEvent() {
  const prev = getEffectiveOnline();
  confirmedOffline = false;
  if (!rawNavigatorOffline()) {
    verifiedOnlineOverride = false;
  } else {
    verifiedOnlineOverride = true;
  }
  if (!prev) {
    notifyListeners();
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function probeOnce(url, timeoutMs) {
  if (typeof fetch !== 'function') {
    return !rawNavigatorOffline();
  }

  let controller = null;
  let timer = null;

  try {
    if (typeof AbortController !== 'undefined') {
      controller = new AbortController();
      timer = setTimeout(() => {
        try {
          controller.abort();
        } catch {
          // Ignore abort errors
        }
      }, timeoutMs);
    }

    // Simple GET request (no custom headers -> avoids extra OPTIONS preflight on mobile data)
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      redirect: 'follow',
      ...(controller ? { signal: controller.signal } : {}),
    });

    if (!res) return false;

    const contentType =
      res.headers && typeof res.headers.get === 'function'
        ? String(res.headers.get('content-type') || '').toLowerCase()
        : '';

    // Reject HTML responses so carrier "buy data / captive portal" pages are never mistaken for API reachability
    if (contentType.includes('text/html')) {
      return false;
    }

    // Any non-HTML HTTP response from our backend (200 /api/health, or even 404 JSON pre-deploy) proves live internet
    return res.status >= 200 && res.status < 600;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Verify whether the backend is genuinely reachable over Wi-Fi or mobile data.
 * Deduplicates concurrent probes and supports retry for brief cellular handover drops.
 */
export async function verifyConnectivity({
  apiUrl = API_URL,
  timeoutMs = PROBE_TIMEOUT_MS,
  retries = 2,
  retryDelayMs = RETRY_DELAY_MS,
} = {}) {
  if (inFlightProbe) {
    return inFlightProbe;
  }

  const base = String(apiUrl || API_URL || '/api').replace(/\/+$/, '');

  inFlightProbe = (async () => {
    const totalAttempts = Math.max(1, Number(retries) + 1);

    for (let attempt = 0; attempt < totalAttempts; attempt += 1) {
      const probeUrl = `${base}/health?_t=${Date.now()}_${attempt}`;
      const reachable = await probeOnce(probeUrl, timeoutMs);
      if (reachable) {
        markNetworkReachable();
        return true;
      }

      if (attempt < totalAttempts - 1) {
        await sleep(retryDelayMs);
      }
    }

    markNetworkUnreachable();
    return false;
  })();

  try {
    return await inFlightProbe;
  } finally {
    inFlightProbe = null;
  }
}

export function __resetNetworkStatusForTests() {
  verifiedOnlineOverride = false;
  confirmedOffline = false;
  inFlightProbe = null;
  listeners.clear();
}
