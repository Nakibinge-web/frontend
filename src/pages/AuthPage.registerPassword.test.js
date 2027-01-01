import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import AuthPage, { getStrength, MIN_REGISTRATION_PASSWORD_STRENGTH } from './AuthPage';

vi.mock('./Dashboard', () => ({
  default: () => <div data-testid="dashboard-stub">Dashboard</div>,
}));

function fillRegistrationFields(password) {
  fireEvent.change(screen.getByLabelText(/full name/i), {
    target: { value: 'Jane Doe' },
  });
  fireEvent.change(screen.getByLabelText(/email address/i), {
    target: { value: 'jane@catalogplus.test' },
  });
  fireEvent.change(screen.getByLabelText(/^password$/i), {
    target: { value: password },
  });
  fireEvent.change(screen.getByLabelText(/confirm password/i), {
    target: { value: password },
  });
  fireEvent.change(screen.getByLabelText(/^username$/i), {
    target: { value: 'jane_shop' },
  });
  fireEvent.change(screen.getByLabelText(/business or store name/i), {
    target: { value: 'Jane General Store' },
  });
}

describe('AuthPage registration password strength (Good and above)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.pushState(null, '', '/register');
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test('getStrength rates Weak, Fair, Good, and Strong accurately and caps short passwords below Good', () => {
    expect(getStrength('')).toBe(0);
    expect(getStrength('abc')).toBe(1);       // Weak (<8)
    expect(getStrength('Aa1!xyz')).toBe(2);   // Fair (<8 even with all 3 classes)
    expect(getStrength('abcdefgh')).toBe(1);  // Weak (8+ lowercase only)
    expect(getStrength('Abcdefgh')).toBe(2);  // Fair (8+ mixed case only)
    expect(getStrength('abcdef12')).toBe(2);  // Fair (8+ numbers only)
    expect(getStrength('abcdefg!')).toBe(2);  // Fair (8+ symbol only)

    expect(getStrength('Password1')).toBe(3);   // Good (8+ mixed + number)
    expect(getStrength('Password!')).toBe(3);   // Good (8+ mixed + symbol)
    expect(getStrength('password1!')).toBe(3);  // Good (8+ number + symbol)
    expect(getStrength('Password1!')).toBe(4);  // Strong (8+ all 3 classes)

    expect(MIN_REGISTRATION_PASSWORD_STRENGTH).toBe(3);
  });

  test('blocks Weak and Fair passwords client-side without calling /register', async () => {
    render(<AuthPage initialMode="register" />);

    // Fair password (8 chars, mixed case only -> strength 2)
    fillRegistrationFields('Abcdefgh');
    expect(screen.getByText(/fair password/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /create business account/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/password must be good or strong/i);
    expect(globalThis.fetch).not.toHaveBeenCalled();

    // Weak password (8 chars, lowercase only -> strength 1)
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'abcdefgh' },
    });
    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: 'abcdefgh' },
    });
    expect(screen.getByText(/weak password/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /create business account/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/password must be good or strong/i);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  test('accepts a Good password (no special symbol required) and submits to /register', async () => {
    const onAuthSuccess = vi.fn();
    globalThis.fetch.mockImplementation((url) => {
      if (String(url).includes('/users/me')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { id: 10, name: 'Jane Doe', email: 'jane@catalogplus.test' },
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 201,
        text: async () =>
          JSON.stringify({
            success: true,
            user: { id: 10, name: 'Jane Doe', email: 'jane@catalogplus.test' },
            token: 'reg-good-token',
          }),
      });
    });

    render(<AuthPage initialMode="register" onAuthSuccess={onAuthSuccess} />);

    fillRegistrationFields('Password1');
    expect(screen.getByText(/^good password$/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /create business account/i }));

    await waitFor(() => expect(onAuthSuccess).toHaveBeenCalledTimes(1));

    const registerCall = globalThis.fetch.mock.calls.find(([url]) => String(url).endsWith('/register'));
    expect(registerCall).toBeDefined();
    expect(registerCall[1].body.get('password')).toBe('Password1');
  });

  test('accepts a Strong password and submits to /register', async () => {
    const onAuthSuccess = vi.fn();
    globalThis.fetch.mockImplementation((url) => {
      if (String(url).includes('/users/me')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { id: 11, name: 'Jane Doe', email: 'jane@catalogplus.test' },
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 201,
        text: async () =>
          JSON.stringify({
            success: true,
            user: { id: 11, name: 'Jane Doe', email: 'jane@catalogplus.test' },
            token: 'reg-strong-token',
          }),
      });
    });

    render(<AuthPage initialMode="register" onAuthSuccess={onAuthSuccess} />);

    fillRegistrationFields('Password1!');
    expect(screen.getByText(/^strong password$/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /create business account/i }));

    await waitFor(() => expect(onAuthSuccess).toHaveBeenCalledTimes(1));

    const registerCall = globalThis.fetch.mock.calls.find(([url]) => String(url).endsWith('/register'));
    expect(registerCall).toBeDefined();
    expect(registerCall[1].body.get('password')).toBe('Password1!');
  });

  test('accepts letters-only, numeric, and special-character usernames on register and login, and rejects spaces', async () => {
    const onAuthSuccess = vi.fn();
    globalThis.fetch.mockImplementation((url) => {
      if (String(url).includes('/users/me')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { id: 12, name: 'Jane Doe', username: 'jane#256@shop', email: 'jane@catalogplus.test' },
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 201,
        text: async () =>
          JSON.stringify({
            success: true,
            user: { id: 12, name: 'Jane Doe', username: 'jane#256@shop', email: 'jane@catalogplus.test' },
            token: 'reg-special-user-token',
          }),
      });
    });

    const { unmount } = render(<AuthPage initialMode="register" onAuthSuccess={onAuthSuccess} />);

    fillRegistrationFields('Password1');
    // Space in username -> rejected client-side
    fireEvent.change(screen.getByLabelText(/^username$/i), {
      target: { value: 'jane shop' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create business account/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot contain spaces/i);
    expect(globalThis.fetch).not.toHaveBeenCalled();

    // Special characters + numbers -> accepted
    fireEvent.change(screen.getByLabelText(/^username$/i), {
      target: { value: 'jane#256@shop' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create business account/i }));

    await waitFor(() => expect(onAuthSuccess).toHaveBeenCalledTimes(1));
    const registerCall = globalThis.fetch.mock.calls.find(([url]) => String(url).endsWith('/register'));
    expect(registerCall[1].body.get('username')).toBe('jane#256@shop');

    unmount();

    // Plain-letter username (no numbers or special chars) -> accepted
    localStorage.clear();
    globalThis.fetch.mockClear();
    const onAuthSuccess2 = vi.fn();
    const { unmount: unmount2 } = render(<AuthPage initialMode="register" onAuthSuccess={onAuthSuccess2} />);
    fillRegistrationFields('Password1');
    fireEvent.change(screen.getByLabelText(/^username$/i), {
      target: { value: 'collins' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create business account/i }));
    await waitFor(() => expect(onAuthSuccess2).toHaveBeenCalledTimes(1));
    const plainCall = globalThis.fetch.mock.calls.find(([url]) => String(url).endsWith('/register'));
    expect(plainCall[1].body.get('username')).toBe('collins');

    unmount2();

    // Login with a username containing '@' (not an email) -> allowed through without email-format error
    localStorage.clear();
    globalThis.fetch.mockClear();
    const onLoginSuccess = vi.fn();
    render(<AuthPage initialMode="login" onAuthSuccess={onLoginSuccess} />);
    fireEvent.change(screen.getByLabelText(/email or username/i), {
      target: { value: 'jane#256@shop' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'Password1' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    await waitFor(() => expect(onLoginSuccess).toHaveBeenCalledTimes(1));
    const loginCall = globalThis.fetch.mock.calls.find(([url]) => String(url).endsWith('/login'));
    expect(JSON.parse(loginCall[1].body)).toEqual({
      login: 'jane#256@shop',
      password: 'Password1',
    });
  });
});
