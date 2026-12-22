import React, { useState } from 'react';
import MarketingHeader from '../../components/marketing/MarketingHeader';
import MarketingFooter from '../../components/marketing/MarketingFooter';
import { MarketingLink } from '../../utils/navigation';
import { usePageMeta } from '../../utils/seo';

const TERMS_SECTIONS = [
  {
    id: 'about-the-terms',
    number: '1',
    title: 'About the Terms',
    paragraphs: [
      'Catalogplus is a full business platform. By creating an account, using the application or the website, you agree to these terms and privacy policy.',
    ],
  },
  {
    id: 'eligibility-and-accounts',
    number: '2',
    title: 'Eligibility and accounts',
    paragraphs: [
      'You must be at least 18 years old and legally able to enter a contract. You must provide accurate information and keep it current. We may request identity, business, tax, mobile-money, bank, or other verification required to protect users, process payments, or comply with law.',
    ],
    bullets: [
      'Keep login details and verification codes confidential.',
      'Use only payment and payout details you are authorised to use.',
      'Tell us promptly about unauthorised access or suspicious activity.',
      'Do not create misleading, duplicate, or fraudulent accounts.',
    ],
  },
  {
    id: 'what-catalogplus-provides',
    number: '3',
    title: 'What Catalogplus provides',
    paragraphs: [
      'Catalogplus provides commerce, analytics and AI-assisted tools. Features may differ by account type, device, or subscription. We may improve, replace, suspend, or discontinue features where reasonably necessary.',
    ],
  },
  {
    id: 'subscriptions',
    number: '4',
    title: 'Subscriptions',
    paragraphs: [
      'Catalogplus offers 30-day subscriptions. The price, currency, duration, renewal status, and included features shown at checkout form part of your subscription. See the Subscription Terms for activation, cancellation, failed-payment, and refund rules. Extra charges like tax and other fees are not part of the subscription package price.',
    ],
  },
  {
    id: 'payments',
    number: '5',
    title: 'Payments',
    paragraphs: [
      'Payments are processed through the partner and method shown at checkout, including supported mobile-money services. Providers may apply their own terms, checks, limits, exchange rates, or processing times. A payment is complete only after confirmation by Catalogplus or the provider.',
    ],
    bullets: [
      'Displayed currency conversions may change before checkout confirmation.',
      'Taxes will be added to the subscription package price.',
    ],
  },
  {
    id: 'ai-and-automated-features',
    number: '6',
    title: 'AI and automated features',
    paragraphs: [
      'Catalogplus may use AI to assist with content, recommendations, support, insights, and other tasks. AI output may be incomplete or inaccurate. You must review it before publishing or relying on it and remain responsible for your content and decisions. Catalogplus does not guarantee any result.',
    ],
  },
  {
    id: 'content-and-intellectual-property',
    number: '7',
    title: 'Content and intellectual property',
    paragraphs: [
      'You retain ownership of content you submit. You grant Catalogplus a worldwide, non-exclusive, royalty-free licence to host, reproduce, format, display, distribute, and use that content as reasonably needed to operate, promote, secure, and improve the service. You confirm you have all required rights and permissions. Catalogplus branding, software, and original content remain owned by its creators.',
    ],
  },
  {
    id: 'prohibited-activities',
    number: '8',
    title: 'Prohibited activities',
    accent: 'danger',
    bullets: [
      'Illegal, stolen, counterfeit, unsafe, recalled, or infringing goods or services.',
      'Fraud, money laundering, deceptive earnings claims, impersonation, or payment abuse.',
      'Weapons, explosives, illegal drugs, or regulated goods without required approval.',
      'Sexual exploitation, child abuse material, non-consensual content, or services involving sexual acts.',
      'Unlicensed gambling, financial services, fundraising, investment products, or pyramid schemes.',
      'Spam, harassment, scraping, malware, account interference, or bypassing platform safeguards.',
      'We may remove content, restrict payments or payouts, suspend accounts, preserve evidence, and report suspected unlawful conduct.',
    ],
  },
  {
    id: 'communications-and-privacy',
    number: '9',
    title: 'Communications and privacy',
    paragraphs: [
      'We send transactional messages about accounts, payments, security, and subscriptions. Where permitted, we may also send product, education, or marketing messages by email, SMS, push notification, or WhatsApp. Marketing messages include an available opt-out method. Our Privacy Policy explains our data and tracking practices.',
    ],
  },
  {
    id: 'warranties',
    number: '10',
    title: 'Warranties',
    paragraphs: [
      'We do not promise uninterrupted service, error-free AI output, continuous availability, or approval of any transaction by a payment provider.',
    ],
  },
  {
    id: 'suspension-and-termination',
    number: '11',
    title: 'Suspension and termination',
    paragraphs: [
      'You may stop using Catalogplus and request account closure. We may restrict or terminate access for violations, fraud, safety risk, legal requirements, prolonged inactivity, or material harm. Termination does not automatically forfeit lawfully earned and verified funds.',
    ],
  },
  {
    id: 'disputes',
    number: '12',
    title: 'Disputes',
    paragraphs: [
      'These Terms are governed by the laws of Uganda. Please contact us first so we can try to resolve a concern. If it cannot be resolved informally, courts of competent jurisdiction in Uganda will have jurisdiction.',
    ],
  },
  {
    id: 'changes-and-contact',
    number: '13',
    title: 'Changes and contact',
    paragraphs: [
      'We may update these Terms to reflect product, legal, or operational changes. We will post the new date and provide additional notice where a change materially affects your rights.',
    ],
  },
];

