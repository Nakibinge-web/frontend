import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  __resetNetworkStatusForTests,
  getEffectiveOnline,
  isEffectiveOffline,
  verifyConnectivity,
} from './networkStatus';
import { isBrowserOffline } from './offlineStore';
import { useOnlineStatus } from '../hooks/usePwa';
import AuthPage from '../pages/AuthPage';
import Dashboard from '../pages/Dashboard';

function setNavigatorOnline(value) {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value,
  });
}

function ProbeStatusHarness() {
  const isOnline = useOnlineStatus({
    enableAutoProbe: true,
    probeOptions: { apiUrl: 'http://localhost:8000/api', retries: 1, retryDelayMs: 5 },
  });
  return <div data-testid="net-state">{isOnline ? 'ONLINE' : 'OFFLINE'}</div>;
}

describe('Mobile Data (Airtel/Cellular) & Wi-Fi Connectivity Resilience', () => {
  beforeEach(() => {
    __resetNetworkStatusForTests();
    localStorage.clear();
    sessionStorage.clear();
    setNavigatorOnline(true);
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
  });

  afterEach(() => {
    cleanup();
    setNavigatorOnline(true);
    __resetNetworkStatusForTests();
    vi.restoreAllMocks();
  });

  test('auto-recovers to ONLINE when mobile browser falsely reports navigator.onLine = false on active mobile data', async () => {
    setNavigatorOnline(false);

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true, status: 'ok' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    render(<ProbeStatusHarness />);

    await waitFor(() => {
      expect(screen.getByTestId('net-state')).toHaveTextContent('ONLINE');
    });
    expect(getEffectiveOnline()).toBe(true);
    expect(isEffectiveOffline()).toBe(false);
    expect(isBrowserOffline()).toBe(false);
  });

  test('stays ONLINE during Wi-Fi to mobile-data handover when browser fires offline event but backend responds', async () => {
    setNavigatorOnline(true);

    let attempts = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      attempts += 1;
      // First attempt simulates brief handover packet drop; retry succeeds on Airtel mobile data
      if (attempts === 1) {
        throw new TypeError('Failed to fetch');
      }
      return new Response(JSON.stringify({ ok: true, status: 'ok' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    render(<ProbeStatusHarness />);
    expect(screen.getByTestId('net-state')).toHaveTextContent('ONLINE');

    setNavigatorOnline(false);
    await act(async () => {
      window.dispatchEvent(new Event('offline'));
    });

    await waitFor(() => {
      expect(attempts).toBeGreaterThanOrEqual(2);
    });
    expect(screen.getByTestId('net-state')).toHaveTextContent('ONLINE');
    expect(isBrowserOffline()).toBe(false);
  });

  test('rejects carrier captive-portal HTML pages and genuine network failures as OFFLINE', async () => {
    setNavigatorOnline(false);

    // 1. Carrier "out of bundle / buy data" HTML captive portal must NOT be treated as online
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('<html><body>Buy Airtel Daily Bundle</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      })
    );

    const captiveResult = await verifyConnectivity({
      apiUrl: 'http://localhost:8000/api',
      retries: 0,
    });
    expect(captiveResult).toBe(false);
    expect(isEffectiveOffline()).toBe(true);

    // 2. Genuine network failure (airplane mode / zero signal)
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const failedResult = await verifyConnectivity({
      apiUrl: 'http://localhost:8000/api',
      retries: 0,
    });
    expect(failedResult).toBe(false);
    expect(isEffectiveOffline()).toBe(true);
  });

  test('AuthPage allows signing in on mobile data even when navigator.onLine is falsely false', async () => {
    setNavigatorOnline(false);

    const onAuthSuccess = vi.fn();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          token: 'mobile-data-tok',
          user: {
            id: 1,
            tenant_id: 10,
            name: 'Collins Owner',
            email: 'collins@shop.ug',
            roles: [{ name: 'owner' }],
            tenant: {
              id: 10,
              name: 'Kampala Shop',
              subscription_plan: 'business',
              subscription_status: 'active',
              subscription_expires_at: '2099-01-01T00:00:00.000Z',
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    render(<AuthPage onAuthSuccess={onAuthSuccess} initialMode="login" />);

    fireEvent.change(screen.getByPlaceholderText(/Email or username/i), {
      target: { value: 'collins@shop.ug' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Password/i), {
      target: { value: 'Password1!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));

    await waitFor(() => {
      expect(onAuthSuccess).toHaveBeenCalledTimes(1);
    });
    expect(fetchSpy).toHaveBeenCalled();
    expect(screen.queryByText(/You are currently offline/i)).not.toBeInTheDocument();
    // Successful server response clears the false-offline flag for the rest of the app
    expect(isBrowserOffline()).toBe(false);
  });

  test('Dashboard Retry Connection button probes /api/health and unlocks modules when mobile data works', async () => {
    setNavigatorOnline(false);
    window.history.pushState(null, '', '/purchases');

    const user = {
      id: 1,
      tenant_id: 42,
      name: 'Owner',
      email: 'owner@shop.ug',
      role: 'owner',
      roles: [{ name: 'owner' }],
      tenant: {
        id: 42,
        name: 'Entebbe Mart',
        subscription_status: 'active',
        subscription_plan: 'business_plus',
        subscription_expires_at: '2099-01-01T00:00:00.000Z',
      },
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.includes('/health')) {
        return new Response(JSON.stringify({ ok: true, status: 'ok' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ success: true, data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    render(
      <Dashboard
        user={user}
        token="tok"
        onLogout={vi.fn()}
        onUserUpdate={vi.fn()}
      />
    );

    // Starts in offline gate (test mode disables mount auto-probe until clicked)
    expect(await screen.findByTestId('online-only-gate')).toBeInTheDocument();
    const retryBtn = screen.getByTestId('gate-retry-connection-btn');
    fireEvent.click(retryBtn);

    // Clicking Retry Connection verifies /api/health over mobile data and unlocks Purchases immediately
    await waitFor(() => {
      expect(screen.queryByTestId('online-only-gate')).not.toBeInTheDocument();
    });
    expect(isBrowserOffline()).toBe(false);
  });

  test('Dashboard uses compact /notifications/summary on bell refresh and eliminates 10s report polling', async () => {
    setNavigatorOnline(true);
    window.history.pushState(null, '', '/overview');

    const user = {
      id: 1,
      tenant_id: 42,
      name: 'Owner',
      email: 'owner@shop.ug',
      role: 'owner',
      roles: [{ name: 'owner' }],
      tenant: {
        id: 42,
        name: 'Entebbe Mart',
        subscription_status: 'active',
        subscription_plan: 'business_plus',
        subscription_expires_at: '2099-01-01T00:00:00.000Z',
      },
    };

    let notificationSummaryCalls = 0;
    let productsCalls = 0;
    let checkDueCalls = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.includes('/notifications/summary')) {
        notificationSummaryCalls += 1;
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              low_stock_count: 1,
              low_stock: [{ id: 9, name: 'Sugar 1kg', stock: 2, unit: 'kg', reorder_level: 10 }],
              recent_sales: [],
              recent_purchases: [],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (u.includes('/products?')) {
        productsCalls += 1;
      }
      if (u.includes('/report-preferences/check-due')) {
        checkDueCalls += 1;
        return new Response(JSON.stringify({ success: true, generated: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ success: true, data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    render(<Dashboard user={user} token="tok" onLogout={vi.fn()} onUserUpdate={vi.fn()} />);

    // Wait for initial mount fetches
    await waitFor(() => {
      expect(productsCalls).toBeGreaterThanOrEqual(1);
      expect(checkDueCalls).toBe(1);
    });

    const initialProductsCalls = productsCalls;

    // Open Notification Bell -> triggers compact /notifications/summary instead of re-fetching /products
    fireEvent.click(screen.getByLabelText('Notifications'));
    await waitFor(() => {
      expect(notificationSummaryCalls).toBeGreaterThanOrEqual(1);
    });
    expect(await screen.findByText('Sugar 1kg')).toBeInTheDocument();
    expect(productsCalls).toBe(initialProductsCalls);
  });
});
