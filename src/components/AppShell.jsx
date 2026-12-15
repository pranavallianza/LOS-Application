'use client';

import { useEffect, useMemo, useState } from 'react';
import Sidebar from './Sidebar';
import Header from './Header';
import { AccessContext } from './AccessControl';
import { LOGOUT_PENDING_KEY, logout } from '../services/login';
import './shell.css';

export default function AppShell({ children, title }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [authData, setAuthData] = useState(null);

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

  useEffect(() => {
    try {
      const storedAuth = window.localStorage.getItem('authData');
      setAuthData(storedAuth ? JSON.parse(storedAuth) : null);
    } catch (error) {
      console.error('Unable to load saved sign-in data.', error);
    }
  }, []);

  const currentRole = authData?.user?.role
    || authData?.profile?.role
    || authData?.role
    || null;
  const accessContext = useMemo(
    () => ({ role: currentRole, loading: false, hasPermission: () => true }),
    [currentRole]
  );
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
          onLogout={handleLogout}
        />
        <div className="los-workspace">
          <Header
            menuOpen={sidebarOpen}
            onMenu={() => setSidebarOpen((open) => !open)}
            role={currentRole}
          />
          <main className="main-content los-main-content">
            <div className="page-wrap los-page-wrap">
              {children}
            </div>
          </main>
        </div>
      </div>
    </AccessContext.Provider>
  );
}
