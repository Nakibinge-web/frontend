import React, { useState } from 'react';
import MarketingHeader from '../../components/marketing/MarketingHeader';
import MarketingFooter from '../../components/marketing/MarketingFooter';
import { MarketingLink } from '../../utils/navigation';
import { usePageMeta } from '../../utils/seo';

const PRIVACY_SECTIONS = [
  {
    id: 'information-we-collect',
    number: '1',
    title: 'Information we collect',
    bullets: [
      {
        label: 'Account and identity data',
        text: 'name, email, phone number, login records, and verification information.',
      },
      {
        label: 'Business data',
        text: 'business details, images, prices, inventory.',
      },
      {
        label: 'Payment data',
        text: 'mobile-money number, payment reference, currency, status, transaction history, verification results. Payment partners process sensitive payment credentials; Catalogplus does not store full payment details.',
      },
      {
        label: 'AI and personalization data',
        text: 'prompts, uploads, generated output, preferences, quiz answers, views, clicks, shares, searches, and recommendation signals.',
      },
      {
        label: 'Device and usage data',
        text: 'IP address, browser, device, app version, identifiers, referring page, approximate location, logs, cookies, and interactions.',
      },
      {
        label: 'Communications',
        text: 'support requests, calls, email, SMS, WhatsApp messages, feedback, preferences, and campaign responses.',
      },
    ],
  },
  {
    id: 'why-we-use-information',
    number: '2',
    title: 'Why we use information',
    paragraphs: [
      'We process information to provide a requested service or perform a contract, comply with law, protect legitimate interests, or act with consent where required. We use it to:',
    ],
    bullets: [
      'Create and secure accounts, verify users, and provide support.',
      'Operate subscriptions, mobile-money payments and disputes.',
      'Provide discovery, recommendations, analytics, AI-assisted features, and content generation.',
      'Send security, order, payment, subscription, service, education, and permitted marketing messages.',
      'Measure performance, attribute advertising, improve Catalogplus, prevent fraud, and enforce our Terms.',
      'Meet accounting, tax, regulatory, child-safety, and lawful disclosure obligations.',
    ],
  },
  {
    id: 'when-we-share-information',
    number: '3',
    title: 'When we share information',
    bullets: [
      {
        label: 'Payments',
        text: 'NexumPay, participating mobile-money networks, banks, and providers shown in a payment flow receive data needed to authorise, settle, verify, refund, or investigate transactions.',
      },
      {
        label: 'Operations',
        text: 'hosting, storage, security, support, email, SMS, WhatsApp, push-notification, analytics, and fraud-prevention providers process information for us.',
      },
      {
        label: 'AI services',
        text: 'relevant prompts, files, and context may be sent to contracted AI providers to generate requested output or recommendations.',
      },
      {
        label: 'Advertising',
        text: 'Meta and Google may receive identifiers and event information to measure campaigns, build permitted audiences, and improve advertising.',
      },
      {
        label: 'Legal and corporate events',
        text: 'we may disclose information where lawfully required, to protect people and the service, or during a merger, financing, reorganisation, or sale.',
      },
    ],
    note: 'We do not sell personal information for money. Some laws define targeted-advertising disclosures more broadly; available controls are described below.',
  },
  {
    id: 'cookies-analytics-and-advertising',
    number: '4',
    title: 'Cookies, analytics, and advertising',
    paragraphs: [
      'We use cookies, local storage, pixels, and similar technologies to keep you signed in, remember preferences, measure use, prevent fraud, personalise discovery, and understand advertising results. Google Analytics and Google Ads may receive device and event data. Meta Pixel and Conversions API may receive page and purchase events, IP and browser information, Meta cookie identifiers such as _fbp or _fbc, and privacy-protected identifiers such as hashed email or phone information.',
      'You can limit optional cookies through available consent controls or browser settings, and manage advertising choices through Meta and Google. Blocking essential storage may prevent sign-in or payment features from working. Where consent is legally required, we use optional advertising technologies only after receiving it.',
    ],
  },
  {
    id: 'communications',
    number: '5',
    title: 'Communications',
    paragraphs: [
      'Account, security, payment, and subscription messages are necessary service communications.',
    ],
  },
  {
    id: 'retention',
    number: '6',
    title: 'Retention',
    paragraphs: [
      'We keep account and profile data while your account is active and for a reasonable period afterward. Transaction, payout, tax, fraud, and dispute records may be retained for up to 10 years where needed for legal, accounting, security, or provider obligations. Support and communication records are generally kept for up to 5 years. Analytics and advertising data is kept according to relevant tool settings and provider terms. AI inputs and outputs are kept only as long as needed to provide, secure, and improve the feature, subject to settings and legal requirements. Limited records may be kept longer to establish, exercise, or defend legal claims.',
    ],
  },
  {
    id: 'security',
    number: '7',
    title: 'Security',
    paragraphs: [
      'We use organisational and technical safeguards designed for the nature of the information, including encrypted connections, access controls, authentication, monitoring, backups, and provider reviews. No internet service can guarantee absolute security. Protect your credentials and tell us promptly if you suspect misuse.',
    ],
  },
  {
    id: 'children-and-safety',
    number: '8',
    title: 'Children and safety',
    accent: 'danger',
    paragraphs: [
      'Catalogplus accounts and commercial services are intended for people aged 18 or older. We do not knowingly collect personal information from children for account use. Catalogplus prohibits child sexual abuse and exploitation, grooming, trafficking, and child sexual abuse material. We may remove content, suspend accounts, preserve evidence, and report suspected abuse to relevant law-enforcement or child-safety organisations as required by law.',
    ],
  },
  {
    id: 'changes-and-contact',
    number: '9',
    title: 'Changes and contact',
    paragraphs: [
      'We may update this policy as our services or legal obligations change. We will post the updated date and provide additional notice where appropriate.',
    ],
  },
];

