import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import SalesTab from './Sales';

function expectFlatCorners(element) {
  expect(element).toBeTruthy();
  expect(['0', '0px']).toContain(element.style.borderRadius);
}

describe('SalesTab New Sale button and filters flat corners', () => {
  test('renders New Sale button and sales table / query filter controls with flat corners', () => {
    const { container } = render(
      <SalesTab
        sales={[
          {
            id: 101,
            sale_date: new Date().toISOString(),
            created_at: new Date().toISOString(),
            total_amount: 25000,
            payment_method: 'cash',
            user: { name: 'Jane Doe' },
          },
        ]}
        loading={false}
        onNewSale={vi.fn()}
        token="tok"
        user={{ id: 1, role: 'owner' }}
        canCreate={true}
        canEdit={true}
        canDelete={true}
      />
    );

    const newSaleBtn = screen.getByRole('button', { name: /\+\s*New Sale/i });
    expectFlatCorners(newSaleBtn);
    expect(newSaleBtn).toHaveClass('sales-new-sale-btn');

    const filterBar = screen.getByTestId('sales-table-filter-bar');
    expectFlatCorners(filterBar);
    const filterButtons = within(filterBar).getAllByRole('button');
    expect(filterButtons).toHaveLength(4);
    filterButtons.forEach((btn) => expectFlatCorners(btn));

    const dateInputs = container.querySelectorAll('input[type="date"]');
    expect(dateInputs).toHaveLength(2);
    dateInputs.forEach((input) => expectFlatCorners(input));

    ['View Sales', 'View Week', 'Today', 'Yesterday', 'Last Week'].forEach((label) => {
      const btn = screen.getByRole('button', { name: label });
      expectFlatCorners(btn);
    });
    expectFlatCorners(within(filterBar).getByRole('button', { name: /This Week/i }));

    const paymentBadges = screen.getAllByTestId('sales-table-payment-method');
    expect(paymentBadges.length).toBeGreaterThan(0);
    paymentBadges.forEach((badge) => expectFlatCorners(badge));

    ['View sale details', 'Generate & View Invoice', 'Edit sale', 'Delete sale'].forEach((title) => {
      const actionButtons = screen.getAllByTitle(title);
      expect(actionButtons.length).toBeGreaterThan(0);
      actionButtons.forEach((btn) => expectFlatCorners(btn));
    });

    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const cssText = fs.readFileSync(path.resolve(currentDir, '../index.css'), 'utf8');
    expect(cssText).toMatch(/\.section-hero button\.sales-new-sale-btn\s*\{\s*border-radius:\s*0\s*!important;/);
  });

  test('renders horizontal line separators between fields inside mobile sales cards', () => {
    const { container } = render(
      <SalesTab
        sales={[
          {
            id: 101,
            sale_date: new Date().toISOString(),
            created_at: new Date().toISOString(),
            total_amount: 25000,
            payment_method: 'cash',
            user: { name: 'Jane Doe' },
          },
          {
            id: 102,
            sale_date: new Date().toISOString(),
            created_at: new Date().toISOString(),
            total_amount: 42000,
            payment_method: 'mobile_money',
            user: { name: 'John Smith' },
          },
        ]}
        loading={false}
        onNewSale={vi.fn()}
        token="tok"
        user={{ id: 1, role: 'owner' }}
        canCreate={true}
        canEdit={true}
        canDelete={true}
      />
    );

    const mobileCards = container.querySelectorAll('.dt-mobile-cards .dt-card-row');
    expect(mobileCards).toHaveLength(2);

    mobileCards.forEach((card) => {
      expect(card.style.border).toBe('1px solid rgb(226, 232, 240)');
      const fields = card.querySelectorAll('.dt-card-field');
      expect(fields).toHaveLength(7);
      fields.forEach((field, index) => {
        if (index < fields.length - 1) {
          expect(field.style.borderBottom).toBe('1px solid rgb(226, 232, 240)');
        } else {
          expect(field.style.borderBottomStyle).toBe('none');
        }
      });
      const actionsRow = card.querySelector('.sales-table-actions');
      expect(actionsRow).toBeTruthy();
      expect(actionsRow.style.flexWrap).toBe('nowrap');
      expect(actionsRow.querySelectorAll('button')).toHaveLength(4);
    });

    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const cssText = fs.readFileSync(path.resolve(currentDir, '../index.css'), 'utf8');
    expect(cssText).toMatch(/\.dt-card-row \.sales-table-actions\s*\{[^}]*flex-wrap:\s*nowrap\s*!important;/);
    expect(cssText).toMatch(/@media\s*\(max-width:\s*400px\)\s*\{[\s\S]*?\.dt-card-row \.sales-table-actions button/);
  });

  test('renders mobile-responsive sales filter bar and query filter rows without horizontal overflow', () => {
    const { container } = render(
      <SalesTab
        sales={[
          {
            id: 201,
            sale_date: '2026-11-28',
            created_at: '2026-11-28T10:00:00Z',
            total_amount: 15000,
            payment_method: 'cash',
            user: { name: 'Jane Doe' },
          },
        ]}
        loading={false}
        onNewSale={vi.fn()}
        token="tok"
        user={{ id: 1, role: 'owner' }}
        canCreate={true}
      />
    );

    const filterBar = screen.getByTestId('sales-table-filter-bar');
    expect(filterBar).toHaveClass('sales-table-filter-bar');
    expect(filterBar.style.maxWidth).toBe('100%');

    const queryGrid = container.querySelector('.sales-query-filters-grid');
    expect(queryGrid).toBeTruthy();
    expect(queryGrid.style.gridTemplateColumns).toBe('repeat(auto-fit, minmax(min(100%, 340px), 1fr))');

    const queryCards = container.querySelectorAll('.sales-query-card');
    expect(queryCards).toHaveLength(2);
    queryCards.forEach((card) => {
      expect(['0', '0px']).toContain(card.style.minWidth);
    });

    const dateRows = container.querySelectorAll('.sales-date-filter-row');
    expect(dateRows).toHaveLength(2);
    dateRows.forEach((row) => {
      const dateInput = row.querySelector('input[type="date"]');
      expect(dateInput).toBeTruthy();
      expect(['0', '0px']).toContain(dateInput.style.minWidth);
    });

    const quickSelectRows = container.querySelectorAll('.sales-quick-select');
    expect(quickSelectRows).toHaveLength(2);
    quickSelectRows.forEach((row) => {
      expect(row.style.flexWrap).toBe('wrap');
    });

    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const cssText = fs.readFileSync(path.resolve(currentDir, '../index.css'), 'utf8');
    expect(cssText).toMatch(/@media\s*\(max-width:\s*768px\)\s*\{[\s\S]*?\.sales-query-filters-grid/);
    expect(cssText).toMatch(/@media\s*\(max-width:\s*640px\)\s*\{[\s\S]*?\.sales-table-filter-bar[\s\S]*?\.sales-date-filter-row/);
    expect(cssText).toMatch(/@media\s*\(max-width:\s*360px\)\s*\{[\s\S]*?\.sales-table-filter-bar button/);
  });

  test('toggles Items column dropdown to show sold product details (name, SKU, category, qty, unit price, subtotal)', () => {
    const { container } = render(
      <SalesTab
        sales={[
          {
            id: 305,
            sale_date: '2026-12-04',
            created_at: '2026-12-04T11:30:00Z',
            total_amount: 65000,
            payment_method: 'mobile_money',
            user: { name: 'Jane Doe' },
            sale_items: [
              {
                id: 1,
                product_id: 11,
                quantity: 2,
                price: 25000,
                subtotal: 50000,
                product: {
                  id: 11,
                  name: 'Arabica Coffee 1kg',
                  sku: 'COF-100',
                  unit: 'bag',
                  category: { id: 3, name: 'Beverages' },
                },
              },
              {
                id: 2,
                product_id: 12,
                quantity: 3,
                price: 5000,
                subtotal: 15000,
                product: {
                  id: 12,
                  name: 'Sugar Pack',
                  sku: 'SUG-050',
                  unit: 'pkt',
                  category: { id: 4, name: 'Groceries' },
                },
              },
            ],
          },
          {
            id: 306,
            sale_date: '2026-12-04',
            created_at: '2026-12-04T11:45:00Z',
            total_amount: 10000,
            payment_method: 'cash',
            user: { name: 'Jane Doe' },
            sale_items: [
              {
                id: 3,
                product_id: 13,
                quantity: 1,
                price: 10000,
                subtotal: 10000,
                product: { id: 13, name: 'Green Tea', sku: 'TEA-01', unit: 'box' },
              },
            ],
          },
        ]}
        loading={false}
        onNewSale={vi.fn()}
        token="tok"
        user={{ id: 1, role: 'owner' }}
        canCreate={true}
      />
    );

    const desktopTable = container.querySelector('.dt-desktop-table');
    const toggleBtn = within(desktopTable).getByTestId('sales-items-toggle-305');
    const itemsCell = toggleBtn.closest('td');
    const saleRow = toggleBtn.closest('tr');
    expectFlatCorners(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    expect(toggleBtn.textContent.trim()).toBe('2 items');
    expect(toggleBtn.textContent).not.toContain('qty');
    expect(within(desktopTable).queryByTestId('sales-items-dropdown-305')).toBeNull();

    const singleToggleBtn = within(desktopTable).getByTestId('sales-items-toggle-306');
    expect(singleToggleBtn.textContent.trim()).toBe('1 item');
    expect(singleToggleBtn.textContent).not.toContain('qty');

    // Open dropdown -> renders full-width row directly below the sale row (not inside the Items cell)
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    expect(within(itemsCell).queryByTestId('sales-items-dropdown-305')).toBeNull();

    const expandedRow = saleRow.nextElementSibling;
    expect(expandedRow).toBeTruthy();
    expect(expandedRow).toHaveClass('dt-expanded-row');
    const expandedTd = expandedRow.querySelector('td');
    expect(expandedTd).toHaveAttribute('colspan', '7');

    const dropdown = within(expandedTd).getByTestId('sales-items-dropdown-305');
    expectFlatCorners(dropdown);
    expect(dropdown.textContent).toContain('Products Sold');
    expect(dropdown.textContent).toContain('5 units');
    expect(dropdown.textContent).toContain('Arabica Coffee 1kg');
    expect(dropdown.textContent).toContain('SKU: COF-100');
    expect(dropdown.textContent).toContain('Beverages');
    expect(dropdown.textContent).toContain('2 bag');
    expect(dropdown.textContent).toContain('UGX 25,000');
    expect(dropdown.textContent).toContain('UGX 50,000');
    expect(dropdown.textContent).toContain('Sugar Pack');
    expect(dropdown.textContent).toContain('SKU: SUG-050');
    expect(dropdown.textContent).toContain('Groceries');
    expect(dropdown.textContent).toContain('3 pkt');
    expect(dropdown.textContent).toContain('UGX 15,000');
    expect(dropdown.textContent).toContain('UGX 65,000');

    // Mobile card also renders expanded details below its 7 fields
    const mobileCard = container.querySelector('.dt-mobile-cards .dt-card-row');
    expect(mobileCard.querySelectorAll('.dt-card-field')).toHaveLength(7);
    expect(within(mobileCard).getByTestId('sales-items-dropdown-305')).toBeTruthy();

    // Close dropdown on second click
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    expect(within(desktopTable).queryByTestId('sales-items-dropdown-305')).toBeNull();
  });
});
