// PWA Service Worker Registration Utility (Vite-compatible)

export function register(config = {}) {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  // Register in production builds (and allow localhost/preview testing when PROD is true)
  if (!import.meta.env.PROD) {
    return;
  }

  window.addEventListener('load', () => {
    const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
    const swUrl = `${base}/service-worker.js`;

    navigator.serviceWorker
      .register(swUrl, { scope: '/', updateViaCache: 'none' })
      .then((registration) => {
        // Trigger update checks whenever the user returns to the app (including iOS standalone pageshow)
        const triggerUpdateCheck = () => {
          if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
            registration.update().catch(() => {});
          }
        };
        document.addEventListener('visibilitychange', triggerUpdateCheck);
        window.addEventListener('pageshow', triggerUpdateCheck);

        registration.onupdatefound = () => {
          const installingWorker = registration.installing;
          if (!installingWorker) return;

          installingWorker.onstatechange = () => {
            if (installingWorker.state === 'installed') {
              if (navigator.serviceWorker.controller) {
                window.dispatchEvent(
                  new CustomEvent('pwa_update_available', { detail: { registration } })
                );
                if (typeof config.onUpdate === 'function') {
                  config.onUpdate(registration);
                }
              } else if (typeof config.onSuccess === 'function') {
                config.onSuccess(registration);
              }
            }
          };
        };
      })
      .catch((error) => {
        console.warn('[PWA] Service worker registration failed:', error);
      });

    // Forward Background Sync messages from SW to application sync engine
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event?.data?.type === 'SYNC_OFFLINE_QUEUE') {
        window.dispatchEvent(new CustomEvent('stockpro_offline_sync_request'));
      }
    });
  });
}

export async function requestBackgroundSync() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
  try {
    const registration = await navigator.serviceWorker.ready;
    if (registration && 'sync' in registration) {
      await registration.sync.register('stockpro-offline-sync');
      return true;
    }
  } catch {
    // Background Sync API not supported (e.g. Safari/Firefox) — online event handles sync
  }
  return false;
}

export function unregister() {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.ready
      .then((registration) => registration.unregister())
      .catch((error) => {
        console.error(error.message);
      });
  }
}
