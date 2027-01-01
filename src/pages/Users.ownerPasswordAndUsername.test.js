import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import UsersTab from './Users';

const OWNER_USER = {
  id: 1,
  name: 'Collins Owner',
  username: 'collins',
  email: 'owner@catalogplus.test',
  is_active: true,
  roles: [{ id: 10, name: 'owner' }],
  created_at: '2026-12-01T10:00:00Z',
};

const STAFF_USER = {
  id: 2,
  name: 'Sarah Cashier',
  username: 'sarah#1',
  email: 'sarah@catalogplus.test',
  is_active: true,
  roles: [{ id: 11, name: 'cashier' }],
  created_at: '2026-12-02T10:00:00Z',
};

const ROLES_LIST = [
  { id: 10, name: 'owner', is_default: true, description: 'Full access' },
  { id: 11, name: 'cashier', is_default: true, description: 'POS cashier' },
];

function mockBaseEndpoints(extraHandler) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opts) => {
    const urlStr = String(url);
    const method = (opts?.method || 'GET').toUpperCase();

    if (extraHandler) {
      const handled = await extraHandler(urlStr, method, opts);
      if (handled) return handled;
    }

    if (urlStr.endsWith('/users') && method === 'GET') {
      return { ok: true, status: 200, json: async () => ({ success: true, data: [OWNER_USER, STAFF_USER] }) };
    }
    if (urlStr.endsWith('/roles') && method === 'GET') {
      return { ok: true, status: 200, json: async () => ({ success: true, data: ROLES_LIST }) };
    }
    if (urlStr.endsWith('/permissions') && method === 'GET') {
      return { ok: true, status: 200, json: async () => ({ success: true, data: {} }) };
    }
    if (urlStr.endsWith('/users/1') && method === 'GET') {
      return { ok: true, status: 200, json: async () => ({ success: true, data: OWNER_USER }) };
    }

    return { ok: true, status: 200, json: async () => ({ success: true, data: {} }) };
  });
}

