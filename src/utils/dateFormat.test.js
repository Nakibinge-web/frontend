import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, test, expect } from 'vitest';
import {
  formatDate,
  formatTime,
  formatDateTime,
  formatDateRange,
  formatLongOrdinalDate,
  parseAppDate,
} from './dateFormat';
import DataTable from '../components/ui/DataTable';
import SaleReceipt from '../components/SaleReceipt';
import SubscriptionExpiredScreen from '../components/SubscriptionExpiredScreen';
import OverviewTab from '../pages/Overview';
import { PrintableInvoiceModal } from '../pages/Invoices';
import { PrintableQuotationModal } from '../pages/Quotations';

describe('dateFormat utilities (DD/MM/YY)', () => {
  test('formats ISO date-only strings as DD/MM/YY without timezone shift', () => {
    expect(formatDate('2026-04-12')).toBe('12/04/26');
    expect(formatDate('2026-12-04')).toBe('04/12/26');
    expect(formatDate('2025-01-09')).toBe('09/01/25');
  });

  test('formats Date objects and ISO datetimes as DD/MM/YY and DD/MM/YY HH:MM', () => {
    const localDt = new Date(2026, 2, 9, 14, 5, 30); // 9 Mar 2026, 14:05:30
    expect(formatDate(localDt)).toBe('09/03/26');
    expect(formatTime(localDt)).toBe('14:05');
    expect(formatTime(localDt, { seconds: true })).toBe('14:05:30');
    expect(formatDateTime(localDt)).toBe('09/03/26 14:05');
    expect(formatDateTime(localDt, '—', { seconds: true })).toBe('09/03/26 14:05:30');
  });

  test('preserves already formatted DD/MM/YY values and handles invalid inputs', () => {
    expect(formatDate('04/12/26')).toBe('04/12/26');
    expect(parseAppDate('04/12/26')?.getDate()).toBe(4);
    expect(parseAppDate('04/12/26')?.getMonth()).toBe(11);
    expect(formatDate(null)).toBe('—');
    expect(formatDate('')).toBe('—');
    expect(formatDate('not-a-date', 'N/A')).toBe('N/A');
  });

  test('formats date ranges as DD/MM/YY - DD/MM/YY', () => {
    expect(formatDateRange('2026-05-06', '2026-05-31')).toBe('06/05/26 - 31/05/26');
    expect(formatDateRange('2026-05-06', '2026-05-06')).toBe('06/05/26');
    expect(formatDateRange(null, null, 'N/A')).toBe('N/A');
  });

  test('formats ordinal long dates with full month name (e.g. 14th December 2026)', () => {
    expect(formatLongOrdinalDate('2026-12-14')).toBe('14th December 2026');
    expect(formatLongOrdinalDate('2026-01-01')).toBe('1st January 2026');
    expect(formatLongOrdinalDate('2026-03-02')).toBe('2nd March 2026');
    expect(formatLongOrdinalDate('2026-05-03')).toBe('3rd May 2026');
    expect(formatLongOrdinalDate('2026-11-11')).toBe('11th November 2026');
    expect(formatLongOrdinalDate('2026-11-12')).toBe('12th November 2026');
    expect(formatLongOrdinalDate('2026-11-13')).toBe('13th November 2026');
    expect(formatLongOrdinalDate('2026-07-21')).toBe('21st July 2026');
    expect(formatLongOrdinalDate('2026-07-22')).toBe('22nd July 2026');
    expect(formatLongOrdinalDate('2026-07-23')).toBe('23rd July 2026');
    expect(formatLongOrdinalDate('2026-08-31')).toBe('31st August 2026');
    expect(formatLongOrdinalDate(null)).toBe('—');
  });
});