export default function PrivacyPolicyPage() {
  usePageMeta(
    'Privacy Policy — Catalog Plus Uganda',
    'Read the Catalogplus Privacy Policy covering information we collect, Mobile Money payment handling, cookies and analytics, data retention, security safeguards, and child safety.',
    {
      path: '/privacy',
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'Privacy Policy', path: '/privacy' },
      ],
    }
  );

  const [activeSection, setActiveSection] = useState(PRIVACY_SECTIONS[0].id);

  const jumpToSection = (sectionId) => {
    setActiveSection(sectionId);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="marketing-root">
      <MarketingHeader />

      <main id="main-content" className="sp-terms-page" data-testid="privacy-page">
        {/* Hero Band */}
        <section className="sp-terms-hero" aria-labelledby="privacy-page-heading">
          <div className="sp-container">
            <div className="sp-terms-hero-inner">
              <span className="sp-terms-eyebrow">DATA &amp; PRIVACY NOTICE</span>
              <h1 id="privacy-page-heading" className="sp-terms-title">
                Privacy Policy
              </h1>
              <p className="sp-terms-subtitle">
                How Catalogplus collects, uses, shares, retains, and safeguards your account, business, payment, AI, and usage information.
              </p>
              <div className="sp-terms-meta-row">
                <span className="sp-terms-meta-badge">
                  <i className="fa-regular fa-calendar" aria-hidden="true" />
                  <span>Last updated: 22/12/26</span>
                </span>
                <span className="sp-terms-meta-badge">
                  <i className="fa-solid fa-shield-halved" aria-hidden="true" />
                  <span>{PRIVACY_SECTIONS.length} Sections</span>
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Body Layout */}
        <section className="sp-terms-body-section">
          <div className="sp-container">
            <div className="sp-terms-layout">
              {/* Quick Navigation / Table of Contents */}
              <aside className="sp-terms-toc" aria-label="Privacy policy sections navigation">
                <div className="sp-terms-toc-card">
                  <div className="sp-terms-toc-header">
                    <i className="fa-solid fa-list-ul" aria-hidden="true" />
                    <span>Contents</span>
                  </div>
                  <nav className="sp-terms-toc-list">
                    {PRIVACY_SECTIONS.map((sec) => (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => jumpToSection(sec.id)}
                        className={`sp-terms-toc-link${activeSection === sec.id ? ' is-active' : ''}`}
                      >
                        <span className="sp-terms-toc-num">{sec.number}.</span>
                        <span className="sp-terms-toc-label">{sec.title}</span>
                      </button>
                    ))}
                  </nav>
                </div>
              </aside>

              {/* Sections Content */}
              <div className="sp-terms-sections">
                {PRIVACY_SECTIONS.map((sec) => (
                  <article
                    key={sec.id}
                    id={sec.id}
                    data-testid={`privacy-section-${sec.number}`}
                    className={`sp-terms-card${sec.accent === 'danger' ? ' sp-terms-card-prohibited' : ''}`}
                  >
                    <div className="sp-terms-card-head">
                      <span className="sp-terms-num-badge" aria-hidden="true">
                        {sec.number.padStart(2, '0')}
                      </span>
                      <h2 className="sp-terms-card-title">
                        {sec.number}. {sec.title}
                      </h2>
                    </div>

                    {sec.paragraphs && sec.paragraphs.map((text, idx) => (
                      <p key={idx} className="sp-terms-paragraph">
                        {text}
                      </p>
                    ))}

                    {sec.bullets && (
                      <ul className="sp-terms-list">
                        {sec.bullets.map((item, idx) => (
                          <li key={idx} className="sp-terms-list-item">
                            <span className="sp-terms-bullet-icon" aria-hidden="true">
                              <i className="fa-solid fa-square-check" />
                            </span>
                            <span>
                              {typeof item === 'string' ? (
                                item
                              ) : (
                                <>
                                  <strong className="sp-terms-item-label">{item.label}:</strong>{' '}
                                  {item.text}
                                </>
                              )}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {sec.note && (
                      <p className="sp-terms-note-box">
                        {sec.note}
                      </p>
                    )}
                  </article>
                ))}

                {/* Related Terms & Support CTA */}
                <div className="sp-terms-cta-card">
                  <div className="sp-terms-cta-copy">
                    <h2 className="sp-terms-cta-title">Questions about your privacy or data?</h2>
                    <p className="sp-terms-cta-text">
                      Contact the Catalog Plus team for privacy inquiries, data requests, or review our Terms and Conditions.
                    </p>
                  </div>
                  <div className="sp-terms-cta-actions">
                    <MarketingLink href="/terms" className="sp-btn sp-btn-secondary">
                      Terms &amp; Conditions
                    </MarketingLink>
                    <MarketingLink href="/contact" className="sp-btn sp-btn-primary">
                      Contact Support
                    </MarketingLink>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
