import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import CategoriesTab from './Categories';
import SuppliersTab from './Suppliers';
import UsersTab from './Users';
import Settings from './Settings';
import { CustomInvoiceCreateModal, PrintableInvoiceModal } from './Invoices';

function expectFlat(el) {
  expect(el).toBeTruthy();
  expect(['0', '0px']).toContain(el.style.borderRadius);
}

describe('Flat corners across Categories, Suppliers, User Control, and 5-Card System Settings hub', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('Categories card Number of Products badge has flat corners', () => {
    render(
      <CategoriesTab
        categories={[{ id: 1, name: 'Phones', description: 'Mobile devices', created_at: '2026-12-01T10:00:00Z' }]}
        products={[{ id: 10, category_id: 1, name: 'iPhone 15', stock: 5, reorder_level: 2, price: 2500000 }]}
        loading={false}
        token="tok"
      />
    );

    const countBadge = screen.getByTestId('category-count-1');
    expect(countBadge.textContent).toBe('1 product');
    expectFlat(countBadge);
  });

  test('Suppliers search input has flat corners', () => {
    render(
      <SuppliersTab
        suppliers={[{ id: 1, name: 'Acme Distributors', contact: '0700111222', email: 'sales@acme.test', address: 'Kampala' }]}
        loading={false}
        token="tok"
        user={{ id: 1, tenant_id: 1 }}
        toast={{ success: vi.fn(), error: vi.fn() }}
      />
    );

    const searchInput = screen.getByTestId('suppliers-search-input');
    expectFlat(searchInput);
  });

  test('User Control search input, Status & Roles columns, and Roles table Type & Assigned To columns have flat corners', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('/users')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: [
              {
                id: 1,
                name: 'Sarah Owner',
                username: 'sarah',
                email: 'sarah@shop.test',
                is_active: true,
                roles: [{ id: 10, name: 'owner' }],
                created_at: '2026-12-01T10:00:00Z',
              },
              {
                id: 2,
                name: 'John Cashier',
                username: 'john',
                email: 'john@shop.test',
                is_active: false,
                roles: [{ id: 11, name: 'cashier' }],
                created_at: '2026-12-02T10:00:00Z',
              },
            ],
          }),
        };
      }
      if (urlStr.includes('/roles')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: [
              { id: 10, name: 'owner', is_default: true, description: 'Full access' },
              { id: 11, name: 'cashier', is_default: false, description: 'POS cashier' },
            ],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({ success: true, data: {} }),
      };
    });

    render(
      <UsersTab
        token="tok"
        user={{ id: 1, roles: [{ name: 'owner' }] }}
        toast={{ success: vi.fn(), error: vi.fn() }}
        canCreate={true}
        canEdit={true}
        canDelete={true}
        canViewRoles={true}
      />
    );

    const searchInput = await screen.findByTestId('users-search-input');
    expectFlat(searchInput);

    const statusBadges = screen.getAllByTestId('user-status-badge');
    expect(statusBadges).toHaveLength(2);
    statusBadges.forEach(expectFlat);

    const userRoleBadges = screen.getAllByTestId('user-role-badge');
    expect(userRoleBadges).toHaveLength(2);
    userRoleBadges.forEach(expectFlat);

    const roleTypeBadges = screen.getAllByTestId('role-type-badge');
    expect(roleTypeBadges).toHaveLength(2);
    roleTypeBadges.forEach(expectFlat);

    const roleAssignedBadges = screen.getAllByTestId('role-assigned-badge');
    expect(roleAssignedBadges).toHaveLength(2);
    roleAssignedBadges.forEach(expectFlat);
  });

  test('System Settings opens 6 flat-corner cards including Feedback right after Section Management and opens each section with Back navigation', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          id: 1,
          name: 'Catalog Plus Store',
          email: 'hello@catalogplus.test',
          phone: '+256 700 123 456',
          address: 'Kampala Road',
          tin: '1002345678',
          bank_name: 'Stanbic Bank',
          account_name: 'Catalog Plus Ltd',
          account_number: '9030011223344',
          mobile_money_number: '+256 772 000 111',
          mobile_money_name: 'Catalog Plus',
          subscription_plan: 'business',
          subscription_status: 'active',
          subscription_expires_at: '2099-01-01T00:00:00.000Z',
          enabled_modules: { pos: true, products: true, reports: true },
          receipt_color: 'rose',
        },
      }),
    });

    render(
      <Settings
        user={{
          id: 1,
          tenant_id: 1,
          name: 'Owner',
          roles: [{ name: 'owner' }],
          tenant: { id: 1, name: 'Catalog Plus Store', subscription_plan: 'business', subscription_status: 'active' },
        }}
        token="tok"
        toast={{ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }}
        isOwner={true}
      />
    );

    const hubGrid = await screen.findByTestId('settings-hub-grid');
    expect(hubGrid.children).toHaveLength(6);

    const brandingCard = screen.getByTestId('settings-card-branding');
    const contactsCard = screen.getByTestId('settings-card-contacts');
    const invoicingCard = screen.getByTestId('settings-card-invoicing');
    const subscriptionCard = screen.getByTestId('settings-card-subscription');
    const sectionsCard = screen.getByTestId('settings-card-sections');
    const feedbackCard = screen.getByTestId('settings-card-feedback');

    [brandingCard, contactsCard, invoicingCard, subscriptionCard, sectionsCard, feedbackCard].forEach(expectFlat);

    // Feedback must appear directly after Section Management
    const hubChildren = Array.from(hubGrid.children);
    expect(hubChildren.indexOf(feedbackCard)).toBe(hubChildren.indexOf(sectionsCard) + 1);

    expect(within(brandingCard).getByText('Business Profile & Branding')).toBeInTheDocument();
    expect(within(contactsCard).getByText('Contact & Location')).toBeInTheDocument();
    expect(within(invoicingCard).getByText('Invoicing, Tax & Remittances')).toBeInTheDocument();
    expect(within(subscriptionCard).getByText('Subscription & Billing')).toBeInTheDocument();
    expect(within(sectionsCard).getByText('Section Management')).toBeInTheDocument();
    expect(within(feedbackCard).getByText('Feedback')).toBeInTheDocument();
    expect(screen.queryByText(/Module Management/i)).not.toBeInTheDocument();

    // Open Section Management card
    fireEvent.click(sectionsCard);
    expect(screen.queryByTestId('settings-hub-grid')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Enable All Sections/i })).toBeInTheDocument();
    expect(screen.getByText('Essential Core Sections (Always Active)')).toBeInTheDocument();

    // Navigate back to 5-card hub
    fireEvent.click(screen.getByTestId('settings-back-to-hub'));
    await waitFor(() => {
      expect(screen.getByTestId('settings-hub-grid')).toBeInTheDocument();
    });

    // Open Contact & Location card and verify only contacts/location details render and footer note is removed
    fireEvent.click(screen.getByTestId('settings-card-contacts'));
    expect(screen.getByText('Contacts & Phone Lines')).toBeInTheDocument();
    expect(screen.getByText('Location & Website')).toBeInTheDocument();
    expect(screen.queryByText('Official Digital Signature')).not.toBeInTheDocument();
    expect(
      screen.queryByText(/All business updates reflect across dashboard headers, receipts, and invoices\./i)
    ).not.toBeInTheDocument();

    // Back -> Open Invoicing, Tax & Remittances card
    fireEvent.click(screen.getByTestId('settings-back-to-hub'));
    fireEvent.click(screen.getByTestId('settings-card-invoicing'));
    expect(screen.getByText('Invoicing, Tax & Payment Remittances')).toBeInTheDocument();
    expect(screen.getByText('Stanbic Bank')).toBeInTheDocument();
  });

  test('Settings branding enforces 2MB logo limit, flat Choose Logo Image button, and auto-captures drawn signature on Save', async () => {
    const savedBodies = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opts) => {
      if (opts?.method === 'POST' && String(url).includes('/settings/business')) {
        const parsed = JSON.parse(opts.body);
        savedBodies.push(parsed);
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: {
              id: 1,
              name: parsed.name,
              signature_url: '/api/media/tenants/1/signature?v=drawn1',
              logo_url: '/api/media/tenants/1/logo?v=logo1',
              receipt_color: 'rose',
            },
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          success: true,
          data: {
            id: 1,
            name: 'Catalog Plus Store',
            email: 'hello@catalogplus.test',
            phone: '+256 700 123 456',
            receipt_color: 'rose',
          },
        }),
      };
    });

    const mockCtx = {
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      clearRect: vi.fn(),
    };
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const origToDataURL = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.getContext = vi.fn(() => mockCtx);
    HTMLCanvasElement.prototype.toDataURL = vi.fn(() => 'data:image/png;base64,DRAWN_SIG_DATA');

    const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };
    const onBusinessInfoUpdate = vi.fn();

    try {
      render(
        <Settings
          user={{
            id: 1,
            tenant_id: 1,
            name: 'Owner',
            roles: [{ name: 'owner' }],
            tenant: { id: 1, name: 'Catalog Plus Store' },
          }}
          token="tok"
          toast={toast}
          isOwner={true}
          onBusinessInfoUpdate={onBusinessInfoUpdate}
        />
      );

      fireEvent.click(await screen.findByTestId('settings-card-branding'));
      fireEvent.click(screen.getByRole('button', { name: /Edit Information/i }));

      // Flat corners on Choose Logo Image button
      const chooseLogoBtn = screen.getByTestId('choose-logo-btn');
      expectFlat(chooseLogoBtn);

      // Reject > 2MB logo file
      const logoInput = screen.getByTestId('choose-logo-input');
      const oversizedFile = new File([new Uint8Array(2 * 1024 * 1024 + 50)], 'huge.png', { type: 'image/png' });
      fireEvent.change(logoInput, { target: { files: [oversizedFile] } });

      expect(screen.getByTestId('logo-size-error')).toHaveTextContent(/must not exceed 2MB/i);
      expect(toast.error).toHaveBeenCalled();

      // Switch to Draw on Screen, draw a stroke, and click Save Changes directly (without clicking Apply Signature)
      fireEvent.click(screen.getByRole('button', { name: /Draw on Screen/i }));
      const canvas = document.querySelector('canvas');
      expect(canvas).toBeTruthy();
      fireEvent.mouseDown(canvas, { clientX: 20, clientY: 30 });
      fireEvent.mouseMove(canvas, { clientX: 90, clientY: 60 });
      fireEvent.mouseUp(canvas);

      fireEvent.click(screen.getAllByRole('button', { name: /Save Changes/i })[0]);

      await waitFor(() => {
        expect(savedBodies).toHaveLength(1);
      });
      expect(savedBodies[0].signature).toBe('data:image/png;base64,DRAWN_SIG_DATA');
      expect(onBusinessInfoUpdate).toHaveBeenCalled();
    } finally {
      HTMLCanvasElement.prototype.getContext = origGetContext;
      HTMLCanvasElement.prototype.toDataURL = origToDataURL;
    }
  });

  test('CustomInvoiceCreateModal autofills Invoicing, Tax & Remittances from Settings, allows editing, and displays on PrintableInvoiceModal', async () => {
    const submittedPayloads = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opts) => {
      const urlStr = String(url);
      if (urlStr.includes('/settings/business')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: {
              tin: '1009998887',
              payment_terms: 'Net 14 Days',
              bank_name: 'Stanbic Bank',
              account_name: 'Catalog Plus Ltd',
              account_number: '9030012345678',
              mobile_money_number: '+256 772 111 222',
              mobile_money_name: 'Catalog Plus',
              invoice_notes: 'Thank you for shopping with us.',
            },
          }),
        };
      }
      if (urlStr.includes('/products')) {
        return { ok: true, json: async () => ({ success: true, data: [] }) };
      }
      if (urlStr.includes('/invoices') && opts?.method === 'POST') {
        const body = JSON.parse(opts.body);
        submittedPayloads.push(body);
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: {
              id: 77,
              invoice_number: 'INV/26-27/0077',
              total_amount: 100000,
              ...body,
            },
          }),
        };
      }
      return { ok: true, json: async () => ({ success: true, data: [] }) };
    });

    const user = {
      id: 1,
      tenant_id: 5,
      name: 'Owner',
      tenant: {
        id: 5,
        name: 'Catalog Plus Store',
        tin: '1009998887',
        payment_terms: 'Net 14 Days',
        bank_name: 'Stanbic Bank',
        account_name: 'Catalog Plus Ltd',
        account_number: '9030012345678',
        mobile_money_number: '+256 772 111 222',
        mobile_money_name: 'Catalog Plus',
        invoice_notes: 'Thank you for shopping with us.',
      },
    };

    const onCreated = vi.fn();
    render(
      <CustomInvoiceCreateModal
        user={user}
        customers={[]}
        token="tok"
        onClose={vi.fn()}
        onCreated={onCreated}
      />
    );

    // Verify all Invoicing, Tax & Remittances fields are autofilled
    expect(screen.getByTestId('invoice-input-tin')).toHaveValue('1009998887');
    expect(screen.getByTestId('invoice-input-payment-terms')).toHaveValue('Net 14 Days');
    expect(screen.getByTestId('invoice-input-bank-name')).toHaveValue('Stanbic Bank');
    expect(screen.getByTestId('invoice-input-account-name')).toHaveValue('Catalog Plus Ltd');
    expect(screen.getByTestId('invoice-input-account-number')).toHaveValue('9030012345678');
    expect(screen.getByTestId('invoice-input-momo-number')).toHaveValue('+256 772 111 222');
    expect(screen.getByTestId('invoice-input-momo-name')).toHaveValue('Catalog Plus');
    expect(screen.getByTestId('invoice-input-notes')).toHaveValue('Thank you for shopping with us.');

    // User edits autofilled values for this invoice
    fireEvent.change(screen.getByTestId('invoice-input-tin'), { target: { value: '1005554443' } });
    fireEvent.change(screen.getByTestId('invoice-input-payment-terms'), { target: { value: 'Due in 7 Days' } });
    fireEvent.change(screen.getByTestId('invoice-input-bank-name'), { target: { value: 'ABSA Bank Uganda' } });
    fireEvent.change(screen.getByTestId('invoice-input-account-number'), { target: { value: '6008040719' } });
    fireEvent.change(screen.getByTestId('invoice-input-notes'), { target: { value: 'Use INV ref on transfer' } });

    // Fill required customer, item, and paid amount
    fireEvent.change(screen.getByPlaceholderText(/Jane Nakato/i), { target: { value: 'Alice Kato' } });
    fireEvent.change(screen.getByPlaceholderText(/Item description/i), { target: { value: 'USB Hub' } });
    fireEvent.change(screen.getByPlaceholderText(/Unit Price/i), { target: { value: '100000' } });
    const statusSelect = screen.getByDisplayValue(/Paid - Invoice has been fully paid/i);
    fireEvent.change(statusSelect, { target: { value: 'paid' } });

    fireEvent.click(screen.getByRole('button', { name: /Generate Invoice/i }));

    await waitFor(() => {
      expect(submittedPayloads).toHaveLength(1);
    });

    expect(submittedPayloads[0]).toMatchObject({
      tin: '1005554443',
      payment_terms: 'Due in 7 Days',
      bank_name: 'ABSA Bank Uganda',
      account_name: 'Catalog Plus Ltd',
      account_number: '6008040719',
      mobile_money_number: '+256 772 111 222',
      mobile_money_name: 'Catalog Plus',
      notes: 'Use INV ref on transfer',
    });

    // Verify PrintableInvoiceModal displays the saved remittance details and TIN
    const savedInvoice = onCreated.mock.calls[0][0];
    render(<PrintableInvoiceModal invoice={savedInvoice} user={user} onClose={vi.fn()} />);

    expect(screen.getByTestId('invoice-tin-line')).toHaveTextContent('TIN: 1005554443');
    const remittanceBox = screen.getByTestId('invoice-remittance-details');
    expect(remittanceBox).toHaveTextContent('Due in 7 Days');
    expect(remittanceBox).toHaveTextContent('ABSA Bank Uganda');
    expect(remittanceBox).toHaveTextContent('6008040719');
    expect(remittanceBox).toHaveTextContent('+256 772 111 222');
    expect(remittanceBox).toHaveTextContent('Use INV ref on transfer');
  });

  test('Settings Branding edit, Contact & Location view/edit, Invoicing view/edit, and Section Management render mobile-responsive structures and CSS rules', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          id: 1,
          name: 'Catalog Plus Store',
          tagline: 'Reliable retail partner',
          email: 'contact@catalogplus.ug',
          phone: '+256 700 123 456',
          contacts: [
            { type: 'whatsapp', number: '+256 772 555 888' },
            { type: 'office', number: '+256 414 222 111' },
          ],
          address: 'Shop 311, Level 3, Kooki Tower, Kampala',
          website: 'https://catalogplus.ug',
          tin: '1002345678',
          payment_terms: 'Net 14 Days',
          bank_name: 'Stanbic Bank',
          account_name: 'Catalog Plus Ltd',
          account_number: '9030011223344',
          mobile_money_number: '+256 772 000 111',
          mobile_money_name: 'Catalog Plus',
          invoice_notes: 'Quote invoice number when paying.',
          subscription_plan: 'business',
          subscription_status: 'active',
          subscription_expires_at: '2099-01-01T00:00:00.000Z',
          enabled_modules: { pos: true, products: true, reports: true },
          receipt_color: 'rose',
        },
      }),
    });

    const { container } = render(
      <Settings
        user={{
          id: 1,
          tenant_id: 1,
          name: 'Owner',
          roles: [{ name: 'owner' }],
          tenant: { id: 1, name: 'Catalog Plus Store', subscription_plan: 'business', subscription_status: 'active' },
        }}
        token="tok"
        toast={{ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }}
        isOwner={true}
      />
    );

    // 1. Business Profile & Branding -> Edit Information responsive classes
    fireEvent.click(await screen.findByTestId('settings-card-branding'));
    fireEvent.click(screen.getByRole('button', { name: /Edit Information/i }));

    const brandingEdit = screen.getByTestId('settings-branding-edit');
    expect(brandingEdit.querySelector('.settings-grid-2')).toBeTruthy();
    expect(brandingEdit.querySelector('.settings-asset-row')).toBeTruthy();
    expect(brandingEdit.querySelector('.settings-sig-mode-tabs')).toBeTruthy();
    expect(brandingEdit.querySelector('.settings-sig-upload-box')).toBeTruthy();
    expect(brandingEdit.querySelector('.settings-theme-grid')).toBeTruthy();
    expect(container.querySelector('.settings-detail-actions-pair')).toBeTruthy();
    expect(container.querySelector('.settings-form-bottom-bar')).toBeTruthy();

    // Inputs are full-width border-box to avoid horizontal clipping on narrow phones
    const bizNameInput = screen.getByLabelText(/Business Name/i);
    expect(bizNameInput.style.width).toBe('100%');
    expect(bizNameInput.style.boxSizing).toBe('border-box');

    // 2. Contact & Location -> Upgraded View design + Edit Information responsive contact rows
    fireEvent.click(screen.getByTestId('settings-back-to-hub'));
    fireEvent.click(screen.getByTestId('settings-card-contacts'));

    const contactSummary = screen.getByTestId('settings-contact-summary');
    expect(contactSummary).toHaveTextContent('+256 700 123 456');
    expect(contactSummary).toHaveTextContent('contact@catalogplus.ug');
    expect(contactSummary).toHaveTextContent('2 Extra Lines');
    const contactsView = screen.getByTestId('settings-contacts-view');
    expect(contactsView.querySelector('.settings-view-grid')).toBeTruthy();
    expect(contactsView.querySelector('.settings-address-box')).toHaveTextContent('Kooki Tower');
    expect(contactsView.querySelector('.settings-website-pill')).toHaveTextContent('https://catalogplus.ug');

    fireEvent.click(screen.getByRole('button', { name: /Edit Information/i }));
    const contactsEdit = screen.getByTestId('settings-contacts-edit');
    expect(contactsEdit.querySelector('.settings-subhead-row')).toBeTruthy();
    expect(screen.getByTestId('settings-contact-row-0')).toHaveClass('settings-contact-row');
    expect(screen.getByTestId('settings-contact-row-1')).toHaveClass('settings-contact-row');
    fireEvent.click(screen.getByRole('button', { name: /Add Contact/i }));
    expect(screen.getByTestId('settings-contact-row-2')).toHaveClass('settings-contact-row');

    // 3. Invoicing, Tax & Remittances -> View + Edit responsive subboxes & grids
    fireEvent.click(screen.getByTestId('settings-back-to-hub'));
    fireEvent.click(screen.getByTestId('settings-card-invoicing'));

    const invoicingView = screen.getByTestId('settings-invoicing-view');
    expect(invoicingView.querySelector('.settings-grid-3')).toBeTruthy();
    expect(invoicingView.querySelectorAll('.settings-remittance-card')).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: /Edit Information/i }));
    const invoicingEdit = screen.getByTestId('settings-invoicing-edit');
    expect(invoicingEdit.querySelector('.settings-grid-2')).toBeTruthy();
    expect(invoicingEdit.querySelector('.settings-grid-3')).toBeTruthy();
    expect(invoicingEdit.querySelectorAll('.settings-edit-subbox')).toHaveLength(2);

    // 4. Section Management -> Responsive header, grid, card top/footer, and core box
    fireEvent.click(screen.getByTestId('settings-back-to-hub'));
    fireEvent.click(screen.getByTestId('settings-card-sections'));

    const sectionsWrap = screen.getByTestId('settings-section-management');
    expect(sectionsWrap.querySelector('.settings-modules-header-row')).toBeTruthy();
    expect(screen.getByTestId('settings-modules-grid')).toHaveClass('settings-modules-grid');
    expect(sectionsWrap.querySelectorAll('.settings-module-card').length).toBeGreaterThan(0);
    expect(sectionsWrap.querySelector('.settings-module-card-footer')).toBeTruthy();
    expect(sectionsWrap.querySelector('.settings-core-box')).toBeTruthy();

    // 5. Subscription & Billing -> Mobile-responsive layout, flat corners, and plan cards
    fireEvent.click(screen.getByTestId('settings-back-to-hub'));
    fireEvent.click(screen.getByTestId('settings-card-subscription'));

    const subView = screen.getByTestId('settings-subscription-view');
    expect(subView.querySelector('.settings-sub-header-top')).toBeTruthy();
    expect(subView.querySelector('.settings-sub-title-block')).toBeTruthy();
    expect(subView.querySelector('.settings-sub-status-row')).toBeTruthy();
    expect(subView.querySelector('.settings-sub-cycle-bar')).toBeTruthy();
    expect(screen.getByTestId('settings-billing-cycle-toggle')).toHaveClass('settings-sub-cycle-toggle');
    expect(screen.getByTestId('settings-sub-plans-grid')).toHaveClass('settings-sub-plans-grid');

    expectFlat(screen.getByTestId('settings-current-tier-badge'));
    expectFlat(screen.getByTestId('settings-remaining-days'));
    expectFlat(screen.getByTestId('settings-plan-card-business'));
    expectFlat(screen.getByTestId('settings-plan-card-business_plus'));
    expectFlat(screen.getByTestId('settings-plan-card-business_max'));

    const cycleButtons = screen.getByTestId('settings-billing-cycle-toggle').querySelectorAll('button');
    expect(cycleButtons).toHaveLength(2);
    cycleButtons.forEach((btn) => expectFlat(btn));
    expect(cycleButtons[1].textContent).toContain('Save 16%');
    expect(subView).toHaveTextContent('UGX 30,000');
    expect(subView).toHaveTextContent('UGX 50,000');
    expect(subView).toHaveTextContent('UGX 100,000');
    fireEvent.click(cycleButtons[1]);
    expect(subView).toHaveTextContent('/ year');
    expect(subView).toHaveTextContent('UGX 300,000');
    expect(subView).toHaveTextContent('UGX 500,000');
    expect(subView).toHaveTextContent('UGX 1,000,000');

    // 6. Verify mobile responsive media query rules exist in index.css
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const cssText = fs.readFileSync(path.resolve(currentDir, '../index.css'), 'utf8');
    expect(cssText).toMatch(/@media\s*\(max-width:\s*640px\)/);
    expect(cssText).toContain('.settings-contact-row');
    expect(cssText).toContain('.settings-modules-grid');
    expect(cssText).toContain('.settings-detail-actions-pair');
    expect(cssText).toContain('.settings-form-bottom-actions');
    expect(cssText).toContain('.settings-sig-mode-tabs');
    expect(cssText).toContain('.settings-sub-plans-grid');
    expect(cssText).toContain('.settings-sub-title-block');
    expect(cssText).toContain('.settings-sub-cycle-toggle');
    expect(cssText).toMatch(/\.settings-sub-plans-grid\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*!important;/);
  });

  test('Section Management supports disabling multiple selected modules at once, Disable All Sections, and rapid sequential toggles without overwriting', async () => {
    const savedModulePayloads = [];
    const onBusinessInfoUpdate = vi.fn();
    const initialModules = {
      pos: true,
      products: true,
      categories: true,
      suppliers: true,
      customers: true,
      sales: true,
      invoices: true,
      quotations: true,
      purchases: true,
      'stock-movements': true,
      reports: true,
      ai: true,
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opts) => {
      if (opts?.method === 'POST' && String(url).includes('/settings/modules')) {
        const parsed = JSON.parse(opts.body);
        savedModulePayloads.push(parsed.enabled_modules);
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: { enabled_modules: parsed.enabled_modules },
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          success: true,
          data: {
            id: 1,
            name: 'Catalog Plus Store',
            email: 'hello@catalogplus.test',
            subscription_plan: 'business_max',
            subscription_status: 'active',
            subscription_expires_at: '2099-01-01T00:00:00.000Z',
            enabled_modules: { ...initialModules },
          },
        }),
      };
    });

    render(
      <Settings
        user={{
          id: 1,
          tenant_id: 1,
          name: 'Owner',
          roles: [{ name: 'owner' }],
          tenant: {
            id: 1,
            name: 'Catalog Plus Store',
            subscription_plan: 'business_max',
            subscription_status: 'active',
            enabled_modules: { ...initialModules },
          },
        }}
        token="tok"
        toast={{ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }}
        onBusinessInfoUpdate={onBusinessInfoUpdate}
        isOwner={true}
      />
    );

    // Open Section Management
    const sectionsCard = await screen.findByTestId('settings-card-sections');
    fireEvent.click(sectionsCard);

    expect(screen.getByText('12 of 12 Active')).toBeInTheDocument();

    // 1. Select 3 modules (POS, Products, Reports) and disable all 3 in ONE batch request
    fireEvent.click(screen.getByTestId('select-module-pos'));
    fireEvent.click(screen.getByTestId('select-module-products'));
    fireEvent.click(screen.getByTestId('select-module-reports'));

    const bulkBar = screen.getByTestId('settings-modules-bulk-bar');
    expect(bulkBar).toHaveTextContent('3 sections selected');
    expectFlat(bulkBar);

    const disableSelectedBtn = screen.getByTestId('settings-disable-selected-modules');
    expect(disableSelectedBtn).toHaveTextContent('Disable Selected (3)');
    expectFlat(disableSelectedBtn);
    fireEvent.click(disableSelectedBtn);

    await waitFor(() => {
      expect(savedModulePayloads).toHaveLength(1);
    });
    expect(savedModulePayloads[0]).toMatchObject({
      pos: false,
      products: false,
      reports: false,
      sales: true,
      categories: true,
    });
    expect(screen.getByText('9 of 12 Active')).toBeInTheDocument();
    expect(screen.queryByTestId('settings-modules-bulk-bar')).not.toBeInTheDocument();

    // 2. Select 2 disabled modules and re-enable them together in ONE request
    fireEvent.click(screen.getByTestId('select-module-pos'));
    fireEvent.click(screen.getByTestId('select-module-products'));
    const enableSelectedBtn = screen.getByTestId('settings-enable-selected-modules');
    expect(enableSelectedBtn).toHaveTextContent('Enable Selected (2)');
    fireEvent.click(enableSelectedBtn);

    await waitFor(() => {
      expect(savedModulePayloads).toHaveLength(2);
    });
    expect(savedModulePayloads[1]).toMatchObject({
      pos: true,
      products: true,
      reports: false,
    });
    expect(screen.getByText('11 of 12 Active')).toBeInTheDocument();

    // 3. Rapidly toggle 2 individual switches back-to-back without stale-state overwrite
    fireEvent.click(screen.getByRole('button', { name: 'Toggle Sales Logs & History' }));
    fireEvent.click(screen.getByRole('button', { name: 'Toggle Purchases & Restocking' }));

    await waitFor(() => {
      expect(savedModulePayloads).toHaveLength(4);
    });
    expect(savedModulePayloads[3]).toMatchObject({
      sales: false,
      purchases: false,
      reports: false,
    });
    expect(screen.getByText('9 of 12 Active')).toBeInTheDocument();

    // 4. Disable All Sections in ONE click (0 of 12 active)
    const disableAllBtn = screen.getByTestId('settings-disable-all-modules');
    expectFlat(disableAllBtn);
    fireEvent.click(disableAllBtn);

    await waitFor(() => {
      expect(savedModulePayloads).toHaveLength(5);
    });
    Object.keys(initialModules).forEach((modId) => {
      expect(savedModulePayloads[4][modId]).toBe(false);
    });
    expect(screen.getByText('0 of 12 Active')).toBeInTheDocument();
  });

  test('System Settings Feedback section lets owners send stars & comments without exposing sent reviews back to tenants, and is hidden from non-owners', async () => {
    const submittedPayloads = [];
    const feedbackGetRequests = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opts = {}) => {
      const urlStr = String(url);
      const method = (opts.method || 'GET').toUpperCase();

      if (urlStr.includes('/settings/feedback')) {
        if (method === 'GET') {
          feedbackGetRequests.push(urlStr);
          return { ok: false, status: 405, json: async () => ({ success: false }) };
        }
        if (method === 'POST') {
          const body = JSON.parse(opts.body);
          submittedPayloads.push(body);
          return {
            ok: true,
            json: async () => ({
              success: true,
              message: 'Thank you! Your feedback has been sent to our team for review.',
              data: { id: 101, submitted: true },
            }),
          };
        }
      }

      return {
        ok: true,
        json: async () => ({
          success: true,
          data: {
            id: 1,
            name: 'Catalog Plus Store',
            email: 'owner@catalogplus.test',
            subscription_plan: 'business',
            subscription_status: 'active',
            subscription_expires_at: '2099-01-01T00:00:00.000Z',
            enabled_modules: { pos: true, products: true },
          },
        }),
      };
    });

    const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };
    const { unmount } = render(
      <Settings
        user={{
          id: 1,
          tenant_id: 1,
          name: 'Sarah Owner',
          roles: [{ name: 'owner' }],
          tenant: { id: 1, name: 'Catalog Plus Store', subscription_plan: 'business', subscription_status: 'active' },
        }}
        token="tok"
        toast={toast}
        isOwner={true}
      />
    );

    const feedbackCard = await screen.findByTestId('settings-card-feedback');
    expectFlat(feedbackCard);
    fireEvent.click(feedbackCard);

    await screen.findByTestId('settings-feedback-section');

    // Tenants must never fetch or see a list of sent reviews in the tenant app
    expect(feedbackGetRequests).toHaveLength(0);
    expect(screen.queryByTestId('settings-feedback-list')).not.toBeInTheDocument();
    expect(screen.queryByText(/Your Submitted Feedback/i)).not.toBeInTheDocument();

    // Validation requires selecting a star rating first
    fireEvent.click(screen.getByTestId('feedback-submit-btn'));
    expect(screen.getByTestId('feedback-form-error')).toHaveTextContent(/select a star rating/i);

    // Select 5 stars, pick topic, write comment, and submit
    const star5 = screen.getByTestId('feedback-star-5');
    expectFlat(star5);
    fireEvent.click(star5);
    expect(screen.getByTestId('feedback-rating-label')).toHaveTextContent('5 / 5 — Excellent');

    fireEvent.change(screen.getByTestId('feedback-category-select'), { target: { value: 'feature_request' } });
    fireEvent.change(screen.getByTestId('feedback-comment-input'), {
      target: { value: 'Excellent POS workflow and crystal clear reports!' },
    });
    fireEvent.click(screen.getByTestId('feedback-submit-btn'));

    await waitFor(() => {
      expect(submittedPayloads).toHaveLength(1);
    });
    expect(submittedPayloads[0]).toEqual({
      rating: 5,
      category: 'feature_request',
      comment: 'Excellent POS workflow and crystal clear reports!',
    });

    // Confirmation displays and form clears, while the sent review itself is NOT rendered to the tenant
    expect(await screen.findByTestId('feedback-submitted-confirmation')).toHaveTextContent(
      /Thank you! Your feedback has been sent to our team for review\./i
    );
    expect(screen.getByTestId('feedback-comment-input')).toHaveValue('');
    expect(screen.queryByText('Excellent POS workflow and crystal clear reports!')).not.toBeInTheDocument();
    expect(screen.queryByTestId('settings-feedback-list')).not.toBeInTheDocument();

    // Non-owner should NOT see the Feedback card in System Settings hub
    unmount();
    render(
      <Settings
        user={{
          id: 2,
          tenant_id: 1,
          name: 'John Cashier',
          roles: [{ name: 'cashier' }],
          tenant: { id: 1, name: 'Catalog Plus Store', subscription_plan: 'business', subscription_status: 'active' },
        }}
        token="tok"
        toast={toast}
        isOwner={false}
      />
    );

    const staffHub = await screen.findByTestId('settings-hub-grid');
    expect(staffHub.children).toHaveLength(4);
    expect(screen.queryByTestId('settings-card-feedback')).not.toBeInTheDocument();
  });
});
