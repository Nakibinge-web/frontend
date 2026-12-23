import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import PricingPage from './PricingPage';

describe('PricingPage layout and interactions', () => {
  test('renders centered Monthly/Annually billing box with Save 16% banner above, new UGX pricing, AOS effects, and no comparison table', () => {
    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();

    const { container } = render(<PricingPage />);

    expect(container.querySelector('.sp-section.sp-pricing-hero-section')).not.toBeNull();
    const headingWrap = container.querySelector('.sp-pricing-page-heading');
    expect(headingWrap).not.toBeNull();
    expect(headingWrap.style.maxWidth).toBe('100%');
    expect(screen.getByRole('heading', { name: 'Pricing for different business packages.' })).toBeInTheDocument();

    // Core Capabilities comparison table is removed
    expect(screen.queryByText(/Core Capabilities/i)).not.toBeInTheDocument();
    expect(container.querySelector('.sp-comparison-table')).toBeNull();

    // Centered billing box with banner above Monthly | Annually
    const billingBox = container.querySelector('.sp-pricing-billing-box');
    expect(billingBox).not.toBeNull();
    const banner = billingBox.querySelector('.sp-pricing-billing-banner');
    const options = billingBox.querySelector('.sp-pricing-billing-options');
    expect(banner).not.toBeNull();
    expect(banner.textContent).toBe('Save 16% on Annual Billing');
    expect(options).not.toBeNull();
    // Banner appears before the Monthly/Annually options container in DOM order
    expect(banner.compareDocumentPosition(options) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const monthlyBtn = screen.getByRole('button', { name: 'Monthly' });
    const annuallyBtn = screen.getByRole('button', { name: 'Annually' });
    expect(monthlyBtn).toHaveAttribute('aria-pressed', 'true');
    expect(annuallyBtn).toHaveAttribute('aria-pressed', 'false');

    // Monthly prices for Business, Business Plus, Business Max
    const topGridEl = container.querySelector('.sp-pricing-grid');
    expect(topGridEl.textContent).toContain('UGX 30,000');
    expect(topGridEl.textContent).toContain('UGX 50,000');
    expect(topGridEl.textContent).toContain('UGX 100,000');

    fireEvent.click(annuallyBtn);
    expect(monthlyBtn).toHaveAttribute('aria-pressed', 'false');
    expect(annuallyBtn).toHaveAttribute('aria-pressed', 'true');

    // Annual prices for Business, Business Plus, Business Max
    expect(topGridEl.textContent).toContain('UGX 300,000');
    expect(topGridEl.textContent).toContain('UGX 500,000');
    expect(topGridEl.textContent).toContain('UGX 1,000,000');
    expect(topGridEl.textContent).toContain('/ year');

    // AOS attributes applied across page sections and cards (4 cards in top grid + Enterprise below)
    const aosElements = container.querySelectorAll('[data-aos]');
    expect(aosElements.length).toBeGreaterThanOrEqual(5);
    expect(container.querySelectorAll('.sp-pricing-doc-card[data-aos="fade-up"]')).toHaveLength(5);

    const topGrid = container.querySelector('.sp-pricing-grid');
    const belowWrap = container.querySelector('.sp-enterprise-below-wrap');
    expect(topGrid.querySelectorAll('.sp-pricing-doc-card')).toHaveLength(4);
    expect(belowWrap.querySelectorAll('.sp-pricing-doc-card')).toHaveLength(1);
    expect(topGrid.compareDocumentPosition(belowWrap) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // All plan CTA buttons use flat corners
    container.querySelectorAll('.sp-pricing-doc-card .sp-btn').forEach((btn) => {
      expect(['0', '0px']).toContain(btn.style.borderRadius);
    });

    // Mobile swipe hint section is removed while sideways carousel CSS remains
    expect(container.querySelector('.sp-mobile-swipe-bar')).toBeNull();
    expect(screen.queryByText(/Swipe sideways to view plans/i)).not.toBeInTheDocument();

    // Sections stylesheet enforces sideways horizontal carousel and flat buttons on mobile
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const cssText = fs.readFileSync(path.resolve(currentDir, '../../styles/marketing/sections.css'), 'utf8');
    expect(cssText).toMatch(/\.sp-plan-btn,\s*\.sp-pricing-doc-card \.sp-btn\s*\{[^}]*border-radius:\s*0\s*!important;/);
    expect(cssText).toMatch(/@media\s*\(max-width:\s*768px\)\s*\{[\s\S]*?\.sp-landing-pricing-grid,\s*\.sp-pricing-grid\s*\{[^}]*display:\s*flex\s*!important;[^}]*overflow-x:\s*auto\s*!important;[^}]*scroll-snap-type:\s*x mandatory;/);
  });
});
