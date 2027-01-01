import { useState, useEffect, useCallback, useRef } from 'react';
import {
  getEffectiveOnline,
  markBrowserOnlineEvent,
  markNetworkUnreachable,
  subscribeNetworkStatus,
  verifyConnectivity,
} from '../utils/networkStatus';

// Capture beforeinstallprompt globally on module load so early browser events are never missed
let deferredInstallPrompt = null;
const promptListeners = new Set();

function notifyPromptListeners() {
  promptListeners.forEach((fn) => {
    try {
      fn(deferredInstallPrompt);
    } catch {
      // Ignore subscriber errors
    }
  });
}

if (typeof window !== 'undefined' && !window.__spPwaPromptInitialized) {
  window.__spPwaPromptInitialized = true;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    notifyPromptListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    notifyPromptListeners();
  });
}

export function detectStandaloneMode() {
  if (typeof window === 'undefined') return false;
  try {
    const mq =
      typeof window.matchMedia === 'function' &&
      (window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: window-controls-overlay)').matches);
    const iosStandalone = window.navigator?.standalone === true;
    return Boolean(mq || iosStandalone);
  } catch {
    return false;
  }
}

export function detectDevicePlatform() {
  if (typeof navigator === 'undefined') return { isIos: false, isAndroid: false, isDesktop: true };
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isDesktop = !isIos && !isAndroid;
  return { isIos, isAndroid, isDesktop };
}

const OFFLINE_RECHECK_BACKOFF_MS = [3000, 6000, 15000];

/**
 * Tracks live connectivity across Wi-Fi and mobile data (Airtel, MTN, etc.).
 *
 * Instead of blindly locking the app into Offline Mode whenever `navigator.onLine`
 * reports `false` (common on metered cellular bundles and Wi-Fi <-> cellular switches),
 * verifies actual backend reachability via `/api/health` and self-recovers automatically.
 */
export function useOnlineStatus({
  enableAutoProbe = import.meta.env.MODE !== 'test',
  probeOptions,
} = {}) {
  const [isOnline, setIsOnline] = useState(() => getEffectiveOnline());
  const isOnlineRef = useRef(isOnline);
  isOnlineRef.current = isOnline;

  useEffect(() => {
    const syncState = (online) => {
      setIsOnline(Boolean(online));
    };

    const unsubscribe = subscribeNetworkStatus(syncState);

    const handleOnline = () => {
      markBrowserOnlineEvent();
      setIsOnline(true);
    };

    const handleOffline = () => {
      if (!enableAutoProbe) {
        markNetworkUnreachable();
        setIsOnline(false);
        return;
      }

      // On real mobile devices (e.g. Airtel mobile data / Wi-Fi handover), verify real server
      // reachability before flagging the user offline so working cellular data is never blocked.
      verifyConnectivity({ retries: 1, ...(probeOptions || {}) }).then((reachable) => {
        setIsOnline(reachable);
      });
    };

    const handleConnectionChange = () => {
      if (!enableAutoProbe) return;
      verifyConnectivity({ retries: 1, ...(probeOptions || {}) }).then((reachable) => {
        setIsOnline(reachable);
      });
    };

    const handleResumeCheck = () => {
      if (!enableAutoProbe) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (!isOnlineRef.current || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        verifyConnectivity({ retries: 0, ...(probeOptions || {}) }).then((reachable) => {
          setIsOnline(reachable);
        });
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('focus', handleResumeCheck);
    window.addEventListener('pageshow', handleResumeCheck);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleResumeCheck);
    }

    const connection =
      typeof navigator !== 'undefined'
        ? navigator.connection || navigator.mozConnection || navigator.webkitConnection
        : null;
    if (connection && typeof connection.addEventListener === 'function') {
      connection.addEventListener('change', handleConnectionChange);
    }

    // If the browser booted with `navigator.onLine === false` (frequent on Android/iOS cellular bundles),
    // verify real reachability immediately instead of trapping the user in Offline Mode.
    if (enableAutoProbe && !getEffectiveOnline()) {
      verifyConnectivity({ retries: 2, ...(probeOptions || {}) }).then((reachable) => {
        setIsOnline(reachable);
      });
    }

    // While flagged offline on a visible screen (e.g. iPhone user just toggled Mobile Data ON),
    // re-check quickly (3s -> 6s -> 15s) so recovery happens automatically without waiting for OS `online` event.
    let recheckTimer = null;
    let recheckStep = 0;
    const scheduleNextOfflineCheck = () => {
      if (!enableAutoProbe) return;
      const delay = OFFLINE_RECHECK_BACKOFF_MS[Math.min(recheckStep, OFFLINE_RECHECK_BACKOFF_MS.length - 1)];
      recheckTimer = setTimeout(async () => {
        if (!isOnlineRef.current && (typeof document === 'undefined' || document.visibilityState !== 'hidden')) {
          const reachable = await verifyConnectivity({ retries: 0, ...(probeOptions || {}) });
          setIsOnline(reachable);
          recheckStep = reachable ? 0 : recheckStep + 1;
        } else {
          recheckStep = 0;
        }
        scheduleNextOfflineCheck();
      }, delay);
    };
    if (enableAutoProbe) {
      scheduleNextOfflineCheck();
    }

    return () => {
      unsubscribe();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('focus', handleResumeCheck);
      window.removeEventListener('pageshow', handleResumeCheck);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleResumeCheck);
      }
      if (connection && typeof connection.removeEventListener === 'function') {
        connection.removeEventListener('change', handleConnectionChange);
      }
      if (recheckTimer) clearTimeout(recheckTimer);
    };
  }, [enableAutoProbe, probeOptions]);

  return isOnline;
}

