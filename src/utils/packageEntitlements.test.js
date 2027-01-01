import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import PricingSection from '../components/marketing/PricingSection';
import Dashboard from '../pages/Dashboard';

function jsonResponse(body, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  );
}

function makeProducts(count) {
  return Array.from({ length: count }, (_, idx) => ({
    id: idx + 1,
    name: `Product ${idx + 1}`,
    sku: `SKU-${idx + 1}`,
    stock: 10,
    reorder_level: 2,
    price: 5000,
    cost_price: 3000,
  }));
}

function mockDashboardFetch(productCount = 0) {
  const products = makeProducts(productCount);
  return vi.spyOn(window, 'fetch').mockImplementation((input) => {
    const url = typeof input === 'string' ? input : input?.url || '';
    if (url.includes('/users/me')) return jsonResponse({ success: true, data: null });
    if (url.includes('/products/low-stock')) return jsonResponse({ data: [] });
    if (url.includes('/products')) return jsonResponse({ data: products });
    if (url.includes('/categories')) return jsonResponse({ data: [] });
    if (url.includes('/suppliers')) return jsonResponse({ data: [] });
    if (url.includes('/customers')) return jsonResponse({ data: [] });
    if (url.includes('/sales')) return jsonResponse({ data: [] });
    if (url.includes('/purchases')) return jsonResponse({ data: [] });
    if (url.includes('/stock-movements')) return jsonResponse({ data: [] });
    if (url.includes('/report-preferences')) return jsonResponse({ data: [] });
    return jsonResponse({ data: [] });
  });
}

