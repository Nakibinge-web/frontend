import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Settings from './Settings';
import OverviewTab from './Overview';
import Dashboard from './Dashboard';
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
});
