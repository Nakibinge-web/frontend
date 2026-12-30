import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import SaleReceipt from './SaleReceipt';
import Button from './ui/Button';
import Modal from './ui/Modal';
import POSTab from '../pages/POS';
import { THEME_OPTIONS } from '../styles/receiptThemes';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

function expectFlatCorners(element) {
  expect(element).toBeTruthy();
  expect(['0', '0px']).toContain(element.style.borderRadius);
}

function makeSampleSale() {
  return {
    id: 108,
    sale_date: '2026-12-04',
    created_at: '2026-12-04T10:15:30Z',
    payment_method: 'mobile_money',
    total_amount: 45000,
    discount_amount: 5000,
    tax_amount: 0,
    notes: 'Delivered at front counter',
    user: { id: 1, name: 'Jane Cashier' },
    customer: {
      id: 7,
      name: 'Samuel Okello',
      phone: '+256700112233',
      email: 'samuel@example.com',
    },
    sale_items: [
      {
        product_id: 11,
        quantity: 2,
        price: 25000,
        subtotal: 50000,
        product: { id: 11, name: 'Coffee Beans 1kg', sku: 'CB-01', unit: 'bag' },
      },
    ],
  };
}

function makeSampleUser() {
  return {
    id: 1,
    tenant_id: 42,
    name: 'Jane Cashier',
    email: 'jane@catalogplus.test',
    phone: '+256700999888',
    tenant: {
      id: 42,
      name: 'CatalogPlus Demo Store',
      phone: '+256700999888',
      email: 'store@catalogplus.test',
      address: 'Kampala Road, Uganda',
      receipt_color: 'rose',
    },
  };
}

