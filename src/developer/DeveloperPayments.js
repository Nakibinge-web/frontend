import React, { useState, useEffect, useCallback } from 'react';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';
import developerApi from './developerApi';
import { formatDateTime } from '../utils/dateFormat';

export default function DeveloperPayments({ token, onNotify, initialStatus = 'failed' }) {
  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState({ total: 0, failed: 0, failed_24h: 0, successful: 0, pending: 0 });
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ current_page: 1, total: 0, last_page: 1, per_page: 25 });

  // Filters — defaults to failed payments so developers immediately spot failed checkout attempts
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [gatewayFilter, setGatewayFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [inspectPayment, setInspectPayment] = useState(null);

  const fetchPayments = useCallback(async () => {
    try {
      setLoading(true);
      const res = await developerApi.getPayments(token, {
        status: statusFilter,
        gateway: gatewayFilter,
        search,
        page,
        per_page: 25,
      });

      if (res.success) {
        setPayments(res.data || []);
        if (res.summary) setSummary(res.summary);
        if (res.pagination) setPagination(res.pagination);
      } else if (onNotify) {
        onNotify(res.message || 'Failed to load payment transactions.', 'error');
      }
    } catch (err) {
      if (onNotify) {
        onNotify(err.message || 'Error communicating with payments API.', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [token, statusFilter, gatewayFilter, search, page, onNotify]);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  const statusBadgeVariant = (category) => {
    if (category === 'failed') return 'danger';
    if (category === 'successful') return 'success';
    return 'warning';
  };

  const cardStyle = {
    backgroundColor: '#ffffff',
    borderRadius: 0,
    border: '1px solid #e2e8f0',
    padding: '16px 18px',
  };

  return (
    <div data-testid="developer-payments-view" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: 700, color: '#0f172a', margin: '0 0 4px 0' }}>
            Payment Attempts &amp; Failed Payments
          </h1>
          <p style={{ fontSize: '13.5px', color: '#64748b', margin: 0 }}>
            Monitor failed customer subscription payments across NexumPay and MTN MoMo with exact failure reasons.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={fetchPayments} loading={loading}>
          ↻ Refresh Payments
        </Button>
      </div>

      {/* KPI Summary Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '14px' }}>
        <div
          style={{ ...cardStyle, borderTop: '3px solid #dc2626', cursor: 'pointer' }}
          onClick={() => { setStatusFilter('failed'); setPage(1); }}
        >
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Failed Payments
          </div>
          <div data-testid="dev-payments-failed-count" style={{ fontSize: '26px', fontWeight: 800, color: '#dc2626', marginTop: '4px' }}>
            {loading ? '...' : summary.failed}
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
            <strong>{summary.failed_24h}</strong> in last 24h
          </div>
        </div>

        <div
          style={{ ...cardStyle, borderTop: '3px solid #16a34a', cursor: 'pointer' }}
          onClick={() => { setStatusFilter('successful'); setPage(1); }}
        >
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Successful Payments
          </div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: '#16a34a', marginTop: '4px' }}>
            {loading ? '...' : summary.successful}
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
            Confirmed collections
          </div>
        </div>

        <div
          style={{ ...cardStyle, borderTop: '3px solid #d97706', cursor: 'pointer' }}
          onClick={() => { setStatusFilter('pending'); setPage(1); }}
        >
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Pending Payments
          </div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: '#d97706', marginTop: '4px' }}>
            {loading ? '...' : summary.pending}
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
            Awaiting PIN / callback
          </div>
        </div>

        <div
          style={{ ...cardStyle, borderTop: '3px solid #0f172a', cursor: 'pointer' }}
          onClick={() => { setStatusFilter('all'); setPage(1); }}
        >
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Total Attempts
          </div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
            {loading ? '...' : summary.total}
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
            All gateways combined
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: 0,
        border: '1px solid #e2e8f0',
        padding: '14px 16px',
        display: 'flex',
        flexWrap: 'wrap',
        gap: '10px',
        alignItems: 'center',
      }}>
        <div style={{ flex: '1 1 240px', minWidth: '180px' }}>
          <input
            type="text"
            placeholder="Search by user, business, email, phone, ref, or failure reason..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: 0,
              border: '1px solid #cbd5e1',
              fontSize: '13.5px',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <div style={{ width: '170px' }}>
          <select
            aria-label="Filter payment status"
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            style={{ width: '100%', padding: '8px 10px', borderRadius: 0, border: '1px solid #cbd5e1', fontSize: '13.5px', backgroundColor: '#fff' }}
          >
            <option value="failed">Failed Only</option>
            <option value="all">All Statuses</option>
            <option value="successful">Successful Only</option>
            <option value="pending">Pending Only</option>
          </select>
        </div>

        <div style={{ width: '160px' }}>
          <select
            aria-label="Filter payment gateway"
            value={gatewayFilter}
            onChange={(e) => { setGatewayFilter(e.target.value); setPage(1); }}
            style={{ width: '100%', padding: '8px 10px', borderRadius: 0, border: '1px solid #cbd5e1', fontSize: '13.5px', backgroundColor: '#fff' }}
          >
            <option value="all">All Gateways</option>
            <option value="nexumpay">NexumPay</option>
            <option value="momo">MTN MoMo</option>
          </select>
        </div>
      </div>

      {/* Transactions Table */}
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: 0,
        border: '1px solid #e2e8f0',
        overflow: 'hidden',
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
      }}>
        {loading ? (
          <div style={{ padding: '36px', textAlign: 'center', color: '#64748b', fontSize: '14px' }}>
            Loading payment records...
          </div>
        ) : payments.length === 0 ? (
          <div style={{ padding: '28px' }}>
            <EmptyState
              title={statusFilter === 'failed' ? 'No failed payments recorded' : 'No payment records found'}
              description={
                statusFilter === 'failed'
                  ? 'No failed customer payment attempts match your current filters.'
                  : 'No payment transactions match your current filters.'
              }
            />
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '820px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  <th style={{ padding: '12px 14px' }}>Customer / Business</th>
                  <th style={{ padding: '12px 14px' }}>Plan &amp; Amount</th>
                  <th style={{ padding: '12px 14px' }}>Gateway &amp; Phone</th>
                  <th style={{ padding: '12px 14px' }}>Status</th>
                  <th style={{ padding: '12px 14px' }}>Failure Reason</th>
                  <th style={{ padding: '12px 14px' }}>Date</th>
                  <th style={{ padding: '12px 14px', textAlign: 'right' }}>Details</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((tx, idx) => (
                  <tr
                    key={tx.id}
                    data-testid={`dev-payment-row-${tx.id}`}
                    style={{
                      borderBottom: '1px solid #f1f5f9',
                      backgroundColor: idx % 2 === 0 ? '#ffffff' : '#fafafa',
                      fontSize: '13px',
                      color: '#334155',
                    }}
                  >
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: 700, color: '#0f172a' }}>{tx.customer_name || 'Unknown User'}</div>
                      <div style={{ fontSize: '12px', color: '#475569' }}>{tx.business_name || tx.tenant_name || 'Unlinked Tenant'}</div>
                      <div style={{ fontSize: '11.5px', color: '#64748b' }}>{tx.customer_email || '—'}</div>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: 700, color: '#0f172a' }}>
                        {tx.currency || 'UGX'} {Number(tx.amount || 0).toLocaleString()}
                      </div>
                      <div style={{ fontSize: '12px', color: '#475569', textTransform: 'capitalize' }}>
                        {tx.plan_name} ({tx.billing_cycle})
                      </div>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: 600, color: '#0f172a' }}>{tx.gateway_label}</div>
                      <div style={{ fontSize: '12px', color: '#475569' }}>{tx.phone_number || '—'}</div>
                      <div style={{ fontSize: '11px', color: '#94a3b8', fontFamily: 'monospace' }}>{tx.client_ref || tx.reference_id}</div>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <Badge variant={statusBadgeVariant(tx.status_category)} style={{ borderRadius: 0 }}>
                        {tx.status}
                      </Badge>
                    </td>
                    <td style={{ padding: '12px 14px', maxWidth: '280px' }}>
                      {tx.failure_reason ? (
                        <div style={{ fontSize: '12px', color: '#991b1b', lineHeight: 1.45, wordBreak: 'break-word' }}>
                          {tx.failure_reason}
                        </div>
                      ) : (
                        <span style={{ fontSize: '12px', color: '#94a3b8' }}>—</span>
                      )}
                    </td>
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap', fontSize: '12px', color: '#64748b' }}>
                      {formatDateTime(tx.created_at, '—')}
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                      <Button variant="secondary" size="sm" onClick={() => setInspectPayment(tx)}>
                        Inspect
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {pagination.last_page > 1 && (
          <div style={{
            padding: '12px 16px',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '12.5px',
            color: '#64748b',
          }}>
            <span>
              Page {pagination.current_page} of {pagination.last_page} ({pagination.total} records)
            </span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>
                Previous
              </Button>
              <Button variant="secondary" size="sm" disabled={page >= pagination.last_page} onClick={() => setPage(p => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Payment Inspection Modal */}
      {inspectPayment && (
        <Modal
          isOpen={true}
          onClose={() => setInspectPayment(null)}
          title={`Payment Attempt: ${inspectPayment.client_ref || inspectPayment.reference_id}`}
          size="md"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px', color: '#1e293b' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '10px', borderBottom: '1px solid #e2e8f0' }}>
              <span style={{ fontWeight: 700 }}>{inspectPayment.gateway_label} ({inspectPayment.network})</span>
              <Badge variant={statusBadgeVariant(inspectPayment.status_category)} style={{ borderRadius: 0 }}>{inspectPayment.status}</Badge>
            </div>
            <div><strong>Customer:</strong> {inspectPayment.customer_name} ({inspectPayment.customer_email || '—'})</div>
            <div><strong>Business / Tenant:</strong> {inspectPayment.business_name || inspectPayment.tenant_name || '—'}</div>
            <div><strong>Phone Number:</strong> {inspectPayment.phone_number || '—'}</div>
            <div><strong>Plan:</strong> {inspectPayment.plan_name} ({inspectPayment.billing_cycle}) — <strong>{inspectPayment.currency} {Number(inspectPayment.amount || 0).toLocaleString()}</strong></div>
            <div><strong>Reference ID:</strong> <code>{inspectPayment.reference_id}</code></div>
            <div><strong>Attempted At:</strong> {formatDateTime(inspectPayment.created_at, '—')}</div>
            {inspectPayment.failure_reason && (
              <div style={{ padding: '12px', background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', lineHeight: 1.5 }}>
                <div style={{ fontWeight: 700, marginBottom: '4px' }}>Failure Reason</div>
                <div>{inspectPayment.failure_reason}</div>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
