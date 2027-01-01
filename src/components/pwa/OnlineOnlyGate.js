import React from 'react';
import Button from '../ui/Button';

/**
 * Shown when the user is offline and opens a module that is strictly online-only.
 * Guides them to the 3 supported offline operations: POS sales, adding products, and adding categories.
 */
export default function OnlineOnlyGate({
  featureName = 'This section',
  onNavigate,
  onAddProduct,
  onRetryConnection,
  checkingConnection = false,
  canSell = true,
  canAddProduct = true,
  canViewCategories = true,
}) {
  return (
    <div
      data-testid="online-only-gate"
      style={{
        maxWidth: 640,
        margin: '36px auto',
        padding: '36px 28px',
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderTop: '4px solid #0f172a',
        borderRadius: 0,
        textAlign: 'center',
        boxShadow: '0 4px 16px rgba(15, 23, 42, 0.06)',
      }}
    >
      <div
        style={{
          width: 56,
          height: 56,
          margin: '0 auto 16px',
          background: '#fffbeb',
          border: '1px solid #fcd34d',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#b45309',
        }}
      >
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="1" y1="1" x2="23" y2="23" />
          <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55" />
          <path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39" />
          <path d="M10.71 5.05A16 16 0 0 1 22.58 9" />
          <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88" />
          <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
          <line x1="12" y1="20" x2="12.01" y2="20" />
        </svg>
      </div>

      <div
        style={{
          fontSize: 11,
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
          color: '#b45309',
          marginBottom: 6,
        }}
      >
        Internet Connection Required
      </div>

      <h2 style={{ margin: '0 0 10px', fontSize: 21, fontWeight: 700, color: '#0f172a' }}>
        {featureName} is online-only
      </h2>

      <p style={{ margin: '0 auto 24px', maxWidth: 480, fontSize: 14, color: '#475569', lineHeight: 1.6 }}>
        You are currently offline. To keep your business records accurate, only{' '}
        <strong>making sales from the POS</strong>, <strong>adding products</strong>, and{' '}
        <strong>adding categories</strong> work offline. Reconnect to the internet to use{' '}
        {featureName.toLowerCase()}.
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
        {onRetryConnection && (
          <Button
            type="button"
            variant="primary"
            data-testid="gate-retry-connection-btn"
            loading={checkingConnection}
            onClick={onRetryConnection}
            style={{ borderRadius: 0 }}
          >
            {checkingConnection ? 'Checking Connection…' : 'Retry Connection'}
          </Button>
        )}
        {canSell && onNavigate && (
          <Button
            type="button"
            variant={onRetryConnection ? 'secondary' : 'primary'}
            onClick={() => onNavigate('pos')}
            style={{ borderRadius: 0 }}
          >
            Open POS Terminal
          </Button>
        )}
        {canAddProduct && onAddProduct && (
          <Button
            type="button"
            variant="secondary"
            onClick={onAddProduct}
            style={{ borderRadius: 0 }}
          >
            + Add Product
          </Button>
        )}
        {canViewCategories && onNavigate && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => onNavigate('categories')}
            style={{ borderRadius: 0 }}
          >
            Categories
          </Button>
        )}
      </div>
    </div>
  );
}
