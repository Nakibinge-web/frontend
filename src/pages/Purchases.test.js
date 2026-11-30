import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import PurchasesTab from './Purchases';

describe('PurchasesTab optional supplier selection', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test('allows recording a purchase without selecting a supplier even when suppliers exist', async () => {
    globalThis.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          id: 501,
          supplier_id: null,
          supplier: null,
          total_amount: 40000,
          purchase_date: '2026-11-27',
          purchase_items: [{ id: 1, product_id: 10, quantity: 4, cost_price: 10000 }],
        },
        new_products: [],
      }),
    });

    const onPurchaseAdded = vi.fn();
    const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };

    render(
      <PurchasesTab
        purchases={[]}
        loading={false}
        token="test-token"
        suppliers={[{ id: 1, name: 'Acme Wholesale Ltd' }]}
        products={[{ id: 10, name: 'Queen Mattress', sku: 'MAT-01', stock: 5 }]}
        categories={[]}
        toast={toast}
        onPurchaseAdded={onPurchaseAdded}
        onPurchaseUpdated={vi.fn()}
        onPurchaseDeleted={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /\+ Record Purchase/i }));

    const supplierSelect = screen.getByLabelText(/Select Supplier \(Optional\)/i);
    expect(supplierSelect).toBeInTheDocument();

    const form = supplierSelect.closest('form');
    const zeroInputs = within(form).getAllByPlaceholderText('0');

    // Select product, enter quantity and unit cost, leave supplier blank
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[1], { target: { value: '10' } });
    fireEvent.change(zeroInputs[0], { target: { value: '4' } });
    fireEvent.change(zeroInputs[1], { target: { value: '10000' } });

    const submitBtns = screen.getAllByRole('button', { name: 'Record Purchase' });
    fireEvent.click(submitBtns[submitBtns.length - 1]);

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
      expect(onPurchaseAdded).toHaveBeenCalledTimes(1);
    });

    const [endpoint, init] = globalThis.fetch.mock.calls[0];
    expect(endpoint).toContain('/purchases');
    expect(JSON.parse(init.body)).toEqual({
      supplier_id: null,
      items: [{ product_id: '10', quantity: 4, cost_price: 10000 }],
    });
  });

  test('renders No Supplier badge cleanly and allows editing a purchase without supplier', async () => {
    globalThis.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          id: 502,
          supplier_id: null,
          supplier: null,
          total_amount: 50000,
          purchase_date: '2026-11-27',
          purchase_items: [{ id: 2, product_id: 10, quantity: 5, cost_price: 10000 }],
        },
      }),
    });

    const onPurchaseUpdated = vi.fn();
    render(
      <PurchasesTab
        purchases={[
          {
            id: 502,
            supplier_id: null,
            supplier: null,
            total_amount: 50000,
            purchase_date: '2026-11-27',
            purchase_items: [{ id: 2, product_id: 10, quantity: 5, cost_price: 10000, product: { id: 10, name: 'Queen Mattress' } }],
          },
        ]}
        loading={false}
        token="test-token"
        suppliers={[{ id: 1, name: 'Acme Wholesale Ltd' }]}
        products={[{ id: 10, name: 'Queen Mattress', sku: 'MAT-01', stock: 5 }]}
        categories={[]}
        toast={{ success: vi.fn(), error: vi.fn(), info: vi.fn() }}
        onPurchaseAdded={vi.fn()}
        onPurchaseUpdated={onPurchaseUpdated}
        onPurchaseDeleted={vi.fn()}
      />
    );

    expect(screen.getAllByText('No Supplier').length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[0]);

    expect(screen.getByLabelText(/Supplier \(Optional\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      expect(onPurchaseUpdated).toHaveBeenCalledTimes(1);
    });

    const [, init] = globalThis.fetch.mock.calls[0];
    expect(JSON.parse(init.body).supplier_id).toBeNull();
  });

  test('renders search input and + Record Purchase button with flat corners', () => {
    const { container } = render(
      <PurchasesTab
        purchases={[
          {
            id: 503,
            supplier_id: null,
            supplier: null,
            total_amount: 50000,
            purchase_date: '2026-11-27',
            purchase_items: [{ id: 3, product_id: 10, quantity: 5, cost_price: 10000, product: { id: 10, name: 'Queen Mattress' } }],
          },
        ]}
        loading={false}
        token="test-token"
        suppliers={[]}
        products={[]}
        categories={[]}
        toast={{ success: vi.fn(), error: vi.fn(), info: vi.fn() }}
        onPurchaseAdded={vi.fn()}
        onPurchaseUpdated={vi.fn()}
        onPurchaseDeleted={vi.fn()}
      />
    );

    const searchInput = screen.getByPlaceholderText(/Search by supplier or date/i);
    expect(['0', '0px']).toContain(searchInput.style.borderRadius);

    const recordBtn = screen.getByRole('button', { name: /\+\s*Record Purchase/i });
    expect(['0', '0px']).toContain(recordBtn.style.borderRadius);
    expect(recordBtn).toHaveClass('purchases-record-btn');

    const filterBar = screen.getByTestId('purchases-table-filter-bar');
    expect(['0', '0px']).toContain(filterBar.style.borderRadius);
    const filterButtons = within(filterBar).getAllByRole('button');
    expect(filterButtons).toHaveLength(4);
    filterButtons.forEach((btn) => {
      expect(['0', '0px']).toContain(btn.style.borderRadius);
    });

    const supplierBadges = screen.getAllByTestId('purchases-supplier-badge');
    expect(supplierBadges.length).toBeGreaterThan(0);
    supplierBadges.forEach((badge) => {
      expect(['0', '0px']).toContain(badge.style.borderRadius);
    });

    const detailsBtns = screen.getAllByRole('button', { name: /▼ View/i });
    expect(detailsBtns.length).toBeGreaterThan(0);
    detailsBtns.forEach((btn) => {
      expect(['0', '0px']).toContain(btn.style.borderRadius);
    });

    ['Edit', 'Delete', 'View Purchases', 'View Week', 'Yesterday', 'Last Week'].forEach((label) => {
      const buttons = screen.getAllByRole('button', { name: label });
      expect(buttons.length).toBeGreaterThan(0);
      buttons.forEach((btn) => {
        expect(['0', '0px']).toContain(btn.style.borderRadius);
      });
    });
    expect(['0', '0px']).toContain(within(filterBar).getByRole('button', { name: /This Week/i }).style.borderRadius);

    const dateInputs = container.querySelectorAll('input[type="date"]');
    expect(dateInputs).toHaveLength(2);
    dateInputs.forEach((input) => {
      expect(['0', '0px']).toContain(input.style.borderRadius);
    });

    // Open Record New Purchase modal and check expiry date inputs when enabled
    fireEvent.click(recordBtn);
    fireEvent.click(screen.getByRole('button', { name: /New Product/i }));
    const expiryCheckbox = document.querySelector('input[type="checkbox"]');
    fireEvent.click(expiryCheckbox);
    const allDateInputsAfterToggle = document.querySelectorAll('input[type="date"]');
    expect(allDateInputsAfterToggle).toHaveLength(4);
    allDateInputsAfterToggle.forEach((input) => {
      expect(['0', '0px']).toContain(input.style.borderRadius);
    });

    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const cssText = fs.readFileSync(path.resolve(currentDir, '../index.css'), 'utf8');
    expect(cssText).toMatch(/\.section-hero button\.purchases-record-btn\s*\{\s*border-radius:\s*0\s*!important;/);
  });

  test('renders mobile purchase cards with field separators matching sales cards and expandable details', () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const { container } = render(
      <PurchasesTab
        purchases={[
          {
            id: 601,
            supplier_id: 1,
            supplier: { id: 1, name: 'Acme Wholesale' },
            total_amount: 80000,
            purchase_date: todayIso,
            purchase_items: [
              { id: 11, product_id: 10, quantity: 4, cost_price: 20000, product: { id: 10, name: 'Foam Pillow' } },
            ],
          },
          {
            id: 602,
            supplier_id: null,
            supplier: null,
            total_amount: 30000,
            purchase_date: todayIso,
            purchase_items: [
              { id: 12, product_id: 11, quantity: 2, cost_price: 15000, product: { id: 11, name: 'Bed Sheet' } },
            ],
          },
        ]}
        loading={false}
        token="test-token"
        suppliers={[]}
        products={[]}
        categories={[]}
        toast={{ success: vi.fn(), error: vi.fn(), info: vi.fn() }}
        onPurchaseAdded={vi.fn()}
        onPurchaseUpdated={vi.fn()}
        onPurchaseDeleted={vi.fn()}
      />
    );

    expect(container.querySelector('.dt-desktop-table')).toBeTruthy();
    const mobileCards = container.querySelectorAll('.dt-mobile-cards .dt-card-row');
    expect(mobileCards).toHaveLength(2);

    mobileCards.forEach((card) => {
      expect(card.style.border).toBe('1px solid rgb(226, 232, 240)');
      const fields = card.querySelectorAll('.dt-card-field');
      expect(fields).toHaveLength(6);
      fields.forEach((field, index) => {
        if (index < fields.length - 1) {
          expect(field.style.borderBottom).toBe('1px solid rgb(226, 232, 240)');
        } else {
          expect(field.style.borderBottomStyle).toBe('none');
        }
      });
      const actionsRow = card.querySelector('.purchases-table-actions');
      expect(actionsRow).toBeTruthy();
      expect(actionsRow.style.flexWrap).toBe('nowrap');
      expect(actionsRow.querySelectorAll('button')).toHaveLength(2);
    });

    // Clicking View on the first mobile card expands item details inside that card
    const firstCardViewBtn = within(mobileCards[0]).getByRole('button', { name: /▼ View/i });
    fireEvent.click(firstCardViewBtn);
    expect(within(mobileCards[0]).getByTestId('purchase-card-items-601')).toBeInTheDocument();
    expect(within(mobileCards[0]).getByText('Foam Pillow')).toBeInTheDocument();

    // Quick Select Today also shows Day Purchases Results using mobile card layout
    fireEvent.click(screen.getAllByRole('button', { name: 'Today' })[0]);
    const dayCards = container.querySelectorAll('.dt-mobile-cards .dt-card-row');
    expect(dayCards).toHaveLength(4);
  });

  test('renders mobile-responsive purchases filter bar and query filter rows without horizontal overflow', () => {
    const { container } = render(
      <PurchasesTab
        purchases={[
          {
            id: 701,
            supplier_id: null,
            supplier: null,
            total_amount: 15000,
            purchase_date: '2026-11-28',
            purchase_items: [],
          },
        ]}
        loading={false}
        token="test-token"
        suppliers={[]}
        products={[]}
        categories={[]}
        toast={{ success: vi.fn(), error: vi.fn(), info: vi.fn() }}
        onPurchaseAdded={vi.fn()}
        onPurchaseUpdated={vi.fn()}
        onPurchaseDeleted={vi.fn()}
      />
    );

    const filterBar = screen.getByTestId('purchases-table-filter-bar');
    expect(filterBar).toHaveClass('purchases-table-filter-bar');
    expect(filterBar.style.maxWidth).toBe('100%');

    const queryGrid = container.querySelector('.purchases-query-filters-grid');
    expect(queryGrid).toBeTruthy();
    expect(queryGrid.style.gridTemplateColumns).toBe('repeat(auto-fit, minmax(min(100%, 340px), 1fr))');

    const queryCards = container.querySelectorAll('.purchases-query-card');
    expect(queryCards).toHaveLength(2);
    queryCards.forEach((card) => {
      expect(['0', '0px']).toContain(card.style.minWidth);
    });

    const dateRows = container.querySelectorAll('.purchases-date-filter-row');
    expect(dateRows).toHaveLength(2);
    dateRows.forEach((row) => {
      const dateInput = row.querySelector('input[type="date"]');
      expect(dateInput).toBeTruthy();
      expect(['0', '0px']).toContain(dateInput.style.minWidth);
    });

    const quickSelectRows = container.querySelectorAll('.purchases-quick-select');
    expect(quickSelectRows).toHaveLength(2);
    quickSelectRows.forEach((row) => {
      expect(row.style.flexWrap).toBe('wrap');
    });

    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const cssText = fs.readFileSync(path.resolve(currentDir, '../index.css'), 'utf8');
    expect(cssText).toMatch(/@media\s*\(max-width:\s*768px\)\s*\{[\s\S]*?\.purchases-query-filters-grid/);
    expect(cssText).toMatch(/@media\s*\(max-width:\s*640px\)\s*\{[\s\S]*?\.purchases-table-filter-bar[\s\S]*?\.purchases-date-filter-row/);
    expect(cssText).toMatch(/@media\s*\(max-width:\s*360px\)\s*\{[\s\S]*?\.purchases-table-filter-bar button/);
  });
});