export default function TermsPage() {
  usePageMeta(
    'Terms & Conditions — Catalog Plus Uganda',
    'Read the Catalogplus Terms and Conditions covering accounts, 30-day subscriptions, mobile-money payments, AI features, intellectual property, prohibited activities, privacy, warranties, termination, and Uganda dispute resolution.',
    {
      path: '/terms',
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'Terms & Conditions', path: '/terms' },
      ],
    }
  );

  const [activeSection, setActiveSection] = useState(TERMS_SECTIONS[0].id);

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

      <main id="main-content" className="sp-terms-page" data-testid="terms-page">
        {/* Hero Band */}
        <section className="sp-terms-hero" aria-labelledby="terms-page-heading">
          <div className="sp-container">
            <div className="sp-terms-hero-inner">
              <span className="sp-terms-eyebrow">LEGAL &amp; PLATFORM TERMS</span>
              <h1 id="terms-page-heading" className="sp-terms-title">
                Terms and Conditions
              </h1>
              <p className="sp-terms-subtitle">
                Please read these terms carefully before creating an account or using the Catalogplus platform, mobile application, or website.
              </p>
              <div className="sp-terms-meta-row">
                <span className="sp-terms-meta-badge">
                  <i className="fa-regular fa-calendar" aria-hidden="true" />
                  <span>Last updated: 22/12/26</span>
                </span>
                <span className="sp-terms-meta-badge">
                  <i className="fa-solid fa-file-contract" aria-hidden="true" />
                  <span>{TERMS_SECTIONS.length} Sections</span>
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
              <aside className="sp-terms-toc" aria-label="Terms sections navigation">
                <div className="sp-terms-toc-card">
                  <div className="sp-terms-toc-header">
                    <i className="fa-solid fa-list-ul" aria-hidden="true" />
                    <span>Contents</span>
                  </div>
                  <nav className="sp-terms-toc-list">
                    {TERMS_SECTIONS.map((sec) => (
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
                {TERMS_SECTIONS.map((sec) => (
                  <article
                    key={sec.id}
                    id={sec.id}
                    data-testid={`terms-section-${sec.number}`}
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
                              <i
                                className={
                                  sec.accent === 'danger'
                                    ? 'fa-solid fa-ban'
                                    : 'fa-solid fa-square-check'
                                }
                              />
                            </span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                ))}

                {/* Support & Registration CTA */}
                <div className="sp-terms-cta-card">
                  <div className="sp-terms-cta-copy">
                    <h2 className="sp-terms-cta-title">Questions about these Terms?</h2>
                    <p className="sp-terms-cta-text">
                      Reach out to the Catalog Plus support team for clarifications on subscriptions, billing, or account compliance.
                    </p>
                  </div>
                  <div className="sp-terms-cta-actions">
                    <MarketingLink href="/contact" className="sp-btn sp-btn-secondary">
                      Contact Support
                    </MarketingLink>
                    <MarketingLink href="/register" className="sp-btn sp-btn-primary">
                      Register Your Business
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
