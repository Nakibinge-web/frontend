import React, { useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import AuthPage from '../pages/AuthPage';
import Dashboard from '../pages/Dashboard';
import CheckoutPage from '../pages/marketing/CheckoutPage';
import PricingSection from './marketing/PricingSection';
import NexumPayCheckoutModal from './marketing/NexumPayCheckoutModal';
import {
  computeExtendedSubscriptionExpiry,
  getRemainingSubscriptionDays,
  installSubscriptionInterceptor,
} from '../utils/subscription';

const EXPIRED_TENANT = {
  id: 7,
  name: 'Acme Mart',
  email: 'owner@acmemart.test',
  phone: '+256770000111',
  subscription_plan: 'business',
  subscription_status: 'expired',
  subscription_expires_at: '2025-01-01T00:00:00.000Z',
  is_subscription_expired: true,
};

const ACTIVE_TENANT = {
  id: 7,
  name: 'Acme Mart',
  email: 'owner@acmemart.test',
  phone: '+256770000111',
  subscription_plan: 'business_plus',
  subscription_status: 'active',
  subscription_expires_at: '2099-01-01T00:00:00.000Z',
  is_subscription_expired: false,
};

function makeOwner(tenant = EXPIRED_TENANT) {
  return {
    id: 10,
    name: 'Alice Owner',
    email: 'owner@acmemart.test',
    tenant_id: tenant.id,
    roles: [{ name: 'owner', permissions: [] }],
    tenant,
  };
}

function makeStaff(tenant = EXPIRED_TENANT) {
  return {
    id: 25,
    name: 'Sam Cashier',
    email: 'cashier@acmemart.test',
    tenant_id: tenant.id,
    roles: [{ name: 'cashier', permissions: [] }],
    tenant,
  };
}

function jsonResponse(body, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  );
}

function StatefulDashboardHarness({ initialUser }) {
  const [user, setUser] = useState(initialUser);
  return (
    <Dashboard
      user={user}
      token="test-bearer-token"
      onLogout={vi.fn()}
      onUserUpdate={setUser}
    />
  );
}