export function usePwa(options = {}) {
  const isOnline = useOnlineStatus(options);
  const [checkingConnection, setCheckingConnection] = useState(false);
  const [installEvent, setInstallEvent] = useState(() => deferredInstallPrompt);
  const [isInstalled, setIsInstalled] = useState(() => detectStandaloneMode());
  const [updateRegistration, setUpdateRegistration] = useState(null);

  const platform = detectDevicePlatform();

  useEffect(() => {
    const listener = (evt) => setInstallEvent(evt);
    promptListeners.add(listener);

    const handleInstalled = () => {
      setIsInstalled(true);
      setInstallEvent(null);
    };

    const handleUpdate = (e) => {
      if (e?.detail?.registration) {
        setUpdateRegistration(e.detail.registration);
      }
    };

    window.addEventListener('appinstalled', handleInstalled);
    window.addEventListener('pwa_update_available', handleUpdate);

    return () => {
      promptListeners.delete(listener);
      window.removeEventListener('appinstalled', handleInstalled);
      window.removeEventListener('pwa_update_available', handleUpdate);
    };
  }, []);

  const recheckConnection = useCallback(async () => {
    setCheckingConnection(true);
    try {
      return await verifyConnectivity({ retries: 1 });
    } finally {
      setCheckingConnection(false);
    }
  }, []);

  const promptInstall = useCallback(async () => {
    const evt = installEvent || deferredInstallPrompt;
    if (!evt || typeof evt.prompt !== 'function') {
      return { outcome: 'manual' };
    }
    try {
      await evt.prompt();
      const choice = await evt.userChoice;
      if (choice?.outcome === 'accepted') {
        deferredInstallPrompt = null;
        setInstallEvent(null);
        setIsInstalled(true);
      }
      return { outcome: choice?.outcome || 'dismissed' };
    } catch {
      return { outcome: 'manual' };
    }
  }, [installEvent]);

  const applyUpdate = useCallback(() => {
    try {
      if (updateRegistration?.waiting) {
        updateRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    } catch {
      // Ignore postMessage failure
    }
    window.location.reload();
  }, [updateRegistration]);

  return {
    isOnline,
    checkingConnection,
    recheckConnection,
    isInstalled,
    canNativeInstall: Boolean(installEvent),
    updateAvailable: Boolean(updateRegistration),
    platform,
    promptInstall,
    applyUpdate,
  };
}
