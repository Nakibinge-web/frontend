import React, { useState, useRef, useEffect } from 'react';
import MarketingHeader from '../../components/marketing/MarketingHeader';
import MarketingFooter from '../../components/marketing/MarketingFooter';
import CTASection from '../../components/marketing/CTASection';
import QuickStartSteps from '../../components/marketing/QuickStartSteps';
import TrustStrip from '../../components/marketing/TrustStrip';
import { GUIDE_FEATURES, GuideFeatureContent } from '../../components/marketing/FeatureShowcase';
import { usePageMeta, buildHowToSchema } from '../../utils/seo';

const HOW_TO_STEPS = [
  {
    title: 'Create Your Business Account',
    desc: 'Sign up at catalogplus.app in under 1 minute with your business details. Zero setup fees or credit card required for your 30-day free trial.',
  },
  {
    title: 'Add Your Products and Stock Levels',
    desc: 'Enter items with automatic SKU generation, barcode/QR scanning, buying prices, selling prices, and reorder alerts.',
  },
  {
    title: 'Start Selling Using the Catalog Plus POS',
    desc: 'Complete sales online or offline via PWA, generate branded UGX receipts, and track Cash, Mobile Money, and Card payments.',
  },
  {
    title: 'Track Your Business Growth with Reports & AI',
    desc: 'Review daily gross profit, sold items, automated PDF/Word/Excel reports, and natural-language AI business insights.',
  },
];

export default function HowItWorksPage() {
  // By default, 01 inventory is seen by the user
  const [activeFeatureId, setActiveFeatureId] = useState('01');
  const [mobileExpandedIds, setMobileExpandedIds] = useState({});
  const [prevFeatureId, setPrevFeatureId] = useState(null);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [viewportMinHeight, setViewportMinHeight] = useState(null);

  const viewportRef = useRef(null);
  const transitionTimerRef = useRef(null);

  usePageMeta(
    'How Catalog Plus Works — POS & Inventory Software Guide for Uganda',
    'See how Ugandan shops and wholesalers get started in 4 simple steps with Catalog Plus POS checkout, real-time inventory, barcode scanning, UGX invoices, offline PWA mode, and AI reporting.',
    {
      path: '/how-it-works',
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'How It Works', path: '/how-it-works' },
      ],
      jsonLd: [
        buildHowToSchema({
          name: 'How to Start Using Catalog Plus Business & POS Software in Uganda',
          description: 'Four simple steps to register your business, add inventory, start selling on POS, and track profit in Catalog Plus.',
          steps: HOW_TO_STEPS,
        }),
      ],
    }
  );

  const currentFeature = GUIDE_FEATURES.find((f) => f.id === activeFeatureId) || GUIDE_FEATURES[0];
  const prevFeature = prevFeatureId ? GUIDE_FEATURES.find((f) => f.id === prevFeatureId) : null;

  // When a nav item is clicked: toggle mobile accordion and update desktop viewport
  const handleSelectFeature = (id) => {
    setMobileExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    if (id === activeFeatureId) return;

    // Capture current card height so container doesn't jump during animation
    if (viewportRef.current) {
      setViewportMinHeight(viewportRef.current.offsetHeight);
    }

    if (transitionTimerRef.current) {
      clearTimeout(transitionTimerRef.current);
    }

    setPrevFeatureId(activeFeatureId);
    setActiveFeatureId(id);
    setIsTransitioning(true);

    transitionTimerRef.current = setTimeout(() => {
      setIsTransitioning(false);
      setPrevFeatureId(null);
      setViewportMinHeight(null);
    }, 520);
  };

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) {
        clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  const renderFeatureContent = (feature) => <GuideFeatureContent feature={feature} />;

  return (
    <div className="marketing-root">
      <MarketingHeader />

      <main id="main-content">
        {/* First Section: Four Simple Steps to Start Using the Software */}
        <QuickStartSteps
          ctaText="Explore Catalog Plus Guide"
          ctaHref="#catalogplus-guide"
          secondaryCtaText="Get Started Free"
          secondaryCtaHref="/register"
        />

        {/* Catalog Plus Guide: Step-by-Step Feature Walkthrough */}
        <section
          id="catalogplus-guide"
          className="sp-section sp-section-soft"
          style={{ paddingTop: 72, paddingBottom: 0, scrollMarginTop: 'calc(var(--sp-header-height, 72px) + 20px)' }}
          aria-label="Catalog Plus Guide — Step-by-Step Feature Walkthrough"
        >
          <div className="sp-container">
            <div className="sp-guide-header">
              <div className="sp-guide-eyebrow">
                STEP-BY-STEP FEATURE WALKTHROUGH
              </div>
              <h2 className="sp-guide-title">
                Catalog Plus Guide
              </h2>
              <p className="sp-guide-desc">
                This is the guide to show you the different features that Catalog Plus has and how to use them.
              </p>
            </div>
          </div>

          {/* Navigation Section */}
          <TrustStrip
            activeId={activeFeatureId}
            onSelect={handleSelectFeature}
            expandedIds={mobileExpandedIds}
            renderMobileDetail={(id) => {
              const feat = GUIDE_FEATURES.find((f) => f.id === id);
              return feat ? renderFeatureContent(feat) : null;
            }}
            showExtendedRow
          />

          {/* Card Viewport: only ONE section shown at a time */}
          <div
            ref={viewportRef}
            className="sp-guide-card-viewport"
            style={{ minHeight: viewportMinHeight ? `${viewportMinHeight}px` : undefined }}
          >
            {/* Outgoing Section (sits underneath while incoming slides up) */}
            {prevFeature && (
              <div className="sp-guide-sheet sp-guide-sheet-outgoing" aria-hidden="true">
                {renderFeatureContent(prevFeature)}
              </div>
            )}

            {/* Incoming / Active Section */}
            <div
              key={activeFeatureId}
              className={`sp-guide-sheet sp-guide-sheet-incoming ${isTransitioning ? 'anim-slide-up' : ''}`}
            >
              {renderFeatureContent(currentFeature)}
            </div>
          </div>
        </section>

        {/* Strategic Call to Action directly below */}
        <CTASection
          eyebrow="READY TO OPERATE"
          title="See how simple business control can be."
          subtitle="Set up your store today and start ringing up transactions with real-time inventory precision."
          primaryCtaText="Register Your Business"
          primaryCtaHref="/register"
          secondaryCtaText="View Pricing Plans"
          secondaryCtaHref="/pricing"
        />
      </main>

      <MarketingFooter />
    </div>
  );
}


