import React from 'react';
import fs from 'fs';
import path from 'path';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import InvoicesTab, { PrintableInvoiceModal, PrintInvoicesListModal } from './Invoices';

const sampleUser = {
  id: 1,
  name: 'Owner',
  tenant_id: 1,
  tenant: {
    name: 'Smart Trendz Store',
    phone: '0776 293691',
    email: 'sales@smarttrendz.ug',
    address: 'Shop 311, Level 3, Kooki Tower',
  },
};

const sampleInvoice = {
  id: 101,
  invoice_number: 'INV/26/0101',
  invoice_date: '2026-12-04',
  due_date: '2026-12-18',
  source_ref: 'S00101',
  customer_name: 'Sarah Nambi',
  customer_phone: '0701 223344',
  customer_email: 'sarah.nambi@example.com',
  customer_address: 'Ntinda, Kampala',
  total_amount: 115000,
  amount_paid: 50000,
  payment_status: 'partial',
  notes: 'Balance payable within 14 days via Mobile Money or cash.',
  items: [
    { name: 'Refined Cooking Oil 5L', quantity: 2, price: 35000, subtotal: 70000, unit: 'Jerricans' },
    { name: 'Premium Granulated Sugar 1kg', quantity: 3, price: 15000, subtotal: 45000, unit: 'Packs' },
  ],
};

