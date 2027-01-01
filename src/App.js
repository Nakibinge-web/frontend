import React, { useState, useEffect, useCallback } from 'react';
import AOS from 'aos';
import 'aos/dist/aos.css';
import './styles/marketing/index.css';

// Public Marketing Pages
import LandingPage from './pages/marketing/LandingPage';
import HowItWorksPage from './pages/marketing/HowItWorksPage';
import PricingPage from './pages/marketing/PricingPage';
import CheckoutPage from './pages/marketing/CheckoutPage';
import ContactPage from './pages/marketing/ContactPage';
import TermsPage from './pages/marketing/TermsPage';
import PrivacyPolicyPage from './pages/marketing/PrivacyPolicyPage';


// Authentication & Dashboard
import AuthPage from './pages/AuthPage';
import Dashboard from './pages/Dashboard';
import {
  hasDeveloperRole,
  installSubscriptionInterceptor,
  isTenantSubscriptionExpired,
} from './utils/subscription';
import { initThemeMode } from './utils/themeMode';
import PullToRefresh from './components/pwa/PullToRefresh';

installSubscriptionInterceptor();
initThemeMode();

const DASHBOARD_ROUTES = [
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
  'settings',
  'dashboard',
  'stock',
  'stockmovements',
  'point-of-sale'
];

function getNormalizedPath() {
  if (typeof window === 'undefined') return '/';
  const clean = window.location.pathname.replace(/\/+/g, '/').toLowerCase();
  return clean === '' ? '/' : clean;
}