describe('User Control: owner password change and flexible unique usernames', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('owner can change their own password in User Control via Change My Password modal', async () => {
    const toast = { success: vi.fn(), error: vi.fn() };
    let capturedBody = null;

    mockBaseEndpoints(async (urlStr, method, opts) => {
      if (urlStr.endsWith('/users/me/password') && method === 'PUT') {
        capturedBody = JSON.parse(opts.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, message: 'Your password has been updated successfully.' }),
        };
      }
      return null;
    });

    render(
      <UsersTab
        token="owner-tok"
        user={OWNER_USER}
        toast={toast}
        canCreate={true}
        canEdit={true}
        canDelete={true}
        canViewRoles={true}
      />
    );

    // Both hero button and owner-row Change Password button appear for the owner
    const heroBtn = await screen.findByTestId('owner-change-password-btn');
    expect(heroBtn).toBeInTheDocument();
    expect(screen.getAllByTestId('owner-row-change-password-btn')).toHaveLength(1);

    // Open Change My Password modal
    fireEvent.click(heroBtn);
    expect(screen.getByRole('heading', { name: /change my password/i })).toBeInTheDocument();

    // Weak/Fair password blocked client-side
    fireEvent.change(screen.getByLabelText(/^current password/i, { selector: 'input' }), { target: { value: 'OldPass1!' } });
    fireEvent.change(screen.getByLabelText(/^new password/i, { selector: 'input' }), { target: { value: 'Abcdefgh' } });
    fireEvent.change(screen.getByLabelText(/^confirm new password/i, { selector: 'input' }), { target: { value: 'Abcdefgh' } });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/must be good or strong/i);
    expect(capturedBody).toBeNull();

    // Good password submits PUT /users/me/password cleanly
    fireEvent.change(screen.getByLabelText(/^new password/i, { selector: 'input' }), { target: { value: 'NewOwnerPass2027' } });
    fireEvent.change(screen.getByLabelText(/^confirm new password/i, { selector: 'input' }), { target: { value: 'NewOwnerPass2027' } });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() => expect(capturedBody).not.toBeNull());
    expect(capturedBody).toEqual({
      current_password: 'OldPass1!',
      password: 'NewOwnerPass2027',
      password_confirmation: 'NewOwnerPass2027',
    });
    expect(toast.success).toHaveBeenCalledWith('Password updated', expect.stringMatching(/updated successfully/i));
  });

  test('non-owner users do not see the owner Change My Password controls', async () => {
    const toast = { success: vi.fn(), error: vi.fn() };
    mockBaseEndpoints();

    render(
      <UsersTab
        token="staff-tok"
        user={STAFF_USER}
        toast={toast}
        canCreate={false}
        canEdit={false}
        canDelete={false}
        canViewRoles={false}
      />
    );

    await screen.findByText('Collins Owner');
    expect(screen.queryByTestId('owner-change-password-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('owner-row-change-password-btn')).not.toBeInTheDocument();
  });

  test('owner can also update their own password via Edit My Account modal while preserving username', async () => {
    const toast = { success: vi.fn(), error: vi.fn() };
    const onUserUpdate = vi.fn();
    let capturedUpdateBody = null;

    mockBaseEndpoints(async (urlStr, method, opts) => {
      if (urlStr.endsWith('/users/1') && method === 'PUT') {
        capturedUpdateBody = JSON.parse(opts.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { ...OWNER_USER, name: capturedUpdateBody.name, username: capturedUpdateBody.username },
          }),
        };
      }
      return null;
    });

    render(
      <UsersTab
        token="owner-tok"
        user={OWNER_USER}
        toast={toast}
        onUserUpdate={onUserUpdate}
        canCreate={true}
        canEdit={true}
        canDelete={true}
        canViewRoles={true}
      />
    );

    await screen.findByTestId('owner-change-password-btn');
    const editButtons = screen.getAllByRole('button', { name: /^edit$/i });
    fireEvent.click(editButtons[0]); // Owner is row 0

    expect(await screen.findByRole('heading', { name: /edit my account/i })).toBeInTheDocument();
    expect(screen.getByDisplayValue('collins')).toBeInTheDocument();

    // Enter new password + confirmation
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'OwnerNewPass9' } });
    fireEvent.change(screen.getByLabelText(/^confirm new password/i, { selector: 'input' }), { target: { value: 'OwnerNewPass9' } });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(capturedUpdateBody).not.toBeNull());
    expect(capturedUpdateBody.username).toBe('collins');
    expect(capturedUpdateBody.password).toBe('OwnerNewPass9');
    expect(capturedUpdateBody.is_active).toBe(true);
    expect(capturedUpdateBody.role_ids).toBeUndefined();
    expect(onUserUpdate).toHaveBeenCalledTimes(1);
  });

  test('Add User modal accepts special characters, numbers, and plain-letter usernames, and rejects spaces', async () => {
    const toast = { success: vi.fn(), error: vi.fn() };
    let capturedCreateBody = null;

    mockBaseEndpoints(async (urlStr, method, opts) => {
      if (urlStr.endsWith('/users') && method === 'POST') {
        capturedCreateBody = JSON.parse(opts.body);
        return {
          ok: true,
          status: 201,
          json: async () => ({
            success: true,
            data: {
              id: 3,
              name: capturedCreateBody.name,
              username: capturedCreateBody.username,
              email: null,
              is_active: true,
              roles: [{ id: 11, name: 'cashier' }],
            },
          }),
        };
      }
      return null;
    });

    render(
      <UsersTab
        token="owner-tok"
        user={OWNER_USER}
        toast={toast}
        canCreate={true}
        canEdit={true}
        canDelete={true}
        canViewRoles={true}
      />
    );

    await screen.findByTestId('owner-change-password-btn');
    fireEvent.click(screen.getByRole('button', { name: /\+ add user/i }));

    fireEvent.change(screen.getByPlaceholderText(/john mukasa/i), { target: { value: 'Peter Ops' } });
    fireEvent.change(screen.getByPlaceholderText(/jmukasa/i), { target: { value: 'bad user' } });
    fireEvent.change(screen.getByPlaceholderText(/good or strong password/i), { target: { value: 'GoodPass1' } });
    fireEvent.click(screen.getByRole('button', { name: /cashier/i }));
    fireEvent.click(screen.getByRole('button', { name: /^add user$/i }));

    expect(await screen.findByText(/cannot contain spaces/i)).toBeInTheDocument();
    expect(capturedCreateBody).toBeNull();

    // Now use a username with numbers & special characters
    fireEvent.change(screen.getByPlaceholderText(/jmukasa/i), { target: { value: 'peter#256@pos' } });
    fireEvent.click(screen.getByRole('button', { name: /^add user$/i }));

    await waitFor(() => expect(capturedCreateBody).not.toBeNull());
    expect(capturedCreateBody.username).toBe('peter#256@pos');
    expect(toast.success).toHaveBeenCalled();
  });

  test('Assign User Roles cards expose navy blue dark-mode classes and CSS rules', async () => {
    const toast = { success: vi.fn(), error: vi.fn() };
    mockBaseEndpoints();

    render(
      <UsersTab
        token="owner-tok"
        user={OWNER_USER}
        toast={toast}
        canCreate={true}
        canEdit={true}
        canDelete={true}
        canViewRoles={true}
      />
    );

    await screen.findByTestId('owner-change-password-btn');
    fireEvent.click(screen.getByRole('button', { name: /\+ add user/i }));

    const roleCards = document.querySelectorAll('.user-role-option-card');
    expect(roleCards.length).toBeGreaterThanOrEqual(2);
    expect(document.querySelectorAll('.user-role-option-title').length).toBeGreaterThanOrEqual(2);
    expect(document.querySelectorAll('.user-role-option-desc').length).toBeGreaterThanOrEqual(2);
    expect(document.querySelectorAll('.user-role-option-perm').length).toBeGreaterThan(0);

    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const cssText = fs.readFileSync(path.resolve(currentDir, '../index.css'), 'utf8');
    expect(cssText).toContain('html[data-theme="dark"] .modal-responsive .user-role-option-card');
    expect(cssText).toMatch(/\.user-role-option-title[\s\S]*?\.user-role-option-desc[\s\S]*?\.user-role-option-perm[\s\S]*?color:\s*#0B1F3A\s*!important;/);
  });
});
