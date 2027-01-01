import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import MarketingHeader from './MarketingHeader';
import MarketingFooter from './MarketingFooter';
import ContactPage from '../../pages/marketing/ContactPage';

describe('MarketingHeader mobile drawer and MarketingFooter back-to-top button', () => {
  test('opens 2-column mobile drawer with vertical divider CSS and 1.5s left-to-right slide-in animation', () => {
    const { container } = render(<MarketingHeader />);

    const toggleBtn = screen.getByRole('button', { name: /Open menu/i });
    fireEvent.click(toggleBtn);

    const dialog = screen.getByRole('dialog');
    const panel = dialog.querySelector('.sp-mobile-menu-panel');
    expect(panel).toBeTruthy();

    const linksList = panel.querySelector('.sp-mobile-nav-links');
    const actionsCol = panel.querySelector('.sp-mobile-actions');
    expect(linksList).toBeTruthy();
    expect(actionsCol).toBeTruthy();

    ['Home', 'How It Works', 'Pricing', 'Contact'].forEach((label) => {
      expect(within(linksList).getByRole('link', { name: label })).toBeInTheDocument();
    });
    expect(within(actionsCol).getByRole('link', { name: 'Login' })).toBeInTheDocument();
    expect(within(actionsCol).getByRole('link', { name: 'Get Started' })).toBeInTheDocument();

    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const headerCss = fs.readFileSync(
      path.resolve(currentDir, '../../styles/marketing/header.css'),
      'utf8'
    );
    expect(headerCss).toMatch(/\.sp-header\s*\{[\s\S]*?z-index:\s*1001;/);
    expect(headerCss).toMatch(/\.sp-mobile-menu\s*\{[\s\S]*?z-index:\s*1000;/);
    expect(headerCss).toMatch(/\.sp-mobile-menu-panel\s*\{[\s\S]*?display:\s*grid;[\s\S]*?animation:\s*spMobileSlideInLeft\s+1\.5s\s+cubic-bezier/);
    expect(headerCss).toMatch(/\.sp-mobile-nav-links\s*\{[\s\S]*?border-right:\s*1px solid/);
    expect(headerCss).toMatch(/\.sp-mobile-actions \.sp-btn-secondary\s*\{[\s\S]*?background-color:\s*transparent;/);
    expect(headerCss).toMatch(/@media\s*\(min-width:\s*891px\)\s*\{[\s\S]*?\.sp-mobile-menu\s*\{\s*display:\s*none\s*!important;/);
    expect(headerCss).toMatch(/@keyframes spMobileSlideInLeft\s*\{[\s\S]*?0%\s*\{\s*opacity:\s*1;\s*transform:\s*translate3d\(-100%,\s*0,\s*0\);[\s\S]*?translate3d\(0,\s*0,\s*0\)/);

    const headerEl = container.querySelector('.sp-header');
    expect(headerEl).toBeTruthy();
    // Drawer portals to document.body outside .sp-header so it stays viewport-pinned at any scroll depth
    expect(headerEl.querySelector('.sp-mobile-menu')).toBeNull();
    expect(document.body.querySelector('.sp-mobile-menu')).toBe(dialog);
    expect(document.body.style.overflow).toBe('');
    expect(document.documentElement.style.overflowY).toBe('hidden');

    // Resizing back to desktop auto-closes the mobile drawer and restores root scroll lock
    Object.defineProperty(window, 'innerWidth', { value: 1024, writable: true, configurable: true });
    fireEvent.resize(window);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.documentElement.style.overflowY).toBe('');
  });

  test('slides navlinks out right-to-left over 1.5s when clicking X close button', () => {
    vi.useFakeTimers();
    try {
      Object.defineProperty(window, 'innerWidth', { value: 390, writable: true, configurable: true });
      render(<MarketingHeader />);

      fireEvent.click(screen.getByRole('button', { name: /Open menu/i }));
      const dialog = screen.getByRole('dialog');
      expect(dialog).not.toHaveClass('is-closing');
      expect(document.documentElement.style.overflowY).toBe('hidden');

      fireEvent.click(screen.getByRole('button', { name: /Close menu/i }));
      expect(screen.getByRole('dialog')).toHaveClass('is-closing');
      expect(document.documentElement.style.overflowY).toBe('');

      // Remains mounted during the 1.5s right-to-left slide-out animation
      act(() => {
        vi.advanceTimersByTime(750);
      });
      expect(screen.getByRole('dialog')).toHaveClass('is-closing');

      // Unmounts cleanly once the 1.5s slide-out animation completes
      act(() => {
        vi.advanceTimersByTime(750);
      });
      expect(screen.queryByRole('dialog')).toBeNull();

      const currentDir = path.dirname(fileURLToPath(import.meta.url));
      const headerCss = fs.readFileSync(
        path.resolve(currentDir, '../../styles/marketing/header.css'),
        'utf8'
      );
      expect(headerCss).toMatch(/\.sp-mobile-menu\.is-closing \.sp-mobile-menu-panel\s*\{[\s\S]*?animation:\s*spMobileSlideOutLeft\s+1\.5s\s+cubic-bezier/);
      expect(headerCss).toMatch(/@keyframes spMobileSlideOutLeft\s*\{[\s\S]*?translate3d\(0,\s*0,\s*0\)[\s\S]*?translate3d\(-100%,\s*0,\s*0\)/);
    } finally {
      vi.useRealTimers();
    }
  });

  test('renders burgundy Back to top button with white icon for desktop & mobile and scrolls to top on click', () => {
    window.scrollTo = vi.fn();
    Object.defineProperty(window, 'pageYOffset', { value: 0, writable: true, configurable: true });

    const { container } = render(<MarketingFooter />);
    const backToTopBtn = screen.getByRole('button', { name: /Back to top/i });

    expect(backToTopBtn).toHaveClass('sp-back-to-top');
    expect(backToTopBtn.style.backgroundColor).toBe('rgb(128, 0, 32)');
    expect(backToTopBtn.style.color).toBe('rgb(255, 255, 255)');
    expect(['0', '0px']).toContain(backToTopBtn.style.borderRadius);
    expect(backToTopBtn.querySelector('svg')).toBeTruthy();
    expect(backToTopBtn.classList.contains('is-visible')).toBe(false);

    window.pageYOffset = 320;
    fireEvent.scroll(window);
    expect(backToTopBtn.classList.contains('is-visible')).toBe(true);

    fireEvent.click(backToTopBtn);
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });

    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const footerCss = fs.readFileSync(
      path.resolve(currentDir, '../../styles/marketing/footer.css'),
      'utf8'
    );
    expect(footerCss).toMatch(/\.sp-back-to-top\s*\{[\s\S]*?position:\s*fixed;[\s\S]*?background-color:\s*#800020;[\s\S]*?color:\s*#FFFFFF;/);
    expect(container.querySelector('footer.sp-footer')).toBeTruthy();
  });

  test('MarketingFooter updates copyright year automatically when calendar year changes', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2027-12-31T23:59:30'));
      render(<MarketingFooter />);

      const copyright = screen.getByTestId('footer-copyright');
      expect(copyright.textContent).toContain('2027 Catalog Plus. All rights reserved.');

      // Advance just 2 seconds past midnight into 2028
      act(() => {
        vi.advanceTimersByTime(32 * 1000);
      });
      expect(copyright.textContent).toContain('2028 Catalog Plus. All rights reserved.');
    } finally {
      vi.useRealTimers();
    }
  });

  test('ContactPage displays updated email, Phone and WhatsApp with Font Awesome icons, and Entebbe location without East Africa Commerce Hub', () => {
    render(<ContactPage />);

    const emailLink = screen.getByRole('link', { name: 'nakibingecollins@gmail.com' });
    expect(emailLink).toHaveAttribute('href', 'mailto:nakibingecollins@gmail.com');

    const phoneLink = screen.getByTestId('contact-phone-link');
    expect(phoneLink).toHaveAttribute('href', 'tel:0704276760');
    expect(phoneLink.textContent).toContain('0704276760');
    expect(phoneLink.querySelector('i.fa-solid.fa-phone')).toBeTruthy();

    const whatsappLink = screen.getByTestId('contact-whatsapp-link');
    expect(whatsappLink).toHaveAttribute('href', 'https://wa.me/256781327479');
    expect(whatsappLink.textContent).toContain('0781327479');
    expect(whatsappLink.querySelector('i.fa-brands.fa-whatsapp')).toBeTruthy();

    expect(screen.getByText('Entebbe, Uganda')).toBeInTheDocument();
    expect(screen.queryByText(/East Africa Commerce Hub/i)).not.toBeInTheDocument();
  });
});
