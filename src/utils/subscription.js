import { API_URL as API } from '../config/api';

const EXPIRED_STATUSES = ['expired', 'cancelled', 'canceled', 'suspended', 'past_due'];
export const MONTHLY_DURATION_DAYS = 30;
export const ANNUAL_DURATION_DAYS = 365;

export const ALWAYS_ENABLED_MODULES = ['overview', 'users', 'modules', 'settings'];

export const PLAN_ENTITLEMENTS = {
  free: {
    key: 'free',
    name: 'Free',
    maxProducts: 500,
    maxUsers: null,
    allowedModules: {
      pos: true,
      products: true,
      categories: true,
      suppliers: true,
      customers: true,
      sales: true,
      invoices: true,
      quotations: true,
      purchases: true,
      'stock-movements': true,
      reports: true,
      ai: true,
    },
    productLimitMessage: 'Free version only accepts 500 products, upgrade to add more products',
  },
  trial: {
    key: 'free',
    name: 'Free',
    maxProducts: 500,
    maxUsers: null,
    allowedModules: {
      pos: true,
      products: true,
      categories: true,
      suppliers: true,
      customers: true,
      sales: true,
      invoices: true,
      quotations: true,
      purchases: true,
      'stock-movements': true,
      reports: true,
      ai: true,
    },
    productLimitMessage: 'Free version only accepts 500 products, upgrade to add more products',
  },
  starter: {
    key: 'business',
    name: 'Business',
    maxProducts: 200,
    maxUsers: 10,
    allowedModules: {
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
    productLimitMessage: 'Business package only accepts 200 products, upgrade to add more products',
  },
  business: {
    key: 'business',
    name: 'Business',
    maxProducts: 200,
    maxUsers: 10,
    allowedModules: {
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
    productLimitMessage: 'Business package only accepts 200 products, upgrade to add more products',
  },
  business_plus: {
    key: 'business_plus',
    name: 'Business Plus',
    maxProducts: 1000,
    maxUsers: 10,
    allowedModules: {
      pos: true,
      products: true,
      categories: true,
      suppliers: true,
      customers: true,
      sales: true,
      invoices: true,
      quotations: true,
      purchases: true,
      'stock-movements': true,
      reports: true,
      ai: false,
    },
    productLimitMessage: 'Business Plus package only accepts 1000 products, upgrade to add more products',
  },
  business_max: {
    key: 'business_max',
    name: 'Business Max',
    maxProducts: null,
    maxUsers: null,
    allowedModules: {
      pos: true,
      products: true,
      categories: true,
      suppliers: true,
      customers: true,
      sales: true,
      invoices: true,
      quotations: true,
      purchases: true,
      'stock-movements': true,
      reports: true,
      ai: true,
    },
    productLimitMessage: null,
  },
  professional: {
    key: 'professional',
    name: 'Professional',
    maxProducts: 2500,
    maxUsers: 10,
    allowedModules: {
      pos: true,
      products: true,
      categories: true,
      suppliers: true,
      customers: true,
      sales: true,
      invoices: true,
      quotations: true,
      purchases: true,
      'stock-movements': true,
      reports: true,
      ai: false,
    },
    productLimitMessage: 'Professional package only accepts 2500 products, upgrade to add more products',
  },
  enterprise: {
    key: 'enterprise',
    name: 'Enterprise',
    maxProducts: 50000,
    maxUsers: 100,
    allowedModules: {
      pos: true,
      products: true,
      categories: true,
      suppliers: true,
      customers: true,
      sales: true,
      invoices: true,
      quotations: true,
      purchases: true,
      'stock-movements': true,
      reports: true,
      ai: true,
    },
    productLimitMessage: 'Enterprise package only accepts 50000 products, upgrade to add more products',
  },
};

export function hasDeveloperRole(user) {
  return Boolean(user?.roles?.some((r) => r.name === 'developer'));
}

export function normalizePlanKey(rawPlan) {
  const clean = String(rawPlan || '').trim().toLowerCase().replace(/\s+plan$/, '');
  if (!clean) return null;
  const spaced = clean.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (spaced === 'free' || spaced === 'trial' || spaced === 'free trial' || spaced === 'trialing') {
    return 'free';
  }
  if (spaced === 'starter' || spaced === 'business') {
    return 'business';
  }
  if (spaced === 'business plus' || spaced === 'business plus (b+)' || spaced === 'b+' || spaced === 'business+') {
    return 'business_plus';
  }
  if (spaced === 'business max' || spaced === 'business max (bmax)' || spaced === 'bmax' || spaced === 'b max') {
    return 'business_max';
  }
  if (PLAN_ENTITLEMENTS[clean]) return clean;
  if (PLAN_ENTITLEMENTS[spaced]) return spaced;
  return clean;
}

export function getPlanDisplayName(tenant) {
  const key = normalizePlanKey(tenant?.plan_limits?.plan_key || tenant?.subscription_plan);
  const status = String(tenant?.subscription_status || '').toLowerCase();
  if (key === 'business_max') return 'Business Max';
  if (key === 'business_plus') return 'Business Plus';
  if (key === 'business') return 'Business';
  if (key === 'enterprise') return 'Enterprise';
  if (key === 'professional') return 'Professional';
  if (key === 'free' || (!key && (status === 'trial' || status === 'trialing'))) return 'Free';
  return 'Free';
}

export function getPlanEntitlements(tenant) {
  const key = normalizePlanKey(tenant?.plan_limits?.plan_key || tenant?.subscription_plan);
  if (key && PLAN_ENTITLEMENTS[key]) {
    return PLAN_ENTITLEMENTS[key];
  }
  if (tenant?.plan_limits) {
    return {
      key: tenant.plan_limits.plan_key || null,
      name: tenant.plan_limits.plan_name || null,
      maxProducts: tenant.plan_limits.max_products ?? null,
      maxUsers: tenant.plan_limits.max_users ?? null,
      allowedModules: tenant.plan_limits.allowed_modules || null,
      productLimitMessage: tenant.plan_limits.product_limit_message || null,
    };
  }
  return null;
}

export function isModuleIncludedInPlan(tenant, moduleId, user = null) {
  if (hasDeveloperRole(user)) return true;
  if (ALWAYS_ENABLED_MODULES.includes(moduleId)) return true;

  const entitlements = getPlanEntitlements(tenant);
  if (entitlements?.allowedModules && moduleId in entitlements.allowedModules) {
    return entitlements.allowedModules[moduleId] !== false;
  }

  return true;
}

export function isModuleAllowedForUser(tenant, moduleId, user = null) {
  if (hasDeveloperRole(user)) return true;
  if (ALWAYS_ENABLED_MODULES.includes(moduleId)) return true;
  if (!isModuleIncludedInPlan(tenant, moduleId, user)) return false;

  const modules = tenant?.enabled_modules || {};
  return modules[moduleId] !== false;
}

export function getProductLimitViolation(tenant, currentCount = 0, incomingCount = 1, user = null) {
  if (hasDeveloperRole(user)) return null;
  const entitlements = getPlanEntitlements(tenant);
  if (!entitlements || entitlements.maxProducts === null || entitlements.maxProducts === undefined) {
    return null;
  }
  if (currentCount + incomingCount > entitlements.maxProducts) {
    return entitlements.productLimitMessage;
  }
  return null;
}

export function dispatchPlanLimitModal(detail) {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent('subscription_limit_reached', { detail }));
  } catch {
    // Ignore event dispatch errors
  }
}

