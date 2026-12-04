'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Check, ShieldCheck, X } from 'lucide-react';
import AppShell from '../../../components/AppShell';
import Card from '../../../components/Card';
import PageHeader from '../../../components/PageHeader';
import { PermissionGate } from '../../../components/AccessControl';
import { PERMISSION_MODULES } from '../../../lib/rbac';
import {
  createRolePermissions,
  getAvailablePermissions,
  getRolePermissions,
  getRoles,
  updateRolePermissions,
} from '../../../services/role_access';

const CRUD_ACTIONS = ['view', 'create', 'edit', 'delete'];
const APPROVAL_ACTIONS = [...CRUD_ACTIONS, 'approve'];

const SIDEBAR_PERMISSION_NAV = [
  { type: 'link', module: { id: 'dashboard', label: 'Dashboard', actions: ['view'] } },
  {
    type: 'group',
    label: 'Retail',
    modules: [
      { id: 'lead-management', label: 'Lead management', actions: APPROVAL_ACTIONS },
      { id: 'applicant-management', label: 'Customer onboarding', actions: CRUD_ACTIONS },
      { id: 'loan-applications', label: 'Retail Loan Application', actions: APPROVAL_ACTIONS },
      { id: 'gold-loan-application', label: 'Gold Loan Application', actions: APPROVAL_ACTIONS },
    ],
  },
  {
    type: 'group',
    label: 'Corporate',
    modules: [
      { id: 'corporate-lead-management', label: 'Lead management', actions: APPROVAL_ACTIONS },
      { id: 'corporate-customer-onboarding', label: 'Customer onboarding', actions: [], disabled: true },
      { id: 'corporate-loan-application', label: 'Retail Loan Application', actions: CRUD_ACTIONS },
    ],
  },
  {
    type: 'group',
    label: 'Eligibility & Sanctioning',
    modules: [
      { id: 'loan-eligibility', label: 'Loan eligibility', actions: ['view', 'create', 'edit', 'approve'] },
    ],
  },
  {
    type: 'group',
    label: 'User management',
    modules: [
      { id: 'user-management', label: 'User creation', actions: CRUD_ACTIONS },
    ],
  },
  {
    type: 'group',
    label: 'Masters',
    modules: [
      { id: 'bank-management', label: 'Product management', actions: CRUD_ACTIONS },
      { id: 'lookup-management', label: 'Lookup', actions: CRUD_ACTIONS },
      { id: 'rule-engine', label: 'Rule engine', actions: CRUD_ACTIONS },
      { id: 'interest-rate-master', label: 'Interest rate master', actions: CRUD_ACTIONS },
      { id: 'gold-rate-master', label: 'Gold rate master', actions: CRUD_ACTIONS },
      { id: 'bank-master', label: 'Bank master', actions: CRUD_ACTIONS },
      { id: 'bank-branch', label: 'Bank branch', actions: CRUD_ACTIONS },
      { id: 'bank-branch-list', label: 'Bank branch list', actions: CRUD_ACTIONS },
    ],
  },
  { type: 'link', module: { id: 'document-management', label: 'Document management', actions: CRUD_ACTIONS } },
  { type: 'link', module: { id: 'reports', label: 'Reports', actions: ['view'] } },
  { type: 'link', module: { id: 'activity-log', label: 'Activity Log', actions: ['view'] } },
  {
    type: 'group',
    label: 'Settings',
    modules: [
      { id: 'role-access', label: 'Roles & access', actions: CRUD_ACTIONS },
      { id: 'profile', label: 'Profile', actions: ['view', 'edit'] },
      { id: 'settings', label: 'Change password', actions: ['view', 'edit'] },
    ],
  },
];

const ALL_PAGE_MODULES = SIDEBAR_PERMISSION_NAV.flatMap((item) =>
  item.type === 'link' ? [item.module] : item.modules
).filter((module) => module.actions.length);

