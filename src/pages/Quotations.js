import React, { useState, useEffect, useCallback } from 'react';
import Modal from '../components/ui/Modal';
import ModuleGuideButtons from '../components/ui/ModuleGuideButtons';
import styles from '../styles/dashboardStyles';
import { formatCurrencyInput, parseCurrency } from '../utils/currency';
import { API_URL as API } from '../config/api';
import { getDocumentLogoUrl, getDocumentSignatureUrl } from '../utils/branding';
import { formatDate } from '../utils/dateFormat';

// ══════════════════════════════════════════════════════════════════════════
// PRINTABLE QUOTATION MODAL (Screen preview + PDF export / Browser Print)
// ══════════════════════════════════════════════════════════════════════════
function PrintableQuotationModal({ quotation, user, onClose, onConvertToInvoice }) {
  if (!quotation) return null;

  const handlePrint = () => {
    window.print();
  };

  const tenant = user?.tenant || quotation?.tenant || {};
  const businessName    = tenant.name    || user?.name  || 'Smart Trendz';
  const businessPhone   = tenant.phone   || user?.phone || '0776 293691';
  const businessEmail   = tenant.email   || user?.email || '';
  const businessAddress = tenant.address || 'Shop 311, Level 3, Kooki Tower Opp. City Square';
  const tenantLogoSource   = (user?.tenant && 'logo_url' in user.tenant) ? user.tenant.logo_url : quotation.tenant?.logo_url;
  const tenantSigSource    = (user?.tenant && 'signature_url' in user.tenant) ? user.tenant.signature_url : quotation.tenant?.signature_url;
  const logoUrl            = getDocumentLogoUrl(quotation.logo_url || tenantLogoSource);
  const quotationSignature = getDocumentSignatureUrl(quotation.signature_url || tenantSigSource);

  const items = quotation.items || [];
  const subtotal = quotation.subtotal != null
    ? parseFloat(quotation.subtotal)
    : items.reduce((s, i) => s + (parseFloat(i.subtotal) || (parseFloat(i.price || 0) * parseFloat(i.quantity || 1))), 0);
  const discount = parseFloat(quotation.discount_amount || 0);
  const tax      = parseFloat(quotation.tax_amount || 0);
  const total    = parseFloat(quotation.total_amount || (subtotal - discount + tax));

  const fmtDate = (d) => formatDate(d, '—');

  const quoteNumber = quotation.quotation_number || `QT/26-27/${String(quotation.id || '0001').padStart(4, '0')}`;
  const quoteDate   = fmtDate(quotation.quotation_date || quotation.created_at);
  const validUntil  = fmtDate(quotation.valid_until);
  const customerName    = quotation.customer_name || quotation.customer?.name || 'Valued Customer';
  const customerPhone   = quotation.customer_phone || quotation.customer?.phone || '';
  const customerEmail   = quotation.customer_email || quotation.customer?.email || '';
  const customerAddress = quotation.customer_address || quotation.customer?.address || '';
  const status          = quotation.status || 'pending';

  // Export quotation to CSV
  const handleExportCSV = () => {
    const quoteData = items.map((item, idx) => ({
      no: idx + 1,
      item: item.description || item.name || `Item ${idx + 1}`,
      quantity: item.quantity || 1,
      unit_price: item.price || 0,
      subtotal: item.subtotal || (item.price * item.quantity),
    }));

    const csvHeader = ['#', 'Item Description', 'Quantity', 'Unit Price (UGX)', 'Subtotal (UGX)'].join(',');
    const csvRows = quoteData.map(r =>
      `"${r.no}","${r.item}",${r.quantity},${r.unit_price},${r.subtotal}`
    );

    csvRows.push('');
    csvRows.push(`"Subtotal",,,,"${subtotal}"`);
    if (discount > 0) csvRows.push(`"Discount",,,,"-${discount}"`);
    if (tax > 0) csvRows.push(`"Tax",,,,"${tax}"`);
    csvRows.push(`"Grand Total",,,,"${total}"`);

    const csvContent = [
      `Quotation: ${quoteNumber}`,
      `Customer: ${customerName}`,
      `Date Issued: ${quoteDate}`,
      `Valid Until: ${validUntil}`,
      `Status: ${status.toUpperCase()}`,
      '',
      csvHeader,
      ...csvRows,
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `quotation_${quoteNumber.replace(/[\\]/g, '_').replace(/\//g, '_')}_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
  };

  return (
    <Modal isOpen={true} onClose={onClose} title="" size="xl" className="invoice-modal">
      {/* ── Screen Action Bar (Hidden on print) ── */}
      <div className="no-print qt-doc-action-bar" style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        marginBottom: 18, paddingBottom: 14, borderBottom: '1px solid #e2e8f0',
        flexWrap: 'wrap', gap: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <div style={{
            width: 38, height: 38, borderRadius: 8, background: '#eff6ff',
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, flexShrink: 0,
          }}>
            📋
          </div>
          <div style={{ minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#0f172a', wordBreak: 'break-word' }}>{quoteNumber}</p>
            <p style={{ margin: 0, fontSize: 12, color: '#64748b', wordBreak: 'break-word' }}>Quote for {customerName}</p>
          </div>
        </div>

        <div className="qt-doc-action-buttons" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleExportCSV}
            className="qt-doc-btn qt-doc-btn-export"
            style={{
              padding: '9px 16px', borderRadius: 7, border: 'none', background: '#16a34a',
              color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, boxShadow: '0 2px 8px rgba(22,163,74,0.25)',
            }}
          >
            📥 Export CSV
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="qt-doc-btn qt-doc-btn-print"
            style={{
              padding: '9px 18px', borderRadius: 7, border: 'none', background: '#0f172a',
              color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, boxShadow: '0 2px 8px rgba(15,23,42,0.25)',
            }}
          >
            🖨️ Export PDF / Print
          </button>

          {status !== 'converted' && onConvertToInvoice && (
            <button
              type="button"
              onClick={() => onConvertToInvoice(quotation)}
              className="qt-doc-btn qt-doc-btn-convert"
              style={{
                padding: '9px 16px', borderRadius: 7, border: 'none', background: '#2563eb',
                color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, boxShadow: '0 2px 8px rgba(37,99,235,0.25)',
              }}
            >
              ⚡ Convert to Invoice
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="qt-doc-btn qt-doc-btn-close"
            style={{
              padding: '9px 16px', borderRadius: 7, border: '1px solid #cbd5e1',
              background: '#fff', color: '#475569', fontWeight: 600, fontSize: 13, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            Close
          </button>
        </div>
      </div>

      {/* ══════════════════════════════════════════════
          PRINTABLE QUOTATION BODY
          ══════════════════════════════════════════════ */}
      <div id="printable-quotation" className="qt-doc-sheet" style={{
        background: '#ffffff',
        padding: '36px 44px 32px',
        fontFamily: "'Inter', 'Segoe UI', Arial, sans-serif",
        color: '#0f172a',
        boxSizing: 'border-box',
        position: 'relative',
        overflow: 'hidden',
        width: '100%',
      }}>
        {/* Decorative corner accent */}
        <div className="qt-doc-watermark" style={{
          position: 'absolute', top: -70, right: -70,
          width: 220, height: 220, borderRadius: '50%',
          background: 'rgba(37,99,235,0.05)', pointerEvents: 'none',
        }} />

        {/* ── HEADER: Business info left · Document details right ── */}
        <div className="qt-doc-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24, gap: 20 }}>
          {/* Company branding */}
          <div className="qt-doc-header-brand" style={{ flex: 1, minWidth: 0 }}>
            {logoUrl ? (
              <img
                data-testid="quotation-logo-img"
                src={logoUrl}
                alt="Logo"
                className="qt-doc-logo"
                style={{ maxHeight: 54, maxWidth: 160, marginBottom: 8, objectFit: 'contain', display: 'block' }}
              />
            ) : null}
            <h2 className="qt-doc-business-name" style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 900, color: '#0f172a', letterSpacing: '-0.3px', textTransform: 'uppercase', wordBreak: 'break-word' }}>
              {businessName}
            </h2>
            <div style={{ fontSize: 12, color: '#475569', lineHeight: 1.6, wordBreak: 'break-word' }}>
              {businessAddress && <div>{businessAddress}</div>}
              {businessPhone && <div>Tel: <span style={{ fontWeight: 600 }}>{businessPhone}</span></div>}
              {businessEmail && <div>Email: {businessEmail}</div>}
            </div>
          </div>

          {/* Quotation title & number */}
          <div className="qt-doc-header-meta" style={{ textAlign: 'right', flexShrink: 0 }}>
            <div className="qt-doc-badge" style={{
              display: 'inline-block', background: '#0f172a', color: '#ffffff',
              padding: '6px 16px', borderRadius: 6, fontSize: 18, fontWeight: 900,
              letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 6,
            }}>
              QUOTATION
            </div>
            <div className="qt-doc-number" style={{ fontSize: 14, fontWeight: 800, color: '#2563eb', marginBottom: 4, wordBreak: 'break-word' }}>
              {quoteNumber}
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.04em' }}>
              Official Price Estimate
            </div>
            <div style={{ marginTop: 6 }}>
              <span style={{
                display: 'inline-block',
                padding: '2px 10px',
                borderRadius: 0,
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                background: status === 'accepted' ? '#dcfce7' : status === 'declined' ? '#fee2e2' : status === 'converted' ? '#dbeafe' : '#fef3c7',
                color: status === 'accepted' ? '#166534' : status === 'declined' ? '#991b1b' : status === 'converted' ? '#1e40af' : '#92400e',
              }}>
                ● {status}
              </span>
            </div>
          </div>
        </div>

        {/* ── CLIENT & QUOTATION META CARD ── */}
        <div className="qt-doc-meta-card" style={{
          display: 'grid', gridTemplateColumns: '1.2fr 0.8fr',
          border: '1.5px solid #cbd5e1', borderRadius: 10,
          overflow: 'hidden', marginBottom: 22,
        }}>
          {/* Customer box */}
          <div className="qt-doc-client-box" style={{ padding: '14px 18px', borderRight: '1.5px solid #cbd5e1', background: '#f8fafc', minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
              Quotation Prepared For
            </div>
            <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', marginBottom: 4, wordBreak: 'break-word' }}>
              {customerName}
            </div>
            <div style={{ fontSize: 12, color: '#475569', lineHeight: 1.5, wordBreak: 'break-word' }}>
              {customerPhone && <div>Phone: {customerPhone}</div>}
              {customerEmail && <div>Email: {customerEmail}</div>}
              {customerAddress && <div>Address: {customerAddress}</div>}
            </div>
          </div>

          {/* Dates & Reference */}
          <div className="qt-doc-dates-box" style={{ padding: '14px 18px', background: '#ffffff', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 8, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 12 }}>
              <span style={{ color: '#64748b', fontWeight: 600 }}>Date Issued:</span>
              <span style={{ fontWeight: 700, color: '#0f172a' }}>{quoteDate}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 12 }}>
              <span style={{ color: '#64748b', fontWeight: 600 }}>Valid Until:</span>
              <span style={{ fontWeight: 700, color: quotation.valid_until && new Date(quotation.valid_until) < new Date() ? '#dc2626' : '#0f172a' }}>
                {validUntil}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 12 }}>
              <span style={{ color: '#64748b', fontWeight: 600 }}>Prepared By:</span>
              <span style={{ fontWeight: 600, color: '#475569', textAlign: 'right', wordBreak: 'break-word' }}>{quotation.user?.name || user?.name || 'Sales Officer'}</span>
            </div>
          </div>
        </div>

        {/* ── LINE ITEMS TABLE (Desktop & Print) ── */}
        <div className="qt-doc-items-desktop" style={{ border: '1.5px solid #cbd5e1', borderRadius: 10, overflow: 'hidden', marginBottom: 20 }}>
          <table className="qt-doc-items-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#0f172a', color: '#ffffff' }}>
                <th style={{ padding: '10px 14px', textAlign: 'center', fontSize: 11, fontWeight: 800, width: 44, textTransform: 'uppercase', letterSpacing: '0.05em' }}>#</th>
                <th style={{ padding: '10px 14px', textAlign: 'left',   fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Item Description</th>
                <th style={{ padding: '10px 14px', textAlign: 'center', fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', width: 90 }}>Qty</th>
                <th style={{ padding: '10px 14px', textAlign: 'right',  fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', width: 140 }}>Unit Price</th>
                <th style={{ padding: '10px 14px', textAlign: 'right',  fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', width: 150 }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ padding: '24px 18px', textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>No items added</td>
                </tr>
              ) : items.map((item, idx) => {
                const desc  = item.description || item.name || `Item #${idx + 1}`;
                const qty   = parseFloat(item.quantity || 1);
                const price = parseFloat(item.price || 0);
                const amt   = parseFloat(item.subtotal != null ? item.subtotal : qty * price);
                const isLast = idx === items.length - 1;

                return (
                  <tr key={idx} className="invoice-table-row" style={{ borderBottom: isLast ? 'none' : '1px solid #f1f5f9', background: idx % 2 === 0 ? '#ffffff' : '#fcfcfc' }}>
                    <td style={{ padding: '11px 14px', textAlign: 'center', fontSize: 12, color: '#64748b', fontWeight: 600 }}>{idx + 1}</td>
                    <td style={{ padding: '11px 14px', fontSize: 13, color: '#0f172a', fontWeight: 500 }}>{desc}</td>
                    <td style={{ padding: '11px 14px', textAlign: 'center', fontSize: 13, color: '#475569', fontWeight: 600 }}>{qty}</td>
                    <td style={{ padding: '11px 14px', textAlign: 'right', fontSize: 13, color: '#475569' }}>
                      {price.toLocaleString('en-US', { minimumFractionDigits: 0 })}
                    </td>
                    <td style={{ padding: '11px 14px', textAlign: 'right', fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                      UGX {amt.toLocaleString('en-US', { minimumFractionDigits: 0 })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* ── LINE ITEMS CARDS (Mobile Screen Only — receiver-readable with zero cutoff) ── */}
        <div className="qt-doc-items-mobile" style={{ border: '1.5px solid #cbd5e1', marginBottom: 16 }}>
          <div style={{
            background: '#0f172a',
            color: '#ffffff',
            padding: '10px 12px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 11,
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
          }}>
            <span>Items ({items.length})</span>
            <span>Amount</span>
          </div>
          {items.length === 0 ? (
            <div style={{ padding: '16px 12px', textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>No items added</div>
          ) : items.map((item, idx) => {
            const desc  = item.description || item.name || `Item #${idx + 1}`;
            const qty   = parseFloat(item.quantity || 1);
            const price = parseFloat(item.price || 0);
            const amt   = parseFloat(item.subtotal != null ? item.subtotal : qty * price);
            const isLast = idx === items.length - 1;

            return (
              <div
                key={idx}
                className="qt-doc-mobile-item"
                style={{
                  padding: '11px 12px',
                  borderBottom: isLast ? 'none' : '1px solid #e2e8f0',
                  background: idx % 2 === 1 ? '#f8fafc' : '#ffffff',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 4 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a', lineHeight: 1.35, wordBreak: 'break-word', minWidth: 0, flex: 1 }}>
                    <span style={{ color: '#64748b', fontSize: 11.5, fontWeight: 700, marginRight: 6 }}>#{idx + 1}</span>
                    {desc}
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                    UGX {amt.toLocaleString('en-US', { minimumFractionDigits: 0 })}
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 12, color: '#475569', flexWrap: 'wrap' }}>
                  <span>Qty: <strong style={{ color: '#334155' }}>{qty}</strong></span>
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                    Unit: UGX {price.toLocaleString('en-US', { minimumFractionDigits: 0 })}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* ── FINANCIAL SUMMARY ── */}
        <div className="qt-doc-summary-wrap invoice-summary-block" style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 24 }}>
          <div className="qt-doc-summary-box" style={{ width: 340, border: '1.5px solid #cbd5e1', borderRadius: 10, overflow: 'hidden' }}>
            <div className="qt-doc-summary-row" style={{ padding: '10px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: 13, borderBottom: '1px solid #f1f5f9' }}>
              <span style={{ color: '#64748b', fontWeight: 600 }}>Subtotal</span>
              <span style={{ fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>UGX {subtotal.toLocaleString('en-US', { minimumFractionDigits: 0 })}</span>
            </div>

            {discount > 0 && (
              <div className="qt-doc-summary-row" style={{ padding: '10px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: 13, borderBottom: '1px solid #f1f5f9', color: '#dc2626' }}>
                <span style={{ fontWeight: 600 }}>Discount</span>
                <span style={{ fontWeight: 700, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>− UGX {discount.toLocaleString('en-US', { minimumFractionDigits: 0 })}</span>
              </div>
            )}

            {tax > 0 && (
              <div className="qt-doc-summary-row" style={{ padding: '10px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: 13, borderBottom: '1px solid #f1f5f9', color: '#16a34a' }}>
                <span style={{ fontWeight: 600 }}>Tax</span>
                <span style={{ fontWeight: 700, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>+ UGX {tax.toLocaleString('en-US', { minimumFractionDigits: 0 })}</span>
              </div>
            )}

            <div className="qt-doc-summary-row" style={{
              padding: '12px 16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              background: '#0f172a',
              color: '#ffffff',
            }}>
              <span style={{ fontSize: 14, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Grand Total</span>
              <span style={{ fontSize: 16, fontWeight: 900, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>UGX {total.toLocaleString('en-US', { minimumFractionDigits: 0 })}</span>
            </div>
          </div>
        </div>

        {/* ── NOTES & TERMS ── */}
        <div className="qt-doc-notes-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 28 }}>
          <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: '12px 14px', background: '#f8fafc', minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>
              Notes &amp; Special Instructions
            </div>
            <div style={{ fontSize: 12, color: '#64748b', whiteSpace: 'pre-line', lineHeight: 1.5, wordBreak: 'break-word' }}>
              {quotation.notes || 'Thank you for requesting this quotation. We look forward to working with you.'}
            </div>
          </div>

          <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: '12px 14px', background: '#f8fafc', minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>
              Terms &amp; Conditions
            </div>
            <div style={{ fontSize: 12, color: '#64748b', whiteSpace: 'pre-line', lineHeight: 1.5, wordBreak: 'break-word' }}>
              {quotation.terms || '1. Quotation valid for 14 days from issue date.\n2. Payment terms to be agreed upon order confirmation.\n3. Goods remain the property of the seller until settled.'}
            </div>
          </div>
        </div>

        {/* ── SIGNATURE BLOCKS ── */}
        <div className="qt-doc-signatures" style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20, paddingTop: 20,
          borderTop: '1px dashed #cbd5e1', marginBottom: 16,
        }}>
          <div className="qt-doc-sig-block" data-testid="quotation-signature-block">
            {quotationSignature ? (
              <div className="qt-doc-sig-img-wrap" style={{ marginBottom: 4, display: 'flex', alignItems: 'flex-end', minHeight: 46 }}>
                <img
                  data-testid="quotation-signature-img"
                  src={quotationSignature}
                  alt="Authorized Signature"
                  className="qt-doc-sig-img"
                  style={{ maxHeight: 52, maxWidth: 180, width: 'auto', objectFit: 'contain', display: 'block' }}
                />
              </div>
            ) : (
              <div style={{ height: 36 }} />
            )}
            <div className="qt-doc-sig-line" style={{ borderBottom: '1px solid #0f172a', width: 200, marginBottom: 6 }}></div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#0f172a' }}>Authorized Signature &amp; Stamp</div>
            <div style={{ fontSize: 11, color: '#64748b' }}>For {businessName}</div>
          </div>

          <div className="qt-doc-sig-block qt-doc-sig-right" style={{ textAlign: 'right' }}>
            <div style={{ height: 36 }} />
            <div className="qt-doc-sig-line qt-doc-sig-line-right" style={{ borderBottom: '1px solid #0f172a', width: 200, marginBottom: 6, marginLeft: 'auto' }}></div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#0f172a' }}>Customer Acceptance Signature</div>
            <div style={{ fontSize: 11, color: '#64748b' }}>Date: ________________________</div>
          </div>
        </div>

        {/* Footer */}
        <div style={{ textAlign: 'center', fontSize: 11, color: '#94a3b8', paddingTop: 10, borderTop: '1px solid #f1f5f9', wordBreak: 'break-word' }}>
          This is an official commercial price quotation generated from {businessName} Management System.
        </div>
      </div>
    </Modal>
  );
}

const DEFAULT_QUOTATION_TERMS =
  '1. Quotation valid for 14 days from issue date.\n2. Delivery terms to be agreed upon confirmation.\n3. Prices quoted in Uganda Shillings (UGX).';

const QUOTATION_STATUS_OPTIONS = [
  {
    value: 'pending',
    label: 'Pending',
    desc: 'Sent to customer',
    icon: 'fa-solid fa-clock',
    accent: '#d97706',
    bg: '#fffbeb',
    border: '#fcd34d',
  },
  {
    value: 'accepted',
    label: 'Accepted',
    desc: 'Client approved',
    icon: 'fa-solid fa-circle-check',
    accent: '#16a34a',
    bg: '#f0fdf4',
    border: '#86efac',
  },
  {
    value: 'declined',
    label: 'Declined',
    desc: 'Not approved',
    icon: 'fa-solid fa-circle-xmark',
    accent: '#dc2626',
    bg: '#fef2f2',
    border: '#fca5a5',
  },
  {
    value: 'expired',
    label: 'Expired',
    desc: 'Past valid date',
    icon: 'fa-solid fa-hourglass-end',
    accent: '#475569',
    bg: '#f8fafc',
    border: '#94a3b8',
  },
];

function addDaysToIsoDate(baseIso, days) {
  const parts = String(baseIso || '').split('-').map(Number);
  const d = parts.length === 3 && !parts.some(Number.isNaN)
    ? new Date(parts[0], parts[1] - 1, parts[2])
    : new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getInitials(name) {
  const cleaned = String(name || '').trim();
  if (!cleaned) return 'CL';
  const parts = cleaned.split(/\s+/);
  return parts.length >= 2
    ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    : cleaned.slice(0, 2).toUpperCase();
}

// ══════════════════════════════════════════════════════════════════════════
// CREATE / EDIT QUOTATION MODAL (Multi-step wizard: 3 steps)
// ══════════════════════════════════════════════════════════════════════════
function QuotationCreateModal({
  customers = [],
  products = [],
  token,
  quotationToEdit = null,
  onClose,
  onSaved,
}) {
  const isEditing = Boolean(quotationToEdit);

  // Wizard Step: 1 = Customer Info, 2 = Items, 3 = Dates, Status & Terms
  const [currentStep, setCurrentStep] = useState(1);

  // Step 1: Customer State
  const [customerType, setCustomerType] = useState(
    quotationToEdit && !quotationToEdit.customer_id ? 'manual' : 'existing'
  );
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState(
    quotationToEdit?.customer_id ? String(quotationToEdit.customer_id) : ''
  );
  const [customerName, setCustomerName] = useState(quotationToEdit?.customer_name || '');
  const [customerPhone, setCustomerPhone] = useState(quotationToEdit?.customer_phone || '');
  const [customerEmail, setCustomerEmail] = useState(quotationToEdit?.customer_email || '');
  const [customerAddress, setCustomerAddress] = useState(quotationToEdit?.customer_address || '');

  // Step 2: Line Items State
  const [items, setItems] = useState(() => {
    if (quotationToEdit?.items && quotationToEdit.items.length > 0) {
      return quotationToEdit.items.map(i => ({
        product_id: i.product_id ? String(i.product_id) : '',
        mode: i.product_id ? 'product' : 'manual',
        description: i.description || '',
        quantity: String(i.quantity || 1),
        price: formatCurrencyInput(String(i.price || 0)),
      }));
    }
    return [{ product_id: '', mode: 'manual', description: '', quantity: '1', price: '' }];
  });

  const [discountValue, setDiscountValue] = useState(
    quotationToEdit?.discount_amount ? formatCurrencyInput(String(quotationToEdit.discount_amount)) : ''
  );
  const [taxValue, setTaxValue] = useState(
    quotationToEdit?.tax_amount ? formatCurrencyInput(String(quotationToEdit.tax_amount)) : ''
  );

  // Step 3: Dates, Status & Terms State
  const todayStr = new Date().toISOString().slice(0, 10);
  const defaultValidStr = addDaysToIsoDate(todayStr, 14);

  const [quotationDate, setQuotationDate] = useState(
    quotationToEdit?.quotation_date ? String(quotationToEdit.quotation_date).slice(0, 10) : todayStr
  );
  const [validUntil, setValidUntil] = useState(
    quotationToEdit?.valid_until ? String(quotationToEdit.valid_until).slice(0, 10) : defaultValidStr
  );
  const [status, setStatus] = useState(quotationToEdit?.status || 'pending');

  const [notes, setNotes] = useState(quotationToEdit?.notes || '');
  const [terms, setTerms] = useState(quotationToEdit?.terms || DEFAULT_QUOTATION_TERMS);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const filteredCustomers = customers.filter(c => {
    if (!customerSearch.trim()) return true;
    const q = customerSearch.toLowerCase();
    return (
      String(c.name || '').toLowerCase().includes(q) ||
      String(c.phone || c.contact || '').toLowerCase().includes(q) ||
      String(c.email || '').toLowerCase().includes(q)
    );
  });

  const selectedCustomerObj = customers.find(c => String(c.id) === String(selectedCustomerId)) || null;

  // Handle customer picker
  const handleSelectCustomer = (e) => {
    const custId = e.target.value;
    setSelectedCustomerId(custId);
    if (!custId) return;
    const cust = customers.find(c => String(c.id) === String(custId));
    if (cust) {
      setCustomerName(cust.name || '');
      setCustomerPhone(cust.phone || cust.contact || '');
      setCustomerEmail(cust.email || '');
      setCustomerAddress(cust.address || '');
      setFieldErrors(prev => ({ ...prev, customerName: '' }));
      setErrorMsg('');
    }
  };

  const handleClearSelectedCustomer = () => {
    setSelectedCustomerId('');
    setCustomerName('');
    setCustomerPhone('');
    setCustomerEmail('');
    setCustomerAddress('');
  };

  const handleAddItem = () => {
    setItems(prev => [...prev, { product_id: '', mode: 'manual', description: '', quantity: '1', price: '' }]);
  };

  const handleDuplicateItem = (index) => {
    setItems(prev => {
      const clone = { ...prev[index] };
      const next = [...prev];
      next.splice(index + 1, 0, clone);
      return next;
    });
  };

  const handleRemoveItem = (index) => {
    if (items.length === 1) return;
    setItems(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleItemChange = (index, field, val) => {
    const cleanVal = field === 'price' ? formatCurrencyInput(val) : val;
    setItems(prev => prev.map((item, idx) => idx === index ? { ...item, [field]: cleanVal } : item));
    if (fieldErrors.items) {
      setFieldErrors(prev => ({ ...prev, items: '' }));
    }
  };

  const handleStepQuantity = (index, delta) => {
    setItems(prev => prev.map((item, idx) => {
      if (idx !== index) return item;
      const current = parseFloat(item.quantity) || 0;
      const next = Math.max(1, Math.round((current + delta) * 100) / 100);
      return { ...item, quantity: String(next) };
    }));
  };

  const handleProductSelect = (index, productId) => {
    if (!productId) {
      setItems(prev => prev.map((item, idx) => idx === index ? { ...item, product_id: '', mode: 'manual' } : item));
      return;
    }
    const prod = products.find(p => String(p.id) === String(productId));
    if (prod) {
      setItems(prev => prev.map((item, idx) => idx === index ? {
        ...item,
        product_id: String(prod.id),
        mode: 'product',
        description: prod.name,
        price: formatCurrencyInput(String(prod.price || 0)),
      } : item));
      setFieldErrors(prev => ({ ...prev, items: '' }));
      setErrorMsg('');
    }
  };

  // Calculations
  const subtotal = items.reduce((sum, item) => {
    const q = parseFloat(item.quantity) || 0;
    const p = parseCurrency(item.price);
    return sum + (q * p);
  }, 0);

  const validItemsCount = items.filter(
    i => i.description.trim() && parseCurrency(i.price) >= 0 && (parseFloat(i.quantity) || 0) > 0
  ).length;

  const discountAmount = Math.min(parseCurrency(discountValue), subtotal);
  const taxAmount = parseCurrency(taxValue);
  const grandTotal = Math.max(0, subtotal - discountAmount + taxAmount);

  const applyDiscountPercent = (pct) => {
    if (!pct || subtotal <= 0) {
      setDiscountValue('');
      return;
    }
    setDiscountValue(formatCurrencyInput(String(Math.round((subtotal * pct) / 100))));
  };

  const applyTaxPercent = (pct) => {
    if (!pct) {
      setTaxValue('');
      return;
    }
    const taxableBase = Math.max(0, subtotal - discountAmount);
    setTaxValue(formatCurrencyInput(String(Math.round((taxableBase * pct) / 100))));
  };

  const applyValidityDays = (days) => {
    setValidUntil(addDaysToIsoDate(quotationDate || todayStr, days));
  };

  const validityDaysDiff = (() => {
    if (!quotationDate || !validUntil) return null;
    const s = new Date(`${quotationDate}T00:00:00`);
    const e = new Date(`${validUntil}T00:00:00`);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
    return Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
  })();

  const activeStatusMeta =
    QUOTATION_STATUS_OPTIONS.find(opt => opt.value === status) || QUOTATION_STATUS_OPTIONS[0];

  // Wizard Step Navigation Validations
  const goToStep2 = () => {
    setErrorMsg('');
    if (!customerName.trim()) {
      setFieldErrors({ customerName: 'Customer or business name is required.' });
      setErrorMsg('Please enter or select a customer name before proceeding.');
      return;
    }
    setFieldErrors({});
    setCurrentStep(2);
  };

  const goToStep3 = () => {
    setErrorMsg('');
    const validItems = items.filter(
      i => i.description.trim() && parseCurrency(i.price) >= 0 && (parseFloat(i.quantity) || 0) > 0
    );
    if (validItems.length === 0) {
      setFieldErrors({ items: 'Add at least one item with a description and quantity.' });
      setErrorMsg('Please add at least one line item with description, valid quantity, and price before proceeding.');
      return;
    }
    setFieldErrors({});
    setCurrentStep(3);
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');

    if (!customerName.trim()) {
      setFieldErrors({ customerName: 'Customer or business name is required.' });
      setErrorMsg('Please enter or select a customer name.');
      setCurrentStep(1);
      return;
    }

    const validItems = items.filter(
      i => i.description.trim() && parseCurrency(i.price) >= 0 && (parseFloat(i.quantity) || 0) > 0
    );
    if (validItems.length === 0) {
      setFieldErrors({ items: 'Add at least one item with a description and quantity.' });
      setErrorMsg('Please add at least one line item with description, valid quantity, and price.');
      setCurrentStep(2);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        quotation_date: quotationDate,
        valid_until: validUntil || null,
        customer_id: selectedCustomerId ? parseInt(selectedCustomerId, 10) : null,
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim() || null,
        customer_email: customerEmail.trim() || null,
        customer_address: customerAddress.trim() || null,
        discount_amount: discountAmount,
        tax_amount: taxAmount,
        status,
        notes: notes.trim() || null,
        terms: terms.trim() || null,
        items: validItems.map(i => ({
          product_id: i.product_id ? parseInt(i.product_id, 10) : null,
          description: i.description.trim(),
          quantity: parseFloat(i.quantity) || 1,
          price: parseCurrency(i.price),
          subtotal: (parseFloat(i.quantity) || 1) * parseCurrency(i.price),
        })),
      };

      const url = isEditing ? `${API}/quotations/${quotationToEdit.id}` : `${API}/quotations`;
      const method = isEditing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || (isEditing ? 'Failed to update quotation' : 'Failed to create quotation'));
      }

      onSaved(data.data);
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Network error occurred. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title={isEditing ? `Edit Quotation (${quotationToEdit?.quotation_number})` : 'Create New Quotation'}
      size="xl"
      className="qt-create-modal"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* ── ENHANCED STEPPER NAVIGATION ── */}
        <div className="qt-stepper" role="tablist" aria-label="Quotation creation steps">
          {[
            { step: 1, label: 'Customer Info', icon: 'fa-solid fa-user-tie', desc: 'Client & contact details' },
            { step: 2, label: 'Quote Items', icon: 'fa-solid fa-boxes-stacked', desc: 'Line items, VAT & totals' },
            { step: 3, label: 'Dates & Terms', icon: 'fa-solid fa-file-signature', desc: 'Validity, status & review' },
          ].map((s) => {
            const isActive = currentStep === s.step;
            const isCompleted = currentStep > s.step;
            const canJump =
              s.step < currentStep ||
              (s.step === 2 && customerName.trim()) ||
              (s.step === 3 && customerName.trim() && validItemsCount > 0) ||
              isEditing;

            return (
              <button
                key={s.step}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  if (canJump) {
                    setErrorMsg('');
                    setCurrentStep(s.step);
                  }
                }}
                className={`qt-step-btn${isActive ? ' active' : ''}${isCompleted ? ' completed' : ''}${canJump ? ' clickable' : ''}`}
                title={canJump ? `Go to Step ${s.step}: ${s.label}` : 'Complete prior steps first'}
              >
                <div className="qt-step-icon">
                  <i className={isCompleted ? 'fa-solid fa-check' : s.icon} aria-hidden="true" />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div className="qt-step-title">
                    {s.step}. {s.label}
                  </div>
                  <div className="qt-step-desc">{s.desc}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* ── ERROR MESSAGE BANNER ── */}
        {errorMsg && (
          <div
            role="alert"
            style={{
              padding: '11px 14px',
              background: '#fef2f2',
              border: '1px solid #fca5a5',
              borderLeft: '4px solid #dc2626',
              color: '#991b1b',
              fontSize: 13,
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" style={{ color: '#dc2626', fontSize: 15 }} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            STEP 1: CUSTOMER INFO
            ══════════════════════════════════════════════════════════════════ */}
        {currentStep === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="qt-section-card">
              <div className="qt-section-header">
                <div className="qt-section-title-group">
                  <div className="qt-section-badge">
                    <i className="fa-solid fa-address-card" aria-hidden="true" />
                  </div>
                  <div>
                    <h4 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#0f172a' }}>
                      Client &amp; Billing Information
                    </h4>
                    <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                      Pick a saved customer to autofill or type a new recipient below.
                    </p>
                  </div>
                </div>

                {/* Customer entry mode toggle */}
                <div className="qt-mode-toggle" role="group" aria-label="Customer entry mode">
                  <button
                    type="button"
                    onClick={() => setCustomerType('existing')}
                    className={`qt-mode-btn${customerType === 'existing' ? ' active' : ''}`}
                  >
                    <i className="fa-solid fa-address-book" aria-hidden="true" />
                    Select Existing
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerType('manual');
                      setSelectedCustomerId('');
                    }}
                    className={`qt-mode-btn${customerType === 'manual' ? ' active' : ''}`}
                  >
                    <i className="fa-solid fa-user-plus" aria-hidden="true" />
                    Manual Entry
                  </button>
                </div>
              </div>

              {customerType === 'existing' && (
                <div className="qt-subpanel" style={{ marginBottom: 18, padding: 14, background: '#10294C', border: '1px solid #264875' }}>
                  <div className="qt-grid-2" style={{ alignItems: 'end' }}>
                    {customers.length > 5 && (
                      <div className="qt-field">
                        <label htmlFor="qt-customer-search" className="qt-label">
                          Quick Filter Customers
                        </label>
                        <div className="qt-input-shell compact">
                          <span className="qt-input-prefix">
                            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
                          </span>
                          <input
                            id="qt-customer-search"
                            type="text"
                            className="qt-input-control"
                            placeholder="Search by name, phone or email…"
                            value={customerSearch}
                            onChange={e => setCustomerSearch(e.target.value)}
                          />
                        </div>
                      </div>
                    )}

                    <div className="qt-field" style={{ gridColumn: customers.length > 5 ? 'auto' : '1 / -1' }}>
                      <div className="qt-label-row">
                        <label htmlFor="qt-customer-select" className="qt-label">
                          Choose Registered Customer
                        </label>
                        <span className="qt-label-opt">
                          {filteredCustomers.length} {filteredCustomers.length === 1 ? 'client' : 'clients'} available
                        </span>
                      </div>
                      <div className="qt-input-shell">
                        <span className="qt-input-prefix">
                          <i className="fa-solid fa-users" aria-hidden="true" />
                        </span>
                        <select
                          id="qt-customer-select"
                          value={selectedCustomerId}
                          onChange={handleSelectCustomer}
                          className="qt-input-control"
                          style={{ cursor: 'pointer' }}
                        >
                          <option value="">— Select registered customer to autofill —</option>
                          {filteredCustomers.map(c => (
                            <option key={c.id} value={c.id}>
                              {c.name}{c.phone || c.contact ? ` · ${c.phone || c.contact}` : ''}{c.email ? ` (${c.email})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {selectedCustomerObj && (
                    <div
                      className="qt-selected-client-chip"
                      style={{
                        marginTop: 12,
                        padding: '10px 12px',
                        background: '#16355F',
                        border: '1px solid #3B669E',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <div
                          style={{
                            width: 34,
                            height: 34,
                            background: '#800020',
                            color: '#ffffff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 12,
                            fontWeight: 800,
                            flexShrink: 0,
                          }}
                        >
                          {getInitials(selectedCustomerObj.name)}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: '#ffffff' }}>
                            {selectedCustomerObj.name}
                          </div>
                          <div style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                            {[selectedCustomerObj.phone || selectedCustomerObj.contact, selectedCustomerObj.email, selectedCustomerObj.address]
                              .filter(Boolean)
                              .join(' • ') || 'Registered client selected'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="qt-btn-secondary"
                        onClick={handleClearSelectedCustomer}
                        style={{
                          padding: '5px 10px',
                          border: '1px solid #4A72A8',
                          background: '#0B1F3A',
                          color: '#ffffff',
                          fontSize: 11.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        <i className="fa-solid fa-xmark" aria-hidden="true" style={{ marginRight: 5 }} />
                        Clear
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="qt-grid-2">
                <div className="qt-field">
                  <div className="qt-label-row">
                    <label htmlFor="qt-customer-name" className="qt-label">
                      Customer / Business Name <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                  </div>
                  <div className={`qt-input-shell${fieldErrors.customerName ? ' has-error' : ''}`}>
                    <span className="qt-input-prefix">
                      <i className="fa-solid fa-building-user" aria-hidden="true" />
                    </span>
                    <input
                      id="qt-customer-name"
                      type="text"
                      placeholder="e.g. Acme Uganda Ltd or Sarah Nakato"
                      value={customerName}
                      onChange={e => {
                        setCustomerName(e.target.value);
                        if (fieldErrors.customerName) setFieldErrors(prev => ({ ...prev, customerName: '' }));
                      }}
                      required
                      className="qt-input-control"
                    />
                  </div>
                  {fieldErrors.customerName && (
                    <span style={{ fontSize: 11.5, color: '#dc2626', fontWeight: 600 }}>
                      <i className="fa-solid fa-circle-exclamation" aria-hidden="true" style={{ marginRight: 5 }} />
                      {fieldErrors.customerName}
                    </span>
                  )}
                </div>

                <div className="qt-field">
                  <div className="qt-label-row">
                    <label htmlFor="qt-customer-phone" className="qt-label">Phone Number</label>
                    <span className="qt-label-opt">Optional</span>
                  </div>
                  <div className="qt-input-shell">
                    <span className="qt-input-prefix">
                      <i className="fa-solid fa-phone" aria-hidden="true" />
                    </span>
                    <input
                      id="qt-customer-phone"
                      type="tel"
                      placeholder="e.g. 0776 123456"
                      value={customerPhone}
                      onChange={e => setCustomerPhone(e.target.value)}
                      className="qt-input-control"
                    />
                  </div>
                </div>

                <div className="qt-field">
                  <div className="qt-label-row">
                    <label htmlFor="qt-customer-email" className="qt-label">Email Address</label>
                    <span className="qt-label-opt">Optional</span>
                  </div>
                  <div className="qt-input-shell">
                    <span className="qt-input-prefix">
                      <i className="fa-solid fa-envelope" aria-hidden="true" />
                    </span>
                    <input
                      id="qt-customer-email"
                      type="email"
                      placeholder="e.g. client@example.com"
                      value={customerEmail}
                      onChange={e => setCustomerEmail(e.target.value)}
                      className="qt-input-control"
                    />
                  </div>
                </div>

                <div className="qt-field">
                  <div className="qt-label-row">
                    <label htmlFor="qt-customer-address" className="qt-label">Delivery / Physical Address</label>
                    <span className="qt-label-opt">Optional</span>
                  </div>
                  <div className="qt-input-shell">
                    <span className="qt-input-prefix">
                      <i className="fa-solid fa-location-dot" aria-hidden="true" />
                    </span>
                    <input
                      id="qt-customer-address"
                      type="text"
                      placeholder="e.g. Plot 14 Kampala Road, Shop 3"
                      value={customerAddress}
                      onChange={e => setCustomerAddress(e.target.value)}
                      className="qt-input-control"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Step 1 Actions */}
            <div className="qt-footer-actions">
              <button
                type="button"
                className="qt-btn-secondary"
                onClick={onClose}
                style={{
                  padding: '10px 18px',
                  border: '1px solid #3B669E',
                  background: '#132E54',
                  color: '#ffffff',
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 7,
                }}
              >
                <i className="fa-solid fa-xmark" aria-hidden="true" />
                Cancel
              </button>

              <button
                type="button"
                className="qt-btn-primary"
                onClick={goToStep2}
                style={{
                  padding: '10px 22px',
                  border: '1px solid #9B1B30',
                  background: '#800020',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  boxShadow: '0 3px 10px rgba(0,0,0,0.28)',
                }}
              >
                Next: Quote Items
                <i className="fa-solid fa-arrow-right" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            STEP 2: ITEMS & PRICING
            ══════════════════════════════════════════════════════════════════ */}
        {currentStep === 2 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Client Context Banner */}
            <div
              className="qt-client-banner"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                padding: '12px 16px',
                background: '#10294C',
                border: '1px solid #264875',
                borderLeft: '4px solid #38bdf8',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <div
                  style={{
                    width: 34,
                    height: 34,
                    background: '#800020',
                    color: '#ffffff',
                    border: '1px solid #9B1B30',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 12,
                    fontWeight: 800,
                    flexShrink: 0,
                  }}
                >
                  {getInitials(customerName)}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#93c5fd', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Quoting For
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 800, color: '#ffffff' }}>
                    {customerName}
                    {customerPhone && <span style={{ fontWeight: 500, color: '#cbd5e1' }}> • {customerPhone}</span>}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="qt-btn-secondary"
                onClick={() => setCurrentStep(1)}
                style={{
                  padding: '6px 12px',
                  background: '#0B1F3A',
                  border: '1px solid #3B669E',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: 12,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <i className="fa-solid fa-pen" aria-hidden="true" />
                Change Customer
              </button>
            </div>

            {/* Line Items Builder Cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {items.map((item, idx) => {
                const qty = parseFloat(item.quantity) || 0;
                const price = parseCurrency(item.price);
                const lineSubtotal = qty * price;
                const linkedProduct = item.product_id
                  ? products.find(p => String(p.id) === String(item.product_id))
                  : null;

                return (
                  <div key={idx} className="qt-item-card">
                    {/* Card Header: Item # + Product Picker + Duplicate/Remove */}
                    <div className="qt-item-card-head">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: '1 1 280px', minWidth: 0 }}>
                        <span
                          style={{
                            padding: '3px 8px',
                            background: '#0f172a',
                            color: '#ffffff',
                            fontSize: 11,
                            fontWeight: 800,
                            fontFamily: "'DM Mono', monospace",
                            flexShrink: 0,
                          }}
                        >
                          #{idx + 1}
                        </span>

                        {products.length > 0 ? (
                          <div className="qt-input-shell compact" style={{ flex: 1, maxWidth: 420 }}>
                            <span className="qt-input-prefix" title="Pick from inventory">
                              <i className="fa-solid fa-cube" aria-hidden="true" />
                            </span>
                            <select
                              aria-label={`Pick product for item ${idx + 1}`}
                              value={item.product_id}
                              onChange={e => handleProductSelect(idx, e.target.value)}
                              className="qt-input-control"
                              style={{ cursor: 'pointer', fontSize: 12.5 }}
                            >
                              <option value="">— Pick from inventory product (Optional) —</option>
                              {products.map(p => (
                                <option key={p.id} value={p.id}>
                                  {p.name} (Stock: {p.stock} · UGX {Number(p.price || 0).toLocaleString()})
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <span style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>
                            Line Item Details
                          </span>
                        )}

                        {linkedProduct && (
                          <span
                            style={{
                              padding: '3px 8px',
                              background: '#ecfdf5',
                              border: '1px solid #a7f3d0',
                              color: '#065f46',
                              fontSize: 11,
                              fontWeight: 700,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <i className="fa-solid fa-box-open" aria-hidden="true" style={{ marginRight: 4 }} />
                            Stock: {linkedProduct.stock}
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                        <button
                          type="button"
                          className="qt-btn-secondary"
                          onClick={() => handleDuplicateItem(idx)}
                          title="Duplicate item"
                          style={{
                            padding: '5px 9px',
                            border: '1px solid #3B669E',
                            background: '#0B1F3A',
                            color: '#ffffff',
                            fontSize: 11.5,
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                          }}
                        >
                          <i className="fa-regular fa-copy" aria-hidden="true" />
                          Duplicate
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          disabled={items.length === 1}
                          title="Remove item"
                          aria-label={`Remove item ${idx + 1}`}
                          style={{
                            padding: '5px 9px',
                            border: `1px solid ${items.length === 1 ? '#264875' : '#f87171'}`,
                            background: items.length === 1 ? '#0D2240' : '#7f1d1d',
                            color: items.length === 1 ? '#64748b' : '#ffffff',
                            fontSize: 11.5,
                            fontWeight: 700,
                            cursor: items.length === 1 ? 'not-allowed' : 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <i className="fa-solid fa-trash-can" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Card Body: Description, Qty Stepper, Unit Price, Subtotal */}
                    <div className="qt-item-fields-grid">
                      <div className="qt-field qt-item-desc-cell">
                        <label className="qt-label">
                          Item Description / Service <span style={{ color: '#dc2626' }}>*</span>
                        </label>
                        <div className={`qt-input-shell compact${fieldErrors.items && !item.description.trim() ? ' has-error' : ''}`}>
                          <span className="qt-input-prefix">
                            <i className="fa-solid fa-pen-to-square" aria-hidden="true" />
                          </span>
                          <input
                            type="text"
                            placeholder="Type item name, service, or package…"
                            value={item.description}
                            onChange={e => handleItemChange(idx, 'description', e.target.value)}
                            required
                            className="qt-input-control"
                          />
                        </div>
                      </div>

                      <div className="qt-field">
                        <label className="qt-label">Quantity</label>
                        <div className="qt-qty-stepper">
                          <button
                            type="button"
                            className="qt-qty-btn"
                            onClick={() => handleStepQuantity(idx, -1)}
                            disabled={qty <= 1}
                            aria-label={`Decrease quantity for item ${idx + 1}`}
                          >
                            <i className="fa-solid fa-minus" aria-hidden="true" />
                          </button>
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={`Quantity for item ${idx + 1}`}
                            value={item.quantity}
                            onFocus={e => e.target.select()}
                            onChange={e => handleItemChange(idx, 'quantity', e.target.value.replace(/[^\d.]/g, ''))}
                            className="qt-qty-input"
                          />
                          <button
                            type="button"
                            className="qt-qty-btn"
                            onClick={() => handleStepQuantity(idx, 1)}
                            aria-label={`Increase quantity for item ${idx + 1}`}
                          >
                            <i className="fa-solid fa-plus" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <div className="qt-field">
                        <label className="qt-label">Unit Price</label>
                        <div className="qt-input-shell compact">
                          <span className="qt-input-prefix currency">UGX</span>
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`Unit price for item ${idx + 1}`}
                            placeholder="0"
                            value={item.price}
                            onFocus={e => e.target.select()}
                            onChange={e => handleItemChange(idx, 'price', e.target.value)}
                            className="qt-input-control"
                            style={{ textAlign: 'right', fontWeight: 700, fontFamily: "'DM Mono', monospace" }}
                          />
                        </div>
                      </div>

                      <div className="qt-field qt-item-subtotal-cell">
                        <label className="qt-label">Line Total</label>
                        <div
                          className="qt-line-subtotal-box"
                          style={{
                            minHeight: 38,
                            padding: '7px 11px',
                            background: '#08162B',
                            border: '1px solid #335A8A',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'flex-end',
                            fontSize: 13.5,
                            fontWeight: 800,
                            color: '#ffffff',
                            fontFamily: "'DM Mono', monospace",
                            whiteSpace: 'nowrap',
                          }}
                        >
                          UGX {lineSubtotal.toLocaleString('en-US', { minimumFractionDigits: 0 })}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              <button type="button" onClick={handleAddItem} className="qt-add-item-btn">
                <i className="fa-solid fa-plus" aria-hidden="true" />
                <span>Add Another Line Item ({items.length} {items.length === 1 ? 'item' : 'items'})</span>
              </button>
            </div>

            {/* Pricing Adjustments & Totals Breakdown */}
            <div className="qt-step2-bottom">
              {/* Quick Adjustments Card */}
              <div className="qt-section-card" style={{ padding: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 7 }}>
                  <i className="fa-solid fa-sliders" aria-hidden="true" style={{ color: '#4f46e5' }} />
                  Discount &amp; Tax Adjustments
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="qt-field">
                    <div className="qt-label-row">
                      <label htmlFor="qt-discount-input" className="qt-label">Discount</label>
                      <div className="qt-preset-chips">
                        {[5, 10, 15].map(pct => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => applyDiscountPercent(pct)}
                            className="qt-preset-chip"
                          >
                            {pct}%
                          </button>
                        ))}
                        {discountAmount > 0 && (
                          <button
                            type="button"
                            onClick={() => applyDiscountPercent(0)}
                            className="qt-preset-chip"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="qt-input-shell compact">
                      <span className="qt-input-prefix currency">UGX</span>
                      <input
                        id="qt-discount-input"
                        type="text"
                        inputMode="decimal"
                        placeholder="0"
                        value={discountValue}
                        onChange={e => setDiscountValue(formatCurrencyInput(e.target.value))}
                        className="qt-input-control"
                        style={{ textAlign: 'right', fontWeight: 700, fontFamily: "'DM Mono', monospace" }}
                      />
                    </div>
                  </div>

                  <div className="qt-field">
                    <div className="qt-label-row">
                      <label htmlFor="qt-tax-input" className="qt-label">Tax / VAT</label>
                      <div className="qt-preset-chips">
                        <button
                          type="button"
                          onClick={() => applyTaxPercent(18)}
                          className="qt-preset-chip"
                        >
                          +18% VAT
                        </button>
                        {taxAmount > 0 && (
                          <button
                            type="button"
                            onClick={() => applyTaxPercent(0)}
                            className="qt-preset-chip"
                          >
                            0%
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="qt-input-shell compact">
                      <span className="qt-input-prefix currency">UGX</span>
                      <input
                        id="qt-tax-input"
                        type="text"
                        inputMode="decimal"
                        placeholder="0"
                        value={taxValue}
                        onChange={e => setTaxValue(formatCurrencyInput(e.target.value))}
                        className="qt-input-control"
                        style={{ textAlign: 'right', fontWeight: 700, fontFamily: "'DM Mono', monospace" }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Live Totals Summary Card */}
              <div
                className="qt-price-summary-card"
                style={{
                  background: '#10294C',
                  border: '1px solid #264875',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 800, color: '#93c5fd', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Price Summary
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#e2e8f0' }}>
                    <span>Items Subtotal ({items.length})</span>
                    <span style={{ fontWeight: 700, color: '#ffffff', fontFamily: "'DM Mono', monospace" }}>
                      UGX {subtotal.toLocaleString()}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: discountAmount > 0 ? '#fca5a5' : '#cbd5e1' }}>
                    <span>Discount</span>
                    <span style={{ fontWeight: 700, fontFamily: "'DM Mono', monospace" }}>
                      {discountAmount > 0 ? `- UGX ${discountAmount.toLocaleString()}` : 'UGX 0'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: taxAmount > 0 ? '#86efac' : '#cbd5e1' }}>
                    <span>Tax / VAT</span>
                    <span style={{ fontWeight: 700, fontFamily: "'DM Mono', monospace" }}>
                      {taxAmount > 0 ? `+ UGX ${taxAmount.toLocaleString()}` : 'UGX 0'}
                    </span>
                  </div>
                </div>
                <div
                  style={{
                    padding: '14px 16px',
                    background: '#08162B',
                    color: '#ffffff',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    borderTop: '1px solid #264875',
                  }}
                >
                  <span style={{ fontSize: 13, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#e2e8f0' }}>
                    Grand Total
                  </span>
                  <span style={{ fontSize: 18, fontWeight: 900, color: '#38bdf8', fontFamily: "'DM Mono', monospace" }}>
                    UGX {grandTotal.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {/* Step 2 Actions */}
            <div className="qt-footer-actions">
              <button
                type="button"
                className="qt-btn-secondary"
                onClick={() => setCurrentStep(1)}
                style={{
                  padding: '10px 18px',
                  border: '1px solid #3B669E',
                  background: '#132E54',
                  color: '#ffffff',
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 7,
                }}
              >
                <i className="fa-solid fa-arrow-left" aria-hidden="true" />
                Back: Customer Info
              </button>

              <button
                type="button"
                className="qt-btn-primary"
                onClick={goToStep3}
                style={{
                  padding: '10px 22px',
                  border: '1px solid #9B1B30',
                  background: '#800020',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  boxShadow: '0 3px 10px rgba(0,0,0,0.28)',
                }}
              >
                Next: Dates &amp; Terms
                <i className="fa-solid fa-arrow-right" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            STEP 3: QUOTE DATES, STATUS & TERMS
            ══════════════════════════════════════════════════════════════════ */}
        {currentStep === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Dates & Validity Card */}
            <div className="qt-section-card">
              <div className="qt-section-header" style={{ marginBottom: 14, paddingBottom: 12 }}>
                <div className="qt-section-title-group">
                  <div className="qt-section-badge">
                    <i className="fa-solid fa-calendar-days" aria-hidden="true" />
                  </div>
                  <div>
                    <h4 style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: '#0f172a' }}>
                      Schedule &amp; Validity Window
                    </h4>
                    <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                      Set the issue date and when this quotation offer expires.
                    </p>
                  </div>
                </div>
                {validityDaysDiff !== null && (
                  <span
                    style={{
                      padding: '4px 10px',
                      background: validityDaysDiff >= 0 ? '#eef2ff' : '#fef2f2',
                      border: `1px solid ${validityDaysDiff >= 0 ? '#c7d2fe' : '#fecaca'}`,
                      color: validityDaysDiff >= 0 ? '#4338ca' : '#dc2626',
                      fontSize: 11.5,
                      fontWeight: 700,
                    }}
                  >
                    <i className="fa-regular fa-hourglass-half" aria-hidden="true" style={{ marginRight: 5 }} />
                    {validityDaysDiff >= 0 ? `Valid for ${validityDaysDiff} ${validityDaysDiff === 1 ? 'day' : 'days'}` : 'Expiry is before issue date'}
                  </span>
                )}
              </div>

              <div className="qt-grid-2">
                <div className="qt-field">
                  <div className="qt-label-row">
                    <label htmlFor="qt-date-issued" className="qt-label">
                      Quotation Date Issued <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <span className="qt-label-opt">{formatDate(quotationDate, '—')}</span>
                  </div>
                  <div className="qt-input-shell">
                    <span className="qt-input-prefix">
                      <i className="fa-solid fa-calendar-day" aria-hidden="true" />
                    </span>
                    <input
                      id="qt-date-issued"
                      type="date"
                      value={quotationDate}
                      onChange={e => setQuotationDate(e.target.value)}
                      className="qt-input-control"
                    />
                  </div>
                </div>

                <div className="qt-field">
                  <div className="qt-label-row">
                    <label htmlFor="qt-valid-until" className="qt-label">
                      Valid Until (Expiry Date) <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <span className="qt-label-opt">{formatDate(validUntil, '—')}</span>
                  </div>
                  <div className="qt-input-shell">
                    <span className="qt-input-prefix">
                      <i className="fa-solid fa-calendar-check" aria-hidden="true" />
                    </span>
                    <input
                      id="qt-valid-until"
                      type="date"
                      value={validUntil}
                      onChange={e => setValidUntil(e.target.value)}
                      className="qt-input-control"
                    />
                  </div>
                  <div className="qt-preset-chips" style={{ marginTop: 2 }}>
                    <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Quick validity:</span>
                    {[7, 14, 30, 60].map(days => (
                      <button
                        key={days}
                        type="button"
                        onClick={() => applyValidityDays(days)}
                        className={`qt-preset-chip${validityDaysDiff === days ? ' active' : ''}`}
                      >
                        +{days}d
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Visual Quote Status Selector */}
              <div style={{ marginTop: 18 }}>
                <div className="qt-label" style={{ marginBottom: 8 }}>
                  Quotation Status
                </div>
                <div className="qt-status-grid" role="radiogroup" aria-label="Quotation status">
                  {QUOTATION_STATUS_OPTIONS.map(opt => {
                    const isSelected = status === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setStatus(opt.value)}
                        className={`qt-status-card${isSelected ? ' is-selected' : ''}`}
                        style={{
                          borderColor: isSelected ? opt.accent : '#264875',
                          background: isSelected ? '#16355F' : '#08162B',
                          boxShadow: isSelected ? `inset 3px 0 0 ${opt.accent}` : 'none',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 800, color: '#ffffff' }}>
                            <i className={opt.icon} aria-hidden="true" style={{ color: isSelected ? '#38bdf8' : '#93c5fd' }} />
                            {opt.label}
                          </span>
                          {isSelected && (
                            <i className="fa-solid fa-check" aria-hidden="true" style={{ fontSize: 11, color: '#38bdf8' }} />
                          )}
                        </div>
                        <span style={{ fontSize: 11.5, color: '#cbd5e1' }}>{opt.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Notes & Terms */}
            <div className="qt-grid-2">
              <div className="qt-textarea-shell">
                <div className="qt-textarea-bar">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <i className="fa-solid fa-note-sticky" aria-hidden="true" />
                    Customer Notes &amp; Remarks
                  </span>
                  <span style={{ fontSize: 10.5, fontWeight: 600, color: '#94a3b8', textTransform: 'none' }}>
                    {notes.length} chars
                  </span>
                </div>
                <textarea
                  aria-label="Customer Notes & Remarks"
                  rows={4}
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Optional note for the customer, e.g. Delivery timeline, special bundle offer..."
                />
              </div>

              <div className="qt-textarea-shell">
                <div className="qt-textarea-bar">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <i className="fa-solid fa-scale-balanced" aria-hidden="true" />
                    Terms &amp; Conditions
                  </span>
                  <button
                    type="button"
                    onClick={() => setTerms(DEFAULT_QUOTATION_TERMS)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: '#4f46e5',
                      fontSize: 10.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                      textTransform: 'none',
                      padding: 0,
                    }}
                  >
                    Reset default
                  </button>
                </div>
                <textarea
                  aria-label="Terms & Conditions"
                  rows={4}
                  value={terms}
                  onChange={e => setTerms(e.target.value)}
                  placeholder="Standard quotation terms and conditions..."
                />
              </div>
            </div>

            {/* Executive Review Summary Card */}
            <div
              style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
                color: '#ffffff',
                padding: '18px 22px',
                border: '1px solid #334155',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 16,
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', fontWeight: 700 }}>
                    Quotation Summary
                  </span>
                  <span
                    style={{
                      padding: '2px 8px',
                      background: activeStatusMeta.bg,
                      color: activeStatusMeta.accent,
                      fontSize: 10.5,
                      fontWeight: 800,
                      textTransform: 'uppercase',
                    }}
                  >
                    {activeStatusMeta.label}
                  </span>
                </div>
                <div style={{ fontSize: 16, fontWeight: 800 }}>
                  {customerName} • {items.length} {items.length === 1 ? 'item' : 'items'}
                </div>
                <div style={{ fontSize: 12, color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span>
                    <i className="fa-regular fa-calendar" aria-hidden="true" style={{ marginRight: 5 }} />
                    Valid: {formatDate(quotationDate, '—')} to {formatDate(validUntil, '—')}
                  </span>
                  {discountAmount > 0 && <span>• Disc: −UGX {discountAmount.toLocaleString()}</span>}
                  {taxAmount > 0 && <span>• Tax: +UGX {taxAmount.toLocaleString()}</span>}
                </div>
              </div>

              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', fontWeight: 700 }}>
                  Grand Total
                </div>
                <div style={{ fontSize: 22, fontWeight: 900, color: '#38bdf8', fontFamily: "'DM Mono', monospace" }}>
                  UGX {grandTotal.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Step 3 Actions */}
            <div className="qt-footer-actions">
              <button
                type="button"
                className="qt-btn-secondary"
                onClick={() => setCurrentStep(2)}
                style={{
                  padding: '10px 18px',
                  border: '1px solid #3B669E',
                  background: '#132E54',
                  color: '#ffffff',
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 7,
                }}
              >
                <i className="fa-solid fa-arrow-left" aria-hidden="true" />
                Back: Quote Items
              </button>

              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                style={{
                  padding: '11px 24px',
                  border: 'none',
                  background: submitting ? '#94a3b8' : '#be123c',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: 14,
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  boxShadow: '0 3px 12px rgba(190,18,60,0.3)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <i className={submitting ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-check'} aria-hidden="true" />
                {submitting ? 'Saving Quotation…' : isEditing ? 'Update Quotation' : 'Save & Generate Quotation'}
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// PRINT QUOTATIONS LIST MODAL (A4 print / PDF export for all quotations)
// ══════════════════════════════════════════════════════════════════════════
function PrintQuotationsListModal({ quotations = [], user, onClose }) {
  const tenant = user?.tenant || {};
  const businessName = tenant.name || user?.name || 'Smart Trendz';

  const handlePrint = () => {
    window.print();
  };

  const totalValue = quotations.reduce((sum, q) => sum + (parseFloat(q.total_amount) || 0), 0);

  return (
    <Modal isOpen={true} onClose={onClose} title="" size="xl" className="invoice-modal">
      <div className="no-print qt-doc-action-bar" style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        marginBottom: 16, paddingBottom: 12, borderBottom: '1px solid #e2e8f0',
        flexWrap: 'wrap', gap: 10,
      }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>Quotations Register Preview</h3>
          <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>Ready for printing or saving to PDF</p>
        </div>
        <div className="qt-list-action-buttons" style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            onClick={handlePrint}
            style={{
              padding: '8px 18px', borderRadius: 6, border: 'none', background: '#0f172a',
              color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer',
            }}
          >
            🖨️ Export PDF / Print
          </button>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '8px 16px', borderRadius: 6, border: '1px solid #cbd5e1',
              background: '#fff', color: '#475569', fontWeight: 600, fontSize: 13, cursor: 'pointer',
            }}
          >
            Close
          </button>
        </div>
      </div>

      <div id="printable-quotations-list" className="qt-list-doc" style={{
        background: '#ffffff', padding: '30px', fontFamily: "'Inter', Arial, sans-serif",
      }}>
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <h2 style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 900, textTransform: 'uppercase' }}>{businessName}</h2>
          <div style={{ fontSize: 14, fontWeight: 800, color: '#2563eb' }}>QUOTATIONS REGISTER</div>
          <div style={{ fontSize: 11, color: '#64748b' }}>Generated on {formatDate(new Date())} | Total Quotes: {quotations.length}</div>
        </div>

        <div className="table-scroll">
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ background: '#0f172a', color: '#ffffff' }}>
              <th style={{ padding: '8px 10px', textAlign: 'left' }}>Quote #</th>
              <th style={{ padding: '8px 10px', textAlign: 'left' }}>Customer</th>
              <th style={{ padding: '8px 10px', textAlign: 'center' }}>Date Issued</th>
              <th style={{ padding: '8px 10px', textAlign: 'center' }}>Valid Until</th>
              <th style={{ padding: '8px 10px', textAlign: 'center' }}>Status</th>
              <th style={{ padding: '8px 10px', textAlign: 'right' }}>Total (UGX)</th>
            </tr>
          </thead>
          <tbody>
            {quotations.map((q, idx) => (
              <tr key={q.id} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#fff' : '#f8fafc' }}>
                <td style={{ padding: '8px 10px', fontWeight: 700 }}>{q.quotation_number}</td>
                <td style={{ padding: '8px 10px' }}>{q.customer_name}</td>
                <td style={{ padding: '8px 10px', textAlign: 'center' }}>{formatDate(q.quotation_date, '—')}</td>
                <td style={{ padding: '8px 10px', textAlign: 'center' }}>{formatDate(q.valid_until, '—')}</td>
                <td style={{ padding: '8px 10px', textAlign: 'center', textTransform: 'capitalize' }}>{q.status}</td>
                <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700 }}>
                  {Number(q.total_amount || 0).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ background: '#f1f5f9', fontWeight: 800 }}>
              <td colSpan="5" style={{ padding: '10px', textAlign: 'right' }}>Total Quotations Value:</td>
              <td style={{ padding: '10px', textAlign: 'right' }}>UGX {totalValue.toLocaleString()}</td>
            </tr>
          </tfoot>
        </table>
        </div>
      </div>
    </Modal>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// MAIN QUOTATIONS TAB COMPONENT
// ══════════════════════════════════════════════════════════════════════════
export default function QuotationsTab({
  customers = [],
  products = [],
  user,
  token,
  toast,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  onNavigateToInvoices,
}) {
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [quotationToEdit, setQuotationToEdit] = useState(null);
  const [viewingQuotation, setViewingQuotation] = useState(null);
  const [showPrintListModal, setShowPrintListModal] = useState(false);

  // Fetch quotations from API
  const fetchQuotations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API}/quotations`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Failed to load quotations');
      }
      setQuotations(data.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchQuotations();
  }, [fetchQuotations]);

  // Handle Quick Status Change
  const handleStatusChange = async (quoteId, newStatus) => {
    try {
      const res = await fetch(`${API}/quotations/${quoteId}/status`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to update status');

      setQuotations(prev => prev.map(q => q.id === quoteId ? { ...q, status: newStatus } : q));
      if (viewingQuotation && viewingQuotation.id === quoteId) {
        setViewingQuotation(prev => ({ ...prev, status: newStatus }));
      }
      toast?.success('Status Updated', `Quotation marked as ${newStatus}.`);
    } catch (err) {
      toast?.error('Error', err.message);
    }
  };

  // Handle Convert to Invoice
  const handleConvertToInvoice = async (quote) => {
    if (!window.confirm(`Convert Quotation ${quote.quotation_number} to an official Invoice?`)) {
      return;
    }
    try {
      const res = await fetch(`${API}/quotations/${quote.id}/convert`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to convert quotation');

      setQuotations(prev => prev.map(q => q.id === quote.id ? { ...q, status: 'converted' } : q));
      if (viewingQuotation && viewingQuotation.id === quote.id) {
        setViewingQuotation(prev => ({ ...prev, status: 'converted' }));
      }
      toast?.success('Converted!', `Quotation converted to Invoice successfully.`);
      if (onNavigateToInvoices) {
        onNavigateToInvoices();
      }
    } catch (err) {
      toast?.error('Error', err.message);
    }
  };

  // Handle Delete
  const handleDelete = async (quote) => {
    if (!window.confirm(`Are you sure you want to delete Quotation "${quote.quotation_number}" for ${quote.customer_name}?`)) {
      return;
    }
    try {
      const res = await fetch(`${API}/quotations/${quote.id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to delete quotation');

      setQuotations(prev => prev.filter(q => q.id !== quote.id));
      toast?.success('Deleted', 'Quotation removed successfully.');
    } catch (err) {
      toast?.error('Error', err.message);
    }
  };

  // Filtered quotations
  const filteredQuotations = quotations.filter(q => {
    const s = searchTerm.toLowerCase();
    const matchesSearch =
      !searchTerm ||
      (q.quotation_number || '').toLowerCase().includes(s) ||
      (q.customer_name || '').toLowerCase().includes(s) ||
      (q.customer_phone || '').toLowerCase().includes(s);

    const matchesStatus = statusFilter === 'all' || q.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // KPI Calculations
  const totalCount = quotations.length;
  const pendingQuotes = quotations.filter(q => q.status === 'pending');
  const acceptedQuotes = quotations.filter(q => q.status === 'accepted');
  const convertedQuotes = quotations.filter(q => q.status === 'converted');

  const pendingValue = pendingQuotes.reduce((sum, q) => sum + (parseFloat(q.total_amount) || 0), 0);
  const acceptedValue = acceptedQuotes.reduce((sum, q) => sum + (parseFloat(q.total_amount) || 0), 0);

  return (
    <div style={styles.pageContainer}>
      {/* ── HERO BANNER ── */}
      <div className="section-hero" style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #1e3a5f 100%)',
        borderRadius: 0, padding: '24px 32px', marginBottom: 24,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        boxShadow: '0 4px 24px rgba(15,23,42,0.14)', flexWrap: 'wrap', gap: 16,
      }}>
        <div>
          <p style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            Estimates & Bids
          </p>
          <h1 style={{ margin: '0 0 4px', fontSize: 24, fontWeight: 800, color: '#f8fafc', letterSpacing: '-0.3px' }}>
            Quotations
          </h1>
          <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>
            Create professional price quotes, save them to your database, and export ready-to-sign PDFs.
          </p>
          <ModuleGuideButtons moduleId="quotations" variant="light" />
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => setShowPrintListModal(true)}
            style={{
              padding: '10px 16px', borderRadius: 8, border: '1px solid #334155',
              background: 'rgba(255,255,255,0.06)', color: '#f8fafc', fontSize: 13,
              fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
            }}
          >
            🖨️ Print List
          </button>

          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setQuotationToEdit(null);
                setShowCreateModal(true);
              }}
              style={{
                padding: '10px 20px', borderRadius: 8, border: 'none',
                background: '#be123c', color: '#ffffff', fontSize: 13,
                fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
                boxShadow: '0 4px 14px rgba(190,18,60,0.35)',
              }}
            >
              + Create Quotation
            </button>
          )}
        </div>
      </div>

      {/* ── KPI METRICS CARDS ── */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: 16, marginBottom: 24,
      }}>
        <div style={{ background: '#ffffff', padding: '16px 20px', borderRadius: 0, border: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Total Quotations</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>{totalCount}</div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>Issued estimates</div>
        </div>

        <div style={{ background: '#ffffff', padding: '16px 20px', borderRadius: 0, border: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#d97706', textTransform: 'uppercase' }}>Pending / In Review</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: '#b45309', marginTop: 4 }}>{pendingQuotes.length}</div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>UGX {pendingValue.toLocaleString()} awaiting approval</div>
        </div>

        <div style={{ background: '#ffffff', padding: '16px 20px', borderRadius: 0, border: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#16a34a', textTransform: 'uppercase' }}>Accepted Quotes</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: '#15803d', marginTop: 4 }}>{acceptedQuotes.length}</div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>UGX {acceptedValue.toLocaleString()} agreed value</div>
        </div>

        <div style={{ background: '#ffffff', padding: '16px 20px', borderRadius: 0, border: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#2563eb', textTransform: 'uppercase' }}>Converted to Invoices</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: '#1d4ed8', marginTop: 4 }}>{convertedQuotes.length}</div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>Ready for payment & fulfillment</div>
        </div>
      </div>

      {/* ── FILTER & SEARCH TOOLBAR ── */}
      <div
        className="qt-filter-toolbar"
        data-testid="qt-filter-toolbar"
        style={{
          background: '#ffffff',
          padding: '16px 20px',
          borderRadius: 0,
          border: '1px solid #e2e8f0',
          marginBottom: 20,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        {/* Status tabs */}
        <div className="qt-filter-tabs" data-testid="qt-filter-tabs" role="tablist" aria-label="Filter quotations by status">
          {[
            { id: 'all', label: 'All Quotes' },
            { id: 'pending', label: 'Pending' },
            { id: 'accepted', label: 'Accepted' },
            { id: 'declined', label: 'Declined' },
            { id: 'converted', label: 'Converted' },
          ].map(tab => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`qt-filter-tab${active ? ' is-active' : ''}`}
                data-testid={`qt-filter-tab-${tab.id}`}
                onClick={() => setStatusFilter(tab.id)}
                style={{
                  padding: '8px 14px',
                  borderRadius: 0,
                  border: active ? '1px solid #0B1F3A' : '1px solid #cbd5e1',
                  background: active ? '#0B1F3A' : '#f1f5f9',
                  color: active ? '#ffffff' : '#0B1F3A',
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Search input */}
        <div className="qt-filter-search-wrap" style={{ width: 290, maxWidth: '100%' }}>
          <div className="qt-input-shell compact qt-filter-search-shell">
            <span className="qt-input-prefix">
              <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
            </span>
            <input
              type="text"
              placeholder="Search by quote # or customer…"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="qt-input-control"
            />
          </div>
        </div>
      </div>

      {/* ── QUOTATIONS TABLE ── */}
      <div style={{
        background: '#ffffff', borderRadius: 0, border: '1px solid #e2e8f0',
        overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
      }}>
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>Loading quotations from database…</div>
          </div>
        ) : error ? (
          <div style={{ padding: 30, textAlign: 'center', color: '#dc2626' }}>
            <p>Failed to load quotations: {error}</p>
            <button
              type="button"
              onClick={fetchQuotations}
              style={{ padding: '6px 14px', borderRadius: 6, border: '1px solid #dc2626', background: '#fff', color: '#dc2626' }}
            >
              Retry
            </button>
          </div>
        ) : filteredQuotations.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center' }}>
            <div style={{ fontSize: 36, marginBottom: 10 }}>📋</div>
            <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700, color: '#0f172a' }}>No Quotations Found</h3>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: '#64748b' }}>
              {searchTerm || statusFilter !== 'all' ? 'Try adjusting your search or filters.' : 'Get started by creating your first price quote for a client.'}
            </p>
            {canCreate && (
              <button
                type="button"
                onClick={() => {
                  setQuotationToEdit(null);
                  setShowCreateModal(true);
                }}
                style={{
                  padding: '9px 18px', borderRadius: 8, border: 'none', background: '#be123c',
                  color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer',
                }}
              >
                + Create Quotation Now
              </button>
            )}
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                  <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 700 }}>Quotation #</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 700 }}>Customer</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center', fontWeight: 700 }}>Date Issued</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center', fontWeight: 700 }}>Valid Until</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center', fontWeight: 700 }}>Items</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 700 }}>Total Amount</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center', fontWeight: 700 }}>Status</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 700 }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredQuotations.map((q, idx) => {
                  const isExpired = q.valid_until && new Date(q.valid_until) < new Date() && q.status === 'pending';
                  const itemCount = (q.items || []).length;

                  return (
                    <tr
                      key={q.id}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        background: idx % 2 === 0 ? '#ffffff' : '#fafafa',
                      }}
                    >
                      <td style={{ padding: '13px 16px', fontWeight: 800, color: '#2563eb' }}>
                        {q.quotation_number}
                      </td>
                      <td style={{ padding: '13px 16px' }}>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>{q.customer_name}</div>
                        {q.customer_phone && <div style={{ fontSize: 11, color: '#64748b' }}>{q.customer_phone}</div>}
                      </td>
                      <td style={{ padding: '13px 16px', textAlign: 'center', color: '#475569' }}>
                        {formatDate(q.quotation_date, '—')}
                      </td>
                      <td style={{ padding: '13px 16px', textAlign: 'center' }}>
                        <span style={{ color: isExpired ? '#dc2626' : '#475569', fontWeight: isExpired ? 700 : 500 }}>
                          {formatDate(q.valid_until, '—')}
                        </span>
                        {isExpired && (
                          <div style={{ fontSize: 10, color: '#dc2626', fontWeight: 700 }}>Expired</div>
                        )}
                      </td>
                      <td style={{ padding: '13px 16px', textAlign: 'center', color: '#64748b' }}>
                        {itemCount} {itemCount === 1 ? 'item' : 'items'}
                      </td>
                      <td style={{ padding: '13px 16px', textAlign: 'right', fontWeight: 800, color: '#0f172a' }}>
                        UGX {Number(q.total_amount || 0).toLocaleString()}
                      </td>
                      <td style={{ padding: '13px 16px', textAlign: 'center' }}>
                        <span style={{
                          display: 'inline-block',
                          padding: '3px 10px',
                          borderRadius: 0,
                          fontSize: 11,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          background: q.status === 'accepted' ? '#dcfce7' : q.status === 'declined' ? '#fee2e2' : q.status === 'converted' ? '#dbeafe' : '#fef3c7',
                          color: q.status === 'accepted' ? '#166534' : q.status === 'declined' ? '#991b1b' : q.status === 'converted' ? '#1e40af' : '#92400e',
                        }}>
                          {q.status}
                        </span>
                      </td>
                      <td style={{ padding: '13px 16px', textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', alignItems: 'center' }}>
                          {/* View & PDF Export */}
                          <button
                            type="button"
                            onClick={() => setViewingQuotation(q)}
                            style={{
                              padding: '5px 10px', borderRadius: 6, border: '1px solid #cbd5e1',
                              background: '#ffffff', color: '#0f172a', fontWeight: 700, fontSize: 12,
                              cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
                            }}
                            title="View quote and export PDF"
                          >
                            <span>📄</span> PDF
                          </button>

                          {/* Quick status dropdown */}
                          <select
                            value={q.status}
                            onChange={e => handleStatusChange(q.id, e.target.value)}
                            style={{
                              padding: '4px 6px', borderRadius: 0, border: '1px solid #e2e8f0',
                              background: '#f8fafc', fontSize: 11, fontWeight: 600, color: '#475569',
                            }}
                            title="Update quotation status"
                          >
                            <option value="pending">Pending</option>
                            <option value="accepted">Accepted</option>
                            <option value="declined">Declined</option>
                            <option value="expired">Expired</option>
                            <option value="converted" disabled>Converted</option>
                          </select>

                          {/* Convert to invoice shortcut */}
                          {q.status !== 'converted' && (
                            <button
                              type="button"
                              onClick={() => handleConvertToInvoice(q)}
                              style={{
                                padding: '5px 8px', borderRadius: 6, border: '1px solid #bfdbfe',
                                background: '#eff6ff', color: '#1d4ed8', fontSize: 12,
                                fontWeight: 700, cursor: 'pointer',
                              }}
                              title="Convert directly to Invoice"
                            >
                              ⚡ Invoice
                            </button>
                          )}

                          {/* Edit */}
                          {canEdit && q.status !== 'converted' && (
                            <button
                              type="button"
                              onClick={() => {
                                setQuotationToEdit(q);
                                setShowCreateModal(true);
                              }}
                              style={{
                                padding: '5px 8px', borderRadius: 6, border: '1px solid #e2e8f0',
                                background: '#ffffff', color: '#475569', fontSize: 12, cursor: 'pointer',
                              }}
                              title="Edit quotation"
                            >
                              ✏️
                            </button>
                          )}

                          {/* Delete */}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(q)}
                              style={{
                                padding: '5px 8px', borderRadius: 6, border: '1px solid #fecaca',
                                background: '#fef2f2', color: '#dc2626', fontSize: 12, cursor: 'pointer',
                              }}
                              title="Delete quotation"
                            >
                              🗑️
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── VIEW / PRINT QUOTATION MODAL ── */}
      {viewingQuotation && (
        <PrintableQuotationModal
          quotation={viewingQuotation}
          user={user}
          onClose={() => setViewingQuotation(null)}
          onConvertToInvoice={handleConvertToInvoice}
        />
      )}

      {/* ── CREATE / EDIT MODAL ── */}
      {showCreateModal && (
        <QuotationCreateModal
          user={user}
          customers={customers}
          products={products}
          token={token}
          quotationToEdit={quotationToEdit}
          onClose={() => {
            setShowCreateModal(false);
            setQuotationToEdit(null);
          }}
          onSaved={(savedQuote) => {
            fetchQuotations();
            setViewingQuotation(savedQuote);
            toast?.success(
              quotationToEdit ? 'Quotation Updated' : 'Quotation Created',
              `Saved ${savedQuote.quotation_number} successfully.`
            );
          }}
        />
      )}

      {/* ── PRINT LIST MODAL ── */}
      {showPrintListModal && (
        <PrintQuotationsListModal
          quotations={filteredQuotations}
          user={user}
          onClose={() => setShowPrintListModal(false)}
        />
      )}
    </div>
  );
}

export { PrintableQuotationModal, QuotationCreateModal };

