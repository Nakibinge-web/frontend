import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import POSTab from './POS';

const sampleProducts = [
  { id: 10, name: 'Iphone 15 pro', sku: 'IP15P', price: 2300000, stock: 5, category_id: 1 },
  { id: 11, name: 'USB-C Cable', sku: 'USBC', price: 25000, stock: 12, category_id: 1 },
];

describe('POS product card click grey overlay feedback', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test('shows grey overlay for 1s on product card click then fades out smoothly', () => {
    render(
      <POSTab
        products={sampleProducts}
        categories={[{ id: 1, name: 'Phones' }]}
        customers={[]}
        token="test-token"
        user={{ id: 1, name: 'Cashier', tenant: { name: 'NK phones' } }}
      />
    );

    const cardBtn = screen.getByRole('button', { name: /Iphone 15 pro/i });
    expect(screen.queryByTestId('pos-card-click-overlay-10')).toBeNull();

    // Click product card -> grey overlay appears immediately
    fireEvent.click(cardBtn);
    const overlay = screen.getByTestId('pos-card-click-overlay-10');
    expect(overlay).toHaveAttribute('data-state', 'visible');
    expect(overlay.style.opacity).toBe('1');
    expect(overlay.style.transition).toContain('opacity');
    expect(overlay.style.backgroundColor).toBe('rgba(100, 116, 139, 0.42)');

    // Still visible before 1s elapses
    act(() => {
      vi.advanceTimersByTime(999);
    });
    expect(screen.getByTestId('pos-card-click-overlay-10')).toHaveAttribute('data-state', 'visible');

    // At 1s -> transitions smoothly to opacity 0
    act(() => {
      vi.advanceTimersByTime(1);
    });
    const fadingOverlay = screen.getByTestId('pos-card-click-overlay-10');
    expect(fadingOverlay).toHaveAttribute('data-state', 'fading');
    expect(fadingOverlay.style.opacity).toBe('0');

    // After smooth fade-out completes -> removed cleanly
    act(() => {
      vi.advanceTimersByTime(350);
    });
    expect(screen.queryByTestId('pos-card-click-overlay-10')).toBeNull();
  });

  test('rapidly clicking the same product resets the 1s timer cleanly', () => {
    render(
      <POSTab
        products={sampleProducts}
        categories={[{ id: 1, name: 'Phones' }]}
        customers={[]}
        token="test-token"
        user={{ id: 1, name: 'Cashier', tenant: { name: 'NK phones' } }}
      />
    );

    const cardBtn = screen.getByRole('button', { name: /Iphone 15 pro/i });
    fireEvent.click(cardBtn);

    // 700ms later, click again -> should reset timer for another full 1s
    act(() => {
      vi.advanceTimersByTime(700);
    });
    fireEvent.click(cardBtn);

    // 500ms after second click (1200ms after first) -> must STILL be visible
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByTestId('pos-card-click-overlay-10')).toHaveAttribute('data-state', 'visible');

    // Remaining 500ms -> starts fading smoothly
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByTestId('pos-card-click-overlay-10')).toHaveAttribute('data-state', 'fading');
  });
});
