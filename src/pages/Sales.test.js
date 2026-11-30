import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, screen, within } from '@testing-library/react';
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
});
