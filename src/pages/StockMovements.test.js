import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { vi } from 'vitest';
import StockMovementsTab from './StockMovements';

function expectFlatCorners(element) {
  expect(element).toBeTruthy();
  expect(['0', '0px']).toContain(element.style.borderRadius);
}

describe('StockMovementsTab table columns', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('renders Date, Product, Type, Quantity, and Source columns without Reference column', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: [
          {
            id: 1,
            product_id: 10,
            product: { id: 10, name: 'Galaxy A54' },
            type: 'IN',
            quantity: 5,
            reference_id: 9876,
            reference_type: 'purchase',
            date: '2026-11-16T00:00:00.000Z',
          },
        ],
      }),
    });

    const { container } = render(
      <StockMovementsTab token="test-token" products={[{ id: 10, name: 'Galaxy A54', stock: 15 }]} />
    );

    await waitFor(() => {
      expect(container.querySelector('table tbody')).not.toBeNull();
    });

    const headers = Array.from(container.querySelectorAll('table thead th')).map((th) => th.textContent);
    expect(headers).toEqual(['Date', 'Product', 'Type', 'Quantity', 'Source']);
    expect(headers).not.toContain('Reference');

    const cells = container.querySelectorAll('table tbody tr:first-child td');
    expect(cells).toHaveLength(5);
    expect(container.querySelector('table tbody').textContent).not.toContain('#9876');
  });

  test('renders filters, Type/Source badges, all form inputs, Apply Adjustment button with flat corners and mobile filter CSS', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: [
          {
            id: 2,
            product_id: 10,
            product: { id: 10, name: 'Galaxy A54' },
            type: 'IN',
            quantity: 5,
            reference_type: 'purchase',
            date: '2026-11-16T00:00:00.000Z',
          },
        ],
      }),
    });

    const { container } = render(
      <StockMovementsTab token="test-token" products={[{ id: 10, name: 'Galaxy A54', stock: 15 }]} />
    );

    await waitFor(() => {
      expect(container.querySelector('table tbody')).not.toBeNull();
    });

    const filtersBar = container.querySelector('.stock-movements-filters');
    expect(filtersBar).toBeTruthy();
    const searchInput = within(filtersBar).getByPlaceholderText(/Search by product/i);
    expectFlatCorners(searchInput);
    const filterSelects = within(filtersBar).getAllByRole('combobox');
    expect(filterSelects).toHaveLength(2);
    filterSelects.forEach((select) => {
      expectFlatCorners(select);
      expect(['0', '0px']).toContain(select.style.minWidth);
    });

    // Trigger active filter so Clear button renders and verify its flat corners
    fireEvent.change(searchInput, { target: { value: 'Galaxy' } });
    const clearBtn = within(filtersBar).getByRole('button', { name: /Clear/i });
    expectFlatCorners(clearBtn);

    const typeBadges = screen.getAllByTestId('stock-movement-type-badge');
    const sourceBadges = screen.getAllByTestId('stock-movement-source-badge');
    expect(typeBadges.length).toBeGreaterThan(0);
    expect(sourceBadges.length).toBeGreaterThan(0);
    typeBadges.forEach((badge) => expectFlatCorners(badge));
    sourceBadges.forEach((badge) => expectFlatCorners(badge));

    const form = container.querySelector('form');
    expect(form).toBeTruthy();
    form.querySelectorAll('input, select').forEach((field) => {
      expectFlatCorners(field);
    });

    const adjTypesContainer = form.querySelector('.stock-adjustment-types');
    expect(adjTypesContainer).toBeTruthy();
    expect(adjTypesContainer.style.flexWrap).toBe('nowrap');

    ['Stock In', 'Stock Out', 'Set Level'].forEach((label) => {
      const btn = within(adjTypesContainer).getByRole('button', { name: new RegExp(label, 'i') });
      expectFlatCorners(btn);
      expect(btn.style.whiteSpace).toBe('nowrap');
    });

    const applyBtn = screen.getByRole('button', { name: /Apply Adjustment/i });
    expectFlatCorners(applyBtn);

    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const cssText = fs.readFileSync(path.resolve(currentDir, '../index.css'), 'utf8');
    expect(cssText).toMatch(/@media\s*\(max-width:\s*768px\)\s*\{[\s\S]*?\.stock-movements-filters/);
    expect(cssText).toMatch(/@media\s*\(max-width:\s*480px\)\s*\{[\s\S]*?\.stock-movements-filters/);
    expect(cssText).toMatch(/@media\s*\(max-width:\s*640px\)\s*\{[\s\S]*?\.stock-adjustment-types\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
    expect(cssText).toMatch(/@media\s*\(max-width:\s*380px\)\s*\{[\s\S]*?\.stock-adjustment-types button/);
  });
});
