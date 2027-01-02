import React, { useState, useEffect, useCallback } from 'react';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';
import developerApi from './developerApi';
import { can, PERMISSIONS } from './developerPermissions';
import { formatDate } from '../utils/dateFormat';

const FOUR_PLANS = [
  {
    name: 'Free',
    price: 'UGX 0 (30 Days)',
    summary: 'Up to 500 products • Unlimited users • All modules',
  },
  {
    name: 'Business',
    price: 'UGX 30,000 / mo • UGX 300,000 / yr',
    summary: 'Up to 500 products • 10 users • Core POS & Stock',
  },
  {
    name: 'Business Plus',
    price: 'UGX 50,000 / mo • UGX 500,000 / yr',
    summary: 'Up to 1,000 products • 20 users • CRM, Suppliers & Documents',
  },
  {
    name: 'Business Max',
    price: 'UGX 100,000 / mo • UGX 1,000,000 / yr',
    summary: 'Unlimited products & users • All modules + AI Assistant',
  },
];

function resolveTenantPlanName(tenant) {
  const raw = String(
    tenant?.plan_name || tenant?.subscription?.plan_name || tenant?.subscription_plan || ''
  )
    .trim()
    .toLowerCase()
    .replace(/\s+plan$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');

  if (!raw || raw === 'free' || raw === 'trial' || raw === 'free trial' || raw === 'trialing') {
    return 'Free';
  }
  if (raw === 'starter' || raw === 'business') return 'Business';
  if (raw === 'business plus' || raw === 'business plus (b+)' || raw === 'b+' || raw === 'business+' || raw === 'professional') {
    return 'Business Plus';
  }
  if (raw === 'business max' || raw === 'business max (bmax)' || raw === 'bmax' || raw === 'b max' || raw === 'enterprise') {
    return 'Business Max';
  }
  return 'Free';
}

function resolveTenantExpiry(tenant) {
  const explicit = tenant?.subscription_expires_at || tenant?.subscription?.expires_at || null;
  if (explicit) {
    const parsed = new Date(explicit);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const status = String(tenant?.subscription_status || tenant?.subscription?.status || '').toLowerCase();
  if (['expired', 'canceled', 'cancelled', 'suspended', 'past_due'].includes(status)) {
    return null;
  }
  if (tenant?.created_at) {
    const created = new Date(tenant.created_at);
    if (!Number.isNaN(created.getTime())) {
      return new Date(created.getTime() + 30 * 24 * 60 * 60 * 1000);
    }
  }
  return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
}

function resolveTenantRemainingDays(tenant) {
  const status = String(tenant?.subscription_status || tenant?.subscription?.status || '').toLowerCase();
  if (['expired', 'canceled', 'cancelled', 'suspended', 'past_due'].includes(status)) {
    return 0;
  }
  if (tenant?.remaining_days !== undefined && tenant?.remaining_days !== null) {
    const n = Number(tenant.remaining_days);
    if (Number.isFinite(n)) return Math.max(0, Math.ceil(n));
  }
  if (tenant?.remaining_subscription_days !== undefined && tenant?.remaining_subscription_days !== null) {
    const n = Number(tenant.remaining_subscription_days);
    if (Number.isFinite(n)) return Math.max(0, Math.ceil(n));
  }
  const expiry = resolveTenantExpiry(tenant);
  if (!expiry) return 0;
  const diffMs = expiry.getTime() - Date.now();
  return diffMs > 0 ? Math.ceil(diffMs / 86400000) : 0;
}

function getPlanBadgeVariant(planName) {
  if (planName === 'Business Max') return 'success';
  if (planName === 'Business Plus') return 'primary';
  if (planName === 'Business') return 'info';
  return 'neutral';
}

export default function DeveloperTenants({ user, token, onNotify }) {
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ current_page: 1, total: 0, last_page: 1, per_page: 25 });
  
  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  // Modals
  const [selectedTenant, setSelectedTenant] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [statusModalTenant, setStatusModalTenant] = useState(null);
  const [newStatus, setNewStatus] = useState('suspended');
  const [statusReason, setStatusReason] = useState('');
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [statusError, setStatusError] = useState(null);

  // Assign / Change Plan Modal
  const [planModalTenant, setPlanModalTenant] = useState(null);
  const [selectedPlanName, setSelectedPlanName] = useState('Free');
  const [planCycle, setPlanCycle] = useState('monthly');
  const [planReason, setPlanReason] = useState('');
  const [planSaving, setPlanSaving] = useState(false);
  const [planError, setPlanError] = useState(null);

  const fetchTenants = useCallback(async () => {
    try {
      setLoading(true);
      const res = await developerApi.getTenants(token, {
        search,
        status: statusFilter,
        plan: planFilter,
        date_from: dateFrom,
        date_to: dateTo,
        page,
        per_page: 25,
      });

      if (res.success) {
        setTenants(res.data || []);
        if (res.pagination) {
          setPagination(res.pagination);
        }
      } else {
        onNotify(res.message || 'Failed to fetch tenants.', 'error');
      }
    } catch (err) {
      onNotify(err.message || 'Error communicating with tenant directory.', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, search, statusFilter, planFilter, dateFrom, dateTo, page, onNotify]);

  useEffect(() => {
    fetchTenants();
  }, [fetchTenants]);

  const handleViewDetails = async (tenantId) => {
    try {
      setDetailsLoading(true);
      setSelectedTenant({ id: tenantId, loading: true });
      const res = await developerApi.getTenant(token, tenantId);
      if (res.success && res.data) {
        setSelectedTenant(res.data);
      } else {
        onNotify(res.message || 'Could not load tenant details.', 'error');
        setSelectedTenant(null);
      }
    } catch (err) {
      onNotify(err.message || 'Failed to fetch tenant profile.', 'error');
      setSelectedTenant(null);
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleOpenStatusModal = (tenant) => {
    setStatusModalTenant(tenant);
    setNewStatus(tenant.status === 'active' ? 'suspended' : 'active');
    setStatusReason('');
    setStatusError(null);
  };

  const handleSaveStatus = async () => {
    if (!statusModalTenant) return;
    try {
      setStatusUpdating(true);
      setStatusError(null);
      const res = await developerApi.updateTenantStatus(
        token,
        statusModalTenant.id,
        newStatus,
        statusReason || null
      );

      if (res.success) {
        onNotify(`Tenant ${statusModalTenant.name} is now ${newStatus}.`, 'success');
        setStatusModalTenant(null);
        fetchTenants();
        if (selectedTenant && selectedTenant.id === statusModalTenant.id) {
          handleViewDetails(statusModalTenant.id);
        }
      } else {
        setStatusError(res.message || 'Failed to update status.');
      }
    } catch (err) {
      setStatusError(err.message || 'Failed to update tenant status.');
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleOpenPlanModal = (tenant) => {
    setPlanModalTenant(tenant);
    setSelectedPlanName(resolveTenantPlanName(tenant));
    setPlanCycle(tenant.subscription?.billing_cycle === 'yearly' ? 'yearly' : 'monthly');
    setPlanReason('');
    setPlanError(null);
  };

  const handleSavePlan = async () => {
    if (!planModalTenant) return;
    try {
      setPlanSaving(true);
      setPlanError(null);
      const res = await developerApi.changePlan(token, planModalTenant.id, {
        plan_name: selectedPlanName,
        billing_cycle: planCycle,
        reason: planReason || `Attached tenant to ${selectedPlanName} plan from Tenant Directory`,
      });
      if (res.success) {
        onNotify(`Tenant ${planModalTenant.name} is now on the ${selectedPlanName} plan.`, 'success');
        setPlanModalTenant(null);
        fetchTenants();
        if (selectedTenant && selectedTenant.id === planModalTenant.id) {
          handleViewDetails(planModalTenant.id);
        }
      } else {
        setPlanError(res.message || 'Failed to update tenant plan.');
      }
    } catch (err) {
      setPlanError(err.message || 'Failed to update tenant plan.');
    } finally {
      setPlanSaving(false);
    }
  };

  const canManage = can(user, PERMISSIONS.TENANTS_MANAGE);
  const canManageSubscriptions = can(user, PERMISSIONS.SUBSCRIPTIONS_MANAGE);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Title & Stats */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: 700, color: '#0f172a', margin: '0 0 4px 0' }}>
            Tenant Directory
          </h1>
          <p style={{ fontSize: '13.5px', color: '#64748b', margin: 0 }}>
            Inspect all registered organizations, subscription entitlements, and operational states across the platform.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={fetchTenants} loading={loading}>
          ↻ Refresh Directory
        </Button>
      </div>

      {/* Filter Toolbar */}
      <div
        className="dev-filter-toolbar"
        style={{
          backgroundColor: '#ffffff',
          borderRadius: 0,
          border: '1px solid #e2e8f0',
          padding: '16px',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '12px',
          alignItems: 'center',
        }}
      >
        {/* Search */}
        <div style={{ flex: '1 1 240px', minWidth: '200px' }}>
          <input
            type="text"
            className="dev-filter-control"
            data-testid="dev-tenants-search"
            placeholder="Search by name, email, or TIN..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: 0,
              border: '1px solid #cbd5e1',
              fontSize: '13.5px',
              boxSizing: 'border-box',
              backgroundColor: '#ffffff',
              color: '#0B1F3A',
            }}
          />
        </div>

        {/* Status Filter */}
        <div style={{ width: '150px' }}>
          <select
            aria-label="Filter by status"
            className="dev-filter-control"
            data-testid="dev-tenants-status-filter"
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            style={{
              width: '100%',
              padding: '8px 10px',
              borderRadius: 0,
              border: '1px solid #cbd5e1',
              fontSize: '13.5px',
              backgroundColor: '#ffffff',
              color: '#0B1F3A',
            }}
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        {/* Plan Filter */}
        <div style={{ width: '165px' }}>
          <select
            aria-label="Filter by plan"
            className="dev-filter-control"
            data-testid="dev-tenants-plan-filter"
            value={planFilter}
            onChange={(e) => { setPlanFilter(e.target.value); setPage(1); }}
            style={{
              width: '100%',
              padding: '8px 10px',
              borderRadius: 0,
              border: '1px solid #cbd5e1',
              fontSize: '13.5px',
              backgroundColor: '#ffffff',
              color: '#0B1F3A',
            }}
          >
            <option value="">All Plans</option>
            {FOUR_PLANS.map((p) => (
              <option key={p.name} value={p.name}>{p.name}</option>
            ))}
          </select>
        </div>

        {/* Date From */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '12px', color: '#0B1F3A', fontWeight: 500 }}>From:</span>
          <input
            type="date"
            className="dev-filter-control"
            data-testid="dev-tenants-date-from"
            value={dateFrom}
            onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
            style={{
              padding: '7px 8px',
              borderRadius: 0,
              border: '1px solid #cbd5e1',
              fontSize: '12.5px',
              backgroundColor: '#ffffff',
              color: '#0B1F3A',
            }}
          />
        </div>

        {/* Date To */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '12px', color: '#0B1F3A', fontWeight: 500 }}>To:</span>
          <input
            type="date"
            className="dev-filter-control"
            data-testid="dev-tenants-date-to"
            value={dateTo}
            onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
            style={{
              padding: '7px 8px',
              borderRadius: 0,
              border: '1px solid #cbd5e1',
              fontSize: '12.5px',
              backgroundColor: '#ffffff',
              color: '#0B1F3A',
            }}
          />
        </div>

        {(search || statusFilter || planFilter || dateFrom || dateTo) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearch('');
              setStatusFilter('');
              setPlanFilter('');
              setDateFrom('');
              setDateTo('');
              setPage(1);
            }}
          >
            Reset Filters
          </Button>
        )}
      </div>

      {/* Tenants Table */}
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: 0,
        border: '1px solid #e2e8f0',
        overflow: 'hidden',
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
      }}>
        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#64748b', fontSize: '14px' }}>
            Loading tenant directory...
          </div>
        ) : tenants.length === 0 ? (
          <div style={{ padding: '30px' }}>
            <EmptyState
              title="No tenants found"
              description="No organizations match your current search criteria or filter parameters."
            />
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '700px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  <th style={{ padding: '12px 16px' }}>Tenant ID</th>
                  <th style={{ padding: '12px 16px' }}>Organization</th>
                  <th style={{ padding: '12px 16px' }}>Status</th>
                  <th style={{ padding: '12px 16px' }}>Plan</th>
                  <th style={{ padding: '12px 16px' }}>Remaining Days</th>
                  <th style={{ padding: '12px 16px' }}>Metrics</th>
                  <th style={{ padding: '12px 16px' }}>Created</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {tenants.map((t, idx) => {
                  const statusVariant = t.status === 'active' ? 'success' : (t.status === 'suspended' ? 'warning' : 'danger');
                  const planName = resolveTenantPlanName(t);
                  const expiryDate = resolveTenantExpiry(t);
                  const remainingDays = resolveTenantRemainingDays(t);

                  return (
                    <tr
                      key={t.id}
                      data-testid={`dev-tenant-row-${t.id}`}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        backgroundColor: idx % 2 === 0 ? '#ffffff' : '#fafafa',
                        fontSize: '13.5px',
                        color: '#334155',
                      }}
                    >
                      <td style={{ padding: '12px 16px', fontWeight: 600, color: '#64748b' }}>
                        #{t.id}
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{t.name}</div>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>{t.email || t.phone || 'No direct email'}</div>
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <Badge
                          variant={statusVariant}
                          data-testid={`dev-tenant-status-${t.id}`}
                          style={{ borderRadius: 0 }}
                        >
                          {t.status || 'active'}
                        </Badge>
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <Badge
                          variant={getPlanBadgeVariant(planName)}
                          data-testid={`dev-tenant-plan-${t.id}`}
                          style={{ borderRadius: 0 }}
                        >
                          {planName}
                        </Badge>
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: '12.5px' }}>
                        {remainingDays <= 0 ? (
                          <Badge
                            variant="danger"
                            data-testid={`dev-tenant-days-${t.id}`}
                            style={{ borderRadius: 0 }}
                          >
                            Expired (0 days)
                          </Badge>
                        ) : (
                          <div>
                            <Badge
                              variant={remainingDays <= 7 ? 'warning' : 'success'}
                              data-testid={`dev-tenant-days-${t.id}`}
                              style={{ borderRadius: 0 }}
                            >
                              {remainingDays} {remainingDays === 1 ? 'day' : 'days'} left
                            </Badge>
                            {expiryDate && (
                              <div style={{ fontSize: '11px', color: '#64748b', marginTop: '3px' }}>
                                Exp: {formatDate(expiryDate)}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: '12.5px', color: '#475569' }}>
                        <span>{t.users_count ?? 0} users</span> • <span>{t.products_count ?? 0} products</span>
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: '12px', color: '#64748b' }}>
                        {t.created_at ? formatDate(t.created_at, '-') : '-'}
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '6px' }}>
                          <Button variant="secondary" size="sm" onClick={() => handleViewDetails(t.id)}>
                            Inspect
                          </Button>
                          {canManageSubscriptions && (
                            <Button variant="primary" size="sm" onClick={() => handleOpenPlanModal(t)}>
                              Plan
                            </Button>
                          )}
                          {canManage && (
                            <Button
                              variant={t.status === 'suspended' ? 'success' : 'danger'}
                              size="sm"
                              onClick={() => handleOpenStatusModal(t)}
                            >
                              {t.status === 'suspended' ? 'Activate' : 'Suspend'}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {pagination.total > pagination.per_page && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderTop: '1px solid #f1f5f9', fontSize: '13px', color: '#64748b' }}>
            <span>
              Showing Page <strong>{pagination.current_page}</strong> of <strong>{pagination.last_page}</strong> ({pagination.total} total tenants)
            </span>
            <div style={{ display: 'flex', gap: '6px' }}>
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
              >
                ‹ Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= pagination.last_page}
                onClick={() => setPage(p => p + 1)}
              >
                Next ›
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Tenant Details Modal */}
      {selectedTenant && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedTenant(null)}
          title={`Tenant Profile: ${selectedTenant.name || 'Loading...'}`}
          size="lg"
        >
          {detailsLoading ? (
            <div style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
              Loading detailed tenant metadata...
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {/* Top Banner */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px', backgroundColor: '#f8fafc', borderRadius: 0, border: '1px solid #e2e8f0' }}>
                <div>
                  <div style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>{selectedTenant.name}</div>
                  <div style={{ fontSize: '13px', color: '#64748b' }}>
                    Tenant ID #{selectedTenant.id} • Registered {formatDate(selectedTenant.created_at)}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <Badge variant={selectedTenant.status === 'active' ? 'success' : 'warning'} style={{ borderRadius: 0 }}>
                    {selectedTenant.status}
                  </Badge>
                  {canManage && (
                    <Button variant="secondary" size="sm" onClick={() => handleOpenStatusModal(selectedTenant)}>
                      Change Status
                    </Button>
                  )}
                </div>
              </div>

              {/* Metrics Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px' }}>
                <div style={{ padding: '12px', borderRadius: 0, backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                  <div style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Users</div>
                  <div style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                    {selectedTenant.metrics?.users_count ?? 0}
                  </div>
                </div>
                <div style={{ padding: '12px', borderRadius: 0, backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                  <div style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Products</div>
                  <div style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                    {selectedTenant.metrics?.products_count ?? 0}
                  </div>
                </div>
                <div style={{ padding: '12px', borderRadius: 0, backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                  <div style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Sales</div>
                  <div style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                    {selectedTenant.metrics?.sales_count ?? 0}
                  </div>
                </div>
                <div style={{ padding: '12px', borderRadius: 0, backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                  <div style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Purchases</div>
                  <div style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                    {selectedTenant.metrics?.purchases_count ?? 0}
                  </div>
                </div>
              </div>

              {/* Module Entitlements */}
              <div>
                <h3 style={{ fontSize: '14px', fontWeight: 600, color: '#334155', marginBottom: '8px' }}>
                  Enabled Module Entitlements
                </h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {Object.entries(selectedTenant.enabled_modules || {}).map(([mod, enabled]) => (
                    <Badge key={mod} variant={enabled ? 'success' : 'neutral'} style={{ borderRadius: 0 }}>
                      {enabled ? '✓' : '✗'} {mod}
                    </Badge>
                  ))}
                </div>
              </div>

              {/* Subscription Summary */}
              {(() => {
                const detailPlan = resolveTenantPlanName(selectedTenant);
                const detailDays = resolveTenantRemainingDays(selectedTenant);
                const detailExpiry = resolveTenantExpiry(selectedTenant);
                const detailStatus =
                  selectedTenant.subscription_status ||
                  selectedTenant.subscription?.status ||
                  (detailDays <= 0 ? 'expired' : detailPlan === 'Free' ? 'trialing' : 'active');
                return (
                  <div style={{ padding: '14px', borderRadius: 0, border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
                      <h3 style={{ fontSize: '14px', fontWeight: 600, color: '#334155', margin: 0 }}>
                        Current Subscription
                      </h3>
                      {canManageSubscriptions && (
                        <Button variant="primary" size="sm" onClick={() => handleOpenPlanModal(selectedTenant)}>
                          Change Plan
                        </Button>
                      )}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px', fontSize: '13px' }}>
                      <div>Plan: <strong>{detailPlan}</strong></div>
                      <div>
                        Status:{' '}
                        <Badge variant={detailStatus === 'active' ? 'success' : (detailStatus === 'expired' ? 'danger' : 'warning')} style={{ borderRadius: 0 }}>
                          {detailStatus}
                        </Badge>
                      </div>
                      <div>
                        Remaining Days:{' '}
                        <strong>
                          {detailDays <= 0
                            ? 'Expired (0 days)'
                            : `${detailDays} ${detailDays === 1 ? 'day' : 'days'} left`}
                        </strong>
                      </div>
                      <div>Cycle: <strong>{selectedTenant.subscription?.billing_cycle || 'monthly'}</strong></div>
                      <div>Expires: <strong>{detailExpiry ? formatDate(detailExpiry, 'N/A') : 'N/A'}</strong></div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </Modal>
      )}

      {/* Change Status Modal */}
      {statusModalTenant && (
        <Modal
          isOpen={true}
          onClose={() => setStatusModalTenant(null)}
          title={`Update Status: ${statusModalTenant.name}`}
          size="sm"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {statusError && (
              <div style={{ padding: '10px 12px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: 0, color: '#b91c1c', fontSize: '13px' }}>
                {statusError}
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                Operational Status
              </label>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: 0,
                  border: '1px solid #cbd5e1',
                  fontSize: '13.5px',
                  backgroundColor: '#fff',
                }}
              >
                <option value="active">Active (Full system access)</option>
                <option value="suspended">Suspended (Access blocked by gateway)</option>
                <option value="cancelled">Cancelled (Terminated organization)</option>
              </select>
            </div>

            {newStatus === 'suspended' && (
              <div style={{ padding: '10px 12px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: 0, color: '#92400e', fontSize: '12.5px' }}>
                ⚠️ <strong>Administrative Notice:</strong> Suspending a tenant denies all non-developer tenant users from accessing the system via EnsureTenantMiddleware.
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                Reason for change (Audit Trail)
              </label>
              <textarea
                rows={3}
                placeholder="State the administrative reason (e.g. Non-payment, violation of terms, customer request)..."
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: 0,
                  border: '1px solid #cbd5e1',
                  fontSize: '13px',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
              <Button variant="secondary" size="md" onClick={() => setStatusModalTenant(null)} disabled={statusUpdating}>
                Cancel
              </Button>
              <Button
                variant={newStatus === 'suspended' ? 'danger' : 'primary'}
                size="md"
                onClick={handleSaveStatus}
                loading={statusUpdating}
              >
                Confirm Status Change
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Assign / Change Plan Modal */}
      {planModalTenant && (
        <Modal
          isOpen={true}
          onClose={() => setPlanModalTenant(null)}
          title={`Assign Plan: ${planModalTenant.name}`}
          size="md"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {planError && (
              <div style={{ padding: '10px 12px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: 0, color: '#b91c1c', fontSize: '13px' }}>
                {planError}
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '8px' }}>
                Select Plan (Free, Business, Business Plus, Business Max)
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px' }}>
                {FOUR_PLANS.map((plan) => (
                  <button
                    key={plan.name}
                    type="button"
                    onClick={() => setSelectedPlanName(plan.name)}
                    style={{
                      textAlign: 'left',
                      padding: '12px',
                      borderRadius: 0,
                      border: `2px solid ${selectedPlanName === plan.name ? '#4f46e5' : '#e2e8f0'}`,
                      backgroundColor: selectedPlanName === plan.name ? '#eef2ff' : '#ffffff',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '14px', color: selectedPlanName === plan.name ? '#4338ca' : '#0f172a' }}>
                      {plan.name}
                    </div>
                    <div style={{ fontSize: '12px', fontWeight: 600, color: '#475569', marginTop: '2px' }}>
                      {plan.price}
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px', lineHeight: 1.4 }}>
                      {plan.summary}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {selectedPlanName !== 'Free' && (
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                  Billing Cycle
                </label>
                <select
                  value={planCycle}
                  onChange={(e) => setPlanCycle(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: 0,
                    border: '1px solid #cbd5e1',
                    fontSize: '13.5px',
                    backgroundColor: '#fff',
                  }}
                >
                  <option value="monthly">Monthly (30 days)</option>
                  <option value="yearly">Yearly (365 days — Save 16%)</option>
                </select>
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                Reason (Optional Audit Note)
              </label>
              <input
                type="text"
                placeholder="e.g. Assigned Business tier after manual verification"
                value={planReason}
                onChange={(e) => setPlanReason(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: 0,
                  border: '1px solid #cbd5e1',
                  fontSize: '13px',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
              <Button variant="secondary" size="md" onClick={() => setPlanModalTenant(null)} disabled={planSaving}>
                Cancel
              </Button>
              <Button variant="primary" size="md" onClick={handleSavePlan} loading={planSaving}>
                Attach {selectedPlanName} Plan
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
