import React, { useState, useEffect, useRef } from 'react';
import Modal from '../components/ui/Modal';
import ModuleGuideButtons from '../components/ui/ModuleGuideButtons';
import { getReceiptTheme, THEME_OPTIONS } from '../styles/receiptThemes';
import { formatCurrencyInput, parseCurrency } from '../utils/currency';
import { API_URL as API } from '../config/api';
import { getDocumentLogoUrl, getDocumentSignatureUrl } from '../utils/branding';
import { formatDate, formatDateTime } from '../utils/dateFormat';

function readStoredInvoiceDefaults(user) {
  const tenant = user?.tenant || {};
  let stored = {};
  try {
    const tenantId = user?.tenant_id || tenant.id;
    const raw =
      (tenantId && localStorage.getItem(`invoice_settings_${tenantId}`)) ||
      localStorage.getItem('zziwa_invoice_settings');
    if (raw) {
      stored = JSON.parse(raw) || {};
    }
  } catch {
    stored = {};
  }

  return {
    tin: tenant.tin || stored.tin || '',
    paymentTerms: tenant.payment_terms || stored.paymentTerms || '',
    bankName: tenant.bank_name || stored.bankName || '',
    accountName: tenant.account_name || stored.accountName || '',
    accountNumber: tenant.account_number || stored.accountNumber || '',
    mobileMoneyNumber: tenant.mobile_money_number || stored.mobileMoneyNumber || '',
    mobileMoneyName: tenant.mobile_money_name || stored.mobileMoneyName || '',
    invoiceNotes: tenant.invoice_notes || stored.notes || '',
  };
}


