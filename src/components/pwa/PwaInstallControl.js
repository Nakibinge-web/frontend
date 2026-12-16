import React, { useState } from 'react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { usePwa } from '../../hooks/usePwa';

/**
 * Cross-device PWA Install button + guided installation modal
 * Works on Android, iPhone/iPad (Safari), Windows, macOS, Linux, and tablets.
 */
export default function PwaInstallControl({ variant = 'sidebar', style = {}, className = '' }) {
  const { isInstalled, canNativeInstall, platform, promptInstall } = usePwa();
  const [showGuide, setShowGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  if (isInstalled) {
    if (variant === 'sidebar') {
      return (
        <div
          data-testid="pwa-installed-badge"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 10px',
            border: '1px solid #bbf7d0',
            background: '#f0fdf4',
            color: '#166534',
            fontSize: 12,
            fontWeight: 600,
            borderRadius: 0,
            ...style,
          }}
        >
          <img
            src="/icons/icon-192.png"
            alt="Catalog Plus App"
            style={{ width: 20, height: 20, background: '#ffffff', border: '1px solid #e2e8f0', flexShrink: 0 }}
          />
          <span>App Installed</span>
        </div>
      );
    }
    return null;
  }

  const handleInstallClick = async () => {
    if (canNativeInstall) {
      setInstalling(true);
      try {
        const res = await promptInstall();
        if (res.outcome === 'manual') {
          setShowGuide(true);
        }
      } finally {
        setInstalling(false);
      }
      return;
    }
    setShowGuide(true);
  };

  const buttonNode =
    variant === 'sidebar' ? (
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={handleInstallClick}
        disabled={installing}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '10px 12px',
          background: '#0f172a',
          color: '#ffffff',
          border: '1px solid #0f172a',
          borderRadius: 0,
          cursor: installing ? 'wait' : 'pointer',
          fontSize: 12.5,
          fontWeight: 600,
          textAlign: 'left',
          transition: 'background 0.15s ease',
          ...style,
        }}
        onMouseEnter={(e) => { e.currentTarget.style.background = '#1e293b'; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = '#0f172a'; }}
      >
        <img
          src="/icons/icon-192.png"
          alt="Install Catalog Plus"
          style={{
            width: 24,
            height: 24,
            background: '#ffffff',
            border: '1px solid rgba(255,255,255,0.2)',
            flexShrink: 0,
            objectFit: 'contain',
          }}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ lineHeight: 1.2 }}>{installing ? 'Installing…' : 'Install App'}</div>
          <div style={{ fontSize: 10.5, color: '#cbd5e1', fontWeight: 400, marginTop: 2 }}>
            Phone, Tablet &amp; PC
          </div>
        </div>
      </button>
    ) : (
      <button
        type="button"
        data-testid="pwa-install-btn"
        className={className}
        onClick={handleInstallClick}
        disabled={installing}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          padding: '9px 14px',
          background: '#ffffff',
          color: '#0B1F3A',
          border: '1px solid #cbd5e1',
          borderRadius: 0,
          cursor: installing ? 'wait' : 'pointer',
          fontSize: 13,
          fontWeight: 600,
          fontFamily: "'Nunito Sans', sans-serif",
          ...style,
        }}
      >
        <img
          src="/icons/icon-192.png"
          alt=""
          style={{ width: 18, height: 18, background: '#ffffff', objectFit: 'contain' }}
        />
        <span>{installing ? 'Installing…' : 'Install App on Device'}</span>
      </button>
    );

  return (
    <>
      {buttonNode}

      <Modal
        isOpen={showGuide}
        onClose={() => setShowGuide(false)}
        title="Install Catalog Plus App"
        size="sm"
        footer={
          <Button type="button" variant="primary" onClick={() => setShowGuide(false)} style={{ borderRadius: 0 }}>
            Got it
          </Button>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              padding: 14,
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 0,
            }}
          >
            <img
              src="/icons/icon-192.png"
              alt="Catalog Plus App Icon"
              style={{
                width: 56,
                height: 56,
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                objectFit: 'contain',
                flexShrink: 0,
              }}
            />
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Catalog Plus — Inventory &amp; POS</div>
              <div style={{ fontSize: 12.5, color: '#475569', marginTop: 3, lineHeight: 1.45 }}>
                Install on your phone, tablet, or computer for instant launch and offline POS sales, adding products, and adding categories.
              </div>
            </div>
          </div>

          {platform.isIos ? (
            <div style={{ fontSize: 13.5, color: '#1e293b', lineHeight: 1.6 }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>On iPhone / iPad (Safari):</div>
              <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <li>Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> in the top-right corner.</li>
              </ol>
            </div>
          ) : platform.isAndroid ? (
            <div style={{ fontSize: 13.5, color: '#1e293b', lineHeight: 1.6 }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>On Android (Chrome / Edge):</div>
              <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <li>Tap the <strong>Menu (⋮)</strong> button in the top-right corner of your browser.</li>
                <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                <li>Confirm by tapping <strong>Install</strong>.</li>
              </ol>
            </div>
          ) : (
            <div style={{ fontSize: 13.5, color: '#1e293b', lineHeight: 1.6 }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>On PC / Mac (Chrome or Edge):</div>
              <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <li>Look for the <strong>Install App</strong> icon on the right side of the browser address bar.</li>
                <li>Or open the browser menu (<strong>⋮</strong>) → <strong>Cast, save, and share</strong> → <strong>Install page as app</strong>.</li>
                <li>Click <strong>Install</strong> to add Catalog Plus to your desktop and Start Menu / Dock.</li>
              </ol>
            </div>
          )}

          <div
            style={{
              padding: '10px 12px',
              background: '#eff6ff',
              border: '1px solid #bfdbfe',
              color: '#1e3a8a',
              fontSize: 12.5,
              lineHeight: 1.45,
            }}
          >
            <strong>Offline Capabilities:</strong> Making POS sales, adding products, and adding categories work offline and sync automatically once you reconnect. All other modules require an internet connection.
          </div>
        </div>
      </Modal>
    </>
  );
}