function permissionSlug(label) {
  return label
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const API_PERMISSION_KEY_BY_KEY = Object.fromEntries(
  SIDEBAR_PERMISSION_NAV.flatMap((item) => {
    const modules = item.type === 'link' ? [item.module] : item.modules;
    return modules.flatMap((module) =>
      module.actions.map((action) => {
        const scope = item.type === 'group' ? permissionSlug(item.label) : '';
        const moduleCode = scope && module.id.startsWith(`${scope}-`)
          ? module.id.slice(scope.length + 1)
          : module.id;
        const modulePath = scope ? `${scope}.${moduleCode}` : moduleCode;
        return [`${module.id}.${action}`, `${modulePath}.${action}`];
      })
    );
  })
);

function createEmptyPermissions() {
  return Object.fromEntries([
    ...PERMISSION_MODULES.flatMap((module) =>
      module.actions.map((action) => [`${module.id}.${action}`, false])
    ),
    ...ALL_PAGE_MODULES.flatMap((module) =>
      module.actions.map((action) => [`${module.id}.${action}`, false])
    ),
  ]);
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

function getPermissionCandidates(permissionKey) {
  const configuredCode = API_PERMISSION_KEY_BY_KEY[permissionKey] || '';
  const [action] = permissionKey.split('.').slice(-1);
  const moduleId = permissionKey.slice(0, -(action.length + 1));
  const moduleAliases = {
    'applicant-management': ['customer.onboarding'],
    'loan-applications': ['loan.application'],
    'gold-loan-application': ['gold.loan.application'],
    'bank-management': ['product.management'],
    'corporate-loan-application': ['loan.application'],
  };
  const scope = configuredCode.split('.')[0];
  const moduleCode = moduleId.replace(/^(retail|corporate)-/, '');
  const aliases = moduleAliases[moduleId] || [];
  const candidates = [
    configuredCode,
    `${scope}.${moduleCode}.${action}`,
    `${moduleId}.${action}`,
    ...aliases.flatMap((alias) => [
      `${scope}.${alias}.${action}`,
      `${alias}.${action}`,
    ]),
  ];
  return [...new Set(candidates.map(normalizePermissionCode))];
}

function findApiPermission(permissionKey, availablePermissions) {
  const permissionsByCode = new Map(
    availablePermissions.map((permission) => [
      normalizePermissionCode(getPermissionCode(permission)),
      permission,
    ])
  );
  return getPermissionCandidates(permissionKey)
    .map((candidate) => permissionsByCode.get(candidate))
    .find(Boolean);
}

function getPermissionId(permission) {
  const id = permission?.permissionId
    ?? permission?.permission_id
    ?? permission?.permissionID
    ?? permission?.id;
  const numericId = Number(id);
  return id !== undefined && id !== null && String(id).trim() && Number.isSafeInteger(numericId)
    ? numericId
    : null;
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
  const isEditing = Boolean(editId);
  const [existingRole, setExistingRole] = useState(null);
  const [loadingRole, setLoadingRole] = useState(true);
  const [role, setRole] = useState({
    name: '',
    roleId: '',
    description: '',
    isSystem: false,
    permissions: createEmptyPermissions(),
  });
  const [availableRoles, setAvailableRoles] = useState([]);
  const [availablePermissions, setAvailablePermissions] = useState([]);
  const [permissionsLoaded, setPermissionsLoaded] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadRoleForm() {
      try {
        const [permissionsResult, rolesResult] = await Promise.all([
          getAvailablePermissions(),
          getRoles(),
        ]);
        if (!active) return;

        const permissions = getApiRows(permissionsResult, ['permissions', 'availablePermissions', 'available_permissions', 'items', 'content']);
        const roles = getApiRows(rolesResult, ['roles', 'items', 'content']);
        setAvailableRoles(roles);
        setAvailablePermissions(permissions);
        if (permissions.length === 0) {
          throw new Error('The backend permission catalog is empty; role permissions cannot be assigned.');
        }
        setPermissionsLoaded(true);
        if (!editId) {
          setLoadingRole(false);
          return;
        }

        const savedRole = roles.find((currentRole) => String(getRoleId(currentRole)) === editId);
        if (!savedRole) {
          setExistingRole(null);
          setFormError('This role could not be found.');
          return;
        }

        const roleId = getRoleId(savedRole);
        const assignedResult = await getRolePermissions(roleId);
        if (!active) return;

        const assignedPermissions = getApiRows(assignedResult, ['permissions', 'permissionCodes', 'permission_codes', 'items', 'content'])
          .map(getPermissionCode)
          .filter(Boolean);
        const assignedCodes = new Set(assignedPermissions.map(normalizePermissionCode));
        const selectedPermissions = Object.fromEntries(
          Object.keys(createEmptyPermissions()).map((key) => [
            key,
            assignedCodes.has(normalizePermissionCode(getPermissionCode(findApiPermission(key, permissions)))),
          ])
        );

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
  }, [editId]);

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
        ...Object.fromEntries(module.actions.map((action) => [`${module.id}.${action}`, checked])),
      },
    }));
  };

  const clearAllPermissions = () => {
    setRole((current) => ({
      ...current,
      permissions: {
        ...current.permissions,
        ...Object.fromEntries(
          ALL_PAGE_MODULES.flatMap((module) =>
            module.actions.map((action) => [`${module.id}.${action}`, false])
          )
        ),
      },
    }));
  };

  const submitRole = async (event) => {
    event.preventDefault();
    if (saving) return;

    const name = role.name.trim();
    const description = role.description.trim();
    if (!name) {
      setFormError('Enter a role name.');
      return;
    }
    if (!description) {
      setFormError('Enter a description for this role.');
      return;
    }

    const roleId = isEditing ? existingRole?.roleId : Number(role.roleId);
    if (!isEditing && (!Number.isSafeInteger(roleId) || roleId < 1)) {
      setFormError('Enter a valid positive role ID.');
      return;
    }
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
      const selectedPermissionKeys = Object.entries(role.permissions)
        .filter(([, selected]) => selected)
        .map(([permissionKey]) => permissionKey);
      const selectedApiPermissions = selectedPermissionKeys.map((permissionKey) =>
        findApiPermission(permissionKey, availablePermissions)
      );
      if (selectedApiPermissions.some((permission) => !permission)) {
        const unresolvedKey = selectedPermissionKeys[selectedApiPermissions.findIndex((permission) => !permission)];
        setFormError(`The backend does not provide a permission for ${unresolvedKey}.`);
        return;
      }
      const permissionIds = selectedApiPermissions.map(getPermissionId);
      const permissionCodes = selectedApiPermissions.map(getPermissionCode);
      if (permissionIds.some((id) => id === null) || permissionCodes.some((code) => !code)) {
        setFormError('A selected backend permission is missing its ID or code.');
        return;
      }
      const payload = {
        roleId,
        roleName: name,
        description,
        totalSelected: permissionIds.length,
        permissionIds,
        permissionCodes,
      };

      if (isEditing) {
        await updateRolePermissions(payload);
      } else {
        await createRolePermissions(payload);
      }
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
      action={isEditing ? 'edit' : 'create'}
      fallback={(
        <Card className="role-create-denied">
          <ShieldCheck size={24} />
          <strong>You don’t have permission to {isEditing ? 'edit' : 'create'} roles.</strong>
          <Link href="/role_access">Return to Roles &amp; access</Link>
        </Card>
      )}
    >
      <main className="role-create-page">
        <PageHeader
          title={isEditing ? 'Edit Role' : 'Add Role'}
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
                  disabled={isEditing}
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
              <label>
                <span>Role ID <b>*</b></span>
                <input type="text" value={role.roleId} readOnly required />
              </label>
              <label>
                <span>Description <b>*</b></span>
                <textarea
                  value={role.description}
                  maxLength={240}
                  rows={3}
                  required
                  readOnly
                />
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
                  <span className="role-section-eyebrow">PERMISSIONS</span>
                  <h2 id="role-permissions-title">Module permissions</h2>
                  <p>Choose the actions permitted for each module.</p>
                </div>
                <div className="role-bulk-actions">
                  <button type="button" onClick={clearAllPermissions}>
                    <X size={14} /> Clear all
                  </button>
                </div>
              </div>

              <div className="role-sidebar-sections">
                {SIDEBAR_PERMISSION_NAV.map((item) => {
                  const modules = item.type === 'link' ? [item.module] : item.modules;
                  return (
                    <section className="role-sidebar-section" key={item.type === 'link' ? item.module.id : item.label}>
                      {item.type === 'group' && <h3>{item.label}</h3>}
                      <div className="role-permission-list">
                        {modules.map((module) => {
                          if (module.disabled) {
                            return (
                              <div className="role-disabled-module" key={module.id}>
                                <strong>{module.label}</strong>
                                <span>Unavailable</span>
                              </div>
                            );
                          }

                          const selectedCount = module.actions.filter(
                            (action) => role.permissions[`${module.id}.${action}`]
                          ).length;
                          const allSelected = selectedCount === module.actions.length;

                          return (
                            <div
                              className="role-permission-module"
                              key={module.id}
                              role="group"
                              aria-labelledby={`permission-module-${module.id}`}
                            >
                              <div className="role-permission-module-header">
                                <label className="role-module-title">
                                  <input
                                    type="checkbox"
                                    checked={allSelected}
                                    ref={(element) => {
                                      if (element) element.indeterminate = selectedCount > 0 && !allSelected;
                                    }}
                                    onChange={(event) => setModulePermissions(module, event.target.checked)}
                                    aria-label={`Select all ${module.label} permissions`}
                                  />
                                  <strong id={`permission-module-${module.id}`}>{module.label}</strong>
                                </label>
                                <span className="role-permission-count">{selectedCount}/{module.actions.length}</span>
                              </div>
                              <div className="role-action-checkboxes">
                                {module.actions.map((action) => {
                                  const key = `${module.id}.${action}`;
                                  return (
                                    <label key={key}>
                                      <input
                                        type="checkbox"
                                        checked={Boolean(role.permissions[key])}
                                        onChange={(event) => setPermission(key, event.target.checked)}
                                      />
                                      <span>{action.charAt(0).toUpperCase() + action.slice(1)}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            </section>

            {formError && <p className="role-form-error" role="alert">{formError}</p>}
            <footer className="role-create-footer">
              <Link href="/role_access" className="secondary-button">Cancel</Link>
              <button type="submit" className="primary-button" disabled={saving || loadingRole || !permissionsLoaded || (isEditing && !existingRole)}>
                <Check size={15} /> {saving ? 'Saving…' : isEditing ? 'Save Changes' : 'Create Role'}
              </button>
            </footer>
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
        .role-sidebar-sections { display: grid; gap: 14px; }
        .role-sidebar-section { display: grid; gap: 10px; padding: 14px; border: 1px solid #b9d8d1; border-radius: 9px; background: #e3efec; }
        .role-sidebar-section > h3 { margin: 0; color: #315357; font: 700 15px Manrope, sans-serif; }
        .role-permission-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
        .role-permission-module { display: grid; min-width: 0; gap: 8px; margin: 0; padding: 10px 12px; border: 1px solid #cedbd8; border-radius: 8px; background: #fff; }
        .role-permission-module-header { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
        .role-module-title { display: inline-flex; align-items: center; gap: 8px; min-width: 0; color: #345256; font-size: 13px; cursor: pointer; }
        .role-module-title strong { overflow-wrap: anywhere; }
        .role-permission-count { flex: 0 0 auto; color: #75898b; font-size: 11px; }
        .role-permission-module input { width: 16px; height: 16px; flex: 0 0 auto; accent-color: #177e7a; }
        .role-disabled-module { display: flex; min-height: 64px; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 14px; color: #718589; border: 1px dashed #b9d8d1; border-radius: 8px; background: transparent; font-size: 12px; }
        .role-disabled-module span { font-size: 11px; }
        .role-action-checkboxes { display: flex; flex-wrap: wrap; gap: 8px 16px; padding: 0 0 0 24px; }
        .role-action-checkboxes label { display: inline-flex; align-items: center; gap: 6px; color: #63777a; font-size: 11px; cursor: pointer; }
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
          .role-permission-list { grid-template-columns: 1fr; }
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