import React, { useState, useEffect, useRef } from 'react';
import AOS from 'aos';
import 'aos/dist/aos.css';
import MarketingHeader from '../../components/marketing/MarketingHeader';
import MarketingFooter from '../../components/marketing/MarketingFooter';
import ProductStatement from '../../components/marketing/ProductStatement';
import TrustStrip from '../../components/marketing/TrustStrip';
import FeatureShowcase, { HOME_FEATURES, HomeFeatureContent } from '../../components/marketing/FeatureShowcase';
import WhyStockPro from '../../components/marketing/WhyStockPro';
import WhoNeedsStock from '../../components/marketing/WhoNeedsStock';
import QuickStartSteps from '../../components/marketing/QuickStartSteps';
import PricingSection from '../../components/marketing/PricingSection';
import FAQAccordion, { UGANDA_AEO_FAQS } from '../../components/marketing/FAQAccordion';
import CTASection from '../../components/marketing/CTASection';
import { MarketingLink } from '../../utils/navigation';
import { usePageMeta, buildFaqSchema } from '../../utils/seo';
import { ArrowRightIcon, FaCheckIcon } from '../../components/marketing/Icons';
import heroCutoutImg from '../../assets/man using phone.png';

export default function LandingPage() {
  const [activeCapability, setActiveCapability] = useState('01');
  const [mobileExpandedIds, setMobileExpandedIds] = useState({});
  const heroRef = useRef(null);

  const handleCapabilitySelect = (id) => {
    setActiveCapability(id);
    setMobileExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  usePageMeta(
    'Catalog Plus — Business, POS & Inventory Software in Uganda',
    'All-in-one business management, Point of Sale (POS), inventory control, UGX invoicing, offline PWA & AI analytics software built for retail shops, wholesalers, and SMEs in Uganda. Start your 30-day free trial.',
    {
      path: '/',
      jsonLd: [buildFaqSchema(UGANDA_AEO_FAQS)],
    }
  );

  // Initialize Animate On Scroll (AOS)
  useEffect(() => {
    AOS.init({
      duration: 750,
      easing: 'ease-out-cubic',
      once: false,
      mirror: true,
      offset: 80,
      throttleDelay: 16,
    });
  }, []);

  // Refresh AOS positions when capability tab changes
  useEffect(() => {
    AOS.refresh();
  }, [activeCapability]);

  // Dynamic depth & scroll tracking for sticky hero
  useEffect(() => {
    let ticking = false;

    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          if (heroRef.current) {
            const scrollY = window.pageYOffset || document.documentElement.scrollTop;
            const heroHeight = heroRef.current.offsetHeight || 620;
            // Calculate progress: 0 when at top, 1 when overlay sheet reaches header
            const progress = Math.min(1, Math.max(0, scrollY / Math.max(heroHeight * 0.75, 1)));
            heroRef.current.style.setProperty('--hero-progress', progress.toFixed(4));
          }
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  return (
    <div className="marketing-root">
      {/* Global Header */}
      <MarketingHeader />

      <main id="main-content">
        {/* Sticky Hero Section */}
        <section
          ref={heroRef}
          className="sp-hero sp-hero-sticky"
          aria-labelledby="hero-heading"
        >
          {/* Subtle depth scrim overlay that dims hero as the sheet overlays it */}
          <div className="sp-hero-scrim" aria-hidden="true" />

          <div className="sp-hero-inner">
            <div className="sp-container">
              <div className="sp-hero-grid">
                {/* Left Column: Headline & Action */}
                <div className="sp-hero-content">
                  <h1
                    id="hero-heading"
                    className="sp-hero-title sp-hero-enter sp-hero-enter-up"
                  >
                    <span className="sp-hero-title-nowrap">Manage Your Business</span>
                    <br className="sp-hero-title-br" />
                    {' '}The Digital Way
                  </h1>

                  <p
                    className="sp-hero-desc sp-hero-enter sp-hero-enter-up sp-hero-enter-delay-1"
                  >
                    The all in one software for managing your business. Sell faster, manage stock, sales, purchases, and your business staff from one reliable system. Prevent stockouts and know your true daily performance.
                  </p>

                  <div
                    className="sp-hero-ctas sp-hero-enter sp-hero-enter-up sp-hero-enter-delay-2"
                  >
                    <MarketingLink href="/register" className="sp-btn sp-btn-primary sp-btn-lg">
                      <span>Get Started</span>
                      <ArrowRightIcon size={16} />
                    </MarketingLink>
                    <MarketingLink href="/how-it-works" className="sp-btn sp-btn-secondary sp-btn-lg">
                      See How It Works
                    </MarketingLink>
                  </div>

                  <div
                    className="sp-hero-reassurances sp-hero-enter sp-hero-enter-up sp-hero-enter-delay-3"
                  >
                    <span className="sp-reassurance-item">
                      <span className="sp-reassurance-icon"><FaCheckIcon size={13} /></span>
                      <span>Full Business Management </span>
                    </span>
                    <span className="sp-reassurance-item">
                      <span className="sp-reassurance-icon"><FaCheckIcon size={13} /></span>
                      <span> Instant Business Setup</span>
                    </span>
                    <span className="sp-reassurance-item">
                      <span className="sp-reassurance-icon"><FaCheckIcon size={13} /></span>
                      <span>Zero Credit Card Required</span>
                    </span>
                  </div>
                </div>

                {/* Right Column: Store Owner Image */}
                <div
                  className="sp-hero-image-wrap sp-hero-enter sp-hero-enter-left"
                >
                  <img
                    src={heroCutoutImg}
                    alt="Store owner managing inventory and sales on his smartphone"
                    className="sp-hero-image"
                    loading="eager"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Scroll-Over Overlay Sheet (Slides Upward and Overlays the Sticky Hero) */}
        <div id="sp-overlay-sheet" className="sp-hero-overlay-sheet">
          {/* Editorial Product Statement */}
          <ProductStatement />

          {/* Horizontal Capability Specification Strip */}
          <TrustStrip
            activeId={activeCapability}
            onSelect={handleCapabilitySelect}
            expandedIds={mobileExpandedIds}
            renderMobileDetail={(id) => {
              const feat = HOME_FEATURES.find((item) => item.id === id);
              return feat ? <HomeFeatureContent feature={feat} animate={false} /> : null;
            }}
            showExtendedRow
          />

          {/* Dynamic Capability Information (Features) */}
          <FeatureShowcase activeId={activeCapability} />

          {/* How Catalog Plus helps to simplify your business */}
          <WhyStockPro />

          {/* Who needs stock? */}
          <WhoNeedsStock />

          {/* Four simple steps to start using the software */}
          <QuickStartSteps />

          {/* Pricing Plans Section (4 Cards in one row) */}
          <PricingSection />

          {/* Uganda Business Software AEO FAQ Section */}
          <FAQAccordion
            items={UGANDA_AEO_FAQS}
            title="Business Software in Uganda — Frequently Asked Questions"
            subtitle="Direct answers about Catalog Plus POS, offline PWA mode, UGX Mobile Money billing, stock alerts, and multi-user business control."
          />

          {/* Strategic Call to Action */}
          <CTASection
            eyebrow="GET STARTED TODAY"
            title="Simplify your business operations."
            subtitle="Join growing merchants and wholesalers who manage stock, sales, and purchases seamlessly with Catalog Plus."
            primaryCtaText="Register Your Business"
            primaryCtaHref="/register"
            secondaryCtaText="Explore Pricing"
            secondaryCtaHref="/pricing"
          />
        </div>
      </main>

      {/* Global Footer */}
      <MarketingFooter />
    </div>
  );
}
