import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import AuthPage from './AuthPage';

vi.mock('./Dashboard', () => ({
  default: () => <div data-testid="dashboard-stub">Dashboard</div>,
}));

describe('AuthPage login with email or username', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.pushState(null, '', '/login');
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test('logs in cleanly when user enters a valid email address in Email or Username field', async () => {
    const onAuthSuccess = vi.fn();
    globalThis.fetch.mockImplementation((url) => {
      if (String(url).includes('/users/me')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { id: 1, name: 'Owner', email: 'owner@catalogplus.test' } }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            success: true,
            user: { id: 1, name: 'Owner', email: 'owner@catalogplus.test' },
            token: 'tok-123',
          }),
      });
    });

    render(<AuthPage initialMode="login" onAuthSuccess={onAuthSuccess} />);

    fireEvent.change(screen.getByLabelText(/email or username/i), {
      target: { value: 'owner@catalogplus.test' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'Secret123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => expect(onAuthSuccess).toHaveBeenCalledTimes(1));

    const loginCall = globalThis.fetch.mock.calls.find(([url]) => String(url).endsWith('/login'));
    expect(loginCall).toBeDefined();
    expect(JSON.parse(loginCall[1].body)).toEqual({
      login: 'owner@catalogplus.test',
      password: 'Secret123!',
    });
    expect(screen.queryByText(/please enter a valid email address/i)).not.toBeInTheDocument();
  });

  test('logs in cleanly when user enters a username in Email or Username field', async () => {
    const onAuthSuccess = vi.fn();
    globalThis.fetch.mockImplementation((url) => {
      if (String(url).includes('/users/me')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { id: 2, name: 'Cashier', username: 'cashier_john' } }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            success: true,
            user: { id: 2, name: 'Cashier', username: 'cashier_john' },
            token: 'tok-456',
          }),
      });
    });

    render(<AuthPage initialMode="login" onAuthSuccess={onAuthSuccess} />);

    fireEvent.change(screen.getByLabelText(/email or username/i), {
      target: { value: 'cashier_john' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'Secret123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => expect(onAuthSuccess).toHaveBeenCalledTimes(1));

    const loginCall = globalThis.fetch.mock.calls.find(([url]) => String(url).endsWith('/login'));
    expect(loginCall).toBeDefined();
    expect(JSON.parse(loginCall[1].body)).toEqual({
      login: 'cashier_john',
      password: 'Secret123!',
    });
  });

  test('shows clear error when Email or Username field is blank on login', async () => {
    render(<AuthPage initialMode="login" />);

    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'Secret123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/please enter your email or username/i);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  test('renders navy blue login & register design, flat corners, burgundy hover buttons, Nunito Sans & Poppins fonts, and removes legacy footer text', () => {
    const { container } = render(<AuthPage initialMode="login" />);

    // Brand badge shows only "Catalog Plus" (no "Inventory & Sales")
    const brandWrap = container.querySelector('.auth-brand-badge-wrap');
    expect(brandWrap).toBeTruthy();
    expect(brandWrap).toHaveTextContent('Catalog Plus');
    expect(brandWrap).not.toHaveTextContent(/Inventory\s*&\s*Sales/i);
    expect(container.querySelector('.auth-brand-tag')).toBeNull();

    // Multi-tenant SSL sentence & padlock footer removed
    expect(screen.queryByText(/Multi-tenant data isolation/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/256-bit/i)).not.toBeInTheDocument();
    expect(container.querySelector('.auth-footer')).toBeNull();

    // Login mode elements and classes
    expect(screen.getByRole('heading', { name: /sign in to your account/i })).toHaveClass('auth-title');
    expect(screen.getByText(/enter your email or username and password to access your workspace/i)).toHaveClass('auth-subtitle');
    expect(screen.getByRole('tab', { name: /sign in/i })).toHaveClass('auth-tab');
    expect(screen.getByRole('tab', { name: /register business/i })).toHaveClass('auth-tab');
    expect(screen.getByRole('button', { name: /^sign in$/i })).toHaveClass('submit-btn');
    expect(screen.getByText(/don't have an account yet\?/i)).toHaveClass('auth-toggle');

    const installBtn = screen.getByTestId('pwa-install-btn');
    expect(installBtn).toHaveClass('auth-install-btn');
    expect(installBtn.style.fontFamily).toContain('Nunito Sans');

    const returnHomeLink = screen.getByRole('link', { name: /Return to Catalog Plus Homepage/i });
    expect(returnHomeLink).toHaveClass('auth-return-home-link');

    // Switch to Register business mode and verify elements
    fireEvent.click(screen.getByRole('tab', { name: /register business/i }));
    expect(screen.getByRole('heading', { name: /register your business/i })).toHaveClass('auth-title');
    expect(screen.getByText(/create a business profile and your primary administrator account/i)).toHaveClass('auth-subtitle');
    expect(screen.getByRole('button', { name: /create business account/i })).toHaveClass('submit-btn');
    expect(screen.getByText(/already registered\?/i)).toHaveClass('auth-toggle');
    expect(screen.getByLabelText(/business or store name/i)).toHaveClass('field-input');

    // Verify Google Fonts import + CSS rules for colors, flat corners, and font families
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const indexHtml = fs.readFileSync(path.resolve(currentDir, '../../index.html'), 'utf8');
    const cssText = fs.readFileSync(path.resolve(currentDir, '../index.css'), 'utf8');

    expect(indexHtml).toContain('Nunito+Sans');
    expect(indexHtml).toContain('Poppins');

    expect(cssText).toMatch(/\.auth-page\s*\{[^}]*background-color:\s*#0B1F3A;/s);
    expect(cssText).toMatch(/\.auth-card\s*\{[^}]*background:\s*#ffffff;[^}]*border-radius:\s*0;/s);
    expect(cssText).toMatch(/\.auth-brand-badge-wrap\s*\{[^}]*border-radius:\s*0;/s);
    expect(cssText).toMatch(/\.auth-tab\s*\{[^}]*font-family:\s*'Nunito Sans'/s);
    expect(cssText).toMatch(/\.auth-title\s*\{[^}]*font-family:\s*'Nunito Sans'/s);
    expect(cssText).toMatch(/\.auth-subtitle\s*\{[^}]*font-family:\s*'Poppins'/s);
    expect(cssText).toMatch(/\.field-label\s*\{[^}]*font-family:\s*'Poppins'/s);
    expect(cssText).toMatch(/\.field-input\s*\{[^}]*border-radius:\s*0;[^}]*font-family:\s*'Poppins'/s);
    expect(cssText).toMatch(/\.field-input::placeholder\s*\{[^}]*font-family:\s*'Poppins'/s);
    expect(cssText).toMatch(/\.auth-toggle\s*\{[^}]*font-family:\s*'Poppins'/s);
    expect(cssText).toMatch(/\.auth-return-home-link\s*\{[^}]*font-family:\s*'Nunito Sans'/s);
    expect(cssText).toMatch(/\.submit-btn\s*\{[^}]*background-color:\s*#800020;[^}]*color:\s*#ffffff;/s);
    expect(cssText).toMatch(/\.submit-btn:hover:not\(:disabled\)\s*\{[^}]*background-color:\s*#ffffff;[^}]*color:\s*#0B1F3A;/s);
  });

  test('displays 10-minute lockout message and disables Sign in button with countdown on HTTP 429', async () => {
    globalThis.fetch.mockResolvedValueOnce({
      ok: false,
      status: 429,
      headers: { get: (name) => (name === 'Retry-After' ? '600' : null) },
      text: async () =>
        JSON.stringify({
          success: false,
          code: 'LOGIN_RATE_LIMITED',
          message: 'Too many failed login attempts. Please try again in 10 minutes.',
          retry_after: 600,
          retry_after_minutes: 10,
        }),
    });

    render(<AuthPage initialMode="login" />);

    fireEvent.change(screen.getByLabelText(/email or username/i), {
      target: { value: 'owner@catalogplus.test' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'WrongPassword!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/too many failed login attempts\. please try again in 10 minutes\./i);
    expect(screen.getByTestId('login-lockout-countdown')).toHaveTextContent(/10:00|09:59/);

    const submitBtn = screen.getByRole('button', { name: /try again in (10:00|09:59)/i });
    expect(submitBtn).toBeDisabled();
  });
});