describe('Receipt Styling, Font Awesome Icons, and Global Flat Corners', () => {
  beforeEach(() => {
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  test('SaleReceipt uses Font Awesome icons and flat corners on badge, table, subtotal, payment method, payment status, and notes', () => {
    const { container } = render(
      <SaleReceipt sale={makeSampleSale()} user={makeSampleUser()} elementId="test-receipt" />
    );

    const receiptBadge = screen.getByTestId('receipt-badge');
    const itemsTableWrap = screen.getByTestId('receipt-items-table-wrap');
    const itemsTable = screen.getByTestId('receipt-items-table');
    const subtotalBox = screen.getByTestId('receipt-subtotal-box');
    const paymentBox = screen.getByTestId('receipt-payment-box');
    const paymentStatus = screen.getByTestId('receipt-payment-status');
    const notesBox = screen.getByTestId('receipt-notes-box');

    expectFlatCorners(receiptBadge);
    expectFlatCorners(itemsTableWrap);
    expectFlatCorners(itemsTable);
    expectFlatCorners(subtotalBox);
    expectFlatCorners(paymentBox);
    expectFlatCorners(paymentStatus);
    expectFlatCorners(notesBox);

    expect(receiptBadge.textContent).toMatch(/Receipt/i);
    expect(receiptBadge.querySelector('i.fa-solid.fa-receipt')).toBeTruthy();
    expect(paymentBox.querySelector('i.fa-solid.fa-mobile-screen-button')).toBeTruthy();
    expect(paymentStatus.querySelector('i.fa-solid.fa-circle-check')).toBeTruthy();
    expect(notesBox.querySelector('i.fa-solid.fa-note-sticky')).toBeTruthy();

    // Verify Font Awesome icons replace emojis across the receipt
    expect(container.querySelector('i.fa-solid.fa-calendar-days')).toBeTruthy();
    expect(container.querySelector('i.fa-solid.fa-clock')).toBeTruthy();
    expect(container.querySelector('i.fa-solid.fa-user-tie')).toBeTruthy();
    expect(container.querySelector('i.fa-solid.fa-phone')).toBeTruthy();
    expect(container.querySelector('i.fa-solid.fa-envelope')).toBeTruthy();
    expect(container.querySelector('i.fa-solid.fa-cart-shopping')).toBeTruthy();

    ['📅', '🕐', '👤', '📞', '✉️', '📝'].forEach((emoji) => {
      expect(container.textContent).not.toContain(emoji);
    });
  });

  test('POS completed sale receipt modal renders square receipt color containers, flat buttons, and Font Awesome print output', async () => {
    const sampleSale = makeSampleSale();
    const products = [
      {
        id: 11,
        name: 'Coffee Beans 1kg',
        sku: 'CB-01',
        selling_price: 25000,
        stock: 15,
        unit: 'bag',
      },
    ];

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: sampleSale, sales: [sampleSale] }),
    });

    const writtenHtml = [];
    const mockWin = {
      document: {
        write: vi.fn((html) => writtenHtml.push(html)),
        close: vi.fn(),
      },
      addEventListener: vi.fn(),
      focus: vi.fn(),
      print: vi.fn(),
    };
    vi.spyOn(window, 'open').mockReturnValue(mockWin);

    render(
      <POSTab
        token="test-token"
        user={makeSampleUser()}
        products={products}
        customers={[]}
        onSaleCompleted={vi.fn()}
        isOnline={true}
      />
    );

    // Add product to cart and complete sale
    fireEvent.click(screen.getByText('Coffee Beans 1kg'));
    const completeBtn = await screen.findByRole('button', { name: /Complete Sale/i });
    fireEvent.click(completeBtn);

    // Wait for receipt modal to appear
    const dialog = await screen.findByRole('dialog');
    expectFlatCorners(dialog);

    // Receipt color bar and square color swatches
    const colorBar = within(dialog).getByTestId('receipt-color-bar');
    expectFlatCorners(colorBar);
    expect(colorBar.querySelector('i.fa-solid.fa-palette')).toBeTruthy();

    THEME_OPTIONS.forEach((opt) => {
      const swatch = within(dialog).getByTestId(`receipt-color-swatch-${opt.id}`);
      expectFlatCorners(swatch);
      expect(swatch.style.width).toBeTruthy();
      expect(swatch.style.width).toBe(swatch.style.height);
    });

    // Close and Print / Save PDF buttons have flat corners, Font Awesome icons, and mobile action container
    const closeBtn = within(dialog).getByTestId('receipt-close-btn');
    const printBtn = within(dialog).getByTestId('receipt-print-btn');
    expectFlatCorners(closeBtn);
    expectFlatCorners(printBtn);
    expect(printBtn.querySelector('i.fa-solid.fa-print')).toBeTruthy();
    expect(closeBtn.parentElement).toHaveClass('receipt-modal-actions');
    expect(printBtn.parentElement).toBe(closeBtn.parentElement);

    // Receipt elements inside modal also have flat corners
    expectFlatCorners(within(dialog).getByTestId('receipt-badge'));
    expectFlatCorners(within(dialog).getByTestId('receipt-items-table-wrap'));
    expectFlatCorners(within(dialog).getByTestId('receipt-subtotal-box'));
    expectFlatCorners(within(dialog).getByTestId('receipt-payment-box'));
    expectFlatCorners(within(dialog).getByTestId('receipt-payment-status'));

    // Print / Save PDF popup loads Font Awesome CSS and preserves flat corners
    fireEvent.click(printBtn);
    await waitFor(() => {
      expect(mockWin.document.write).toHaveBeenCalledTimes(1);
    });
    expect(writtenHtml[0]).toContain('font-awesome/6.5.1/css/all.min.css');
    expect(writtenHtml[0]).toContain('border-radius: 0 !important');
    expect(writtenHtml[0]).toContain('fa-solid fa-receipt');
  });

  test('iPhone/iOS receipt modal portals to document.body, pins footer with minHeight:0 flex scroll, shows header Close, and falls back to iframe print when pop-ups are blocked', async () => {
    const sampleSale = makeSampleSale();
    const products = [
      {
        id: 11,
        name: 'Coffee Beans 1kg',
        sku: 'CB-01',
        selling_price: 25000,
        stock: 15,
        unit: 'bag',
      },
    ];

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: sampleSale, sales: [sampleSale] }),
    });

    // Simulate iPhone Safari / iOS standalone PWA blocking window.open
    vi.spyOn(window, 'open').mockReturnValue(null);
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});

    render(
      <POSTab
        token="test-token"
        user={makeSampleUser()}
        products={products}
        customers={[]}
        onSaleCompleted={vi.fn()}
        isOnline={true}
      />
    );

    fireEvent.click(screen.getByText('Coffee Beans 1kg'));
    fireEvent.click(await screen.findByRole('button', { name: /Complete Sale/i }));

    const dialog = await screen.findByRole('dialog');
    // Portaled directly under document.body (outside .dash-main stacking/overflow contexts)
    expect(dialog.parentElement.parentElement).toBe(document.body);

    // Header has title + top-right X close button, and body/footer enforce WebKit flex shrink rules
    const headerEl = dialog.querySelector('.modal-header-responsive');
    expect(within(headerEl).getByText('Sale Receipt')).toBeTruthy();
    expect(within(headerEl).getByRole('button', { name: 'Close' })).toBeTruthy();

    const contentEl = dialog.querySelector('.modal-content-responsive');
    const footerEl = dialog.querySelector('.modal-footer-responsive');
    expect(contentEl.style.minHeight).toBe('0px');
    expect(footerEl.style.flexShrink).toBe('0');

    // Bottom Close & Print buttons are both rendered in the pinned footer
    expect(within(footerEl).getByTestId('receipt-close-btn')).toBeTruthy();
    const printBtn = within(footerEl).getByTestId('receipt-print-btn');
    expect(printBtn).toBeTruthy();

    // Clicking Print falls back to hidden iframe without showing a Pop-up blocked alert
    fireEvent.click(printBtn);
    expect(alertSpy).not.toHaveBeenCalled();
    const printIframe = document.body.querySelector('iframe[aria-hidden="true"]');
    expect(printIframe).toBeTruthy();
    expect(printIframe.contentWindow.document.body.innerHTML).toContain('Coffee Beans 1kg');
    printIframe.remove();
  });

  test('shared Button and Modal components always render flat corners', () => {
    render(
      <div>
        <Button size="sm" variant="primary" style={{ borderRadius: 12 }}>Small</Button>
        <Button size="md" variant="secondary">Medium</Button>
        <Button size="lg" variant="danger">Large</Button>
        <Modal
          isOpen={true}
          onClose={vi.fn()}
          title="Sample Modal"
          footer={<Button variant="success">Save</Button>}
        >
          <p>Modal content</p>
        </Modal>
      </div>
    );

    ['Small', 'Medium', 'Large', 'Save'].forEach((label) => {
      expectFlatCorners(screen.getByRole('button', { name: label }));
    });

    const dialog = screen.getByRole('dialog');
    expectFlatCorners(dialog);
    expectFlatCorners(within(dialog).getByRole('button', { name: 'Close' }));
  });

  test('global and marketing CSS enforce flat corners for all buttons and modals across desktop, tablet, and mobile views', () => {
    const indexCss = fs.readFileSync(path.resolve(currentDir, '../index.css'), 'utf8');
    const marketingCss = fs.readFileSync(path.resolve(currentDir, '../styles/marketing/marketing.css'), 'utf8');
    const headerCss = fs.readFileSync(path.resolve(currentDir, '../styles/marketing/header.css'), 'utf8');
    const sectionsCss = fs.readFileSync(path.resolve(currentDir, '../styles/marketing/sections.css'), 'utf8');

    // Mobile modal bottom sheet uses flat corners and iOS Safari safe flex sizing
    expect(indexCss).not.toContain('border-radius: 18px 18px 0 0');
    expect(indexCss).toMatch(/@keyframes\s+slideInUp\s*\{/);
    expect(indexCss).toMatch(/@media\s*\(max-width:\s*640px\)\s*\{\s*\.modal-responsive\s*\{\s*border-radius:\s*0\s*!important;/);
    expect(indexCss).toMatch(/\.modal-responsive\s*\{[\s\S]*?position:\s*relative\s*!important;[\s\S]*?min-height:\s*0\s*!important;/);
    expect(indexCss).toMatch(/\.modal-content-responsive\s*\{[\s\S]*?min-height:\s*0\s*!important;/);
    expect(indexCss).toMatch(/\.modal-footer-responsive\s+\.receipt-modal-actions\s*\{[\s\S]*?justify-content:\s*space-between\s*!important;[\s\S]*?gap:\s*12px\s*!important;/);
    expect(indexCss).toMatch(/\.modal-footer-responsive\s+\.receipt-modal-actions\s+button\s*\{[\s\S]*?flex:\s*1\s+1\s+calc\(50%\s*-\s*6px\)\s*!important;[\s\S]*?width:\s*auto\s*!important;/);

    // Global enforcement rules for all buttons and all modals + inner elements
    expect(indexCss).toMatch(/button,\s*input\[type="button"\],\s*input\[type="submit"\],\s*input\[type="reset"\][\s\S]*?border-radius:\s*0\s*!important;/);
    expect(indexCss).toMatch(/\[role="dialog"\],\s*\.modal-responsive,\s*\.nxp-checkout-shell,\s*\.sp-mobile-menu-panel[\s\S]*?\[role="dialog"\]\s*\*:not\(\.btn-spinner\)[\s\S]*?border-radius:\s*0\s*!important;/);

    // Marketing buttons use flat corners
    expect(marketingCss).toMatch(/\.sp-btn\s*\{[\s\S]*?border-radius:\s*0;/);
    expect(marketingCss).toMatch(/\.sp-btn-sm\s*\{[\s\S]*?border-radius:\s*0;/);
    expect(marketingCss).toMatch(/\.sp-btn-lg\s*\{[\s\S]*?border-radius:\s*0;/);
    expect(headerCss).toMatch(/\.sp-mobile-toggle\s*\{[\s\S]*?border-radius:\s*0;/);
    expect(sectionsCss).toMatch(/\.sp-hero-scroll-cue\s*\{[\s\S]*?border-radius:\s*0;/);
  });
});
