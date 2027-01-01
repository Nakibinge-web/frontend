import React, { useState, useEffect } from 'react';
import AOS from 'aos';
import 'aos/dist/aos.css';
import MarketingHeader from '../../components/marketing/MarketingHeader';
import MarketingFooter from '../../components/marketing/MarketingFooter';
import SectionHeading from '../../components/marketing/SectionHeading';
import FAQAccordion, { DEFAULT_FAQS } from '../../components/marketing/FAQAccordion';
import CTASection from '../../components/marketing/CTASection';
import NexumPayCheckoutModal from '../../components/marketing/NexumPayCheckoutModal';
import { MarketingLink, navigateTo } from '../../utils/navigation';
import { usePageMeta, buildFaqSchema } from '../../utils/seo';
import { CheckIcon, ArrowRightIcon } from '../../components/marketing/Icons';

export const PLANS = [
  {
    id: 'free',
    name: 'Free',
    badge: '30 Days Free Trial',
    tagline: 'First-time businesses get full access to all features for the first 30 days.',
    monthlyPrice: 'UGX 0',
    annualPrice: 'UGX 0',
    period: '/ first 30 days',
    featured: false,
    ctaText: 'Start Free Trial',
    ctaHref: '/register',
    features: [
      'Up to 500 products',
      'Unlimited users for your business',
      'Full access to all features for 30 days',
      'Point of sale (POS) terminal',
      'Products, Stock & Categories',
      'Sales History, Purchases & Stock Movements',
      'Customers, Suppliers & Documents (Invoices & Quotations)',
      'AI Assistant & Reports enabled',
    ],
  },
  {
    id: 'business',
    name: 'Business',
    badge: 'Essential Suite',
    tagline: 'Core inventory and point-of-sale operations for small shops and startups.',
    monthlyPrice: 'UGX 30,000',
    annualPrice: 'UGX 300,000',
    period: '/ month',
    featured: false,
    ctaText: 'Start with Business',
    ctaHref: '/checkout?plan=business',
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
    tagline: 'For growing retail stores managing customers, suppliers, and official documents.',
    monthlyPrice: 'UGX 50,000',
    annualPrice: 'UGX 500,000',
    period: '/ month',
    featured: false,
    ctaText: 'Get Business Plus',
    ctaHref: '/checkout?plan=business_plus',
    features: [
      'Up to 1,000 products',
      '20 user accounts for one business',
      'All features in Business',
      'Customers',
      'Suppliers',
      'Documents (Invoices and Quotations)',
    ],
  },
  {
    id: 'business_max',
    name: 'Business Max',
    badge: 'Recommended',
    tagline: 'Unrestricted products, users, and complete AI-powered store intelligence.',
    monthlyPrice: 'UGX 100,000',
    annualPrice: 'UGX 1,000,000',
    period: '/ month',
    featured: true,
    ctaText: 'Get Business Max',
    ctaHref: '/checkout?plan=business_max',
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
    tagline: 'For high-volume distributors, chains, and multi-branch operations.',
    monthlyPrice: 'Custom',
    annualPrice: 'Custom',
    period: 'billed annually',
    featured: false,
    ctaText: 'Contact Sales',
    ctaHref: '/contact',
    features: [
      'Multi-branch tenant architecture',
      'Unlimited users, registers, and items',
      'Custom role & permission matrices',
      'Dedicated database isolation',
      'Catalog migration & staff onboarding',
      'Custom invoice branding templates',
      'Direct account manager & SLA guarantee',
    ],
  },
];

