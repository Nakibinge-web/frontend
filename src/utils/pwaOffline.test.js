import React, { useState } from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  OFFLINE_OP_TYPES,
  __resetOfflineStoreForTests,
  applyPendingOutboxToSnapshot,
  enqueueOfflineOperation,
  getOfflineOutbox,
  saveDashboardSnapshot,
} from './offlineStore';
import {
  queueOfflineCategory,
  queueOfflinePosSales,
  queueOfflineProducts,
  syncOfflineQueue,
} from './offlineSync';
import CategoriesTab from '../pages/Categories';
import AddProductForm from '../components/AddProductForm';
import POSTab from '../pages/POS';
import Dashboard from '../pages/Dashboard';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(currentDir, '../..');

function setNavigatorOnline(value) {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value,
  });
}

function makeOwnerUser() {
  const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  return {
    id: 1,
    tenant_id: 42,
    name: 'Alex Cashier',
    email: 'alex@catalogplus.test',
    role: 'owner',
    roles: [{ name: 'owner' }],
    tenant: {
      id: 42,
      name: 'CatalogPlus Demo Store',
      subscription_status: 'active',
      subscription_plan: 'business_plus',
      subscription_expires_at: futureDate,
    },
  };
}

describe('PWA Manifest, White-Background Icons, and Offline-Only Scope', () => {
  beforeEach(() => {
    __resetOfflineStoreForTests();
    setNavigatorOnline(true);
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  afterEach(() => {
    cleanup();
    setNavigatorOnline(true);
    vi.restoreAllMocks();
    __resetOfflineStoreForTests();
  });

  test('manifest.json and public/icons contain valid installable PWA metadata and white-background CatalogPlus icons', () => {
    const manifestPath = path.join(frontendRoot, 'public/manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    expect(manifest.display).toBe('standalone');
    expect(manifest.background_color).toBe('#ffffff');
    expect(manifest.start_url).toBe('/overview');
    expect(Array.isArray(manifest.icons)).toBe(true);

    const any192 = manifest.icons.find((i) => i.src === '/icons/icon-192.png' && i.purpose === 'any');
    const any512 = manifest.icons.find((i) => i.src === '/icons/icon-512.png' && i.purpose === 'any');
    const mask192 = manifest.icons.find((i) => i.src === '/icons/icon-maskable-192.png' && i.purpose === 'maskable');
    const mask512 = manifest.icons.find((i) => i.src === '/icons/icon-maskable-512.png' && i.purpose === 'maskable');

    expect(any192).toBeTruthy();
    expect(any512).toBeTruthy();
    expect(mask192).toBeTruthy();
    expect(mask512).toBeTruthy();

    // Ensure no legacy broken zziwa logo reference remains
    expect(JSON.stringify(manifest)).not.toContain('zziwa');

    // Verify all icon files exist on disk
    [
      'public/icons/icon-192.png',
      'public/icons/icon-512.png',
      'public/icons/icon-maskable-192.png',
      'public/icons/icon-maskable-512.png',
      'public/icons/apple-touch-icon.png',
      'public/icons/favicon-32x32.png',
      'public/icons/favicon-16x16.png',
      'public/favicon.ico',
    ].forEach((rel) => {
      const full = path.join(frontendRoot, rel);
      expect(fs.existsSync(full)).toBe(true);
      expect(fs.statSync(full).size).toBeGreaterThan(200);
    });

    const html = fs.readFileSync(path.join(frontendRoot, 'index.html'), 'utf8');
    expect(html).toContain('href="/manifest.json"');
    expect(html).toContain('href="/icons/apple-touch-icon.png"');
  });

  test('offline outbox strictly rejects non-allowed operations (only ADD_CATEGORY, ADD_PRODUCT, POS_SALE permitted)', async () => {
    await expect(
      enqueueOfflineOperation(42, { type: 'EDIT_PRODUCT', payload: { id: 1 } })
    ).rejects.toThrow(/Only POS sales, adding products, and adding categories/i);

    await expect(
      enqueueOfflineOperation(42, { type: 'DELETE_CATEGORY', payload: { id: 2 } })
    ).rejects.toThrow(/Only POS sales, adding products, and adding categories/i);

    await expect(
      enqueueOfflineOperation(42, { type: 'ADD_PURCHASE', payload: {} })
    ).rejects.toThrow(/Only POS sales, adding products, and adding categories/i);
  });

  test('syncs offline category -> product (referencing offline category) -> POS sale (referencing offline product) in dependency order', async () => {
    const tenantId = 42;
    const user = makeOwnerUser();

    // 1. Offline Add Category
    const { category: offlineCat } = await queueOfflineCategory({
      tenantId,
      name: 'Cold Drinks',
      description: 'Chilled beverages',
    });
    expect(offlineCat.id).toMatch(/^offline-cat-/);

    // 2. Offline Add Product linked to the offline category
    const { products: offlineProducts } = await queueOfflineProducts({
      tenantId,
      items: [
        {
          name: 'Mango Juice 500ml',
          sku: 'MJ-001',
          code_type: 'barcode',
          code_value: '500123456',
          unit: 'Bottles',
          category_mode: 'existing',
          category_id: offlineCat.id,
          new_category: '',
          supplier_id: '',
          stock: '10',
          cost_price: '2000',
          price: '3500',
          reorder_level: '3',
          description: 'Fresh juice',
          track_expiry: false,
        },
      ],
      existingCategories: [offlineCat],
      existingSuppliers: [],
    });
    const offlineProd = offlineProducts[0];
    expect(offlineProd.id).toMatch(/^offline-prod-/);
    expect(offlineProd.category_id).toBe(offlineCat.id);

    // 3. Offline POS Sale selling 3 units of the offline product
    await queueOfflinePosSales({
      tenantId,
      user,
      salesPayloads: [
        {
          payment_method: 'cash',
          items: [{ product_id: offlineProd.id, quantity: 3, price: 3500 }],
          customer_type: 'walk_in',
          discount_type: null,
          discount_amount: null,
          tax_amount: null,
          notes: 'Offline cash sale',
        },
      ],
      salePreviewMeta: [
        {
          items: [{ product_id: offlineProd.id, name: offlineProd.name }],
          customer: null,
        },
      ],
    });

    // Verify optimistic snapshot reconstruction before reconnect
    const outboxBefore = await getOfflineOutbox(tenantId);
    expect(outboxBefore).toHaveLength(3);
    const merged = applyPendingOutboxToSnapshot(
      { products: [], categories: [], customers: [], suppliers: [], sales: [], purchases: [] },
      outboxBefore
    );
    expect(merged.categories.map((c) => c.name)).toContain('Cold Drinks');
    expect(merged.products[0].name).toBe('Mango Juice 500ml');
    expect(merged.products[0].stock).toBe(7); // 10 - 3
    expect(merged.sales).toHaveLength(1);
    expect(merged.sales[0].total_amount).toBe(10500);

    // 4. Reconnect and sync in dependency order
    const callOrder = [];
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const u = String(url);
      if (u.endsWith('/categories') && init.method === 'POST') {
        callOrder.push('ADD_CATEGORY');
        return {
          ok: true,
          status: 201,
          json: async () => ({ success: true, data: { id: 77, name: 'Cold Drinks' } }),
        };
      }
      if (u.endsWith('/products') && init.method === 'POST') {
        callOrder.push('ADD_PRODUCT');
        // Verify temp category ID was resolved to server ID 77
        expect(init.body.get('category_id')).toBe('77');
        expect(init.body.get('name')).toBe('Mango Juice 500ml');
        return {
          ok: true,
          status: 201,
          json: async () => ({ success: true, data: { id: 501, name: 'Mango Juice 500ml', category_id: 77 } }),
        };
      }
      if (u.endsWith('/sales/bulk') && init.method === 'POST') {
        callOrder.push('POS_SALE');
        expect(init.headers['X-Idempotency-Key']).toBeTruthy();
        const body = JSON.parse(init.body);
        // Verify temp product ID was resolved to server ID 501
        expect(body.sales[0].items[0].product_id).toBe(501);
        expect(body.sales[0].items[0].quantity).toBe(3);
        return {
          ok: true,
          status: 201,
          json: async () => ({ success: true, data: [{ id: 9001, total_amount: 10500 }] }),
        };
      }
      throw new Error(`Unexpected fetch: ${u}`);
    });

    const syncRes = await syncOfflineQueue({ tenantId, token: 'tok', apiUrl: 'http://localhost:8000/api' });
    expect(syncRes.synced).toBe(3);
    expect(syncRes.failed).toBe(0);
    expect(syncRes.remaining).toBe(0);
    expect(callOrder).toEqual([
      OFFLINE_OP_TYPES.ADD_CATEGORY,
      OFFLINE_OP_TYPES.ADD_PRODUCT,
      OFFLINE_OP_TYPES.POS_SALE,
    ]);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  test('CategoriesTab allows adding a category offline while disabling Edit and Delete offline', async () => {
    setNavigatorOnline(false);

    function Harness() {
      const [cats, setCats] = useState([
        { id: 1, name: 'Existing Cat', description: 'Online synced', created_at: '2026-11-01T10:00:00Z' },
      ]);
      return (
        <CategoriesTab
          categories={cats}
          products={[]}
          loading={false}
          token="tok"
          tenantId={42}
          isOnline={false}
          onCategoryAdded={(c) => setCats((prev) => [...prev, c])}
          onCategoryUpdated={vi.fn()}
          onCategoryDeleted={vi.fn()}
        />
      );
    }

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(<Harness />);

    // Edit & Delete must be disabled offline
    expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();

    // Add Category works offline without hitting network
    fireEvent.click(screen.getByRole('button', { name: '+ Add Category' }));
    fireEvent.change(screen.getByPlaceholderText(/Spring Mattresses/i), {
      target: { value: 'Offline Snacks' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add Category' }));

    await waitFor(() => {
      expect(screen.getByText('Offline Snacks')).toBeInTheDocument();
      expect(screen.getByText('Pending Sync')).toBeInTheDocument();
    });
    expect(fetchSpy).not.toHaveBeenCalled();

    const outbox = await getOfflineOutbox(42);
    expect(outbox).toHaveLength(1);
    expect(outbox[0].type).toBe(OFFLINE_OP_TYPES.ADD_CATEGORY);
  });

  test('AddProductForm creates product offline, auto-generates local SKU, and queues without network', async () => {
    setNavigatorOnline(false);
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const onSuccess = vi.fn();

    render(
      <AddProductForm
        token="tok"
        tenantId={42}
        isOnline={false}
        categories={[{ id: 1, name: 'Groceries' }]}
        suppliers={[]}
        existingProducts={[]}
        onSuccess={onSuccess}
        onCancel={vi.fn()}
      />
    );

    const nameInput = screen.getByPlaceholderText(/Memory Foam Mattress Queen/i);
    fireEvent.change(nameInput, { target: { value: 'Sugar Pack 1kg' } });
    fireEvent.blur(nameInput);

    // Local SKU generated offline
    await waitFor(() => {
      expect(screen.getByPlaceholderText(/MAT-QN-001/i)).toHaveValue('SP-001');
    });

    fireEvent.change(screen.getByDisplayValue('— Select measurement unit —'), {
      target: { value: 'Kilograms (kg)' },
    });
    fireEvent.change(screen.getByPlaceholderText('Enter current stock quantity'), {
      target: { value: '25' },
    });
    fireEvent.change(screen.getByPlaceholderText('e.g. 75,000'), {
      target: { value: '4500' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Add Product to Inventory/i }));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    const created = onSuccess.mock.calls[0][0];
    expect(created._offlinePending).toBe(true);
    expect(created.name).toBe('Sugar Pack 1kg');
    expect(created.stock).toBe(25);
  });

  test('POSTab completes a sale offline, renders an offline receipt, and queues POS_SALE', async () => {
    setNavigatorOnline(false);
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const onSaleCompleted = vi.fn();

    render(
      <POSTab
        products={[
          { id: 11, name: 'Mineral Water 1L', sku: 'MW-01', price: 2000, stock: 15, category_id: 1 },
        ]}
        categories={[{ id: 1, name: 'Drinks' }]}
        customers={[]}
        token="tok"
        user={makeOwnerUser()}
        isOnline={false}
        onSaleCompleted={onSaleCompleted}
      />
    );

    fireEvent.click(screen.getByText('Mineral Water 1L'));
    fireEvent.click(screen.getByRole('button', { name: /Complete Sale/i }));

    await waitFor(() => {
      expect(onSaleCompleted).toHaveBeenCalledTimes(1);
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(screen.getAllByText(/Saved Offline — Pending Sync/i).length).toBeGreaterThan(0);

    const outbox = await getOfflineOutbox(42);
    expect(outbox).toHaveLength(1);
    expect(outbox[0].type).toBe(OFFLINE_OP_TYPES.POS_SALE);
  });

  test('Dashboard hydrates cached data offline, shows OnlineOnlyGate for online-only tabs, and shows Install App button', async () => {
    // Seed cached snapshot first (as if user opened app online previously)
    await saveDashboardSnapshot(42, {
      products: [
        { id: 11, name: 'Mineral Water 1L', sku: 'MW-01', price: 2000, stock: 15, reorder_level: 5, category_id: 1 },
      ],
      categories: [{ id: 1, name: 'Drinks', description: 'Cold drinks' }],
      customers: [],
      suppliers: [],
      sales: [],
      purchases: [],
      lowStock: [],
      stockMovements: [],
      stats: { totalProducts: 1, totalSales: 0, totalPurchases: 0, lowStockCount: 0 },
    });

    setNavigatorOnline(false);
    window.history.pushState(null, '', '/purchases');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    render(
      <Dashboard
        user={makeOwnerUser()}
        token="tok"
        onLogout={vi.fn()}
        onUserUpdate={vi.fn()}
      />
    );

    // Offline banner + OnlineOnlyGate for Purchases + Install App button in sidebar
    expect(await screen.findByTestId('pwa-status-banner')).toBeInTheDocument();
    expect(screen.getByText(/Offline Mode/i)).toBeInTheDocument();
    expect(screen.getByTestId('online-only-gate')).toBeInTheDocument();
    expect(screen.getByText(/Purchases is online-only/i)).toBeInTheDocument();
    expect(screen.getByTestId('pwa-install-btn')).toBeInTheDocument();

    // Did not attempt network fetches while offline
    expect(fetchSpy).not.toHaveBeenCalled();

    // Navigating to POS from the gate opens POS cleanly with cached products
    fireEvent.click(screen.getByRole('button', { name: 'Open POS Terminal' }));
    expect(await screen.findByText('Mineral Water 1L')).toBeInTheDocument();
    expect(screen.queryByTestId('online-only-gate')).not.toBeInTheDocument();
  });
});
