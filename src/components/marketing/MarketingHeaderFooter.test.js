import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import MarketingHeader from './MarketingHeader';
import MarketingFooter from './MarketingFooter';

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
});
