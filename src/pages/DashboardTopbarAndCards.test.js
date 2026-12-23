import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import Dashboard from './Dashboard';
import OverviewTab from './Overview';
import DashboardCard from '../components/ui/DashboardCard';
import QuickActions from '../components/ui/QuickActions';
import DataTable from '../components/ui/DataTable';
import SubscriptionExpiredScreen from '../components/SubscriptionExpiredScreen';

function makeUser(tenantOverrides = {}) {
  const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  return {
    id: 1,
    tenant_id: 10,
    name: 'Zara Doe',
    email: 'zara@acme.test',
    role: 'owner',
    roles: [{ name: 'owner' }],
    tenant: {
      id: 10,
      name: 'Acme Pharmacy',
      subscription_status: 'trial',
      subscription_plan: 'free',
      subscription_expires_at: futureDate,
      ...tenantOverrides,
    },
  };
}

function expectFlatCorners(element) {
  expect(element).toBeTruthy();
  expect(['0', '0px']).toContain(element.style.borderRadius);
}

describe('Dashboard topbar and flat card corners', () => {
  beforeEach(() => {
    window.history.pushState(null, '', '/overview');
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

    globalThis.fetch = vi.fn(async (url) => {
      const payload = String(url).includes('/users/me')
        ? { success: true, data: {} }
        : { success: true, data: [], notifications: [], unreadCount: 0 };
      return {
        ok: true,
        status: 200,
        clone() {
          return this;
        },
        json: async () => payload,
      };
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  test('removes Inventory & Sales subtitle, formats package>>days pill, and applies flat corners on topbar controls', async () => {
    const { container } = render(
      <Dashboard
        user={makeUser({
          subscription_status: 'trial',
          subscription_plan: 'free',
          subscription_expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000 - 1000).toISOString(),
        })}
        token="test-token"
        onLogout={vi.fn()}
        onUserUpdate={vi.fn()}
      />
    );

    const searchInput = await screen.findByPlaceholderText(/Search products, suppliers, customers/i);
    expectFlatCorners(searchInput);

    expect(screen.getAllByText('Acme Pharmacy').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Inventory\s*&\s*Sales/i)).toBeNull();
    expect(screen.queryByText(/Inventory\s+and\s+sales/i)).toBeNull();

    const header = container.querySelector('header.dash-header');
    const headerLeft = container.querySelector('.dash-header-left');
    const headerCenter = container.querySelector('.header-search');
    const headerRight = container.querySelector('.dash-header-right');

    expect(header.style.display).toBe('grid');
    expect(header.style.gridTemplateColumns).toMatch(
      /^minmax\(0(?:px)?, 1fr\) minmax\(260px, 460px\) minmax\(0(?:px)?, 1fr\)$/
    );
    expect(headerCenter.style.flexDirection).toBe('column');
    expect(headerCenter.style.alignItems).toBe('center');

    // Left section holds business logo (flat corners) & name alongside user avatar, username, and user role
    const logoContainer = screen.getByText('Acme Pharmacy').parentElement?.previousElementSibling;
    expectFlatCorners(logoContainer);
    const avatarEl = screen.getByText('Z').closest('div');
    const userInfoEl = avatarEl?.parentElement;
    expectFlatCorners(avatarEl);
    expectFlatCorners(userInfoEl);
    expect(headerLeft).toContainElement(screen.getByText('Acme Pharmacy'));
    expect(headerLeft).toContainElement(avatarEl);
    expect(headerLeft).toContainElement(screen.getByText('Zara Doe'));
    expect(headerLeft).toContainElement(screen.getByText('owner'));

    // Center section holds centered search field with package>>remaining days container below it
    const pill = container.querySelector('.sub-topbar-pill');
    expectFlatCorners(pill);
    expect(pill.textContent).toMatch(/Free>>\d+\s+days?\s+left/);
    expect(pill.textContent).toMatch(/Free>>\d+d/);
    expect(headerCenter).toContainElement(searchInput);
    expect(headerCenter).toContainElement(pill);
    expect(
      searchInput.compareDocumentPosition(pill) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    // Right section holds notification icon and logout button (with mobile SVG logout icon)
    const notifWrap = container.querySelector('.header-notif-wrap');
    expect(notifWrap).toBeTruthy();
    expect(notifWrap).not.toHaveClass('resp-hide');
    expect(notifWrap).toHaveAttribute('aria-label', 'Notifications');
    const logoutButton = screen.getByRole('button', { name: /Logout/i });
    expectFlatCorners(logoutButton);
    expect(logoutButton).toHaveClass('header-logout-btn');
    expect(logoutButton.querySelector('.logout-text-short svg')).toBeTruthy();
    expect(headerRight).toContainElement(notifWrap);
    expect(headerRight).toContainElement(logoutButton);
    expect(headerRight).not.toContainElement(userInfoEl);
    expect(headerRight).not.toContainElement(pill);
  });

  test('organizes mobile responsive header CSS with row 1 (notifications, logo/business, avatar/name/role, logout) and row 2 (search, package/days)', () => {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const cssText = fs.readFileSync(path.resolve(currentDir, '../index.css'), 'utf8');
    const mobileHeaderStart = cssText.indexOf('/* Compact 2-row Mobile Header */');
    expect(mobileHeaderStart).toBeGreaterThan(-1);
    const mobileSection = cssText.slice(mobileHeaderStart, mobileHeaderStart + 4500);

    expect(mobileSection).toContain('.dash-header-left');
    expect(mobileSection).toContain('.header-search');
    expect(mobileSection).toContain('.dash-header-right');
    expect(mobileSection).toContain('display: contents !important;');

    // Verify Row 1 visual order and even centering of middle brand + user group
    expect(mobileSection).toMatch(/\.header-notif-wrap\s*\{[^}]*order:\s*1\s*!important[^}]*min-width:\s*28px\s*!important/);
    expect(mobileSection).toMatch(/\.header-brand\s*\{[^}]*order:\s*2\s*!important[^}]*margin-left:\s*auto\s*!important/);
    expect(mobileSection).toMatch(/\.header-user-info\s*\{[^}]*order:\s*3\s*!important[^}]*margin-right:\s*auto\s*!important/);
    const logoutRuleMatch = mobileSection.match(/\.header-logout-btn\s*\{[^}]*\}/);
    expect(logoutRuleMatch?.[0]).toMatch(/order:\s*5\s*!important/);
    expect(logoutRuleMatch?.[0]).toMatch(/min-width:\s*28px\s*!important/);
    expect(logoutRuleMatch?.[0]).not.toMatch(/margin-left:\s*auto/);

    // Verify Row 2 break and order: search field (7) -> package & remaining days pill (8)
    expect(mobileSection).toMatch(/\.dash-header::after\s*\{[^}]*order:\s*6[^}]*flex:\s*0\s+0\s+100%/);
    expect(mobileSection).toMatch(/\.header-search-input-wrap\s*\{[^}]*order:\s*7\s*!important/);
    expect(mobileSection).toMatch(/\.sub-topbar-pill\s*\{[^}]*order:\s*8\s*!important/);

    // Verify mobile font scaling and keeping user details + logout icon visible
    expect(mobileSection).toMatch(/\.header-brand-name\s*\{[^}]*font-size:\s*11px\s*!important/);
    expect(mobileSection).toMatch(/\.header-user-name\s*\{[^}]*font-size:\s*10\.5px\s*!important/);
    expect(mobileSection).toMatch(/\.header-user-role\s*\{[^}]*font-size:\s*9px\s*!important/);
    expect(mobileSection).toMatch(/\.user-details-text\s*\{[^}]*display:\s*flex\s*!important/);
    expect(mobileSection).toMatch(/\.logout-text-long\s*\{\s*display:\s*none\s*!important;\s*\}/);
    expect(mobileSection).toMatch(/\.logout-text-short\s*\{[^}]*display:\s*inline-flex\s*!important/);

    // Verify Today's Sales and POS hero cart counter are left-aligned in mobile responsive styles
    expect(cssText).toMatch(/\.overview-today-sales-card,\s*\.pos-hero-cart-summary\s*\{\s*text-align:\s*left\s*!important;/);
    expect(cssText).toMatch(/\.overview-today-sales-row\s*\{\s*justify-content:\s*flex-start\s*!important;/);

    // Verify KPI and Overview bottom grids constrain tracks with minmax(0, 1fr) and min-width: 0 on mobile
    expect(cssText).toMatch(/\.kpi-grid-4\s*\{[^}]*minmax\(0,\s*1fr\)/);
    expect(cssText).toMatch(/\.kpi-grid-4\s*>\s*\*\s*\{\s*min-width:\s*0;\s*\}/);
    expect(cssText).toMatch(/\.overview-bottom-grid\s*>\s*\*\s*\{\s*min-width:\s*0;\s*\}/);
    expect(cssText).toMatch(/@media\s*\(max-width:\s*960px\)\s*\{\s*\.overview-bottom-grid\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*!important;/);
    expect(cssText).toContain('.dash-kpi-card');
    expect(cssText).toContain('.dash-kpi-value');

    // Verify tablet breakpoints (641px-768px, 769px-1024px, <= 1180px)
    expect(cssText).toMatch(/@media\s*\(min-width:\s*769px\)\s*and\s*\(max-width:\s*1024px\)/);
    expect(cssText).toMatch(/\.dash-sidebar\s*\{\s*width:\s*212px\s*!important;/);
    expect(cssText).toMatch(/@media\s*\(min-width:\s*641px\)\s*and\s*\(max-width:\s*768px\)/);
    expect(cssText).toMatch(/@media\s*\(max-width:1180px\)\s*\{\s*\.pos-layout\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*320px\s*!important;/);
    expect(cssText).toMatch(/\.quick-actions-grid\s*\{\s*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)\s*!important;/);
    expect(cssText).toMatch(/\.ai-layout\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*!important;/);

    const aiSource = fs.readFileSync(path.resolve(currentDir, './Ai.js'), 'utf8');
    expect(aiSource).toContain('className="ai-layout"');
    expect(aiSource).toContain('className="ai-sidebar"');

    // Verify bottom nav evenly distributes items across full width on tablets & mobile
    expect(cssText).toMatch(/\.mob-bottom-nav-inner\s*\{[^}]*justify-content:\s*space-evenly[^}]*width:\s*100%/);
    expect(cssText).toMatch(/\.mob-bottom-nav-item\s*\{[^}]*flex:\s*1\s+1\s+0[^}]*max-width:\s*none/);
  });

  test('formats remaining days badge with >> across 1-day, multi-day, and expired states', async () => {
    const starterRender = render(
      <Dashboard
        user={makeUser({
          subscription_status: 'active',
          subscription_plan: 'starter',
          subscription_expires_at: new Date(Date.now() + 20 * 60 * 60 * 1000).toISOString(),
        })}
        token="test-token"
        onLogout={vi.fn()}
        onUserUpdate={vi.fn()}
      />
    );

    await within(starterRender.container).findByPlaceholderText(/Search products, suppliers, customers/i);
    const starterPill = starterRender.container.querySelector('.sub-topbar-pill');
    expectFlatCorners(starterPill);
    expect(starterPill.textContent).toContain('Starter>>1 day left');

    cleanup();

    const businessRender = render(
      <Dashboard
        user={makeUser({
          subscription_status: 'active',
          subscription_plan: 'business',
          subscription_expires_at: new Date(Date.now() + 12 * 24 * 60 * 60 * 1000 - 1000).toISOString(),
        })}
        token="test-token"
        onLogout={vi.fn()}
        onUserUpdate={vi.fn()}
      />
    );

    await within(businessRender.container).findByPlaceholderText(/Search products, suppliers, customers/i);
    const businessPill = businessRender.container.querySelector('.sub-topbar-pill');
    expectFlatCorners(businessPill);
    expect(businessPill.textContent).toMatch(/Business>>\d+\s+days\s+left/);

    cleanup();

    const expiredRender = render(
      <Dashboard
        user={makeUser({
          subscription_status: 'expired',
          subscription_plan: 'business',
          subscription_expires_at: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
        })}
        token="test-token"
        onLogout={vi.fn()}
        onUserUpdate={vi.fn()}
      />
    );

    await expiredRender.findAllByText(/Business>>Expired/i);
    const expiredPill = expiredRender.container.querySelector('.sub-topbar-pill');
    expectFlatCorners(expiredPill);
    expect(expiredPill.textContent).toContain('Business>>Expired');

    cleanup();

    // Free/trial tenant with null subscription_expires_at derives 30-day countdown instead of showing "Free>>Active"
    const nullExpiryFreeRender = render(
      <Dashboard
        user={makeUser({
          subscription_status: 'trial',
          subscription_plan: 'free',
          subscription_expires_at: null,
          created_at: new Date().toISOString(),
        })}
        token="test-token"
        onLogout={vi.fn()}
        onUserUpdate={vi.fn()}
      />
    );

    await within(nullExpiryFreeRender.container).findByPlaceholderText(/Search products, suppliers, customers/i);
    const freeNullPill = nullExpiryFreeRender.container.querySelector('.sub-topbar-pill');
    expectFlatCorners(freeNullPill);
    expect(freeNullPill.textContent).toContain('Free>>30 days left');
    expect(freeNullPill.textContent).not.toContain('Free>>Active');
  });

  test('renders shared UI cards, OverviewTab cards, and SubscriptionExpiredScreen card with flat corners', () => {
    const kpiRender = render(
      <DashboardCard title="Today Revenue" value="UGX 50,000" icon="💰" />
    );
    expectFlatCorners(kpiRender.container.firstChild);

    const qaRender = render(
      <QuickActions
        actions={[
          { id: 'new-sale', title: 'New Sale', description: 'Open POS terminal', icon: '🧾', onClick: vi.fn(), color: '#2563eb' },
        ]}
      />
    );
    expectFlatCorners(qaRender.container.firstChild);
    expectFlatCorners(qaRender.getByText('New Sale').closest('div'));

    const dtRender = render(
      <DataTable
        columns={[{ key: 'name', label: 'Name' }]}
        data={[{ id: 1, name: 'Paracetamol' }]}
      />
    );
    expectFlatCorners(dtRender.container.firstChild);

    const overviewRender = render(
      <OverviewTab
        user={makeUser()}
        data={{
          products: [{ id: 1, name: 'Paracetamol', stock: 2, min_stock: 5, unit_price: 1000 }],
          sales: [{ id: 101, total: 10000, created_at: new Date().toISOString(), payment_method: 'cash', cashier_name: 'Jane' }],
          purchases: [],
          lowStock: [],
          stats: {
            totalProducts: 1,
            totalSales: 10000,
            totalPurchases: 0,
            lowStockCount: 1,
          },
        }}
        loading={false}
        onNavigate={vi.fn()}
      />
    );
    const overviewHero = overviewRender.container.querySelector('.section-hero');
    expectFlatCorners(overviewHero);
    const overviewSubBadge = overviewRender.getByTestId('overview-subscription-badge');
    expectFlatCorners(overviewSubBadge);
    expect(overviewSubBadge.textContent).toMatch(/Free Tier • \d+ days? remaining/);
    expectFlatCorners(overviewRender.getByAltText('Acme Pharmacy Logo'));
    const todaySalesCard = overviewRender.container.querySelector('.overview-today-sales-card');
    expectFlatCorners(todaySalesCard);
    expect(todaySalesCard.querySelectorAll('.overview-today-sales-row')).toHaveLength(2);

    cleanup();

    // Trial tier is also treated and displayed as the Free tier with days remaining
    const trialOverviewRender = render(
      <OverviewTab
        user={makeUser({
          subscription_plan: 'trial',
          subscription_status: 'trial',
          subscription_expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        })}
        data={{
          products: [],
          sales: [],
          purchases: [],
          lowStock: [],
          stats: { totalProducts: 0, totalSales: 0, totalPurchases: 0, lowStockCount: 0 },
        }}
        loading={false}
        onNavigate={vi.fn()}
      />
    );
    const trialBadge = trialOverviewRender.getByTestId('overview-subscription-badge');
    expect(trialBadge.textContent).toMatch(/Free Tier • 30 days remaining/);

    const expiredScreenRender = render(
      <SubscriptionExpiredScreen
        user={makeUser({ subscription_status: 'expired', logo_url: 'https://example.com/logo.png' })}
        onLogout={vi.fn()}
        onSubscriptionRestored={vi.fn()}
      />
    );
    const expiredSignOutBtns = expiredScreenRender.getAllByRole('button', { name: /Sign Out/i });
    expectFlatCorners(expiredSignOutBtns[0]);
    expectFlatCorners(expiredScreenRender.getByAltText('Acme Pharmacy logo'));
    const lockCard = expiredScreenRender.getByRole('alert');
    expectFlatCorners(lockCard);
  });
});
