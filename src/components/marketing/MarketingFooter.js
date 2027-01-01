import React, { useState, useEffect } from 'react';
import { MarketingLink } from '../../utils/navigation';
import { ArrowUpIcon } from './Icons';
import { DEFAULT_APP_LOGO } from '../../utils/branding';

export default function MarketingFooter() {
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [currentYear, setCurrentYear] = useState(() => new Date().getFullYear());

  useEffect(() => {
    const syncYear = () => {
      const nextYear = new Date().getFullYear();
      setCurrentYear((prev) => (prev === nextYear ? prev : nextYear));
    };
    syncYear();
    const intervalId = setInterval(syncYear, 1000);
    window.addEventListener('focus', syncYear);
    window.addEventListener('pageshow', syncYear);
    document.addEventListener('visibilitychange', syncYear);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', syncYear);
      window.removeEventListener('pageshow', syncYear);
      document.removeEventListener('visibilitychange', syncYear);
    };
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      setShowBackToTop((window.pageYOffset || document.documentElement.scrollTop || 0) > 180);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleBackToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="sp-footer" role="contentinfo">
      <div className="sp-container">
        <div className="sp-footer-grid" data-aos="fade-up" data-aos-offset="40">
          {/* Brand Info */}
          <div className="sp-footer-brand-col">
            <MarketingLink href="/" className="sp-footer-brand" aria-label="Catalog Plus Home">
              <div className="sp-footer-brand-icon">
                <img src={DEFAULT_APP_LOGO} alt="Catalog Plus Logo" className="sp-footer-brand-logo-img" />
              </div>
              <span>Catalog Plus</span>
            </MarketingLink>
            <p className="sp-footer-desc">
              Structured inventory tracking, point-of-sale checkout, vendor purchasing, business reports, multi-user registration and real-time business performance in one unified platform. Simply all your business operations with Catalog Plus.
            </p>
          </div>

          {/* Product */}
          <div>
            <h3 className="sp-footer-col-title">HOME</h3>
            <ul className="sp-footer-links">
              <li>
                <MarketingLink href="/how-it-works" className="sp-footer-link">
                  How It Works
                </MarketingLink>
              </li>
              <li>
                <MarketingLink href="/pricing" className="sp-footer-link">
                  Pricing
                </MarketingLink>
              </li>
              <li>
                <MarketingLink href="/contact" className="sp-footer-link">
                  Contact
                </MarketingLink>
              </li>
              <li>
                <MarketingLink href="/pricing#faq" className="sp-footer-link">
                  FAQs
                </MarketingLink>
              </li>
              <li>
                <MarketingLink href="/terms" className="sp-footer-link">
                  Terms &amp; Conditions
                </MarketingLink>
              </li>
              <li>
                <MarketingLink href="/privacy" className="sp-footer-link">
                  Privacy Policy
                </MarketingLink>
              </li>
            </ul>
          </div>


          {/* Account */}
          <div>
            <h3 className="sp-footer-col-title">ACCOUNT</h3>
            <div className="sp-footer-btn-group">
              <MarketingLink href="/login" className="sp-footer-btn sp-footer-btn-login" activeClassName="">
                Login
              </MarketingLink>
              <MarketingLink href="/register" className="sp-footer-btn sp-footer-btn-register" activeClassName="">
                Register Your Business
              </MarketingLink>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="sp-footer-bottom">
          <p className="sp-footer-copyright" data-testid="footer-copyright">
            &copy; {new Date().getFullYear() || currentYear} Catalog Plus. All rights reserved.
          </p>
          <div className="sp-footer-bottom-links">
            <MarketingLink href="/terms" className="sp-footer-bottom-link">
              Terms and Conditions
            </MarketingLink>
            <MarketingLink href="/privacy" className="sp-footer-bottom-link">
              Privacy Policy
            </MarketingLink>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={handleBackToTop}
        className={`sp-back-to-top ${showBackToTop ? 'is-visible' : ''}`}
        aria-label="Back to top"
        title="Back to top"
        style={{
          backgroundColor: '#800020',
          color: '#FFFFFF',
          borderRadius: 0,
        }}
      >
        <ArrowUpIcon size={20} />
      </button>
    </footer>
  );
}