export function getDurationDays(billingCycle = 'monthly') {
  return String(billingCycle || '').toLowerCase() === 'annual'
    ? ANNUAL_DURATION_DAYS
    : MONTHLY_DURATION_DAYS;
}

export function isSubscriptionExpiredResponse(status, data) {
  return (
    status === 403 &&
    Boolean(data && (data.code === 'SUBSCRIPTION_EXPIRED' || data.subscription_expired === true))
  );
}

export function isTenantSubscriptionExpired(tenant, blockedInfo = null) {
  if (
    blockedInfo &&
    (blockedInfo.subscription_expired === true || blockedInfo.code === 'SUBSCRIPTION_EXPIRED')
  ) {
    return true;
  }

  if (!tenant) return false;

  if (tenant.is_subscription_expired === true) {
    return true;
  }

  const status = String(tenant.subscription_status || '').toLowerCase();
  if (EXPIRED_STATUSES.includes(status)) {
    return true;
  }

  if (tenant.subscription_expires_at) {
    const expiry = new Date(tenant.subscription_expires_at);
    if (!Number.isNaN(expiry.getTime()) && expiry.getTime() <= Date.now()) {
      return true;
    }
  }

  return false;
}

export function getEffectiveSubscriptionExpiry(tenant) {
  if (!tenant || isTenantSubscriptionExpired(tenant)) {
    return null;
  }

  if (tenant.subscription_expires_at) {
    const expiry = new Date(tenant.subscription_expires_at);
    if (!Number.isNaN(expiry.getTime())) {
      return expiry;
    }
  }

  const serverDays = Number(tenant.remaining_subscription_days);
  if (Number.isFinite(serverDays) && serverDays > 0) {
    return new Date(Date.now() + Math.ceil(serverDays) * 24 * 60 * 60 * 1000);
  }

  const planKey = normalizePlanKey(tenant?.plan_limits?.plan_key || tenant?.subscription_plan);
  const status = String(tenant?.subscription_status || '').toLowerCase().trim();
  const isFreeOrTrial = !planKey || planKey === 'free' || status === 'trial' || status === 'trialing';

  if (isFreeOrTrial) {
    if (tenant.created_at) {
      const created = new Date(tenant.created_at);
      if (!Number.isNaN(created.getTime())) {
        return new Date(created.getTime() + MONTHLY_DURATION_DAYS * 24 * 60 * 60 * 1000);
      }
    }
    return new Date(Date.now() + MONTHLY_DURATION_DAYS * 24 * 60 * 60 * 1000);
  }

  return null;
}

