import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import QuotationsTab, { QuotationCreateModal } from './Quotations';

const sampleCustomers = [
  { id: 10, name: 'Acme Uganda Ltd', phone: '0772 111222', email: 'procurement@acme.ug', address: 'Plot 8 Jinja Road' },
  { id: 11, name: 'Grace Namono', phone: '0701 445566', email: 'grace@example.com', address: 'Kololo, Kampala' },
];

const sampleProducts = [
  { id: 50, name: 'Office Executive Chair', stock: 12, price: 250000 },
  { id: 51, name: 'Wooden Reception Desk', stock: 4, price: 800000 },
];

describe('Enhanced Create New Quotation Modal UI & UX', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] }),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('opens upgraded quotation modal from QuotationsTab with icon-adorned input shells and inline validation', async () => {
    render(
      <QuotationsTab
        user={{ name: 'Owner', tenant: { name: 'Demo Biz' } }}
        customers={sampleCustomers}
        products={sampleProducts}
        token="test-token"
        canCreate={true}
      />
    );

    const createBtn = await screen.findByRole('button', { name: /\+ Create Quotation/i });
    fireEvent.click(createBtn);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass('qt-create-modal');
    expect(dialog.querySelector('.qt-stepper')).toBeInTheDocument();
    expect(dialog.querySelectorAll('.qt-input-shell').length).toBeGreaterThanOrEqual(5);

    // Clicking Next without customer name shows inline validation error & error shell class
    fireEvent.click(screen.getByRole('button', { name: /Next: Quote Items/i }));
    expect(screen.getByText(/Customer or business name is required/i)).toBeInTheDocument();
    expect(dialog.querySelector('.qt-input-shell.has-error')).toBeInTheDocument();
  });

  test('walks through all 3 steps with autofill, qty stepper, duplicate, 10% discount, +18% VAT, +30d validity, status card, and submits payload', async () => {
    let submittedPayload = null;
    globalThis.fetch = vi.fn().mockImplementation((url, options = {}) => {
      if (options.method === 'POST' && String(url).includes('/quotations')) {
        submittedPayload = JSON.parse(options.body);
        return Promise.resolve({
          ok: true,
          json: async () => ({ data: { id: 99, quotation_number: 'QT/26/0099', ...submittedPayload } }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ data: [] }) });
    });

    const onSaved = vi.fn();
    const onClose = vi.fn();

    render(
      <QuotationCreateModal
        customers={sampleCustomers}
        products={sampleProducts}
        token="test-token"
        onSaved={onSaved}
        onClose={onClose}
      />
    );

    // Step 1: Select registered customer -> autofills contact fields and shows preview chip
    fireEvent.change(screen.getByLabelText(/Choose Registered Customer/i), {
      target: { value: '10' },
    });
    expect(screen.getByLabelText(/Customer \/ Business Name/i)).toHaveValue('Acme Uganda Ltd');
    expect(screen.getByLabelText(/Phone Number/i)).toHaveValue('0772 111222');
    expect(screen.getByLabelText(/Email Address/i)).toHaveValue('procurement@acme.ug');
    expect(screen.getByLabelText(/Delivery \/ Physical Address/i)).toHaveValue('Plot 8 Jinja Road');

    fireEvent.click(screen.getByRole('button', { name: /Next: Quote Items/i }));

    // Step 2: Pick inventory product -> autofills description, price & shows Stock badge
    fireEvent.change(screen.getByLabelText(/Pick product for item 1/i), {
      target: { value: '50' },
    });
    expect(screen.getByText(/^Stock: 12$/)).toBeInTheDocument();

    // Increment quantity via + stepper: 1 -> 2 (subtotal: 500,000)
    fireEvent.click(screen.getByRole('button', { name: /Increase quantity for item 1/i }));
    expect(screen.getByLabelText(/^Quantity for item 1$/i)).toHaveValue('2');

    // Duplicate item -> now 2 line items (total subtotal: 1,000,000)
    fireEvent.click(screen.getByRole('button', { name: /Duplicate/i }));
    expect(screen.getByText(/Add Another Line Item \(2 items\)/i)).toBeInTheDocument();

    // Apply 10% discount (100,000) and +18% VAT on taxable base 900,000 (162,000) -> Grand Total 1,062,000
    fireEvent.click(screen.getByRole('button', { name: '10%' }));
    expect(screen.getByLabelText(/^Discount$/i)).toHaveValue('100,000');

    fireEvent.click(screen.getByRole('button', { name: '+18% VAT' }));
    expect(screen.getByLabelText(/Tax \/ VAT/i)).toHaveValue('162,000');

    fireEvent.click(screen.getByRole('button', { name: /Next: Dates & Terms/i }));

    // Step 3: Set issue date, click +30d validity preset, select Accepted status card
    fireEvent.change(screen.getByLabelText(/Quotation Date Issued/i), {
      target: { value: '2026-05-01' },
    });
    fireEvent.click(screen.getByRole('button', { name: '+30d' }));
    expect(screen.getByLabelText(/Valid Until/i)).toHaveValue('2026-05-31');
    expect(screen.getByText(/Valid for 30 days/i)).toBeInTheDocument();
    expect(screen.getByText(/Valid: 01\/05\/26 to 31\/05\/26/i)).toBeInTheDocument();

    const acceptedCard = screen.getByRole('radio', { name: /Accepted/i });
    fireEvent.click(acceptedCard);
    expect(acceptedCard).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(screen.getByRole('button', { name: /Save & Generate Quotation/i }));

    await waitFor(() => expect(submittedPayload).not.toBeNull());
    expect(submittedPayload.customer_id).toBe(10);
    expect(submittedPayload.customer_name).toBe('Acme Uganda Ltd');
    expect(submittedPayload.status).toBe('accepted');
    expect(submittedPayload.quotation_date).toBe('2026-05-01');
    expect(submittedPayload.valid_until).toBe('2026-05-31');
    expect(submittedPayload.discount_amount).toBe(100000);
    expect(submittedPayload.tax_amount).toBe(162000);
    expect(submittedPayload.items).toHaveLength(2);
    expect(submittedPayload.items[0].quantity).toBe(2);
    expect(submittedPayload.items[0].price).toBe(250000);
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
