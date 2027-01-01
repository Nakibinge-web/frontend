import React, { useState } from 'react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { OFFLINE_OP_TYPES } from '../../utils/offlineStore';
import { formatDateTime } from '../../utils/dateFormat';

const OP_TYPE_META = {
  [OFFLINE_OP_TYPES.POS_SALE]: { label: 'POS Sale', bg: '#dcfce7', color: '#166534', border: '#86efac' },
  [OFFLINE_OP_TYPES.ADD_PRODUCT]: { label: 'Add Product', bg: '#e0e7ff', color: '#3730a3', border: '#a5b4fc' },
  [OFFLINE_OP_TYPES.ADD_CATEGORY]: { label: 'Add Category', bg: '#fef3c7', color: '#92400e', border: '#fcd34d' },
};

export default function OfflineStatusBar({
  isOnline,
  checkingConnection = false,
  onRetryConnection,
  outboxItems = [],
  syncing = false,
  updateAvailable = false,
  onSyncNow,
  onDiscardItem,
  onApplyUpdate,
  onNavigate,
  onAddProduct,
  canSell = true,
  canAddProduct = true,
}) {
  const [showQueueModal, setShowQueueModal] = useState(false);

  const pendingCount = outboxItems.filter((i) => i.status === 'pending' || i.status === 'syncing').length;
  const failedCount = outboxItems.filter((i) => i.status === 'failed').length;
  const totalCount = outboxItems.length;

  const shouldShow = !isOnline || totalCount > 0 || syncing || updateAvailable;
  if (!shouldShow) return null;

  return (
    <>
      <div
        data-testid="pwa-status-banner"
        style={{
          marginBottom: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        {/* Offline or Pending Sync Banner */}
        {(!isOnline || totalCount > 0 || syncing) && (
          <div
            role="status"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '12px 16px',
              background: !isOnline ? '#fffbeb' : failedCount > 0 ? '#fef2f2' : '#eff6ff',
              border: `1px solid ${!isOnline ? '#fcd34d' : failedCount > 0 ? '#fecaca' : '#bfdbfe'}`,
              color: !isOnline ? '#92400e' : failedCount > 0 ? '#991b1b' : '#1e40af',
              borderRadius: 0,
              fontSize: 13,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: '1 1 280px', minWidth: 0 }}>
              <span
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: '50%',
                  background: !isOnline ? '#d97706' : failedCount > 0 ? '#dc2626' : '#2563eb',
                  flexShrink: 0,
                }}
              />
              <div style={{ minWidth: 0 }}>
                {!isOnline ? (
                  <>
                    <strong>Offline Mode</strong> — POS sales, adding products, and adding categories are available. Other operations require internet.
                    {totalCount > 0 && (
                      <span style={{ marginLeft: 6, fontWeight: 700 }}>
                        ({totalCount} queued for sync)
                      </span>
                    )}
                  </>
                ) : syncing ? (
                  <>
                    <strong>Syncing offline activity…</strong> Uploading {totalCount} queued item{totalCount === 1 ? '' : 's'} to server.
                  </>
                ) : failedCount > 0 ? (
                  <>
                    <strong>{failedCount} offline item{failedCount === 1 ? '' : 's'} need attention</strong>
                    {pendingCount > 0 ? ` (${pendingCount} more pending sync).` : '.'}
                  </>
                ) : (
                  <>
                    <strong>Back online</strong> — {pendingCount} offline item{pendingCount === 1 ? '' : 's'} ready to sync.
                  </>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {!isOnline && onRetryConnection && (
                <button
                  type="button"
                  data-testid="retry-connection-btn"
                  disabled={checkingConnection}
                  onClick={onRetryConnection}
                  style={{
                    padding: '5px 12px',
                    background: '#0B1F3A',
                    color: '#ffffff',
                    border: '1px solid #0B1F3A',
                    borderRadius: 0,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: checkingConnection ? 'wait' : 'pointer',
                  }}
                >
                  {checkingConnection ? 'Checking…' : 'Retry Connection'}
                </button>
              )}
              {!isOnline && canSell && onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('pos')}
                  style={{
                    padding: '5px 10px',
                    background: '#ffffff',
                    color: '#92400e',
                    border: '1px solid #f59e0b',
                    borderRadius: 0,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  POS
                </button>
              )}
              {!isOnline && canAddProduct && onAddProduct && (
                <button
                  type="button"
                  onClick={onAddProduct}
                  style={{
                    padding: '5px 10px',
                    background: '#ffffff',
                    color: '#92400e',
                    border: '1px solid #f59e0b',
                    borderRadius: 0,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  + Add Product
                </button>
              )}
              {totalCount > 0 && (
                <button
                  type="button"
                  data-testid="view-offline-queue-btn"
                  onClick={() => setShowQueueModal(true)}
                  style={{
                    padding: '5px 10px',
                    background: '#ffffff',
                    color: '#0f172a',
                    border: '1px solid #cbd5e1',
                    borderRadius: 0,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Queue ({totalCount})
                </button>
              )}
              {isOnline && totalCount > 0 && onSyncNow && (
                <button
                  type="button"
                  data-testid="sync-offline-now-btn"
                  disabled={syncing}
                  onClick={() => onSyncNow({ includeFailed: true })}
                  style={{
                    padding: '5px 12px',
                    background: '#0f172a',
                    color: '#ffffff',
                    border: '1px solid #0f172a',
                    borderRadius: 0,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: syncing ? 'wait' : 'pointer',
                  }}
                >
                  {syncing ? 'Syncing…' : failedCount > 0 ? 'Retry Sync' : 'Sync Now'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* App Update Available Banner */}
        {updateAvailable && onApplyUpdate && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '10px 16px',
              background: '#f0fdf4',
              border: '1px solid #86efac',
              color: '#166534',
              borderRadius: 0,
              fontSize: 13,
            }}
          >
            <span>
              <strong>Update available:</strong> A newer version of Catalog Plus has been downloaded.
            </span>
            <button
              type="button"
              onClick={onApplyUpdate}
              style={{
                padding: '5px 12px',
                background: '#166534',
                color: '#ffffff',
                border: 'none',
                borderRadius: 0,
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Reload App
            </button>
          </div>
        )}
      </div>

      {/* Offline Queue Inspector Modal */}
      <Modal
        isOpen={showQueueModal}
        onClose={() => setShowQueueModal(false)}
        title={`Offline Sync Queue (${totalCount})`}
        size="md"
        footer={
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', width: '100%' }}>
            <Button type="button" variant="secondary" onClick={() => setShowQueueModal(false)} style={{ borderRadius: 0 }}>
              Close
            </Button>
            {isOnline && totalCount > 0 && onSyncNow && (
              <Button
                type="button"
                variant="primary"
                loading={syncing}
                onClick={() => onSyncNow({ includeFailed: true })}
                style={{ borderRadius: 0 }}
              >
                {syncing ? 'Syncing…' : 'Sync All Now'}
              </Button>
            )}
          </div>
        }
      >
        {outboxItems.length === 0 ? (
          <div style={{ padding: '24px 12px', textAlign: 'center', color: '#64748b', fontSize: 13.5 }}>
            All offline operations are synced.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 420, overflowY: 'auto' }}>
            <div style={{ fontSize: 12.5, color: '#475569', lineHeight: 1.5 }}>
              Items sync in dependency order: <strong>Categories → Products → POS Sales</strong>.
            </div>
            {outboxItems.map((item) => {
              const meta = OP_TYPE_META[item.type] || {
                label: item.type,
                bg: '#f1f5f9',
                color: '#334155',
                border: '#cbd5e1',
              };
              const isFailed = item.status === 'failed';
              return (
                <div
                  key={item.id}
                  data-testid={`offline-queue-item-${item.id}`}
                  style={{
                    padding: '12px 14px',
                    background: isFailed ? '#fef2f2' : '#f8fafc',
                    border: `1px solid ${isFailed ? '#fecaca' : '#e2e8f0'}`,
                    borderRadius: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        padding: '2px 8px',
                        background: meta.bg,
                        color: meta.color,
                        border: `1px solid ${meta.border}`,
                        textTransform: 'uppercase',
                      }}
                    >
                      {meta.label}
                    </span>
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 600,
                        color: isFailed ? '#b91c1c' : item.status === 'syncing' ? '#2563eb' : '#92400e',
                        textTransform: 'capitalize',
                      }}
                    >
                      {item.status}
                    </span>
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: '#0f172a' }}>{item.summary}</div>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>
                    Recorded: {item.createdAt ? formatDateTime(item.createdAt) : '—'}
                  </div>
                  {item.lastError && (
                    <div
                      style={{
                        fontSize: 12,
                        color: '#b91c1c',
                        background: '#ffffff',
                        border: '1px solid #fecaca',
                        padding: '6px 8px',
                      }}
                    >
                      {item.lastError}
                    </div>
                  )}
                  {isFailed && onDiscardItem && (
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2 }}>
                      <button
                        type="button"
                        onClick={() => onDiscardItem(item.id)}
                        style={{
                          padding: '4px 10px',
                          background: '#ffffff',
                          color: '#dc2626',
                          border: '1px solid #fca5a5',
                          borderRadius: 0,
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        Discard Failed Item
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Modal>
    </>
  );
}