export function getRemainingSubscriptionDays(tenant) {
  if (!tenant || isTenantSubscriptionExpired(tenant)) {
    return 0;
  }

  if (tenant.subscription_expires_at) {
    const expiry = new Date(tenant.subscription_expires_at);
    if (!Number.isNaN(expiry.getTime())) {
      const diffMs = expiry.getTime() - Date.now();
      return diffMs > 0 ? Math.ceil(diffMs / (1000 * 60 * 60 * 24)) : 0;
    }
  }

  const serverDays = Number(tenant.remaining_subscription_days);
  if (Number.isFinite(serverDays) && serverDays > 0) {
    return Math.ceil(serverDays);
  }

  const derivedExpiry = getEffectiveSubscriptionExpiry(tenant);
  if (derivedExpiry) {
    const diffMs = derivedExpiry.getTime() - Date.now();
    return diffMs > 0 ? Math.ceil(diffMs / (1000 * 60 * 60 * 24)) : 0;
  }

  return 0;
}

export function computeExtendedSubscriptionExpiry(
  tenant,
  planId,
  billingCycle = 'monthly',
  serverExpiresAt = null
) {
  if (serverExpiresAt) {
    const parsedServerDate = new Date(serverExpiresAt);
    if (!Number.isNaN(parsedServerDate.getTime())) {
      return typeof serverExpiresAt === 'string'
        ? serverExpiresAt
        : parsedServerDate.toISOString();
    }
  }

  const durationDays = getDurationDays(billingCycle);
  const durationMs = durationDays * 24 * 60 * 60 * 1000;
  const currentPlan = normalizePlanKey(tenant?.subscription_plan) || '';
  const targetPlan = normalizePlanKey(planId) || '';

  if (
    tenant &&
    !isTenantSubscriptionExpired(tenant) &&
    currentPlan !== '' &&
    currentPlan === targetPlan &&
    tenant.subscription_expires_at
  ) {
    const existingExpiry = new Date(tenant.subscription_expires_at);
    if (!Number.isNaN(existingExpiry.getTime()) && existingExpiry.getTime() > Date.now()) {
      return new Date(existingExpiry.getTime() + durationMs).toISOString();
    }
  }

  // Different package (or expired/new): cancel all remaining days from previous plan
  return new Date(Date.now() + durationMs).toISOString();
}

export function getDefaultExpiredMessage(user) {
  const isOwner = Boolean(user?.roles?.some((r) => r.name === 'owner'));
  if (isOwner) {
    return 'Your subscription period has ended. Please subscribe to a plan to continue using Catalog Plus.';
  }
  return 'Your business subscription period has ended. Please subscribe to a plan or ask your business owner to subscribe to continue using the application.';
}

export function dispatchSubscriptionExpired(detail) {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent('subscription_expired', { detail }));
  } catch {
    // Ignore window event dispatch errors in restricted environments
  }
}

export function installSubscriptionInterceptor() {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  if (window.__spSubscriptionFetchPatched) return;

  const originalFetch = window.fetch.bind(window);

  window.fetch = async (...args) => {
    const response = await originalFetch(...args);

    try {
      const input = args[0];
      const url = typeof input === 'string' ? input : input?.url || '';
      const isApiCall = !API || url.startsWith(API) || url.includes('/api/');

      if (isApiCall && response && response.status === 403 && typeof response.clone === 'function') {
        const payload = await response.clone().json().catch(() => null);
        if (isSubscriptionExpiredResponse(response.status, payload)) {
          dispatchSubscriptionExpired(payload);
        } else if (payload && (payload.code === 'PRODUCT_LIMIT_REACHED' || payload.code === 'USER_LIMIT_REACHED')) {
          dispatchPlanLimitModal(payload);
        }
      }
    } catch {
      // Ignore non-JSON or cloned body read errors
    }

    return response;
  };

  window.__spSubscriptionFetchPatched = true;
}
