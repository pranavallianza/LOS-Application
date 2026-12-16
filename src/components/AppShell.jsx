'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import Sidebar from './Sidebar';
import Header from './Header';
import { AccessContext } from './AccessControl';
import PermissionDeniedDialog from './PermissionDeniedDialog';
import ConfirmDialog from './ConfirmDialog';
import { LOGOUT_PENDING_KEY, logout } from '../services/login';
import {
  canAccessRoute,
  canOpenHref,
  hasPermission,
  notifyPermissionDenied,
  toAccess,
} from '../lib/permissions';
import { installPermissionDeniedHooks } from '../lib/permissionDeniedHooks';
import { installActionConfirmGuard } from '../lib/actionConfirmGuard';
import './shell.css';

export default function AppShell({ children, title }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [authData, setAuthData] = useState(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const pathname = usePathname() || '';

  useEffect(() => {
    const redirectIfLoggedOut = () => {
      if (window.sessionStorage.getItem(LOGOUT_PENDING_KEY) === 'true') {
        window.location.replace('/login');
      }
    };

    const handlePageShow = (event) => {
      if (event.persisted) redirectIfLoggedOut();
    };

    redirectIfLoggedOut();
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);

  // A click on a link to a page the role cannot open shows the permission popup and stays here,
  // instead of the server sending the user to the dashboard. Refused actions (403) show it too.
  useEffect(() => {
    installPermissionDeniedHooks();
    const guardLinks = (event) => {
      if (event.defaultPrevented || event.button !== 0) return;
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!anchor || anchor.hasAttribute('download') || canOpenHref(anchor.getAttribute('href'))) return;
      event.preventDefault();
      event.stopPropagation();
      notifyPermissionDenied();
    };
    document.addEventListener('click', guardLinks, true);

    // Sent here by proxy.js because the typed address needs a permission the role lacks.
    const url = new URL(window.location.href);
    if (url.searchParams.get('denied') === '1') {
      url.searchParams.delete('denied');
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
      window.setTimeout(() => notifyPermissionDenied(), 0);
    }
    return () => document.removeEventListener('click', guardLinks, true);
  }, []);

  // Buttons that change data (save, submit, approve, delete...) ask for a two-step confirmation.
  useEffect(() => installActionConfirmGuard(), []);

  useEffect(() => {
    try {
      const storedAuth = window.localStorage.getItem('authData');
      setAuthData(storedAuth ? JSON.parse(storedAuth) : null);
    } catch (error) {
      console.error('Unable to load saved sign-in data.', error);
    } finally {
      setAuthLoaded(true);
    }
  }, []);

  const currentRole = authData?.user?.role
    || authData?.profile?.role
    || authData?.role
    || null;
  const access = useMemo(() => toAccess(authData), [authData]);
  const accessContext = useMemo(
    () => ({
      role: currentRole,
      loading: !authLoaded,
      isFullAccess: access.isFullAccess,
      permissions: access.permissions,
      hasPermission: (moduleOrCode, action) => hasPermission(access, moduleOrCode, action),
    }),
    [currentRole, authLoaded, access]
  );
  const canViewPage = canAccessRoute(access, pathname);
  const currentUser = authData?.user || authData?.profile || authData;

  const handleLogout = async () => {
    try {
      window.sessionStorage.setItem(LOGOUT_PENDING_KEY, 'true');
    } catch (error) {
      console.error('Unable to save the logout state.', error);
    }

    try {
      await logout();
    } catch (error) {
      console.error('Unable to complete server logout; completing local sign-out.', error);
    } finally {
      try {
        window.localStorage.removeItem('authData');
      } catch (error) {
        console.error('Unable to clear the saved sign-in data.', error);
      }
      window.location.replace('/login');
    }
  };

  const toggleSidebar = (nextCollapsed) => {
    setSidebarCollapsed((current) =>
      typeof nextCollapsed === 'boolean' ? nextCollapsed : !current
    );
  };

  return (
    <AccessContext.Provider value={accessContext}>
      <div className="los-shell">
        <Sidebar
          open={sidebarOpen}
          collapsed={sidebarCollapsed}
          onToggle={toggleSidebar}
          onClose={() => setSidebarOpen(false)}
          role={currentRole}
          user={currentUser}
          access={access}
          onLogout={handleLogout}
        />
        <div className="los-workspace">
          <Header
            menuOpen={sidebarOpen}
            onMenu={() => setSidebarOpen((open) => !open)}
            role={currentRole}
            access={access}
          />
          <main className="main-content los-main-content">
            <div className="page-wrap los-page-wrap">
              {!authLoaded ? null : canViewPage ? children : (
                <div className="los-access-denied" role="alert">
                  <ShieldAlert size={28} aria-hidden="true" />
                  <strong>You don’t have access to this page.</strong>
                  <span>Ask your administrator to grant your role the required permission.</span>
                  <Link href="/dashboard">Go to dashboard</Link>
                </div>
              )}
            </div>
          </main>
        </div>
      </div>
      <PermissionDeniedDialog />
      <ConfirmDialog />
    </AccessContext.Provider>
  );
}