describe('DD/MM/YY date rendering across UI components', () => {
  test('DataTable renders date columns in DD/MM/YY format', () => {
    render(
      <DataTable
        columns={[{ key: 'sale_date', title: 'Date', type: 'date' }]}
        data={[{ id: 1, sale_date: '2026-03-09' }]}
        loading={false}
      />
    );
    const matches = screen.getAllByText('09/03/26');
    expect(matches.length).toBeGreaterThanOrEqual(2);
  });

  test('SaleReceipt renders sale date in DD/MM/YY format', () => {
    render(
      <SaleReceipt
        sale={{
          id: 42,
          sale_date: '2026-08-15',
          created_at: new Date(2026, 7, 15, 10, 30).toISOString(),
          payment_method: 'cash',
          total_amount: 15000,
          items: [{ name: 'Sugar', quantity: 1, price: 15000 }],
        }}
        user={{ name: 'Cashier', tenant: { name: 'Demo Shop' } }}
      />
    );
    expect(screen.getByText(/15\/08\/26/)).toBeInTheDocument();
  });

  test('PrintableInvoiceModal renders invoice date and due date in DD/MM/YY format', () => {
    render(
      <PrintableInvoiceModal
        invoice={{
          id: 5,
          invoice_number: 'INV/26/0005',
          invoice_date: '2026-03-09',
          due_date: '2026-03-24',
          total_amount: 50000,
          items: [{ name: 'Item A', quantity: 2, price: 25000, subtotal: 50000 }],
        }}
        user={{ name: 'Owner', tenant: { name: 'Demo Shop' } }}
        onClose={() => {}}
      />
    );
    expect(screen.getByText('09/03/26')).toBeInTheDocument();
    expect(screen.getByText('24/03/26')).toBeInTheDocument();
  });

  test('PrintableQuotationModal renders quotation date and valid until date in DD/MM/YY format', () => {
    render(
      <PrintableQuotationModal
        quotation={{
          id: 8,
          quotation_number: 'QT/26/0008',
          quotation_date: '2026-04-07',
          valid_until: '2026-04-21',
          total_amount: 30000,
          items: [{ description: 'Item B', quantity: 1, price: 30000, subtotal: 30000 }],
        }}
        user={{ name: 'Owner', tenant: { name: 'Demo Shop' } }}
        onClose={() => {}}
      />
    );
    expect(screen.getByText('07/04/26')).toBeInTheDocument();
    expect(screen.getByText('21/04/26')).toBeInTheDocument();
  });

  test('SubscriptionExpiredScreen renders expiry date in DD/MM/YY format', () => {
    render(
      <SubscriptionExpiredScreen
        user={{
          name: 'Owner',
          roles: [{ name: 'owner' }],
          tenant: { name: 'Demo Shop', subscription_expires_at: '2026-11-19' },
        }}
        blockedInfo={{
          is_owner: true,
          subscription: { plan: 'business', expires_at: '2026-11-19' },
        }}
        onLogout={() => {}}
      />
    );
    expect(screen.getByText(/19\/11\/26/)).toBeInTheDocument();
  });

  test('OverviewTab displays long ordinal today date, removes Active badges, and uses flat corners on Healthy and Payment badges', () => {
    const expectedToday = formatLongOrdinalDate(new Date());
    render(
      <OverviewTab
        data={{
          stats: { totalProducts: 10, totalSales: 50000, totalPurchases: 20000, lowStockCount: 0 },
          sales: [{ id: 1, sale_date: '2026-07-03', total_amount: 50000, payment_method: 'mobile_money', user: { name: 'Jane' } }],
          purchases: [],
          products: [],
          lowStock: [],
        }}
        loading={false}
        onNavigate={() => {}}
        onAddProduct={() => {}}
        user={{ name: 'Jane', tenant: { name: 'Demo Shop' } }}
      />
    );
    const dateEl = screen.getByTestId('overview-date');
    expect(dateEl).toHaveTextContent(expectedToday);
    expect(dateEl.style.textTransform).not.toBe('uppercase');
    expect(screen.getAllByText('03/07/26').length).toBeGreaterThanOrEqual(1);

    // No 'Active' badge on Total Products, Total Sales, or Total Purchases cards
    expect(screen.queryByText(/^Active$/i)).not.toBeInTheDocument();

    // Low Stock Alerts 'Healthy' badge has flat corners
    const healthyBadge = screen.getByTestId('kpi-status-badge');
    expect(healthyBadge).toHaveTextContent('Healthy');
    expect(['0', '0px']).toContain(healthyBadge.style.borderRadius);

    // Recent Sales table Payment column badges have flat corners
    const paymentBadges = screen.getAllByTestId('overview-payment-badge');
    expect(paymentBadges.length).toBeGreaterThanOrEqual(1);
    paymentBadges.forEach((badge) => {
      expect(['0', '0px']).toContain(badge.style.borderRadius);
    });
  });
});
