import React, { useMemo } from 'react';
import MarketingHeader from '../../components/marketing/MarketingHeader';
import MarketingFooter from '../../components/marketing/MarketingFooter';
import NexumPayCheckoutModal from '../../components/marketing/NexumPayCheckoutModal';
import { MarketingLink } from '../../utils/navigation';
import { usePageMeta } from '../../utils/seo';

export default function CheckoutPage() {
  usePageMeta(
    'Subscription Checkout — NexumPay Mobile Money | Catalog Plus',
    'Complete your Catalog Plus subscription securely with MTN Mobile Money or Airtel Money via NexumPay Uganda.',
    {
      path: '/checkout',
      robots: 'noindex, nofollow',
    }
  );

  const { initialPlan, initialCycle } = useMemo(() => {
    if (typeof window === 'undefined') {
      return { initialPlan: 'business', initialCycle: 'monthly' };
    }
    const params = new URLSearchParams(window.location.search);
    const p = (params.get('plan') || '').toLowerCase();
    const c = (params.get('cycle') || '').toLowerCase();

    return {
      initialPlan:
        p === 'business_max' || p === 'business-max' || p === 'bmax'
          ? 'business_max'
          : p === 'business_plus' || p === 'business-plus' || p === 'b+'
            ? 'business_plus'
            : 'business',
      initialCycle: c === 'annual' ? 'annual' : 'monthly',
    };
  }, []);

  const isLoggedIn = useMemo(() => {
    if (typeof window === 'undefined') return false;
    try {
      const token = localStorage.getItem('token');
      return Boolean(token && token.trim());
    } catch {
      return false;
    }
  }, []);

  return (
    <div className="sp-checkout-page">
      <MarketingHeader />

      <main className="sp-checkout-container">
        <MarketingLink href="/pricing" className="sp-checkout-back">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          <span>Back to Plans &amp; Pricing</span>
        </MarketingLink>

        {isLoggedIn ? (
          <NexumPayCheckoutModal
            isOpen={true}
            isModal={false}
            initialPlanId={initialPlan}
            initialBillingCycle={initialCycle}
          />
        ) : (
          <div
            data-testid="checkout-auth-required"
            style={{
              maxWidth: 520,
              margin: '32px auto',
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 0,
              padding: '32px 28px',
              textAlign: 'center',
            }}
          >
            <h1 style={{ margin: '0 0 10px', fontSize: 22, fontWeight: 700, color: '#0f172a' }}>
              Sign In Required to Make a Payment
            </h1>
            <p style={{ margin: '0 0 22px', fontSize: 14, color: '#475569', lineHeight: 1.6 }}>
              Subscription payments are only available for authenticated accounts. Sign in to your Catalog Plus workspace to subscribe or upgrade your plan securely.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <MarketingLink
                href="/login"
                className="sp-btn sp-btn-primary"
                style={{ borderRadius: 0 }}
              >
                Sign In to Continue
              </MarketingLink>
              <MarketingLink
                href="/register"
                className="sp-btn sp-btn-secondary"
                style={{ borderRadius: 0 }}
              >
                Create Free Account
              </MarketingLink>
            </div>
          </div>
        )}
      </main>

      <MarketingFooter />
    </div>
  );
}
