import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import ReportsTab from './Reports';

const baseProps = {
  loading: false,
  token: 'test-token',
  data: {
    stats: {
      totalSales: 500000,
      totalPurchases: 200000,
      lowStockCount: 2,
      totalProducts: 15,
    },
    sales: [],
    purchases: [],
    products: [],
    categories: [],
    suppliers: [],
    customers: [],
  },
};

function createBlobResponse(filename, mimeType) {
  return Promise.resolve({
    ok: true,
    status: 200,
    headers: {
      get: (name) =>
        name.toLowerCase() === 'content-disposition'
          ? `attachment; filename="${filename}"`
          : mimeType,
    },
    blob: async () => new Blob(['report-binary'], { type: mimeType }),
  });
}

describe('Reports & Analytics hero export dropdowns and Overview export bar removal', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn().mockImplementation((url) => {
      if (String(url).includes('/report-preferences')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: [] }),
        });
      }
      if (String(url).includes('/generated-reports')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: [] }),
        });
      }
      return createBlobResponse('report.pdf', 'application/pdf');
    });

    window.URL.createObjectURL = vi.fn(() => 'blob:mock-report-url');
    window.URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('renders exactly the 4 requested dropdown buttons in the hero container and removes old buttons and overview export bar', () => {
    render(<ReportsTab {...baseProps} />);

    const heroGroup = screen.getByTestId('reports-hero-export-group');
    const triggers = within(heroGroup).getAllByRole('button');

    expect(triggers).toHaveLength(4);
    expect(triggers[0]).toHaveTextContent('Business Overview Report');
    expect(triggers[1]).toHaveTextContent('Export Sold Items Report');
    expect(triggers[2]).toHaveTextContent('Export Sales Report');
    expect(triggers[3]).toHaveTextContent('Export Purchases');

    // Old hero buttons must be gone
    expect(screen.queryByRole('button', { name: /Overview PDF/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Overview Word/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Export Inventory/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Export Overview/i })).not.toBeInTheDocument();

    // Redundant Business Overview Report ReportExportBar container must be removed
    expect(
      screen.queryByText(/Download this report in professional PDF or Microsoft Word/i)
    ).not.toBeInTheDocument();
  });

  test('each dropdown opens with PDF, Word, and Excel options and calls the matching backend endpoint', async () => {
    render(<ReportsTab {...baseProps} />);

    const cases = [
      {
        id: 'overview',
        expectedUrlPart: '/reports/overview/export',
        expectedExtra: {},
      },
      {
        id: 'sold-items',
        expectedUrlPart: '/reports/sold-items/export',
        expectedExtra: {},
      },
      {
        id: 'sales',
        expectedUrlPart: '/reports/sales/export',
        expectedExtra: { report_type: 'all' },
      },
      {
        id: 'purchases',
        expectedUrlPart: '/reports/purchases/export',
        expectedExtra: { report_type: 'all' },
      },
    ];

    const formats = [
      { format: 'pdf', label: 'Export as PDF', mime: 'application/pdf' },
      {
        format: 'docx',
        label: 'Export as Word Document',
        mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      },
      {
        format: 'xlsx',
        label: 'Export as Excel Document',
        mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
    ];

    for (const c of cases) {
      for (const fmt of formats) {
        globalThis.fetch.mockImplementationOnce(() =>
          createBlobResponse(`${c.id}.${fmt.format}`, fmt.mime)
        );

        const trigger = screen.getByTestId(`report-export-trigger-${c.id}`);
        fireEvent.click(trigger);

        const menu = screen.getByTestId(`report-export-menu-${c.id}`);
        expect(within(menu).getByText('Export as PDF')).toBeInTheDocument();
        expect(within(menu).getByText('Export as Word Document')).toBeInTheDocument();
        expect(within(menu).getByText('Export as Excel Document')).toBeInTheDocument();

        const option = screen.getByTestId(`report-export-option-${c.id}-${fmt.format}`);
        expect(option).toHaveTextContent(fmt.label);
        fireEvent.click(option);

        // Menu closes upon selection
        expect(screen.queryByTestId(`report-export-menu-${c.id}`)).not.toBeInTheDocument();

        await waitFor(() => {
          const matchingCall = globalThis.fetch.mock.calls.find(
            ([url, opts]) =>
              String(url).includes(c.expectedUrlPart) &&
              opts?.method === 'POST' &&
              JSON.parse(opts.body).format === fmt.format
          );
          expect(matchingCall).toBeTruthy();
          expect(JSON.parse(matchingCall[1].body)).toEqual({
            ...c.expectedExtra,
            format: fmt.format,
          });
        });
      }
    }
  });

  test('closes open dropdown on Escape key or outside click and enforces flat corners in CSS', () => {
    render(<ReportsTab {...baseProps} />);

    const overviewTrigger = screen.getByTestId('report-export-trigger-overview');
    fireEvent.click(overviewTrigger);
    expect(screen.getByTestId('report-export-menu-overview')).toBeInTheDocument();

    // Switching to another trigger closes the previous one
    const salesTrigger = screen.getByTestId('report-export-trigger-sales');
    fireEvent.click(salesTrigger);
    expect(screen.queryByTestId('report-export-menu-overview')).not.toBeInTheDocument();
    expect(screen.getByTestId('report-export-menu-sales')).toBeInTheDocument();

    // Escape closes the open menu
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('report-export-menu-sales')).not.toBeInTheDocument();

    // Outside click closes the open menu
    fireEvent.click(overviewTrigger);
    expect(screen.getByTestId('report-export-menu-overview')).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId('report-export-menu-overview')).not.toBeInTheDocument();

    // Flat corners and mobile non-overflow rules enforced in CSS
    const css = fs.readFileSync(
      path.resolve(globalThis.process.cwd(), 'src/index.css'),
      'utf8'
    );
    expect(css).toMatch(/\.btn-report-export-trigger\s*\{[^}]*border-radius:\s*0\s*!important/s);
    expect(css).toMatch(/\.reports-export-dropdown-menu\s*\{[^}]*border-radius:\s*0\s*!important/s);
    expect(css).toMatch(/\.btn-report-export-option\s*\{[^}]*border-radius:\s*0\s*!important/s);
    expect(css).toMatch(/\.reports-export-option-text\s*\{[^}]*min-width:\s*0;[^}]*white-space:\s*normal;/s);
    expect(css).toMatch(/\.reports-export-option-ext\s*\{[^}]*flex-shrink:\s*0;/s);
  });
});
