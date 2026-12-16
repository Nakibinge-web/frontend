import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { MarketingLink } from '../../utils/navigation';
import { MenuIcon, CloseIcon } from './Icons';
import { DEFAULT_NAVBAR_LOGO } from '../../utils/branding';

export default function MarketingHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileClosing, setMobileClosing] = useState(false);
  const closeTimerRef = useRef(null);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closeMobileImmediate = useCallback(() => {
    clearCloseTimer();
    setMobileClosing(false);
    setMobileOpen(false);
  }, [clearCloseTimer]);

  const closeMobileAnimated = useCallback(() => {
    if (!mobileOpen || mobileClosing) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      closeMobileImmediate();
      return;
    }
    clearCloseTimer();
    setMobileClosing(true);
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      setMobileClosing(false);
      setMobileOpen(false);
    }, 1500);
  }, [mobileOpen, mobileClosing, clearCloseTimer, closeMobileImmediate]);

  const toggleMobile = useCallback(() => {
    if (mobileOpen && !mobileClosing) {
      closeMobileAnimated();
    } else {
      clearCloseTimer();
      setMobileClosing(false);
      setMobileOpen(true);
    }
  }, [mobileOpen, mobileClosing, closeMobileAnimated, clearCloseTimer]);

  const handlePanelAnimationEnd = useCallback(
    (e) => {
      if (
        mobileClosing &&
        e.target === e.currentTarget &&
        (!e.animationName || e.animationName === 'spMobileSlideOutLeft')
      ) {
        closeMobileImmediate();
      }
    },
    [mobileClosing, closeMobileImmediate]
  );

  // Close mobile drawer on route change, ESC key, or desktop resize
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') closeMobileAnimated();
    };
    const handleResize = () => {
      if (window.innerWidth > 890) closeMobileImmediate();
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [closeMobileAnimated, closeMobileImmediate]);

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  // Lock root vertical scroll when mobile nav is active without breaking sticky header positioning
  const isDrawerActive = mobileOpen && !mobileClosing;
  useEffect(() => {
    if (!isDrawerActive) return undefined;

    const root = document.documentElement;
    const prevOverflowY = root.style.overflowY;
    root.style.overflowY = 'hidden';

    return () => {
      root.style.overflowY = prevOverflowY;
    };
  }, [isDrawerActive]);

  const mobileDrawer = mobileOpen ? (
    <div
      className={`sp-mobile-menu${mobileClosing ? ' is-closing' : ''}`}
      role="dialog"
      aria-modal="true"
      onClick={closeMobileAnimated}
    >
      <div
        className="sp-mobile-menu-panel"
        onClick={(e) => e.stopPropagation()}
        onAnimationEnd={handlePanelAnimationEnd}
      >
        <ul className="sp-mobile-nav-links">
          <li>
            <MarketingLink href="/" className="sp-mobile-nav-link" onClick={closeMobileImmediate}>
              Home
            </MarketingLink>
          </li>
          <li>
            <MarketingLink href="/how-it-works" className="sp-mobile-nav-link" onClick={closeMobileImmediate}>
              How It Works
            </MarketingLink>
          </li>
          <li>
            <MarketingLink href="/pricing" className="sp-mobile-nav-link" onClick={closeMobileImmediate}>
              Pricing
            </MarketingLink>
          </li>
          <li>
            <MarketingLink href="/contact" className="sp-mobile-nav-link" onClick={closeMobileImmediate}>
              Contact
            </MarketingLink>
          </li>
        </ul>

        <div className="sp-mobile-actions" aria-label="Account Actions">
          <MarketingLink
            href="/login"
            className="sp-btn sp-btn-secondary"
            activeClassName=""
            onClick={closeMobileImmediate}
          >
            Login
          </MarketingLink>
          <MarketingLink
            href="/register"
            className="sp-btn sp-btn-primary"
            activeClassName=""
            onClick={closeMobileImmediate}
          >
            Get Started
          </MarketingLink>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <header className="sp-header" role="banner">
        <div className="sp-container sp-header-inner">
          {/* Brand */}
          <MarketingLink href="/" className="sp-brand" activeClassName="" aria-label="Catalog Plus Home">
            <div className="sp-brand-logo-icon">
              <img src={DEFAULT_NAVBAR_LOGO} alt="Catalog Plus Logo" className="sp-brand-logo-img" />
            </div>
            <div className="sp-brand-text-wrap">
              <span className="sp-brand-name">Catalog Plus</span>
              <span className="sp-brand-tagline">Inventory &amp; Sales</span>
            </div>
          </MarketingLink>

          {/* Desktop Navigation */}
          <nav className="sp-nav" aria-label="Main Navigation">
          <ul className="sp-nav-links">
            <li>
              <MarketingLink href="/#features" className="sp-nav-link">
                Home
              </MarketingLink>
            </li>
            <li>
              <MarketingLink href="/how-it-works" className="sp-nav-link">
                How It Works
              </MarketingLink>
            </li>
            <li>
              <MarketingLink href="/pricing" className="sp-nav-link">
                Pricing
              </MarketingLink>
            </li>
            <li>
              <MarketingLink href="/contact" className="sp-nav-link">
                Contact
              </MarketingLink>
            </li>
          </ul>
        </nav>

        {/* Actions Desktop */}
        <div className="sp-header-actions">
          <MarketingLink href="/login" className="sp-btn sp-btn-ghost sp-btn-sm" activeClassName="">
            Login
          </MarketingLink>
          <MarketingLink href="/register" className="sp-btn sp-btn-primary sp-btn-sm" activeClassName="">
            Get Started
          </MarketingLink>
        </div>

        {/* Mobile Toggle Button */}
        <button
          type="button"
          className="sp-mobile-toggle"
          onClick={toggleMobile}
          aria-expanded={mobileOpen && !mobileClosing}
          aria-label={mobileOpen && !mobileClosing ? 'Close menu' : 'Open menu'}
        >
          {mobileOpen && !mobileClosing ? <CloseIcon size={20} /> : <MenuIcon size={20} />}
        </button>
      </div>
    </header>
      {mobileDrawer
        ? (typeof document !== 'undefined' && document.body
            ? createPortal(mobileDrawer, document.body)
            : mobileDrawer)
        : null}
    </>
  );
}
