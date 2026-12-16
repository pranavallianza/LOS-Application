'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useRouter } from '../../../lib/navigation';
import { ArrowLeft, Check, Plus, ShieldCheck, X } from 'lucide-react';
import AppShell from '../../../components/AppShell';
import Card from '../../../components/Card';
import PageHeader from '../../../components/PageHeader';
import { PermissionGate } from '../../../components/AccessControl';
import {
  createRolePermissions,
  getAvailablePermissions,
  getRoles,
} from '../../../services/role_access';

function createEmptyPermissions(modules) {
  return Object.fromEntries(
    modules.flatMap((module) => module.codes.map((code) => [code, false]))
  );
}

function getApiRows(result, keys) {
  const data = result?.data !== undefined ? result.data : result;
  const rows = [data, ...keys.map((key) => data?.[key]), ...keys.map((key) => result?.[key])]
    .find(Array.isArray);
  if (!rows) throw new Error('The backend returned an unsupported role access response.');
  return rows;
}

function getPermissionCode(permission) {
  if (typeof permission === 'string') return permission.trim();
  const code = permission?.permissionCode
    ?? permission?.permission_code
    ?? permission?.permissionKey
    ?? permission?.permission_key
    ?? permission?.permissionName
    ?? permission?.permission_name
    ?? permission?.code
    ?? permission?.key
    ?? permission?.name;
  return typeof code === 'string' ? code.trim() : '';
}

