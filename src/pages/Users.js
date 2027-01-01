import React, { useState, useEffect, useMemo } from 'react';
import { usePagination, InlinePager } from '../components/ui/Pagination';
import EmptyState from '../components/ui/EmptyState';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import ModuleGuideButtons from '../components/ui/ModuleGuideButtons';
import styles, { supS } from '../styles/dashboardStyles';
import { formatDate } from '../utils/dateFormat';
import {
  getStrength,
  MIN_PASSWORD_STRENGTH,
  STRENGTH_LABEL,
  STRENGTH_COLOR,
  isValidUsername,
} from '../utils/passwordStrength';



// ── Reusable grouped permission picker for custom roles ─────────────────────
function CustomRolePermissionEditor({ permissions, selectedIds, onChange, roleName }) {
  const GROUP_ICONS = {
    products: '📦', categories: '🏷️', suppliers: '🏭', sales: '🧾',
    purchases: '🛒', stock: '📊', users: '👥', roles: '🔐',
  };

  const allIds = Object.values(permissions).flat().map(p => p.id);

  const selectAll = () => onChange(allIds);
  const clearAll = () => onChange([]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <label style={supS.label}>
          {roleName ? `Permissions for "${roleName}" *` : 'Permissions *'}
        </label>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={selectAll}
            style={{ fontSize: 11, padding: '3px 10px', borderRadius: 6, border: '1px solid #7c3aed', background: '#f5f3ff', color: '#7c3aed', cursor: 'pointer', fontWeight: 600 }}>
            Select All
          </button>
          <button type="button" onClick={clearAll}
            style={{ fontSize: 11, padding: '3px 10px', borderRadius: 6, border: '1px solid #e2e8f0', background: '#f8fafc', color: '#64748b', cursor: 'pointer', fontWeight: 600 }}>
            Clear
          </button>
        </div>
      </div>

      <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, overflow: 'hidden' }}>
        {Object.entries(permissions).map(([group, perms], gi) => {
          const groupIds = perms.map(p => p.id);
          const allSel = groupIds.every(id => selectedIds.includes(id));
          const someSel = groupIds.some(id => selectedIds.includes(id));

          const toggleGroup = () => {
            if (allSel) {
              onChange(selectedIds.filter(id => !groupIds.includes(id)));
            } else {
              onChange([...new Set([...selectedIds, ...groupIds])]);
            }
          };

          return (
            <div key={group} style={{ borderBottom: gi < Object.entries(permissions).length - 1 ? '1px solid #f1f5f9' : 'none' }}>
              <button type="button" onClick={toggleGroup} style={{
                width: '100%', display: 'flex', alignItems: 'center', gap: 10,
                padding: '10px 14px', border: 'none', cursor: 'pointer', textAlign: 'left',
                background: allSel ? '#f5f3ff' : someSel ? '#fafbff' : '#fff',
                transition: 'background 0.12s',
              }}>
                <div style={{
                  width: 18, height: 18, borderRadius: 4, flexShrink: 0,
                  border: `2px solid ${allSel ? '#7c3aed' : someSel ? '#a78bfa' : '#cbd5e1'}`,
                  background: allSel ? '#7c3aed' : someSel ? '#ede9fe' : '#fff',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {allSel && <span style={{ color: '#fff', fontSize: 11, lineHeight: 1 }}>✓</span>}
                  {!allSel && someSel && <span style={{ color: '#7c3aed', fontSize: 11, lineHeight: 1, fontWeight: 900 }}>–</span>}
                </div>
                <span style={{ fontSize: 13 }}>{GROUP_ICONS[group] || '⚙️'}</span>
                <span style={{ flex: 1, fontSize: 13, fontWeight: 700, color: '#0f172a', textTransform: 'capitalize' }}>{group}</span>
                <span style={{ fontSize: 11, color: '#94a3b8' }}>
                  {groupIds.filter(id => selectedIds.includes(id)).length}/{perms.length} selected
                </span>
              </button>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '6px 14px 12px 42px' }}>
                {perms.map(p => {
                  const checked = selectedIds.includes(p.id);
                  return (
                    <button key={p.id} type="button"
                      onClick={() => onChange(checked ? selectedIds.filter(id => id !== p.id) : [...selectedIds, p.id])}
                      style={{
                        padding: '5px 12px', borderRadius: 20, fontSize: 12, fontWeight: 500, cursor: 'pointer',
                        border: `1.5px solid ${checked ? '#7c3aed' : '#e2e8f0'}`,
                        background: checked ? '#7c3aed' : '#f8fafc',
                        color: checked ? '#fff' : '#475569',
                        transition: 'all 0.12s',
                      }}>
                      {checked && '✓ '}{p.display_name || p.name}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {selectedIds.length === 0 && (
        <p style={{ fontSize: 12, color: '#94a3b8', margin: 0 }}>Select at least one permission</p>
      )}
      {selectedIds.length > 0 && (
        <p style={{ fontSize: 12, color: '#7c3aed', margin: 0, fontWeight: 500 }}>
          {selectedIds.length} permission{selectedIds.length !== 1 ? 's' : ''} selected
        </p>
      )}
    </div>
  );
}


/* ── SVG Eye Icons for Password Visibility ── */
const EyeIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const EyeOffIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
);

import { API_URL } from '../config/api';

function UsersTab({ token, user: currentUser, toast, onUserUpdate, canCreate = false, canEdit = false, canDelete = false, canViewRoles = false }) {
  const EMPTY_FORM = {
    name: '', username: '', email: '', password: '', password_confirmation: '',
    is_active: true,
    role_ids: [],
    useCustomRole: false,
    customRoleName: '', customRoleDesc: '', customPermIds: [],
    // for editing existing custom role permissions
    editCustomRoleId: null, editCustomPermIds: [],
  };
  const EMPTY_PW_FORM = {
    current_password: '',
    password: '',
    password_confirmation: '',
  };
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState({}); // grouped by category
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const [showChangePwModal, setShowChangePwModal] = useState(false);
  const [pwForm, setPwForm] = useState(EMPTY_PW_FORM);
  const [pwError, setPwError] = useState(null);
  const [pwSaving, setPwSaving] = useState(false);
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null); // holds user object pending deletion
  const [confirmDeleteRole, setConfirmDeleteRole] = useState(null); // holds role object pending deletion
  const [deletingRoleId, setDeletingRoleId] = useState(null);
  const [search, setSearch] = useState('');
  const [loadingUserDetail, setLoadingUserDetail] = useState(false);

  const headers = useMemo(() => ({
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    Accept: 'application/json'
  }), [token]);

  const isOwner = currentUser.roles?.some(r => r.name === 'owner');

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [uRes, rRes, pRes] = await Promise.all([
          fetch(`${API_URL}/users`, { headers }),
          fetch(`${API_URL}/roles`, { headers }),
          fetch(`${API_URL}/permissions`, { headers }),
        ]);
        const uJson = await uRes.json();
        const rJson = await rRes.json();
        const pJson = await pRes.json();
        setUsers(uJson.data || []);
        setRoles(rJson.data || []);
        setPermissions(pJson.data || {});
      } catch { /* silent */ }
      finally { setLoading(false); }
    };
    load();
  }, [headers]);

  const openAdd = () => {
    setEditTarget(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setShowPassword(false);
    setShowModal(true);
  };

  const openChangePassword = () => {
    setPwForm(EMPTY_PW_FORM);
    setPwError(null);
    setShowCurrentPw(false);
    setShowNewPw(false);
    setShowConfirmPw(false);
    setShowChangePwModal(true);
  };

  const handleChangeOwnPassword = async (e) => {
    e.preventDefault();
    setPwError(null);

    if (!pwForm.current_password) {
      setPwError('Please enter your current password.');
      return;
    }
    if (!pwForm.password || pwForm.password.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (getStrength(pwForm.password) < MIN_PASSWORD_STRENGTH) {
      setPwError('New password must be Good or Strong (at least 8 characters and include at least 2 of: uppercase & lowercase letters, numbers, or symbols).');
      return;
    }
    if (pwForm.password !== pwForm.password_confirmation) {
      setPwError('New passwords do not match.');
      return;
    }
    if (pwForm.password === pwForm.current_password) {
      setPwError('New password must be different from your current password.');
      return;
    }

    setPwSaving(true);
    try {
      const res = await fetch(`${API_URL}/users/me/password`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          current_password: pwForm.current_password,
          password: pwForm.password,
          password_confirmation: pwForm.password_confirmation,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        const firstFieldError = json?.errors
          ? Object.values(json.errors).flat().find(Boolean)
          : null;
        setPwError(firstFieldError || json?.message || 'Failed to update password.');
        return;
      }

      toast.success('Password updated', json?.message || 'Your password has been updated successfully.');
      setShowChangePwModal(false);
      setPwForm(EMPTY_PW_FORM);
    } catch {
      setPwError('Could not reach the server.');
    } finally {
      setPwSaving(false);
    }
  };

  // Load full user details (including custom role permissions) before opening edit modal
  const openEdit = async (u) => {
    setFormError(null);
    setShowPassword(false);
    setLoadingUserDetail(true);
    setShowModal(true);
    try {
      const res = await fetch(`${API_URL}/users/${u.id}`, { headers });
      const json = await res.json();
      const fullUser = res.ok && json?.data ? json.data : u;

      // Detect if any of the user's roles is a custom (non-default, tenant-owned) role
      const customRole = (fullUser.roles || []).find(r => r.is_custom);
      const editCustomPermIds = customRole ? (customRole.permissions || []).map(p => p.id) : [];

      setEditTarget(fullUser);
      setForm({
        ...EMPTY_FORM,
        name: fullUser.name ?? u.name ?? '',
        username: fullUser.username ?? u.username ?? '',
        email: fullUser.email ?? u.email ?? '',
        is_active: fullUser.is_active !== undefined ? fullUser.is_active : (u.is_active !== undefined ? u.is_active : true),
        role_ids: (fullUser.roles || []).map(r => r.id),
        editCustomRoleId: customRole ? customRole.id : null,
        editCustomPermIds,
      });
    } catch {
      setEditTarget(u);
      setForm({ ...EMPTY_FORM, name: u.name, username: u.username || '', email: u.email || '', is_active: u.is_active !== undefined ? u.is_active : true, role_ids: (u.roles || []).map(r => r.id) });
    } finally {
      setLoadingUserDetail(false);
    }
  };

  const toggleRole = (id) => {
    setForm(f => ({
      ...f,
      role_ids: f.role_ids.includes(id) ? f.role_ids.filter(r => r !== id) : [...f.role_ids, id],
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Custom validation
    if (!form.name.trim()) {
      setFormError('User name is required');
      return;
    }
    if (form.name.trim().length < 2) {
      setFormError('User name must be at least 2 characters');
      return;
    }

    const cleanEmail = form.email.trim();
    const cleanUsername = form.username.trim();

    // Staff must have at least one identifier to log in (Username or Email)
    if (!cleanEmail && !cleanUsername) {
      setFormError('Please provide either a staff username or an email address for login.');
      return;
    }

    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Please enter a valid email address');
      return;
    }

    if (cleanUsername && (cleanUsername.length < 3 || cleanUsername.length > 30)) {
      setFormError('Username must be between 3 and 30 characters.');
      return;
    }

    if (cleanUsername && !isValidUsername(cleanUsername)) {
      setFormError('Username cannot contain spaces. Letters, numbers, and special characters are allowed.');
      return;
    }

    const isEditingSelf = !!editTarget && editTarget.id === currentUser.id;

    if (!editTarget && !form.password) {
      setFormError('Password is required for new users');
      return;
    }
    if (form.password && form.password.length < 8) {
      setFormError('Password must be at least 8 characters');
      return;
    }
    if (form.password && getStrength(form.password) < MIN_PASSWORD_STRENGTH) {
      setFormError('Password must be Good or Strong (at least 8 characters and include at least 2 of: uppercase & lowercase letters, numbers, or symbols).');
      return;
    }
    if (isEditingSelf && form.password && form.password !== form.password_confirmation) {
      setFormError('New passwords do not match.');
      return;
    }

    // ── ADD USER: Custom role path (atomic endpoint) ──────────────────────────
    if (!editTarget && form.useCustomRole) {
      if (!form.customRoleName.trim()) { setFormError('Please enter a name for the custom role.'); return; }
      if (form.customPermIds.length === 0) { setFormError('Please select at least one permission for the custom role.'); return; }
      setSaving(true);
      setFormError(null);
      try {
        const res = await fetch(`${API_URL}/users/with-custom-role`, {
          method: 'POST', headers,
          body: JSON.stringify({
            name: form.name.trim(),
            username: cleanUsername || null,
            email: cleanEmail || null,
            password: form.password,
            role_name: form.customRoleName.trim(),
            role_description: form.customRoleDesc.trim() || null,
            permission_ids: form.customPermIds,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          if (res.status === 403 && json?.code === 'USER_LIMIT_REACHED') {
            setShowModal(false);
          }
          const firstFieldError = json?.errors
            ? Object.values(json.errors).flat().find(Boolean)
            : null;
          setFormError(firstFieldError || json?.message || 'Failed to create user with custom role.');
          return;
        }

        const newUser = json.data;
        const newRole = json.data.custom_role;
        setUsers(prev => [...prev, newUser]);
        if (newRole) setRoles(prev => [...prev, newRole]);
        toast.success('User added', `"${newUser.name}" has been added with custom role "${newRole?.name || form.customRoleName}".`);
        setShowModal(false);
      } catch { setFormError('Could not reach the server.'); }
      finally { setSaving(false); }
      return;
    }

    // ── ADD USER: Standard role path ─────────────────────────────────────────
    if (!editTarget && !form.useCustomRole && form.role_ids.length === 0) {
      setFormError('Please assign at least one role.');
      return;
    }

    // ── EDIT USER ─────────────────────────────────────────────────────────────
    setSaving(true);
    setFormError(null);
    try {
      const isEdit = !!editTarget;

      // If editing and there's a custom role with changed permissions, update them first
      if (isEdit && form.editCustomRoleId && isOwner) {
        const permRes = await fetch(`${API_URL}/users/${editTarget.id}/custom-role-permissions`, {
          method: 'PUT', headers,
          body: JSON.stringify({
            role_id: form.editCustomRoleId,
            permission_ids: form.editCustomPermIds,
          }),
        });
        const permJson = await permRes.json();
        if (!permRes.ok) { setFormError(permJson?.message || 'Failed to update custom role permissions.'); setSaving(false); return; }
      }

      const body = isEdit
        ? {
            name: form.name.trim(),
            username: cleanUsername || null,
            email: cleanEmail || null,
            is_active: isEditingSelf ? true : form.is_active,
            ...(isEditingSelf ? {} : { role_ids: form.role_ids }),
            ...(form.password ? { password: form.password } : {})
          }
        : {
            name: form.name.trim(),
            username: cleanUsername || null,
            email: cleanEmail || null,
            is_active: form.is_active,
            password: form.password,
            role_ids: form.role_ids
          };

      const res = await fetch(`${API_URL}/users${isEdit ? `/${editTarget.id}` : ''}`, {
        method: isEdit ? 'PUT' : 'POST',
        headers,
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        if (res.status === 403 && json?.code === 'USER_LIMIT_REACHED') {
          setShowModal(false);
        }
        const firstFieldError = json?.errors
          ? Object.values(json.errors).flat().find(Boolean)
          : null;
        setFormError(firstFieldError || json?.message || 'Something went wrong.');
        return;
      }

      if (isEdit) {
        setUsers(prev => prev.map(u => u.id === editTarget.id ? json.data : u));
        if (isEditingSelf && onUserUpdate) {
          const updatedSelf = {
            ...currentUser,
            name: json.data.name,
            username: json.data.username,
            email: json.data.email,
          };
          try { localStorage.setItem('user', JSON.stringify(updatedSelf)); } catch { /* ignore */ }
          onUserUpdate(updatedSelf);
        }
      } else {
        setUsers(prev => [...prev, json.data]);
      }
      toast.success(
        isEdit ? (isEditingSelf && form.password ? 'Account & password updated' : 'User updated') : 'User added',
        `"${json.data.name}" has been ${isEdit ? 'updated' : 'added'}.`
      );
      setShowModal(false);
    } catch { setFormError('Could not reach the server.'); }
    finally { setSaving(false); }
  };

  const handleDelete = async (u) => {
    setDeletingId(u.id);
    try {
      const res = await fetch(`${API_URL}/users/${u.id}`, { method: 'DELETE', headers });
      if (!res.ok) { const j = await res.json(); toast.error('Delete failed', j?.message || 'Failed to delete user.'); return; }
      setUsers(prev => prev.filter(x => x.id !== u.id));
      toast.success('User deleted', `"${u.name}" has been removed.`);
    } catch { toast.error('Delete failed', 'Could not reach the server.'); }
    finally { setDeletingId(null); setConfirmDelete(null); }
  };

  const handleDeleteRole = async (role) => {
    setDeletingRoleId(role.id);
    try {
      const res = await fetch(`${API_URL}/roles/${role.id}`, { method: 'DELETE', headers });
      if (!res.ok) { const j = await res.json(); toast.error('Delete failed', j?.message || 'Failed to delete role.'); return; }
      setRoles(prev => prev.filter(r => r.id !== role.id));
      // Also clear the role from any users displayed in the table
      setUsers(prev => prev.map(u => ({ ...u, roles: (u.roles || []).filter(r => r.id !== role.id) })));
      toast.success('Role deleted', `"${role.name}" has been removed.`);
    } catch { toast.error('Delete failed', 'Could not reach the server.'); }
    finally { setDeletingRoleId(null); setConfirmDeleteRole(null); }
  };

  const handleToggleStatus = async (userId, isCurrentlyActive) => {
    setTogglingId(userId);
    const endpoint = isCurrentlyActive
      ? `${API_URL}/users/${userId}/disable`
      : `${API_URL}/users/${userId}/enable`;
    try {
      const res = await fetch(endpoint, { method: 'POST', headers });
      const json = await res.json();
      if (!res.ok) {
        toast.error('Action failed', json?.message || 'Could not update user status.');
        return;
      }
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, is_active: !isCurrentlyActive } : u));
      toast.success(isCurrentlyActive ? 'User disabled' : 'User enabled', json?.message || `User has been ${isCurrentlyActive ? 'disabled' : 'enabled'}.`);
    } catch {
      toast.error('Action failed', 'Could not reach the server.');
    } finally {
      setTogglingId(null);
    }
  };

  const filtered = users.filter(u =>
    u.name?.toLowerCase().includes(search.toLowerCase()) ||
    u.email?.toLowerCase().includes(search.toLowerCase()) ||
    u.username?.toLowerCase().includes(search.toLowerCase())
  );
  const { paged: pagedUsers, page: uPage, setPage: setUPage, totalPages: uTotalPages, total: uTotal, pageSize: uPageSize } = usePagination(filtered);

  const isEditingSelf = !!editTarget && editTarget.id === currentUser.id;
  const formPasswordStrength = getStrength(form.password);
  const changePwStrength = getStrength(pwForm.password);

  const roleColors = { owner: '#7c3aed', admin: '#2563eb', manager: '#0891b2', cashier: '#16a34a' };
  const getRoleColor = (name) => roleColors[name] || '#64748b';

  return (
    <div style={styles.pageContainer}>
      <div className="section-hero" style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #1e3a5f 100%)',
        borderRadius: 0, padding: '28px 32px', marginBottom: 28,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16,
        boxShadow: '0 4px 24px rgba(15,23,42,0.14)',
      }}>
        <div>
          <p style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Administration</p>
          <h1 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 700, color: '#f8fafc', letterSpacing: '-0.3px' }}>User Management</h1>
          <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>Manage team members and their access roles</p>
          <ModuleGuideButtons moduleId="users" variant="light" />
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {users.length > 0 && (
            <input data-testid="users-search-input" style={{ padding: '9px 14px', borderRadius: 0, border: '1px solid #334155', background: '#1e293b', color: '#f1f5f9', fontSize: 13, outline: 'none', width: 220 }}
              placeholder="Search users…" value={search} onChange={e => setSearch(e.target.value)} />
          )}
          {isOwner && (
            <button
              type="button"
              data-testid="owner-change-password-btn"
              onClick={openChangePassword}
              style={{
                padding: '9px 16px', borderRadius: 0, border: '1px solid #cbd5e1',
                background: '#ffffff', color: '#0B1F3A', cursor: 'pointer',
                fontSize: 13, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 8,
              }}
              onMouseEnter={e => { e.currentTarget.style.background = '#800020'; e.currentTarget.style.color = '#ffffff'; e.currentTarget.style.borderColor = '#800020'; }}
              onMouseLeave={e => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.color = '#0B1F3A'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
            >
              <i className="fa-solid fa-key" aria-hidden="true" />
              <span>Change My Password</span>
            </button>
          )}
          {canCreate && (
            <button onClick={openAdd} style={{ padding: '9px 20px', borderRadius: 0, border: 'none', background: '#4f46e5', color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}
              onMouseEnter={e => e.currentTarget.style.background = '#4338ca'}
              onMouseLeave={e => e.currentTarget.style.background = '#4f46e5'}>
              + Add User
            </button>
          )}
        </div>
      </div>
      {/* Users table */}

      <div style={styles.contentCard}>
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>Loading users…</div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title={search ? 'No users match your search' : 'No users yet'}
            description={search ? 'Try a different name or email.' : 'Add team members to get started.'}
            actionLabel={search ? 'Clear Search' : 'Add First User'}
            onAction={search ? () => setSearch('') : openAdd}
          />
        ) : (
          <>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #f1f5f9' }}>
                  {['User', 'Username', 'Email', 'Status', 'Roles', 'Joined', ...(canEdit || canDelete || isOwner ? ['Actions'] : [])].map(h => (
                    <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pagedUsers.map(u => (
                  <tr key={u.id} style={{ borderBottom: '1px solid #f8fafc', opacity: u.is_active === false ? 0.65 : 1 }}>
                    {/* Avatar + Name */}
                    <td style={{ padding: '14px 14px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{
                          width: 36, height: 36, borderRadius: '50%', background: u.is_active === false ? '#f1f5f9' : '#ede9fe',
                          color: u.is_active === false ? '#64748b' : '#7c3aed', fontWeight: 700, fontSize: 15,
                          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                        }}>
                          {u.name?.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, color: '#0f172a', fontSize: 14 }}>{u.name}</div>
                          {u.id === currentUser.id && (
                            <span style={{ fontSize: 11, color: '#7c3aed', fontWeight: 500 }}>You</span>
                          )}
                        </div>
                      </div>
                    </td>
                    {/* Username */}
                    <td style={{ padding: '14px 14px', color: '#475569', fontSize: 13, fontFamily: 'monospace' }}>
                      {u.username ? (u.username.startsWith('@') ? u.username : `@${u.username}`) : <span style={{ color: '#cbd5e1' }}>—</span>}
                    </td>
                    {/* Email */}
                    <td style={{ padding: '14px 14px', color: '#475569', fontSize: 14 }}>
                      {u.email ? u.email : (
                        <span style={{ color: '#94a3b8', fontStyle: 'italic', fontSize: 12 }}>
                          No email {u.username ? `(login via @${u.username})` : ''}
                        </span>
                      )}
                    </td>
                    {/* Status */}
                    <td style={{ padding: '14px 14px' }}>
                      <span data-testid="user-status-badge" style={{
                        padding: '3px 10px', borderRadius: 0, display: 'inline-block', fontSize: 12, fontWeight: 600,
                        background: u.is_active !== false ? '#dcfce7' : '#fee2e2',
                        color: u.is_active !== false ? '#166534' : '#991b1b',
                        border: `1px solid ${u.is_active !== false ? '#bbf7d0' : '#fecaca'}`,
                      }}>
                        {u.is_active !== false ? '● Active' : '○ Disabled'}
                      </span>
                    </td>
                    {/* Roles */}
                    <td style={{ padding: '14px 14px' }}>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                        {(u.roles || []).length > 0 ? u.roles.map(r => (
                          <span key={r.id} data-testid="user-role-badge" style={{
                            padding: '3px 10px', borderRadius: 0, display: 'inline-block', fontSize: 12, fontWeight: 600,
                            background: getRoleColor(r.name) + '18', color: getRoleColor(r.name),
                            border: `1px solid ${getRoleColor(r.name)}40`,
                          }}>{r.name}</span>
                        )) : <span style={{ color: '#94a3b8', fontSize: 13 }}>No role</span>}
                      </div>
                    </td>
                    {/* Joined */}
                    <td style={{ padding: '14px 14px', color: '#94a3b8', fontSize: 13 }}>
                      {u.created_at ? formatDate(u.created_at) : '—'}
                    </td>
                    {/* Actions */}
                    {(canEdit || canDelete || isOwner) && (
                      <td style={{ padding: '14px 14px' }}>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          {isOwner && u.id === currentUser.id && (
                            <button
                              type="button"
                              data-testid="owner-row-change-password-btn"
                              onClick={openChangePassword}
                              style={{
                                padding: '5px 12px', borderRadius: 0, border: '1px solid #800020',
                                background: '#fdf2f4', color: '#800020', cursor: 'pointer', fontSize: 13, fontWeight: 600,
                                display: 'inline-flex', alignItems: 'center', gap: 6,
                              }}
                            >
                              <i className="fa-solid fa-key" aria-hidden="true" />
                              <span>Change Password</span>
                            </button>
                          )}
                          {canEdit && (
                            <button onClick={() => openEdit(u)} style={{
                              padding: '5px 12px', borderRadius: 6, border: '1px solid #3b82f6',
                              background: '#eff6ff', color: '#3b82f6', cursor: 'pointer', fontSize: 13, fontWeight: 500,
                            }}>Edit</button>
                          )}
                          {canDelete && u.id !== currentUser.id && (isOwner || !u.roles?.some(r => r.name === 'owner')) && (
                            <button onClick={() => setConfirmDelete(u)} disabled={deletingId === u.id} style={{
                              padding: '5px 12px', borderRadius: 6, border: '1px solid #ef4444',
                              background: '#fef2f2', color: '#ef4444', cursor: 'pointer', fontSize: 13, fontWeight: 500,
                            }}>
                              {deletingId === u.id ? '…' : 'Delete'}
                            </button>
                          )}
                          {isOwner && u.id !== currentUser.id && !u.roles?.some(r => r.name === 'owner') && (
                            u.is_active !== false ? (
                              <button
                                onClick={() => handleToggleStatus(u.id, true)}
                                disabled={togglingId === u.id}
                                style={{
                                  padding: '5px 12px', borderRadius: 6, border: '1px solid #f59e0b',
                                  background: '#fffbeb', color: '#b45309', cursor: togglingId === u.id ? 'not-allowed' : 'pointer',
                                  fontSize: 13, fontWeight: 500, opacity: togglingId === u.id ? 0.6 : 1,
                                }}
                              >
                                {togglingId === u.id ? '…' : 'Disable'}
                              </button>
                            ) : (
                              <button
                                onClick={() => handleToggleStatus(u.id, false)}
                                disabled={togglingId === u.id}
                                style={{
                                  padding: '5px 12px', borderRadius: 6, border: '1px solid #16a34a',
                                  background: '#f0fdf4', color: '#15803d', cursor: togglingId === u.id ? 'not-allowed' : 'pointer',
                                  fontSize: 13, fontWeight: 500, opacity: togglingId === u.id ? 0.6 : 1,
                                }}
                              >
                                {togglingId === u.id ? '…' : 'Enable'}
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            <InlinePager page={uPage} totalPages={uTotalPages} total={uTotal} pageSize={uPageSize} setPage={setUPage} />
          </>
        )}
      </div>

      {/* ── Roles section (visible to anyone with canViewRoles; delete only for owners) ─── */}
      {canViewRoles && (
        <div style={{ marginTop: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Roles</h2>
              <p style={{ margin: '3px 0 0', fontSize: 13, color: '#64748b' }}>All roles available in this business — default system roles cannot be deleted.</p>
            </div>
          </div>
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 0, overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}>
            {roles.length === 0 ? (
              <div style={{ padding: '32px 24px', textAlign: 'center', color: '#94a3b8', fontSize: 14 }}>
                No custom roles yet. Create one by adding a user with a custom role.
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #f1f5f9' }}>
                    {['Role Name', 'Type', 'Description', 'Assigned To', ...(isOwner ? ['Actions'] : [])].map(h => (
                      <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {roles.map(role => {
                    const assignedUsers = users.filter(u => (u.roles || []).some(r => r.id === role.id));
                    return (
                      <tr key={role.id} style={{ borderBottom: '1px solid #f8fafc' }}>
                        <td style={{ padding: '13px 16px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontSize: 15 }}>{role.is_default ? '🛡️' : '✨'}</span>
                            <span style={{ fontWeight: 600, color: '#0f172a', fontSize: 14 }}>{role.name}</span>
                          </div>
                        </td>
                        <td style={{ padding: '13px 16px' }}>
                          <span data-testid="role-type-badge" style={{
                            padding: '2px 10px', borderRadius: 0, display: 'inline-block', fontSize: 12, fontWeight: 600,
                            background: role.is_default ? '#ede9fe' : '#f0fdf4',
                            color: role.is_default ? '#7c3aed' : '#16a34a',
                          }}>
                            {role.is_default ? 'System' : 'Custom'}
                          </span>
                        </td>
                        <td style={{ padding: '13px 16px', color: '#475569', fontSize: 13 }}>{role.description || <span style={{ color: '#cbd5e1' }}>—</span>}</td>
                        <td style={{ padding: '13px 16px' }}>
                          {assignedUsers.length === 0 ? (
                            <span style={{ color: '#94a3b8', fontSize: 13 }}>Unassigned</span>
                          ) : (
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {assignedUsers.map(u => (
                                <span key={u.id} data-testid="role-assigned-badge" style={{ padding: '2px 9px', borderRadius: 0, display: 'inline-block', fontSize: 12, fontWeight: 500, background: '#f1f5f9', color: '#475569' }}>
                                  {u.name}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        {isOwner && (
                          <td style={{ padding: '13px 16px' }}>
                            {!role.is_default && (
                              <button
                                onClick={() => setConfirmDeleteRole(role)}
                                disabled={deletingRoleId === role.id}
                                style={{
                                  padding: '5px 12px', borderRadius: 6, border: '1px solid #ef4444',
                                  background: '#fef2f2', color: '#ef4444', cursor: 'pointer', fontSize: 13, fontWeight: 500,
                                  opacity: deletingRoleId === role.id ? 0.6 : 1,
                                }}
                              >
                                {deletingRoleId === role.id ? '…' : 'Delete'}
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Delete Role Confirmation Modal */}
      <Modal
        isOpen={!!confirmDeleteRole}
        onClose={() => setConfirmDeleteRole(null)}
        title="Delete Custom Role"
        size="sm"
        footer={
          <div style={{ display: 'flex', gap: 10, width: '100%', justifyContent: 'flex-end' }}>
            <Button variant="secondary" onClick={() => setConfirmDeleteRole(null)} style={{ minWidth: 90 }}>Cancel</Button>
            <Button
              variant="danger"
              loading={deletingRoleId === confirmDeleteRole?.id}
              onClick={() => handleDeleteRole(confirmDeleteRole)}
              style={{ minWidth: 120 }}
            >
              Delete Role
            </Button>
          </div>
        }
      >
        {confirmDeleteRole && (
          <div style={{ padding: '8px 0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 18 }}>
              <div style={{ width: 46, height: 46, borderRadius: '50%', background: '#fef2f2', border: '2px solid #fecaca', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0 }}>
                🗑️
              </div>
              <div>
                <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Delete "{confirmDeleteRole.name}"?</p>
                <p style={{ margin: '3px 0 0', fontSize: 13, color: '#64748b' }}>{confirmDeleteRole.description || 'Custom role'}</p>
              </div>
            </div>
            {users.filter(u => (u.roles || []).some(r => r.id === confirmDeleteRole.id)).length > 0 && (
              <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: '#92400e', marginBottom: 12 }}>
                ⚠️ This role is currently assigned to {users.filter(u => (u.roles || []).some(r => r.id === confirmDeleteRole.id)).length} user(s). They will lose this role immediately.
              </div>
            )}
            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '12px 14px', fontSize: 13, color: '#b91c1c' }}>
              ⚠️ This action is permanent and cannot be undone.
            </div>
          </div>
        )}
      </Modal>

      {/* Delete User Confirmation Modal */}
      <Modal
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title="Delete User"
        size="sm"
        footer={
          <div style={{ display: 'flex', gap: 10, width: '100%', justifyContent: 'flex-end' }}>
            <Button variant="secondary" onClick={() => setConfirmDelete(null)} style={{ minWidth: 90 }}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deletingId === confirmDelete?.id}
              onClick={() => handleDelete(confirmDelete)}
              style={{ minWidth: 110 }}
            >
              Delete
            </Button>
          </div>
        }
      >
        {confirmDelete && (
          <div style={{ padding: '8px 0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 18 }}>
              <div style={{ width: 46, height: 46, borderRadius: '50%', background: '#fef2f2', border: '2px solid #fecaca', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0 }}>
                🗑️
              </div>
              <div>
                <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Delete "{confirmDelete.name}"?</p>
                <p style={{ margin: '3px 0 0', fontSize: 13, color: '#64748b' }}>{confirmDelete.email}</p>
              </div>
            </div>
            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '12px 14px', fontSize: 13, color: '#b91c1c' }}>
              ⚠️ This action is permanent. The user will lose access immediately and cannot be recovered.
            </div>
          </div>
        )}
      </Modal>

      {/* Owner Change My Password Modal */}
      <Modal
        isOpen={showChangePwModal}
        onClose={() => setShowChangePwModal(false)}
        title="Change My Password"
        size="md"
      >
        <form onSubmit={handleChangeOwnPassword} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <p style={{ margin: 0, fontSize: 13, color: '#475569', lineHeight: 1.5 }}>
            Update your owner account password. Your new password must be rated <strong>Good</strong> or <strong>Strong</strong> (at least 8 characters with at least 2 of: uppercase &amp; lowercase letters, numbers, or symbols).
          </p>

          {/* Current Password */}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <label htmlFor="owner-current-password" style={supS.label}>
              Current Password <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                id="owner-current-password"
                style={{ ...supS.input, borderRadius: 0, paddingRight: 44 }}
                type={showCurrentPw ? 'text' : 'password'}
                placeholder="Enter your current password"
                value={pwForm.current_password}
                onChange={e => setPwForm(f => ({ ...f, current_password: e.target.value }))}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                onClick={() => setShowCurrentPw(v => !v)}
                aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                style={{
                  position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer', color: '#64748b',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 6,
                }}
              >
                {showCurrentPw ? <EyeOffIcon /> : <EyeIcon />}
              </button>
            </div>
          </div>

          {/* New Password */}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <label htmlFor="owner-new-password" style={supS.label}>
              New Password <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                id="owner-new-password"
                style={{ ...supS.input, borderRadius: 0, paddingRight: 44 }}
                type={showNewPw ? 'text' : 'password'}
                placeholder="Enter a new password (min. 8 characters)"
                value={pwForm.password}
                onChange={e => setPwForm(f => ({ ...f, password: e.target.value }))}
                autoComplete="new-password"
                required
              />
              <button
                type="button"
                onClick={() => setShowNewPw(v => !v)}
                aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                style={{
                  position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer', color: '#64748b',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 6,
                }}
              >
                {showNewPw ? <EyeOffIcon /> : <EyeIcon />}
              </button>
            </div>
            {pwForm.password && (
              <div className="strength-wrap" style={{ marginTop: 6 }}>
                <div className="strength-bars">
                  {[1, 2, 3, 4].map(i => (
                    <div
                      key={i}
                      className="strength-bar"
                      style={{ backgroundColor: i <= changePwStrength ? STRENGTH_COLOR[changePwStrength] : undefined }}
                    />
                  ))}
                </div>
                <span className="strength-label" style={{ color: STRENGTH_COLOR[changePwStrength] }}>
                  {STRENGTH_LABEL[changePwStrength]} password
                  {changePwStrength < MIN_PASSWORD_STRENGTH
                    ? ' — must be Good or Strong (8+ chars with at least 2 of: upper & lowercase, numbers, symbols)'
                    : ''}
                </span>
              </div>
            )}
          </div>

          {/* Confirm New Password */}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <label htmlFor="owner-confirm-password" style={supS.label}>
              Confirm New Password <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                id="owner-confirm-password"
                style={{ ...supS.input, borderRadius: 0, paddingRight: 44 }}
                type={showConfirmPw ? 'text' : 'password'}
                placeholder="Re-enter your new password"
                value={pwForm.password_confirmation}
                onChange={e => setPwForm(f => ({ ...f, password_confirmation: e.target.value }))}
                autoComplete="new-password"
                required
              />
              <button
                type="button"
                onClick={() => setShowConfirmPw(v => !v)}
                aria-label={showConfirmPw ? 'Hide confirm password' : 'Show confirm password'}
                style={{
                  position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer', color: '#64748b',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 6,
                }}
              >
                {showConfirmPw ? <EyeOffIcon /> : <EyeIcon />}
              </button>
            </div>
          </div>

          {pwError && (
            <div role="alert" style={{ padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 0, color: '#b91c1c', fontSize: 13 }}>
              {pwError}
            </div>
          )}

          <div style={{ display: 'flex', gap: 12, paddingTop: 8, borderTop: '1px solid #f1f5f9', marginTop: 4 }}>
            <Button type="button" variant="secondary" onClick={() => setShowChangePwModal(false)} style={{ flex: 1, borderRadius: 0 }}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={pwSaving} style={{ flex: 1, borderRadius: 0 }}>
              {pwSaving ? 'Updating…' : 'Update Password'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={isEditingSelf ? 'Edit My Account' : editTarget ? 'Edit User' : 'Add New User'}
        size="lg"
      >
        {loadingUserDetail ? (
          <div style={{ padding: 48, textAlign: 'center', color: '#94a3b8' }}>
            <div style={{ width: 32, height: 32, border: '3px solid #e2e8f0', borderTop: '3px solid #7c3aed', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 12px' }} />
            Loading user details…
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            {/* Row 1: Name + Username */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <label style={supS.label}>
                  {isEditingSelf ? 'Full Name' : 'Staff Full Name'} <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input style={supS.input} placeholder="e.g., John Mukasa" value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <label style={supS.label}>
                  {isEditingSelf ? 'Username' : 'Staff Username'} {form.email?.trim() ? <span style={{ fontSize: 11, fontWeight: 400, color: '#64748b' }}>(Optional)</span> : <span style={{ color: '#ef4444' }}>* (Required if no email)</span>}
                </label>
                <input style={supS.input} placeholder="e.g., jmukasa, john256, or john_#1" value={form.username}
                  onChange={e => setForm(f => ({ ...f, username: e.target.value }))} />
                <span style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
                  Letters, numbers, and special characters are allowed (3–30 chars, no spaces). Once used, a username cannot be reused.
                </span>
              </div>
            </div>

            {/* Row 2: Email + Account Status */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <label style={supS.label}>
                  {isEditingSelf ? 'Email Address' : 'Staff Email Address'} {form.username?.trim() ? <span style={{ fontSize: 11, fontWeight: 400, color: '#64748b' }}>(Optional)</span> : <span style={{ color: '#ef4444' }}>* (Required if no username)</span>}
                </label>
                <input style={supS.input} type="email" placeholder="staff@zziwa.com (leave blank if none)" value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
                <span style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
                  Optional if a username is provided above.
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <label style={supS.label}>Account Access Status</label>
                <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                  <button
                    type="button"
                    onClick={() => setForm(f => ({ ...f, is_active: true }))}
                    style={{
                      flex: 1, padding: '8px 0', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer',
                      border: `1.5px solid ${form.is_active ? '#16a34a' : '#cbd5e1'}`,
                      background: form.is_active ? '#dcfce7' : '#fff',
                      color: form.is_active ? '#166534' : '#64748b',
                    }}
                  >
                    ● Enabled
                  </button>
                  <button
                    type="button"
                    disabled={isEditingSelf}
                    title={isEditingSelf ? 'You cannot disable your own account' : undefined}
                    onClick={() => { if (!isEditingSelf) setForm(f => ({ ...f, is_active: false })); }}
                    style={{
                      flex: 1, padding: '8px 0', borderRadius: 8, fontSize: 13, fontWeight: 600,
                      cursor: isEditingSelf ? 'not-allowed' : 'pointer',
                      opacity: isEditingSelf ? 0.45 : 1,
                      border: `1.5px solid ${!form.is_active ? '#dc2626' : '#cbd5e1'}`,
                      background: !form.is_active ? '#fee2e2' : '#fff',
                      color: !form.is_active ? '#991b1b' : '#64748b',
                    }}
                  >
                    ○ Disabled
                  </button>
                </div>
              </div>
            </div>

            {/* Password with Eye Icon Visibility Toggle */}
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <label style={{ ...supS.label, marginBottom: 0 }}>
                  {editTarget ? 'New Password (Leave blank to keep current)' : 'Assign Password (Required)'} {!editTarget && <span style={{ color: '#ef4444' }}>*</span>}
                </label>
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: '2px 6px',
                    cursor: 'pointer',
                    fontSize: 12,
                    fontWeight: 600,
                    color: '#4f46e5',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                    borderRadius: 4,
                  }}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                  <span>{showPassword ? 'Hide Password' : 'Show Password'}</span>
                </button>
              </div>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  style={{ ...supS.input, paddingRight: 44 }}
                  type={showPassword ? 'text' : 'password'}
                  placeholder={editTarget ? '••••••••' : 'Min. 8 chars (Good or Strong password)'}
                  value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  required={!editTarget}
                  minLength={editTarget ? 0 : 8}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  style={{
                    position: 'absolute',
                    right: 10,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: '#64748b',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 6,
                    borderRadius: 6,
                    transition: 'color 0.15s ease',
                  }}
                  onMouseEnter={e => e.currentTarget.style.color = '#0f172a'}
                  onMouseLeave={e => e.currentTarget.style.color = '#64748b'}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
              {form.password && (
                <div className="strength-wrap" style={{ marginTop: 6 }}>
                  <div className="strength-bars">
                    {[1, 2, 3, 4].map(i => (
                      <div
                        key={i}
                        className="strength-bar"
                        style={{ backgroundColor: i <= formPasswordStrength ? STRENGTH_COLOR[formPasswordStrength] : undefined }}
                      />
                    ))}
                  </div>
                  <span className="strength-label" style={{ color: STRENGTH_COLOR[formPasswordStrength] }}>
                    {STRENGTH_LABEL[formPasswordStrength]} password
                    {formPasswordStrength < MIN_PASSWORD_STRENGTH
                      ? ' — must be Good or Strong (8+ chars with at least 2 of: upper & lowercase, numbers, symbols)'
                      : ''}
                  </span>
                </div>
              )}
              <span style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
                {showPassword
                  ? 'Password is visible so you can note it down or verify it.'
                  : 'Click the eye icon to verify or reveal the password.'}
              </span>
            </div>

            {isEditingSelf && form.password && (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <label htmlFor="edit-self-confirm-password" style={supS.label}>
                  Confirm New Password <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  id="edit-self-confirm-password"
                  style={supS.input}
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Re-enter your new password"
                  value={form.password_confirmation}
                  onChange={e => setForm(f => ({ ...f, password_confirmation: e.target.value }))}
                  required
                />
              </div>
            )}

            {/* Role Mode Toggle — only shown when adding a new user (owners only can create custom roles) */}
            {!editTarget && isOwner && (
              <div style={{ display: 'flex', gap: 0, borderRadius: 10, border: '1px solid #e2e8f0', overflow: 'hidden' }}>
                <button
                  type="button"
                  onClick={() => setForm(f => ({ ...f, useCustomRole: false, customRoleName: '', customRoleDesc: '', customPermIds: [] }))}
                  style={{
                    flex: 1, padding: '10px 0', fontSize: 13, fontWeight: 600, cursor: 'pointer',
                    border: 'none', borderRight: '1px solid #e2e8f0',
                    background: !form.useCustomRole ? '#4f46e5' : '#f8fafc',
                    color: !form.useCustomRole ? '#fff' : '#64748b',
                    transition: 'all 0.15s',
                  }}
                >
                  🎭 Predefined Role
                </button>
                <button
                  type="button"
                  onClick={() => setForm(f => ({ ...f, useCustomRole: true, role_ids: [] }))}
                  style={{
                    flex: 1, padding: '10px 0', fontSize: 13, fontWeight: 600, cursor: 'pointer',
                    border: 'none',
                    background: form.useCustomRole ? '#7c3aed' : '#f8fafc',
                    color: form.useCustomRole ? '#fff' : '#64748b',
                    transition: 'all 0.15s',
                  }}
                >
                  ✨ Custom Role
                </button>
              </div>
            )}

            {/* ── PREDEFINED ROLE PICKER ── */}
            {(!form.useCustomRole || editTarget) && !(editTarget && form.editCustomRoleId) && !isEditingSelf && (<div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label style={supS.label}>Assign User Roles (Required)</label>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {roles.map(r => {
                  const selected = form.role_ids.includes(r.id);
                  const color = getRoleColor(r.name);

                  const ROLE_META = {
                    owner: { icon: '👑', desc: 'Full access to everything — settings, users, all reports, all data.', perms: ['Manage users & roles', 'All reports & analytics', 'View & edit all sales', 'Manage products & inventory', 'Manage suppliers & customers', 'All purchases'] },
                    admin: { icon: '🛡️', desc: 'Same as owner except cannot delete the owner account.', perms: ['Manage users & roles', 'All reports & analytics', 'View & edit all sales', 'Manage products & inventory', 'Manage suppliers & customers', 'All purchases'] },
                    manager: { icon: '📋', desc: 'Operational access — can see all sales, run reports, manage stock.', perms: ['View all sales (any staff)', 'Daily, weekly, monthly & yearly reports', 'Manage products & inventory', 'Manage suppliers & customers', 'View purchases'] },
                    cashier: { icon: '🧾', desc: 'POS-only access — can process sales and view only their own transactions.', perms: ['Process sales (POS)', 'View own sales only', 'View products & stock levels', 'View customers'] },
                  };

                  const meta = ROLE_META[r.name?.toLowerCase()] || { icon: '👤', desc: r.description || 'Custom role.', perms: [] };

                  return (
                    <button
                      key={r.id}
                      type="button"
                      className={`user-role-option-card${selected ? ' is-selected' : ''}`}
                      onClick={() => toggleRole(r.id)}
                      style={{
                        display: 'flex', alignItems: 'flex-start', gap: 14,
                        padding: '14px 16px', borderRadius: 0, cursor: 'pointer', textAlign: 'left',
                        border: `2px solid ${selected ? color : '#e2e8f0'}`,
                        background: selected ? color + '0d' : '#fafbff',
                        transition: 'all 0.15s',
                        width: '100%',
                      }}
                    >
                      <div style={{
                        width: 22, height: 22, borderRadius: '50%', flexShrink: 0, marginTop: 1,
                        border: `2px solid ${selected ? color : '#cbd5e1'}`,
                        background: selected ? color : '#fff',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        transition: 'all 0.15s',
                      }}>
                        {selected && <span className="user-role-option-check" style={{ color: '#fff', fontSize: 12, lineHeight: 1 }}>✓</span>}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <span style={{ fontSize: 16 }}>{meta.icon}</span>
                          <span className="user-role-option-title" style={{ fontSize: 14, fontWeight: 700, color: selected ? color : '#0f172a', textTransform: 'capitalize' }}>{r.name}</span>
                          {selected && <span className="user-role-option-selected-badge" style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 10, background: color + '20', color, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Selected</span>}
                        </div>
                        <p className="user-role-option-desc" style={{ margin: '0 0 8px', fontSize: 12, color: '#64748b', lineHeight: 1.5 }}>{meta.desc}</p>
                        {meta.perms.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                            {meta.perms.map(p => (
                              <span key={p} className="user-role-option-perm" style={{ fontSize: 11, padding: '2px 8px', borderRadius: 6, background: selected ? color + '15' : '#f1f5f9', color: selected ? color : '#475569', fontWeight: 500 }}>
                                {p}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {form.role_ids.length === 0 && (
                <p style={{ fontSize: 12, color: '#94a3b8', margin: 0 }}>Select at least one role</p>
              )}
            </div>
            )}

            {/* ── EDIT: Custom Role Permission Manager (owner only) ── */}
            {editTarget && form.editCustomRoleId && isOwner && (
              <CustomRolePermissionEditor
                permissions={permissions}
                selectedIds={form.editCustomPermIds}
                onChange={ids => setForm(f => ({ ...f, editCustomPermIds: ids }))}
                roleName={(editTarget.roles || []).find(r => r.id === form.editCustomRoleId)?.name}
              />
            )}

            {/* ── EDIT: Custom role info for non-owners (read-only notice) ── */}
            {editTarget && form.editCustomRoleId && !isOwner && (
              <div style={{ background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: 10, padding: '12px 16px', fontSize: 13, color: '#6d28d9' }}>
                ✨ This user has a <strong>custom role</strong>. Only the owner can modify its permissions.
              </div>
            )}

            {/* ── ADD USER: CUSTOM ROLE BUILDER ── */}
            {form.useCustomRole && !editTarget && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: 10, padding: '12px 16px', fontSize: 13, color: '#6d28d9' }}>
                  <strong>Custom Role</strong> — a new role will be created and assigned exclusively to this user. You pick exactly which permissions it includes.
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <label style={supS.label}>Role Name *</label>
                    <input
                      style={supS.input}
                      placeholder="e.g. Warehouse Staff"
                      value={form.customRoleName}
                      onChange={e => setForm(f => ({ ...f, customRoleName: e.target.value }))}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <label style={supS.label}>Description (optional)</label>
                    <input
                      style={supS.input}
                      placeholder="e.g. Can view stock and process sales"
                      value={form.customRoleDesc}
                      onChange={e => setForm(f => ({ ...f, customRoleDesc: e.target.value }))}
                    />
                  </div>
                </div>

                <CustomRolePermissionEditor
                  permissions={permissions}
                  selectedIds={form.customPermIds}
                  onChange={ids => setForm(f => ({ ...f, customPermIds: ids }))}
                />
              </div>
            )}

            {formError && (
              <div style={{ padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, color: '#b91c1c', fontSize: 13 }}>
                ⚠️ {formError}
              </div>
            )}

            <div style={{ display: 'flex', gap: 12, paddingTop: 8, borderTop: '1px solid #f1f5f9', marginTop: 4 }}>
              <Button type="button" variant="secondary" onClick={() => setShowModal(false)} style={{ flex: 1 }}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={saving} style={{ flex: 1 }}>
                {saving ? 'Saving…' : editTarget ? 'Save Changes' : 'Add User'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export default UsersTab;
export { UsersTab };
