import React from 'react';
import { getReceiptTheme } from '../styles/receiptThemes';
import { getDocumentLogoUrl, getDocumentSignatureUrl } from '../utils/branding';
import { formatDate, formatTime } from '../utils/dateFormat';

// Helper function to format sale date and time as DD/MM/YY
const formatSaleDateTime = (saleDate, createdAt) => {
  const dateString = saleDate || createdAt || '';
  if (!dateString) return { date: 'N/A', time: '' };

  const date = formatDate(dateString, 'N/A');
  if (date === 'N/A') return { date: 'N/A', time: '' };

  const time = formatTime(createdAt || dateString, { seconds: true, fallback: '' });
  return { date, time };
};

const getPaymentMethodIcon = (method) => {
  switch (String(method || '').toLowerCase()) {
    case 'cash':
      return 'fa-money-bill-wave';
    case 'card':
      return 'fa-credit-card';
    case 'mobile_money':
      return 'fa-mobile-screen-button';
    case 'bank_transfer':
      return 'fa-building-columns';
    default:
      return 'fa-wallet';
  }
};

// Unified Receipt Component - Used by both POS and Sales sections
export default function SaleReceipt({ sale, user, elementId = 'receipt-content', colorTheme }) {
  const items = sale.sale_items || sale.saleItems || sale.items || [];
  const subtotal = items.reduce((s, i) => s + parseFloat(i.subtotal || 0), 0);
  const discount = parseFloat(sale.discount_amount) || 0;
  const tax = parseFloat(sale.tax_amount) || 0;
  const total = parseFloat(sale.total_amount) || 0;
  const { date, time } = formatSaleDateTime(sale.sale_date, sale.created_at);
  
  const tenant = user?.tenant || sale?.tenant || {};
  const themeKey = colorTheme || tenant.receipt_color || tenant.receiptColor || 'rose';
  const theme = getReceiptTheme(themeKey);

  const tenantName = tenant.name || user?.name || 'Business Receipt';
  const receiptPhone = tenant.contacts && tenant.contacts.length > 0 
    ? tenant.contacts.map(c => c.number).join(' / ') 
    : (tenant.phone || user?.phone || '');
  const receiptEmail = tenant.email || user?.email || '';
  const receiptAddress = tenant.address || '';
  const tenantLogoSource = (user?.tenant && 'logo_url' in user.tenant) ? user.tenant.logo_url : sale?.tenant?.logo_url;
  const tenantSigSource = (user?.tenant && 'signature_url' in user.tenant) ? user.tenant.signature_url : sale?.tenant?.signature_url;
  const receiptLogoUrl = getDocumentLogoUrl(sale?.logo_url || tenantLogoSource);
  const receiptSignatureUrl = getDocumentSignatureUrl(sale?.signature_url || tenantSigSource);
  const paymentIcon = getPaymentMethodIcon(sale.payment_method);
  const formattedPaymentMethod = sale.payment_method
    ? sale.payment_method.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
    : 'Cash';
  
  // Build receipt reference
  const isOfflineSale = Boolean(sale._offlinePending) || String(sale.id || '').startsWith('offline-');
  const saleDate = sale.sale_date || sale.created_at || '';
  const datePart = saleDate.replace(/-/g, '').slice(0, 8);
  const saleId = isOfflineSale
    ? String(sale.id).replace(/^offline-sale-/, '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || 'LOCAL'
    : String(sale.id).padStart(4, '0');
  const receiptRef = isOfflineSale ? `OFF-${datePart}-${saleId}` : `SAL-${datePart}-${saleId}`;

  return (
    <div id={elementId} style={{ fontFamily: 'inherit', position: 'relative', borderRadius: 0 }}>
      {/* Top flat accent strip */}
      <div style={{
        height: 4,
        background: theme.primary,
        marginBottom: 16,
        borderRadius: 0,
      }} />

      {/* ── Business Header ── */}
      <div style={{ textAlign: 'center', paddingBottom: 20, borderBottom: `2px solid ${theme.primary}`, position: 'relative' }}>
        {/* Logo */}
        {receiptLogoUrl && (
          <img
            data-testid="receipt-logo-img"
            src={receiptLogoUrl}
            alt={tenantName}
            style={{ width: 80, height: 80, objectFit: 'contain', marginBottom: 8, borderRadius: 0 }}
          />
        )}
        <div style={{ fontWeight: 900, fontSize: 24, color: theme.primary, letterSpacing: '-0.5px' }}>{tenantName}</div>
        {(receiptPhone || receiptEmail) && (
          <div style={{ fontSize: 13, color: '#475569', marginTop: 6, fontWeight: 500, display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 10 }}>
            {receiptPhone && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <i className="fa-solid fa-phone" aria-hidden="true" style={{ color: theme.primary, fontSize: 11 }} />
                <span>Tel: {receiptPhone}</span>
              </span>
            )}
            {receiptPhone && receiptEmail && <span style={{ color: '#cbd5e1' }}>|</span>}
            {receiptEmail && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <i className="fa-solid fa-envelope" aria-hidden="true" style={{ color: theme.primary, fontSize: 11 }} />
                <span>Email: {receiptEmail}</span>
              </span>
            )}
          </div>
        )}
        {receiptAddress && (
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 4, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <i className="fa-solid fa-location-dot" aria-hidden="true" style={{ color: theme.primary, fontSize: 11 }} />
            <span>{receiptAddress}</span>
          </div>
        )}
        {/* Receipt Badge */}
        <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div
            data-testid="receipt-badge"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 16px',
              background: theme.light,
              border: `1.5px solid ${theme.border}`,
              borderRadius: 0,
              color: theme.dark,
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: '0.05em',
              textTransform: 'uppercase'
            }}
          >
            <i className="fa-solid fa-receipt" aria-hidden="true" style={{ color: theme.primary }} />
            <span>Receipt</span>
          </div>
          {isOfflineSale && (
            <div
              data-testid="receipt-offline-badge"
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: '#92400e',
                background: '#fffbeb',
                border: '1px solid #fcd34d',
                borderRadius: 0,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '5px 10px',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              <i className="fa-solid fa-cloud-arrow-up" aria-hidden="true" />
              <span>Saved Offline — Pending Sync</span>
            </div>
          )}
        </div>
      </div>

      {/* ── Receipt Details + Customer ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, padding: '18px 0', borderBottom: '1.5px solid #cbd5e1', position: 'relative' }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: theme.dark, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
            <i className="fa-solid fa-file-invoice" aria-hidden="true" style={{ color: theme.primary }} />
            <span>Receipt Details</span>
          </div>
          <div style={{ color: theme.primary, fontWeight: 800, fontSize: 16, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
            <i className="fa-solid fa-barcode" aria-hidden="true" style={{ fontSize: 13 }} />
            <span>{receiptRef}</span>
          </div>
          <div style={{ fontSize: 13, color: '#475569', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <i className="fa-solid fa-calendar-days" aria-hidden="true" style={{ color: theme.primary, width: 15, textAlign: 'center' }} />
            <span>{date}</span>
          </div>
          {time && (
            <div style={{ fontSize: 13, color: '#475569', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <i className="fa-solid fa-clock" aria-hidden="true" style={{ color: theme.primary, width: 15, textAlign: 'center' }} />
              <span>{time}</span>
            </div>
          )}
          <div style={{ fontSize: 13, color: '#475569', display: 'flex', alignItems: 'center', gap: 6 }}>
            <i className="fa-solid fa-user-tie" aria-hidden="true" style={{ color: theme.primary, width: 15, textAlign: 'center' }} />
            <span>Served by: {sale.user?.name || user?.name || 'Staff'}</span>
          </div>
        </div>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: theme.dark, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
            <i className="fa-solid fa-user" aria-hidden="true" style={{ color: theme.primary }} />
            <span>Customer</span>
          </div>
          <div style={{ fontSize: 14, color: '#0f172a', fontWeight: 600 }}>
            {sale.customer?.name || 'Walk-in Customer'}
          </div>
          {sale.customer?.phone && (
            <div style={{ fontSize: 13, color: '#64748b', marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
              <i className="fa-solid fa-phone" aria-hidden="true" style={{ color: theme.primary, width: 15, textAlign: 'center' }} />
              <span>{sale.customer.phone}</span>
            </div>
          )}
          {sale.customer?.email && (
            <div style={{ fontSize: 13, color: '#64748b', marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
              <i className="fa-solid fa-envelope" aria-hidden="true" style={{ color: theme.primary, width: 15, textAlign: 'center' }} />
              <span>{sale.customer.email}</span>
            </div>
          )}
        </div>
      </div>

      {/* ── Items Table ── */}
      <div style={{ paddingTop: 18, position: 'relative' }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: theme.dark, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
          <i className="fa-solid fa-cart-shopping" aria-hidden="true" style={{ color: theme.primary }} />
          <span>Items Purchased</span>
        </div>
        <div
          data-testid="receipt-items-table-wrap"
          style={{ border: '1.5px solid #e2e8f0', borderRadius: 0, overflow: 'hidden' }}
        >
          <table
            data-testid="receipt-items-table"
            style={{ width: '100%', borderCollapse: 'collapse', borderRadius: 0 }}
          >
            <thead>
              <tr style={{ background: theme.dark }}>
                {['#', 'Product', 'Qty', 'Unit Price', 'Total'].map((h, i) => (
                  <th key={h} style={{
                    padding: '10px', fontSize: 11, fontWeight: 800, color: '#ffffff',
                    letterSpacing: '0.07em', textTransform: 'uppercase',
                    textAlign: i === 0 ? 'center' : i >= 2 ? 'right' : 'left',
                    borderRadius: 0,
                  }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr><td colSpan={5} style={{ textAlign: 'center', padding: 20, color: '#94a3b8', fontSize: 13 }}>No items recorded.</td></tr>
              ) : items.map((item, idx) => (
                <tr key={idx} style={{ borderBottom: idx === items.length - 1 ? 'none' : '1px solid #f1f5f9' }}>
                  <td style={{ padding: '12px 10px', textAlign: 'center', fontSize: 14, color: '#64748b' }}>{idx + 1}</td>
                  <td style={{ padding: '12px 10px' }}>
                    <div style={{ fontWeight: 600, fontSize: 14, color: '#0f172a' }}>{item.product?.name || `Product #${item.product_id}`}</div>
                    {item.product?.sku && <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>SKU: {item.product.sku}</div>}
                  </td>
                  <td style={{ padding: '12px 10px', textAlign: 'right', fontSize: 14, color: '#475569' }}>
                    {parseFloat(item.quantity).toFixed(2)} {item.product?.unit || 'pcs'}
                  </td>
                  <td style={{ padding: '12px 10px', textAlign: 'right', fontSize: 14, color: '#475569' }}>
                    UGX {parseFloat(item.price).toLocaleString()}
                  </td>
                  <td style={{ padding: '12px 10px', textAlign: 'right', fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
                    UGX {parseFloat(item.subtotal).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Totals ── */}
      <div style={{ marginTop: 16, borderTop: '1.5px solid #cbd5e1', paddingTop: 16, position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div
          data-testid="receipt-subtotal-box"
          style={{ maxWidth: 520, width: '100%', border: '1.5px solid #cbd5e1', borderRadius: 0, overflow: 'hidden' }}
        >
          <div style={{ padding: '10px 16px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14 }}>
            <span style={{ color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <i className="fa-solid fa-calculator" aria-hidden="true" style={{ color: theme.primary, width: 15, textAlign: 'center', fontSize: 12 }} />
              <span>Subtotal:</span>
            </span>
            <span style={{ fontWeight: 600, color: '#0f172a' }}>UGX {subtotal.toLocaleString()}</span>
          </div>
          {discount > 0 && (
            <div style={{ padding: '10px 16px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14 }}>
              <span style={{ color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <i className="fa-solid fa-tag" aria-hidden="true" style={{ color: '#dc2626', width: 15, textAlign: 'center', fontSize: 12 }} />
                <span>Discount:</span>
              </span>
              <span style={{ fontWeight: 600, color: '#dc2626' }}>− UGX {discount.toLocaleString()}</span>
            </div>
          )}
          {tax > 0 && (
            <div style={{ padding: '10px 16px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14 }}>
              <span style={{ color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <i className="fa-solid fa-percent" aria-hidden="true" style={{ color: '#16a34a', width: 15, textAlign: 'center', fontSize: 12 }} />
                <span>Tax:</span>
              </span>
              <span style={{ fontWeight: 600, color: '#16a34a' }}>+ UGX {tax.toLocaleString()}</span>
            </div>
          )}
          <div style={{
            padding: '12px 16px',
            background: theme.light,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderRadius: 0,
          }}>
            <span style={{ fontWeight: 800, fontSize: 16, color: theme.dark, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <i className="fa-solid fa-coins" aria-hidden="true" style={{ color: theme.primary, fontSize: 14 }} />
              <span>TOTAL:</span>
            </span>
            <span style={{ fontWeight: 800, fontSize: 18, color: theme.primary }}>UGX {total.toLocaleString()}</span>
          </div>
        </div>
        
        <div
          data-testid="receipt-payment-box"
          style={{ maxWidth: 520, width: '100%', marginTop: 12, padding: '10px 16px', border: '1.5px solid #cbd5e1', borderRadius: 0 }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ color: '#64748b', fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <i className={`fa-solid ${paymentIcon}`} aria-hidden="true" style={{ color: theme.primary, width: 16, textAlign: 'center' }} />
              <span>Payment Method:</span>
            </span>
            <span style={{ fontWeight: 700, fontSize: 14, color: '#0f172a' }}>{formattedPaymentMethod}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: '#64748b', fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <i className="fa-solid fa-shield-halved" aria-hidden="true" style={{ color: theme.primary, width: 16, textAlign: 'center' }} />
              <span>Payment Status:</span>
            </span>
            <span
              data-testid="receipt-payment-status"
              style={{
                background: '#dcfce7',
                color: '#16a34a',
                fontWeight: 800,
                fontSize: 11,
                padding: '4px 12px',
                borderRadius: 0,
                letterSpacing: '0.03em',
                textTransform: 'uppercase',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <i className="fa-solid fa-circle-check" aria-hidden="true" />
              <span>Paid</span>
            </span>
          </div>
        </div>
      </div>

      {/* Notes */}
      {sale.notes && (
        <div
          data-testid="receipt-notes-box"
          style={{
            marginTop: 16,
            padding: '12px 16px',
            background: theme.light,
            border: `1px solid ${theme.noteBorder}`,
            borderRadius: 0,
            fontSize: 13,
            color: '#475569',
            borderLeft: `4px solid ${theme.primary}`,
            display: 'flex',
            alignItems: 'flex-start',
            gap: 8,
          }}
        >
          <i className="fa-solid fa-note-sticky" aria-hidden="true" style={{ color: theme.primary, marginTop: 2 }} />
          <span>{sale.notes}</span>
        </div>
      )}

      {/* Authorized Signature (if available) */}
      {receiptSignatureUrl && (
        <div
          data-testid="receipt-signature-block"
          style={{ marginTop: 16, display: 'flex', flexDirection: 'column', alignItems: 'center' }}
        >
          <img
            data-testid="receipt-signature-img"
            src={receiptSignatureUrl}
            alt="Authorized Signature"
            style={{ maxHeight: 46, maxWidth: 160, width: 'auto', objectFit: 'contain', display: 'block' }}
          />
          <div style={{ borderBottom: '1px solid #cbd5e1', width: 140, margin: '4px 0 3px' }}></div>
          <div style={{ fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b', fontWeight: 700 }}>Authorized Signatory</div>
        </div>
      )}

      {/* ── Thank you footer ── */}
      <div style={{ marginTop: 24, paddingTop: 18, borderTop: `2px solid ${theme.primary}`, textAlign: 'center', position: 'relative' }}>
        <div style={{ fontWeight: 800, fontSize: 17, color: theme.dark, marginBottom: 6, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
          <i className="fa-solid fa-handshake" aria-hidden="true" style={{ color: theme.primary }} />
          <span>Thank you for your business!</span>
        </div>
        <div style={{ fontSize: 13, color: '#64748b', fontWeight: 500 }}>We appreciate your patronage. Visit us again!</div>
      </div>
    </div>
  );
}
