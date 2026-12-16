// Page-level access rules, driven by the permission codes the backend issues at login
// (r002 codes such as "lead.view"). Shared by the route proxy and the client UI.

// Mirrors LoginServiceImpl.isFullAccessRole on the backend.
const FULL_ACCESS_ROLES = ["SUPER_ADMIN", "ADMIN"];

// A route that needs a full-access role: no permission code exists for it yet.
export const FULL_ACCESS_ONLY = "__full_access_only__";

// Longest matching prefix wins. `null` means any signed-in user may open the page.
// "module.*" means any permission of that module (view, create, update, approve or reject).
const ROUTE_RULES = [
  ["/dashboard", null],
  ["/profile", null],
  ["/settings", null],

  ["/lead_management", "lead.*"],
  ["/lead_generation", "lead.create"],

  ["/customer_management", "customer_onboarding.*"],
  ["/customer_management/customer_onboarding", "customer_onboarding.create"],
  ["/document_management", "customer_onboarding.*"],

  ["/sanction", "sanction.*"],
  ["/loan_application", "loan_application.*"],

  ["/gold_loan_application", "gold_loan.*"],
  ["/gold_loan_application/apply", "gold_loan.create"],
  ["/gold_loan_application/edit", "gold_loan.update"],

  ["/loan_eligibility", "loan_eligibility.*"],

  ["/user_management", "user.*"],
  ["/user_management/add", "user.create"],
  ["/user_management/edit", "user.update"],

  ["/product_management", "product_management.*"],
  ["/lookup_management", "lookup.*"],
  ["/rule_engine", "rule_engine.*"],
  ["/interest_rate_master", "interest_rate_master.*"],
  ["/gold_rate_master", "gold_rate_master.*"],
  ["/bank_master", "bank_master.*"],
  ["/bank_profile", "bank_master.*"],
  ["/bank_branch_list", "bank_branch.*"],
  ["/bank_branch", "bank_branch.*"],

  ["/role_access", FULL_ACCESS_ONLY],
  ["/activity-log", FULL_ACCESS_ONLY],
  ["/audit_logs", FULL_ACCESS_ONLY],
  ["/reports", FULL_ACCESS_ONLY],
];

// Pages whose query string picks the action: the same form path opens a record for editing.
const QUERY_RULES = [
  ["/customer_management/customer_onboarding", "edit", "customer_onboarding.update"],
  ["/loan_application", "edit", "loan_application.update"],
];

// Older <PermissionGate module="..." action="..."> names used across the pages.
const MODULE_ALIASES = {
  "user-management": "user",
  "bank-management": "bank_master",
  "role-access": FULL_ACCESS_ONLY,
};
const ACTION_ALIASES = { edit: "update" };

/**
 * Normalises whatever shape we have (stored login response or JWT claims)
 * into { isFullAccess, permissions: Set<string> }.
 */
export function toAccess(source) {
  if (!source || typeof source !== "object") {
    return { isFullAccess: false, permissions: new Set() };
  }
  const user = source.user && typeof source.user === "object" ? source.user : {};
  const role = source.role ?? source.roleName ?? user.roleName ?? user.role;
  const list = [source.permissions, user.permissions].find(Array.isArray) ?? [];
  const permissions = new Set(list.filter((code) => typeof code === "string"));
  const roleKey = typeof role === "string" ? role.trim().toUpperCase().replace(/\s+/g, "_") : "";

  const isFullAccess =
    source.isFullAccess === true ||
    user.isFullAccess === true ||
    permissions.has("*") ||
    FULL_ACCESS_ROLES.includes(roleKey);

  return { isFullAccess, permissions };
}

export function hasPermissionCode(access, code) {
  if (code === null || code === undefined) return true;
  if (access.isFullAccess) return true;
  if (code === FULL_ACCESS_ONLY) return false;
  if (code.endsWith(".*")) {
    const prefix = code.slice(0, -1);
    for (const granted of access.permissions) {
      if (granted.startsWith(prefix)) return true;
    }
    return false;
  }
  return access.permissions.has(code);
}

/** Supports both hasPermission("lead.view") and hasPermission("user-management", "edit"). */
export function hasPermission(access, moduleOrCode, action) {
  if (action === undefined) return hasPermissionCode(access, moduleOrCode);
  const moduleKey = MODULE_ALIASES[moduleOrCode] ?? String(moduleOrCode).replace(/-/g, "_");
  if (moduleKey === FULL_ACCESS_ONLY) return hasPermissionCode(access, FULL_ACCESS_ONLY);
  const actionKey = ACTION_ALIASES[action] ?? action;
  return hasPermissionCode(access, `${moduleKey}.${actionKey}`);
}

/** Permission needed to open a page; `search` (e.g. "?edit=7") can ask for more than the path alone. */
export function getRoutePermission(pathname, search = "") {
  const [rawPath, rawQuery = ""] = (pathname || "").split("?");
  const path = rawPath.replace(/\/+$/, "") || "/";
  let match;
  for (const [prefix, code] of ROUTE_RULES) {
    if (path === prefix || path.startsWith(`${prefix}/`)) {
      if (!match || prefix.length > match[0].length) match = [prefix, code];
    }
  }
  const query = new URLSearchParams(search || rawQuery);
  for (const [rulePath, param, code] of QUERY_RULES) {
    if (path === rulePath && query.has(param)) return code;
  }
  return match ? match[1] : null;
}

export function canAccessRoute(access, pathname, search = "") {
  return hasPermissionCode(access, getRoutePermission(pathname, search));
}

/** Reads the saved login response from localStorage (browser only). */
export function readStoredAccess() {
  try {
    const stored = window.localStorage.getItem("authData");
    return toAccess(stored ? JSON.parse(stored) : null);
  } catch {
    return toAccess(null);
  }
}

// ---------------------------------------------------------------------------
// "You don't have permission" popup. PermissionDeniedDialog (mounted by AppShell)
// listens for this event, so pages, services and hooks can raise it without React context.

export const PERMISSION_DENIED_EVENT = "los:permission-denied";
export const PERMISSION_DENIED_MESSAGE =
  "You don't have permission to perform this action. Please contact your administrator.";

export function notifyPermissionDenied(message = PERMISSION_DENIED_MESSAGE) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(PERMISSION_DENIED_EVENT, { detail: { message } }));
}

/** For a create/edit/approve button: true when allowed; otherwise shows the popup and returns false. */
export function ensurePermission(code) {
  const allowed = hasPermissionCode(readStoredAccess(), code);
  if (!allowed) notifyPermissionDenied();
  return allowed;
}

/**
 * Whether an in-app link or router.push target can be opened by the signed-in user.
 * Other sites and unparseable values are left alone.
 */
export function canOpenHref(href, access = readStoredAccess()) {
  if (typeof window === "undefined" || href === null || href === undefined) return true;
  let url;
  try {
    url = new URL(typeof href === "string" ? href : String(href), window.location.href);
  } catch {
    return true;
  }
  if (url.origin !== window.location.origin) return true;
  return canAccessRoute(access, url.pathname, url.search);
}
