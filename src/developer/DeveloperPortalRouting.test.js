import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import App from '../App';
import Dashboard from '../pages/Dashboard';
import DeveloperDashboard from './DeveloperDashboard';
import DeveloperPortal from './DeveloperPortal';
import DeveloperSubscriptions from './DeveloperSubscriptions';
import DeveloperPayments from './DeveloperPayments';
import DeveloperTenants from './DeveloperTenants';
import DeveloperTelemetry from './DeveloperTelemetry';
import DeveloperActivity from './DeveloperActivity';
import { can, isDeveloper, PERMISSIONS } from './developerPermissions';

function expectFlatCorners(el) {
  expect(el).toBeTruthy();
  expect(['0', '0px']).toContain(el.style.borderRadius);
}

const ACTIVE_TENANT = {
  id: 1,
  name: 'NK phones',
  email: 'nakibingecollins1@gmail.com',
  subscription_plan: 'business',
  subscription_status: 'active',
  subscription_expires_at: '2099-01-01T00:00:00.000Z',
  is_subscription_expired: false,
};

function makeDevUser(roles) {
  return {
    id: 1,
    name: 'Nakibinge Collins',
    email: 'nakibingecollins1@gmail.com',
    tenant_id: 1,
    roles,
    tenant: ACTIVE_TENANT,
  };
}