export default function PricingPage() {
  usePageMeta(
    'Pricing & Plans (UGX) — Catalog Plus Business & POS Software Uganda',
    'Transparent Uganda Shillings (UGX) pricing for retail shops, wholesalers, and SMEs. Start with a 30-day free trial and subscribe easily with MTN Mobile Money or Airtel Money via NexumPay.',
    {
      path: '/pricing',
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'Pricing & Plans', path: '/pricing' },
      ],
      jsonLd: [buildFaqSchema(DEFAULT_FAQS)],
    }
  );

  const [billingCycle, setBillingCycle] = useState('monthly'); // 'monthly' | 'annual'
  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const topPlans = PLANS.filter((plan) => plan.id !== 'enterprise');

  const isAuthenticated = () => {
    try {
      const token = localStorage.getItem('token');
      return Boolean(token && token.trim());
    } catch {
      return false;
    }
  };

  const handleSelectPlan = (planId) => {
    if (!isAuthenticated()) {
      try {
        sessionStorage.setItem('redirect_after_login', `/checkout?plan=${planId}&cycle=${billingCycle}`);
      } catch {
        // Ignore storage errors
      }
      navigateTo('/login');
      return;
    }
    setCheckoutPlan(planId);
  };

  useEffect(() => {
    AOS.init({
      duration: 750,
      easing: 'ease-out-cubic',
      once: false,
      mirror: true,
      offset: 80,
      throttleDelay: 16,
    });
    AOS.refresh();

    const scrollToFaq = () => {
      if (window.location.hash === '#faq') {
        const el = document.getElementById('faq');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        }
      }
    };

    scrollToFaq();
    const t1 = setTimeout(scrollToFaq, 80);
    const t2 = setTimeout(scrollToFaq, 250);

    window.addEventListener('popstate', scrollToFaq);
    window.addEventListener('hashchange', scrollToFaq);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('popstate', scrollToFaq);
      window.removeEventListener('hashchange', scrollToFaq);
    };
  }, []);

  return (
    <div className="marketing-root">
      <MarketingHeader />

      <main id="main-content">
        {/* Hero Section */}
        <section className="sp-section sp-section-white sp-pricing-hero-section" aria-labelledby="pricing-heading">
          <div className="sp-container">
            <div data-aos="fade-up">
              <SectionHeading
                eyebrow="TRANSPARENT PLANS"
                title="Pricing for different business packages."
                subtitle="No setup charges. Choose your business package and pay securely via Mobile Money."
                align="center"
                maxWidth="100%"
                className="sp-pricing-page-heading"
              />
            </div>

            {/* Monthly / Annually Toggle Container */}
            <div className="sp-pricing-billing-wrap" data-aos="fade-up" data-aos-delay="100">
              <div className="sp-pricing-billing-box" role="group" aria-label="Billing frequency selection">
                <div className="sp-pricing-billing-banner">
                  Save 16% on Annual Billing
                </div>
                <div className="sp-pricing-billing-options">
                  <button
                    type="button"
                    aria-pressed={billingCycle === 'monthly'}
                    className={`sp-pricing-billing-btn ${billingCycle === 'monthly' ? 'active' : ''}`}
                    onClick={() => setBillingCycle('monthly')}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    aria-pressed={billingCycle === 'annual'}
                    className={`sp-pricing-billing-btn ${billingCycle === 'annual' ? 'active' : ''}`}
                    onClick={() => setBillingCycle('annual')}
                  >
                    Annually
                  </button>
                </div>
              </div>
            </div>

            {/* Four Core Package Cards Grid - Software Specification Format (swipeable sideways on mobile) */}
            <div className="sp-pricing-grid" role="list" aria-label="Subscription Plans">
              {topPlans.map((plan, index) => {
                const price = billingCycle === 'annual' ? plan.annualPrice : plan.monthlyPrice;
                const isPayablePlan =
                  plan.id === 'business' ||
                  plan.id === 'business_plus' ||
                  plan.id === 'business_max';
                const displayPeriod =
                  price === 'Custom'
                    ? ''
                    : plan.id === 'free'
                      ? plan.period
                      : billingCycle === 'annual'
                        ? '/ year'
                        : '/ month';

                return (
                  <div
                    key={plan.id}
                    className={`sp-pricing-doc-card ${plan.featured ? 'featured' : ''}`}
                    role="listitem"
                    data-aos="fade-up"
                    data-aos-delay={index * 110}
                  >
                    <div className="sp-doc-header">
                      <div className="sp-doc-tier">
                        {plan.featured
                          ? 'RECOMMENDED TIER'
                          : plan.badge
                            ? plan.badge.toUpperCase()
                            : 'STANDARD SPECIFICATION'}
                      </div>
                      <h3 className="sp-doc-title">{plan.name}</h3>
                      <p className="sp-doc-desc">{plan.tagline}</p>
                    </div>

                    <div className="sp-doc-pricing-box">
                      <span className="sp-doc-price">{price}</span>
                      <span className="sp-doc-period">{displayPeriod}</span>
                    </div>

                    <div className="sp-doc-specs-label">Includes System Capabilities</div>
                    <ul className="sp-doc-specs-list">
                      {plan.features.map((feat, i) => (
                        <li key={i} className="sp-doc-spec-item">
                          <span style={{ color: 'var(--sp-navy-900)', flexShrink: 0, marginTop: 1 }}>
                            <CheckIcon size={14} />
                          </span>
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="sp-doc-cta-wrap">
                      {isPayablePlan ? (
                        <button
                          type="button"
                          onClick={() => handleSelectPlan(plan.id)}
                          className={`sp-btn ${plan.featured ? 'sp-btn-primary' : 'sp-btn-secondary'}`}
                          style={{ width: '100%', borderRadius: 0 }}
                        >
                          <span>{plan.ctaText}</span>
                          <ArrowRightIcon size={14} />
                        </button>
                      ) : (
                        <MarketingLink
                          href={plan.ctaHref}
                          className={`sp-btn ${plan.featured ? 'sp-btn-primary' : 'sp-btn-secondary'}`}
                          style={{ width: '100%', borderRadius: 0 }}
                        >
                          <span>{plan.ctaText}</span>
                          <ArrowRightIcon size={14} />
                        </MarketingLink>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Enterprise Card Below the Four Package Cards */}
            {PLANS.filter((plan) => plan.id === 'enterprise').map((plan) => {
              const price = billingCycle === 'annual' ? plan.annualPrice : plan.monthlyPrice;

              return (
                <div className="sp-enterprise-below-wrap" key={plan.id} role="list" aria-label="Enterprise Plan">
                  <div
                    className="sp-pricing-doc-card sp-enterprise-below-card"
                    role="listitem"
                    data-aos="fade-up"
                    data-aos-delay="180"
                  >
                    <div className="sp-enterprise-below-main">
                      <div className="sp-doc-header" style={{ borderBottom: 'none', paddingBottom: 0, marginBottom: 0 }}>
                        <div className="sp-doc-tier">ENTERPRISE SPECIFICATION</div>
                        <h3 className="sp-doc-title">{plan.name}</h3>
                        <p className="sp-doc-desc">{plan.tagline}</p>
                      </div>

                      <div className="sp-doc-pricing-box" style={{ marginBottom: 16 }}>
                        <span className="sp-doc-price">{price}</span>
                        <span className="sp-doc-period">{plan.period}</span>
                      </div>

                      <div className="sp-doc-cta-wrap">
                        <MarketingLink
                          href={plan.ctaHref}
                          className="sp-btn sp-btn-secondary"
                          style={{ width: '100%', maxWidth: 260, borderRadius: 0 }}
                        >
                          <span>{plan.ctaText}</span>
                          <ArrowRightIcon size={14} />
                        </MarketingLink>
                      </div>
                    </div>

                    <div className="sp-enterprise-below-specs">
                      <div className="sp-doc-specs-label">Includes System Capabilities</div>
                      <ul className="sp-doc-specs-list sp-enterprise-specs-cols">
                        {plan.features.map((feat, i) => (
                          <li key={i} className="sp-doc-spec-item">
                            <span style={{ color: 'var(--sp-navy-900)', flexShrink: 0, marginTop: 1 }}>
                              <CheckIcon size={14} />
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

          </div>
        </section>

        {/* Pricing FAQ Section */}
        <FAQAccordion
          title="Frequently Asked Pricing &amp; System Questions"
          subtitle="Everything you need to know about accounts, plans, billing, and data separation."
        />

        {/* Strategic Call to Action */}
        <CTASection
          eyebrow="READY TO CHOOSE"
          title="Start with the tier that fits today. Scale anytime."
          subtitle="Register your business in under two minutes. You can adjust your plan as your inventory catalog grows."
          primaryCtaText="Register Your Business"
          primaryCtaHref="/register"
          secondaryCtaText="Talk to Sales"
          secondaryCtaHref="/contact"
        />
      </main>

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

      <MarketingFooter />
    </div>
  );
}