describe('Subscription expiration enforcement', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    delete window.__spSubscriptionFetchPatched;
    window.history.pushState(null, '', '/login');
    window.scrollTo = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('AuthPage allows expired user to log in and redirects directly to /settings', async () => {
    const expiredOwner = makeOwner(EXPIRED_TENANT);
    const onAuthSuccess = vi.fn();

    const fetchMock = vi.fn((url) => {
      if (String(url).includes('/login')) {
        return jsonResponse(
          {
            success: true,
            user: expiredOwner,
            token: 'expired-user-token',
            subscription_expired: true,
            renewal_token: 'encrypted-renewal-token',
            message: 'Login successful. Your subscription has expired; please subscribe to a plan in System Settings to unlock your modules.',
          },
          200
        );
      }
      if (String(url).includes('/settings/business')) {
        return jsonResponse({ success: true, data: EXPIRED_TENANT }, 200);
      }
      if (String(url).includes('/users/me')) {
        return jsonResponse({ success: true, data: expiredOwner }, 200);
      }
      return jsonResponse({ success: true, data: [] }, 200);
    });
    vi.stubGlobal('fetch', fetchMock);

    const { container } = render(<AuthPage onAuthSuccess={onAuthSuccess} />);

    const form = container.querySelector('form');
    const textInput = form.querySelector('input:not([type="password"]):not([type="checkbox"])');
    const passwordInput = form.querySelector('input[type="password"]');

    fireEvent.change(textInput, { target: { value: 'owner@acmemart.test' } });
    fireEvent.change(passwordInput, { target: { value: 'secret123' } });
    fireEvent.submit(form);

    await waitFor(() => {
      expect(onAuthSuccess).toHaveBeenCalledWith(expiredOwner, 'expired-user-token');
    });
    expect(window.location.pathname).toBe('/settings');
  });

  test('Dashboard locks all non-Settings modules with lock icons when expired and unlocks paid-plan modules after subscribing', async () => {
    const expiredOwner = makeOwner({
      ...EXPIRED_TENANT,
      subscription_plan: 'free',
    });

    const fetchMock = vi.fn((url) => {
      const target = String(url);
      if (target.includes('/users/me')) {
        return jsonResponse({ success: true, data: expiredOwner }, 200);
      }
      if (target.includes('/settings/business')) {
        return jsonResponse({ success: true, data: expiredOwner.tenant }, 200);
      }
      return jsonResponse({ success: true, data: [] }, 200);
    });
    vi.stubGlobal('fetch', fetchMock);

    window.history.pushState(null, '', '/overview');
    render(<StatefulDashboardHarness initialUser={expiredOwner} />);

    // System Settings loads as the only active module with the expired banner
    const expiredBanner = await screen.findByTestId('settings-expired-banner');
    expect(expiredBanner.textContent).toMatch(/Subscription Expired/i);
    expect(window.location.pathname).toBe('/settings');

    // Every other module in the sidebar is locked and has a lock icon; System Settings is unlocked
    for (const lockedMod of ['overview', 'pos', 'products', 'sales', 'invoices', 'suppliers', 'ai', 'users']) {
      const btn = screen.getByTestId(`sidebar-item-${lockedMod}`);
      expect(btn.getAttribute('data-locked')).toBe('true');
      expect(screen.getByTestId(`sidebar-lock-${lockedMod}`)).toBeTruthy();
    }

    const settingsBtn = screen.getByTestId('sidebar-item-settings');
    expect(settingsBtn.getAttribute('data-locked')).toBe('false');
    expect(screen.queryByTestId('sidebar-lock-settings')).toBeNull();

    // Clicking a locked module keeps the user in System Settings and opens Subscription & Billing
    fireEvent.click(screen.getByTestId('sidebar-item-products'));
    expect(window.location.pathname).toBe('/settings');
    expect(await screen.findByTestId('settings-subscription-view')).toBeTruthy();

    // Should not fire operational dashboard data fetches while expired
    const productCalls = fetchMock.mock.calls.filter(([u]) => String(u).includes('/products'));
    expect(productCalls).toHaveLength(0);

    // User subscribes to Business Plan -> locks disappear and ONLY Business-plan modules are accessible
    const businessTenant = {
      ...ACTIVE_TENANT,
      subscription_plan: 'business',
      subscription_status: 'active',
      is_subscription_expired: false,
      enabled_modules: {
        pos: true,
        products: true,
        categories: true,
        suppliers: false,
        customers: false,
        sales: true,
        invoices: false,
        quotations: false,
        purchases: true,
        'stock-movements': true,
        reports: true,
        ai: false,
      },
    };

    act(() => {
      window.dispatchEvent(
        new CustomEvent('subscription_updated', {
          detail: makeOwner(businessTenant),
        })
      );
    });

    await waitFor(() => {
      expect(screen.queryByTestId('settings-expired-banner')).toBeNull();
    });

    // Lock icons removed and Business plan modules are unlocked
    expect(screen.queryByTestId('sidebar-lock-overview')).toBeNull();
    expect(screen.queryByTestId('sidebar-lock-pos')).toBeNull();
    expect(screen.queryByTestId('sidebar-lock-products')).toBeNull();
    expect(screen.getByTestId('sidebar-item-products').getAttribute('data-locked')).toBe('false');

    // Modules NOT in Business plan (e.g., invoices, suppliers, ai) are not accessible
    expect(screen.queryByTestId('sidebar-item-invoices')).toBeNull();
    expect(screen.queryByTestId('sidebar-item-suppliers')).toBeNull();
    expect(screen.queryByTestId('sidebar-item-ai')).toBeNull();
  });

  test('Dashboard locks created staff user modules with lock icons while keeping System Settings active', async () => {
    const staffTenant = {
      id: 7,
      name: 'Acme Mart',
      subscription_plan: 'starter',
      subscription_status: 'expired',
      subscription_expires_at: null,
      is_subscription_expired: true,
    };
    const staff = makeStaff(staffTenant);

    const fetchMock = vi.fn((url) => {
      const target = String(url);
      if (target.includes('/users/me')) {
        return jsonResponse({ success: true, data: staff }, 200);
      }
      if (target.includes('/settings/business')) {
        return jsonResponse({ success: true, data: staffTenant }, 200);
      }
      return jsonResponse({ success: true, data: [] }, 200);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<StatefulDashboardHarness initialUser={staff} />);

    const expiredBanner = await screen.findByTestId('settings-expired-banner');
    expect(expiredBanner.textContent).toMatch(/Subscription Expired/i);
    expect(screen.getByTestId('sidebar-item-overview').getAttribute('data-locked')).toBe('true');
    expect(screen.getByTestId('sidebar-lock-overview')).toBeTruthy();
    expect(screen.getByTestId('sidebar-item-settings').getAttribute('data-locked')).toBe('false');
    expect(screen.queryByTestId('sidebar-lock-settings')).toBeNull();
  });

  test('Dashboard locks an initially active session when API responds 403 SUBSCRIPTION_EXPIRED and unlocks on Business plan renewal', async () => {
    let blockedOnServer = true;

    const fetchMock = vi.fn((url) => {
      const target = String(url);
      if (target.includes('/settings/business')) {
        return jsonResponse(
          { success: true, data: blockedOnServer ? EXPIRED_TENANT : ACTIVE_TENANT },
          200
        );
      }
      if (blockedOnServer) {
        return jsonResponse(
          {
            success: false,
            code: 'SUBSCRIPTION_EXPIRED',
            subscription_expired: true,
            is_owner: true,
            message:
              'Your subscription period has ended. Please subscribe to continue using Catalog Plus.',
            tenant: EXPIRED_TENANT,
          },
          403
        );
      }
      if (target.includes('/users/me')) {
        return jsonResponse({ success: true, data: makeOwner(ACTIVE_TENANT) }, 200);
      }
      return jsonResponse({ success: true, data: [] }, 200);
    });

    vi.stubGlobal('fetch', fetchMock);
    installSubscriptionInterceptor();

    window.history.pushState(null, '', '/overview');
    render(<StatefulDashboardHarness initialUser={makeOwner(ACTIVE_TENANT)} />);

    // Session transitions into locked state with System Settings active and lock icons shown
    const expiredBanner = await screen.findByTestId('settings-expired-banner');
    expect(expiredBanner.textContent).toMatch(/Subscription Expired/i);
    expect(screen.getByTestId('sidebar-lock-overview')).toBeTruthy();

    // Business plan renewal unlocks Business modules (including Invoices & Suppliers, excluding AI)
    blockedOnServer = false;
    act(() => {
      window.dispatchEvent(
        new CustomEvent('subscription_updated', {
          detail: makeOwner(ACTIVE_TENANT),
        })
      );
    });

    await waitFor(() => {
      expect(screen.queryByTestId('settings-expired-banner')).toBeNull();
      expect(screen.queryByTestId('sidebar-lock-overview')).toBeNull();
    });
    expect(screen.getByTestId('sidebar-item-invoices').getAttribute('data-locked')).toBe('false');
    expect(screen.getByTestId('sidebar-item-suppliers').getAttribute('data-locked')).toBe('false');
    expect(screen.queryByTestId('sidebar-item-ai')).toBeNull();
  });

  test('subscribing again on same active package adds 30 days to remaining 20 days', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-15T12:00:00.000Z'));

    try {
      const twentyDaysOut = new Date('2026-12-05T12:00:00.000Z').toISOString();
      const activeBusinessTenant = {
        id: 7,
        name: 'Acme Mart',
        email: 'owner@acmemart.test',
        subscription_plan: 'business',
        subscription_status: 'active',
        subscription_expires_at: twentyDaysOut,
      };

      expect(getRemainingSubscriptionDays(activeBusinessTenant)).toBe(20);

      const extendedIso = computeExtendedSubscriptionExpiry(
        activeBusinessTenant,
        'business',
        'monthly'
      );
      expect(extendedIso).toBe('2027-01-04T12:00:00.000Z');
      expect(
        getRemainingSubscriptionDays({
          ...activeBusinessTenant,
          subscription_expires_at: extendedIso,
        })
      ).toBe(50);

      // Switching package does not stack old business days
      const switchedIso = computeExtendedSubscriptionExpiry(
        activeBusinessTenant,
        'business_plus',
        'monthly'
      );
      expect(
        getRemainingSubscriptionDays({
          ...activeBusinessTenant,
          subscription_plan: 'business_plus',
          subscription_expires_at: switchedIso,
        })
      ).toBe(30);

      localStorage.setItem('token', 'test-auth-token');
      vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ configuration: { mode: 'simulation' } }, 200)));

      render(
        <NexumPayCheckoutModal
          isOpen={true}
          isModal={true}
          initialPlanId="business"
          initialBillingCycle="monthly"
          currentTenant={activeBusinessTenant}
          onClose={vi.fn()}
        />
      );

      const extensionRow = screen.getByTestId('nxp-extension-summary');
      expect(extensionRow.textContent).toContain('+30 days');
      expect(extensionRow.textContent).toContain('20 + 30 = 50 days');
    } finally {
      vi.useRealTimers();
    }
  });

  test('switching from Business to Business Plus cancels previous plan days and displays plan switch notice', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-15T12:00:00.000Z'));

    try {
      const businessTenant = {
        id: 8,
        name: 'Startup Shop',
        email: 'owner@startup.ug',
        subscription_plan: 'Business Plan',
        subscription_status: 'active',
        subscription_expires_at: new Date('2026-12-05T12:00:00.000Z').toISOString(), // 20 days remaining
      };

      expect(getRemainingSubscriptionDays(businessTenant)).toBe(20);

      // Switching to Business Plus monthly cancels all 20 Business days -> strictly 30 days left
      const switchedIso = computeExtendedSubscriptionExpiry(businessTenant, 'business_plus', 'monthly');
      expect(
        getRemainingSubscriptionDays({
          ...businessTenant,
          subscription_plan: 'business_plus',
          subscription_expires_at: switchedIso,
        })
      ).toBe(30);

      localStorage.setItem('token', 'test-auth-token');
      vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ configuration: { mode: 'live' } }, 200)));

      render(
        <NexumPayCheckoutModal
          isOpen={true}
          isModal={true}
          initialPlanId="business_plus"
          initialBillingCycle="monthly"
          currentTenant={businessTenant}
          onClose={vi.fn()}
        />
      );

      expect(screen.queryByTestId('nxp-extension-summary')).toBeNull();
      const switchNotice = screen.getByTestId('nxp-plan-switch-notice');
      expect(switchNotice.textContent).toMatch(/cancel your remaining\s*20 days/i);
      expect(switchNotice.textContent).toMatch(/fresh\s*30-day/i);
    } finally {
      vi.useRealTimers();
    }
  });

  test('NexumPayCheckoutModal immediately displays error telling user to try again later when payment fails', async () => {
    localStorage.setItem('token', 'test-auth-token');
    const fetchMock = vi.fn((url) => {
      if (String(url).includes('/nexumpay/config-check')) {
        return jsonResponse({ configuration: { mode: 'live' } }, 200);
      }
      if (String(url).includes('/nexumpay/initiate')) {
        return jsonResponse(
          {
            success: false,
            status: 'FAILED',
            message: 'Insufficient balance on Mobile Money account',
          },
          400
        );
      }
      return jsonResponse({ success: true }, 200);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <NexumPayCheckoutModal
        isOpen={true}
        isModal={true}
        initialPlanId="business"
        initialBillingCycle="monthly"
        prefillCustomer={{
          name: 'Jane Owner',
          email: 'jane@shop.ug',
          businessName: 'Jane Shop',
          phone: '0772123456',
        }}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Pay UGX/i }));

    const alert = await screen.findByTestId('nxp-payment-error');
    expect(alert.textContent).toMatch(/Payment Failed/i);
    expect(alert.textContent).toMatch(/Insufficient balance/i);
    expect(alert.textContent).toMatch(/try again later/i);
  });

  test('NexumPayCheckoutModal top bar shows CATALOGPLUS SUBSCRIPTION PAYMENT on the left and only the X close button on the right', () => {
    localStorage.setItem('token', 'test-auth-token');
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ configuration: { mode: 'live' } }, 200)));

    render(
      <NexumPayCheckoutModal
        isOpen={true}
        isModal={true}
        initialPlanId="business"
        initialBillingCycle="monthly"
        onClose={vi.fn()}
      />
    );

    const topbar = screen.getByTestId('nxp-shell-topbar');
    expect(topbar.textContent).toContain('CATALOGPLUS SUBSCRIPTION PAYMENT');
    expect(topbar.textContent).not.toContain('NexumPay Checkout');
    expect(topbar.textContent).not.toContain('Live Gateway Active');
    expect(topbar.textContent).not.toContain('Instant Mobile Money Push');
    expect(topbar.textContent).not.toContain('Full Page View');
    expect(topbar.textContent).not.toContain('Araknerd');

    const topbarButtons = topbar.querySelectorAll('button');
    expect(topbarButtons).toHaveLength(1);
    expect(topbarButtons[0]).toHaveAttribute('aria-label', 'Close checkout');
    expect(['0', '0px']).toContain(topbarButtons[0].style.borderRadius);

    // Footer shows only "Powered by NexumPay Uganda" without "Encrypted API Token Exchange"
    expect(screen.getByText('Powered by NexumPay Uganda')).toBeInTheDocument();
    expect(screen.queryByText(/Encrypted API Token Exchange/i)).toBeNull();
  });

  test('unauthenticated users cannot view payment forms and zero unauthenticated payment requests are sent', () => {
    localStorage.clear();
    const fetchMock = vi.fn(() => jsonResponse({ success: true }, 200));
    vi.stubGlobal('fetch', fetchMock);

    // 1. NexumPayCheckoutModal renders nothing and fires zero requests when logged out
    const { container, unmount: unmountModal } = render(
      <NexumPayCheckoutModal isOpen={true} isModal={true} initialPlanId="business" onClose={vi.fn()} />
    );
    expect(container.innerHTML).toBe('');
    expect(fetchMock).not.toHaveBeenCalled();
    unmountModal();

    // 2. CheckoutPage renders sign-in gate instead of payment checkout when logged out
    const { unmount: unmountPage } = render(<CheckoutPage />);
    expect(screen.getByTestId('checkout-auth-required')).toBeInTheDocument();
    expect(screen.queryByTestId('nxp-shell-topbar')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    unmountPage();

    // 3. Clicking a paid plan on PricingSection while logged out redirects to /login instead of opening payment modal
    render(<PricingSection />);
    fireEvent.click(screen.getByRole('button', { name: /Subscribe with NexumPay/i }));
    expect(window.location.pathname).toBe('/login');
    expect(sessionStorage.getItem('redirect_after_login')).toBe('/checkout?plan=business&cycle=monthly');
    expect(screen.queryByTestId('nxp-shell-topbar')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('NexumPayCheckoutModal sends Bearer auth headers on all requests and keeps polling through transient HTTP 429', async () => {
    localStorage.setItem('token', 'secure-bearer-token');
    localStorage.setItem('user', JSON.stringify(makeOwner(ACTIVE_TENANT)));

    let statusCallCount = 0;
    const recordedAuthHeaders = [];
    const fetchMock = vi.fn((url, opts = {}) => {
      recordedAuthHeaders.push({ url: String(url), auth: opts?.headers?.Authorization || null });
      if (String(url).includes('/nexumpay/config-check')) {
        return jsonResponse({ configuration: { mode: 'live' } }, 200);
      }
      if (String(url).includes('/nexumpay/initiate')) {
        return jsonResponse(
          {
            success: true,
            status: 'PENDING',
            client_ref: 'NXP261224213000ABCDEF01',
            reference_id: 'uuid-1',
            amount: 30000,
          },
          200
        );
      }
      if (String(url).includes('/nexumpay/status/')) {
        statusCallCount += 1;
        if (statusCallCount === 1) {
          return jsonResponse({ success: false, code: 'TOO_MANY_REQUESTS', message: 'Too many requests' }, 429);
        }
        return jsonResponse(
          {
            success: true,
            status: 'SUCCESSFUL',
            transaction: {
              client_ref: 'NXP261224213000ABCDEF01',
              status: 'SUCCESSFUL',
              amount: 30000,
            },
          },
          200
        );
      }
      return jsonResponse({ success: true }, 200);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <NexumPayCheckoutModal
        isOpen={true}
        isModal={true}
        initialPlanId="business"
        initialBillingCycle="monthly"
        prefillCustomer={{
          name: 'Alice Owner',
          email: 'owner@acmemart.test',
          businessName: 'Acme Mart',
          phone: '0772123456',
        }}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Pay UGX/i }));

    // Wait for AWAITING_PIN state then trigger manual check #1 (HTTP 429) -> must NOT fail
    const checkBtn = await screen.findByRole('button', { name: /Check Status/i });
    fireEvent.click(checkBtn);
    await waitFor(() => expect(statusCallCount).toBe(1));
    expect(screen.queryByTestId('nxp-payment-error')).toBeNull();

    // Trigger manual check #2 (HTTP 200 SUCCESSFUL) once button re-enables -> completes cleanly
    const checkBtn2 = await screen.findByRole('button', { name: /I've Entered PIN — Check Status|Check Status/i }, { timeout: 2000 });
    fireEvent.click(checkBtn2);
    await waitFor(() => {
      expect(screen.getByText(/Payment Successful|Subscription Activated/i)).toBeInTheDocument();
    });

    // Every single payment fetch carried the Authorization Bearer token
    expect(recordedAuthHeaders.length).toBeGreaterThanOrEqual(4);
    recordedAuthHeaders.forEach((entry) => {
      expect(entry.auth).toBe('Bearer secure-bearer-token');
    });
  });
});
