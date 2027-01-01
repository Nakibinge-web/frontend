import React, { useEffect, useRef, useState } from 'react';
import { detectStandaloneMode } from '../../hooks/usePwa';
import { isEffectiveOffline, verifyConnectivity } from '../../utils/networkStatus';

const PULL_DEADZONE_PX = 10;
const PULL_THRESHOLD_PX = 72;
const PULL_MAX_PX = 112;
const PULL_RESISTANCE = 0.52;

function isIgnoredPullTarget(target) {
  if (!target || typeof target.closest !== 'function') return false;
  return Boolean(
    target.closest(
      'canvas, input, textarea, select, [contenteditable="true"], [role="dialog"], .modal-overlay-responsive, .dash-sidebar.open'
    )
  );
}

function getWindowScrollTop() {
  if (typeof window === 'undefined') return 0;
  return Math.max(
    window.scrollY || 0,
    document.documentElement?.scrollTop || 0,
    document.body?.scrollTop || 0
  );
}

function hasScrolledAncestor(target) {
  let node = target;
  while (node && node !== document.body && node !== document.documentElement) {
    if (node.scrollTop && node.scrollTop > 0) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

async function performAppRefresh(reloadFn) {
  // 1. If genuinely flagged offline, do a quick live check first so we never reload into a blank error page
  if (isEffectiveOffline()) {
    const reachable = await verifyConnectivity({ retries: 0, timeoutMs: 2500 });
    if (!reachable) {
      window.dispatchEvent(new CustomEvent('pwa_pull_to_refresh', { detail: { online: false } }));
      return { reloaded: false, offline: true };
    }
  }

  // 2. Ask the Service Worker to check for a freshly deployed version (capped at 400ms so reload feels instant)
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await Promise.race([
        navigator.serviceWorker.getRegistration(),
        new Promise((resolve) => setTimeout(() => resolve(null), 400)),
      ]);
      if (reg) {
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        } else if (typeof reg.update === 'function') {
          await Promise.race([
            reg.update().catch(() => {}),
            new Promise((resolve) => setTimeout(resolve, 400)),
          ]);
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        }
      }
    } catch {
      // Proceed straight to reload if SW check fails
    }
  }

  window.dispatchEvent(new CustomEvent('pwa_pull_to_refresh', { detail: { online: true } }));

  if (typeof reloadFn === 'function') {
    reloadFn();
  } else if (typeof window !== 'undefined' && window.location && typeof window.location.reload === 'function') {
    window.location.reload();
  }
  return { reloaded: true, offline: false };
}

/**
 * Native-feeling Pull-to-Refresh for iPhone/iPad Home Screen PWAs (and Android standalone PWAs).
 *
 * iOS WebKit disables Safari's built-in pull-to-refresh when a web app is launched in
 * `display: standalone` mode from the Home Screen. This component restores pull-down
 * refresh cleanly at the top of the viewport without interfering with normal scrolling,
 * modals, inputs, or signature drawing canvases.
 */
