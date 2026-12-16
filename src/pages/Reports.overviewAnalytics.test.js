import { render, screen, within, waitFor, fireEvent } from '@testing-library/react';
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import ReportsTab from './Reports';

const baseProps = {
  loading: false,
  token: 'test-token',
  data: {
    stats: {
      totalSales: 750000,
      totalPurchases: 400000,
      lowStockCount: 4,
      totalProducts: 12,
    },
    sales: [
      {
        id: 501,
        sale_date: '2026-12-13T10:00:00Z',
        total_amount: 1500000,
        customer: { name: 'Grace' },
        user: { name: 'Admin' },
        sale_items: [
          {
            id: 1,
            product_id: 10,
            quantity: 2,
            price: 750000,
            subtotal: 1500000,
            cost_price: null, // forces estimated cost_status to verify (Est.) is omitted
            product: {
              id: 10,
              name: 'iPhone 11',
              sku: 'IPH-11',
              unit: 'pcs',
              cost_price: 400000,
              category: { id: 1, name: 'Phones' },
            },
          },
        ],
      },
    ],
    purchases: [],
    products: [],
    categories: [{ id: 1, name: 'Phones' }],
    suppliers: [],
    customers: [],
  },
};

describe('Reports Overview KPI cards and Revenue & Gross Profit Analytics UI', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn().mockImplementation((url) => {
      const urlStr = String(url);
      if (urlStr.includes('/reports/revenue-profit')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              filters: {
                group_by: 'daily',
                start_date: '2026-12-01',
                end_date: '2026-12-13',
              },
              net_sales_revenue: 750000,
              total_cogs: 400000,
              gross_profit: 350000,
              gross_profit_margin: 87.5,
              transaction_count: 1,
              cost_status: 'recorded',
              cost_accuracy: {
                status: 'recorded',
                recorded_items: 1,
                estimated_items: 0,
                unavailable_items: 0,
                recorded_cogs: 400000,
                estimated_cogs: 0,
              },
              series: [
                {
                  bucket_key: '2026-12-13',
                  label: '13/12/26',
                  short_label: '13/12/26',
                  net_sales_revenue: 750000,
                  cogs: 400000,
                  known_cogs: 400000,
                  gross_profit: 350000,
                  gross_profit_margin: 87.5,
                  transaction_count: 1,
                  cost_status: 'recorded',
                },
              ],
            },
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: [] }),
      });
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('shows only 3 Overview KPI cards without Low Stock, removes Recorded Cost badge and analytics subtitle, and displays only title & amount in analytics summary cards', async () => {
    render(<ReportsTab {...baseProps} />);

    // 1. Top Overview KPI row has exactly 3 cards (no Low Stock card)
    const overviewGrid = screen.getByTestId('reports-overview-kpi-grid');
    expect(overviewGrid.children).toHaveLength(3);
    expect(within(overviewGrid).getByText('Total Collected Sales')).toBeInTheDocument();
    expect(within(overviewGrid).getByText('Total Stock Purchases')).toBeInTheDocument();
    expect(within(overviewGrid).getByText('Net Cash Flow (Sales − Purchases)')).toBeInTheDocument();
    expect(within(overviewGrid).queryByText(/Low Stock/i)).not.toBeInTheDocument();

    // Wait for Revenue & Gross Profit Analytics data to populate
    await waitFor(() => {
      expect(within(screen.getByTestId('analytics-card-gross-profit')).getByText('UGX 350,000')).toBeInTheDocument();
    });

    // 2. Green Recorded Cost badge and explanatory subtitle are removed
    expect(screen.queryByText(/Recorded Cost/i)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Net Sales Revenue excludes tax collected and subtracts discounts/i)
    ).not.toBeInTheDocument();

    // 3. Analytics summary cards show ONLY title and amount (no congested subtext/formulas)
    const netRevCard = screen.getByTestId('analytics-card-net-revenue');
    expect(within(netRevCard).getByText('Net Sales Revenue')).toBeInTheDocument();
    expect(within(netRevCard).getByText('UGX 750,000')).toBeInTheDocument();
    expect(within(netRevCard).queryByText(/Gross Item Sales/i)).not.toBeInTheDocument();
    expect(within(netRevCard).queryByText(/Discounts Subtracted/i)).not.toBeInTheDocument();
    expect(within(netRevCard).queryByText(/Tax Collected/i)).not.toBeInTheDocument();

    const cogsCard = screen.getByTestId('analytics-card-cogs');
    expect(within(cogsCard).getByText('Cost of Goods Sold (COGS)')).toBeInTheDocument();
    expect(within(cogsCard).getByText('UGX 400,000')).toBeInTheDocument();
    expect(within(cogsCard).queryByText(/Recorded Snapshots/i)).not.toBeInTheDocument();
    expect(within(cogsCard).queryByText(/Estimated Historical/i)).not.toBeInTheDocument();

    const gpCard = screen.getByTestId('analytics-card-gross-profit');
    expect(within(gpCard).getByText('Gross Profit')).toBeInTheDocument();
    expect(within(gpCard).getByText('UGX 350,000')).toBeInTheDocument();
    expect(within(gpCard).queryByText(/Formula:/i)).not.toBeInTheDocument();
    expect(within(gpCard).queryByText(/Based on recorded cost snapshots/i)).not.toBeInTheDocument();

    const marginCard = screen.getByTestId('analytics-card-gross-margin');
    expect(within(marginCard).getByText('Gross Profit Margin')).toBeInTheDocument();
    expect(within(marginCard).getByText('87.5%')).toBeInTheDocument();
    expect(within(marginCard).queryByText(/Transactions in range/i)).not.toBeInTheDocument();
    expect(within(marginCard).queryByText(/Net Sales Revenue/i)).not.toBeInTheDocument();

    // 4. Organized filter toolbar sits below the analytics title with structured Range, Date Period, and Group By controls
    const filterBar = screen.getByTestId('analytics-filter-bar');
    expect(within(filterBar).getByText('Range')).toBeInTheDocument();
    expect(within(filterBar).getByText('Date Period')).toBeInTheDocument();
    expect(within(filterBar).getByText('Group By')).toBeInTheDocument();
    expect(within(filterBar).getByRole('button', { name: 'Last 7 Days' })).toBeInTheDocument();
    expect(within(filterBar).getByRole('button', { name: 'Daily' })).toBeInTheDocument();

    // 5. Graph clutter subtitles and hover hint lines are removed from both charts
    expect(screen.queryByText(/Grouped bar graph/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Hover any bar group for full UGX breakdown/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Continuous time-series trend line/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Hover points to inspect trend metrics/i)).not.toBeInTheDocument();

    // 6. Mobile responsive filter rules prevent overflow and enforce aligned touch heights
    const css = fs.readFileSync(
      path.resolve(globalThis.process.cwd(), 'src/index.css'),
      'utf8'
    );
    expect(css).toMatch(/\.analytics-filter-bar\s*\{[^}]*box-sizing:\s*border-box;[^}]*overflow:\s*hidden;/s);
    expect(css).toMatch(/@media\s*\(max-width:\s*768px\)\s*\{[\s\S]*\.analytics-date-inputs\s*\{[^}]*flex-direction:\s*column;/s);
    expect(css).toMatch(/@media\s*\(max-width:\s*768px\)\s*\{[\s\S]*\.analytics-group-toggle\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\);/s);
    expect(css).toMatch(/@media\s*\(max-width:\s*768px\)\s*\{[\s\S]*\.analytics-group-btn\s*\{[^}]*min-height:\s*34px\s*!important;/s);
  });

  test('Sold Items section removes CSV button, COGS card, (Est.), and crowded subtitles, uses flat-corner badges, and Daily Sales date input has flat corners', async () => {
    render(<ReportsTab {...baseProps} />);

    // Open Sold Items Details tab
    fireEvent.click(screen.getByRole('button', { name: '📦 Sold Items Details' }));

    // 1. Export Sold Items CSV button removed
    expect(screen.queryByRole('button', { name: /Export Sold Items CSV/i })).not.toBeInTheDocument();

    // 2. Organized filter bar controls
    const filterCard = screen.getByTestId('sold-items-filter-card');
    expect(within(filterCard).getByText('Period')).toBeInTheDocument();
    expect(within(filterCard).getByLabelText('Search')).toBeInTheDocument();
    expect(within(filterCard).getByLabelText('Category')).toBeInTheDocument();
    expect(within(filterCard).getByLabelText('Sort By')).toBeInTheDocument();

    // 3. Only 3 KPI cards (COGS card removed) & cleaned subtitles & no (Est.)
    const kpiGrid = screen.getByTestId('sold-items-kpi-grid');
    expect(kpiGrid.children).toHaveLength(3);
    expect(within(kpiGrid).getByText('Total Units Sold')).toBeInTheDocument();
    expect(within(kpiGrid).getByText('Sold Items Revenue')).toBeInTheDocument();
    expect(within(kpiGrid).getByText('Gross Profit & Margin')).toBeInTheDocument();
    expect(within(kpiGrid).queryByText(/Cost of Goods Sold/i)).not.toBeInTheDocument();
    expect(within(kpiGrid).queryByText(/distinct products/i)).not.toBeInTheDocument();
    expect(within(kpiGrid).queryByText(/Gross customer payments/i)).not.toBeInTheDocument();

    // 4. Table header clutter & (Est.) labels removed
    expect(screen.queryByText(/Showing .* items sold across selected time frame/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Total Units Sold$/i, { selector: 'span' })).not.toBeInTheDocument();
    expect(screen.queryByText(/\(Est\.\)/i)).not.toBeInTheDocument();

    // Expand Receipts sub-table and verify no (Est.) there either
    fireEvent.click(screen.getByRole('button', { name: /Receipts/i }));
    expect(screen.queryByText(/\(Est\.\)/i)).not.toBeInTheDocument();

    // 5. Category, Margin, and Orders badges have flat corners
    expect(screen.getByTestId('sold-item-category-badge')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('sold-item-margin-badge')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('sold-item-orders-badge')).toHaveStyle({ borderRadius: '0px' });

    // 6. Daily Sales Select Date input has flat corners
    fireEvent.click(screen.getByRole('button', { name: /Daily Sales/i }));
    const dailyDateInput = screen.getByTestId('daily-sales-date-input');
    expect(dailyDateInput).toHaveStyle({ borderRadius: '0px' });
  });

  test('Daily Sales Products Sold, Payment badges, and Automation UI enforce flat corners, Font Awesome gear icon, and cleaned Saved Reports headers', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url) => {
      const urlStr = String(url);
      if (urlStr.includes('/sales/daily-report')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              date: '2026-12-14',
              total_sales: 750000,
              total_cost: 400000,
              total_profit: 350000,
              total_transactions: 1,
              cost_status: 'recorded',
              sales: [
                {
                  id: 901,
                  created_at: '2026-12-14T09:00:00Z',
                  payment_method: 'mobile_money',
                  total_amount: 750000,
                  cost: 400000,
                  profit: 350000,
                  user: { name: 'Alice' },
                  sale_items: [
                    {
                      id: 1,
                      product_id: 10,
                      quantity: 1,
                      price: 750000,
                      subtotal: 750000,
                      cost_price: 400000,
                      product: {
                        id: 10,
                        name: 'iPhone 11',
                        sku: 'IPH-11',
                        unit: 'pcs',
                        cost_price: 400000,
                        category: { name: 'Phones' },
                      },
                    },
                  ],
                },
              ],
            },
          }),
        });
      }
      if (urlStr.includes('/generated-reports')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: [
              {
                id: 42,
                report_type: 'daily_sales',
                title: 'Daily Sales Report',
                period_start: '2026-12-14',
                period_end: '2026-12-14',
                total_sales: 750000,
                total_profit: 350000,
                total_transactions: 1,
                generated_at: '2026-12-14T09:30:00Z',
                source: 'automated',
              },
            ],
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: [] }),
      });
    });

    render(<ReportsTab {...baseProps} />);

    // Open Daily Sales tab
    fireEvent.click(screen.getByRole('button', { name: /Daily Sales/i }));

    // Automate button uses Font Awesome gear icon (no emoji)
    const automateBtn = screen.getByRole('button', { name: /Automate daily sales report generation/i });
    expect(automateBtn.querySelector('i.fa-solid.fa-gear')).not.toBeNull();
    expect(automateBtn.textContent).not.toContain('⚙️');

    // Generate Daily Sales report
    fireEvent.click(screen.getByRole('button', { name: /Generate Report/i }));

    const productsSoldBox = await screen.findByTestId('products-sold-summary-daily');
    expect(productsSoldBox).toHaveStyle({ borderRadius: '0px' });
    expect(
      within(productsSoldBox).queryByText(/Aggregated units sold, unit price, total revenue, and profit per product/i)
    ).not.toBeInTheDocument();
    expect(within(productsSoldBox).queryByText(/1 product/i)).not.toBeInTheDocument();

    // Payment badge has flat corners
    expect(screen.getByTestId('daily-sale-payment-badge')).toHaveStyle({ borderRadius: '0px' });

    // Open Automation details view
    fireEvent.click(automateBtn);

    await waitFor(() => {
      expect(screen.getByTestId('automation-schedule-status-badge')).toBeInTheDocument();
    });

    expect(screen.getByTestId('automation-schedule-status-badge')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('quick-minute-option-every_5_minutes')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('automation-custom-loop-container')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('calendar-cycle-option-daily')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('automation-storage-guaranteed-box')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('automation-email-options-box')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('automation-active-toggle-box')).toHaveStyle({ borderRadius: '0px' });

    // Saved Reports heading omits "in Database" and subtitle is removed; Source badge has flat corners
    expect(await screen.findByText('Saved Reports (1)')).toBeInTheDocument();
    expect(screen.queryByText(/Saved Reports in Database/i)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Generated reports saved in the database for this automation/i)
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('automation-saved-source-badge')).toHaveStyle({ borderRadius: '0px' });

    // Automation report type switcher renders all 6 filter options in responsive 2-col mobile grid
    const switcher = screen.getByTestId('automation-type-switcher');
    expect(within(switcher).getAllByRole('button')).toHaveLength(6);
    const css = fs.readFileSync(
      path.resolve(globalThis.process.cwd(), 'src/index.css'),
      'utf8'
    );
    expect(css).toMatch(/@media\s*\(max-width:\s*640px\)\s*\{[\s\S]*\.automation-type-switcher\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\);/s);

    // Quick minute options omit descriptions & tags, and custom loop badge is removed
    expect(screen.queryByText(/Real-time tracking/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Frequent snapshots/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Quarter-hour sync/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Fast$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Sub-day$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Custom Loop Active/i)).not.toBeInTheDocument();

    // Calendar cycle cards omit descriptions and Specific Time omits Quick Near-Future Shortcuts
    expect(screen.queryByText(/One-time near future/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/At specific time of day/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('calendar-cycle-option-scheduled_once'));
    expect(screen.queryByText(/Quick Near-Future Shortcuts/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+5 mins' })).not.toBeInTheDocument();

    // Storage & Notifications updated headings and descriptions
    expect(screen.getByText('2. Storage & Notifications')).toBeInTheDocument();
    expect(
      screen.getByText('Reports are saved in the saved reports and optionally sent to email.')
    ).toBeInTheDocument();
    expect(screen.getByText('Save for In-App Preview')).toBeInTheDocument();
    expect(
      screen.getByText(/Whenever a report is generated, it is automatically saved in the saved reports\./i)
    ).toBeInTheDocument();

    // Preview Report modal omits "Database Archived"
    fireEvent.click(screen.getByRole('button', { name: /Preview Report/i }));
    expect(screen.queryByText(/Database Archived/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Close$/i }));

    // Delete icon opens flat-corner confirmation modal with Cancel and OK (no window.confirm)
    const confirmSpy = vi.spyOn(window, 'confirm').mockImplementation(() => true);
    let deleteCalledUrl = null;
    globalThis.fetch.mockImplementation((url, options = {}) => {
      if (String(url).includes('/generated-reports/42') && options.method === 'DELETE') {
        deleteCalledUrl = String(url);
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ success: true }) });
      }
      return Promise.resolve({ ok: true, status: 200, json: async () => ({ success: true, data: [] }) });
    });

    const deleteBtn = screen.getByRole('button', { name: /Delete saved report Daily Sales Report/i });
    fireEvent.click(deleteBtn);
    expect(confirmSpy).not.toHaveBeenCalled();

    const deleteModal = screen.getByTestId('delete-saved-report-modal');
    expect(within(deleteModal).getByText('Are you sure you want to delete this saved report?')).toBeInTheDocument();
    expect(within(deleteModal).getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(within(deleteModal).getByRole('button', { name: 'OK' })).toBeInTheDocument();

    // Cancel closes modal without deleting
    fireEvent.click(within(deleteModal).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByTestId('delete-saved-report-modal')).not.toBeInTheDocument();
    expect(deleteCalledUrl).toBeNull();
    expect(screen.getByText('Saved Reports (1)')).toBeInTheDocument();

    // Re-open and click OK -> calls DELETE, removes report, and shows SweetAlert success popup for 2s
    fireEvent.click(deleteBtn);
    fireEvent.click(within(screen.getByTestId('delete-saved-report-modal')).getByRole('button', { name: 'OK' }));

    await waitFor(() => {
      expect(deleteCalledUrl).toContain('/generated-reports/42');
      expect(screen.queryByTestId('delete-saved-report-modal')).not.toBeInTheDocument();
      expect(screen.getByText('Saved Reports (0)')).toBeInTheDocument();
    });

    const successSwal = screen.getByTestId('delete-success-swal');
    expect(within(successSwal).getByText('Deleted!')).toBeInTheDocument();
    expect(
      within(successSwal).getByText('The saved report has been deleted successfully.')
    ).toBeInTheDocument();

    // Auto-dismisses after 2 seconds
    await waitFor(
      () => {
        expect(screen.queryByTestId('delete-success-swal')).not.toBeInTheDocument();
      },
      { timeout: 3000 }
    );
  });

  test('Weekly, Monthly, and Yearly breakdowns use flat corners, Yearly omits (Est.), and Saved Reports removes Refresh Archive with organized flat-corner filters', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url) => {
      const urlStr = String(url);
      if (urlStr.includes('/sales/weekly-report')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              week_start: '2026-12-07',
              week_end: '2026-12-13',
              total_sales: 1500000,
              total_cost: 800000,
              total_profit: 700000,
              total_transactions: 2,
              cost_status: 'recorded',
              by_day: [
                { date: '2026-12-13', day: 'Sunday', total: 1500000, transactions: 2, profit: 700000 },
              ],
              sales: [],
            },
          }),
        });
      }
      if (urlStr.includes('/sales/monthly-report')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              month: '2026-12',
              total_sales: 2500000,
              total_cost: 1300000,
              total_profit: 1200000,
              total_transactions: 3,
              cost_status: 'recorded',
              by_payment: [
                { method: 'cash', total: 1500000, profit: 700000 },
                { method: 'mobile_money', total: 1000000, profit: 500000 },
              ],
              by_day: [
                { date: '2026-12-13', total: 2500000, transactions: 3, profit: 1200000 },
              ],
              sales: [],
            },
          }),
        });
      }
      if (urlStr.includes('/sales/yearly-report')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              year: 2026,
              total_sales: 12000000,
              total_cost: 7000000,
              total_profit: 5000000,
              total_transactions: 15,
              cost_status: 'estimated',
              by_month: [
                { month: 12, month_name: 'Dec', total: 12000000, profit: 5000000, transactions: 15, cost_status: 'estimated' },
              ],
              by_quarter: [
                { quarter: 'Q4', total: 12000000, profit: 5000000, transactions: 15 },
              ],
              by_payment: [
                { method: 'cash', total: 12000000, profit: 5000000 },
              ],
              sales: [],
            },
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: [] }),
      });
    });

    render(<ReportsTab {...baseProps} />);

    // 1. Weekly Sales: flat-corner date input, Daily Breakdown container, and bar lines
    fireEvent.click(screen.getByRole('button', { name: /Weekly Sales/i }));
    expect(screen.getByTestId('weekly-sales-date-input')).toHaveStyle({ borderRadius: '0px' });
    fireEvent.click(screen.getByRole('button', { name: /Generate Report/i }));

    expect(await screen.findByTestId('weekly-daily-breakdown-card')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('weekly-daily-bar-track')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('weekly-daily-bar-fill')).toHaveStyle({ borderRadius: '0px' });

    // 2. Monthly Sales: flat-corner month input, Sales by Payment & Daily Breakdown containers and bar lines
    fireEvent.click(screen.getByRole('button', { name: /Monthly Sales/i }));
    expect(screen.getByTestId('monthly-sales-month-input')).toHaveStyle({ borderRadius: '0px' });
    fireEvent.click(screen.getByRole('button', { name: /Generate Report/i }));

    expect(await screen.findByTestId('monthly-payment-breakdown-card')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('monthly-daily-breakdown-card')).toHaveStyle({ borderRadius: '0px' });
    screen.getAllByTestId('monthly-payment-bar-track').forEach(el => expect(el).toHaveStyle({ borderRadius: '0px' }));
    screen.getAllByTestId('monthly-payment-bar-fill').forEach(el => expect(el).toHaveStyle({ borderRadius: '0px' }));
    screen.getAllByTestId('monthly-daily-bar-track').forEach(el => expect(el).toHaveStyle({ borderRadius: '0px' }));
    screen.getAllByTestId('monthly-daily-bar-fill').forEach(el => expect(el).toHaveStyle({ borderRadius: '0px' }));

    // 3. Yearly Report: removes (Est.) everywhere and enforces flat corners on Monthly Revenue & Profit, Quarterly Breakdown, and Sales by Payment
    fireEvent.click(screen.getByRole('button', { name: /Yearly Report/i }));
    expect(screen.getByTestId('yearly-sales-year-select')).toHaveStyle({ borderRadius: '0px' });
    fireEvent.click(screen.getByRole('button', { name: /Generate Report/i }));

    expect(await screen.findByTestId('yearly-monthly-breakdown-card')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.queryByText(/\(Est\.\)/i)).not.toBeInTheDocument();
    expect(screen.getByText('UGX 7,000,000')).toBeInTheDocument();
    expect(screen.getByText('UGX 5,000,000')).toBeInTheDocument();

    expect(screen.getByTestId('yearly-rev-bar-track')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('yearly-rev-bar-fill')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('yearly-profit-bar-track')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('yearly-profit-bar-fill')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('yearly-quarterly-breakdown-card')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('yearly-quarter-card')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('yearly-quarter-bar-track')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('yearly-quarter-bar-fill')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('yearly-payment-breakdown-card')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('yearly-payment-bar-track')).toHaveStyle({ borderRadius: '0px' });
    expect(screen.getByTestId('yearly-payment-bar-fill')).toHaveStyle({ borderRadius: '0px' });

    // 4. Saved Reports Archive: removes Refresh Archive button, uses organized flat-corner filter fields
    fireEvent.click(screen.getByRole('button', { name: /Saved Reports/i }));

    const savedFilterCard = await screen.findByTestId('saved-reports-filter-card');
    expect(within(savedFilterCard).queryByRole('button', { name: /Refresh Archive/i })).not.toBeInTheDocument();
    expect(within(savedFilterCard).getByLabelText('Report Type')).toHaveStyle({ borderRadius: '0px' });
    expect(within(savedFilterCard).getByLabelText('Filter by Date')).toHaveStyle({ borderRadius: '0px' });
    expect(within(savedFilterCard).getByRole('button', { name: /Automate Reports/i })).toBeInTheDocument();

    // 5. Mobile responsive CSS aligns report generator controls full-width and centered, and stacks KPI/profit cards cleanly
    const css = fs.readFileSync(
      path.resolve(globalThis.process.cwd(), 'src/index.css'),
      'utf8'
    );
    expect(css).toMatch(/@media\s*\(max-width:\s*768px\)\s*\{[\s\S]*\.report-generator-bar\s*\{[^}]*flex-direction:\s*column;/s);
    expect(css).toMatch(/@media\s*\(max-width:\s*768px\)\s*\{[\s\S]*\.report-generator-actions\s*\.report-generate-btn\s*\{[^}]*width:\s*100%\s*!important;/s);
    expect(css).toMatch(/@media\s*\(max-width:\s*768px\)\s*\{[\s\S]*\.report-generator-actions\s*\.report-automate-btn\s*\{[^}]*width:\s*100%\s*!important;[^}]*justify-content:\s*center;/s);
    expect(css).toMatch(/@media\s*\(max-width:\s*480px\)\s*\{[\s\S]*\.report-kpi-card\s*\{[^}]*justify-content:\s*space-between;/s);
    expect(css).toMatch(/@media\s*\(max-width:\s*640px\)\s*\{[\s\S]*\.report-profit-banner\s*\{[^}]*flex-direction:\s*column;/s);
  });
});
