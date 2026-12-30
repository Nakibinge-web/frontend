import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  DEFAULT_APP_LOGO,
  DEFAULT_NAVBAR_LOGO,
  getAppLogoUrl,
  getDocumentLogoUrl,
  getDocumentSignatureUrl,
  getProductImageUrl,
  resolveMediaUrl,
} from './branding';
import ProductsTab from '../pages/Products';
import MarketingHeader from '../components/marketing/MarketingHeader';
import MarketingFooter from '../components/marketing/MarketingFooter';
import Dashboard from '../pages/Dashboard';
import OverviewTab from '../pages/Overview';
import SubscriptionExpiredScreen from '../components/SubscriptionExpiredScreen';
import SaleReceipt from '../components/SaleReceipt';
import { PrintableInvoiceModal } from '../pages/Invoices';
import { PrintableQuotationModal } from '../pages/Quotations';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(currentDir, '../..');

function makeUser(tenantOverrides = {}) {
  const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  return {
    id: 1,
    tenant_id: 10,
    name: 'Zara Doe',
    email: 'zara@acme.test',
    role: 'owner',
    roles: [{ name: 'owner' }],
    tenant: {
      id: 10,
      name: 'Acme Pharmacy',
      phone: '+256700111222',
      email: 'info@acme.test',
      address: 'Kampala, Uganda',
      subscription_status: 'active',
      subscription_plan: 'business',
      subscription_expires_at: futureDate,
      ...tenantOverrides,
    },
  };
}

