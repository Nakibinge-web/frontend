import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Settings from './Settings';
import OverviewTab from './Overview';
import Dashboard from './Dashboard';
import POSTab from './POS';
import SalesTab from './Sales';
import PurchasesTab from './Purchases';
import ProductsTab from './Products';
import QuotationsTab from './Quotations';
import AiTab from './Ai';
import styles from '../styles/dashboardStyles';
import { theme } from '../styles/theme';
import {
  THEME_STORAGE_KEY,
  applyThemeMode,
  getStoredThemeMode,
  initThemeMode,
} from '../utils/themeMode';

function readIndexCss() {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  return fs.readFileSync(path.resolve(dir, '../index.css'), 'utf8');
}

describe('Overall Poppins typography, Nunito Sans sidebar, and System Settings dark mode', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.classList.remove('dark-mode');
    document.body.removeAttribute('data-theme');
    document.body.classList.remove('dark-mode');
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, data: {} }),
    });
  });

  test('uses Poppins font for overall application text while keeping sidebar in Nunito Sans', () => {
    const cssText = readIndexCss();

    expect(cssText).toMatch(/body\s*\{[^}]*font-family:\s*'Poppins'/s);
    expect(cssText).toMatch(/\.dash-main\s+\*:not\(i\):not\(\[class\*="fa-"\]\)\s*\{[^}]*font-family:\s*'Poppins'/s);
    expect(cssText).toMatch(/\.dash-sidebar\s*\{[^}]*font-family:\s*'Nunito Sans'/s);
    expect(cssText).toMatch(/\.dash-sidebar\s+button,[\s\S]*?font-family:\s*'Nunito Sans', sans-serif !important;/);

    expect(theme.typography.fontFamily).toContain('Poppins');
    expect(styles.sidebar.fontFamily).toContain('Nunito Sans');
    expect(styles.menuItem.fontFamily).toContain('Nunito Sans');
    expect(styles.menuLabel.fontFamily).toContain('Nunito Sans');

    const { container } = render(
      <OverviewTab
        data={{
          sales: [{ id: 1, sale_date: new Date().toISOString(), total_amount: 120000, payment_method: 'cash', user: { name: 'Cashier' } }],
          lowStock: [],
          stats: { totalProducts: 5, totalSales: 120000, totalPurchases: 40000, lowStockCount: 0 },
        }}
        loading={false}
        onNavigate={vi.fn()}
        onAddProduct={vi.fn()}
        user={{ id: 1, name: 'Owner', tenant: { name: 'Shop' } }}
      />
    );

    const kpiValues = container.querySelectorAll('.dash-kpi-value');
    expect(kpiValues.length).toBeGreaterThan(0);
    kpiValues.forEach((el) => {
      expect(el.style.fontFamily).toContain('Poppins');
    });
  });

  test('System Settings hero contains a Font Awesome dark/light mode toggle next to the guide buttons and persists theme', async () => {
    const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };
    const user = {
      id: 1,
      tenant_id: 1,
      name: 'Owner',
      roles: [{ name: 'owner', permissions: [] }],
      tenant: { id: 1, name: 'Demo Shop', subscription_plan: 'business_max', subscription_status: 'active' },
    };

    render(<Settings token="t" user={user} toast={toast} />);

    const toggleBtn = await screen.findByTestId('theme-mode-toggle-btn');
    const hero = document.querySelector('.settings-hub-hero');
    expect(hero).toBeInTheDocument();

    const desktopGuideBtn = screen.getByTestId('module-guide-desktop-btn-settings');
    expect(hero).toContainElement(desktopGuideBtn);
    expect(hero).toContainElement(toggleBtn);

    // Initially light mode -> moon icon
    expect(toggleBtn.querySelector('i.fa-solid.fa-moon')).toBeInTheDocument();
    expect(toggleBtn.textContent).toContain('Dark Mode');

    // Toggle to dark mode
    fireEvent.click(toggleBtn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(toggleBtn.querySelector('i.fa-solid.fa-sun')).toBeInTheDocument();
    expect(toggleBtn.textContent).toContain('Light Mode');

    // Persists across reload via initThemeMode()
    document.documentElement.removeAttribute('data-theme');
    expect(getStoredThemeMode()).toBe('dark');
    expect(initThemeMode()).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    // Toggle back to light mode
    fireEvent.click(toggleBtn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(toggleBtn.querySelector('i.fa-solid.fa-moon')).toBeInTheDocument();
  });

  test('dark mode sidebar defines navy blue background, white text, and burgundy active & hover styles', async () => {
    const cssText = readIndexCss();

    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-sidebar\s*\{[^}]*background-color:\s*#0B1F3A\s*!important;[^}]*color:\s*#ffffff\s*!important;/s);
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-sidebar-item\s*\{[^}]*color:\s*#ffffff\s*!important;/s);
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-sidebar-item\.is-active\s*\{[^}]*background-color:\s*#800020\s*!important;[^}]*color:\s*#ffffff\s*!important;/s);
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-sidebar-item:hover:not\(\.is-locked\)\s*\{[^}]*background-color:\s*#800020\s*!important;[^}]*color:\s*#ffffff\s*!important;/s);
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-sidebar-active-indicator\s*\{[^}]*background-color:\s*#9B1B30\s*!important;/s);

    applyThemeMode('dark');
    render(
      <Dashboard
        user={{
          id: 1,
          tenant_id: 1,
          name: 'Owner',
          roles: [{ name: 'owner', permissions: [] }],
          tenant: {
            id: 1,
            name: 'Demo Shop',
            subscription_plan: 'business_max',
            subscription_status: 'active',
            subscription_expires_at: '2099-01-01T00:00:00.000Z',
          },
        }}
        token="test-token"
        onLogout={vi.fn()}
        onUserUpdate={vi.fn()}
      />
    );

    const overviewItem = await screen.findByTestId('sidebar-item-overview');
    expect(overviewItem.classList.contains('dash-sidebar-item')).toBe(true);
    expect(overviewItem.classList.contains('is-active')).toBe(true);
    expect(overviewItem.querySelector('.dash-sidebar-active-indicator')).toBeInTheDocument();
  });

  test('dark mode fixes shop name white color, Overview Healthy/Payment navy text, POS customer card visibility, and Sales/Purchases navy text', () => {
    const cssText = readIndexCss();

    // 1. Shop name in white (#ffffff !important)
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.header-brand-name[\s\S]*?color:\s*#ffffff\s*!important;/);

    // 2. Overview Low Stock Alerts 'Healthy' badge -> navy blue (#0B1F3A !important)
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-kpi-card\s+span\.kpi-healthy-badge[\s\S]*?color:\s*#0B1F3A\s*!important;/);

    // 3. Overview Recent Sales Payment column -> navy blue (#0B1F3A !important)
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-main\s+\.overview-payment-badge[\s\S]*?color:\s*#0B1F3A\s*!important;/);

    // 4. POS customer selection section -> dark surface with white labels (not white bg)
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-main\s+\.pos-customer-card\s*\{[^}]*background:\s*#102038\s*!important;/s);
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-main\s+\.pos-customer-option\s*\{[^}]*background:\s*#142642\s*!important;[^}]*color:\s*#ffffff\s*!important;/s);

    // 5. Sales History Items column + Specific Day/Week buttons -> navy blue (#0B1F3A !important)
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-main\s+\.sales-items-toggle-btn\s*\{[^}]*color:\s*#0B1F3A\s*!important;/s);
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-main\s+\.sales-query-card\s+button\.sales-query-action-btn[\s\S]*?color:\s*#0B1F3A\s*!important;/);

    // 6. Purchases Specific Day/Week buttons + Supplier & Details columns -> navy blue (#0B1F3A !important)
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-main\s+\.purchases-query-card\s+button\.purchases-query-action-btn[\s\S]*?color:\s*#0B1F3A\s*!important;/);
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-main\s+\.purchases-supplier-badge[\s\S]*?color:\s*#0B1F3A\s*!important;/);
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-main\s+button\.purchases-details-btn\s*\{[^}]*color:\s*#0B1F3A\s*!important;/s);

    applyThemeMode('dark');

    // Verify Overview DOM classes
    const overviewView = render(
      <OverviewTab
        data={{
          sales: [{ id: 1, sale_date: new Date().toISOString(), total_amount: 50000, payment_method: 'cash', user: { name: 'Ali' } }],
          lowStock: [],
          stats: { totalProducts: 10, totalSales: 50000, totalPurchases: 10000, lowStockCount: 0 },
        }}
        loading={false}
        onNavigate={vi.fn()}
        onAddProduct={vi.fn()}
        user={{ id: 1, name: 'Owner', tenant: { name: 'Nakibinge Car Shop' } }}
      />
    );
    expect(overviewView.container.querySelector('.kpi-healthy-badge')).toBeInTheDocument();
    expect(overviewView.container.querySelector('.overview-payment-badge')).toBeInTheDocument();
    overviewView.unmount();

    // Verify POS Customer Card DOM classes
    const posView = render(
      <POSTab
        products={[]}
        categories={[]}
        customers={[]}
        token="tok"
        user={{ id: 1, tenant_id: 1, name: 'Owner', tenant: { name: 'Nakibinge Car Shop' } }}
        onSaleCompleted={vi.fn()}
      />
    );
    expect(posView.getByTestId('pos-customer-card')).toHaveClass('pos-customer-card');
    expect(posView.getByTestId('pos-customer-option-walk_in')).toHaveClass('pos-customer-option', 'is-selected');
    expect(posView.getByTestId('pos-customer-option-existing')).toHaveClass('pos-customer-option');
    expect(posView.getByTestId('pos-cart-title')).toHaveClass('pos-cart-title');
    expect(posView.getByTestId('pos-cart-title').style.color).toBe('rgb(11, 31, 58)');
    expect(posView.getByTestId('pos-cart-subtotal-label')).toHaveClass('pos-cart-navy-text');
    expect(posView.getByTestId('pos-cart-discount-label')).toHaveClass('pos-cart-navy-text');
    expect(posView.getByTestId('pos-cart-tax-label')).toHaveClass('pos-cart-navy-text');
    expect(posView.getByTestId('pos-cart-total-label')).toHaveClass('pos-cart-navy-text');
    expect(posView.getByTestId('pos-cart-payment-label')).toHaveClass('pos-cart-navy-text');
    expect(posView.getByTestId('pos-cart-notes-label')).toHaveClass('pos-cart-navy-text');
    expect(posView.getByTestId('pos-cash-heading')).toHaveClass('pos-cash-heading');
    expect(posView.getByTestId('pos-cash-amount-label')).toHaveClass('pos-cash-amount-label');
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-main\s+\.pos-cart-title,[\s\S]*?color:\s*#0B1F3A\s*!important;/);
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-main\s+div\.pos-cash-panel\s+\.pos-cash-heading,[\s\S]*?color:\s*#ffffff\s*!important;/);
    posView.unmount();

    // Verify Sales History DOM classes
    const salesView = render(
      <SalesTab
        sales={[{ id: 7, sale_date: '2026-12-27', total_amount: 45000, payment_method: 'cash', sale_items: [{ id: 1, product_id: 2, quantity: 1, price: 45000 }] }]}
        loading={false}
        onNewSale={vi.fn()}
        token="tok"
        user={{ id: 1, tenant_id: 1, tenant: { name: 'Nakibinge Car Shop' } }}
      />
    );
    expect(salesView.container.querySelector('.sales-items-toggle-btn')).toBeInTheDocument();
    expect(salesView.getByTestId('sales-view-day-btn')).toHaveClass('sales-query-action-btn');
    expect(salesView.getByTestId('sales-view-week-btn')).toHaveClass('sales-query-action-btn');
    expect(salesView.container.querySelectorAll('.sales-query-quick-btn').length).toBe(4);
    salesView.unmount();

    // Verify Purchases DOM classes
    const purchasesView = render(
      <PurchasesTab
        purchases={[{ id: 9, purchase_date: '2026-12-27', total_amount: 80000, supplier: { name: 'Kampala Motors' }, purchase_items: [{ product_id: 1, quantity: 2, cost_price: 40000 }] }]}
        loading={false}
        token="tok"
        suppliers={[]}
        products={[]}
        categories={[]}
        toast={{ success: vi.fn(), error: vi.fn() }}
      />
    );
    expect(purchasesView.container.querySelector('.purchases-supplier-badge')).toBeInTheDocument();
    expect(purchasesView.container.querySelector('.purchases-details-btn')).toBeInTheDocument();
    expect(purchasesView.getByTestId('purchases-view-day-btn')).toHaveClass('purchases-query-action-btn');
    expect(purchasesView.getByTestId('purchases-view-week-btn')).toHaveClass('purchases-query-action-btn');
    expect(purchasesView.container.querySelectorAll('.purchases-query-quick-btn').length).toBe(4);
    purchasesView.unmount();

    // Verify Products table Category column navy blue in dark mode
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-main\s+\.product-category-badge[\s\S]*?color:\s*#0B1F3A\s*!important;/);
    const productsView = render(
      <ProductsTab
        products={[{ id: 1, name: 'Brake Pad', sku: 'BP-1', stock: 10, reorder_level: 2, price: 40000, category: { id: 1, name: 'Spare Parts' } }]}
        categories={[{ id: 1, name: 'Spare Parts' }]}
        suppliers={[]}
        loading={false}
        token="tok"
        user={{ id: 1, tenant_id: 1 }}
        onAddProduct={vi.fn()}
        onProductDeleted={vi.fn()}
        onProductUpdated={vi.fn()}
        toast={{ success: vi.fn(), error: vi.fn() }}
      />
    );
    expect(productsView.container.querySelector('.product-category-badge')).toBeInTheDocument();
    productsView.unmount();

    // Verify Quotations mobile filter layout, dark mode navy filter text, and navy/white Create Quotation modal
    expect(cssText).toMatch(/\.qt-create-modal,[\s\S]*?background:\s*#0B1F3A\s*!important;[\s\S]*?color:\s*#ffffff\s*!important;/);
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-main\s+\.qt-filter-tab\s*\{[^}]*color:\s*#0B1F3A\s*!important;/s);
    expect(cssText).toMatch(/@media screen and \(max-width:\s*768px\)\s*\{[\s\S]*?\.qt-filter-tabs\s*\{[^}]*display:\s*grid\s*!important;/);
    const quotesView = render(
      <QuotationsTab
        user={{ id: 1, name: 'Owner', tenant: { name: 'Nakibinge Car Shop' } }}
        customers={[]}
        products={[]}
        token="tok"
      />
    );
    expect(quotesView.getByTestId('qt-filter-toolbar')).toHaveClass('qt-filter-toolbar');
    expect(quotesView.getByTestId('qt-filter-tabs')).toHaveClass('qt-filter-tabs');
    expect(quotesView.getByTestId('qt-filter-tab-all')).toHaveClass('qt-filter-tab', 'is-active');
    quotesView.unmount();

    // Verify AI Assistant Quick Questions & Previous Messages navy blue text
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-main\s+\.ai-quick-prompt-btn\s+\.ai-quick-prompt-label,[\s\S]*?color:\s*#0B1F3A\s*!important;/);
    const aiView = render(
      <AiTab
        data={{ sales: [], products: [], purchases: [], lowStock: [], stats: { totalSales: 0, totalPurchases: 0, totalProducts: 0, lowStockCount: 0 } }}
        token="tok"
        user={{ id: 1, name: 'Owner', roles: [{ name: 'owner' }] }}
      />
    );
    const quickBtns = aiView.getAllByTestId('ai-quick-prompt-btn');
    expect(quickBtns.length).toBeGreaterThan(0);
    expect(quickBtns[0].querySelector('.ai-quick-prompt-label').style.color).toBe('rgb(11, 31, 58)');
    aiView.unmount();

    // Verify Delete confirmation banners inside modals render navy blue text in dark mode
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.modal-responsive\s+\.delete-confirm-banner[\s\S]*?color:\s*#0B1F3A\s*!important;/);

    // Verify System Settings -> Send Application Feedback header text renders navy blue in dark mode
    expect(cssText).toMatch(/html\[data-theme="dark"\]\s+\.dash-main\s+\.settings-feedback-form-card\s+\.settings-card-header\s+h3,[\s\S]*?color:\s*#0B1F3A\s*!important;/);
  });
});