export default function PullToRefresh({ forceEnabled = false, onRefresh = null }) {
  const [enabled, setEnabled] = useState(() => Boolean(forceEnabled || detectStandaloneMode()));
  const [pullDistance, setPullDistance] = useState(0);
  const [phase, setPhase] = useState('idle'); // 'idle' | 'pulling' | 'ready' | 'refreshing' | 'offline'

  const gestureRef = useRef({
    active: false,
    engaged: false,
    startX: 0,
    startY: 0,
    distance: 0,
  });
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    setEnabled(Boolean(forceEnabled || detectStandaloneMode()));
  }, [forceEnabled]);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return undefined;

    const resetGesture = () => {
      gestureRef.current.active = false;
      gestureRef.current.engaged = false;
      gestureRef.current.distance = 0;
      setPullDistance(0);
      setPhase('idle');
    };

    const handleTouchStart = (e) => {
      if (phaseRef.current === 'refreshing') return;
      if (!e.touches || e.touches.length !== 1) return;
      if (isIgnoredPullTarget(e.target)) return;
      if (getWindowScrollTop() > 0 || hasScrolledAncestor(e.target)) return;

      const touch = e.touches[0];
      gestureRef.current = {
        active: true,
        engaged: false,
        startX: touch.clientX,
        startY: touch.clientY,
        distance: 0,
      };
    };

    const handleTouchMove = (e) => {
      const g = gestureRef.current;
      if (!g.active || phaseRef.current === 'refreshing') return;
      if (!e.touches || e.touches.length !== 1) {
        resetGesture();
        return;
      }

      const touch = e.touches[0];
      const deltaY = touch.clientY - g.startY;
      const deltaX = Math.abs(touch.clientX - g.startX);

      // Cancel cleanly if user scrolls up, swipes horizontally, or page is no longer at the top
      if (!g.engaged) {
        if (deltaY <= 0 || getWindowScrollTop() > 0) {
          g.active = false;
          return;
        }
        if (deltaX > deltaY * 0.75) {
          g.active = false;
          return;
        }
        if (deltaY < PULL_DEADZONE_PX) {
          return;
        }
        g.engaged = true;
      }

      if (deltaY <= PULL_DEADZONE_PX) {
        g.distance = 0;
        setPullDistance(0);
        setPhase('idle');
        return;
      }

      if (e.cancelable) {
        e.preventDefault();
      }

      const damped = Math.min(PULL_MAX_PX, (deltaY - PULL_DEADZONE_PX) * PULL_RESISTANCE);
      g.distance = damped;
      setPullDistance(damped);

      const nextPhase = damped >= PULL_THRESHOLD_PX ? 'ready' : 'pulling';
      if (nextPhase !== phaseRef.current) {
        if (nextPhase === 'ready' && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(10);
          } catch {
            // Ignore unsupported vibration errors
          }
        }
        setPhase(nextPhase);
      }
    };

    const handleTouchEnd = async () => {
      const g = gestureRef.current;
      if (!g.active) return;

      const finalDistance = g.distance;
      g.active = false;
      g.engaged = false;
      g.distance = 0;

      if (finalDistance >= PULL_THRESHOLD_PX) {
        setPhase('refreshing');
        setPullDistance(PULL_THRESHOLD_PX);

        const result = await performAppRefresh(onRefreshRef.current);
        if (result.offline) {
          setPhase('offline');
          setTimeout(() => {
            setPullDistance(0);
            setPhase('idle');
          }, 1400);
        } else if (typeof onRefreshRef.current === 'function') {
          // Custom refresh callback (e.g. unit tests) finishes cleanly without full reload
          setTimeout(() => {
            setPullDistance(0);
            setPhase('idle');
          }, 250);
        }
      } else {
        setPullDistance(0);
        setPhase('idle');
      }
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', resetGesture, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', resetGesture);
    };
  }, [enabled]);

  if (!enabled || (phase === 'idle' && pullDistance <= 0)) {
    return null;
  }

  const progress = Math.min(1, pullDistance / PULL_THRESHOLD_PX);
  const rotation = phase === 'ready' ? 180 : Math.round(progress * 180);

  let label = 'Pull down to refresh';
  if (phase === 'ready') label = 'Release to refresh';
  else if (phase === 'refreshing') label = 'Refreshing…';
  else if (phase === 'offline') label = 'Offline — showing saved data';

  return (
    <div
      className={`pwa-ptr-indicator is-${phase}`}
      data-testid="pwa-pull-to-refresh-indicator"
      role="status"
      aria-live="polite"
      style={{
        transform: `translate(-50%, ${Math.round(Math.min(pullDistance, PULL_THRESHOLD_PX) - 20)}px)`,
        opacity: phase === 'refreshing' || phase === 'offline' ? 1 : Math.max(0.25, progress),
      }}
    >
      <span className="pwa-ptr-icon" aria-hidden="true">
        {phase === 'refreshing' ? (
          <i className="fa-solid fa-arrows-rotate fa-spin" />
        ) : phase === 'offline' ? (
          <i className="fa-solid fa-wifi" />
        ) : (
          <i
            className="fa-solid fa-arrow-down"
            style={{ transform: `rotate(${rotation}deg)`, transition: 'transform 0.14s ease' }}
          />
        )}
      </span>
      <span className="pwa-ptr-label">{label}</span>
    </div>
  );
}