export default function App() {
  const [currentPath, setCurrentPath] = useState(getNormalizedPath);
  const [user, setUser] = useState(() => {
    try {
      const u = localStorage.getItem('user');
      return u ? JSON.parse(u) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => {
    return localStorage.getItem('token') || null;
  });

  // Listen for browser navigation (popstate)
  useEffect(() => {
    AOS.init({
      duration: 750,
      easing: 'ease-out-cubic',
      once: false,
      mirror: true,
      offset: 80,
      throttleDelay: 16,
    });
    const handlePopState = () => {
      setCurrentPath(getNormalizedPath());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    AOS.refresh();
  }, [currentPath]);

  const handleAuthSuccess = useCallback((newUser, newToken) => {
    setUser(newUser);
    setToken(newToken);
    localStorage.setItem('user', JSON.stringify(newUser));
    localStorage.setItem('token', newToken);

    const isExpired = !hasDeveloperRole(newUser) && isTenantSubscriptionExpired(newUser?.tenant);
    const target = isExpired
      ? '/settings'
      : (sessionStorage.getItem('redirect_after_login') || '/overview');
    sessionStorage.removeItem('redirect_after_login');

    if (window.location.pathname !== target) {
      window.history.pushState(null, '', target);
    }
    setCurrentPath(target.toLowerCase());
  }, []);

  const handleLogout = useCallback(() => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    sessionStorage.removeItem('redirect_after_login');

    if (window.location.pathname !== '/login') {
      window.history.pushState(null, '', '/login');
    }
    setCurrentPath('/login');
  }, []);

  const handleUserUpdate = useCallback((updaterOrUser) => {
    setUser((prevUser) => {
      const nextUser =
        typeof updaterOrUser === 'function' ? updaterOrUser(prevUser) : updaterOrUser;
      try {
        if (nextUser) {
          localStorage.setItem('user', JSON.stringify(nextUser));
        } else {
          localStorage.removeItem('user');
        }
      } catch {
        // Ignore storage quota / privacy mode errors
      }
      return nextUser;
    });
  }, []);

  // Keep user subscription state synchronized across API responses and checkout renewals
  useEffect(() => {
    installSubscriptionInterceptor();

    const handleSubUpdated = (e) => {
      if (!e?.detail) return;
      handleUserUpdate((prevUser) => {
        if (!prevUser) return prevUser;
        if (e.detail.id || e.detail.email || e.detail.roles) {
          return e.detail;
        }
        return {
          ...prevUser,
          tenant: e.detail.tenant
            ? { ...(prevUser.tenant || {}), ...e.detail.tenant }
            : { ...(prevUser.tenant || {}), ...e.detail },
        };
      });
    };

    const handleSubExpired = (e) => {
      const detail = e?.detail;
      if (!detail) return;
      handleUserUpdate((prevUser) => {
        if (!prevUser) return prevUser;
        const incomingTenant = detail.tenant || {};
        const subMeta = detail.subscription || {};
        return {
          ...prevUser,
          tenant: {
            ...(prevUser.tenant || {}),
            ...incomingTenant,
            subscription_plan:
              incomingTenant.subscription_plan ??
              subMeta.plan ??
              prevUser.tenant?.subscription_plan ??
              null,
            subscription_status:
              incomingTenant.subscription_status ??
              subMeta.status ??
              prevUser.tenant?.subscription_status ??
              'expired',
            subscription_expires_at:
              incomingTenant.subscription_expires_at ??
              subMeta.expires_at ??
              prevUser.tenant?.subscription_expires_at ??
              null,
            is_subscription_expired: true,
          },
        };
      });
    };

    window.addEventListener('subscription_updated', handleSubUpdated);
    window.addEventListener('subscription_expired', handleSubExpired);
    return () => {
      window.removeEventListener('subscription_updated', handleSubUpdated);
      window.removeEventListener('subscription_expired', handleSubExpired);
    };
  }, [handleUserUpdate]);

  // Determine route type
  const pathSegment = currentPath.replace(/^\//, '').split('/')[0];
  const isDashboardRoute = DASHBOARD_ROUTES.includes(pathSegment);

  const renderWithPullToRefresh = (node) => (
    <>
      <PullToRefresh />
      {node}
    </>
  );

  // 1. Dashboard Routes
  if (isDashboardRoute) {
    if (!user || !token) {
      // Unauthenticated access to dashboard: remember path and redirect to login
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('redirect_after_login', window.location.pathname);
        window.history.replaceState(null, '', '/login');
      }
      return renderWithPullToRefresh(
        <AuthPage
          initialMode="login"
          onAuthSuccess={handleAuthSuccess}
          onLogout={handleLogout}
        />
      );
    }

    return renderWithPullToRefresh(
      <Dashboard
        user={user}
        token={token}
        onLogout={handleLogout}
        onUserUpdate={handleUserUpdate}
      />
    );
  }

  // 2. Authentication Routes
  if (currentPath === '/login' || currentPath.startsWith('/login/')) {
    if (user && token) {
      // Already authenticated: redirect to dashboard (or settings if subscription expired)
      const isExpired = !hasDeveloperRole(user) && isTenantSubscriptionExpired(user?.tenant);
      const target = isExpired ? '/settings' : (sessionStorage.getItem('redirect_after_login') || '/overview');
      sessionStorage.removeItem('redirect_after_login');
      window.history.replaceState(null, '', target);
      return renderWithPullToRefresh(
        <Dashboard
          user={user}
          token={token}
          onLogout={handleLogout}
          onUserUpdate={handleUserUpdate}
        />
      );
    }
    return renderWithPullToRefresh(
      <AuthPage
        initialMode="login"
        onAuthSuccess={handleAuthSuccess}
        onLogout={handleLogout}
      />
    );
  }

  if (currentPath === '/register' || currentPath.startsWith('/register/')) {
    if (user && token) {
      // Already authenticated: redirect to dashboard (or settings if subscription expired)
      const isExpired = !hasDeveloperRole(user) && isTenantSubscriptionExpired(user?.tenant);
      const target = isExpired ? '/settings' : (sessionStorage.getItem('redirect_after_login') || '/overview');
      sessionStorage.removeItem('redirect_after_login');
      window.history.replaceState(null, '', target);
      return renderWithPullToRefresh(
        <Dashboard
          user={user}
          token={token}
          onLogout={handleLogout}
          onUserUpdate={handleUserUpdate}
        />
      );
    }
    return renderWithPullToRefresh(
      <AuthPage
        initialMode="register"
        onAuthSuccess={handleAuthSuccess}
        onLogout={handleLogout}
      />
    );
  }

  if (currentPath === '/forgot-password' || currentPath.startsWith('/forgot-password/')) {
    if (user && token) {
      const isExpired = !hasDeveloperRole(user) && isTenantSubscriptionExpired(user?.tenant);
      const target = isExpired ? '/settings' : (sessionStorage.getItem('redirect_after_login') || '/overview');
      sessionStorage.removeItem('redirect_after_login');
      window.history.replaceState(null, '', target);
      return renderWithPullToRefresh(
        <Dashboard
          user={user}
          token={token}
          onLogout={handleLogout}
          onUserUpdate={handleUserUpdate}
        />
      );
    }
    return renderWithPullToRefresh(
      <AuthPage
        initialMode="forgot-password"
        onAuthSuccess={handleAuthSuccess}
        onLogout={handleLogout}
      />
    );
  }

  // 3. Public Marketing Routes
  if (currentPath === '/pricing' || currentPath.startsWith('/pricing/')) {
    return renderWithPullToRefresh(<PricingPage />);
  }

  if (currentPath === '/checkout' || currentPath.startsWith('/checkout/')) {
    if (!user || !token) {
      const intended = `${window.location.pathname}${window.location.search || ''}`;
      sessionStorage.setItem('redirect_after_login', intended || '/settings');
      window.history.replaceState(null, '', '/login');
      return renderWithPullToRefresh(
        <AuthPage
          initialMode="login"
          onAuthSuccess={handleAuthSuccess}
          onLogout={handleLogout}
        />
      );
    }
    return renderWithPullToRefresh(<CheckoutPage />);
  }


  if (currentPath === '/how-it-works' || currentPath.startsWith('/how-it-works/')) {
    return renderWithPullToRefresh(<HowItWorksPage />);
  }

  if (currentPath === '/contact' || currentPath.startsWith('/contact/')) {
    return renderWithPullToRefresh(<ContactPage />);
  }

  if (
    currentPath === '/terms' ||
    currentPath.startsWith('/terms/') ||
    currentPath === '/terms-and-conditions' ||
    currentPath.startsWith('/terms-and-conditions/')
  ) {
    return renderWithPullToRefresh(<TermsPage />);
  }

  if (
    currentPath === '/privacy' ||
    currentPath.startsWith('/privacy/') ||
    currentPath === '/privacy-policy' ||
    currentPath.startsWith('/privacy-policy/')
  ) {
    return renderWithPullToRefresh(<PrivacyPolicyPage />);
  }

  // Default: Landing / Home Page
  if (currentPath === '/' || currentPath === '') {
    return renderWithPullToRefresh(<LandingPage />);
  }

  // 4. Fallback for unmapped routes
  if (user && token) {
    const isExpired = !hasDeveloperRole(user) && isTenantSubscriptionExpired(user?.tenant);
    window.history.replaceState(null, '', isExpired ? '/settings' : '/overview');
    return renderWithPullToRefresh(
      <Dashboard
        user={user}
        token={token}
        onLogout={handleLogout}
        onUserUpdate={handleUserUpdate}
      />
    );
  }

  window.history.replaceState(null, '', '/');
  return renderWithPullToRefresh(<LandingPage />);
}