function mockFetch(ok = true) {
  globalThis.fetch = vi.fn((url) => {
    if (String(url).includes('/developer/dashboard/stats')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              tenants: { total: 1, active: 1, suspended: 0, cancelled: 0 },
              subscriptions: { total: 1, active: 1, trialing: 0, expired: 0 },
              telemetry_24h: { total_requests: 0, errors: 0, slow_requests: 0, avg_latency_ms: 0 },
              recent_errors: [],
              recent_activity: [],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
    }
    if (String(url).includes('/users/me')) {
      return Promise.resolve(new Response(JSON.stringify({ success: false }), { status: 401 }));
    }
    return Promise.resolve(
      new Response(JSON.stringify({ success: ok, data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
  });
}

describe('Developer Portal strict role+permission & no-URL access', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/overview');
    mockFetch();
  });

  test('enforces BOTH developer role and developer.portal.access permission', () => {
    const devWithPerms = makeDevUser([
      {
        name: 'developer',
        permissions: [{ name: PERMISSIONS.PORTAL_ACCESS }, { name: PERMISSIONS.TENANTS_VIEW }],
      },
    ]);
    expect(isDeveloper(devWithPerms)).toBe(true);
    expect(can(devWithPerms, PERMISSIONS.TENANTS_VIEW)).toBe(true);
    expect(can(devWithPerms, PERMISSIONS.ACTIVITY_VIEW)).toBe(false);

    // Role without permissions must be denied
    const devRoleOnly = makeDevUser([{ name: 'developer', permissions: [] }]);
    expect(isDeveloper(devRoleOnly)).toBe(false);
    expect(can(devRoleOnly, PERMISSIONS.TENANTS_VIEW)).toBe(false);

    // Non-developer role with permission must also be denied
    const nonDevWithPerm = makeDevUser([
      { name: 'owner', permissions: [{ name: PERMISSIONS.PORTAL_ACCESS }] },
    ]);
    expect(isDeveloper(nonDevWithPerm)).toBe(false);
  });

  test('shows top bar button only for user with developer role + permission and opens portal on click without URL route', async () => {
    const ownerOnly = makeDevUser([{ name: 'owner', permissions: [] }]);
    const { rerender } = render(
      <Dashboard user={ownerOnly} token="tok" onLogout={vi.fn()} onUserUpdate={vi.fn()} />
    );
    await screen.findByRole('button', { name: /Logout/i });
    expect(screen.queryByRole('button', { name: /Developer Portal/i })).not.toBeInTheDocument();

    const collinsUser = makeDevUser([
      { name: 'owner', permissions: [] },
      { name: 'developer', permissions: [{ name: PERMISSIONS.PORTAL_ACCESS }] },
    ]);
    rerender(
      <Dashboard user={collinsUser} token="tok" onLogout={vi.fn()} onUserUpdate={vi.fn()} />
    );

    const topBarBtn = await screen.findByRole('button', { name: /Developer Portal/i });
    expect(topBarBtn).toBeInTheDocument();
    expect(window.location.pathname).toBe('/overview');

    fireEvent.click(topBarBtn);

    expect(await screen.findByText(/Platform Ops Console/i)).toBeInTheDocument();
    expect(window.location.pathname).toBe('/overview');

    const switchBackBtn = screen.getByRole('button', { name: /Switch to Tenant App/i });
    fireEvent.click(switchBackBtn);
    expect(await screen.findByRole('button', { name: /Developer Portal/i })).toBeInTheDocument();
  }, 15000);

  test('navigating directly to /developer URL does NOT open the Developer Portal', () => {
    const collinsUser = makeDevUser([
      { name: 'owner', permissions: [] },
      { name: 'developer', permissions: [{ name: PERMISSIONS.PORTAL_ACCESS }] },
    ]);
    localStorage.setItem('user', JSON.stringify(collinsUser));
    localStorage.setItem('token', 'tok');
    window.history.replaceState(null, '', '/developer');

    render(<App />);

    expect(window.location.pathname).toBe('/overview');
    expect(screen.queryByText(/Platform Ops Console/i)).not.toBeInTheDocument();
  });

  test('displays active subscriptions count in overview, subscribed tenants in subscriptions, and plans + remaining days in tenants module', async () => {
    const devUser = makeDevUser([
      {
        name: 'developer',
        permissions: [
          { name: PERMISSIONS.PORTAL_ACCESS },
          { name: PERMISSIONS.SUBSCRIPTIONS_VIEW },
          { name: PERMISSIONS.TENANTS_VIEW },
        ],
      },
    ]);

    globalThis.fetch = vi.fn((url) => {
      const s = String(url);
      if (s.includes('/developer/dashboard/stats')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: {
                tenants: { total: 2, active: 2, suspended: 0, cancelled: 0 },
                subscriptions: { total: 1, active: 5, trialing: 0, expired: 0 },
                telemetry_24h: { total_requests: 0, errors: 0, slow_requests: 0, avg_latency_ms: 0 },
                recent_errors: [],
                recent_activity: [],
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }
      if (s.includes('/developer/subscriptions')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: [
                {
                  id: 1,
                  tenant_id: 5,
                  plan_name: 'Business Plus',
                  status: 'active',
                  effective_status: 'active',
                  max_users: 10,
                  max_products: 1000,
                  price: '50000.00',
                  currency: 'UGX',
                  billing_cycle: 'monthly',
                  expires_at: '2099-01-01T00:00:00.000Z',
                  remaining_days: 23,
                  tenant: { id: 5, name: 'ZZIWA AND SONS BEDDINGS', email: 'zziwa@gmail.com' },
                },
              ],
              pagination: { current_page: 1, per_page: 25, total: 1, last_page: 1 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }
      if (s.includes('/developer/tenants')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: [
                {
                  id: 1,
                  name: 'NK phones',
                  email: 'nakibingecollins1@gmail.com',
                  status: 'active',
                  plan_name: 'Business',
                  subscription_status: 'active',
                  subscription_expires_at: '2099-01-01T00:00:00.000Z',
                  remaining_days: 13,
                  users_count: 1,
                  products_count: 12,
                },
                {
                  id: 2,
                  name: 'MIREMBE BEDDINGS',
                  email: 'mirembe@gmail.com',
                  status: 'active',
                  plan_name: null,
                  subscription_status: 'inactive',
                  subscription_expires_at: null,
                  remaining_days: null,
                  created_at: new Date().toISOString(),
                  users_count: 1,
                  products_count: 0,
                },
                {
                  id: 3,
                  name: 'KAMPALA TECH HUB',
                  email: 'tech@kampala.ug',
                  status: 'active',
                  plan_name: 'Business Max',
                  subscription_status: 'active',
                  subscription_expires_at: '2099-01-01T00:00:00.000Z',
                  remaining_days: 28,
                  users_count: 4,
                  products_count: 45,
                },
              ],
              pagination: { current_page: 1, per_page: 25, total: 2, last_page: 1 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ success: true, data: [] }), { status: 200 }));
    });

    const { unmount } = render(
      <DeveloperDashboard user={devUser} token="tok" onNavigate={vi.fn()} onNotify={vi.fn()} />
    );
    expect(
      await screen.findByText((_, el) => el?.tagName === 'SPAN' && el.textContent.trim() === '5 subscribed')
    ).toBeInTheDocument();
    unmount();

    const subView = render(
      <DeveloperSubscriptions user={devUser} token="tok" onNotify={vi.fn()} />
    );
    expect(await screen.findByText('ZZIWA AND SONS BEDDINGS')).toBeInTheDocument();
    expect(screen.getByText('23 days left')).toBeInTheDocument();
    // Flat corners on subscription search, filters, plan, status, and remaining days
    expectFlatCorners(screen.getByTestId('dev-subs-search'));
    expectFlatCorners(screen.getByTestId('dev-subs-plan-filter'));
    expectFlatCorners(screen.getByTestId('dev-subs-status-filter'));
    expectFlatCorners(screen.getByTestId('dev-sub-plan-1'));
    expectFlatCorners(screen.getByTestId('dev-sub-status-1'));
    expectFlatCorners(screen.getByTestId('dev-sub-days-1'));
    const subPlanOptions = Array.from(screen.getByTestId('dev-subs-plan-filter').querySelectorAll('option')).map((o) => o.textContent);
    expect(subPlanOptions).toEqual(['All Plans', 'Free', 'Business', 'Business Plus', 'Business Max']);
    subView.unmount();

    const tenantsView = render(<DeveloperTenants user={devUser} token="tok" onNotify={vi.fn()} />);
    expect(await screen.findByText('NK phones')).toBeInTheDocument();
    expect(screen.getByText('13 days left')).toBeInTheDocument();

    // Every tenant must be attached to one of the 4 plans with remaining days (never No Plan / No active plan)
    expect(screen.queryByText('No Plan')).not.toBeInTheDocument();
    expect(screen.queryByText('No active plan')).not.toBeInTheDocument();
    const mirembeRow = screen.getByTestId('dev-tenant-row-2');
    expect(mirembeRow.textContent).toContain('Free');
    expect(mirembeRow.textContent).toContain('30 days left');

    const techRow = screen.getByTestId('dev-tenant-row-3');
    expect(techRow.textContent).toContain('Business Max');
    expect(techRow.textContent).toContain('28 days left');

    // Plan filter exposes the 4 canonical plans
    const planSelect = screen.getByLabelText('Filter by plan');
    const optionLabels = Array.from(planSelect.querySelectorAll('option')).map((o) => o.textContent);
    expect(optionLabels).toEqual(['All Plans', 'Free', 'Business', 'Business Plus', 'Business Max']);

    // Flat corners and crisp navy blue text on white background for tenant search & filters
    const tenantFilterControls = [
      screen.getByTestId('dev-tenants-search'),
      screen.getByTestId('dev-tenants-status-filter'),
      planSelect,
      screen.getByTestId('dev-tenants-date-from'),
      screen.getByTestId('dev-tenants-date-to'),
    ];
    tenantFilterControls.forEach((el) => {
      expectFlatCorners(el);
      expect(el.style.color).toBe('rgb(11, 31, 58)');
      expect(el.style.backgroundColor).toBe('rgb(255, 255, 255)');
    });
    expectFlatCorners(screen.getByTestId('dev-tenant-status-1'));
    expectFlatCorners(screen.getByTestId('dev-tenant-plan-1'));
    expectFlatCorners(screen.getByTestId('dev-tenant-days-1'));

    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const cssText = fs.readFileSync(path.resolve(currentDir, '../index.css'), 'utf8');
    expect(cssText).toContain('html[data-theme="dark"] .dev-portal-shell select');
    expect(cssText).toMatch(/\.dev-filter-toolbar select[\s\S]*?color:\s*#0B1F3A\s*!important;/);
    tenantsView.unmount();

    // Flat corners on Telemetry & Activity search and filters
    const telemetryView = render(<DeveloperTelemetry user={devUser} token="tok" onNotify={vi.fn()} />);
    expectFlatCorners(screen.getByTestId('dev-telemetry-search'));
    expectFlatCorners(screen.getByTestId('dev-telemetry-method-filter'));
    expectFlatCorners(screen.getByTestId('dev-telemetry-status-filter'));
    telemetryView.unmount();

    const activityView = render(<DeveloperActivity user={devUser} token="tok" onNotify={vi.fn()} />);
    expectFlatCorners(screen.getByTestId('dev-activity-search'));
    expectFlatCorners(screen.getByTestId('dev-activity-severity-filter'));
    expectFlatCorners(screen.getByTestId('dev-activity-outcome-filter'));
    activityView.unmount();
  });

  test('DeveloperDashboard and DeveloperPayments display failed customer payment attempts with failure reasons', async () => {
    const devUser = makeDevUser([
      {
        name: 'developer',
        permissions: [
          { name: PERMISSIONS.PORTAL_ACCESS },
          { name: PERMISSIONS.SUBSCRIPTIONS_VIEW },
        ],
      },
    ]);

    const failedPayment = {
      id: 'nexumpay-44',
      gateway: 'nexumpay',
      gateway_label: 'NexumPay',
      reference_id: 'ref-uuid-44',
      client_ref: 'NXP261214001',
      tenant_id: 5,
      tenant_name: 'Kampala Mart',
      business_name: 'Kampala Mart',
      customer_name: 'Peter Mukasa',
      customer_email: 'peter@kampalamart.ug',
      phone_number: '0772999888',
      network: 'MTN Mobile Money',
      plan_id: 'business',
      plan_name: 'Business Plan',
      billing_cycle: 'monthly',
      amount: 2000,
      currency: 'UGX',
      status: 'FAILED',
      status_category: 'failed',
      failure_reason: 'Insufficient Mobile Money balance. Please try again later.',
      created_at: '2026-12-14T18:30:00Z',
    };

    globalThis.fetch = vi.fn((url) => {
      const target = String(url);
      if (target.includes('/developer/dashboard/stats')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: {
                tenants: { total: 2, active: 2, suspended: 0, cancelled: 0 },
                subscriptions: { total: 2, active: 2, trialing: 0, expired: 0 },
                payments: { total: 3, failed: 1, failed_24h: 1, successful: 2, pending: 0 },
                telemetry_24h: { total_requests: 12, errors: 0, slow_requests: 0, avg_latency_ms: 42 },
                recent_errors: [],
                recent_activity: [],
                recent_failed_payments: [failedPayment],
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }
      if (target.includes('/developer/payments')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: [failedPayment],
              summary: { total: 3, failed: 1, failed_24h: 1, successful: 2, pending: 0 },
              pagination: { current_page: 1, per_page: 25, total: 1, last_page: 1 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ success: true, data: [] }), { status: 200 }));
    });

    const onNavigate = vi.fn();
    const dashView = render(
      <DeveloperDashboard user={devUser} token="tok" onNavigate={onNavigate} onNotify={vi.fn()} />
    );

    const kpiCard = await screen.findByTestId('dev-failed-payments-kpi');
    expect(kpiCard.textContent).toContain('Failed Payments');
    expect(kpiCard.textContent).toContain('1');

    const recentPanel = screen.getByTestId('dev-recent-failed-payments');
    expect(recentPanel.textContent).toContain('Peter Mukasa');
    expect(recentPanel.textContent).toContain('Kampala Mart');
    expect(recentPanel.textContent).toContain('Insufficient Mobile Money balance');

    fireEvent.click(kpiCard);
    expect(onNavigate).toHaveBeenCalledWith('payments');
    dashView.unmount();

    render(<DeveloperPayments token="tok" onNotify={vi.fn()} />);
    const row = await screen.findByTestId('dev-payment-row-nexumpay-44');
    expect(row.textContent).toContain('Peter Mukasa');
    expect(row.textContent).toContain('Business Plan');
    expect(row.textContent).toContain('Insufficient Mobile Money balance');
    expect(screen.getByTestId('dev-payments-failed-count')).toHaveTextContent('1');
  });

  test('DeveloperPortal Reviews module lets developers inspect customer feedback, add review notes, and update status', async () => {
    const devUser = makeDevUser([
      {
        name: 'developer',
        permissions: [{ name: PERMISSIONS.PORTAL_ACCESS }],
      },
    ]);

    let reviewItem = {
      id: 91,
      tenant_id: 5,
      user_id: 12,
      rating: 4,
      category: 'feature_request',
      comment: 'Love the mobile POS, please add WhatsApp receipt sharing.',
      review_status: 'new',
      developer_notes: null,
      reviewed_by: null,
      reviewed_at: null,
      created_at: '2027-01-01T10:00:00Z',
      tenant: { id: 5, name: 'Entebbe Electronics', email: 'shop@entebbe.ug', phone: '0704276760', subscription_plan: 'business_plus' },
      user: { id: 12, name: 'Grace Namono', email: 'grace@entebbe.ug' },
      reviewer: null,
    };
    const reviewRequests = [];

    globalThis.fetch = vi.fn((url, opts = {}) => {
      const target = String(url);
      const method = (opts.method || 'GET').toUpperCase();

      if (target.includes('/developer/dashboard/stats')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: {
                tenants: { total: 2, active: 2, suspended: 0, cancelled: 0 },
                subscriptions: { total: 2, active: 2, trialing: 0, expired: 0 },
                payments: { total: 0, failed: 0, failed_24h: 0, successful: 0, pending: 0 },
                feedback: { total: 1, average_rating: 4.0, unreviewed: 1, reviewed: 0, resolved: 0, five_star: 0, low_rating: 0 },
                telemetry_24h: { total_requests: 0, errors: 0, slow_requests: 0, avg_latency_ms: 0 },
                recent_errors: [],
                recent_activity: [],
                recent_failed_payments: [],
                recent_feedback: [reviewItem],
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }

      if (target.includes('/developer/feedback/91/review') && method === 'PATCH') {
        const body = JSON.parse(opts.body);
        reviewRequests.push(body);
        reviewItem = {
          ...reviewItem,
          review_status: body.review_status,
          developer_notes: body.developer_notes,
          reviewed_by: devUser.id,
          reviewed_at: '2027-01-01T11:05:00Z',
          reviewer: { id: devUser.id, name: devUser.name, email: devUser.email },
        };
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              message: 'Feedback review saved successfully.',
              data: reviewItem,
              summary: {
                total: 1,
                average_rating: 4.0,
                unreviewed: 0,
                reviewed: 0,
                resolved: 1,
                five_star: 0,
                low_rating: 0,
                distribution: { 5: 0, 4: 1, 3: 0, 2: 0, 1: 0 },
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }

      if (target.includes('/developer/feedback')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: [reviewItem],
              summary: {
                total: 1,
                average_rating: 4.0,
                unreviewed: reviewItem.review_status === 'new' ? 1 : 0,
                reviewed: reviewItem.review_status === 'reviewed' ? 1 : 0,
                resolved: reviewItem.review_status === 'resolved' ? 1 : 0,
                five_star: 0,
                low_rating: 0,
                distribution: { 5: 0, 4: 1, 3: 0, 2: 0, 1: 0 },
              },
              pagination: { current_page: 1, per_page: 25, total: 1, last_page: 1 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }

      return Promise.resolve(new Response(JSON.stringify({ success: true, data: [] }), { status: 200 }));
    });

    // 1. Open DeveloperPortal and navigate to Reviews from the sidebar
    render(<DeveloperPortal user={devUser} token="tok" onLogout={vi.fn()} onSwitchToApp={vi.fn()} />);

    const kpiCard = await screen.findByTestId('dev-reviews-kpi');
    expect(kpiCard.textContent).toContain('4.0 ★');
    expect(kpiCard.textContent).toContain('1 Pending');

    const reviewsNavBtn = screen.getByTestId('dev-nav-reviews');
    fireEvent.click(reviewsNavBtn);

    await screen.findByTestId('developer-reviews-view');
    const row = await screen.findByTestId('dev-review-row-91');
    expect(row.textContent).toContain('Entebbe Electronics');
    expect(row.textContent).toContain('Grace Namono');
    expect(row.textContent).toContain('Love the mobile POS, please add WhatsApp receipt sharing.');
    expect(screen.getByTestId('dev-review-status-91')).toHaveTextContent('Pending Review');
    expect(screen.getByTestId('dev-reviews-unreviewed-count')).toHaveTextContent('1');

    // Flat corners on search, filters, and badges
    expectFlatCorners(screen.getByTestId('dev-reviews-search'));
    expectFlatCorners(screen.getByTestId('dev-reviews-status-filter'));
    expectFlatCorners(screen.getByTestId('dev-reviews-rating-filter'));
    expectFlatCorners(screen.getByTestId('dev-reviews-category-filter'));
    expectFlatCorners(screen.getByTestId('dev-review-status-91'));
    expectFlatCorners(screen.getByTestId('dev-review-rating-91'));

    // 2. Open Review modal, set status to Resolved + add developer notes, and save
    fireEvent.click(screen.getByTestId('dev-review-open-91'));
    fireEvent.change(screen.getByTestId('dev-review-modal-status'), { target: { value: 'resolved' } });
    fireEvent.change(screen.getByTestId('dev-review-modal-notes'), {
      target: { value: 'Scheduled WhatsApp receipt sharing for next sprint.' },
    });
    fireEvent.click(screen.getByTestId('dev-review-modal-save'));

    await waitFor(() => {
      expect(reviewRequests).toHaveLength(1);
    });
    await waitFor(() => {
      expect(screen.queryByTestId('dev-review-modal-save')).not.toBeInTheDocument();
    });
    expect(reviewRequests).toEqual([
      {
        review_status: 'resolved',
        developer_notes: 'Scheduled WhatsApp receipt sharing for next sprint.',
      },
    ]);
    expect(screen.getByTestId('dev-review-row-91')).toHaveTextContent(
      /Scheduled WhatsApp receipt sharing for next sprint/i
    );
    expect(screen.getByTestId('dev-review-status-91')).toHaveTextContent('Resolved');
    expect(screen.getByTestId('dev-reviews-unreviewed-count')).toHaveTextContent('0');
    expect(screen.getByTestId('dev-reviews-resolved-count')).toHaveTextContent('1');
  });
});
