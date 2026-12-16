import { useState, useEffect, useCallback } from 'react';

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

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false
  );

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);

    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  return isOnline;
}

export function usePwa() {
  const isOnline = useOnlineStatus();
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
    isInstalled,
    canNativeInstall: Boolean(installEvent),
    updateAvailable: Boolean(updateRegistration),
    platform,
    promptInstall,
    applyUpdate,
  };
}