describe('Pricing packages layout & tenant package entitlements', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.pushState(null, '', '/overview');
    window.scrollTo = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('PricingSection places Free, Business, Business Plus, and Business Max on top with Save 16% and Enterprise below', () => {
    const { container } = render(<PricingSection />);
    const topGrid = container.querySelector('.sp-landing-pricing-grid');
    const belowWrap = container.querySelector('.sp-enterprise-below-wrap');

    expect(topGrid).not.toBeNull();
    expect(belowWrap).not.toBeNull();
    expect(topGrid.querySelectorAll('.sp-landing-plan-card')).toHaveLength(4);
    expect(belowWrap.querySelectorAll('.sp-landing-plan-card')).toHaveLength(1);
    expect(topGrid.compareDocumentPosition(belowWrap) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect(topGrid.textContent).toContain('Free');
    expect(topGrid.textContent).toContain('Business');
    expect(topGrid.textContent).toContain('Business Plus');
    expect(topGrid.textContent).toContain('Business Max');
    expect(topGrid.textContent).not.toContain('Starter');
    expect(topGrid.textContent).toContain('UGX 30,000');
    expect(topGrid.textContent).toContain('UGX 50,000');
    expect(topGrid.textContent).toContain('UGX 100,000');
    expect(topGrid.textContent).toContain('Up to 500 products');
    expect(topGrid.textContent).toContain('20 user accounts for one business');
    expect(topGrid.textContent).not.toContain('(1 owner and 19 other users)');
    expect(topGrid.textContent).not.toContain('Up to 200 products');
    expect(belowWrap.textContent).toContain('Enterprise');

    // Save 16% badge and annual pricing toggle
    expect(container.querySelector('.sp-save-badge')?.textContent).toBe('Save 16%');
    fireEvent.click(screen.getByRole('button', { name: /Annual Billing/i }));
    expect(topGrid.textContent).toContain('UGX 300,000');
    expect(topGrid.textContent).toContain('UGX 500,000');
    expect(topGrid.textContent).toContain('UGX 1,000,000');
  });

  test('Business package hides excluded modules from sidebar and keeps default & allowed modules', async () => {
    mockDashboardFetch(0);
    const businessOwner = {
      id: 1,
      name: 'Business Owner',
      tenant_id: 21,
      roles: [{ name: 'owner', permissions: [] }],
      tenant: {
        id: 21,
        name: 'Business Shop',
        subscription_plan: 'business',
        subscription_status: 'active',
        subscription_expires_at: '2099-01-01T00:00:00.000Z',
        is_subscription_expired: false,
      },
    };

    const { container } = render(
      <Dashboard user={businessOwner} token="tok" onLogout={vi.fn()} onUserUpdate={vi.fn()} />
    );

    await waitFor(() => {
      const nav = container.querySelector('.dash-sidebar');
      expect(nav).not.toBeNull();
      expect(nav.textContent).toContain('POS Terminal');
    });

    const nav = container.querySelector('.dash-sidebar');
    // Allowed + default modules visible
    expect(nav.textContent).toContain('POS Terminal');
    expect(nav.textContent).toContain('Products & Stock');
    expect(nav.textContent).toContain('Categories');
    expect(nav.textContent).toContain('Sales History');
    expect(nav.textContent).toContain('Purchases');
    expect(nav.textContent).toContain('Stock Movements');
    expect(nav.textContent).toContain('Analytics & Reports');
    expect(nav.textContent).toContain('User Control');
    expect(nav.textContent).not.toContain('Modules');
    expect(nav.textContent).toContain('System Settings');

    // Excluded modules NOT shown
    expect(nav.textContent).not.toContain('Customers');
    expect(nav.textContent).not.toContain('Suppliers');
    expect(nav.textContent).not.toContain('Invoices');
    expect(nav.textContent).not.toContain('Quotations');
    expect(nav.textContent).not.toContain('AI Assistant');
  });

  test('Business Plus package unlocks Customers, Suppliers, and Documents while hiding AI Assistant', async () => {
    mockDashboardFetch(0);
    const businessPlusOwner = {
      id: 2,
      name: 'Business Plus Owner',
      tenant_id: 22,
      roles: [{ name: 'owner', permissions: [] }],
      tenant: {
        id: 22,
        name: 'Business Plus Mart',
        subscription_plan: 'business_plus',
        subscription_status: 'active',
        subscription_expires_at: '2099-01-01T00:00:00.000Z',
        is_subscription_expired: false,
      },
    };

    const { container } = render(
      <Dashboard user={businessPlusOwner} token="tok" onLogout={vi.fn()} onUserUpdate={vi.fn()} />
    );

    await waitFor(() => {
      const nav = container.querySelector('.dash-sidebar');
      expect(nav).not.toBeNull();
      expect(nav.textContent).toContain('Customers');
    });
    const nav = container.querySelector('.dash-sidebar');
    expect(nav.textContent).not.toContain('CRM');

    // Relations section holds Customers and Suppliers
    const relationsSection = screen.getByTestId('sidebar-section-relations');
    expect(relationsSection.textContent).toContain('Relations');
    expect(relationsSection.textContent).toContain('Customers');
    expect(relationsSection.textContent).toContain('Suppliers');
    expect(relationsSection.textContent).not.toContain('(CRM)');

    // Documents section holds Quotations and Invoices
    const documentsSection = screen.getByTestId('sidebar-section-documents');
    expect(documentsSection.textContent).toContain('Documents');
    expect(documentsSection.textContent).toContain('Quotations');
    expect(documentsSection.textContent).toContain('Invoices');

    // Operations & Catalog no longer contain Documents or Suppliers
    const operationsSection = screen.getByTestId('sidebar-section-operations');
    expect(operationsSection.textContent).not.toContain('Quotations');
    expect(operationsSection.textContent).not.toContain('Invoices');
    const catalogSection = screen.getByTestId('sidebar-section-catalog-inventory');
    expect(catalogSection.textContent).not.toContain('Suppliers');

    expect(nav.textContent).not.toContain('AI Assistant');
  });

  test('Developer role retains full access to all modules even on unpaid/expired Starter tenant', async () => {
    mockDashboardFetch(500);
    const devUser = {
      id: 3,
      name: 'Dev User',
      tenant_id: 23,
      roles: [{ name: 'developer', permissions: [] }],
      tenant: {
        id: 23,
        name: 'Unpaid Lab',
        subscription_plan: 'starter',
        subscription_status: 'expired',
        subscription_expires_at: '2020-01-01T00:00:00.000Z',
        is_subscription_expired: true,
      },
    };

    const { container } = render(
      <Dashboard user={devUser} token="tok" onLogout={vi.fn()} onUserUpdate={vi.fn()} />
    );

    expect(screen.queryByTestId('subscription-expired-screen')).toBeNull();
    await waitFor(() => {
      const nav = container.querySelector('.dash-sidebar');
      expect(nav).not.toBeNull();
      expect(nav.textContent).toContain('AI Assistant');
    });
    const nav = container.querySelector('.dash-sidebar');
    expect(nav.textContent).toContain('Customers');
    expect(nav.textContent).not.toContain('(CRM)');
    expect(nav.textContent).toContain('Suppliers');
    expect(nav.textContent).toContain('Invoices');
    expect(nav.textContent).toContain('Quotations');
    expect(nav.textContent).toContain('User Control');
    expect(nav.textContent).not.toContain('Modules');
    expect(nav.textContent).toContain('System Settings');
  });

  test.each([
    ['free', 500, 'Free version only accepts 500 products, upgrade to add more products'],
    ['business', 500, 'Business package only accepts 500 products, upgrade to add more products'],
    ['business_plus', 1000, 'Business Plus package only accepts 1000 products, upgrade to add more products'],
  ])(
    'Shows product quota modal when %s plan reaches %i products',
    async (planKey, count, expectedMessage) => {
      mockDashboardFetch(count);
      const owner = {
        id: 10,
        name: 'Quota Owner',
        tenant_id: 30,
        roles: [{ name: 'owner', permissions: [] }],
        tenant: {
          id: 30,
          name: 'Quota Shop',
          subscription_plan: planKey,
          subscription_status: 'active',
          subscription_expires_at: '2099-01-01T00:00:00.000Z',
          is_subscription_expired: false,
        },
      };

      render(
        <Dashboard user={owner} token="tok" onLogout={vi.fn()} onUserUpdate={vi.fn()} />
      );

      await waitFor(() => expect(screen.getByText(/Add Product/i)).toBeInTheDocument());
      fireEvent.click(screen.getByRole('button', { name: /Add Product/i }));

      const modal = await screen.findByTestId('package-limit-modal');
      expect(modal.textContent).toContain(expectedMessage);
    }
  );
});