describe('CP Logo 2 Branding: PWA Icons, Marketing Navbar, Default App Logo & Document Exclusion', () => {
  beforeEach(() => {
    window.history.pushState(null, '', '/overview');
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

    globalThis.fetch = vi.fn(async (url) => {
      const payload = String(url).includes('/users/me')
        ? { success: true, data: {} }
        : { success: true, data: [], notifications: [], unreadCount: 0 };
      return {
        ok: true,
        status: 200,
        clone() {
          return this;
        },
        json: async () => payload,
      };
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  test('PWA download icons and favicons exist and are wired in manifest.json and index.html', () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(frontendRoot, 'public/manifest.json'), 'utf8')
    );
    const indexHtml = fs.readFileSync(path.join(frontendRoot, 'index.html'), 'utf8');

    expect(manifest.icons.some((i) => i.src === '/icons/icon-192.png')).toBe(true);
    expect(manifest.icons.some((i) => i.src === '/icons/icon-512.png')).toBe(true);
    expect(manifest.icons.some((i) => i.src === '/icons/icon-maskable-192.png')).toBe(true);
    expect(manifest.icons.some((i) => i.src === '/icons/icon-maskable-512.png')).toBe(true);
    expect(indexHtml).toContain('/icons/apple-touch-icon.png');
    expect(indexHtml).toContain('/icons/icon-192.png');
    expect(indexHtml).toContain('/favicon.ico');

    [
      'public/icons/icon-192.png',
      'public/icons/cp-logo-nobg.png',
      'public/icons/icon-512.png',
      'public/icons/icon-maskable-192.png',
      'public/icons/icon-maskable-512.png',
      'public/icons/apple-touch-icon.png',
      'public/icons/favicon-32x32.png',
      'public/icons/favicon-16x16.png',
      'public/favicon.ico',
    ].forEach((rel) => {
      const fullPath = path.join(frontendRoot, rel);
      expect(fs.existsSync(fullPath)).toBe(true);
      expect(fs.statSync(fullPath).size).toBeGreaterThan(200);
    });
  });

  test('MarketingHeader navbar uses transparent larger no-bg logo and MarketingFooter displays CP logo image', () => {
    const { container } = render(
      <div>
        <MarketingHeader />
        <MarketingFooter />
      </div>
    );

    const headerLogo = container.querySelector('.sp-header .sp-brand-logo-icon img.sp-brand-logo-img');
    expect(headerLogo).toBeTruthy();
    expect(headerLogo.getAttribute('src')).toBe(DEFAULT_NAVBAR_LOGO);

    const headerCss = fs.readFileSync(
      path.join(frontendRoot, 'src/styles/marketing/header.css'),
      'utf8'
    );
    expect(headerCss).toMatch(/\.sp-brand-logo-icon\s*\{[^}]*width:\s*46px;/s);
    expect(headerCss).toMatch(/\.sp-brand-logo-icon\s*\{[^}]*height:\s*46px;/s);
    expect(headerCss).toMatch(/\.sp-brand-logo-icon\s*\{[^}]*background-color:\s*transparent;/s);
    expect(headerCss).toMatch(/\.sp-brand-logo-icon\s*\{[^}]*border:\s*none;/s);

    const footerLogo = container.querySelector('.sp-footer .sp-footer-brand-icon img.sp-footer-brand-logo-img');
    expect(footerLogo).toBeTruthy();
    expect(footerLogo.getAttribute('src')).toBe(DEFAULT_APP_LOGO);
  });

  test('Dashboard navbar defaults to CP logo when user has not uploaded a logo, and uses custom logo when uploaded', async () => {
    expect(getAppLogoUrl({})).toBe(DEFAULT_APP_LOGO);
    expect(getAppLogoUrl({ logo_url: 'https://cdn.example.com/custom.png' })).toBe(
      'https://cdn.example.com/custom.png'
    );

    // Dashboard navbar without tenant logo -> shows default app logo
    const dashRender = render(
      <Dashboard
        user={makeUser({ logo_url: '' })}
        token="test-token"
        onLogout={vi.fn()}
        onUserUpdate={vi.fn()}
      />
    );
    await screen.findByPlaceholderText(/Search products, suppliers, customers/i);
    const headerLogo = dashRender.container.querySelector('img.header-brand-logo');
    expect(headerLogo).toBeTruthy();
    expect(headerLogo.getAttribute('src')).toBe(DEFAULT_APP_LOGO);
    cleanup();

    // Dashboard navbar with custom tenant logo -> shows uploaded tenant logo
    const customDashRender = render(
      <Dashboard
        user={makeUser({ logo_url: 'https://cdn.example.com/acme-logo.png' })}
        token="test-token"
        onLogout={vi.fn()}
        onUserUpdate={vi.fn()}
      />
    );
    await screen.findByPlaceholderText(/Search products, suppliers, customers/i);
    const customHeaderLogo = customDashRender.container.querySelector('img.header-brand-logo');
    expect(customHeaderLogo).toBeTruthy();
    expect(customHeaderLogo.getAttribute('src')).toBe('https://cdn.example.com/acme-logo.png');
  }, 15000);

  test('Overview hero and SubscriptionExpiredScreen default to CP logo when no custom logo is uploaded', () => {
    const overviewRender = render(
      <OverviewTab
        user={makeUser({ logo_url: '' })}
        data={{
          products: [],
          sales: [],
          purchases: [],
          lowStock: [],
          stats: {
            totalProducts: 0,
            totalSales: 0,
            totalPurchases: 0,
            lowStockCount: 0,
          },
        }}
        loading={false}
        onNavigate={vi.fn()}
      />
    );
    expect(overviewRender.getByAltText('Acme Pharmacy Logo').getAttribute('src')).toBe(DEFAULT_APP_LOGO);
    cleanup();

    const expiredRender = render(
      <SubscriptionExpiredScreen
        user={makeUser({ subscription_status: 'expired', logo_url: '' })}
        onLogout={vi.fn()}
        onSubscriptionRestored={vi.fn()}
      />
    );
    expect(expiredRender.getByAltText('Acme Pharmacy logo').getAttribute('src')).toBe(DEFAULT_APP_LOGO);
  });

  test('default app logo NEVER appears on receipts, invoices, or quotations when tenant has no uploaded logo', () => {
    expect(getDocumentLogoUrl({})).toBe('');
    expect(getDocumentLogoUrl({ logo_url: '' })).toBe('');
    expect(getDocumentLogoUrl({ logo_url: DEFAULT_APP_LOGO })).toBe('');
    expect(getDocumentLogoUrl({ logo_url: 'https://cdn.example.com/custom.png' })).toBe(
      'https://cdn.example.com/custom.png'
    );

    const noLogoUser = makeUser({ logo_url: '' });
    const withLogoUser = makeUser({ logo_url: 'https://cdn.example.com/acme-logo.png' });

    const sampleSale = {
      id: 42,
      sale_date: '2026-12-04',
      created_at: '2026-12-04T12:00:00Z',
      payment_method: 'cash',
      total_amount: 10000,
      sale_items: [{ product_id: 1, quantity: 1, price: 10000, subtotal: 10000, product: { name: 'Tea' } }],
    };

    // 1. Receipt without uploaded logo -> NO logo img
    const receiptNoLogo = render(<SaleReceipt sale={sampleSale} user={noLogoUser} />);
    expect(receiptNoLogo.container.querySelectorAll('img')).toHaveLength(0);
    cleanup();

    // Receipt with uploaded logo -> renders custom logo
    const receiptWithLogo = render(<SaleReceipt sale={sampleSale} user={withLogoUser} />);
    const receiptImg = receiptWithLogo.container.querySelector('img');
    expect(receiptImg).toBeTruthy();
    expect(receiptImg.getAttribute('src')).toBe('https://cdn.example.com/acme-logo.png');
    cleanup();

    // 2. Invoice without uploaded logo -> NO logo img (never default app logo)
    const sampleInvoice = {
      id: 5,
      invoice_number: 'INV/25-26/0005',
      invoice_date: '2026-12-04',
      due_date: '2026-12-10',
      customer_name: 'Walk-in',
      total_amount: 10000,
      items: [{ name: 'Tea', quantity: 1, price: 10000, subtotal: 10000 }],
    };
    const invoiceNoLogo = render(
      <PrintableInvoiceModal invoice={sampleInvoice} user={noLogoUser} onClose={vi.fn()} />
    );
    expect(invoiceNoLogo.baseElement.querySelectorAll('img')).toHaveLength(0);
    cleanup();

    // Invoice with uploaded logo -> renders custom logo
    const invoiceWithLogo = render(
      <PrintableInvoiceModal invoice={sampleInvoice} user={withLogoUser} onClose={vi.fn()} />
    );
    const invoiceImg = invoiceWithLogo.baseElement.querySelector('img');
    expect(invoiceImg).toBeTruthy();
    expect(invoiceImg.getAttribute('src')).toBe('https://cdn.example.com/acme-logo.png');
    cleanup();

    // 3. Quotation without uploaded logo -> NO logo img (never default app logo)
    const sampleQuotation = {
      id: 9,
      quotation_number: 'QT/26-27/0009',
      quotation_date: '2026-12-04',
      valid_until: '2026-12-20',
      customer_name: 'Client A',
      total_amount: 10000,
      items: [{ name: 'Tea', quantity: 1, price: 10000, subtotal: 10000 }],
    };
    const quoteNoLogo = render(
      <PrintableQuotationModal quotation={sampleQuotation} user={noLogoUser} onClose={vi.fn()} />
    );
    expect(quoteNoLogo.baseElement.querySelectorAll('img')).toHaveLength(0);
    cleanup();

    // Quotation with uploaded logo -> renders custom logo
    const quoteWithLogo = render(
      <PrintableQuotationModal quotation={sampleQuotation} user={withLogoUser} onClose={vi.fn()} />
    );
    const quoteImg = quoteWithLogo.baseElement.querySelector('img');
    expect(quoteImg).toBeTruthy();
    expect(quoteImg.getAttribute('src')).toBe('https://cdn.example.com/acme-logo.png');
  });

  test('resolveMediaUrl normalizes /api/media, /storage, and localhost URLs for mobile and production', () => {
    const prodApi = 'https://api.catalogplus.ug';

    expect(resolveMediaUrl('/api/media/tenants/10/signature?v=abc123', prodApi)).toBe(
      'https://api.catalogplus.ug/api/media/tenants/10/signature?v=abc123'
    );
    expect(resolveMediaUrl('http://localhost:8000/storage/signatures/sig.png', prodApi)).toBe(
      'https://api.catalogplus.ug/api/media/public/signatures/sig.png'
    );
    expect(resolveMediaUrl('http://127.0.0.1:8000/api/media/tenants/10/logo?v=1', prodApi)).toBe(
      'https://api.catalogplus.ug/api/media/tenants/10/logo?v=1'
    );
    expect(resolveMediaUrl('data:image/png;base64,AAAA', prodApi)).toBe('data:image/png;base64,AAAA');
    expect(resolveMediaUrl('https://cdn.example.com/logo.png', prodApi)).toBe('https://cdn.example.com/logo.png');
  });

  test('uploaded or drawn signature and logo render on Receipts, Invoices, AND Quotations', () => {
    const brandedUser = makeUser({
      logo_url: '/api/media/tenants/10/logo?v=logo1',
      signature_url: '/api/media/tenants/10/signature?v=sig1',
    });
    const expectedLogo = getDocumentLogoUrl(brandedUser.tenant);
    const expectedSig = getDocumentSignatureUrl(brandedUser.tenant);

    expect(expectedLogo).toContain('/api/media/tenants/10/logo?v=logo1');
    expect(expectedSig).toContain('/api/media/tenants/10/signature?v=sig1');

    // 1. Receipt displays both logo and signature
    const receiptRender = render(
      <SaleReceipt
        sale={{
          id: 50,
          sale_date: '2026-12-14',
          created_at: '2026-12-14T10:00:00Z',
          payment_method: 'cash',
          total_amount: 50000,
          sale_items: [{ product_id: 1, quantity: 1, price: 50000, subtotal: 50000, product: { name: 'Headset' } }],
        }}
        user={brandedUser}
      />
    );
    expect(receiptRender.getByTestId('receipt-logo-img').getAttribute('src')).toBe(expectedLogo);
    expect(receiptRender.getByTestId('receipt-signature-img').getAttribute('src')).toBe(expectedSig);
    cleanup();

    // 2. Invoice displays both logo and signature
    const invoiceRender = render(
      <PrintableInvoiceModal
        invoice={{
          id: 12,
          invoice_number: 'INV/26-27/0012',
          invoice_date: '2026-12-14',
          due_date: '2026-12-20',
          customer_name: 'Jane',
          total_amount: 50000,
          items: [{ name: 'Headset', quantity: 1, price: 50000, subtotal: 50000 }],
        }}
        user={brandedUser}
        onClose={vi.fn()}
      />
    );
    expect(invoiceRender.getByTestId('invoice-logo-img').getAttribute('src')).toBe(expectedLogo);
    expect(invoiceRender.getByTestId('invoice-signature-img').getAttribute('src')).toBe(expectedSig);
    cleanup();

    // 3. Quotation displays both logo and signature
    const quotationRender = render(
      <PrintableQuotationModal
        quotation={{
          id: 19,
          quotation_number: 'QT/26-27/0019',
          quotation_date: '2026-12-14',
          valid_until: '2026-12-30',
          customer_name: 'Peter',
          total_amount: 50000,
          items: [{ description: 'Headset', quantity: 1, price: 50000, subtotal: 50000 }],
        }}
        user={brandedUser}
        onClose={vi.fn()}
      />
    );
    expect(quotationRender.getByTestId('quotation-logo-img').getAttribute('src')).toBe(expectedLogo);
    expect(quotationRender.getByTestId('quotation-signature-img').getAttribute('src')).toBe(expectedSig);
  });

  test('getProductImageUrl resolves API media routes and rewrites stale localhost/storage URLs, and ProductsTab displays the image in product details cards', () => {
    const prodApi = 'https://backend-production-2984.up.railway.app';

    expect(
      getProductImageUrl(
        { id: 77, image_url: 'https://backend-production-2984.up.railway.app/api/media/products/77?v=abc' },
        prodApi
      )
    ).toBe('https://backend-production-2984.up.railway.app/api/media/products/77?v=abc');

    expect(
      getProductImageUrl(
        { id: 77, image_url: 'http://localhost/storage/products/item77.jpg', image_path: 'products/item77.jpg' },
        prodApi
      )
    ).toBe('https://backend-production-2984.up.railway.app/api/media/public/products/item77.jpg');

    expect(
      getProductImageUrl(
        { id: 77, image_url: null, image_path: 'products/item77.jpg' },
        prodApi
      )
    ).toBe('https://backend-production-2984.up.railway.app/api/media/products/77');

    expect(getProductImageUrl({ id: 77, image_url: 'data:image/png;base64,AAA' }, prodApi)).toBe(
      'data:image/png;base64,AAA'
    );

    render(
      <ProductsTab
        products={[
          {
            id: 77,
            name: 'iPhone 15 Pro',
            sku: 'IP-001',
            stock: 5,
            reorder_level: 2,
            price: 3500000,
            image_path: 'products/iphone15.png',
            image_url: '/api/media/products/77?v=deadbeef01',
          },
        ]}
        categories={[]}
        suppliers={[]}
        loading={false}
        token="test-token"
        user={{ id: 1, tenant_id: 1 }}
        onAddProduct={vi.fn()}
        onProductDeleted={vi.fn()}
        onProductUpdated={vi.fn()}
        toast={{ success: vi.fn(), error: vi.fn() }}
      />
    );

    // DataTable renders both desktop table row and mobile product details card
    const thumbs = screen.getAllByTestId('product-thumbnail-img');
    expect(thumbs.length).toBeGreaterThanOrEqual(2);
    thumbs.forEach((img) => {
      expect(img.getAttribute('src')).toContain('/api/media/products/77?v=deadbeef01');
    });
  });
});