function PrintableInvoiceModal({ invoice, user, onClose, colorTheme }) {
  const tenant = user?.tenant || invoice?.tenant || {};
  const [selectedTheme, setSelectedTheme] = useState(() => colorTheme || tenant?.receipt_color || tenant?.receiptColor || 'rose');
  const theme = getReceiptTheme(selectedTheme);

  if (!invoice) return null;

  const handlePrint = () => { window.print(); };

  const businessName    = tenant.name    || user?.name  || 'Smart Trendz';
  const businessPhone   = tenant.phone   || user?.phone || '0776 293691';
  const businessEmail   = tenant.email   || user?.email || '';
  const businessAddress = tenant.address || 'Shop 311, Level 3, Kooki Tower Opp. City Square';
  const tenantLogoSource = (user?.tenant && 'logo_url' in user.tenant) ? user.tenant.logo_url : invoice.tenant?.logo_url;
  const tenantSigSource  = (user?.tenant && 'signature_url' in user.tenant) ? user.tenant.signature_url : invoice.tenant?.signature_url;
  const logoUrl          = getDocumentLogoUrl(invoice.logo_url || tenantLogoSource);
  const invoiceSignature = getDocumentSignatureUrl(invoice.signature_url || tenantSigSource);

  const storedDefaults             = readStoredInvoiceDefaults(user);
  const effectiveTin               = invoice.tin ?? tenant.tin ?? storedDefaults.tin ?? '';
  const effectivePaymentTerms      = invoice.payment_terms ?? tenant.payment_terms ?? storedDefaults.paymentTerms ?? '';
  const effectiveBankName          = invoice.bank_name ?? tenant.bank_name ?? storedDefaults.bankName ?? '';
  const effectiveAccountName       = invoice.account_name ?? tenant.account_name ?? storedDefaults.accountName ?? '';
  const effectiveAccountNumber     = invoice.account_number ?? tenant.account_number ?? storedDefaults.accountNumber ?? '';
  const effectiveMobileMoneyNumber = invoice.mobile_money_number ?? tenant.mobile_money_number ?? storedDefaults.mobileMoneyNumber ?? '';
  const effectiveMobileMoneyName   = invoice.mobile_money_name ?? tenant.mobile_money_name ?? storedDefaults.mobileMoneyName ?? '';
  const effectiveNotes             = invoice.notes ?? tenant.invoice_notes ?? storedDefaults.invoiceNotes ?? '';
  const hasBankDetails             = Boolean(effectiveBankName || effectiveAccountName || effectiveAccountNumber);
  const hasMobileMoney             = Boolean(effectiveMobileMoneyNumber || effectiveMobileMoneyName);
  const hasRemittanceBlock         = Boolean(effectivePaymentTerms || hasBankDetails || hasMobileMoney || effectiveNotes);

  const items    = invoice.items || invoice.sale_items || invoice.saleItems || [];
  const subtotal = invoice.subtotal != null
    ? parseFloat(invoice.subtotal)
    : items.reduce((s, i) => s + (parseFloat(i.subtotal) || (parseFloat(i.price || 0) * parseFloat(i.quantity || 1))), 0);
  const discount = parseFloat(invoice.discount_amount || 0);
  const tax      = parseFloat(invoice.tax_amount || 0);
  const total    = parseFloat(invoice.total_amount || (subtotal - discount + tax));
  const paid     = parseFloat(invoice.amount_paid ?? total);
  const balance  = Math.max(0, total - paid);

  const fmtDate = (d) => formatDate(d, '—');

  const invoiceNumber = invoice.invoice_number || `INV/25-26/${String(invoice.id || '0125').padStart(4, '0')}`;
  const invoiceDate   = fmtDate(invoice.invoice_date || invoice.sale_date || invoice.created_at);
  const dueDate       = fmtDate(invoice.due_date || invoice.invoice_date || invoice.sale_date);
  const sourceRef     = invoice.source_ref || `S${String(invoice.id || '00124').padStart(5, '0')}`;
  const customerName    = invoice.customer_name || invoice.customer?.name || 'Valued Customer';
  const customerPhone   = invoice.customer_phone || invoice.customer?.phone || invoice.customer?.contact || '';
  const customerEmail   = invoice.customer_email || invoice.customer?.email || '';
  const customerAddress = invoice.customer_address || invoice.customer?.address || '';

  // Export invoice to CSV
  const handleExportInvoice = () => {
    const invoiceData = items.map(item => ({
      product: item.product?.name || item.name || `Item ${item.product_id}`,
      quantity: item.quantity || 1,
      unit_price: item.price || 0,
      subtotal: item.subtotal || (item.price * item.quantity)
    }));
    
    const csvHeader = ['Item', 'Quantity', 'Unit Price', 'Subtotal'].join(',');
    const csvRows = invoiceData.map(row => 
      `"${row.product}",${row.quantity},${row.unit_price},${row.subtotal}`
    );
    
    // Add summary rows
    csvRows.push('');
    csvRows.push(`"Subtotal",,,"${subtotal}"`);
    if (discount > 0) csvRows.push(`"Discount",,,"${discount}"`);
    if (tax > 0) csvRows.push(`"Tax",,,"${tax}"`);
    csvRows.push(`"Total",,,"${total}"`);
    csvRows.push(`"Amount Paid",,,"${paid}"`);
    csvRows.push(`"Balance",,,"${balance}"`);
    
    const csvContent = [
      `Invoice: ${invoiceNumber}`,
      `Customer: ${customerName}`,
      `Date: ${invoiceDate}`,
      '',
      csvHeader,
      ...csvRows
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `invoice_${invoiceNumber.replace(/\//g, '_')}_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
  };

  return (
    <Modal isOpen={true} onClose={onClose} title="" size="xl" className="invoice-modal">
      {/* ── Action bar (screen only, hidden on print) ── */}
      <div className="no-print invoice-modal-action-bar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, paddingBottom: 14, borderBottom: '1px solid #e2e8f0', flexWrap: 'wrap', gap: 10 }}>
        <div className="invoice-modal-action-meta" style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <div style={{ width: 36, height: 36, borderRadius: 8, background: theme.light, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, flexShrink: 0 }}>📄</div>
          <div style={{ minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#0f172a', wordBreak: 'break-word' }}>{invoiceNumber}</p>
            <p style={{ margin: 0, fontSize: 12, color: '#64748b', wordBreak: 'break-word' }}>{customerName}</p>
          </div>
        </div>
        <div className="invoice-modal-action-controls" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className="invoice-modal-color-control" style={{ display: 'flex', alignItems: 'center', gap: 6, marginRight: 4 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b', flexShrink: 0 }}>Color:</span>
            <select
              value={selectedTheme}
              onChange={(e) => setSelectedTheme(e.target.value)}
              style={{
                padding: '8px 12px',
                borderRadius: 7,
                border: '1.5px solid #cbd5e1',
                fontSize: 12,
                fontWeight: 600,
                background: '#fff',
                cursor: 'pointer',
                color: '#0f172a'
              }}
            >
              {THEME_OPTIONS.map(opt => (
                <option key={opt.id} value={opt.id}>{opt.name}</option>
              ))}
            </select>
          </div>
          <div className="invoice-modal-action-buttons" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button onClick={handleExportInvoice} className="invoice-action-btn invoice-action-btn-export" style={{ padding: '9px 18px', borderRadius: 7, border: 'none', background: '#16a34a', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, boxShadow: '0 3px 10px rgba(22,163,74,0.3)' }}>📥 Export CSV</button>
            <button onClick={handlePrint} className="invoice-action-btn invoice-action-btn-print" style={{ padding: '9px 18px', borderRadius: 7, border: 'none', background: theme.dark, color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, boxShadow: '0 3px 10px rgba(0,0,0,0.15)' }}>🖨️ Print / Save PDF</button>
            <button onClick={onClose} className="invoice-action-btn invoice-action-btn-close" style={{ padding: '9px 16px', borderRadius: 7, border: '1px solid #cbd5e1', background: '#fff', color: '#475569', fontWeight: 600, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Close</button>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════
          PRINTABLE INVOICE BODY
          Matches the Smart Trendz proforma layout
      ══════════════════════════════════════════════ */}
      <div id="printable-invoice" className="invoice-doc-sheet" style={{
        background: '#ffffff',
        padding: '36px 44px 32px',
        fontFamily: "'Inter', 'Segoe UI', Arial, sans-serif",
        color: '#0f172a',
        boxSizing: 'border-box',
        position: 'relative',
        overflow: 'hidden',
        width: '100%',
      }}>

        {/* Decorative circle — top right, matches screenshot */}
        <div className="invoice-doc-watermark" style={{
          position: 'absolute', top: -80, right: -80,
          width: 260, height: 260, borderRadius: '50%',
          background: theme.watermark, pointerEvents: 'none',
        }} />

        {/* ── HEADER: logo/name + customer left · address right ── */}
        <div className="invoice-doc-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, marginBottom: 16 }}>

          {/* Left: logo + business name, then customer details below */}
          <div className="invoice-doc-header-left" style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
            <div className="invoice-doc-brand" style={{ display: 'flex', alignItems: 'flex-start', gap: 12, minWidth: 0 }}>
              {logoUrl ? (
                <img
                  data-testid="invoice-logo-img"
                  src={logoUrl}
                  alt={businessName}
                  className="invoice-doc-logo"
                  style={{ width: 68, height: 68, objectFit: 'contain', flexShrink: 0 }}
                />
              ) : (
                <div className="invoice-doc-logo-badge" style={{
                  width: 54, height: 54, borderRadius: 10,
                  background: '#be123c', color: '#fff',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 900, fontSize: 20, flexShrink: 0
                }}>
                  {businessName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div style={{ paddingTop: 2, minWidth: 0 }}>
                <div className="invoice-doc-brand-name" style={{ fontSize: 28, fontWeight: 900, color: theme.primary, lineHeight: 1.1, letterSpacing: '-0.5px', wordBreak: 'break-word' }}>
                  {businessName}
                </div>
              </div>
            </div>
            {/* Customer details — sits directly below the logo */}
            <div className="invoice-doc-customer" style={{ fontSize: 13, color: '#1e293b', lineHeight: 1.8, paddingLeft: 2, wordBreak: 'break-word' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 2 }}>To:</div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{customerName}</div>
              {customerPhone   && <div>{customerPhone}</div>}
              {customerEmail   && <div>{customerEmail}</div>}
              {customerAddress && <div>{customerAddress}</div>}
            </div>
          </div>

          {/* Right: business contact block + invoice title below */}
          <div className="invoice-doc-header-right" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 10, minWidth: 0 }}>
            <div className="invoice-doc-biz-contact" style={{ textAlign: 'right', fontSize: 13, color: '#1e293b', lineHeight: 1.8, wordBreak: 'break-word' }}>
              <div style={{ fontWeight: 700 }}>{businessName}</div>
              {effectiveTin && <div data-testid="invoice-tin-line" style={{ fontWeight: 600, color: '#334155' }}>TIN: {effectiveTin}</div>}
              <div>{businessAddress}</div>
              <div>{businessPhone}</div>
              {businessEmail && <div>{businessEmail}</div>}
              <div>Kampala Uganda</div>
            </div>
            <div className="invoice-doc-title" style={{ fontSize: 22, fontWeight: 900, color: theme.primary, letterSpacing: '-0.3px', textAlign: 'right', wordBreak: 'break-word' }}>
              Invoice {invoiceNumber}
            </div>
          </div>
        </div>

        {/* ── DATE / DUE DATE / SOURCE INFO CARD ── */}
        <div className="invoice-doc-meta-grid" style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr 1fr',
          border: '1.5px solid #cbd5e1',
          borderRadius: 10,
          overflow: 'hidden',
          marginBottom: 22,
        }}>
          {[
            { label: 'Invoice Date', value: invoiceDate },
            { label: 'Due Date',     value: dueDate     },
            { label: 'Source',       value: sourceRef   },
          ].map((cell, i, arr) => (
            <div key={cell.label} className="invoice-doc-meta-cell" style={{
              padding: '12px 18px',
              borderRight: i < arr.length - 1 ? '1.5px solid #cbd5e1' : 'none',
              minWidth: 0,
            }}>
              <div className="invoice-doc-meta-label" style={{ fontSize: 12, fontWeight: 800, color: '#0f172a', marginBottom: 4 }}>{cell.label}</div>
              <div className="invoice-doc-meta-value" style={{ fontSize: 13, color: '#475569', wordBreak: 'break-word' }}>{cell.value}</div>
            </div>
          ))}
        </div>

        {/* ── LINE ITEMS TABLE (Desktop & Print) ── */}
        <div className="invoice-doc-items-desktop" style={{ border: '1.5px solid #e2e8f0', borderRadius: 10, overflow: 'hidden', marginBottom: 20 }}>
          <table className="invoice-doc-items-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: theme.dark, color: '#ffffff' }}>
                <th style={{ padding: '11px 18px', textAlign: 'left',   fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em' }}>Items</th>
                <th style={{ padding: '11px 18px', textAlign: 'center', fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', width: 130 }}>Quantity</th>
                <th style={{ padding: '11px 18px', textAlign: 'right',  fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', width: 150 }}>Unit Price</th>
                <th style={{ padding: '11px 18px', textAlign: 'right',  fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', width: 160 }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan="4" style={{ padding: '20px 18px', textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>No items</td>
                </tr>
              ) : items.map((item, idx) => {
                const name      = item.product?.name || item.name || item.description || `Item #${idx + 1}`;
                const qty       = parseFloat(item.quantity || 1);
                const price     = parseFloat(item.price || item.unit_price || 0);
                const amt       = parseFloat(item.subtotal != null ? item.subtotal : qty * price);
                const unitLabel = item.product?.unit || item.unit || 'Units';
                const isLast    = idx === items.length - 1;

                return (
                  <tr key={idx} className="invoice-table-row" style={{ borderBottom: isLast ? 'none' : '1px solid #f1f5f9' }}>
                    <td style={{ padding: '13px 18px', fontSize: 13, color: '#0f172a' }}>{name}</td>
                    <td style={{ padding: '13px 18px', textAlign: 'center', fontSize: 13, color: '#475569' }}>
                      {qty.toFixed(2)} {unitLabel}
                    </td>
                    <td style={{ padding: '13px 18px', textAlign: 'right', fontSize: 13, color: '#475569' }}>
                      {price.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td style={{ padding: '13px 18px', textAlign: 'right', fontSize: 13, color: '#0f172a' }}>
                      {amt.toLocaleString('en-UG', { minimumFractionDigits: 0 })} USh
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* ── LINE ITEMS CARDS (Mobile Screen Only — readable without horizontal clipping) ── */}
        <div className="invoice-doc-items-mobile" style={{ border: '1.5px solid #e2e8f0', marginBottom: 16 }}>
          <div style={{
            background: theme.dark,
            color: '#ffffff',
            padding: '10px 12px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 11,
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.07em',
          }}>
            <span>Items ({items.length})</span>
            <span>Amount</span>
          </div>
          {items.length === 0 ? (
            <div style={{ padding: '16px 12px', textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>No items</div>
          ) : items.map((item, idx) => {
            const name      = item.product?.name || item.name || item.description || `Item #${idx + 1}`;
            const qty       = parseFloat(item.quantity || 1);
            const price     = parseFloat(item.price || item.unit_price || 0);
            const amt       = parseFloat(item.subtotal != null ? item.subtotal : qty * price);
            const unitLabel = item.product?.unit || item.unit || 'Units';
            const isLast    = idx === items.length - 1;

            return (
              <div
                key={idx}
                className="invoice-doc-mobile-item"
                style={{
                  padding: '11px 12px',
                  borderBottom: isLast ? 'none' : '1px solid #e2e8f0',
                  background: idx % 2 === 1 ? '#f8fafc' : '#ffffff',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 4 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a', lineHeight: 1.35, wordBreak: 'break-word', minWidth: 0, flex: 1 }}>
                    {name}
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                    {amt.toLocaleString('en-UG', { minimumFractionDigits: 0 })} USh
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 12, color: '#475569', flexWrap: 'wrap' }}>
                  <span>Qty: <strong style={{ color: '#334155' }}>{qty.toFixed(2)} {unitLabel}</strong></span>
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                    Unit: {price.toLocaleString('en-US', { minimumFractionDigits: 2 })} USh
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* ── BOTTOM SECTION: payment/remittance details (left) + totals (right) ── */}
        <div className="invoice-doc-bottom invoice-summary-block" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 24, marginTop: 4 }}>

          {/* Payment terms & remittance details */}
          <div className="invoice-doc-terms" style={{ fontSize: 13, color: '#1e293b', lineHeight: 1.7, minWidth: 0, flex: 1 }}>
            {hasRemittanceBlock && (
              <div
                data-testid="invoice-remittance-details"
                className="invoice-doc-remittance-box"
                style={{
                  border: '1px solid #cbd5e1',
                  borderRadius: 0,
                  background: '#f8fafc',
                  padding: '12px 14px',
                  fontSize: 12,
                  color: '#334155',
                  wordBreak: 'break-word',
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
                  Payment &amp; Remittance Details
                </div>
                {effectivePaymentTerms && (
                  <div style={{ marginBottom: 6 }}>
                    <span style={{ fontWeight: 700, color: '#0f172a' }}>Payment Terms: </span>
                    <span>{effectivePaymentTerms}</span>
                  </div>
                )}
                {(hasBankDetails || hasMobileMoney) && (
                  <div className="invoice-doc-remittance-grid" style={{ display: 'grid', gridTemplateColumns: hasBankDetails && hasMobileMoney ? '1fr 1fr' : '1fr', gap: 10, marginBottom: effectiveNotes ? 8 : 0 }}>
                    {hasBankDetails && (
                      <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 0, padding: '8px 10px' }}>
                        <div style={{ fontSize: 10, fontWeight: 800, color: '#475569', textTransform: 'uppercase', marginBottom: 4 }}>Bank Transfer</div>
                        {effectiveBankName && <div><strong>Bank:</strong> {effectiveBankName}</div>}
                        {effectiveAccountName && <div><strong>A/C Name:</strong> {effectiveAccountName}</div>}
                        {effectiveAccountNumber && <div><strong>A/C No:</strong> {effectiveAccountNumber}</div>}
                      </div>
                    )}
                    {hasMobileMoney && (
                      <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 0, padding: '8px 10px' }}>
                        <div style={{ fontSize: 10, fontWeight: 800, color: '#475569', textTransform: 'uppercase', marginBottom: 4 }}>Mobile Money</div>
                        {effectiveMobileMoneyNumber && <div><strong>Number:</strong> {effectiveMobileMoneyNumber}</div>}
                        {effectiveMobileMoneyName && <div><strong>Name:</strong> {effectiveMobileMoneyName}</div>}
                      </div>
                    )}
                  </div>
                )}
                {effectiveNotes && (
                  <div style={{ marginTop: 4, color: '#475569' }}>
                    <span style={{ fontWeight: 700, color: '#0f172a' }}>Notes: </span>
                    <span>{effectiveNotes}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Totals block — matches screenshot (paid row + bold amount due) */}
          <div className="invoice-doc-totals" style={{ minWidth: 300, border: '1.5px solid #cbd5e1', borderRadius: 0, overflow: 'hidden' }}>
            {/* Paid on date row */}
            <div className="invoice-doc-totals-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '10px 18px', borderBottom: '1px solid #e2e8f0', fontSize: 13 }}>
              <span style={{ fontStyle: 'italic', color: '#475569' }}>Paid on {invoiceDate}</span>
              <span style={{ color: '#0f172a', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                {paid.toLocaleString('en-UG', { minimumFractionDigits: 0 })} USh
              </span>
            </div>
            {/* Amount Due row — bold, dark background when balance > 0 */}
            <div className="invoice-doc-totals-row" style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12,
              padding: '12px 18px',
              background: balance > 0 ? theme.light : '#f0fdf4',
              fontSize: 14,
            }}>
              <span style={{ fontWeight: 800, color: balance > 0 ? theme.dark : '#166534' }}>Amount Due</span>
              <span style={{ fontWeight: 800, color: balance > 0 ? theme.dark : '#166534', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                {balance.toLocaleString('en-UG', { minimumFractionDigits: 0 })} USh
              </span>
            </div>
          </div>
        </div>

        {/* ── AUTHORIZED SIGNATORY FOOTER ── */}
        <div className="invoice-doc-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, marginTop: 28, paddingTop: 16, borderTop: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: 11, color: '#64748b', minWidth: 0 }}>
            <div style={{ fontWeight: 600, color: '#0f172a', marginBottom: 2 }}>{businessName}</div>
            <div>Computer generated document. Official and valid without physical seal.</div>
          </div>
          <div className="invoice-doc-signatory" data-testid="invoice-signature-block" style={{ textAlign: 'right', minWidth: 180 }}>
            {invoiceSignature && (
              <div className="invoice-doc-sig-img-wrap" style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 4 }}>
                <img
                  data-testid="invoice-signature-img"
                  src={invoiceSignature}
                  alt="Authorized Signature"
                  className="invoice-doc-sig-img"
                  style={{ maxHeight: 52, maxWidth: 160, width: 'auto', objectFit: 'contain', display: 'block' }}
                />
              </div>
            )}
            <div className="invoice-doc-sig-line" style={{ borderBottom: '1px solid #94a3b8', width: 160, marginLeft: 'auto', marginBottom: 4 }}></div>
            <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#475569', fontWeight: 600 }}>Authorized Signatory</div>
          </div>
        </div>

      </div>
    </Modal>
  );
}

// ════════════════════════════════════════════════
// CREATE CUSTOM INVOICE MODAL
// ════════════════════════════════════════════════
function CustomInvoiceCreateModal({ user, customers, token, onClose, onCreated }) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [sourceRef, setSourceRef] = useState(`S00${Math.floor(100 + Math.random() * 900)}`);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  // Payment status state
  const initialDefaults = readStoredInvoiceDefaults(user);
  const [paymentStatus, setPaymentStatus] = useState('paid');
  const [amountPaid, setAmountPaid] = useState('');
  const [amountDue, setAmountDue] = useState('');

  // Invoicing, Tax & Remittances (autofilled from System Settings, fully editable per invoice)
  const [tin, setTin] = useState(initialDefaults.tin);
  const [paymentTerms, setPaymentTerms] = useState(initialDefaults.paymentTerms);
  const [bankName, setBankName] = useState(initialDefaults.bankName);
  const [accountName, setAccountName] = useState(initialDefaults.accountName);
  const [accountNumber, setAccountNumber] = useState(initialDefaults.accountNumber);
  const [mobileMoneyNumber, setMobileMoneyNumber] = useState(initialDefaults.mobileMoneyNumber);
  const [mobileMoneyName, setMobileMoneyName] = useState(initialDefaults.mobileMoneyName);
  const [invoiceNotes, setInvoiceNotes] = useState(initialDefaults.invoiceNotes);
  const touchedRemittanceRef = useRef({});

  // Products list for dropdown
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(false);

  const [items, setItems] = useState([
    { description: '', quantity: '1', price: '', mode: 'manual', product_id: '' }
  ]);

  // Fetch products & latest business invoicing/tax/remittance settings on mount
  useEffect(() => {
    let active = true;
    const tenantId = user?.tenant_id || user?.tenant?.id;

    const fetchProducts = async () => {
      if (!token) return;
      setLoadingProducts(true);
      try {
        const res = await fetch(`${API}/products?tenant_id=${tenantId || ''}`, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }
        });
        if (res.ok && active) {
          const json = await res.json();
          setProducts(json.data || []);
        }
      } catch (err) {
        console.error('Failed to fetch products:', err);
      } finally {
        if (active) setLoadingProducts(false);
      }
    };

    const fetchLatestInvoicingSettings = async () => {
      if (!token || !tenantId) return;
      try {
        const res = await fetch(`${API}/settings/business?tenant_id=${tenantId}`, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }
        });
        if (!res.ok || !active) return;
        const json = await res.json();
        const data = json?.data;
        if (!json?.success || !data) return;

        if (!touchedRemittanceRef.current.tin && data.tin) setTin(data.tin);
        if (!touchedRemittanceRef.current.paymentTerms && data.payment_terms) setPaymentTerms(data.payment_terms);
        if (!touchedRemittanceRef.current.bankName && data.bank_name) setBankName(data.bank_name);
        if (!touchedRemittanceRef.current.accountName && data.account_name) setAccountName(data.account_name);
        if (!touchedRemittanceRef.current.accountNumber && data.account_number) setAccountNumber(data.account_number);
        if (!touchedRemittanceRef.current.mobileMoneyNumber && data.mobile_money_number) setMobileMoneyNumber(data.mobile_money_number);
        if (!touchedRemittanceRef.current.mobileMoneyName && data.mobile_money_name) setMobileMoneyName(data.mobile_money_name);
        if (!touchedRemittanceRef.current.invoiceNotes && data.invoice_notes) setInvoiceNotes(data.invoice_notes);
      } catch {
        // Fallback to already-loaded user.tenant / localStorage values
      }
    };

    fetchProducts();
    fetchLatestInvoicingSettings();
    return () => { active = false; };
  }, [user?.tenant_id, user?.tenant?.id, token]);

  const handleAddItem = () => {
    setItems(prev => [...prev, { description: '', quantity: '1', price: '', mode: 'manual', product_id: '' }]);
  };

  const handleRemoveItem = (idx) => {
    setItems(prev => prev.filter((_, i) => i !== idx));
    // Clear item error when removed
    if (fieldErrors[`item_${idx}`]) {
      const newErrors = { ...fieldErrors };
      delete newErrors[`item_${idx}`];
      setFieldErrors(newErrors);
    }
  };

  const handleItemChange = (idx, field, val) => {
    const finalVal = field === 'price' ? formatCurrencyInput(val) : val;
    setItems(prev => prev.map((item, i) => i === idx ? { ...item, [field]: finalVal } : item));
    // Clear field error when user types
    if (fieldErrors[`item_${idx}`]) {
      setFieldErrors(prev => ({ ...prev, [`item_${idx}`]: null }));
    }
  };

  // Handle product selection from dropdown
  const handleProductSelect = (idx, productId) => {
    if (!productId) {
      handleItemChange(idx, 'product_id', '');
      handleItemChange(idx, 'mode', 'manual');
      return;
    }
    
    const product = products.find(p => String(p.id) === String(productId));
    if (product) {
      setItems(prev => prev.map((item, i) => i === idx ? {
        ...item,
        product_id: productId,
        mode: 'product',
        description: product.name,
        price: formatCurrencyInput(String(product.price || 0))
      } : item));
      
      // Clear error
      if (fieldErrors[`item_${idx}`]) {
        setFieldErrors(prev => ({ ...prev, [`item_${idx}`]: null }));
      }
    }
  };

  // Toggle between product dropdown and manual entry
  const toggleItemMode = (idx) => {
    const currentMode = items[idx].mode;
    const newMode = currentMode === 'manual' ? 'product' : 'manual';
    
    setItems(prev => prev.map((item, i) => i === idx ? {
      ...item,
      mode: newMode,
      product_id: '',
      description: '',
      price: '',
      quantity: '1'
    } : item));
  };

  const calculateTotal = () => {
    return items.reduce((sum, item) => {
      const q = parseFloat(item.quantity) || 0;
      const p = parseCurrency(item.price);
      return sum + (q * p);
    }, 0);
  };

  const handleSelectCustomer = (e) => {
    const custId = e.target.value;
    if (!custId) return;
    const cust = customers.find(c => String(c.id) === String(custId));
    if (cust) {
      setCustomerName(cust.name || '');
      setCustomerPhone(cust.phone || cust.contact || '');
      setCustomerEmail(cust.email || '');
      // Clear customer errors
      if (fieldErrors.customerName) {
        setFieldErrors(prev => ({ ...prev, customerName: null }));
      }
    }
  };

  // When status changes, reset payment fields and auto-fill where appropriate
  const handleStatusChange = (newStatus) => {
    setPaymentStatus(newStatus);
    const total = calculateTotal();
    if (newStatus === 'paid') {
      setAmountPaid(formatCurrencyInput(total));
      setAmountDue('0');
    } else if (newStatus === 'due') {
      setAmountPaid('0');
      setAmountDue(formatCurrencyInput(total));
    } else {
      // partial — clear both so user fills in
      setAmountPaid('');
      setAmountDue('');
    }
    // Clear payment errors
    setFieldErrors(prev => ({ ...prev, amountPaid: null, amountDue: null }));
  };

  // When partial amount paid changes, auto-calc amount due
  const handlePartialPaidChange = (val) => {
    const formatted = formatCurrencyInput(val);
    setAmountPaid(formatted);
    const total = calculateTotal();
    const paid = parseCurrency(formatted);
    setAmountDue(formatCurrencyInput(Math.max(0, total - paid)));
    // Clear error
    if (fieldErrors.amountPaid) {
      setFieldErrors(prev => ({ ...prev, amountPaid: null }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    setFieldErrors({});

    // ══════════════════════════════════════════════════════════════════════
    // COMPREHENSIVE FORM VALIDATION
    // ══════════════════════════════════════════════════════════════════════
    const errors = {};
    
    // 1. Customer Name Validation
    if (!customerName.trim()) {
      errors.customerName = 'Customer name is required for invoice generation';
    } else if (customerName.trim().length < 2) {
      errors.customerName = 'Customer name must be at least 2 characters';
    } else if (customerName.trim().length > 100) {
      errors.customerName = 'Customer name must not exceed 100 characters';
    }
    
    // 2. Customer Phone Validation (optional but must be valid if provided)
    if (customerPhone.trim() && !/^[\d\s+\-()]+$/.test(customerPhone)) {
      errors.customerPhone = 'Phone number contains invalid characters';
    }
    
    // 3. Customer Email Validation (optional but must be valid if provided)
    if (customerEmail.trim()) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
        errors.customerEmail = 'Please enter a valid email address (e.g., customer@example.com)';
      }
    }
    
    // 4. Invoice Date Validation
    if (!invoiceDate) {
      errors.invoiceDate = 'Invoice date is required';
    }
    
    // 5. Due Date Validation
    if (!dueDate) {
      errors.dueDate = 'Due date is required';
    } else if (invoiceDate && dueDate < invoiceDate) {
      errors.dueDate = 'Due date cannot be earlier than invoice date';
    }
    
    // 6. Items Validation - Comprehensive per-item validation
    const validItems = [];
    
    items.forEach((item, idx) => {
      const itemErrors = [];
      
      // Check description
      if (!item.description.trim()) {
        itemErrors.push('Description is required');
      }
      
      // Check quantity
      const qty = parseFloat(item.quantity);
      if (!item.quantity || isNaN(qty) || qty <= 0) {
        itemErrors.push('Valid quantity required (must be greater than 0)');
      }
      
      // Check price
      const price = parseCurrency(item.price);
      if (!item.price || isNaN(price) || price < 0) {
        itemErrors.push('Valid price required (must be 0 or greater)');
      }
      
      // If this item has errors, record them
      if (itemErrors.length > 0) {
        errors[`item_${idx}`] = itemErrors.join(', ');
      } else {
        // Only add to valid items if no errors
        validItems.push(item);
      }
    });
    
    // Overall items check
    if (items.length === 0) {
      errors.items = 'Please add at least one invoice line item';
    } else if (validItems.length === 0) {
      errors.items = 'Please provide valid details for at least one item (description, quantity, and price)';
    }
    
    // 7. Payment Status Validation
    const total = calculateTotal();
    
    if (paymentStatus === 'paid') {
      const paid = parseCurrency(amountPaid);
      if (!amountPaid || isNaN(paid) || paid < 0) {
        errors.amountPaid = 'Amount paid is required and must be 0 or greater';
      } else if (paid > total) {
        errors.amountPaid = `Amount paid (${paid.toLocaleString()}) cannot exceed invoice total (${total.toLocaleString()})`;
      }
    } else if (paymentStatus === 'partial') {
      const paid = parseCurrency(amountPaid);
      if (!amountPaid || isNaN(paid) || paid <= 0) {
        errors.amountPaid = 'For partial payment, amount paid must be greater than 0';
      } else if (paid >= total) {
        errors.amountPaid = 'For partial payment, amount paid must be less than total. Use "Paid" status instead.';
      }
    } else if (paymentStatus === 'due') {
      const due = parseCurrency(amountDue);
      if (!amountDue || isNaN(due) || due <= 0) {
        errors.amountDue = 'Amount due is required and must be greater than 0';
      } else if (due > total) {
        errors.amountDue = `Amount due (${due.toLocaleString()}) cannot exceed invoice total (${total.toLocaleString()})`;
      }
    }

    // 8. If there are validation errors, show them and stop submission
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setSubmitError('Please fix all validation errors before submitting the invoice');
      // Scroll to top to show error message
      setTimeout(() => {
        const modalContent = document.querySelector('[data-invoice-form]');
        if (modalContent) modalContent.scrollTop = 0;
      }, 100);
      return;
    }

    // ══════════════════════════════════════════════════════════════════════
    // PREPARE AND SUBMIT INVOICE DATA
    // ══════════════════════════════════════════════════════════════════════
    const payload = {
      invoice_date: invoiceDate,
      due_date: dueDate,
      source_ref: sourceRef.trim() || null,
      customer_name: customerName.trim(),
      customer_phone: customerPhone.trim() || null,
      customer_email: customerEmail.trim() || null,
      payment_status: paymentStatus,
      amount_paid: parseCurrency(amountPaid),
      tin: tin.trim() || null,
      payment_terms: paymentTerms.trim() || null,
      bank_name: bankName.trim() || null,
      account_name: accountName.trim() || null,
      account_number: accountNumber.trim() || null,
      mobile_money_number: mobileMoneyNumber.trim() || null,
      mobile_money_name: mobileMoneyName.trim() || null,
      notes: invoiceNotes.trim() || null,
      items: validItems.map(i => ({
        description: i.description.trim(),
        quantity: parseFloat(i.quantity) || 1,
        price: parseCurrency(i.price),
        subtotal: (parseFloat(i.quantity) || 1) * parseCurrency(i.price)
      }))
    };

    try {
      setSubmitting(true);
      const res = await fetch(`${API}/invoices`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        const msg = json.message || (json.errors ? Object.values(json.errors).flat().join(' ') : 'Failed to save invoice.');
        setSubmitError(msg);
        return;
      }
      onCreated(json.data);
    } catch (err) {
      setSubmitError('Network error. Unable to reach the server. Please check your internet connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={true} onClose={onClose} title="Create New Proforma Invoice" maxWidth="820px">
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }} data-invoice-form>
        {submitError && (
          <div style={{ padding: '12px 16px', borderRadius: 10, background: '#fef2f2', border: '1.5px solid #fecaca', color: '#b91c1c', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'flex-start', gap: 8 }}>
            <span style={{ fontSize: 16 }}>⚠️</span>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>Validation Error</div>
              <div>{submitError}</div>
            </div>
          </div>
        )}

        {customers && customers.length > 0 && (
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 6 }}>
              Quick Select Customer (Optional)
            </label>
            <select
              onChange={handleSelectCustomer}
              style={{ width: '100%', padding: '9px 12px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 13, background: '#fff' }}
            >
              <option value="">— Select an existing customer to auto-fill details —</option>
              {customers.map(c => (
                <option key={c.id} value={c.id}>{c.name} {c.phone ? `(${c.phone})` : ''}</option>
              ))}
            </select>
          </div>
        )}

        <div className="invoice-form-grid-3 resp-grid-3">
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 6 }}>
              Customer Name (Required)
            </label>
            <input
              type="text"
              placeholder="e.g., Jane Nakato, Hotel Manager"
              value={customerName}
              onChange={e => { setCustomerName(e.target.value); if (fieldErrors.customerName) setFieldErrors(prev => ({ ...prev, customerName: null })); }}
              style={{ width: '100%', padding: '9px 12px', border: '1.5px solid', borderColor: fieldErrors.customerName ? '#dc2626' : '#cbd5e1', borderRadius: 8, fontSize: 13 }}
            />
            {fieldErrors.customerName && <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 600, marginTop: 4, display: 'block' }}>{fieldErrors.customerName}</span>}
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 6 }}>
              Phone Number (Optional)
            </label>
            <input
              type="text"
              placeholder="+256 700 000 000"
              value={customerPhone}
              onChange={e => { setCustomerPhone(e.target.value); if (fieldErrors.customerPhone) setFieldErrors(prev => ({ ...prev, customerPhone: null })); }}
              style={{ width: '100%', padding: '9px 12px', border: '1.5px solid', borderColor: fieldErrors.customerPhone ? '#dc2626' : '#cbd5e1', borderRadius: 8, fontSize: 13 }}
            />
            {fieldErrors.customerPhone && <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 600, marginTop: 4, display: 'block' }}>{fieldErrors.customerPhone}</span>}
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 6 }}>
              Source / Reference
            </label>
            <input
              type="text"
              placeholder="e.g., ORDER-12345"
              value={sourceRef}
              onChange={e => setSourceRef(e.target.value)}
              style={{ width: '100%', padding: '9px 12px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 13 }}
            />
          </div>
        </div>

        <div className="invoice-form-grid-3 resp-grid-3">
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 6 }}>
              Customer Email (Optional)
            </label>
            <input
              type="email"
              placeholder="customer@example.com"
              value={customerEmail}
              onChange={e => { setCustomerEmail(e.target.value); if (fieldErrors.customerEmail) setFieldErrors(prev => ({ ...prev, customerEmail: null })); }}
              style={{ width: '100%', padding: '9px 12px', border: '1.5px solid', borderColor: fieldErrors.customerEmail ? '#dc2626' : '#cbd5e1', borderRadius: 8, fontSize: 13 }}
            />
            {fieldErrors.customerEmail && <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 600, marginTop: 4, display: 'block' }}>{fieldErrors.customerEmail}</span>}
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 6 }}>
              Invoice Date (Required)
            </label>
            <input
              type="date"
              value={invoiceDate}
              onChange={e => { setInvoiceDate(e.target.value); if (fieldErrors.invoiceDate) setFieldErrors(prev => ({ ...prev, invoiceDate: null })); }}
              style={{ width: '100%', padding: '9px 12px', border: '1.5px solid', borderColor: fieldErrors.invoiceDate ? '#dc2626' : '#cbd5e1', borderRadius: 8, fontSize: 13 }}
            />
            {fieldErrors.invoiceDate && <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 600, marginTop: 4, display: 'block' }}>{fieldErrors.invoiceDate}</span>}
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 6 }}>
              Due Date (Required)
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={e => { setDueDate(e.target.value); if (fieldErrors.dueDate) setFieldErrors(prev => ({ ...prev, dueDate: null })); }}
              min={invoiceDate}
              style={{ width: '100%', padding: '9px 12px', border: '1.5px solid', borderColor: fieldErrors.dueDate ? '#dc2626' : '#cbd5e1', borderRadius: 8, fontSize: 13 }}
            />
            {fieldErrors.dueDate && <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 600, marginTop: 4, display: 'block' }}>{fieldErrors.dueDate}</span>}
          </div>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <label style={{ fontSize: 13, fontWeight: 800, color: '#881337', textTransform: 'uppercase' }}>
              Invoice Line Items {fieldErrors.items && <span style={{ color: '#dc2626', fontSize: 11, marginLeft: 8 }}>⚠️ {fieldErrors.items}</span>}
            </label>
            <button
              type="button"
              onClick={handleAddItem}
              style={{ padding: '4px 12px', borderRadius: 6, border: 'none', background: '#be123c', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
            >
              + Add Item Line
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {items.map((item, idx) => (
              <div key={idx} style={{ border: '1.5px solid', borderColor: fieldErrors[`item_${idx}`] ? '#dc2626' : '#e2e8f0', borderRadius: 10, padding: '12px', background: item.mode === 'product' ? '#fafbff' : '#fff' }}>
                {/* Mode toggle */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => toggleItemMode(idx)}
                      style={{
                        padding: '3px 10px', borderRadius: 16, fontSize: 11, fontWeight: 700,
                        border: '1.5px solid',
                        borderColor: item.mode === 'manual' ? '#be123c' : '#3b82f6',
                        background: item.mode === 'manual' ? '#be123c' : '#3b82f6',
                        color: '#fff',
                        cursor: 'pointer',
                      }}
                    >
                      {item.mode === 'manual' ? '✍️ Manual Entry' : '📦 From Products'}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleItemMode(idx)}
                      style={{
                        padding: '3px 10px', borderRadius: 16, fontSize: 11, fontWeight: 600,
                        border: '1.5px solid #e2e8f0',
                        background: '#f8fafc',
                        color: '#64748b',
                        cursor: 'pointer',
                      }}
                    >
                      🔄 Switch Mode
                    </button>
                  </div>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(idx)}
                      style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', borderRadius: 6, padding: '4px 10px', fontWeight: 800, cursor: 'pointer', fontSize: 12 }}
                    >
                      ✕ Remove
                    </button>
                  )}
                </div>

                {/* Product dropdown mode */}
                {item.mode === 'product' && (
                  <div className="invoice-form-grid-3 resp-grid-3">
                    <div>
                      <label style={{ fontSize: 11, fontWeight: 600, color: '#64748b', display: 'block', marginBottom: 4 }}>SELECT PRODUCT</label>
                      <select
                        value={item.product_id}
                        onChange={e => handleProductSelect(idx, e.target.value)}
                        style={{ width: '100%', padding: '8px 12px', border: '1.5px solid #cbd5e1', borderRadius: 6, fontSize: 13, background: '#fff' }}
                        disabled={loadingProducts}
                      >
                        <option value="">— Choose from inventory —</option>
                        {products.map(p => (
                          <option key={p.id} value={p.id}>{p.name} (UGX {parseFloat(p.price || 0).toLocaleString()})</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: 11, fontWeight: 600, color: '#64748b', display: 'block', marginBottom: 4 }}>QUANTITY</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder="1"
                        value={item.quantity}
                        onChange={e => handleItemChange(idx, 'quantity', e.target.value)}
                        style={{ width: '100%', padding: '8px 12px', border: '1.5px solid #cbd5e1', borderRadius: 6, fontSize: 13, textAlign: 'center' }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: 11, fontWeight: 600, color: '#64748b', display: 'block', marginBottom: 4 }}>UNIT PRICE (UGX)</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0"
                        value={item.price}
                        onChange={e => handleItemChange(idx, 'price', e.target.value)}
                        style={{ width: '100%', padding: '8px 12px', border: '1.5px solid #cbd5e1', borderRadius: 6, fontSize: 13, textAlign: 'right', background: '#f8fafc' }}
                      />
                    </div>
                  </div>
                )}

                {/* Manual entry mode */}
                {item.mode === 'manual' && (
                  <div className="invoice-form-grid-3 resp-grid-3">
                    <input
                      type="text"
                      placeholder="Item description (e.g., Memory Foam Mattress Queen Size)"
                      value={item.description}
                      onChange={e => handleItemChange(idx, 'description', e.target.value)}
                      style={{ padding: '8px 12px', border: '1.5px solid #cbd5e1', borderRadius: 6, fontSize: 13 }}
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      placeholder="Quantity"
                      value={item.quantity}
                      onChange={e => handleItemChange(idx, 'quantity', e.target.value)}
                      style={{ padding: '8px 12px', border: '1.5px solid #cbd5e1', borderRadius: 6, fontSize: 13, textAlign: 'center' }}
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Unit Price (UGX)"
                      value={item.price}
                      onChange={e => handleItemChange(idx, 'price', e.target.value)}
                      style={{ padding: '8px 12px', border: '1.5px solid #cbd5e1', borderRadius: 6, fontSize: 13, textAlign: 'right' }}
                    />
                  </div>
                )}

                {/* Subtotal display */}
                {item.quantity && item.price && (
                  <div style={{ marginTop: 8, textAlign: 'right', fontSize: 12, color: '#475569', fontWeight: 600 }}>
                    Subtotal: <span style={{ color: '#881337', fontWeight: 800 }}>UGX {((parseFloat(item.quantity) || 0) * parseCurrency(item.price)).toLocaleString()}</span>
                  </div>
                )}

                {/* Item error */}
                {fieldErrors[`item_${idx}`] && (
                  <div style={{ marginTop: 8, padding: '6px 10px', background: '#fef2f2', borderRadius: 6, color: '#dc2626', fontSize: 11, fontWeight: 600 }}>
                    ⚠️ {fieldErrors[`item_${idx}`]}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', padding: '14px 20px', borderRadius: 10, border: '1.5px solid #e2e8f0' }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: '#475569' }}>Total Invoice Amount:</span>
          <span style={{ fontSize: 18, fontWeight: 900, color: '#881337' }}>UGX {calculateTotal().toLocaleString()}</span>
        </div>

        {/* ── PAYMENT STATUS ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
              Payment Status (Required)
            </label>
            <select
              value={paymentStatus}
              onChange={e => handleStatusChange(e.target.value)}
              style={{ width: '100%', padding: '10px 12px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 13, background: '#fff', fontWeight: 600, cursor: 'pointer' }}
            >
              <option value="paid">✅ Paid - Invoice has been fully paid</option>
              <option value="partial">⏳ Partial - Invoice partially paid, balance due</option>
              <option value="due">❌ Due - Invoice unpaid, full amount due</option>
            </select>
          </div>

          {/* PAID — show amount paid (pre-filled with total, editable) */}
          {paymentStatus === 'paid' && (
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#15803d', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                Amount Paid (UGX) (Required)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={amountPaid}
                onChange={e => {
                  const val = formatCurrencyInput(e.target.value);
                  setAmountPaid(val);
                  if (fieldErrors.amountPaid) setFieldErrors(prev => ({ ...prev, amountPaid: null }));
                }}
                style={{ width: '100%', padding: '10px 12px', border: '1.5px solid', borderColor: fieldErrors.amountPaid ? '#dc2626' : '#86efac', borderRadius: 8, fontSize: 14, fontWeight: 600, background: '#f0fdf4', boxSizing: 'border-box' }}
              />
              {fieldErrors.amountPaid && <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 600, marginTop: 4, display: 'block' }}>{fieldErrors.amountPaid}</span>}
            </div>
          )}

          {/* PARTIAL — amount paid (user fills) + amount due (auto-calculated) */}
          {paymentStatus === 'partial' && (
            <div className="invoice-form-grid-2 resp-grid-2">
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#b45309', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                  Amount Paid (UGX) (Required)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Enter partial amount paid"
                  value={amountPaid}
                  onChange={e => handlePartialPaidChange(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', border: '1.5px solid', borderColor: fieldErrors.amountPaid ? '#dc2626' : '#fcd34d', borderRadius: 8, fontSize: 14, fontWeight: 600, background: '#fffbeb', boxSizing: 'border-box' }}
                />
                {fieldErrors.amountPaid && <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 600, marginTop: 4, display: 'block' }}>{fieldErrors.amountPaid}</span>}
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#b91c1c', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                  Amount Due (UGX) — Auto-Calculated
                </label>
                <input
                  type="text"
                  readOnly
                  value={amountDue}
                  style={{ width: '100%', padding: '10px 12px', border: '1.5px solid #fca5a5', borderRadius: 8, fontSize: 14, fontWeight: 700, background: '#fef2f2', color: '#b91c1c', boxSizing: 'border-box', cursor: 'not-allowed' }}
                />
              </div>
            </div>
          )}

          {/* DUE — amount due (user fills manually) */}
          {paymentStatus === 'due' && (
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#b91c1c', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                Amount Due (UGX) (Required)
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="Enter full amount due"
                value={amountDue}
                onChange={e => {
                  const val = formatCurrencyInput(e.target.value);
                  setAmountDue(val);
                  if (fieldErrors.amountDue) setFieldErrors(prev => ({ ...prev, amountDue: null }));
                }}
                style={{ width: '100%', padding: '10px 12px', border: '1.5px solid', borderColor: fieldErrors.amountDue ? '#dc2626' : '#fca5a5', borderRadius: 8, fontSize: 14, fontWeight: 600, background: '#fef2f2', boxSizing: 'border-box' }}
              />
              {fieldErrors.amountDue && <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 600, marginTop: 4, display: 'block' }}>{fieldErrors.amountDue}</span>}
            </div>
          )}
        </div>

        {/* ── INVOICING, TAX & REMITTANCES (Autofilled from Settings, Editable) ── */}
        <div
          data-testid="invoice-remittance-section"
          style={{
            border: '1.5px solid #cbd5e1',
            borderRadius: 0,
            background: '#f8fafc',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Invoicing, Tax &amp; Remittances
            </div>
            <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>
              Autofilled from System Settings (editable)
            </span>
          </div>

          <div className="invoice-form-grid-2 resp-grid-2">
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 5 }}>
                Tax Identification Number (TIN / VAT)
              </label>
              <input
                data-testid="invoice-input-tin"
                type="text"
                placeholder="e.g., 1002345678"
                value={tin}
                onChange={e => { touchedRemittanceRef.current.tin = true; setTin(e.target.value); }}
                style={{ width: '100%', padding: '9px 12px', border: '1.5px solid #cbd5e1', borderRadius: 0, fontSize: 13, background: '#fff', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 5 }}>
                Payment Terms
              </label>
              <input
                data-testid="invoice-input-payment-terms"
                type="text"
                placeholder="e.g., Due upon receipt / Net 14 Days"
                value={paymentTerms}
                onChange={e => { touchedRemittanceRef.current.paymentTerms = true; setPaymentTerms(e.target.value); }}
                style={{ width: '100%', padding: '9px 12px', border: '1.5px solid #cbd5e1', borderRadius: 0, fontSize: 13, background: '#fff', boxSizing: 'border-box' }}
              />
            </div>
          </div>

          <div className="invoice-form-grid-3 resp-grid-3">
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 5 }}>
                Bank Name
              </label>
              <input
                data-testid="invoice-input-bank-name"
                type="text"
                placeholder="e.g., Stanbic Bank Uganda"
                value={bankName}
                onChange={e => { touchedRemittanceRef.current.bankName = true; setBankName(e.target.value); }}
                style={{ width: '100%', padding: '9px 12px', border: '1.5px solid #cbd5e1', borderRadius: 0, fontSize: 13, background: '#fff', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 5 }}>
                Account Name
              </label>
              <input
                data-testid="invoice-input-account-name"
                type="text"
                placeholder="e.g., Business Account Name"
                value={accountName}
                onChange={e => { touchedRemittanceRef.current.accountName = true; setAccountName(e.target.value); }}
                style={{ width: '100%', padding: '9px 12px', border: '1.5px solid #cbd5e1', borderRadius: 0, fontSize: 13, background: '#fff', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 5 }}>
                Account Number
              </label>
              <input
                data-testid="invoice-input-account-number"
                type="text"
                placeholder="e.g., 9030012345678"
                value={accountNumber}
                onChange={e => { touchedRemittanceRef.current.accountNumber = true; setAccountNumber(e.target.value); }}
                style={{ width: '100%', padding: '9px 12px', border: '1.5px solid #cbd5e1', borderRadius: 0, fontSize: 13, background: '#fff', boxSizing: 'border-box' }}
              />
            </div>
          </div>

          <div className="invoice-form-grid-2 resp-grid-2">
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 5 }}>
                Mobile Money Number
              </label>
              <input
                data-testid="invoice-input-momo-number"
                type="text"
                placeholder="e.g., +256 772 000 000"
                value={mobileMoneyNumber}
                onChange={e => { touchedRemittanceRef.current.mobileMoneyNumber = true; setMobileMoneyNumber(e.target.value); }}
                style={{ width: '100%', padding: '9px 12px', border: '1.5px solid #cbd5e1', borderRadius: 0, fontSize: 13, background: '#fff', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 5 }}>
                Mobile Money Registered Name
              </label>
              <input
                data-testid="invoice-input-momo-name"
                type="text"
                placeholder="e.g., Merchant Name"
                value={mobileMoneyName}
                onChange={e => { touchedRemittanceRef.current.mobileMoneyName = true; setMobileMoneyName(e.target.value); }}
                style={{ width: '100%', padding: '9px 12px', border: '1.5px solid #cbd5e1', borderRadius: 0, fontSize: 13, background: '#fff', boxSizing: 'border-box' }}
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 5 }}>
              Invoice Footer Notes / Terms &amp; Conditions (Optional)
            </label>
            <textarea
              data-testid="invoice-input-notes"
              rows={3}
              value={invoiceNotes}
              onChange={e => { touchedRemittanceRef.current.invoiceNotes = true; setInvoiceNotes(e.target.value); }}
              placeholder="e.g., Please quote invoice number as payment reference. Thank you for your business!"
              style={{
                width: '100%',
                padding: '10px 12px',
                border: '1.5px solid #cbd5e1',
                borderRadius: 0,
                fontSize: 13,
                color: '#0f172a',
                background: '#fff',
                resize: 'vertical',
                boxSizing: 'border-box',
                fontFamily: 'inherit',
                lineHeight: 1.6,
              }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, marginTop: 10 }}>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            style={{ flex: 1, padding: '10px 0', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', color: '#475569', fontWeight: 600, cursor: submitting ? 'not-allowed' : 'pointer', opacity: submitting ? 0.6 : 1 }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            style={{ flex: 1, padding: '10px 0', borderRadius: 8, border: 'none', background: '#881337', color: '#fff', fontWeight: 700, cursor: submitting ? 'not-allowed' : 'pointer', opacity: submitting ? 0.75 : 1, boxShadow: '0 4px 12px rgba(136,19,55,0.3)' }}
          >
            {submitting ? '⏳ Saving Invoice…' : '📄 Generate Invoice'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ════════════════════════════════════════════════
// INVOICE EDIT STATUS MODAL
// ════════════════════════════════════════════════
function InvoiceEditStatusModal({ invoice, onClose, onSave }) {
  const [status, setStatus] = useState(invoice.payment_status || 'paid');
  const [amountPaid, setAmountPaid] = useState(formatCurrencyInput(String(invoice.amount_paid ?? invoice.total_amount ?? '')));
  const [saving, setSaving] = useState(false);

  const total = parseFloat(invoice.total_amount || 0);
  const paid = parseCurrency(amountPaid);
  const balance = Math.max(0, total - paid);

  // Auto-derive status from amount paid when user changes the amount
  const handleAmountChange = (val) => {
    const formatted = formatCurrencyInput(val);
    setAmountPaid(formatted);
    const p = parseCurrency(formatted);
    if (p >= total) setStatus('paid');
    else if (p > 0) setStatus('partial');
    else setStatus('due');
  };

  const handleSave = async () => {
    setSaving(true);
    await onSave(invoice.id, status, parseCurrency(amountPaid));
    setSaving(false);
  };

  const statusOptions = [
    { value: 'paid',    label: 'Paid',    bg: '#dcfce7', color: '#15803d' },
    { value: 'partial', label: 'Partial', bg: '#fef3c7', color: '#b45309' },
    { value: 'due',     label: 'Due',     bg: '#fee2e2', color: '#b91c1c' },
  ];

  return (
    <Modal isOpen={true} onClose={onClose} title="Edit Payment Status" maxWidth="440px">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Invoice reference */}
        <div style={{ background: '#f8fafc', borderRadius: 10, padding: '12px 16px', border: '1px solid #e2e8f0' }}>
          <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>Invoice</p>
          <p style={{ margin: '2px 0 0', fontSize: 15, fontWeight: 800, color: '#0f172a' }}>{invoice.invoice_number}</p>
          <p style={{ margin: '2px 0 0', fontSize: 13, color: '#475569' }}>{invoice.customer_name} · Total: <strong>UGX {total.toLocaleString()}</strong></p>
        </div>

        {/* Status selector */}
        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
            Payment Status
          </label>
          <div style={{ display: 'flex', gap: 10 }}>
            {statusOptions.map(opt => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatus(opt.value)}
                style={{
                  flex: 1, padding: '10px 0', borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: 'pointer',
                  border: status === opt.value ? `2px solid ${opt.color}` : '2px solid #e2e8f0',
                  background: status === opt.value ? opt.bg : '#fff',
                  color: status === opt.value ? opt.color : '#64748b',
                  transition: 'all 0.12s'
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Amount paid */}
        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
            Amount Paid (UGX)
          </label>
          <input
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={amountPaid}
            onChange={e => handleAmountChange(e.target.value)}
            style={{ width: '100%', padding: '10px 12px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 14, fontWeight: 600, boxSizing: 'border-box' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 12, color: '#64748b' }}>
            <span>Balance remaining: <strong style={{ color: balance > 0 ? '#b91c1c' : '#15803d' }}>UGX {balance.toLocaleString()}</strong></span>
          </div>
        </div>

        {/* Action buttons */}
        <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            style={{ flex: 1, padding: '10px 0', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', color: '#475569', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            style={{
              flex: 1, padding: '10px 0', borderRadius: 8, border: 'none',
              background: '#881337', color: '#fff', fontWeight: 700, fontSize: 13,
              cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.75 : 1,
              boxShadow: '0 4px 12px rgba(136,19,55,0.25)'
            }}
          >
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ════════════════════════════════════════════════
// PRINT INVOICES LIST MODAL
// ════════════════════════════════════════════════
function PrintInvoicesListModal({ invoices = [], user, onClose }) {
  if (!invoices) return null;

  const handlePrint = () => {
    window.print();
  };

  const tenant = user?.tenant || {};
  const businessName = tenant.name || user?.name || 'Catalog Plus';
  const businessPhone = tenant.contacts && tenant.contacts.length > 0
    ? tenant.contacts.map(c => c.number).join(' / ')
    : (tenant.phone || user?.phone || '');
  const businessEmail = tenant.email || user?.email || '';
  const businessAddress = tenant.address || '';
  const logoUrl = getDocumentLogoUrl(tenant);

  const totalValue = invoices.reduce((s, i) => s + parseFloat(i.total_amount || 0), 0);
  const totalPaid = invoices.reduce((s, i) => s + parseFloat(i.amount_paid != null ? i.amount_paid : (i.payment_status === 'paid' ? i.total_amount : 0)), 0);
  const totalBalance = Math.max(0, totalValue - totalPaid);

  const handleExportCSV = () => {
    const exportData = invoices.map((inv, idx) => ({
      no: idx + 1,
      invoice_number: inv.invoice_number,
      customer: inv.customer_name,
      invoice_date: formatDate(inv.invoice_date, '—'),
      due_date: formatDate(inv.due_date, '—'),
      total_amount: inv.total_amount,
      amount_paid: inv.amount_paid,
      balance: Math.max(0, (inv.total_amount || 0) - (inv.amount_paid || 0)),
      status: (inv.payment_status || 'paid').toUpperCase(),
      type: inv._type === 'custom' ? 'Custom' : 'Sale'
    }));

    const headers = ['No', 'Invoice #', 'Customer', 'Invoice Date', 'Due Date', 'Total Amount', 'Amount Paid', 'Balance', 'Status', 'Type'];
    const keys = ['no', 'invoice_number', 'customer', 'invoice_date', 'due_date', 'total_amount', 'amount_paid', 'balance', 'status', 'type'];

    const csvContent = [
      `"Invoices List - ${businessName}"`,
      `"Generated: ${formatDateTime(new Date())}"`,
      '',
      headers.join(','),
      ...exportData.map(row => keys.map(k => {
        const val = row[k] ?? '';
        return typeof val === 'string' && (val.includes(',') || val.includes('"'))
          ? `"${val.replace(/"/g, '""')}"`
          : `"${val}"`;
      }).join(',')),
      '',
      `"TOTAL",,"${invoices.length} Invoices",,,"UGX ${totalValue.toLocaleString()}","UGX ${totalPaid.toLocaleString()}","UGX ${totalBalance.toLocaleString()}",,`
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `invoices_list_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
  };

  const todayStr = formatDate(new Date());

  return (
    <Modal isOpen={true} onClose={onClose} title="" size="xl" maxWidth="980px" className="invoices-list-modal">
      {/* ── Action bar (screen only, hidden on print) ── */}
      <div className="no-print invoice-list-action-bar" style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 18,
        paddingBottom: 14,
        borderBottom: '1px solid #e2e8f0',
        flexWrap: 'wrap',
        gap: 12
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          <div style={{
            width: 40, height: 40, borderRadius: 10,
            background: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 20, color: '#fff', boxShadow: '0 2px 8px rgba(124,58,237,0.3)', flexShrink: 0
          }}>
            🖨️
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>Invoices Print Preview</h3>
              <span style={{
                background: '#f3e8ff', color: '#7c3aed',
                fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 12
              }}>
                {invoices.length} {invoices.length === 1 ? 'Invoice' : 'Invoices'}
              </span>
            </div>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
              Preview formatted list before printing or saving to PDF
            </p>
          </div>
        </div>

        <div className="invoice-modal-action-buttons" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={handleExportCSV}
            className="invoice-action-btn invoice-action-btn-export"
            style={{
              padding: '9px 18px', borderRadius: 8, border: '1px solid #cbd5e1',
              background: '#fff', color: '#334155', fontWeight: 600, fontSize: 13,
              cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              transition: 'all 0.15s'
            }}
            onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
            onMouseLeave={e => e.currentTarget.style.background = '#fff'}
          >
            📥 Export CSV
          </button>
          <button
            onClick={handlePrint}
            className="invoice-action-btn invoice-action-btn-print"
            style={{
              padding: '9px 22px', borderRadius: 8, border: 'none',
              background: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)',
              color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
              boxShadow: '0 4px 12px rgba(124,58,237,0.35)',
              transition: 'transform 0.1s, box-shadow 0.15s'
            }}
            onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-1px)'}
            onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
          >
            🖨️ Print / Save PDF
          </button>
          <button
            onClick={onClose}
            className="invoice-action-btn invoice-action-btn-close"
            style={{
              padding: '9px 16px', borderRadius: 8, border: '1px solid #cbd5e1',
              background: '#fff', color: '#475569', fontWeight: 600, fontSize: 13,
              cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}
          >
            Close
          </button>
        </div>
      </div>

      {/* ── PRINTABLE INVOICES LIST DOCUMENT ── */}
      <div id="printable-invoices-list" className="invoice-list-doc" style={{
        background: '#ffffff',
        padding: '24px 28px',
        color: '#0f172a',
        fontFamily: "'Inter', 'Segoe UI', Arial, sans-serif",
        boxSizing: 'border-box'
      }}>
        {/* Header: Brand & Document Info */}
        <div className="invoice-list-header" style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16,
          paddingBottom: 20, borderBottom: '2px solid #0f172a', marginBottom: 20
        }}>
          {/* Brand info */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={businessName}
                style={{ width: 60, height: 60, objectFit: 'contain', borderRadius: 8, border: '1px solid #e2e8f0', padding: 4, flexShrink: 0 }}
                onError={e => { e.currentTarget.style.display = 'none'; }}
              />
            ) : (
              <div style={{
                width: 50, height: 50, borderRadius: 10,
                background: '#4f46e5', color: '#fff',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 800, fontSize: 18, flexShrink: 0
              }}>
                {businessName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em', wordBreak: 'break-word' }}>
                {businessName}
              </h2>
              <div style={{ fontSize: 12, color: '#475569', marginTop: 3, lineHeight: 1.4, wordBreak: 'break-word' }}>
                {businessAddress && <div>{businessAddress}</div>}
                <div>{[businessPhone && `Tel: ${businessPhone}`, businessEmail && `Email: ${businessEmail}`].filter(Boolean).join(' | ')}</div>
              </div>
            </div>
          </div>

          {/* Report Meta */}
          <div className="invoice-list-meta" style={{ textAlign: 'right', flexShrink: 0 }}>
            <div style={{
              display: 'inline-block', padding: '4px 12px',
              background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6,
              fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em'
            }}>
              Summary Statement
            </div>
            <h1 style={{ margin: '6px 0 2px', fontSize: 20, fontWeight: 800, color: '#0f172a' }}>
              INVOICES LIST
            </h1>
            <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
              Date: <strong>{todayStr}</strong>
            </p>
          </div>
        </div>

        {/* KPI Mini-cards */}
        <div className="invoice-list-kpi-grid" style={{
          display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12,
          marginBottom: 20, padding: 12, background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0'
        }}>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Total Invoices</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>{invoices.length}</div>
          </div>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Total Value</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>UGX {totalValue.toLocaleString()}</div>
          </div>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, color: '#16a34a', textTransform: 'uppercase' }}>Total Collected</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#16a34a', marginTop: 2 }}>UGX {totalPaid.toLocaleString()}</div>
          </div>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, color: '#dc2626', textTransform: 'uppercase' }}>Outstanding Balance</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: totalBalance > 0 ? '#dc2626' : '#0f172a', marginTop: 2 }}>UGX {totalBalance.toLocaleString()}</div>
          </div>
        </div>

        {/* Invoices Table */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1' }}>
                <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 700, color: '#334155' }}>#</th>
                <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 700, color: '#334155' }}>Invoice #</th>
                <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 700, color: '#334155' }}>Customer</th>
                <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 700, color: '#334155' }}>Date</th>
                <th style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700, color: '#334155' }}>Amount</th>
                <th style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700, color: '#334155' }}>Paid</th>
                <th style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700, color: '#334155' }}>Balance</th>
                <th style={{ padding: '8px 10px', textAlign: 'center', fontWeight: 700, color: '#334155' }}>Status</th>
                <th style={{ padding: '8px 10px', textAlign: 'center', fontWeight: 700, color: '#334155' }}>Type</th>
              </tr>
            </thead>
            <tbody>
              {invoices.length > 0 ? invoices.map((inv, idx) => {
                const amount = parseFloat(inv.total_amount || 0);
                const paid = parseFloat(inv.amount_paid != null ? inv.amount_paid : amount);
                const bal = Math.max(0, amount - paid);
                const status = (inv.payment_status || (bal === 0 ? 'paid' : (paid > 0 ? 'partial' : 'due'))).toLowerCase();
                
                const statusColor = status === 'paid' ? { bg: '#dcfce7', text: '#15803d' }
                  : status === 'partial' ? { bg: '#fef3c7', text: '#b45309' }
                  : { bg: '#fee2e2', text: '#b91c1c' };

                return (
                  <tr key={inv.id || idx} style={{
                    borderBottom: '1px solid #e2e8f0',
                    background: idx % 2 === 0 ? '#ffffff' : '#fafafa'
                  }}>
                    <td style={{ padding: '8px 10px', color: '#64748b' }}>{idx + 1}</td>
                    <td style={{ padding: '8px 10px', fontWeight: 700, color: '#0f172a' }}>{inv.invoice_number}</td>
                    <td style={{ padding: '8px 10px', color: '#334155' }}>{inv.customer_name || 'Walk-in'}</td>
                    <td style={{ padding: '8px 10px', color: '#64748b' }}>{formatDate(inv.invoice_date, '—')}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 600 }}>UGX {amount.toLocaleString()}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', color: '#16a34a' }}>UGX {paid.toLocaleString()}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', color: bal > 0 ? '#dc2626' : '#64748b' }}>UGX {bal.toLocaleString()}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                      <span style={{
                        padding: '2px 8px', borderRadius: 0,
                        fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
                        background: statusColor.bg, color: statusColor.text
                      }}>
                        {status}
                      </span>
                    </td>
                    <td style={{ padding: '8px 10px', textAlign: 'center', fontSize: 11, color: '#64748b' }}>
                      {inv._type === 'custom' ? 'Custom' : 'Sale'}
                    </td>
                  </tr>
                );
              }) : (
                <tr>
                  <td colSpan="9" style={{ padding: '24px', textAlign: 'center', color: '#94a3b8' }}>
                    No invoices recorded.
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr style={{ background: '#f8fafc', borderTop: '2px solid #0f172a', fontWeight: 800 }}>
                <td colSpan="4" style={{ padding: '10px', textAlign: 'left', color: '#0f172a' }}>
                  TOTAL ({invoices.length} {invoices.length === 1 ? 'Invoice' : 'Invoices'})
                </td>
                <td style={{ padding: '10px', textAlign: 'right', color: '#0f172a' }}>
                  UGX {totalValue.toLocaleString()}
                </td>
                <td style={{ padding: '10px', textAlign: 'right', color: '#16a34a' }}>
                  UGX {totalPaid.toLocaleString()}
                </td>
                <td style={{ padding: '10px', textAlign: 'right', color: totalBalance > 0 ? '#dc2626' : '#0f172a' }}>
                  UGX {totalBalance.toLocaleString()}
                </td>
                <td colSpan="2"></td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Footer */}
        <div className="invoice-list-footer" style={{
          marginTop: 24, paddingTop: 14, borderTop: '1px solid #e2e8f0',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8,
          fontSize: 11, color: '#94a3b8'
        }}>
          <div>Printed from {businessName} Management System</div>
          <div>Generated on {formatDateTime(new Date())}</div>
        </div>
      </div>
    </Modal>
  );
}

// ════════════════════════════════════════════════
// INVOICES TAB COMPONENT
// ════════════════════════════════════════════════
function InvoicesTab({ sales, customers, user, token, toast }) {
  const [customInvoices, setCustomInvoices] = useState([]);
  const [loadingInvoices, setLoadingInvoices] = useState(true);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [showPrintListModal, setShowPrintListModal] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState(null);   // invoice being status-edited
  const [search, setSearch] = useState('');
  const [datePreset, setDatePreset] = useState('all'); // 'all' | 'today' | 'week' | 'month' | 'custom'
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Fetch persisted custom invoices from the backend on mount
  useEffect(() => {
    const fetchInvoices = async () => {
      try {
        const res = await fetch(`${API}/invoices`, {
          headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' }
        });
        const json = await res.json();
        if (json.success) {
          setCustomInvoices(json.data || []);
        }
      } catch (err) {
        console.error('Failed to load invoices', err);
      } finally {
        setLoadingInvoices(false);
      }
    };
    fetchInvoices();
  }, [token]);

  // Derive invoice rows from sales (sale-based invoices, always present)
  const saleInvoices = (sales || []).map(s => ({
    id: `sale-${s.id}`,
    _type: 'sale',
    invoice_number: `INV/25-26/${String(s.id).padStart(4, '0')}`,
    invoice_date: (s.sale_date || s.created_at || '').slice(0, 10),
    due_date: (s.sale_date || s.created_at || '').slice(0, 10),
    customer_name: s.customer?.name || 'Walk-in Customer',
    customer_email: s.customer?.email || '',
    customer_phone: s.customer?.phone || s.customer?.contact || '',
    customer_address: s.customer?.address || '',
    total_amount: parseFloat(s.total_amount || 0),
    amount_paid: parseFloat(s.total_amount || 0),
    payment_status: 'paid',
    items: s.sale_items || s.saleItems || [],
    source_ref: `S${String(s.id).padStart(5, '0')}`
  }));

  // Normalise custom invoices from DB for the same shape
  const dbInvoices = customInvoices.map(inv => ({
    ...inv,
    _type: 'custom',
    invoice_date: inv.invoice_date ? String(inv.invoice_date).slice(0, 10) : '',
    due_date: inv.due_date ? String(inv.due_date).slice(0, 10) : '',
    total_amount: parseFloat(inv.total_amount || 0),
    amount_paid: parseFloat(inv.amount_paid || 0),
  }));

  // Merge: custom invoices first (newest), then sale-based
  const invoicesList = [...dbInvoices, ...saleInvoices];

  const getLocalIsoDate = (offsetDays = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const matchesInvoiceDateFilter = (inv) => {
    const rawDate = String(inv.invoice_date || '').slice(0, 10);
    if (datePreset === 'all' && !dateFrom && !dateTo) return true;
    if (!rawDate) return false;

    if (datePreset === 'today') {
      return rawDate === getLocalIsoDate(0);
    }
    if (datePreset === 'week') {
      const now = new Date();
      const dow = now.getDay();
      const diffToMonday = dow === 0 ? -6 : 1 - dow;
      const startIso = getLocalIsoDate(diffToMonday);
      const endIso = getLocalIsoDate(diffToMonday + 6);
      return rawDate >= startIso && rawDate <= endIso;
    }
    if (datePreset === 'month') {
      const monthPrefix = getLocalIsoDate(0).slice(0, 7);
      return rawDate.startsWith(monthPrefix);
    }

    if (dateFrom && rawDate < dateFrom) return false;
    if (dateTo && rawDate > dateTo) return false;
    return true;
  };

  const hasActiveInvoiceFilters = Boolean(search.trim() || datePreset !== 'all' || dateFrom || dateTo);

  const filteredInvoices = invoicesList.filter(inv => {
    const matchesSearch =
      !search ||
      inv.invoice_number.toLowerCase().includes(search.toLowerCase()) ||
      inv.customer_name.toLowerCase().includes(search.toLowerCase());

    return matchesSearch && matchesInvoiceDateFilter(inv);
  });

  const handleDeleteInvoice = async (inv) => {
    if (inv._type !== 'custom') return;
    if (!window.confirm(`Delete invoice ${inv.invoice_number}? This cannot be undone.`)) return;
    try {
      const res = await fetch(`${API}/invoices/${inv.id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' }
      });
      const json = await res.json();
      if (json.success) {
        setCustomInvoices(prev => prev.filter(i => i.id !== inv.id));
        if (selectedInvoice?.id === inv.id) setSelectedInvoice(null);
        toast && toast.success('Invoice deleted', 'The invoice has been removed.');
      } else {
        toast && toast.error('Delete failed', json.message || 'Failed to delete invoice.');
      }
    } catch (err) {
      toast && toast.error('Network error', 'Please try again.');
    }
  };

  const handleSaveStatus = async (invoiceId, newStatus, amountPaid) => {
    try {
      const res = await fetch(`${API}/invoices/${invoiceId}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({ payment_status: newStatus, amount_paid: amountPaid })
      });
      const json = await res.json();
      if (json.success) {
        setCustomInvoices(prev =>
          prev.map(i => i.id === invoiceId ? { ...i, payment_status: json.data.payment_status, amount_paid: parseFloat(json.data.amount_paid) } : i)
        );
        setEditingInvoice(null);
        toast && toast.success('Status updated', 'Invoice payment status has been saved.');
      } else {
        toast && toast.error('Update failed', json.message || 'Failed to update invoice.');
      }
    } catch (err) {
      toast && toast.error('Network error', 'Please try again.');
    }
  };

  const statusStyle = (status) => {
    if (status === 'paid') return { background: '#dcfce7', color: '#15803d' };
    if (status === 'partial') return { background: '#fef3c7', color: '#b45309' };
    return { background: '#fee2e2', color: '#b91c1c' };
  };

  return (
    <div style={{ maxWidth: 1400, margin: '0 auto', padding: '4px 0 32px' }}>
      {/* Top Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: '#0f172a' }}>Invoices & Proforma Generator</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>Generate, view, and print branded invoices featuring Zziwa & Sons branding</p>
          <ModuleGuideButtons moduleId="invoices" variant="light" />
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {/* Refresh Button */}
          <button
            onClick={() => {
              const fetchInvoices = async () => {
                try {
                  const res = await fetch(`${API}/invoices`, {
                    headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' }
                  });
                  const json = await res.json();
                  if (json.success) {
                    setCustomInvoices(json.data || []);
                    toast && toast.success('Refreshed', 'Invoice list updated successfully.');
                  }
                } catch (err) {
                  toast && toast.error('Refresh failed', 'Could not reload invoices.');
                }
              };
              fetchInvoices();
            }}
            style={{
              padding: '10px 16px', borderRadius: 10, border: '1px solid #cbd5e1',
              background: '#fff', color: '#475569', fontWeight: 600,
              fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
              transition: 'all 0.15s'
            }}
            onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#94a3b8'; }}
            onMouseLeave={e => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
          >
            🔄 Refresh
          </button>
          
          {/* Export Button */}
          <button
            onClick={() => {
              const exportData = invoicesList.map(inv => ({
                invoice_number: inv.invoice_number,
                customer: inv.customer_name,
                invoice_date: inv.invoice_date,
                due_date: inv.due_date,
                total_amount: inv.total_amount,
                amount_paid: inv.amount_paid,
                balance: inv.total_amount - inv.amount_paid,
                status: inv.payment_status,
                type: inv._type === 'custom' ? 'Custom' : 'Sale'
              }));
              
              const headers = Object.keys(exportData[0] || {});
              const csvContent = [
                headers.join(','),
                ...exportData.map(row => headers.map(h => {
                  const value = row[h] || '';
                  return typeof value === 'string' && (value.includes(',') || value.includes('"')) 
                    ? `"${value.replace(/"/g, '""')}"` 
                    : value;
                }).join(','))
              ].join('\n');
              
              const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
              const link = document.createElement('a');
              link.href = URL.createObjectURL(blob);
              link.download = `invoices_export_${new Date().toISOString().split('T')[0]}.csv`;
              link.click();
              
              toast && toast.success('Exported', `${exportData.length} invoices exported to CSV.`);
            }}
            style={{
              padding: '10px 16px', borderRadius: 10, border: 'none',
              background: '#2563eb', color: '#fff', fontWeight: 600,
              fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
              transition: 'background 0.15s'
            }}
            onMouseEnter={e => e.currentTarget.style.background = '#1d4ed8'}
            onMouseLeave={e => e.currentTarget.style.background = '#2563eb'}
          >
            📥 Export CSV
          </button>
          
          {/* Print List Button */}
          <button
            onClick={() => setShowPrintListModal(true)}
            style={{
              padding: '10px 16px', borderRadius: 10, border: 'none',
              background: '#7c3aed', color: '#fff', fontWeight: 600,
              fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
              transition: 'background 0.15s',
              boxShadow: '0 2px 8px rgba(124,58,237,0.25)'
            }}
            onMouseEnter={e => e.currentTarget.style.background = '#6d28d9'}
            onMouseLeave={e => e.currentTarget.style.background = '#7c3aed'}
          >
            🖨️ Print List
          </button>
          
          {/* Create Invoice Button */}
          <button
            onClick={() => setShowCreateModal(true)}
            style={{
              padding: '10px 20px', borderRadius: 10, border: 'none',
              background: '#881337', color: '#ffffff', fontWeight: 700,
              fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8,
              boxShadow: '0 4px 14px rgba(136,19,55,0.25)'
            }}
          >
            <span style={{ fontSize: 16 }}>+</span> Create Custom Invoice
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="kpi-grid-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 24 }}>
        {[
          { label: 'Total Invoices', value: invoicesList.length, color: '#881337', icon: '📄' },
          { label: 'Total Invoiced Value', value: `UGX ${invoicesList.reduce((s, i) => s + i.total_amount, 0).toLocaleString()}`, color: '#be123c', icon: '💰' },
          { label: 'Collected Amount', value: `UGX ${invoicesList.reduce((s, i) => s + i.amount_paid, 0).toLocaleString()}`, color: '#16a34a', icon: '✅' },
        ].map(k => (
          <div key={k.label} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 0, padding: '18px 22px', borderTop: `3px solid ${k.color}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <p style={{ margin: '0 0 6px', fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{k.label}</p>
                <h3 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: '#0f172a' }}>{k.value}</h3>
              </div>
              <span style={{ fontSize: 24 }}>{k.icon}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Search & Date Filter Container (Flat Corners) */}
      <div
        className="invoices-filter-container"
        data-testid="invoices-filter-container"
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: 0,
          padding: '16px 18px',
          marginBottom: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div className="invoices-filter-top-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
          <input
            type="text"
            placeholder="Search by invoice # or customer name..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ flex: '1 1 260px', maxWidth: 420, padding: '10px 14px', borderRadius: 0, border: '1.5px solid #cbd5e1', fontSize: 13 }}
          />

          <div className="invoices-date-presets" role="group" aria-label="Filter invoices by date period" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {[
              { id: 'all', label: 'All Dates' },
              { id: 'today', label: 'Today' },
              { id: 'week', label: 'This Week' },
              { id: 'month', label: 'This Month' },
            ].map(preset => {
              const active = datePreset === preset.id && !dateFrom && !dateTo;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`invoices-date-preset-${preset.id}`}
                  className={`invoices-date-preset-btn${active ? ' is-active' : ''}`}
                  onClick={() => {
                    setDatePreset(preset.id);
                    setDateFrom('');
                    setDateTo('');
                  }}
                  style={{
                    padding: '8px 13px',
                    borderRadius: 0,
                    border: active ? '1px solid #0B1F3A' : '1px solid #cbd5e1',
                    background: active ? '#0B1F3A' : '#f1f5f9',
                    color: active ? '#ffffff' : '#0B1F3A',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="invoices-date-range-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end', paddingTop: 10, borderTop: '1px solid #f1f5f9' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 160px', maxWidth: 220 }}>
            <label htmlFor="invoices-date-from" style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              From Date
            </label>
            <input
              id="invoices-date-from"
              data-testid="invoices-date-from"
              type="date"
              value={dateFrom}
              onChange={e => {
                setDateFrom(e.target.value);
                setDatePreset(e.target.value || dateTo ? 'custom' : 'all');
              }}
              style={{ padding: '8px 10px', borderRadius: 0, border: '1.5px solid #cbd5e1', fontSize: 13, background: '#fff', color: '#0f172a' }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 160px', maxWidth: 220 }}>
            <label htmlFor="invoices-date-to" style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              To Date
            </label>
            <input
              id="invoices-date-to"
              data-testid="invoices-date-to"
              type="date"
              value={dateTo}
              onChange={e => {
                setDateTo(e.target.value);
                setDatePreset(dateFrom || e.target.value ? 'custom' : 'all');
              }}
              style={{ padding: '8px 10px', borderRadius: 0, border: '1.5px solid #cbd5e1', fontSize: 13, background: '#fff', color: '#0f172a' }}
            />
          </div>

          {hasActiveInvoiceFilters && (
            <button
              type="button"
              data-testid="invoices-clear-filters-btn"
              className="invoices-clear-filters-btn"
              onClick={() => {
                setSearch('');
                setDatePreset('all');
                setDateFrom('');
                setDateTo('');
              }}
              style={{
                padding: '9px 14px',
                borderRadius: 0,
                border: '1px solid #cbd5e1',
                background: '#f8fafc',
                color: '#0B1F3A',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Clear Filters
            </button>
          )}
        </div>
      </div>

      {/* Invoices List Table */}
      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 0, overflow: 'hidden' }}>
        {loadingInvoices ? (
          <div style={{ padding: 36, textAlign: 'center', color: '#94a3b8', fontSize: 14 }}>Loading invoices…</div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1.5px solid #e2e8f0' }}>
                {['Invoice #', 'Customer', 'Date', 'Amount', 'Status', 'Type', 'Actions'].map(h => (
                  <th key={h} style={{ padding: '12px 18px', textAlign: h === 'Amount' ? 'right' : 'left', fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredInvoices.length > 0 ? filteredInvoices.map(inv => (
                <tr key={inv.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '14px 18px', fontSize: 13, fontWeight: 800, color: '#881337' }}>{inv.invoice_number}</td>
                  <td style={{ padding: '14px 18px', fontSize: 13, fontWeight: 600, color: '#0f172a' }}>{inv.customer_name}</td>
                  <td style={{ padding: '14px 18px', fontSize: 13, color: '#64748b' }}>{formatDate(inv.invoice_date, '—')}</td>
                  <td style={{ padding: '14px 18px', textAlign: 'right', fontSize: 14, fontWeight: 700, color: '#0f172a' }}>UGX {inv.total_amount.toLocaleString()}</td>
                  <td style={{ padding: '14px 18px' }}>
                    <span style={{ padding: '3px 10px', borderRadius: 0, fontSize: 11, fontWeight: 800, ...statusStyle(inv.payment_status) }}>
                      {(inv.payment_status || 'paid').toUpperCase()}
                    </span>
                  </td>
                  <td style={{ padding: '14px 18px' }}>
                    <span style={{
                      padding: '2px 8px', borderRadius: 0, fontSize: 11, fontWeight: 700,
                      background: inv._type === 'custom' ? '#eff6ff' : '#f0fdf4',
                      color: inv._type === 'custom' ? '#1d4ed8' : '#15803d'
                    }}>
                      {inv._type === 'custom' ? 'Custom' : 'Sale'}
                    </span>
                  </td>
                  <td style={{ padding: '14px 18px' }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <button
                        onClick={() => setSelectedInvoice(inv)}
                        style={{
                          padding: '6px 14px', borderRadius: 6, border: '1px solid #881337',
                          background: '#fff1f2', color: '#881337', fontWeight: 700, fontSize: 12, cursor: 'pointer',
                          display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap'
                        }}
                      >
                        <span>📄</span> View / Print
                      </button>
                      {inv._type === 'custom' && (
                        <button
                          onClick={() => setEditingInvoice(inv)}
                          style={{
                            padding: '6px 10px', borderRadius: 6, border: '1px solid #bfdbfe',
                            background: '#eff6ff', color: '#1d4ed8', fontWeight: 700, fontSize: 12, cursor: 'pointer'
                          }}
                          title="Edit payment status"
                        >
                          ✏️ Status
                        </button>
                      )}
                      {inv._type === 'custom' && (
                        <button
                          onClick={() => handleDeleteInvoice(inv)}
                          style={{
                            padding: '6px 10px', borderRadius: 6, border: '1px solid #fecaca',
                            background: '#fef2f2', color: '#dc2626', fontWeight: 700, fontSize: 12, cursor: 'pointer'
                          }}
                          title="Delete invoice"
                        >
                          🗑
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )) : (
                <tr>
                  <td colSpan="7" style={{ padding: '36px', textAlign: 'center', color: '#94a3b8', fontSize: 14 }}>
                    No invoices found matching search query.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Printable Invoice Modal */}
      {selectedInvoice && (
        <PrintableInvoiceModal
          invoice={selectedInvoice}
          user={user}
          onClose={() => setSelectedInvoice(null)}
        />
      )}

      {/* Print Invoices List Modal */}
      {showPrintListModal && (
        <PrintInvoicesListModal
          invoices={filteredInvoices}
          user={user}
          onClose={() => setShowPrintListModal(false)}
        />
      )}

      {/* Create Custom Invoice Modal */}
      {showCreateModal && (
        <CustomInvoiceCreateModal
          user={user}
          customers={customers}
          token={token}
          onClose={() => setShowCreateModal(false)}
          onCreated={(savedInvoice) => {
            setCustomInvoices(prev => [savedInvoice, ...prev]);
            setShowCreateModal(false);
            setSelectedInvoice({ ...savedInvoice, _type: 'custom' });
            toast && toast.success('Invoice created', 'Saved successfully and ready to print.');
          }}
        />
      )}

      {/* Edit Payment Status Modal */}
      {editingInvoice && (
        <InvoiceEditStatusModal
          invoice={editingInvoice}
          onClose={() => setEditingInvoice(null)}
          onSave={handleSaveStatus}
        />
      )}
    </div>
  );
}

export default InvoicesTab;
export { InvoicesTab, PrintableInvoiceModal, PrintInvoicesListModal, CustomInvoiceCreateModal, InvoiceEditStatusModal };