describe('Mobile-responsive invoice view/print modal', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] }),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('clicking View / Print in InvoicesTab opens responsive PrintableInvoiceModal with mobile item cards', async () => {
    const sales = [
      {
        id: 101,
        sale_date: '2026-12-04',
        total_amount: 115000,
        customer: { name: 'Sarah Nambi', phone: '0701 223344' },
        sale_items: [
          { product: { name: 'Refined Cooking Oil 5L', unit: 'Jerricans' }, quantity: 2, price: 35000, subtotal: 70000 },
        ],
      },
    ];

    render(
      <InvoicesTab
        sales={sales}
        customers={[]}
        user={sampleUser}
        token="test-token"
        toast={{ success: vi.fn(), error: vi.fn() }}
      />
    );

    const viewPrintBtn = await screen.findByRole('button', { name: /View \/ Print/i });

    // Search input, Status badge, and Type badge use flat corners (border-radius: 0)
    const searchInput = screen.getByPlaceholderText(/Search by invoice # or customer name/i);
    expect(searchInput.style.borderRadius).toBe('0px');
    expect(screen.getByText('PAID').style.borderRadius).toBe('0px');
    expect(screen.getByText('Sale').style.borderRadius).toBe('0px');

    fireEvent.click(viewPrintBtn);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass('invoice-modal');

    const sheet = dialog.querySelector('#printable-invoice');
    expect(sheet).toHaveClass('invoice-doc-sheet');
    expect(sheet.querySelector('.invoice-doc-header')).toBeInTheDocument();
    expect(sheet.querySelector('.invoice-doc-meta-grid')).toBeInTheDocument();
    expect(sheet.querySelector('.invoice-doc-items-desktop')).toBeInTheDocument();
    expect(sheet.querySelector('.invoice-doc-items-mobile')).toBeInTheDocument();
    expect(sheet.querySelector('.invoice-doc-totals')).toBeInTheDocument();
    expect(sheet.querySelector('.invoice-doc-footer')).toBeInTheDocument();
  });

  test('PrintableInvoiceModal renders customer-readable mobile item cards with all line item details', () => {
    const { baseElement } = render(
      <PrintableInvoiceModal invoice={sampleInvoice} user={sampleUser} onClose={vi.fn()} />
    );

    // Action bar buttons present for mobile grid
    expect(baseElement.querySelector('.invoice-modal-action-bar')).toBeInTheDocument();
    expect(baseElement.querySelector('.invoice-modal-action-buttons')).toBeInTheDocument();
    expect(baseElement.querySelector('.invoice-action-btn-print')).toBeInTheDocument();
    expect(baseElement.querySelector('.invoice-action-btn-export')).toBeInTheDocument();
    expect(baseElement.querySelector('.invoice-action-btn-close')).toBeInTheDocument();

    // Mobile item cards contain item names, quantities, unit prices, and line amounts
    const mobileList = baseElement.querySelector('.invoice-doc-items-mobile');
    expect(mobileList).toBeInTheDocument();
    expect(within(mobileList).getByText('Items (2)')).toBeInTheDocument();
    expect(within(mobileList).getByText('Refined Cooking Oil 5L')).toBeInTheDocument();
    expect(within(mobileList).getByText(/70,000 USh/)).toBeInTheDocument();
    expect(within(mobileList).getByText(/2\.00 Jerricans/)).toBeInTheDocument();
    expect(within(mobileList).getByText(/35,000\.00 USh/)).toBeInTheDocument();
    expect(within(mobileList).getByText('Premium Granulated Sugar 1kg')).toBeInTheDocument();
    expect(within(mobileList).getByText(/45,000 USh/)).toBeInTheDocument();

    // Desktop table also remains intact for desktop & A4 print
    const desktopTable = baseElement.querySelector('.invoice-doc-items-desktop table');
    expect(desktopTable).toBeInTheDocument();
    expect(within(desktopTable).getByText('Refined Cooking Oil 5L')).toBeInTheDocument();
    expect(within(desktopTable).getByText('Premium Granulated Sugar 1kg')).toBeInTheDocument();

    // Totals show paid & remaining due
    const totals = baseElement.querySelector('.invoice-doc-totals');
    expect(within(totals).getByText(/Paid on 04\/12\/26/)).toBeInTheDocument();
    expect(within(totals).getByText(/50,000 USh/)).toBeInTheDocument();
    expect(within(totals).getByText(/65,000 USh/)).toBeInTheDocument();
  });

  test('PrintInvoicesListModal includes responsive classes for mobile screens', () => {
    const { baseElement } = render(
      <PrintInvoicesListModal invoices={[sampleInvoice]} user={sampleUser} onClose={vi.fn()} />
    );
    expect(baseElement.querySelector('.invoice-list-action-bar')).toBeInTheDocument();
    expect(baseElement.querySelector('.invoice-list-doc')).toBeInTheDocument();
    expect(baseElement.querySelector('.invoice-list-header')).toBeInTheDocument();
    expect(baseElement.querySelector('.invoice-list-kpi-grid')).toBeInTheDocument();
    expect(baseElement.querySelector('.invoice-list-footer')).toBeInTheDocument();
  });

  test('index.css defines mobile responsive rules preventing invoice cutoff and preserving print table', () => {
    const cssPath = path.resolve(globalThis.process.cwd(), 'src/index.css');
    const css = fs.readFileSync(cssPath, 'utf8');

    // Invoice modal uses overflow: hidden on screen (no broken overflow: visible cutoff)
    expect(css).toMatch(/\.invoice-modal\s*\{[^}]*overflow:\s*hidden\s*!important;/s);

    // Mobile breakpoint fits modal to 100% width with no horizontal clipping
    expect(css).toMatch(/@media screen and \(max-width:\s*640px\)\s*\{[\s\S]*?\.invoice-modal[\s\S]*?width:\s*100%\s*!important;/);
    expect(css).toMatch(/@media screen and \(max-width:\s*640px\)\s*\{[\s\S]*?\.invoice-doc-sheet\s*\{[^}]*width:\s*100%\s*!important;/);
    expect(css).toMatch(/@media screen and \(max-width:\s*640px\)\s*\{[\s\S]*?\.invoice-doc-items-desktop\s*\{\s*display:\s*none\s*!important;\s*\}/);
    expect(css).toMatch(/@media screen and \(max-width:\s*640px\)\s*\{[\s\S]*?\.invoice-doc-items-mobile\s*\{\s*display:\s*block\s*!important;\s*\}/);
    expect(css).toMatch(/@media screen and \(max-width:\s*640px\)\s*\{[\s\S]*?\.invoice-doc-totals\s*\{[^}]*min-width:\s*0\s*!important;[^}]*width:\s*100%\s*!important;/);

    // Secondary A4 sheet no longer forces 520px min-width on mobile
    expect(css).not.toMatch(/\.invoice-a4-sheet\s*\{[^}]*min-width:\s*520px/);

    // Extra-narrow screens stack meta card into single column
    expect(css).toMatch(/@media screen and \(max-width:\s*400px\)\s*\{[\s\S]*?\.invoice-doc-meta-grid\s*\{\s*grid-template-columns:\s*1fr\s*!important;\s*\}/);

    // Print media restores desktop table and hides mobile card list
    expect(css).toMatch(/@media print\s*\{[\s\S]*?\.invoice-doc-items-desktop[^{]*\{\s*display:\s*block\s*!important;\s*\}/);
    expect(css).toMatch(/@media print\s*\{[\s\S]*?\.invoice-doc-items-mobile[^{]*\{\s*display:\s*none\s*!important;\s*\}/);
  });

  test('InvoicesTab provides date filters inside a flat-corner container and filters invoices by date range and presets', async () => {
    const todayIso = (() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })();

    const sales = [
      {
        id: 201,
        sale_date: todayIso,
        total_amount: 90000,
        customer: { name: 'Today Customer' },
        sale_items: [],
      },
      {
        id: 202,
        sale_date: '2026-01-15',
        total_amount: 140000,
        customer: { name: 'January Customer' },
        sale_items: [],
      },
    ];

    render(
      <InvoicesTab
        sales={sales}
        customers={[]}
        user={sampleUser}
        token="test-token"
        toast={{ success: vi.fn(), error: vi.fn() }}
      />
    );

    await screen.findByText('Today Customer');
    expect(screen.getByText('January Customer')).toBeInTheDocument();

    const filterContainer = screen.getByTestId('invoices-filter-container');
    expect(filterContainer.style.borderRadius).toBe('0px');
    expect(screen.getByTestId('invoices-date-from').style.borderRadius).toBe('0px');
    expect(screen.getByTestId('invoices-date-to').style.borderRadius).toBe('0px');
    expect(screen.getByTestId('invoices-date-preset-today').style.borderRadius).toBe('0px');

    // Preset: Today shows only today's invoice
    fireEvent.click(screen.getByTestId('invoices-date-preset-today'));
    expect(screen.getByText('Today Customer')).toBeInTheDocument();
    expect(screen.queryByText('January Customer')).not.toBeInTheDocument();

    // Custom date range: January only
    fireEvent.change(screen.getByTestId('invoices-date-from'), { target: { value: '2026-01-01' } });
    fireEvent.change(screen.getByTestId('invoices-date-to'), { target: { value: '2026-01-31' } });
    expect(screen.queryByText('Today Customer')).not.toBeInTheDocument();
    expect(screen.getByText('January Customer')).toBeInTheDocument();

    // Clear filters restores both
    fireEvent.click(screen.getByTestId('invoices-clear-filters-btn'));
    expect(screen.getByText('Today Customer')).toBeInTheDocument();
    expect(screen.getByText('January Customer')).toBeInTheDocument();
  });
});
