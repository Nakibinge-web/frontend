import React, { useState, useEffect, useCallback, useRef } from 'react';
import styles from '../styles/dashboardStyles';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import AddProductForm from '../components/AddProductForm';
import { ToastContainer, useToast } from '../components/ui/Toast';
import ErrorBoundary from '../components/ui/ErrorBoundary';

// Independent Page Modules
import OverviewTab from './Overview';
import ProductsTab from './Products';
import CategoriesTab from './Categories';
import SuppliersTab from './Suppliers';
import CustomersTab from './Customers';
import POSTab from './POS';
import SalesTab from './Sales';
import PurchasesTab from './Purchases';
import ReportsTab from './Reports';
import AiTab from './Ai';
import UsersTab from './Users';
import StockMovementsTab from './StockMovements';
import InvoicesTab from './Invoices';
import QuotationsTab from './Quotations';
import Settings from './Settings';
import DeveloperPortal from '../developer/DeveloperPortal';
import { isDeveloper } from '../developer/developerPermissions';
import { API_URL as API } from '../config/api';
import { DEFAULT_APP_LOGO, getAppLogoUrl } from '../utils/branding';
import { formatDate, formatDateTime } from '../utils/dateFormat';
import { usePageMeta } from '../utils/seo';
import { usePwa } from '../hooks/usePwa';
import PwaInstallControl from '../components/pwa/PwaInstallControl';
import OfflineStatusBar from '../components/pwa/OfflineStatusBar';
import OnlineOnlyGate from '../components/pwa/OnlineOnlyGate';
import {
  OFFLINE_QUEUE_EVENT,
  applyPendingOutboxToSnapshot,
  getOfflineOutbox,
  isBrowserOffline,
  isNetworkError,
  loadDashboardSnapshot,
  removeOfflineOperation,
  saveDashboardSnapshot,
} from '../utils/offlineStore';
import { syncOfflineQueue } from '../utils/offlineSync';
import { markNetworkReachable } from '../utils/networkStatus';
import {
  isTenantSubscriptionExpired,
  isSubscriptionExpiredResponse,
  dispatchSubscriptionExpired,
  hasDeveloperRole,
  isModuleAllowedForUser,
  getProductLimitViolation,
  getEffectiveSubscriptionExpiry,
} from '../utils/subscription';

const VALID_TABS = [
  'overview',
  'pos',
  'products',
  'categories',
  'suppliers',
  'customers',
  'sales',
  'invoices',
  'quotations',
  'purchases',
  'stock-movements',
  'reports',
  'ai',
  'users',
  'settings'
];

const OFFLINE_ALLOWED_TABS = new Set(['overview', 'pos', 'products', 'categories']);

const ONLINE_ONLY_TAB_LABELS = {
  suppliers: 'Suppliers',
  customers: 'Customers',
  sales: 'Sales History',
  invoices: 'Invoices',
  quotations: 'Quotations',
  purchases: 'Purchases',
  'stock-movements': 'Stock Movements',
  reports: 'Analytics & Reports',
  ai: 'AI Assistant',
  users: 'User Control',
  settings: 'System Settings',
  modules: 'Modules',
};

