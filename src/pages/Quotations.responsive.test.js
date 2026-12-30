import React from 'react';
import fs from 'fs';
import path from 'path';
import { render, screen, within } from '@testing-library/react';
import { describe, test, expect, vi } from 'vitest';
import QuotationsTab, { PrintableQuotationModal } from './Quotations';

const sampleUser = {
  id: 1,
  name: 'Collins',
  tenant: {
    name: 'Smart Trendz Uganda',
    phone: '0776 293691',
    email: 'sales@smarttrendz.ug',
    address: 'Shop 311, Level 3, Kooki Tower',
  },
};

const sampleQuotation = {
  id: 12,
  quotation_number: 'QT/26-27/0001',
  quotation_date: '2026-12-04',
  valid_until: '2027-01-03',
  customer_name: 'Collins',
  customer_phone: '0708909900',
  customer_email: 'nakibingecollins1@gmail.com',
  customer_address: 'Kawuku-Entebbe',
  subtotal: 9100000,
  discount_amount: 455000,
  tax_amount: 0,
  total_amount: 8645000,
  status: 'pending',
  notes: 'Delivery within 24 hours of confirmation.',
  terms: '1. Quotation valid for 30 days from issue date.\n2. Prices quoted in UGX.',
  items: [
    { description: 'Iphone 15 pro', quantity: 1, price: 2300000, subtotal: 2300000 },
    { description: 'Iphone 12', quantity: 3, price: 1300000, subtotal: 3900000 },
    { description: 'Iphone 13', quantity: 2, price: 1450000, subtotal: 2900000 },
  ],
};

describe('Mobile-responsive generated quotation preview', () => {
  test('PrintableQuotationModal renders receiver-readable mobile item cards and responsive sections', () => {
    const { baseElement } = render(
      <PrintableQuotationModal
        quotation={sampleQuotation}
        user={sampleUser}
        onClose={vi.fn()}
        onConvertToInvoice={vi.fn()}
      />
    );

    const dialog = baseElement.querySelector('[role="dialog"]');
    expect(dialog).toHaveClass('invoice-modal');

    // Action bar with responsive button hooks
    expect(baseElement.querySelector('.qt-doc-action-bar')).toBeInTheDocument();
    expect(baseElement.querySelector('.qt-doc-action-buttons')).toBeInTheDocument();
    expect(baseElement.querySelector('.qt-doc-btn-print')).toBeInTheDocument();
    expect(baseElement.querySelector('.qt-doc-btn-convert')).toBeInTheDocument();
    expect(baseElement.querySelector('.qt-doc-btn-export')).toBeInTheDocument();
    expect(baseElement.querySelector('.qt-doc-btn-close')).toBeInTheDocument();

    // Document sections
    const sheet = baseElement.querySelector('#printable-quotation');
    expect(sheet).toHaveClass('qt-doc-sheet');
    expect(sheet.querySelector('.qt-doc-header')).toBeInTheDocument();
    expect(sheet.querySelector('.qt-doc-meta-card')).toBeInTheDocument();
    expect(sheet.querySelector('.qt-doc-summary-box')).toBeInTheDocument();
    expect(sheet.querySelector('.qt-doc-notes-grid')).toBeInTheDocument();
    expect(sheet.querySelector('.qt-doc-signatures')).toBeInTheDocument();

    // Mobile item cards contain every item's description, qty, unit price, and amount
    const mobileList = sheet.querySelector('.qt-doc-items-mobile');
    expect(mobileList).toBeInTheDocument();
    expect(within(mobileList).getByText('Items (3)')).toBeInTheDocument();
    expect(within(mobileList).getByText('Iphone 15 pro')).toBeInTheDocument();
    expect(within(mobileList).getByText('Iphone 12')).toBeInTheDocument();
    expect(within(mobileList).getByText('Iphone 13')).toBeInTheDocument();
    expect(within(mobileList).getByText('UGX 3,900,000')).toBeInTheDocument();
    expect(within(mobileList).getByText(/Unit: UGX 1,300,000/)).toBeInTheDocument();

    // Desktop table remains intact for desktop & A4 print
    const desktopTable = sheet.querySelector('.qt-doc-items-desktop table');
    expect(desktopTable).toBeInTheDocument();
    expect(within(desktopTable).getByText('Iphone 15 pro')).toBeInTheDocument();
    expect(within(desktopTable).getByText('Iphone 12')).toBeInTheDocument();
    expect(within(desktopTable).getByText('Iphone 13')).toBeInTheDocument();

    // Financial summary shows Subtotal, Discount, and Grand Total
    const summary = sheet.querySelector('.qt-doc-summary-box');
    expect(within(summary).getByText('UGX 9,100,000')).toBeInTheDocument();
    expect(within(summary).getByText(/455,000/)).toBeInTheDocument();
    expect(within(summary).getByText('UGX 8,645,000')).toBeInTheDocument();
  });

  test('index.css defines mobile quotation layout rules preventing clipping and preserving print table', () => {
    const cssPath = path.resolve(globalThis.process.cwd(), 'src/index.css');
    const css = fs.readFileSync(cssPath, 'utf8');

    expect(css).toMatch(/@media screen and \(max-width:\s*640px\)\s*\{[\s\S]*?\.qt-doc-sheet\s*\{[^}]*width:\s*100%\s*!important;/);
    expect(css).toMatch(/@media screen and \(max-width:\s*640px\)\s*\{[\s\S]*?\.qt-doc-meta-card\s*\{[^}]*grid-template-columns:\s*1fr\s*!important;/);
    expect(css).toMatch(/@media screen and \(max-width:\s*640px\)\s*\{[\s\S]*?\.qt-doc-items-desktop\s*\{\s*display:\s*none\s*!important;\s*\}/);
    expect(css).toMatch(/@media screen and \(max-width:\s*640px\)\s*\{[\s\S]*?\.qt-doc-items-mobile\s*\{\s*display:\s*block\s*!important;\s*\}/);
    expect(css).toMatch(/@media screen and \(max-width:\s*640px\)\s*\{[\s\S]*?\.qt-doc-summary-box\s*\{[^}]*width:\s*100%\s*!important;/);
    expect(css).toMatch(/@media screen and \(max-width:\s*640px\)\s*\{[\s\S]*?\.qt-doc-notes-grid\s*\{[^}]*grid-template-columns:\s*1fr\s*!important;/);
    expect(css).toMatch(/@media screen and \(max-width:\s*640px\)\s*\{[\s\S]*?\.qt-doc-signatures\s*\{[^}]*flex-direction:\s*column\s*!important;/);

    // Print media restores desktop quotation table and hides mobile cards
    expect(css).toMatch(/@media print\s*\{[\s\S]*?\.qt-doc-items-desktop\s*\{\s*display:\s*block\s*!important;\s*\}/);
    expect(css).toMatch(/@media print\s*\{[\s\S]*?\.qt-doc-items-mobile\s*\{\s*display:\s*none\s*!important;\s*\}/);
  });

  test('QuotationsTab status badge and actions status dropdown use flat corners', async () => {
    const prevFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [sampleQuotation] }),
    });
    try {
      render(
        <QuotationsTab
          user={sampleUser}
          customers={[]}
          products={[]}
          token="test-token"
        />
      );
      const statusSelect = await screen.findByTitle('Update quotation status');
      expect(statusSelect.style.borderRadius).toBe('0px');

      const row = statusSelect.closest('tr');
      const statusBadge = within(row).getByText('pending');
      expect(statusBadge.style.borderRadius).toBe('0px');
    } finally {
      globalThis.fetch = prevFetch;
    }
  });
});
