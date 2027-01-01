import React, { useState } from 'react';
import { MarketingLink, navigateTo } from '../../utils/navigation';
import { CheckIcon, ArrowRightIcon } from './Icons';
import NexumPayCheckoutModal from './NexumPayCheckoutModal';

const PRICING_PLANS = [
  {
    id: 'free',
    name: 'Free',
    badge: '30 Days Free',
    badgeType: 'neutral',
    tagline: 'First-time businesses enjoy full access to every feature for 30 days.',
    monthlyPrice: 'UGX 0',
    annualPrice: 'UGX 0',
    period: '/ 30 days',
    featured: false,
    ctaText: 'Start Free',
    ctaHref: '/register',
    btnVariant: 'sp-btn-secondary',
    features: [
      'Up to 500 products',
      'Unlimited users for your business',
      'All features enabled for 30 days',
      'Point of sale (POS) terminal',
      'Products, Stock & Categories',
      'Sales History, Purchases & Movements',
      'Customers, Suppliers & Documents',
      'AI Assistant & Reports',
    ],
  },
  {
    id: 'business',
    name: 'Business',
    badge: 'Essential Suite',
    badgeType: 'neutral',
    tagline: 'Core POS and stock control for small shops and startups.',
    monthlyPrice: 'UGX 30,000',
    annualPrice: 'UGX 300,000',
    period: '/ month',
    featured: false,
    ctaText: 'Subscribe with NexumPay',
    ctaHref: '/checkout?plan=business',
    btnVariant: 'sp-btn-secondary',
    features: [
      'Up to 500 products',
      '10 users (1 owner and 9 other users)',
      'Point of sale (POS) terminal',
      'Products and Stock',
      'Categories',
      'Sales History',
      'Purchases & Stock Movements',
      'Reports',
    ],
  },
  {
    id: 'business_plus',
    name: 'Business Plus',
    badge: 'Growing Teams',
    badgeType: 'neutral',
    tagline: 'For growing stores managing customers, suppliers, and documents.',
    monthlyPrice: 'UGX 50,000',
    annualPrice: 'UGX 500,000',
    period: '/ month',
    featured: false,
    ctaText: 'Start Business Plus',
    ctaHref: '/checkout?plan=business_plus',
    btnVariant: 'sp-btn-secondary',
    features: [
      'Up to 1,000 products',
      '20 user accounts for one business',
      'All features in Business',
      'Customers',
      'Suppliers',
      'Documents (Invoices & Quotations)',
    ],
  },
  {
    id: 'business_max',
    name: 'Business Max',
    badge: 'Most Popular',
    badgeType: 'popular',
    tagline: 'Unlimited catalog and users plus complete AI-powered insights.',
    monthlyPrice: 'UGX 100,000',
    annualPrice: 'UGX 1,000,000',
    period: '/ month',
    featured: true,
    ctaText: 'Start Business Max',
    ctaHref: '/checkout?plan=business_max',
    btnVariant: 'sp-btn-primary',
    features: [
      'Unlimited products',
      'Unlimited users',
      'All features in Business Plus',
      'AI Assistant',
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    badge: 'Multi-Branch',
    badgeType: 'enterprise',
    tagline: 'For retail chains, multi-store brands, and large distribution hubs.',
    monthlyPrice: 'Custom',
    annualPrice: 'Custom',
    period: 'tailored billing',
    featured: false,
    ctaText: 'Talk to Sales',
    ctaHref: '/contact',
    btnVariant: 'sp-btn-secondary',
    features: [
      'Multi-branch central sync',
      'Unlimited stores & registers',
      'Inter-store stock transfers',
      'Custom roles & audit logs',
      'Dedicated database backup',
      'Free catalog migration service',
      'Staff onboarding & training',
      'Dedicated account manager & SLA',
    ],
  },
];

export default function PricingSection() {
  const [billingCycle, setBillingCycle] = useState('monthly');
  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const topPlans = PRICING_PLANS.filter((plan) => plan.id !== 'enterprise');

  const isAuthenticated = () => {
    try {
      const token = localStorage.getItem('token');
      return Boolean(token && token.trim());
    } catch {
      return false;
    }
  };

  const handleSelectPlan = (plan) => {
    if (plan.id === 'business' || plan.id === 'business_plus' || plan.id === 'business_max') {
      if (!isAuthenticated()) {
        try {
          sessionStorage.setItem('redirect_after_login', `/checkout?plan=${plan.id}&cycle=${billingCycle}`);
        } catch {
          // Ignore storage errors
        }
        navigateTo('/login');
        return;
      }
      setCheckoutPlan(plan.id);
    }
  };

  return (
    <section className="sp-landing-pricing-section" aria-labelledby="pricing-plans-heading">
      <div className="sp-container">
        {/* Header Area */}
        <div className="sp-pricing-header" data-aos="fade-up">
          <div className="sp-pricing-eyebrow">
            TRANSPARENT PLANS
          </div>

          <h2 id="pricing-plans-heading" className="sp-pricing-title">
            Simple, predictable pricing for every store
          </h2>

          <p className="sp-pricing-desc">
            Choose the plan that fits your current operational scale. Pay instantly with MTN Mobile Money or Airtel Money via NexumPay.
          </p>

          {/* Billing Cycle Toggle */}
          <div className="sp-billing-toggle-wrap">
            <div className="sp-billing-toggle" role="group" aria-label="Billing frequency toggle">
              <button
                type="button"
                className={`sp-toggle-btn ${billingCycle === 'monthly' ? 'active' : ''}`}
                onClick={() => setBillingCycle('monthly')}
              >
                Monthly Billing
              </button>
              <button
                type="button"
                className={`sp-toggle-btn ${billingCycle === 'annual' ? 'active' : ''}`}
                onClick={() => setBillingCycle('annual')}
              >
                <span>Annual Billing</span>
                <span className="sp-save-badge">Save 16%</span>
              </button>
            </div>
          </div>
        </div>

        {/* 4 Cards in 1 Row (swipeable sideways on mobile): Free | Business | Business Plus | Business Max */}
        <div className="sp-landing-pricing-grid" role="list" aria-label="Subscription Plans">
          {topPlans.map((plan, index) => {
            const displayPrice = billingCycle === 'annual' ? plan.annualPrice : plan.monthlyPrice;
            const isPayable = plan.id === 'business' || plan.id === 'business_plus' || plan.id === 'business_max';
            const displayPeriod = plan.id === 'free' ? plan.period : billingCycle === 'annual' ? '/ year' : '/ month';

            return (
              <div
                key={plan.id}
                className={`sp-landing-plan-card ${plan.featured ? 'featured' : ''}`}
                role="listitem"
                data-aos="fade-up"
                data-aos-delay={index * 100}
              >
                {/* Popular or Tier Badge */}
                <div className="sp-plan-card-top">
                  <span className={`sp-plan-badge sp-plan-badge-${plan.badgeType}`}>
                    {plan.badge}
                  </span>
                  <h3 className="sp-plan-name">{plan.name}</h3>
                  <p className="sp-plan-tagline">{plan.tagline}</p>
                </div>

                {/* Price Display */}
                <div className="sp-plan-price-wrap">
                  <div className="sp-plan-price-row">
                    <span className="sp-plan-price">{displayPrice}</span>
                    <span className="sp-plan-period">{displayPeriod}</span>
                  </div>
                  {billingCycle === 'annual' && plan.id !== 'free' && (
                    <div className="sp-plan-billing-note">Billed annually via NexumPay</div>
                  )}
                  {plan.id === 'free' && (
                    <div className="sp-plan-billing-note">Zero risk, all features for 30 days</div>
                  )}
                </div>

                {/* CTA Button */}
                <div className="sp-plan-cta-wrap">
                  {isPayable ? (
                    <button
                      type="button"
                      onClick={() => handleSelectPlan(plan)}
                      className={`sp-btn ${plan.btnVariant} sp-plan-btn`}
                      style={{ borderRadius: 0 }}
                    >
                      <span>{plan.ctaText}</span>
                      <ArrowRightIcon size={14} />
                    </button>
                  ) : (
                    <MarketingLink
                      href={plan.ctaHref}
                      className={`sp-btn ${plan.btnVariant} sp-plan-btn`}
                      style={{ borderRadius: 0 }}
                    >
                      <span>{plan.ctaText}</span>
                      <ArrowRightIcon size={14} />
                    </MarketingLink>
                  )}
                </div>

                {/* Feature List */}
                <div className="sp-plan-features-wrap">
                  <div className="sp-plan-features-label">WHAT'S INCLUDED:</div>
                  <ul className="sp-plan-features-list">
                    {plan.features.map((feat, i) => (
                      <li key={i} className="sp-plan-feature-item">
                        <span className="sp-plan-check-icon">
                          <CheckIcon size={12} />
                        </span>
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </div>

        {/* Enterprise Card Below the Four Cards */}
        {PRICING_PLANS.filter((plan) => plan.id === 'enterprise').map((plan) => {
          const displayPrice = billingCycle === 'annual' ? plan.annualPrice : plan.monthlyPrice;

          return (
            <div className="sp-enterprise-below-wrap" key={plan.id}>
              <div
                className="sp-landing-plan-card sp-landing-enterprise-below-card"
                role="listitem"
                data-aos="fade-up"
                data-aos-delay="180"
              >
                <div className="sp-enterprise-below-main">
                  <div className="sp-plan-card-top">
                    <span className={`sp-plan-badge sp-plan-badge-${plan.badgeType}`}>
                      {plan.badge}
                    </span>
                    <h3 className="sp-plan-name">{plan.name}</h3>
                    <p className="sp-plan-tagline">{plan.tagline}</p>
                  </div>

                  <div className="sp-plan-price-wrap" style={{ marginBottom: 16 }}>
                    <div className="sp-plan-price-row">
                      <span className="sp-plan-price">{displayPrice}</span>
                      <span className="sp-plan-period">{plan.period}</span>
                    </div>
                  </div>

                  <div className="sp-plan-cta-wrap" style={{ marginBottom: 0 }}>
                    <MarketingLink
                      href={plan.ctaHref}
                      className={`sp-btn ${plan.btnVariant} sp-plan-btn`}
                      style={{ maxWidth: 260, borderRadius: 0 }}
                    >
                      <span>{plan.ctaText}</span>
                      <ArrowRightIcon size={14} />
                    </MarketingLink>
                  </div>
                </div>

                <div className="sp-enterprise-below-specs">
                  <div className="sp-plan-features-label">WHAT'S INCLUDED:</div>
                  <ul className="sp-plan-features-list sp-enterprise-specs-cols">
                    {plan.features.map((feat, i) => (
                      <li key={i} className="sp-plan-feature-item">
                        <span className="sp-plan-check-icon">
                          <CheckIcon size={12} />
                        </span>
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          );
        })}

        {/* Bottom Comparison Note */}
        <div className="sp-pricing-bottom-bar" data-aos="fade-up" data-aos-delay="150">
          <span>Need custom hardware integrations or enterprise multi-store consulting?</span>
          <MarketingLink href="/pricing" className="sp-pricing-link">
            <span>View Full Feature Comparison &amp; FAQs</span>
            <ArrowRightIcon size={14} />
          </MarketingLink>
        </div>
      </div>

      {/* Custom NexumPay Subscription Checkout Modal (authenticated users only) */}
      {isAuthenticated() && checkoutPlan && (
        <NexumPayCheckoutModal
          isOpen={true}
          isModal={true}
          initialPlanId={checkoutPlan}
          initialBillingCycle={billingCycle}
          onClose={() => setCheckoutPlan(null)}
        />
      )}
    </section>
  );
}