function getTabFromPath() {
  if (typeof window === 'undefined') return 'overview';
  const clean = window.location.pathname.replace(/[\\/]+/g, '/').replace(/^\//, '').split('/')[0].toLowerCase();
  if (clean === 'stock' || clean === 'stockmovements') return 'stock-movements';
  if (clean === 'point-of-sale') return 'pos';
  if (clean === 'dashboard') return 'overview';
  if (VALID_TABS.includes(clean)) return clean;
  return 'overview';
}

function getSubscriptionBadge(tenant) {
  if (!tenant) return null;

  const plan = (tenant.subscription_plan || '').toLowerCase().trim();
  const status = (tenant.subscription_status || '').toLowerCase().trim();

  const planTitle =
    plan === 'business_max' || plan === 'business max' || plan === 'bmax'
      ? 'Business Max'
      : plan === 'business_plus' || plan === 'business plus' || plan === 'b+'
      ? 'Business Plus'
      : plan === 'business' || plan === 'starter'
      ? 'Business'
      : plan === 'enterprise'
      ? 'Enterprise'
      : plan === 'free' || plan === 'trial' || plan === 'free_trial' || plan === 'free trial' || status === 'trial' || status === 'trialing'
      ? 'Free'
      : 'Free';

  if (['expired', 'cancelled', 'canceled', 'suspended', 'past_due'].includes(status)) {
    return {
      variant: 'expired',
      text: `${planTitle}>>Expired`,
      shortText: `${planTitle}>>Expired`,
      subText: 'Subscription expired. Click to renew.',
    };
  }

  const expiryDate = getEffectiveSubscriptionExpiry(tenant);

  if (!expiryDate) {
    if (status === 'active') {
      return {
        variant: 'active',
        text: `${planTitle}>>Active`,
        shortText: `${planTitle}>>Active`,
        subText: 'Subscription active. Click to manage.',
      };
    }
    return null;
  }

  const now = new Date();
  const diffMs = expiryDate.getTime() - now.getTime();
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (diffMs <= 0) {
    const expiredDays = Math.max(0, Math.floor(Math.abs(diffMs) / (1000 * 60 * 60 * 24)));
    return {
      variant: 'expired',
      text: `${planTitle}>>Expired`,
      shortText: `${planTitle}>>Expired`,
      subText:
        expiredDays === 0
          ? 'Expired today. Click to renew.'
          : `Expired ${expiredDays} day${expiredDays === 1 ? '' : 's'} ago. Click to renew.`,
    };
  }

  if (diffDays === 0) {
    return {
      variant: 'warning',
      text: `${planTitle}>>Expires today`,
      shortText: `${planTitle}>>Today`,
      subText: 'Subscription expires today. Click to renew.',
    };
  }

  if (diffDays === 1) {
    return {
      variant: 'warning',
      text: `${planTitle}>>1 day left`,
      shortText: `${planTitle}>>1d left`,
      subText: 'Renews tomorrow. Click to manage.',
    };
  }

  if (diffDays <= 7) {
    return {
      variant: 'warning',
      text: `${planTitle}>>${diffDays} days left`,
      shortText: `${planTitle}>>${diffDays}d left`,
      subText: `Expires on ${formatDate(expiryDate)}. Click to manage.`,
    };
  }

  return {
    variant: 'active',
    text: `${planTitle}>>${diffDays} days left`,
    shortText: `${planTitle}>>${diffDays}d left`,
    subText: `Valid until ${formatDate(expiryDate)}. Click to manage.`,
  };
}

function getPillColors(variant) {
  switch (variant) {
    case 'expired':
      return {
        bg: '#fef2f2',
        border: '#fecaca',
        color: '#991b1b',
        dot: '#dc2626',
      };
    case 'warning':
      return {
        bg: '#fffbeb',
        border: '#fde68a',
        color: '#92400e',
        dot: '#f59e0b',
      };
    case 'trial':
      return {
        bg: '#f8fafc',
        border: '#cbd5e1',
        color: '#334155',
        dot: '#64748b',
      };
    case 'active':
    default:
      return {
        bg: '#f0fdf4',
        border: '#bbf7d0',
        color: '#166534',
        dot: '#22c55e',
      };
  }
}

export default function Dashboard({ user, token, onLogout, onUserUpdate }) {
  const initialExpired = !hasDeveloperRole(user) && isTenantSubscriptionExpired(user?.tenant);
  const [activeTab, setActiveTabState] = useState(() => (initialExpired ? 'settings' : getTabFromPath()));
  const [settingsInitialTab, setSettingsInitialTab] = useState('hub');
  const [settingsResetKey, setSettingsResetKey] = useState(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [viewDevPortal, setViewDevPortal] = useState(false);
  const [subscriptionBlock, setSubscriptionBlock] = useState(null);
  const [, setExpiryCheckTick] = useState(0);
  const { toasts, toast, remove } = useToast();
  const { isOnline, checkingConnection, recheckConnection, updateAvailable, applyUpdate } = usePwa();
  const [outboxItems, setOutboxItems] = useState([]);
  const [syncingOffline, setSyncingOffline] = useState(false);

  const canAccessDeveloperPortal = isDeveloper(user);
  const hasDevRole = hasDeveloperRole(user);

  usePageMeta(
    `${user?.tenant?.name || 'Catalog Plus'} — Workspace`,
    'Catalog Plus private business workspace.',
    {
      path: `/${activeTab || 'overview'}`,
      robots: 'noindex, nofollow',
    }
  );

  useEffect(() => {
    if (viewDevPortal && !canAccessDeveloperPortal) {
      setViewDevPortal(false);
    }
  }, [viewDevPortal, canAccessDeveloperPortal]);

  // Subscription info & pill colors computed from current tenant state
  // Users with the 'developer' role retain full feature access even if unpaid or expired
  const isSubscriptionBlocked = !hasDevRole && isTenantSubscriptionExpired(user?.tenant, subscriptionBlock);
  const subBadge = getSubscriptionBadge(user?.tenant);
  const pillColors = subBadge ? getPillColors(subBadge.variant) : null;

  // Sync latest user/tenant profile from server on mount (online only)
  useEffect(() => {
    if (!token || !isOnline || isBrowserOffline()) return;
    fetch(`${API}/users/me`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    })
      .then(async (res) => {
        const resData = await res.json().catch(() => null);
        return { status: res.status, resData };
      })
      .then(({ status, resData }) => {
        if (isSubscriptionExpiredResponse(status, resData)) {
          setSubscriptionBlock(resData);
          setLoading(false);
          dispatchSubscriptionExpired(resData);
          return;
        }
        if (
          resData &&
          resData.success &&
          resData.data &&
          typeof resData.data === 'object' &&
          !Array.isArray(resData.data) &&
          (resData.data.id || resData.data.email || resData.data.tenant) &&
          onUserUpdate
        ) {
          onUserUpdate(resData.data);
          if (isTenantSubscriptionExpired(resData.data?.tenant)) {
            setLoading(false);
          } else {
            setSubscriptionBlock(null);
          }
        }
      })
      .catch(() => {});
  }, [token, isOnline, onUserUpdate]);

  // Lock active session immediately when subscription expires while open
  useEffect(() => {
    const expiresAt = user?.tenant?.subscription_expires_at;
    if (!expiresAt) return undefined;
    const expiryMs = new Date(expiresAt).getTime();
    if (Number.isNaN(expiryMs)) return undefined;

    if (expiryMs <= Date.now()) {
      setLoading(false);
      return undefined;
    }

    const timer = setInterval(() => {
      if (Date.now() >= expiryMs) {
        setExpiryCheckTick((n) => n + 1);
        setLoading(false);
        clearInterval(timer);
      }
    }, 15000);

    return () => clearInterval(timer);
  }, [user?.tenant?.subscription_expires_at]);

  // Listen for real-time subscription update and expiration events
  useEffect(() => {
    const handleSubUpdated = (e) => {
      if (e.detail) {
        setSubscriptionBlock(null);
        if (onUserUpdate) {
          onUserUpdate(e.detail);
        }
      }
    };
    const handleSubExpired = (e) => {
      if (e.detail) {
        setSubscriptionBlock(e.detail);
        setLoading(false);
      }
    };
    window.addEventListener('subscription_updated', handleSubUpdated);
    window.addEventListener('subscription_expired', handleSubExpired);
    return () => {
      window.removeEventListener('subscription_updated', handleSubUpdated);
      window.removeEventListener('subscription_expired', handleSubExpired);
    };
  }, [onUserUpdate]);

  const setActiveTab = useCallback((tabId, replace = false) => {
    if (isSubscriptionBlocked && tabId !== 'settings') {
      toast.warning(
        'Module Locked',
        'Your subscription has expired. Subscribe to a plan in System Settings to unlock this module.'
      );
      setSettingsInitialTab('subscription');
      setActiveTabState('settings');
      if (window.location.pathname !== '/settings') {
        window.history.replaceState(null, '', '/settings');
      }
      return;
    }

    setActiveTabState(tabId);
    const targetPath = tabId === 'overview' ? '/overview' : `/${tabId}`;
    if (window.location.pathname !== targetPath) {
      if (replace) {
        window.history.replaceState(null, '', targetPath);
      } else {
        window.history.pushState(null, '', targetPath);
      }
    }
  }, [isSubscriptionBlocked, toast]);

  // Keep user on System Settings whenever subscription is expired
  useEffect(() => {
    if (isSubscriptionBlocked) {
      setActiveTabState('settings');
      setLoading(false);
      if (window.location.pathname !== '/settings') {
        window.history.replaceState(null, '', '/settings');
      }
    }
  }, [isSubscriptionBlocked]);

  // Sync route on popstate (browser back/forward)
  useEffect(() => {
    const handlePopState = () => {
      if (isSubscriptionBlocked) {
        setActiveTabState('settings');
        if (window.location.pathname !== '/settings') {
          window.history.replaceState(null, '', '/settings');
        }
        return;
      }
      const tab = getTabFromPath();
      setActiveTabState(tab);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isSubscriptionBlocked]);

  // Sync initial URL on mount
  useEffect(() => {
    if (isSubscriptionBlocked) {
      if (window.location.pathname !== '/settings') {
        window.history.replaceState(null, '', '/settings');
      }
      return;
    }
    const raw = window.location.pathname.replace(/[\\/]+/g, '/').toLowerCase();
    if (raw === '/' || raw === '' || raw === '/dashboard') {
      window.history.replaceState(null, '', '/overview');
    } else {
      const tab = getTabFromPath();
      const target = tab === 'overview' ? '/overview' : `/${tab}`;
      if (window.location.pathname !== target && VALID_TABS.includes(tab)) {
        window.history.replaceState(null, '', target);
      }
    }
  }, [isSubscriptionBlocked]);

  // Lock body scroll when mobile nav drawer is open
  useEffect(() => {
    if (mobileNavOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [mobileNavOpen]);
  const [data, setData] = useState({
    products: [],
    categories: [],
    suppliers: [],
    customers: [],
    sales: [],
    purchases: [],
    lowStock: [],
    stockMovements: [],
    stats: {
      totalProducts: 0,
      totalSales: 0,
      totalPurchases: 0,
      lowStockCount: 0
    }
  });
  const [loading, setLoading] = useState(!initialExpired);
  const [error, setError] = useState(null);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [limitModal, setLimitModal] = useState(null);

  useEffect(() => {
    const handleLimitReached = (e) => {
      const detail = e?.detail || {};
      if (detail.message) {
        setShowAddProduct(false);
        setLimitModal({
          title: detail.code === 'USER_LIMIT_REACHED' ? 'User Limit Reached' : 'Product Limit Reached',
          message: detail.message,
        });
      }
    };
    window.addEventListener('subscription_limit_reached', handleLimitReached);
    return () => window.removeEventListener('subscription_limit_reached', handleLimitReached);
  }, []);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notificationSummary, setNotificationSummary] = useState(null);
  const lastNotificationRefreshRef = useRef(0);

  const refreshOutbox = useCallback(async () => {
    if (!user?.tenant_id) return [];
    const items = await getOfflineOutbox(user.tenant_id);
    setOutboxItems(items);
    return items;
  }, [user?.tenant_id]);

  useEffect(() => {
    refreshOutbox();
    const handleQueueChange = () => {
      refreshOutbox();
    };
    window.addEventListener(OFFLINE_QUEUE_EVENT, handleQueueChange);
    return () => window.removeEventListener(OFFLINE_QUEUE_EVENT, handleQueueChange);
  }, [refreshOutbox]);

  const hydrateFromOfflineCache = useCallback(async () => {
    const [snapshot, pending] = await Promise.all([
      loadDashboardSnapshot(user.tenant_id),
      getOfflineOutbox(user.tenant_id),
    ]);
    setOutboxItems(pending);
    const merged = applyPendingOutboxToSnapshot(snapshot, pending);
    setData(merged);
    setError(null);
    return merged;
  }, [user.tenant_id]);

  const fetchData = useCallback(async () => {
    if (!isOnline || isBrowserOffline()) {
      setLoading(true);
      try {
        await hydrateFromOfflineCache();
      } finally {
        setLoading(false);
      }
      return;
    }

    try {
      setLoading(true);
      const headers = {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      };

      const safeJson = async (res) => {
        if (!res.ok) {
          if (res.status === 403) {
            try {
              const errData = await res.clone().json();
              if (isSubscriptionExpiredResponse(res.status, errData)) {
                setSubscriptionBlock(errData);
                dispatchSubscriptionExpired(errData);
              }
            } catch {
              // Ignore non-JSON error responses
            }
          }
          console.warn(`API ${res.url} returned ${res.status}`);
          return { data: [] };
        }
        try { return await res.json(); } catch { return { data: [] }; }
      };

      const allowSuppliers = isModuleAllowedForUser(user?.tenant, 'suppliers', user);
      const allowCustomers = isModuleAllowedForUser(user?.tenant, 'customers', user);

      // Resilient cellular fetch helper: retries once on transient mobile-data drops so a single
      // packet drop on Airtel/MTN data does not abort the entire dashboard load.
      const fetchEndpoint = async (url) => {
        try {
          return await fetch(url, { headers });
        } catch (firstErr) {
          if (!isNetworkError(firstErr)) throw firstErr;
          await new Promise((resolve) => setTimeout(resolve, 500));
          return fetch(url, { headers });
        }
      };

      const settled = await Promise.allSettled([
        fetchEndpoint(`${API}/products?tenant_id=${user.tenant_id}`),
        fetchEndpoint(`${API}/categories?tenant_id=${user.tenant_id}`),
        allowSuppliers
          ? fetchEndpoint(`${API}/suppliers?tenant_id=${user.tenant_id}`)
          : Promise.resolve(null),
        allowCustomers
          ? fetchEndpoint(`${API}/customers?tenant_id=${user.tenant_id}`)
          : Promise.resolve(null),
        fetchEndpoint(`${API}/sales?tenant_id=${user.tenant_id}`),
        fetchEndpoint(`${API}/purchases?tenant_id=${user.tenant_id}`),
        fetchEndpoint(`${API}/products/low-stock?tenant_id=${user.tenant_id}`),
        fetchEndpoint(`${API}/stock-movements?tenant_id=${user.tenant_id}`),
      ]);

      const activeResults = settled.filter((r) => !(r.status === 'fulfilled' && r.value === null));
      const anyFulfilled = activeResults.some((r) => r.status === 'fulfilled');
      if (!anyFulfilled) {
        const firstRejection = activeResults.find((r) => r.status === 'rejected')?.reason;
        throw firstRejection || new TypeError('Network request failed');
      }

      // At least one live response succeeded over Wi-Fi or mobile data
      markNetworkReachable();

      const unpack = (idx) => (settled[idx]?.status === 'fulfilled' ? settled[idx].value : null);
      const [productsRes, categoriesRes, suppliersRes, customersRes, salesRes, purchasesRes, lowStockRes, stockMovementsRes] = [
        unpack(0),
        unpack(1),
        unpack(2),
        unpack(3),
        unpack(4),
        unpack(5),
        unpack(6),
        unpack(7),
      ];

      const [products, categories, suppliers, customers, sales, purchases, lowStock, stockMovements] = await Promise.all([
        productsRes ? safeJson(productsRes) : Promise.resolve({ data: [] }),
        categoriesRes ? safeJson(categoriesRes) : Promise.resolve({ data: [] }),
        suppliersRes ? safeJson(suppliersRes) : Promise.resolve({ data: [] }),
        customersRes ? safeJson(customersRes) : Promise.resolve({ data: [] }),
        salesRes ? safeJson(salesRes) : Promise.resolve({ data: [] }),
        purchasesRes ? safeJson(purchasesRes) : Promise.resolve({ data: [] }),
        lowStockRes ? safeJson(lowStockRes) : Promise.resolve({ data: [] }),
        stockMovementsRes ? safeJson(stockMovementsRes) : Promise.resolve({ data: [] }),
      ]);

      const freshSnapshot = {
        products: products.data || [],
        categories: categories.data || [],
        suppliers: suppliers.data || [],
        customers: customers.data || [],
        sales: sales.data || [],
        purchases: purchases.data || [],
        lowStock: lowStock.data || [],
        stockMovements: stockMovements.data || [],
        stats: {
          totalProducts: (products.data || []).length,
          totalSales: (sales.data || []).reduce((sum, sale) => sum + parseFloat(sale.total_amount || 0), 0),
          totalPurchases: (purchases.data || []).reduce((sum, purchase) => sum + parseFloat(purchase.total_amount || 0), 0),
          lowStockCount: (products.data || []).filter(p => p.stock <= (p.reorder_level || 10)).length
        }
      };

      // Cache latest server snapshot in IndexedDB for offline POS/Products/Categories
      saveDashboardSnapshot(user.tenant_id, freshSnapshot).catch(() => {});

      const pendingOutbox = await getOfflineOutbox(user.tenant_id);
      setOutboxItems(pendingOutbox);

      setData(
        pendingOutbox.length > 0
          ? applyPendingOutboxToSnapshot(freshSnapshot, pendingOutbox)
          : freshSnapshot
      );
      setError(null);
    } catch (err) {
      if (isNetworkError(err) || !isOnline || isBrowserOffline()) {
        await hydrateFromOfflineCache();
      } else {
        setError('Failed to load dashboard data');
        console.error('Dashboard error:', err);
      }
    } finally {
      setLoading(false);
    }
  }, [user, token, isOnline, hydrateFromOfflineCache]);

  const runOfflineSync = useCallback(async ({ includeFailed = false, silent = false } = {}) => {
    if (!token || !user?.tenant_id || !isOnline || isBrowserOffline()) return null;

    setSyncingOffline(true);
    try {
      const result = await syncOfflineQueue({
        tenantId: user.tenant_id,
        token,
        apiUrl: API,
        includeFailed,
      });

      const remaining = await refreshOutbox();

      if (result.synced > 0) {
        toast.success(
          'Offline changes synced',
          `${result.synced} offline item${result.synced === 1 ? '' : 's'} synced to server.`
        );
        await fetchData();
      } else if (result.failed > 0 && !silent) {
        toast.error(
          'Some offline items failed to sync',
          `Review ${result.failed} item${result.failed === 1 ? '' : 's'} in the offline sync queue.`
        );
      } else if (!silent && remaining.length === 0 && !result.stoppedOffline) {
        toast.success('Up to date', 'No pending offline changes.');
      }

      return result;
    } finally {
      setSyncingOffline(false);
    }
  }, [token, user?.tenant_id, isOnline, refreshOutbox, toast, fetchData]);

  const handleDiscardOfflineItem = useCallback(async (opId) => {
    if (!user?.tenant_id) return;
    await removeOfflineOperation(opId, user.tenant_id);
    if (!isOnline || isBrowserOffline()) {
      await hydrateFromOfflineCache();
    } else {
      await fetchData();
    }
    toast.success('Item removed', 'The failed offline item was discarded from the queue.');
  }, [user?.tenant_id, isOnline, hydrateFromOfflineCache, fetchData, toast]);

  // Automatically sync pending offline operations whenever connection returns
  useEffect(() => {
    if (!isOnline || !token || !user?.tenant_id || isSubscriptionBlocked) return undefined;

    let cancelled = false;
    getOfflineOutbox(user.tenant_id).then((items) => {
      if (cancelled) return;
      const hasPending = items.some((i) => i.status === 'pending');
      if (hasPending) {
        runOfflineSync({ includeFailed: false, silent: true });
      }
    });

    const handleSwSync = () => {
      runOfflineSync({ includeFailed: false, silent: true });
    };
    window.addEventListener('stockpro_offline_sync_request', handleSwSync);
    return () => {
      cancelled = true;
      window.removeEventListener('stockpro_offline_sync_request', handleSwSync);
    };
  }, [isOnline, token, user?.tenant_id, isSubscriptionBlocked, runOfflineSync]);

  // Ultra-lightweight refresh for notification bell (< 1 KB endpoint instead of full catalog).
  // Pauses automatically when tab/phone screen is hidden to preserve mobile data bundles.
  const NOTIFICATION_POLL_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

  const refreshNotifications = useCallback(async ({ force = false } = {}) => {
    if (!token || !isOnline || isBrowserOffline()) return;
    if (!force && typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const now = Date.now();
    if (!force && now - lastNotificationRefreshRef.current < 15000) return;

    lastNotificationRefreshRef.current = now;
    try {
      const res = await fetch(`${API}/notifications/summary`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
        },
      });

      if (!res.ok) {
        if (res.status === 403) {
          try {
            const errData = await res.clone().json();
            if (isSubscriptionExpiredResponse(res.status, errData)) {
              setSubscriptionBlock(errData);
              dispatchSubscriptionExpired(errData);
            }
          } catch {
            // Ignore non-JSON error responses
          }
        }
        return;
      }

      const json = await res.json().catch(() => null);
      if (json?.success && json?.data) {
        const summary = {
          lowStockCount: Number(json.data.low_stock_count ?? 0),
          lowStock: Array.isArray(json.data.low_stock) ? json.data.low_stock : [],
          recentSales: Array.isArray(json.data.recent_sales) ? json.data.recent_sales : [],
          recentPurchases: Array.isArray(json.data.recent_purchases) ? json.data.recent_purchases : [],
        };
        setNotificationSummary(summary);
        setData((prev) => ({
          ...prev,
          stats: {
            ...prev.stats,
            lowStockCount: summary.lowStockCount,
          },
        }));
      }
    } catch (err) {
      console.error('Failed to refresh notifications:', err);
      // Silent fail - don't disrupt user experience
    }
  }, [token, isOnline]);

  const handleAddProduct = (newProductOrArray) => {
    const addedList = Array.isArray(newProductOrArray) ? newProductOrArray : [newProductOrArray];
    if (addedList.length === 0) {
      setShowAddProduct(false);
      return;
    }

    setData(prev => {
      const existingCatIds = new Set(prev.categories.map(c => String(c.id)));
      const newCategories = [];
      addedList.forEach(item => {
        if (item?.category && !existingCatIds.has(String(item.category.id))) {
          existingCatIds.add(String(item.category.id));
          newCategories.push(item.category);
        }
      });

      return {
        ...prev,
        products: [...prev.products, ...addedList],
        categories: newCategories.length > 0 ? [...prev.categories, ...newCategories] : prev.categories,
        stats: {
          ...prev.stats,
          totalProducts: prev.stats.totalProducts + addedList.length,
        },
      };
    });
    setShowAddProduct(false);
  };

  useEffect(() => {
    if (isSubscriptionBlocked) {
      setLoading(false);
      return undefined;
    }

    fetchData();

    // Low-data notification check every 5 minutes ONLY while the tab/app is visible
    const notificationRefreshInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      refreshNotifications();
    }, NOTIFICATION_POLL_INTERVAL_MS);

    const handleVisibilityRefresh = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        if (Date.now() - lastNotificationRefreshRef.current >= NOTIFICATION_POLL_INTERVAL_MS) {
          refreshNotifications();
        }
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityRefresh);
    }

    return () => {
      clearInterval(notificationRefreshInterval);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityRefresh);
      }
    };
  }, [fetchData, refreshNotifications, isSubscriptionBlocked, NOTIFICATION_POLL_INTERVAL_MS]);

  // ── Global search ──────────────────────────────────────────────────────────
  const handleSearch = (q) => {
    if (isSubscriptionBlocked) return;
    setSearchQuery(q);
    if (!q.trim()) { setSearchResults([]); setSearchOpen(false); return; }
    const lower = q.toLowerCase();
    const results = [];
    data.products.forEach(p => {
      if (p.name?.toLowerCase().includes(lower) || p.sku?.toLowerCase().includes(lower))
        results.push({ type: 'Product', icon: '📦', label: p.name, sub: p.sku ? `SKU: ${p.sku}` : `Stock: ${p.stock}`, tab: 'products' });
    });
    data.suppliers.forEach(s => {
      if (s.name?.toLowerCase().includes(lower) || s.email?.toLowerCase().includes(lower))
        results.push({ type: 'Supplier', icon: '🏭', label: s.name, sub: s.email || s.contact || '', tab: 'suppliers' });
    });
    data.customers.forEach(c => {
      if (c.name?.toLowerCase().includes(lower) || c.email?.toLowerCase().includes(lower))
        results.push({ type: 'Customer', icon: '👥', label: c.name, sub: c.email || c.phone || '', tab: 'customers' });
    });
    data.categories.forEach(c => {
      if (c.name?.toLowerCase().includes(lower))
        results.push({ type: 'Category', icon: '🏷️', label: c.name, sub: '', tab: 'categories' });
    });
    data.sales.forEach(s => {
      const amount = `UGX ${parseFloat(s.total_amount || 0).toLocaleString()}`;
      if (amount.toLowerCase().includes(lower) || s.payment_method?.toLowerCase().includes(lower))
        results.push({ type: 'Sale', icon: '💰', label: `Sale — ${amount}`, sub: s.payment_method?.replace('_', ' '), tab: 'sales' });
    });
    setSearchResults(results.slice(0, 8));
    setSearchOpen(results.length > 0);
  };

  const goToResult = (result) => {
    if (isSubscriptionBlocked) return;
    setActiveTab(result.tab);
    setSearchQuery('');
    setSearchResults([]);
    setSearchOpen(false);
  };

  const isOwner = Boolean(
    (user.roles && user.roles.some(r => r.name === 'owner')) ||
    user.role === 'owner' ||
    user.is_owner
  );
  const isOwnerOrAdmin = isOwner || Boolean(user.roles && user.roles.some(r => ['admin'].includes(r.name)));

  // Tenant enabled modules + package entitlement check
  const tenantProfile = user?.tenant;
  const isModuleEnabled = useCallback((modId) => {
    if (modId === 'overview' || modId === 'settings' || modId === 'users' || modId === 'modules') return true;
    if (hasDevRole) return true;
    return isModuleAllowedForUser(tenantProfile, modId, user);
  }, [tenantProfile, user, hasDevRole]);

  // Redirect to overview if current tab is toggled off or excluded from plan (when active)
  useEffect(() => {
    if (isSubscriptionBlocked) {
      if (activeTab !== 'settings') {
        setActiveTabState('settings');
      }
      return;
    }
    if (!isModuleEnabled(activeTab)) {
      setActiveTab('overview');
    }
  }, [activeTab, isModuleEnabled, isSubscriptionBlocked, setActiveTab]);

  // Returns true if the user has a given permission (via any role), is owner/admin, or has the 'developer' role
  const hasPermission = (perm) => {
    if (isOwnerOrAdmin || hasDevRole) return true;
    return (user.roles || []).some(role =>
      (role.permissions || []).some(p => p.name === perm)
    );
  };

  const openAddProductModal = useCallback(() => {
    const limitMessage = getProductLimitViolation(user?.tenant, data.products.length, 1, user);
    if (limitMessage) {
      setLimitModal({
        title: 'Product Limit Reached',
        message: limitMessage,
      });
      return;
    }
    setShowAddProduct(true);
  }, [user, data.products.length]);

  const reportsModuleEnabled = isModuleEnabled('reports');
  const canRunReportAutomation =
    isOwnerOrAdmin ||
    hasPermission('reports.configure_automation') ||
    hasPermission('sales.report');

  // Global background report automation scheduler so scheduled/looped reports
  // execute on time regardless of which Dashboard tab is currently active.
  useEffect(() => {
    if (!token || !isOnline || isBrowserOffline() || isSubscriptionBlocked || !reportsModuleEnabled || !canRunReportAutomation) {
      return undefined;
    }

    let cancelled = false;
    let inFlight = false;
    let exactTimer = null;
    let nextScheduledRunMs = null;

    const clearExactTimer = () => {
      if (exactTimer) {
        clearTimeout(exactTimer);
        exactTimer = null;
      }
    };

    const runCheckDue = async () => {
      if (cancelled || inFlight) return false;
      inFlight = true;
      try {
        const res = await fetch(`${API}/report-preferences/check-due`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
          },
        });
        if (!res.ok || cancelled) return false;

        const json = await res.json();
        if (cancelled) return false;

        const generated = Array.isArray(json?.generated) ? json.generated : [];
        if (generated.length > 0) {
          const labelList = generated
            .map((g) => g.saved_report?.title || String(g.report_type || 'Report').replace(/_/g, ' '))
            .join(', ');
          toast.success(
            'Automated Report Saved',
            `${labelList} generated and added to Saved Reports.`
          );
          window.dispatchEvent(
            new CustomEvent('automated_reports_generated', { detail: generated })
          );
        }
        return true;
      } catch (err) {
        console.error('Background automation check failed:', err);
        return false;
      } finally {
        inFlight = false;
      }
    };

    const scheduleNextFromPreferences = async () => {
      if (cancelled) return;
      try {
        const res = await fetch(`${API}/report-preferences`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
          },
        });
        if (!res.ok || cancelled) return;

        const json = await res.json();
        if (cancelled || !Array.isArray(json?.data)) return;

        const activeTimestamps = json.data
          .filter((p) => p.is_enabled && p.next_run_at)
          .map((p) => new Date(p.next_run_at).getTime())
          .filter((ms) => !Number.isNaN(ms));

        clearExactTimer();
        if (activeTimestamps.length === 0) {
          nextScheduledRunMs = null;
          return;
        }

        const earliestMs = Math.min(...activeTimestamps);
        nextScheduledRunMs = earliestMs;
        const delayMs = earliestMs - Date.now();
        // Wait at least 500ms if already due to prevent tight retry loops; max ~24.8 days for setTimeout.
        const safeWaitMs = Math.min(Math.max(delayMs + 350, 500), 2147483647);

        exactTimer = setTimeout(async () => {
          const ok = await runCheckDue();
          if (ok && !cancelled) {
            scheduleNextFromPreferences();
          }
        }, safeWaitMs);
      } catch (err) {
        console.error('Failed to schedule next automated report check:', err);
      }
    };

    const handlePrefsUpdated = () => {
      scheduleNextFromPreferences();
    };

    // Only check on tab wake if a scheduled report's due timestamp has actually passed
    const handleVisibilityWake = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (nextScheduledRunMs !== null && Date.now() >= nextScheduledRunMs) {
        runCheckDue().then((ok) => {
          if (ok && !cancelled) {
            scheduleNextFromPreferences();
          }
        });
      }
    };

    window.addEventListener('report_preferences_updated', handlePrefsUpdated);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityWake);
    }

    // Run once on mount to catch any due reports, then rely solely on exactTimer (no 10s background polling!)
    runCheckDue().then(() => {
      if (!cancelled) {
        scheduleNextFromPreferences();
      }
    });

    return () => {
      cancelled = true;
      clearExactTimer();
      window.removeEventListener('report_preferences_updated', handlePrefsUpdated);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityWake);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, isOnline, isSubscriptionBlocked, reportsModuleEnabled, canRunReportAutomation]);

  // While subscription is expired, display all role-permitted modules in the sidebar
  // with lock icons; once subscribed, show only the modules included in the paid plan.
  const canShowModule = (modId) => (isSubscriptionBlocked ? true : isModuleEnabled(modId));

  const menuGroups = [
    {
      title: 'Operations',
      items: [
        { id: 'overview', label: 'Overview', icon: '📊' },
        ...(canShowModule('pos') && hasPermission('sales.create') ? [{ id: 'pos', label: 'POS Terminal', icon: '🖥️' }] : []),
        ...(canShowModule('sales') && hasPermission('sales.view') ? [{ id: 'sales', label: 'Sales History', icon: '💰' }] : []),
        ...(canShowModule('purchases') && hasPermission('purchases.view') ? [{ id: 'purchases', label: 'Purchases', icon: '🛒' }] : []),
        ...(canShowModule('stock-movements') && hasPermission('stock.view') ? [{ id: 'stock-movements', label: 'Stock Movements', icon: '🔄' }] : []),
        ...(canShowModule('reports') && (hasPermission('sales.report') || hasPermission('purchases.report')) ? [{ id: 'reports', label: 'Analytics & Reports', icon: '📈' }] : []),
      ]
    },
    {
      title: 'Documents',
      items: [
        ...(canShowModule('quotations') && hasPermission('sales.view') ? [{ id: 'quotations', label: 'Quotations', icon: '📋' }] : []),
        ...(canShowModule('invoices') && hasPermission('sales.view') ? [{ id: 'invoices', label: 'Invoices', icon: '📄' }] : []),
      ]
    },
    {
      title: 'Catalog & Inventory',
      items: [
        ...(canShowModule('products') && hasPermission('products.view') ? [{ id: 'products', label: 'Products & Stock', icon: '📦' }] : []),
        ...(canShowModule('categories') && hasPermission('categories.view') ? [{ id: 'categories', label: 'Categories', icon: '🏷️' }] : []),
      ]
    },
    {
      title: 'Relations',
      items: [
        ...(canShowModule('customers') && hasPermission('customers.view') ? [{ id: 'customers', label: 'Customers', icon: '👥' }] : []),
        ...(canShowModule('suppliers') && hasPermission('suppliers.view') ? [{ id: 'suppliers', label: 'Suppliers', icon: '🏭' }] : []),
      ]
    },
    {
      title: 'System & Intelligence',
      items: [
        ...(canShowModule('ai') ? [{ id: 'ai', label: 'AI Assistant', icon: '🤖' }] : []),
        ...(isOwnerOrAdmin || hasPermission('users.view') || hasPermission('roles.view') ? [{ id: 'users', label: 'User Control', icon: '🔑' }] : []),
        { id: 'settings', label: 'System Settings', icon: '⚙️' }
      ]
    }
  ];

  if (viewDevPortal && canAccessDeveloperPortal) {
    if (!isOnline) {
      return (
        <div style={{ padding: 24, minHeight: '100vh', background: '#f8fafc' }}>
          <OnlineOnlyGate
            featureName="Developer Portal"
            onRetryConnection={async () => {
              const online = await recheckConnection();
              if (online) {
                toast.success('Connection restored', 'You are back online.');
                fetchData();
              } else {
                toast.error('Still offline', 'Please verify your Wi-Fi or mobile data bundle is active.');
              }
            }}
            checkingConnection={checkingConnection}
            onNavigate={(tab) => {
              setViewDevPortal(false);
              setActiveTab(tab);
            }}
            onAddProduct={() => {
              setViewDevPortal(false);
              openAddProductModal();
            }}
            canSell={isModuleEnabled('pos') && hasPermission('sales.create')}
            canAddProduct={isModuleEnabled('products') && hasPermission('products.create')}
            canViewCategories={isModuleEnabled('categories') && hasPermission('categories.view')}
          />
        </div>
      );
    }
    return (
      <DeveloperPortal
        user={user}
        token={token}
        onLogout={onLogout}
        onSwitchToApp={() => setViewDevPortal(false)}
      />
    );
  }

  if (loading && !isSubscriptionBlocked) {
    return (
      <div style={styles.loadingContainer}>
        <div style={styles.spinner}></div>
        <p style={styles.loadingText}>Loading your dashboard...</p>
      </div>
    );
  }

  return (
    <div style={styles.dashboard} className="dash-root">
      {/* Mobile nav overlay */}
      <div className={`mob-nav-overlay${mobileNavOpen ? ' open' : ''}`} onClick={() => setMobileNavOpen(false)} />

      {/* Header */}
      <header style={styles.header} className="dash-header">
        <div style={styles.headerLeft} className="dash-header-left">
          {/* Hamburger — mobile only */}
          <button
            className="ham-btn"
            onClick={() => setMobileNavOpen(v => !v)}
            aria-label="Open navigation"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>

          {/* Clean enterprise brand badge matching login */}
          <div className="header-brand" style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <img
              src={getAppLogoUrl(user?.tenant)}
              alt={`${user.tenant?.name || 'Business'} logo`}
              className="header-brand-logo"
              style={{
                width: 32, height: 32, objectFit: 'contain',
                borderRadius: 0, flexShrink: 0,
                border: '1px solid #e2e8f0',
                background: '#ffffff',
                padding: 2,
              }}
              onError={(e) => {
                if (!e.currentTarget.src.endsWith(DEFAULT_APP_LOGO)) {
                  e.currentTarget.src = DEFAULT_APP_LOGO;
                }
              }}
            />
            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <span className="header-brand-name" style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.02em', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {user.tenant?.name || 'Catalog Plus'}
              </span>
              {!user.tenant?.name && (
                <span className="header-brand-subtitle" style={{ fontSize: 11, color: '#64748b', fontWeight: 500, letterSpacing: '0.01em' }}>
                  Enterprise
                </span>
              )}
            </div>
          </div>

          <div
            className="header-left-divider"
            style={{ width: 1, height: 28, backgroundColor: '#e2e8f0', flexShrink: 0 }}
          />

          <div style={styles.userInfo} className="header-user-info">
            <div style={styles.userAvatar} className="header-user-avatar">
              {(user?.name || user?.username || 'U').charAt(0).toUpperCase()}
            </div>
            <div style={{ ...styles.userDetails }} className="user-details-text">
              <span style={styles.userName} className="header-user-name">{user?.name || user?.username || 'User'}</span>
              <span style={styles.userRole} className="header-user-role">
                {user?.roles && user.roles.length > 0
                  ? user.roles.map(r => r.name).join(', ')
                  : (user?.role || 'No role')}
              </span>
            </div>
          </div>
        </div>

        <div style={styles.headerCenter} className="header-search">
          <div style={{ ...styles.searchContainer, position: 'relative' }} className="header-search-input-wrap">
            <span className="header-search-icon" style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#94a3b8',
              pointerEvents: 'none'
            }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </span>
            <input
              style={{
                ...styles.searchInput,
                ...(isSubscriptionBlocked ? { opacity: 0.6, cursor: 'not-allowed', backgroundColor: '#f8fafc' } : {}),
              }}
              type="text"
              disabled={isSubscriptionBlocked}
              placeholder={
                isSubscriptionBlocked
                  ? 'Subscription expired — subscribe in System Settings'
                  : 'Search products, suppliers, customers... (/)'
              }
              value={searchQuery}
              onChange={(e) => handleSearch(e.target.value)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 150)}
              onFocus={() => !isSubscriptionBlocked && searchResults.length > 0 && setSearchOpen(true)}
            />
            <span className="header-search-shortcut" style={{
              position: 'absolute',
              right: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              padding: '1px 6px',
              fontSize: 11,
              fontWeight: 600,
              color: '#94a3b8',
              background: '#f1f5f9',
              border: '1px solid #e2e8f0',
              borderRadius: 0,
              pointerEvents: 'none'
            }}>
              /
            </span>

            {searchOpen && searchResults.length > 0 && (
              <div style={{
                position: 'absolute',
                top: 'calc(100% + 8px)',
                left: 0,
                right: 0,
                zIndex: 1000,
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 0,
                boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.08), 0 8px 10px -6px rgba(0, 0, 0, 0.04)',
                overflow: 'hidden',
              }}>
                {searchResults.map((r, i) => (
                  <div
                    key={i}
                    onMouseDown={() => goToResult(r)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '10px 16px',
                      cursor: 'pointer',
                      borderBottom: i < searchResults.length - 1 ? '1px solid #f1f5f9' : 'none',
                      transition: 'background-color 0.12s ease',
                    }}
                    onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                  >
                    <span style={{ fontSize: 18, width: 22, textAlign: 'center' }}>{r.icon}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {r.label}
                      </div>
                      {r.sub && <div style={{ fontSize: 12, color: '#64748b' }}>{r.sub}</div>}
                    </div>
                    <span style={{
                      fontSize: 11,
                      fontWeight: 600,
                      color: '#4338ca',
                      background: '#eef2ff',
                      border: '1px solid #c7d2fe',
                      padding: '2px 8px',
                      borderRadius: 9999
                    }}>
                      {r.type}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Topbar Subscription Days Left Badge */}
          {subBadge && pillColors && (
            <button
              type="button"
              className="sub-topbar-pill"
              onClick={() => {
                setSettingsInitialTab('subscription');
                setActiveTab('settings');
              }}
              title={subBadge.subText ? `${subBadge.subText} (Click to manage subscription)` : 'Subscription Settings'}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: '3px 12px',
                borderRadius: 0,
                fontSize: 11.5,
                fontWeight: 600,
                fontFamily: 'inherit',
                cursor: 'pointer',
                border: `1px solid ${pillColors.border}`,
                backgroundColor: pillColors.bg,
                color: pillColors.color,
                transition: 'all 0.15s ease',
                textDecoration: 'none',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  backgroundColor: pillColors.dot,
                  flexShrink: 0,
                }}
              />
              <span className="sub-pill-text-long">{subBadge.text}</span>
              <span className="sub-pill-text-short">{subBadge.shortText}</span>
            </button>
          )}
        </div>

        <div style={styles.headerRight} className="dash-header-right">
          <div 
            className="header-notif-wrap"
            aria-label="Notifications"
            style={{ ...styles.notificationIcon, color: '#64748b', fontSize: '18px', position: 'relative', cursor: 'pointer' }}
            onClick={() => {
              const nextOpen = !showNotifications;
              setShowNotifications(nextOpen);
              if (nextOpen && Date.now() - lastNotificationRefreshRef.current >= 60000) {
                refreshNotifications();
              }
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            {data.stats.lowStockCount > 0 && (
              <span style={{
                position: 'absolute',
                top: -4,
                right: -4,
                background: '#dc2626',
                color: '#fff',
                borderRadius: '50%',
                width: 16,
                height: 16,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 10,
                fontWeight: 700
              }}>
                {data.stats.lowStockCount}
              </span>
            )}
            
            {showNotifications && (
              <div className="header-notifications-dropdown" style={{
                position: 'absolute',
                top: '100%',
                right: 0,
                marginTop: 8,
                width: 360,
                maxHeight: 450,
                overflowY: 'auto',
                background: '#fff',
                border: '1.5px solid #e2e8f0',
                borderRadius: 0,
                boxShadow: '0 10px 40px rgba(0,0,0,0.12)',
                zIndex: 1000
              }}
              onClick={(e) => e.stopPropagation()}
              >
                <div style={{ padding: '12px 16px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#0f172a' }}>Notifications</h3>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <button 
                      onClick={() => refreshNotifications({ force: true })} 
                      style={{ 
                        background: 'none', 
                        border: 'none', 
                        cursor: 'pointer', 
                        fontSize: 16, 
                        color: '#4f46e5',
                        padding: '4px',
                        borderRadius: 4,
                        transition: 'background 0.15s'
                      }}
                      onMouseEnter={e => e.currentTarget.style.background = '#f0f0ff'}
                      onMouseLeave={e => e.currentTarget.style.background = 'none'}
                      title="Refresh notifications"
                    >
                      🔄
                    </button>
                    <button onClick={() => setShowNotifications(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 18, color: '#94a3b8' }}>×</button>
                  </div>
                </div>
                
                {/* Low/Out of Stock Section */}
                {(() => {
                  const notifLowStock = notificationSummary
                    ? notificationSummary.lowStock
                    : data.products
                        .filter(p => p.stock <= (p.reorder_level || 10))
                        .sort((a, b) => a.stock - b.stock);
                  const notifLowStockCount = notificationSummary
                    ? notificationSummary.lowStockCount
                    : data.stats.lowStockCount;
                  const notifRecentSales = notificationSummary ? notificationSummary.recentSales : data.sales;
                  const notifRecentPurchases = notificationSummary ? notificationSummary.recentPurchases : data.purchases;

                  return (
                    <>
                {notifLowStockCount > 0 && (
                  <div>
                    <div style={{ padding: '8px 16px', background: '#fef2f2', borderBottom: '1px solid #fecaca', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: '#dc2626' }}>⚠️ Stock Alert ({notifLowStockCount})</p>
                      <button 
                        onClick={() => { setActiveTab('products'); setShowNotifications(false); }}
                        style={{ fontSize: 10, color: '#dc2626', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>
                        VIEW ALL →
                      </button>
                    </div>
                    {notifLowStock
                      .slice(0, 3)
                      .map(product => (
                      <div key={product.id} style={{ 
                        padding: '10px 16px', 
                        borderBottom: '1px solid #f8fafc', 
                        cursor: 'pointer',
                        background: product.stock === 0 ? '#fef2f2' : 'transparent',
                        transition: 'background 0.15s'
                      }}
                        onClick={() => { setActiveTab('products'); setShowNotifications(false); }}
                        onMouseEnter={e => e.currentTarget.style.background = product.stock === 0 ? '#fee2e2' : '#f8fafc'}
                        onMouseLeave={e => e.currentTarget.style.background = product.stock === 0 ? '#fef2f2' : 'transparent'}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                          <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: '#0f172a' }}>{product.name}</p>
                          {product.stock === 0 && (
                            <span style={{ 
                              fontSize: 9, 
                              fontWeight: 700, 
                              color: '#dc2626', 
                              background: '#fee2e2', 
                              padding: '2px 6px', 
                              borderRadius: 4 
                            }}>OUT OF STOCK</span>
                          )}
                        </div>
                        <p style={{ margin: 0, fontSize: 11, color: product.stock === 0 ? '#dc2626' : '#64748b' }}>
                          Stock: <strong>{product.stock}</strong> {product.unit || 'units'} • Reorder at {product.reorder_level || 10}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
                
                {/* Recent Sales Section */}
                {notifRecentSales.length > 0 && (
                  <div>
                    <div style={{ padding: '8px 16px', background: '#f0fdf4', borderBottom: '1px solid #bbf7d0' }}>
                      <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: '#16a34a' }}>💰 Recent Sales</p>
                    </div>
                    {notifRecentSales.slice(0, 2).map(sale => (
                      <div key={sale.id} style={{ 
                        padding: '10px 16px', 
                        borderBottom: '1px solid #f8fafc', 
                        cursor: 'pointer',
                        transition: 'background 0.15s'
                      }}
                        onClick={() => { setActiveTab('sales'); setShowNotifications(false); }}
                        onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                          <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: '#0f172a' }}>
                            {sale.customer?.name || 'Walk-in Customer'}
                          </p>
                          <span style={{ fontSize: 12, fontWeight: 700, color: '#16a34a' }}>
                            UGX {parseFloat(sale.total_amount || 0).toLocaleString()}
                          </span>
                        </div>
                        <p style={{ margin: 0, fontSize: 11, color: '#64748b' }}>
                          {formatDateTime(sale.sale_date || sale.created_at)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
                
                {/* Recent Purchases Section */}
                {notifRecentPurchases.length > 0 && (
                  <div>
                    <div style={{ padding: '8px 16px', background: '#eff6ff', borderBottom: '1px solid #bfdbfe' }}>
                      <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: '#2563eb' }}>🛒 Recent Purchases</p>
                    </div>
                    {notifRecentPurchases.slice(0, 2).map(purchase => (
                      <div key={purchase.id} style={{ 
                        padding: '10px 16px', 
                        borderBottom: '1px solid #f8fafc', 
                        cursor: 'pointer',
                        transition: 'background 0.15s'
                      }}
                        onClick={() => { setActiveTab('purchases'); setShowNotifications(false); }}
                        onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                          <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: '#0f172a' }}>
                            {purchase.supplier?.name || 'Supplier'}
                          </p>
                          <span style={{ fontSize: 12, fontWeight: 700, color: '#2563eb' }}>
                            UGX {parseFloat(purchase.total_amount || 0).toLocaleString()}
                          </span>
                        </div>
                        <p style={{ margin: 0, fontSize: 11, color: '#64748b' }}>
                          {formatDate(purchase.purchase_date || purchase.created_at)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
                
                {/* No notifications */}
                {notifLowStockCount === 0 && notifRecentSales.length === 0 && notifRecentPurchases.length === 0 && (
                  <div style={{ padding: '40px 16px', textAlign: 'center' }}>
                    <div style={{ fontSize: 32, marginBottom: 8 }}>✓</div>
                    <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>All caught up! No new notifications</p>
                  </div>
                )}
                
                {/* View All Link */}
                {(notifLowStockCount > 3 || notifRecentSales.length > 2 || notifRecentPurchases.length > 2) && (
                  <div style={{ padding: '10px 16px', textAlign: 'center', borderTop: '1px solid #f1f5f9' }}>
                    <button 
                      onClick={() => setShowNotifications(false)}
                      style={{ 
                        fontSize: 12, 
                        color: '#64748b', 
                        background: 'none', 
                        border: 'none', 
                        cursor: 'pointer',
                        fontWeight: 600
                      }}>
                      Close Notifications
                    </button>
                  </div>
                )}
                    </>
                  );
                })()}
              </div>
            )}
          </div>
          {canAccessDeveloperPortal && (
            <Button
              variant="primary"
              size="sm"
              className="header-dev-btn"
              onClick={() => {
                if (!isOnline) {
                  toast.error('Online required', 'Developer Portal requires an internet connection.');
                  return;
                }
                setViewDevPortal(true);
              }}
              style={{ backgroundColor: '#4338ca', borderColor: '#4338ca', whiteSpace: 'nowrap', borderRadius: 0 }}
            >
              ⚡ Developer Portal
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            className="header-logout-btn"
            aria-label="Logout"
            title="Logout"
            onClick={onLogout}
            style={{ borderRadius: 0 }}
          >
            <span className="logout-text-long">Logout</span>
            <span className="logout-text-short" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </span>
          </Button>
        </div>
      </header>

      <div style={styles.container} className="dash-container">
        {/* Sidebar */}
        <nav style={styles.sidebar} className={`dash-sidebar${mobileNavOpen ? ' open' : ''}`}>
          <div style={{ padding: '20px 12px 16px', display: 'flex', flexDirection: 'column', height: '100%' }}>
            {/* Close button — mobile only */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <p style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '0 8px', margin: 0 }}>
                Main Menu
              </p>
              <button
                className="ham-btn"
                onClick={() => setMobileNavOpen(false)}
                style={{ marginLeft: 'auto' }}
                aria-label="Close navigation"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            {/* Grouped Nav Sections */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, overflowY: 'auto', flex: 1, paddingRight: 4 }}>
              {menuGroups.map((group, groupIdx) => {
                const validItems = group.items;
                if (!validItems || validItems.length === 0) return null;
                return (
                  <div
                    key={groupIdx}
                    data-testid={`sidebar-section-${group.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                    style={{ display: 'flex', flexDirection: 'column', gap: 4 }}
                  >
                    <p style={{
                      fontSize: 10,
                      fontWeight: 700,
                      color: '#94a3b8',
                      textTransform: 'uppercase',
                      letterSpacing: '0.08em',
                      padding: '0 8px',
                      margin: '0 0 4px 0'
                    }}>
                      {group.title}
                    </p>
                    {validItems.map(item => {
                      const isModuleLocked = isSubscriptionBlocked && item.id !== 'settings';
                      const isItemActive = !isModuleLocked && activeTab === item.id;

                      const isOnlineOnlyNav = !OFFLINE_ALLOWED_TABS.has(item.id);
                      const isDimmedOffline = !isOnline && isOnlineOnlyNav && !isModuleLocked;

                      return (
                        <button
                          key={item.id}
                          className={`dash-sidebar-item${isItemActive ? ' is-active' : ''}${isModuleLocked ? ' is-locked' : ''}`}
                          data-testid={`sidebar-item-${item.id}`}
                          data-locked={isModuleLocked ? 'true' : 'false'}
                          aria-disabled={isModuleLocked ? 'true' : undefined}
                          style={{
                            ...styles.menuItem,
                            ...(isItemActive ? styles.menuItemActive : {}),
                            ...(isModuleLocked
                              ? {
                                  opacity: 0.62,
                                  cursor: 'not-allowed',
                                  color: '#94a3b8',
                                  backgroundColor: '#f8fafc',
                                }
                              : isDimmedOffline
                                ? { opacity: 0.65 }
                                : {}),
                          }}
                          title={
                            isModuleLocked
                              ? `${item.label} is locked — subscribe to a plan in System Settings to unlock`
                              : isDimmedOffline
                                ? `${item.label} requires an internet connection`
                                : undefined
                          }
                          onClick={() => {
                            if (isModuleLocked) {
                              toast.warning(
                                'Module Locked',
                                `Your subscription has expired. Subscribe to a plan in System Settings to unlock ${item.label}.`
                              );
                              setSettingsInitialTab('subscription');
                              setActiveTabState('settings');
                              if (window.location.pathname !== '/settings') {
                                window.history.replaceState(null, '', '/settings');
                              }
                              setMobileNavOpen(false);
                              return;
                            }
                            if (item.id === 'settings') {
                              setSettingsInitialTab('hub');
                              setSettingsResetKey(k => k + 1);
                              setActiveTab('settings');
                            } else {
                              setActiveTab(item.id);
                            }
                            setMobileNavOpen(false);
                          }}
                        >
                          <span style={styles.menuIcon}>{item.icon}</span>
                          <span style={styles.menuLabel}>{item.label}</span>
                          {isModuleLocked && (
                            <span
                              data-testid={`sidebar-lock-${item.id}`}
                              aria-label={`${item.label} locked`}
                              style={{
                                marginLeft: 'auto',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: 22,
                                height: 22,
                                background: '#fee2e2',
                                border: '1px solid #fecaca',
                                color: '#b91c1c',
                                fontSize: 11,
                                flexShrink: 0,
                              }}
                            >
                              <i className="fa-solid fa-lock" aria-hidden="true" />
                            </span>
                          )}
                          {isDimmedOffline && (
                            <span
                              style={{
                                marginLeft: 'auto',
                                fontSize: 9.5,
                                fontWeight: 700,
                                padding: '1px 5px',
                                background: '#f1f5f9',
                                color: '#64748b',
                                border: '1px solid #cbd5e1',
                                textTransform: 'uppercase',
                                letterSpacing: '0.03em',
                              }}
                            >
                              Online
                            </span>
                          )}
                          {isItemActive && <div className="dash-sidebar-active-indicator" style={styles.activeIndicator} />}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {/* PWA Install App Control in sidebar footer */}
            <div style={{ paddingTop: 12, marginTop: 8, borderTop: '1px solid #e2e8f0' }}>
              <PwaInstallControl variant="sidebar" />
            </div>
          </div> 
        </nav>

        {/* Main Content */}
        <main style={styles.main} className="dash-main">
          <OfflineStatusBar
            isOnline={isOnline}
            checkingConnection={checkingConnection}
            onRetryConnection={async () => {
              const online = await recheckConnection();
              if (online) {
                toast.success('Connection restored', 'Connected to Catalog Plus servers.');
                fetchData();
              } else {
                toast.error('Still offline', 'Could not reach the server. Please verify your Wi-Fi or mobile data bundle.');
              }
            }}
            outboxItems={outboxItems}
            syncing={syncingOffline}
            updateAvailable={updateAvailable}
            onSyncNow={runOfflineSync}
            onDiscardItem={handleDiscardOfflineItem}
            onApplyUpdate={applyUpdate}
            onNavigate={setActiveTab}
            onAddProduct={openAddProductModal}
            canSell={isModuleEnabled('pos') && hasPermission('sales.create')}
            canAddProduct={isModuleEnabled('products') && hasPermission('products.create')}
          />

          {error && (
            <div style={styles.errorBanner}>
              <span style={styles.errorIcon}>⚠️</span>
              <span>{error}</span>
              <Button variant="secondary" size="sm" onClick={fetchData}>
                Retry
              </Button>
            </div>
          )}

                    <ErrorBoundary fallbackTitle={`Error Loading ${activeTab.toUpperCase()}`}>
          {isSubscriptionBlocked ? (
            <Settings
              user={user}
              token={token}
              toast={toast}
              onBusinessInfoUpdate={onUserUpdate}
              initialTab={settingsInitialTab}
              onTabChange={setSettingsInitialTab}
              resetKey={settingsResetKey}
              isOwner={isOwner || hasDevRole}
              subscriptionExpired={true}
            />
          ) : !isOnline && !OFFLINE_ALLOWED_TABS.has(activeTab) ? (
            <OnlineOnlyGate
              featureName={ONLINE_ONLY_TAB_LABELS[activeTab] || 'This feature'}
              onRetryConnection={async () => {
                const online = await recheckConnection();
                if (online) {
                  toast.success('Connection restored', 'Connected to Catalog Plus servers.');
                  fetchData();
                } else {
                  toast.error('Still offline', 'Could not reach the server. Please verify your Wi-Fi or mobile data bundle.');
                }
              }}
              checkingConnection={checkingConnection}
              onNavigate={setActiveTab}
              onAddProduct={openAddProductModal}
              canSell={isModuleEnabled('pos') && hasPermission('sales.create')}
              canAddProduct={isModuleEnabled('products') && hasPermission('products.create')}
              canViewCategories={isModuleEnabled('categories') && hasPermission('categories.view')}
            />
          ) : (
            <>
{activeTab === 'overview' && <OverviewTab data={data} loading={loading} onNavigate={setActiveTab} onAddProduct={openAddProductModal}
            canSell={hasPermission('sales.create')}
            canAddProduct={hasPermission('products.create')}
            canAddSupplier={hasPermission('suppliers.create')}
            canRecordPurchase={hasPermission('purchases.create')}
            user={user}
            isOnline={isOnline}
          />}
          {activeTab === 'pos' && (
            <POSTab
              products={data.products}
              categories={data.categories}
              customers={data.customers}
              token={token}
              user={user}
              isOnline={isOnline}
              canSell={hasPermission('sales.create')}
              toast={toast}
              onSaleCompleted={(saleOrSales) => {
                const salesArray = Array.isArray(saleOrSales) ? saleOrSales : [saleOrSales];
                if (salesArray.length === 0) return;

                const isOfflineBatch = salesArray.some((s) => Boolean(s?._offlinePending));

                setData(prev => {
                  // Collect new customers from salesArray
                  const newCustomers = [];
                  salesArray.forEach(sale => {
                    const newCustomerEntry = sale.customer;
                    if (
                      newCustomerEntry &&
                      !prev.customers.some(c => c.id === newCustomerEntry.id) &&
                      !newCustomers.some(c => c.id === newCustomerEntry.id)
                    ) {
                      newCustomers.push(newCustomerEntry);
                    }
                  });

                  // Sum up quantities deducted per product_id across all sales in salesArray
                  const qtyDeductions = {};
                  salesArray.forEach(sale => {
                    const items = sale.sale_items || sale.saleItems || [];
                    items.forEach(item => {
                      const pId = item.product_id;
                      qtyDeductions[pId] = (qtyDeductions[pId] || 0) + Number(item.quantity || 0);
                    });
                  });

                  // Calculate new stock and low stock count
                  const updatedProducts = prev.products.map(p => {
                    const deduction = qtyDeductions[p.id] || 0;
                    return deduction > 0 ? { ...p, stock: Math.max(0, p.stock - deduction) } : p;
                  });

                  // Prepend new sales avoiding duplicate IDs
                  const existingSaleIds = new Set(prev.sales.map(s => s.id));
                  const newSales = salesArray.filter(s => !existingSaleIds.has(s.id));

                  const batchTotal = salesArray.reduce((sum, s) => sum + parseFloat(s.total_amount || 0), 0);

                  return {
                    ...prev,
                    sales: [...newSales, ...prev.sales],
                    stats: { 
                      ...prev.stats, 
                      totalSales: prev.stats.totalSales + batchTotal,
                      lowStockCount: updatedProducts.filter(p => p.stock <= (p.reorder_level || 10)).length
                    },
                    products: updatedProducts,
                    customers: newCustomers.length > 0
                      ? [...prev.customers, ...newCustomers]
                      : prev.customers,
                  };
                });

                const totalAmount = salesArray.reduce((sum, s) => sum + parseFloat(s.total_amount || 0), 0);
                if (isOfflineBatch) {
                  toast.success(
                    salesArray.length > 1 ? 'Batch sales saved offline' : 'Sale saved offline',
                    `UGX ${totalAmount.toLocaleString()} queued and will sync automatically when back online.`
                  );
                } else if (salesArray.length > 1) {
                  toast.success('Batch sales completed!', `${salesArray.length} sales (UGX ${totalAmount.toLocaleString()}) recorded.`);
                } else {
                  toast.success('Sale completed!', `UGX ${totalAmount.toLocaleString()} recorded.`);
                }
                
                // Refresh lightweight notification summary (< 1 KB) after sale when online
                if (isOnline && !isOfflineBatch) {
                  setTimeout(() => refreshNotifications({ force: true }), 1000);
                }
              }}
            />
          )}
          {activeTab === 'products' && (
            <ProductsTab
              products={data.products}
              onAddProduct={openAddProductModal}
              loading={loading}
              token={token}
              user={user}
              isOnline={isOnline}
              categories={data.categories}
              suppliers={data.suppliers}
              toast={toast}
              canCreate={hasPermission('products.create')}
              canEdit={hasPermission('products.edit')}
              canDelete={hasPermission('products.delete')}
              onProductDeleted={(id) => setData(prev => ({ ...prev, products: prev.products.filter(p => p.id !== id) }))}
              onProductUpdated={(updated) => setData(prev => ({
                ...prev,
                products: prev.products.map(p => p.id === updated.id ? updated : p)
              }))}
            />
          )}
          {activeTab === 'categories' && (
            <CategoriesTab
              categories={data.categories}
              products={data.products}
              loading={loading}
              token={token}
              tenantId={user.tenant_id}
              isOnline={isOnline}
              canCreate={hasPermission('categories.create')}
              canEdit={hasPermission('categories.edit')}
              canDelete={hasPermission('categories.delete')}
              onCategoryAdded={cat => {
                setData(prev => ({ ...prev, categories: [...prev.categories, cat] }));
                if (cat?._offlinePending) {
                  toast.success('Category saved offline', `"${cat.name}" will sync automatically when back online.`);
                }
              }}
              onCategoryUpdated={cat => setData(prev => ({ ...prev, categories: prev.categories.map(c => c.id === cat.id ? cat : c) }))}
              onCategoryDeleted={id => setData(prev => ({ ...prev, categories: prev.categories.filter(c => c.id !== id) }))}
            />
          )}
          {activeTab === 'suppliers' && (
            <SuppliersTab
              suppliers={data.suppliers}
              loading={loading}
              token={token}
              user={user}
              toast={toast}
              canCreate={hasPermission('suppliers.create')}
              canEdit={hasPermission('suppliers.edit')}
              canDelete={hasPermission('suppliers.delete')}
              onSupplierAdded={s => setData(prev => ({ ...prev, suppliers: [...prev.suppliers, s] }))}
              onSupplierUpdated={s => setData(prev => ({ ...prev, suppliers: prev.suppliers.map(x => x.id === s.id ? s : x) }))}
              onSupplierDeleted={id => setData(prev => ({ ...prev, suppliers: prev.suppliers.filter(s => s.id !== id) }))}
            />
          )}
          {activeTab === 'customers' && (
            <CustomersTab
              customers={data.customers}
              loading={loading}
              token={token}
              user={user}
              toast={toast}
              canCreate={hasPermission('customers.create')}
              canEdit={hasPermission('customers.edit')}
              canDelete={hasPermission('customers.delete')}
              onCustomerAdded={customer => setData(prev => ({ ...prev, customers: [...prev.customers, customer] }))}
              onCustomerUpdated={customer => setData(prev => ({ ...prev, customers: prev.customers.map(c => c.id === customer.id ? customer : c) }))}
              onCustomerDeleted={id => setData(prev => ({ ...prev, customers: prev.customers.filter(c => c.id !== id) }))}
            />
          )}
          {activeTab === 'sales' && <SalesTab sales={data.sales} loading={loading} onNewSale={() => setActiveTab('pos')} token={token} user={user} canCreate={hasPermission('sales.create')} canEdit={hasPermission('sales.edit')} canDelete={hasPermission('sales.delete')} onSaleDeleted={sale => setData(prev => ({
            ...prev,
            sales: prev.sales.filter(s => s.id !== sale.id),
            products: prev.products.map(p => {
              const item = (sale.sale_items || sale.saleItems || []).find(i => i.product_id === p.id);
              return item ? { ...p, stock: p.stock + Number(item.quantity) } : p;
            }),
          }))} />}
          {activeTab === 'invoices' && (
            <InvoicesTab
              sales={data.sales}
              customers={data.customers}
              user={user}
              token={token}
              toast={toast}
            />
          )}
          {activeTab === 'quotations' && (
            <QuotationsTab
              customers={data.customers}
              products={data.products}
              user={user}
              token={token}
              toast={toast}
              canCreate={hasPermission('sales.create') || isOwnerOrAdmin}
              canEdit={hasPermission('sales.edit') || isOwnerOrAdmin}
              canDelete={hasPermission('sales.delete') || isOwnerOrAdmin}
              onNavigateToInvoices={() => setActiveTab('invoices')}
            />
          )}
          {activeTab === 'purchases' && (
            <PurchasesTab
              purchases={data.purchases}
              loading={loading}
              token={token}
              user={user}
              suppliers={data.suppliers}
              products={data.products}
              categories={data.categories}
              toast={toast}
              canCreate={hasPermission('purchases.create')}
              canEdit={hasPermission('purchases.edit')}
              canDelete={hasPermission('purchases.delete')}
              onPurchaseAdded={(p, newProducts = [], newCategories = []) => {
                setData(prev => {
                  const qtyAddedByProduct = new Map();
                  (p.purchase_items || []).forEach(item => {
                    const pid = String(item.product_id);
                    qtyAddedByProduct.set(pid, (qtyAddedByProduct.get(pid) || 0) + Number(item.quantity || 0));
                  });

                  const updatedProducts = prev.products.map(prod => {
                    const addedQty = qtyAddedByProduct.get(String(prod.id));
                    return addedQty ? { ...prod, stock: Number(prod.stock || 0) + addedQty } : prod;
                  });

                  const existingProdIds = new Set(updatedProducts.map(ep => String(ep.id)));
                  const addedNewProducts = (newProducts || []).filter(np => np && !existingProdIds.has(String(np.id)));
                  const mergedProducts = addedNewProducts.length > 0
                    ? [...updatedProducts, ...addedNewProducts]
                    : updatedProducts;

                  const existingCatIds = new Set(prev.categories.map(c => String(c.id)));
                  const addedCategories = [];
                  [...(newCategories || []), ...(newProducts || []).map(np => np?.category).filter(Boolean)].forEach(cat => {
                    if (cat && cat.id != null && !existingCatIds.has(String(cat.id))) {
                      existingCatIds.add(String(cat.id));
                      addedCategories.push(cat);
                    }
                  });
                  const mergedCategories = addedCategories.length > 0
                    ? [...prev.categories, ...addedCategories]
                    : prev.categories;

                  return {
                    ...prev,
                    purchases: [p, ...prev.purchases],
                    products: mergedProducts,
                    categories: mergedCategories,
                    stats: {
                      ...prev.stats,
                      totalPurchases: prev.stats.totalPurchases + parseFloat(p.total_amount || 0),
                      totalProducts: prev.stats.totalProducts + addedNewProducts.length,
                    },
                  };
                });
              }}
              onPurchaseUpdated={(updated) => {
                setData(prev => ({
                  ...prev,
                  purchases: prev.purchases.map(p => p.id === updated.id ? updated : p),
                }));
              }}
              onPurchaseDeleted={(id, deletedPurchase) => {
                setData(prev => ({
                  ...prev,
                  purchases: prev.purchases.filter(p => p.id !== id),
                  stats: { ...prev.stats, totalPurchases: prev.stats.totalPurchases - parseFloat(deletedPurchase?.total_amount || 0) },
                  // Reverse stock
                  products: prev.products.map(prod => {
                    const item = (deletedPurchase?.purchase_items || []).find(i => i.product_id === prod.id);
                    return item ? { ...prod, stock: Math.max(0, prod.stock - item.quantity) } : prod;
                  }),
                }));
              }}
            />
          )}
          {activeTab === 'reports' && <ReportsTab data={data} loading={loading} token={token} user={user} />}
          {activeTab === 'ai' && <AiTab token={token} data={data} user={user} />}
          {activeTab === 'stock-movements' && <StockMovementsTab token={token} products={data.products} canCreate={hasPermission('stock.view')} />}
          {activeTab === 'users' && (isOwnerOrAdmin || hasPermission('users.view') || hasPermission('roles.view')) && (
            <UsersTab token={token} user={user} toast={toast} onUserUpdate={onUserUpdate}
              canCreate={isOwnerOrAdmin || hasPermission('users.create')}
              canEdit={isOwnerOrAdmin || hasPermission('users.edit')}
              canDelete={isOwnerOrAdmin || hasPermission('users.delete')}
              canViewRoles={isOwnerOrAdmin || hasPermission('roles.view')} />
          )}
          {activeTab === 'settings' && (
            <Settings
              user={user}
              token={token}
              toast={toast}
              onBusinessInfoUpdate={onUserUpdate}
              initialTab={settingsInitialTab}
              onTabChange={setSettingsInitialTab}
              resetKey={settingsResetKey}
              isOwner={isOwner || hasDevRole}
              subscriptionExpired={false}
            />
          )}
            </>
          )}
                  </ErrorBoundary>
        </main>
      </div>

      {/* Add Product(s) Modal */}
      <Modal
        isOpen={showAddProduct}
        onClose={() => setShowAddProduct(false)}
        title="Add New Product(s)"
        size="lg"
        maxWidth="860px"
      >
        <AddProductForm
          token={token}
          tenantId={user.tenant_id}
          tenant={user?.tenant}
          user={user}
          isOnline={isOnline}
          existingProducts={data.products}
          currentProductCount={data.products.length}
          categories={data.categories}
          suppliers={data.suppliers}
          onSuccess={(res) => {
            handleAddProduct(res);
            const list = Array.isArray(res) ? res : [res];
            const isOffline = list.some((p) => Boolean(p?._offlinePending));
            if (isOffline) {
              toast.success(
                list.length > 1 ? 'Products saved offline' : 'Product saved offline',
                list.length > 1
                  ? `${list.length} products queued and will sync automatically when online.`
                  : `"${list[0]?.name}" queued and will sync automatically when online.`
              );
            } else if (Array.isArray(res)) {
              toast.success('Products added', `${res.length} products added to inventory.`);
            } else {
              toast.success('Product added', `"${res.name}" added to inventory.`);
            }
          }}
          onCancel={() => setShowAddProduct(false)}
        />
      </Modal>

      {/* Package Quota / Upgrade Notification Modal */}
      <Modal
        isOpen={Boolean(limitModal)}
        onClose={() => setLimitModal(null)}
        title={limitModal?.title || 'Package Limit Reached'}
        size="sm"
      >
        {limitModal && (
          <div data-testid="package-limit-modal" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{
              padding: '14px 16px',
              borderRadius: 10,
              background: '#fffbeb',
              border: '1px solid #fcd34d',
              color: '#92400e',
              fontSize: 14,
              lineHeight: 1.55,
              fontWeight: 500,
            }}>
              {limitModal.message}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button variant="secondary" onClick={() => setLimitModal(null)}>
                Close
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setLimitModal(null);
                  setSettingsInitialTab('subscription');
                  setActiveTab('settings');
                }}
              >
                Upgrade Package
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Toast notifications */}
      <ToastContainer toasts={toasts} onRemove={remove} />

      {/* Mobile Bottom Navigation */}
      <nav className="mob-bottom-nav" aria-label="Mobile navigation">
        <div className="mob-bottom-nav-inner">
          {isSubscriptionBlocked ? (
            <>
              <button
                className="mob-bottom-nav-item"
                data-locked="true"
                aria-disabled="true"
                onClick={() => setActiveTab('overview')}
                aria-label="Overview (Locked)"
                style={{ opacity: 0.55 }}
              >
                <i className="fa-solid fa-lock" aria-hidden="true" style={{ fontSize: 13, color: '#b91c1c' }} />
                <span>Home</span>
              </button>
              <button
                className="mob-bottom-nav-item"
                data-locked="true"
                aria-disabled="true"
                onClick={() => setActiveTab('pos')}
                aria-label="Point of Sale (Locked)"
                style={{ opacity: 0.55 }}
              >
                <i className="fa-solid fa-lock" aria-hidden="true" style={{ fontSize: 13, color: '#b91c1c' }} />
                <span>POS</span>
              </button>
              <button
                className="mob-bottom-nav-item"
                data-locked="true"
                aria-disabled="true"
                onClick={() => setActiveTab('products')}
                aria-label="Products (Locked)"
                style={{ opacity: 0.55 }}
              >
                <i className="fa-solid fa-lock" aria-hidden="true" style={{ fontSize: 13, color: '#b91c1c' }} />
                <span>Products</span>
              </button>
              <button
                className={`mob-bottom-nav-item${activeTab === 'settings' ? ' active' : ''}`}
                onClick={() => setActiveTab('settings')}
                aria-label="System Settings"
              >
                <span>⚙️</span>
                <span>Settings</span>
              </button>
              <button
                className="mob-bottom-nav-item"
                onClick={() => setMobileNavOpen(true)}
                aria-label="More menu"
              >
                <span>☰</span>
                <span>More</span>
              </button>
            </>
          ) : (
            <>
              {/* Always show: Overview, POS (if allowed), Products, Sales, more via sidebar */}
              <button
                className={`mob-bottom-nav-item${activeTab === 'overview' ? ' active' : ''}`}
                onClick={() => setActiveTab('overview')}
                aria-label="Overview"
              >
                <span>📊</span>
                <span>Home</span>
              </button>
              {isModuleEnabled('pos') && hasPermission('sales.create') && (
                <button
                  className={`mob-bottom-nav-item${activeTab === 'pos' ? ' active' : ''}`}
                  onClick={() => setActiveTab('pos')}
                  aria-label="Point of Sale"
                >
                  <span>🖥️</span>
                  <span>POS</span>
                </button>
              )}
              {isModuleEnabled('products') && hasPermission('products.view') && (
                <button
                  className={`mob-bottom-nav-item${activeTab === 'products' ? ' active' : ''}`}
                  onClick={() => setActiveTab('products')}
                  aria-label="Products"
                >
                  <span>📦</span>
                  <span>Products</span>
                </button>
              )}
              {isModuleEnabled('sales') && hasPermission('sales.view') && (
                <button
                  className={`mob-bottom-nav-item${activeTab === 'sales' ? ' active' : ''}`}
                  onClick={() => setActiveTab('sales')}
                  aria-label="Sales"
                >
                  <span>💰</span>
                  <span>Sales</span>
                </button>
              )}
              <button
                className="mob-bottom-nav-item"
                onClick={() => setMobileNavOpen(true)}
                aria-label="More menu"
              >
                <span>☰</span>
                <span>More</span>
              </button>
            </>
          )}
        </div>
      </nav>
    </div>
  );
}
