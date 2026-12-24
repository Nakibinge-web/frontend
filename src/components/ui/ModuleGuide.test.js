import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { MODULE_GUIDES } from '../../config/moduleGuides';
import ModuleGuideButtons from './ModuleGuideButtons';
import ProductsTab from '../../pages/Products';
import OverviewTab from '../../pages/Overview';
import StockMovementsTab from '../../pages/StockMovements';
import CategoriesTab from '../../pages/Categories';
import SuppliersTab from '../../pages/Suppliers';

const ALL_15_MODULES = [
  'overview',
  'pos',
  'sales',
  'purchases',
  'stock-movements',
  'reports',
  'quotations',
  'invoices',
  'products',
  'categories',
  'customers',
  'suppliers',
  'ai',
  'users',
  'settings',
];

describe('Module Guide Videos, Buttons & Modal Player', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
    window.HTMLMediaElement.prototype.pause = vi.fn();
  });

  test('defines Desktop and Mobile tutorial video paths for all 15 modules and files exist in public/tutorials', () => {
    const testDir = path.dirname(fileURLToPath(import.meta.url));
    const publicDir = path.resolve(testDir, '../../../public');
    ALL_15_MODULES.forEach((modId) => {
      const guide = MODULE_GUIDES[modId];
      expect(guide).toBeDefined();
      expect(guide.desktopVideo).toBe(`/tutorials/${modId}-desktop.mp4`);
      expect(guide.mobileVideo).toBe(`/tutorials/${modId}-mobile.mp4`);

      const desktopFile = path.join(publicDir, guide.desktopVideo.replace(/^\//, ''));
      const mobileFile = path.join(publicDir, guide.mobileVideo.replace(/^\//, ''));
      expect(fs.existsSync(desktopFile)).toBe(true);
      expect(fs.existsSync(mobileFile)).toBe(true);
      expect(fs.statSync(desktopFile).size).toBeGreaterThan(20_000);
      expect(fs.statSync(mobileFile).size).toBeGreaterThan(20_000);
    });
  });

  test('renders both Desktop and Mobile buttons and opens playable, pausable, mutable modal player', async () => {
    render(<ModuleGuideButtons moduleId="products" variant="light" />);

    const desktopBtn = screen.getByTestId('module-guide-desktop-btn-products');
    const mobileBtn = screen.getByTestId('module-guide-mobile-btn-products');
    expect(desktopBtn.textContent).toContain('How to use the Products & Stock section (Desktop)');
    expect(mobileBtn.textContent).toContain('How to use the Products & Stock section (Mobile)');

    // Open Desktop tutorial video
    fireEvent.click(desktopBtn);
    expect(screen.getByTestId('module-guide-modal')).toBeInTheDocument();

    const video = screen.getByTestId('module-guide-video');
    expect(video.getAttribute('src')).toBe('/tutorials/products-desktop.mp4');
    expect(video.muted).toBe(false);

    await waitFor(() => {
      expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalled();
    });

    // Pause / Play control
    const playPauseBtn = screen.getByTestId('module-guide-play-pause');
    Object.defineProperty(video, 'paused', { value: false, configurable: true });
    fireEvent.click(playPauseBtn);
    expect(window.HTMLMediaElement.prototype.pause).toHaveBeenCalled();

    Object.defineProperty(video, 'paused', { value: true, configurable: true });
    fireEvent.click(playPauseBtn);
    expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2);

    // Mute / Unmute control
    const muteBtn = screen.getByTestId('module-guide-mute-toggle');
    expect(muteBtn.textContent).toContain('Mute');
    fireEvent.click(muteBtn);
    expect(video.muted).toBe(true);
    expect(muteBtn.textContent).toContain('Unmute');
    fireEvent.click(muteBtn);
    expect(video.muted).toBe(false);
    expect(muteBtn.textContent).toContain('Mute');

    // Switch to Mobile video inside modal
    fireEvent.click(screen.getByTestId('module-guide-switch-mobile'));
    expect(screen.getByTestId('module-guide-video').getAttribute('src')).toBe('/tutorials/products-mobile.mp4');

    // Close modal
    fireEvent.click(screen.getByTestId('module-guide-close-btn'));
    expect(screen.queryByTestId('module-guide-modal')).not.toBeInTheDocument();

    // Open directly to Mobile tutorial video from Mobile button
    fireEvent.click(mobileBtn);
    expect(screen.getByTestId('module-guide-video').getAttribute('src')).toBe('/tutorials/products-mobile.mp4');
  });

  test('renders both guide buttons inside Products, Overview, Stock Movements, Categories, and Suppliers top heroes', () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, data: [] }),
    });

    const user = { id: 1, tenant_id: 1, name: 'Test Owner', tenant: { name: 'Demo Shop' } };
    const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };

    const { unmount: u1 } = render(
      <ProductsTab
        products={[]}
        categories={[]}
        suppliers={[]}
        loading={false}
        token="t"
        user={user}
        toast={toast}
        onAddProduct={vi.fn()}
        onProductUpdated={vi.fn()}
        onProductDeleted={vi.fn()}
      />
    );
    expect(screen.getByTestId('module-guide-desktop-btn-products')).toBeInTheDocument();
    expect(screen.getByTestId('module-guide-mobile-btn-products')).toBeInTheDocument();
    u1();

    const { unmount: u2 } = render(
      <OverviewTab
        data={{
          sales: [],
          lowStock: [],
          stats: { totalProducts: 0, totalSales: 0, totalPurchases: 0, lowStockCount: 0 },
        }}
        loading={false}
        onNavigate={vi.fn()}
        onAddProduct={vi.fn()}
        user={user}
      />
    );
    expect(screen.getByTestId('module-guide-desktop-btn-overview')).toBeInTheDocument();
    expect(screen.getByTestId('module-guide-mobile-btn-overview')).toBeInTheDocument();
    u2();

    const { unmount: u3 } = render(
      <StockMovementsTab token="t" products={[]} />
    );
    expect(screen.getByTestId('module-guide-desktop-btn-stock-movements')).toBeInTheDocument();
    expect(screen.getByTestId('module-guide-mobile-btn-stock-movements')).toBeInTheDocument();
    u3();

    const { unmount: u4 } = render(
      <CategoriesTab
        categories={[]}
        products={[]}
        loading={false}
        token="t"
        user={user}
        toast={toast}
        onCategoryAdded={vi.fn()}
        onCategoryUpdated={vi.fn()}
        onCategoryDeleted={vi.fn()}
      />
    );
    expect(screen.getByTestId('module-guide-desktop-btn-categories')).toBeInTheDocument();
    expect(screen.getByTestId('module-guide-mobile-btn-categories')).toBeInTheDocument();
    u4();

    render(
      <SuppliersTab
        suppliers={[]}
        loading={false}
        token="t"
        user={user}
        toast={toast}
        onSupplierAdded={vi.fn()}
        onSupplierUpdated={vi.fn()}
        onSupplierDeleted={vi.fn()}
      />
    );
    expect(screen.getByTestId('module-guide-desktop-btn-suppliers')).toBeInTheDocument();
    expect(screen.getByTestId('module-guide-mobile-btn-suppliers')).toBeInTheDocument();
  });
});