function normalizePermissionCode(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function getPermissionCodeFromEntry(code) {
  if (typeof code === 'string') return code.trim();
  const value = code?.permissionCode
    ?? code?.permission_code
    ?? code?.code
    ?? code?.key
    ?? code?.name;
  return typeof value === 'string' ? value.trim() : '';
}

function isPermissionSelected(code) {
  if (typeof code !== 'object' || code === null) return null;
  const selected = code.selected
    ?? code.isSelected
    ?? code.is_selected
    ?? code.checked
    ?? code.assigned
    ?? code.isAssigned
    ?? code.is_assigned;
  return typeof selected === 'boolean' ? selected : null;
}

function getSelectedPermissionCodes(result) {
  const data = result?.data !== undefined ? result.data : result;
  const directKeys = [
    'selectedPermissionCodes',
    'selected_permission_codes',
    'assignedPermissionCodes',
    'assigned_permission_codes',
    'permissionCodes',
    'permission_codes',
    'selectedCodes',
    'selected_codes',
  ];
  for (const key of directKeys) {
    if (Array.isArray(data?.[key])) {
      return data[key].map(getPermissionCode).filter(Boolean);
    }
  }

  const modules = data?.modules ?? result?.modules;
  if (!Array.isArray(modules)) return [];

  return modules.flatMap((module) => {
    if (!Array.isArray(module?.codes)) return [];
    const selectionStates = module.codes.map(isPermissionSelected);
    const hasSelectionState = selectionStates.some((selected) => selected !== null);
    return module.codes
      .filter((code, index) => !hasSelectionState || selectionStates[index] === true)
      .map(getPermissionCodeFromEntry)
      .filter(Boolean);
  });
}

function getPermissionModules(result) {
  const data = result?.data !== undefined ? result.data : result;
  const modules = data?.modules ?? result?.modules;
  if (!Array.isArray(modules)) {
    throw new Error('The backend returned an unsupported permissions response.');
  }

  return modules
    .map((module, index) => {
      const label = typeof module?.module === 'string' ? module.module.trim() : '';
      const codes = Array.isArray(module?.codes)
        ? module.codes.map(getPermissionCodeFromEntry).filter(Boolean)
        : [];
      return {
        id: `permission-module-${index}`,
        label,
        codes: [...new Set(codes.map((code) => code.trim()))],
      };
    })
    .filter((module) => module.label && module.codes.length);
}

function hasEmptyRolePermissions(result) {
  const data = result?.data !== undefined ? result.data : result;
  const modules = data?.modules ?? result?.modules;
  return Array.isArray(modules) && modules.length === 0;
}

function getRoleId(role) {
  return role?.roleId ?? role?.role_id ?? role?.id;
}

function getRoleName(role) {
  return role?.roleName ?? role?.role_name ?? role?.name ?? '';
}

function getRoleDescription(role) {
  return role?.description ?? role?.roleDescription ?? role?.role_description ?? '';
}

function AddRoleForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get('edit');
  const viewId = searchParams.get('view');
  const roleIdParam = editId ?? viewId;
  const isEditing = Boolean(editId);
  const isViewing = Boolean(viewId);
  const [existingRole, setExistingRole] = useState(null);
  const [loadingRole, setLoadingRole] = useState(true);
  const [role, setRole] = useState({
    name: '',
    roleId: '',
    description: '',
    isSystem: false,
    permissions: {},
  });
  const [availableRoles, setAvailableRoles] = useState([]);
  const [availableModules, setAvailableModules] = useState([]);
  const [permissionsLoaded, setPermissionsLoaded] = useState(false);
  const [rolePermissionsEmpty, setRolePermissionsEmpty] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadRoleForm() {
      try {
        let permissionsResult;
        let rolePermissionsResult = null;

        if (isViewing) {
          rolePermissionsResult = await getAvailablePermissions(roleIdParam);
          permissionsResult = rolePermissionsResult;
        } else {
          [permissionsResult, rolePermissionsResult] = await Promise.all([
            getAvailablePermissions(),
            roleIdParam
              ? getAvailablePermissions(roleIdParam)
              : Promise.resolve(null),
          ]);
        }
        if (!active) return;

        const permissionModules = getPermissionModules(permissionsResult);
        setAvailableModules(permissionModules);
        setRolePermissionsEmpty(hasEmptyRolePermissions(rolePermissionsResult));
        if (permissionModules.length === 0) {
          throw new Error('The backend permission catalog is empty; role permissions cannot be assigned.');
        }
        setPermissionsLoaded(true);

        let roles = [];
        try {
          const rolesResult = await getRoles();
          if (!active) return;
          roles = getApiRows(rolesResult, ['roles', 'items', 'content']);
          setAvailableRoles(roles);
          setFormError('');
        } catch (error) {
          if (!active) return;
          setAvailableRoles([]);
          setFormError(
            error instanceof Error
              ? `Unable to load roles: ${error.message}`
              : 'Unable to load roles.'
          );
        }

        if (!roleIdParam) {
          setLoadingRole(false);
          return;
        }

        const savedRole = roles.find((currentRole) => String(getRoleId(currentRole)) === roleIdParam);
        if (!savedRole) {
          setExistingRole(null);
          setFormError('This role could not be found.');
          return;
        }

        const roleId = getRoleId(savedRole);
        const assignedCodes = new Set(
          getSelectedPermissionCodes(rolePermissionsResult).map(normalizePermissionCode)
        );
        const selectedPermissions = createEmptyPermissions(permissionModules);
        permissionModules.forEach((module) => {
          module.codes.forEach((code) => {
            selectedPermissions[code] = assignedCodes.has(normalizePermissionCode(code));
          });
        });

        setExistingRole({ ...savedRole, roleId });
        setRole({
          name: getRoleName(savedRole),
          roleId,
          description: getRoleDescription(savedRole),
          isSystem: Boolean(savedRole.isSystem ?? savedRole.is_system),
          status: savedRole.status ?? 'Active',
          permissions: selectedPermissions,
        });
        setFormError('');
      } catch (error) {
        if (active) {
          setExistingRole(null);
          setFormError(error instanceof Error ? error.message : 'Unable to load role access data.');
        }
      } finally {
        if (active) setLoadingRole(false);
      }
    }

    loadRoleForm();
    return () => {
      active = false;
    };
  }, [roleIdParam, isViewing]);

  const selectRole = (roleId) => {
    const selectedRole = availableRoles.find(
      (availableRole) => String(getRoleId(availableRole)) === roleId
    );
    setRole((current) => ({
      ...current,
      name: selectedRole ? getRoleName(selectedRole) : '',
      roleId: selectedRole ? getRoleId(selectedRole) : '',
      description: selectedRole ? getRoleDescription(selectedRole) : '',
    }));
  };

  const setPermission = (key, checked) => {
    setRole((current) => ({
      ...current,
      permissions: { ...current.permissions, [key]: checked },
    }));
  };

  const setModulePermissions = (module, checked) => {
    setRole((current) => ({
      ...current,
      permissions: {
        ...current.permissions,
        ...Object.fromEntries(module.codes.map((code) => [code, checked])),
      },
    }));
  };

  const clearAllPermissions = () => {
    setRole((current) => ({
      ...current,
      permissions: {
        ...current.permissions,
        ...Object.fromEntries(
          availableModules.flatMap((module) =>
            module.codes.map((code) => [code, false])
          )
        ),
      },
    }));
  };

  const submitRole = async (event) => {
    event.preventDefault();
    if (saving) return;

    const name = role.name.trim();
    if (!name) {
      setFormError('Enter a role name.');
      return;
    }

    const roleId = isEditing ? existingRole?.roleId : Number(role.roleId);
    if (isEditing && !existingRole) {
      setFormError('The role could not be loaded for editing.');
      return;
    }
    if (!permissionsLoaded) {
      setFormError('Wait for the backend permissions to load before saving.');
      return;
    }

    setSaving(true);
    try {
      const selectedPermissionCodes = Object.entries(role.permissions)
        .filter(([, selected]) => selected)
        .map(([code]) => code);
      await createRolePermissions({
        roleName: name,
        permissionCodes: selectedPermissionCodes,
      });
      router.push('/role_access');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to save the role.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PermissionGate
      module="role-access"
      action={isViewing ? 'view' : isEditing ? 'edit' : 'create'}
      fallback={(
        <Card className="role-create-denied">
          <ShieldCheck size={24} />
          <strong>You don’t have permission to {isViewing ? 'view' : isEditing ? 'edit' : 'create'} roles.</strong>
          <Link href="/role_access">Return to Roles &amp; access</Link>
        </Card>
      )}
    >
      <main className="role-create-page">
        <PageHeader
          title={isViewing ? 'View Role' : isEditing ? 'Edit Role' : 'Add Role'}
          action={(
            <Link href="/role_access" className="role-back-link">
              <ArrowLeft size={18} /> Back to roles
            </Link>
          )}
        />

        <Card className="role-create-card">
          {loadingRole && <p role="status">Loading role…</p>}
          <form onSubmit={submitRole}>
            <div className="role-create-fields">
              <label>
                <span>Role name <b>*</b></span>
                <select
                  value={role.roleId === '' ? '' : String(role.roleId)}
                  onChange={(event) => selectRole(event.target.value)}
                  disabled={isEditing || isViewing}
                  required
                >
                  <option value="">Select a role</option>
                  {availableRoles.map((availableRole) => {
                    const availableRoleId = getRoleId(availableRole);
                    return (
                      <option key={availableRoleId} value={String(availableRoleId)}>
                        {getRoleName(availableRole)}
                      </option>
                    );
                  })}
                </select>
              </label>
              {isEditing && (
                <label>
                  <span>Status</span>
                  <select
                    value={role.status || 'Active'}
                    onChange={(event) => setRole((current) => ({ ...current, status: event.target.value }))}
                  >
                    <option>Active</option>
                    <option>Inactive</option>
                  </select>
                </label>
              )}
            </div>

            <section className="role-access-permissions" aria-labelledby="role-permissions-title">
              <div className="role-permissions-heading">
                <div>
                  <h2 id="role-permissions-title">Module permissions</h2>
                  {!isViewing && <p>Choose the actions permitted for each module.</p>}
                </div>
                {!isViewing && (
                  <div className="role-bulk-actions">
                    <button type="button" onClick={clearAllPermissions}>
                      <X size={14} /> Clear all
                    </button>
                  </div>
                )}
              </div>

              {rolePermissionsEmpty ? (
                <div className="role-permissions-empty">
                  <strong>No permissions added for this role.</strong>
                  <span>Add permissions to this role from the Add Role page.</span>
                  <Link href="/role_access/add" className="primary-button">
                    <Plus size={15} /> Add Role
                  </Link>
                </div>
              ) : (
                <div className="role-sidebar-sections">
                  {availableModules.map((module) => {
                    const selectedCount = module.codes.filter(
                    (code) => role.permissions[code]
                  ).length;
                    const allSelected = selectedCount === module.codes.length;

                    return (
                      <section
                      className="role-sidebar-section"
                      key={module.id}
                      role="group"
                      aria-labelledby={`permission-module-${module.id}`}
                      >
                        <div className="role-permission-module">
                          <div className="role-permission-module-header">
                            <label className="role-module-title">
                              <input
                                type="checkbox"
                                checked={allSelected}
                                disabled={isViewing}
                                ref={(element) => {
                                  if (element) element.indeterminate = selectedCount > 0 && !allSelected;
                                }}
                                onChange={(event) => setModulePermissions(module, event.target.checked)}
                                aria-label={`Select all ${module.label} permissions`}
                              />
                              <strong id={`permission-module-${module.id}`}>{module.label}</strong>
                            </label>
                            <span className="role-permission-count">{selectedCount}/{module.codes.length}</span>
                          </div>
                          <div className="role-action-checkboxes">
                            {module.codes.map((code) => (
                              <label key={code}>
                                <input
                                  type="checkbox"
                                  checked={Boolean(role.permissions[code])}
                                  disabled={isViewing}
                                  onChange={(event) => setPermission(code, event.target.checked)}
                                />
                                <span>{code}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}
            </section>

            {formError && <p className="role-form-error" role="alert">{formError}</p>}
            {!isViewing && (
              <footer className="role-create-footer">
                <Link href="/role_access" className="secondary-button">Cancel</Link>
                <button type="submit" className="primary-button" disabled={saving || loadingRole || !permissionsLoaded || (isEditing && !existingRole)}>
                  <Check size={15} /> {saving ? 'Saving…' : isEditing ? 'Save Changes' : 'Create Role'}
                </button>
              </footer>
            )}
          </form>
        </Card>
      </main>

      <style jsx>{`
        .role-create-page { padding-bottom: 24px; }
        :global(.page-header .role-back-link) { display: inline-flex; align-items: center; justify-content: center; gap: 7px; padding: 0; color: #000; border: 0; background: transparent; font-size: 15px; font-weight: 700; }
        :global(.page-header .role-back-link:hover) { color: #000; background: transparent; text-decoration: underline; }
        :global(.role-create-card) { padding: 20px; border-color: #d6e0e0; border-radius: 10px; }
        .role-create-fields { display: grid; max-width: 420px; gap: 12px; }
        .role-create-fields label { display: grid; gap: 7px; color: #52696c; font-size: 12px; font-weight: 700; }
        .role-create-fields label b { color: #bd6a52; }
        .role-create-fields input, .role-create-fields textarea, .role-create-fields select { width: 100%; padding: 9px 11px; color: #345256; border: 1px solid #d8e2e1; border-radius: 6px; outline: none; background: #fff; font: 14px 'DM Sans', sans-serif; }
        .role-create-fields input, .role-create-fields select { height: 40px; }
        .role-create-fields textarea { resize: vertical; }
        .role-create-fields input:focus, .role-create-fields textarea:focus, .role-create-fields select:focus { border-color: #177e7a; box-shadow: 0 0 0 3px rgba(23,126,122,.08); }
        .role-access-permissions { margin-top: 24px; }
        .role-permissions-heading { display: flex; justify-content: space-between; align-items: flex-end; gap: 10px; margin: 0 0 12px; }
        .role-section-eyebrow { color: #89999a; font-size: 10px; font-weight: 700; letter-spacing: 1.1px; }
        .role-permissions-heading h2 { margin: 4px 0 0; color: #315357; font: 700 18px Manrope, sans-serif; }
        .role-permissions-heading p { margin: 5px 0 0; color: #89999a; font-size: 12px; }
        .role-bulk-actions { display: flex; gap: 10px; }
        .role-bulk-actions button { display: inline-flex; align-items: center; gap: 6px; padding: 7px 10px; color: #247976; border: 1px solid #cddbd9; border-radius: 6px; background: #fff; font-size: 12px; font-weight: 700; white-space: nowrap; transition: background .15s ease, color .15s ease, border-color .15s ease; }
        .role-bulk-actions button:hover { color: #fff; border-color: #238a57; background: #238a57; }
        .role-sidebar-sections { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
        .role-permissions-empty { display: grid; justify-items: start; gap: 8px; padding: 18px; color: #718589; border: 1px dashed #b9d8d1; border-radius: 9px; background: #f7faf9; font-size: 12px; }
        .role-permissions-empty strong { color: #345256; font-size: 13px; }
        .role-permissions-empty :global(.primary-button) { margin-top: 5px; color: #fff; border-color: #238a57; background: #238a57; box-shadow: none; }
        .role-sidebar-section { display: grid; gap: 10px; padding: 14px; border: 1px solid #b9d8d1; border-radius: 9px; background: #e3efec; }
        .role-sidebar-section > h3 { margin: 0; color: #315357; font: 700 15px Manrope, sans-serif; }
        .role-permission-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
        .role-permission-module { display: grid; min-width: 0; gap: 8px; margin: 0; padding: 10px 12px; border: 1px solid #cedbd8; border-radius: 8px; background: #fff; }
        .role-permission-module-header { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
        .role-module-title { display: inline-flex; align-items: center; gap: 8px; min-width: 0; color: #345256; font-size: 13px; cursor: pointer; }
        .role-module-title strong { overflow-wrap: anywhere; }
        .role-permission-count { flex: 0 0 auto; color: #75898b; font-size: 11px; }
        .role-permission-module input { width: 16px; height: 16px; flex: 0 0 auto; appearance: none; border: 1px solid #aebdbc; border-radius: 3px; background: #fff; cursor: pointer; }
        .role-permission-module input:checked { border-color: #238a57; background-color: #238a57; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3 8l3 3 7-7' fill='none' stroke='%23fff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E"); background-position: center; background-repeat: no-repeat; background-size: 12px; }
        .role-permission-module input:disabled { cursor: default; opacity: 1; }
        .role-disabled-module { display: flex; min-height: 64px; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 14px; color: #718589; border: 1px dashed #b9d8d1; border-radius: 8px; background: transparent; font-size: 12px; }
        .role-disabled-module span { font-size: 11px; }
        .role-action-checkboxes { display: grid; gap: 0; padding: 0; }
        .role-action-checkboxes label { display: grid; grid-template-columns: minmax(0, 1fr) 16px; align-items: center; gap: 10px; padding: 7px 10px; color: #63777a; border-top: 1px solid #e2eae9; font-size: 11px; cursor: pointer; }
        .role-action-checkboxes label span { order: 1; overflow-wrap: anywhere; }
        .role-action-checkboxes label input { order: 2; justify-self: end; }
        .role-form-error { margin: 14px 0 0; color: #ae5148; font-size: 13px; }
        .role-create-footer { display: flex; justify-content: flex-end; gap: 9px; margin: 18px -20px -20px; padding: 12px 20px; border-top: 1px solid #d9e3e3; background: #fff; }
        .role-create-footer :global(button), .role-create-footer :global(a) { display: inline-flex; height: 38px; align-items: center; justify-content: center; }
        .role-create-footer :global(.primary-button) { color: #fff; border: 1px solid #238a57; background: #238a57; box-shadow: none; }
        .role-create-footer :global(.primary-button:hover) { border-color: #176b43; background: #176b43; }
        .role-create-denied { display: grid; justify-items: center; gap: 10px; padding: 30px; color: #536d70; text-align: center; }
        .role-create-denied :global(svg) { color: #45817b; }
        .role-create-denied a { color: #247976; font-size: 11px; font-weight: 700; }
        @media (max-width: 720px) {
          :global(.page-header) { align-items: flex-start; flex-direction: column; }
          :global(.role-create-card) { padding: 16px; }
          .role-sidebar-sections { grid-template-columns: 1fr; }
          .role-create-footer { margin-right: -16px; margin-bottom: -16px; margin-left: -16px; padding-right: 16px; padding-left: 16px; }
        }
        @media (max-width: 420px) {
          .role-permissions-heading { align-items: flex-start; flex-direction: column; }
          .role-create-footer { justify-content: stretch; }
          .role-create-footer :global(button), .role-create-footer :global(a) { flex: 1; }
        }
      `}</style>
    </PermissionGate>
  );
}

export default function AddRolePage() {
  return (
    <AppShell title="Role & Access Management">
      <Suspense fallback={<div role="status">Loading role form…</div>}>
        <AddRoleForm />
      </Suspense>
    </AppShell>
  );
}