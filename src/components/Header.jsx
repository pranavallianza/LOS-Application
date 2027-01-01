'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BriefcaseBusiness,
  ChevronDown,
  Landmark,
  LogOut,
  MapPin,
  Menu,
  Search,
  UserRound,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { logout, LOGOUT_PENDING_KEY } from '../services/login';
import { getUserProfile } from '../services/user_profile';
import { getBankProfile } from '../services/bankProfile';
import { getSidebarSearchItems } from './Sidebar';
import { usePathname } from 'next/navigation';

let headerDetailsCache = null;

export function clearHeaderDetailsCache() {
  headerDetailsCache = null;
}

export default function Header({ menuOpen, onMenu, role, access }) {
  const [details, setDetails] = useState(getInitialHeaderDetails);
  const [bankLogoFailed, setBankLogoFailed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [collapsedSearchSections, setCollapsedSearchSections] = useState([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const searchRef = useRef(null);
  const notificationsRef = useRef(null);
  const pathname = usePathname() || '';
  const searchItems = useMemo(() => getSidebarSearchItems(role, access), [role, access]);
  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
  const matchingPages = normalizedQuery
    ? searchItems.filter((item) => item.label.toLocaleLowerCase().includes(normalizedQuery))
    : [];
  const searchSections = matchingPages.reduce((sections, item) => {
    const section = item.section || 'Pages';
    const existing = sections.find((entry) => entry.label === section);
    if (existing) existing.items.push(item);
    else sections.push({ label: section, items: [item] });
    return sections;
  }, []);
  const { profile, profileError, profileLoaded, bankProfile, bankProfileError } = details;
  const branch = firstText(
    profile?.login_branch,
    profile?.login_branch_name,
    profile?.loginBranch,
    profile?.loginBranchName,
    profile?.branch_name,
    profile?.branchName,
    profile?.branch,
  ) || getUnavailableValue(profileLoaded, profileError);
  const userName = firstText(
    profile?.full_name,
    profile?.fullName,
    profile?.name,
    profile?.user_name,
    profile?.username,
  ) || getUnavailableValue(profileLoaded, profileError);
  const designation = firstText(
    profile?.designation_name,
    profile?.designation,
    profile?.job_title,
    profile?.position,
  ) || getUnavailableValue(profileLoaded, profileError);
  const bankLogo = firstText(
    bankProfile?.logo,
    bankProfile?.bank_logo,
    bankProfile?.bankLogo,
    bankProfile?.logo_url,
    bankProfile?.logoUrl,
  );
  const bankName = firstText(bankProfile?.bank_name, bankProfile?.name, bankProfile?.legal_name);

  useEffect(() => {
    const closeSearchOnOutsideClick = (event) => {
      if (!searchRef.current?.contains(event.target)) setSearchOpen(false);
      if (!notificationsRef.current?.contains(event.target)) setNotificationsOpen(false);
    };

    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setSearchOpen(false);
        setNotificationsOpen(false);
      }
    };

    document.addEventListener('mousedown', closeSearchOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeSearchOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  useEffect(() => {
    const focusSearchShortcut = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.querySelector('input')?.focus();
        setSearchOpen(true);
      }
    };

    document.addEventListener('keydown', focusSearchShortcut);
    return () => document.removeEventListener('keydown', focusSearchShortcut);
  }, []);

  useEffect(() => {
    setBankLogoFailed(false);
  }, [bankLogo]);

  useEffect(() => {
    setNotificationsOpen(false);
  }, [pathname]);

  useEffect(() => {
    let isCurrent = true;

    loadHeaderDetails().then((headerDetails) => {
      if (isCurrent) setDetails(headerDetails);
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  const handleLogout = async () => {
    try {
      window.sessionStorage.setItem(LOGOUT_PENDING_KEY, 'true');
    } catch (error) {
      console.error('Unable to save the logout state.', error);
    }

    try {
      await logout();
    } catch {
      console.error('Unable to complete server logout; completing local sign-out.');
    } finally {
      try {
        window.localStorage.removeItem('authData');
      } catch (error) {
        console.error('Unable to clear the saved sign-in data.', error);
      }
      try {
        window.sessionStorage.removeItem('los_user_management_edit_record');
        window.sessionStorage.removeItem('los_user_management_view_record');
        window.sessionStorage.removeItem('los_user_notification');
      } catch (error) {
        console.error('Unable to clear cached employee details.', error);
      }
      headerDetailsCache = null;
      window.location.replace('/login');
    }
  };

  return (
    <header className="topbar">
      <button
        className="icon-button menu-trigger"
        type="button"
        onClick={onMenu}
        aria-label={menuOpen ? 'Close menu' : 'Open menu'}
        aria-controls="app-sidebar"
        aria-expanded={menuOpen}
      >
        <Menu size={20} />
      </button>
      <div
        className="header-bank-mark"
        title={bankProfileError || bankName || 'Bank logo'}
        role="img"
        aria-label={bankName ? `${bankName} logo` : 'Bank logo'}
      >
        {bankLogo && !bankLogoFailed ? (
          <img
            src={bankLogo}
            alt=""
            onError={() => setBankLogoFailed(true)}
          />
        ) : (
          <Landmark size={23} aria-hidden="true" />
        )}
      </div>
      <div className="header-user-details">
        <HeaderDetail label="Login Branch" value={branch} error={profileError} Icon={MapPin} />
        <HeaderDetail label="User Name" value={userName} error={profileError} Icon={UserRound} />
        <HeaderDetail label="Designation" value={designation} error={profileError} Icon={BriefcaseBusiness} />
      </div>
      <div className="header-search-area">
        <div className="header-page-search" ref={searchRef}>
          <div className={`header-page-search-control${searchOpen ? ' is-open' : ''}`}>
            <span className="header-search-icon">
              <Search size={16} aria-hidden="true" />
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setSearchOpen(true);
                setCollapsedSearchSections([]);
              }}
              onFocus={() => setSearchOpen(true)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  setSearchOpen(false);
                  event.currentTarget.blur();
                }
              }}
              placeholder="Search pages and tools..."
              aria-label="Search pages and tools"
              aria-keyshortcuts="Control+K Meta+K"
              aria-expanded={searchOpen && Boolean(normalizedQuery)}
              aria-controls="header-page-search-results"
              aria-autocomplete="list"
            />
            {searchQuery && (
              <button
                className="header-page-search-clear"
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchOpen(true);
                  setCollapsedSearchSections([]);
                }}
                aria-label="Clear page search"
              >
                <X size={15} />
              </button>
            )}
            {!searchQuery && <kbd className="header-search-shortcut">Ctrl K</kbd>}
          </div>
          {searchOpen && normalizedQuery && (
            <div
              className="header-page-search-results"
              id="header-page-search-results"
              aria-label="Matching pages"
            >
              {searchSections.length ? searchSections.map((section) => {
                const isCollapsed = collapsedSearchSections.includes(section.label);
                const sectionId = `header-page-search-${section.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
                return (
                  <section className="header-page-search-section" key={section.label}>
                    <button
                      className="header-page-search-section-toggle"
                      type="button"
                      onClick={() => setCollapsedSearchSections((current) =>
                        isCollapsed
                          ? current.filter((label) => label !== section.label)
                          : [...current, section.label]
                      )}
                      aria-expanded={!isCollapsed}
                      aria-controls={sectionId}
                    >
                      <span>{section.label}</span>
                      <span className={`header-page-search-chevron${isCollapsed ? '' : ' is-open'}`} aria-hidden="true" />
                    </button>
                    {!isCollapsed && (
                      <div className="header-page-search-section-items" id={sectionId}>
                        {section.items.map((item) => {
                          const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
                          const Icon = item.icon;
                          const matchIndex = item.label.toLocaleLowerCase().indexOf(normalizedQuery);
                          const matchEnd = matchIndex + normalizedQuery.length;
                          return (
                            <Link
                              className={`header-page-search-result${isActive ? ' is-active' : ''}`}
                              href={item.href}
                              key={item.href}
                              onClick={() => {
                                setSearchQuery('');
                                setSearchOpen(false);
                              }}
                            >
                              <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
                              <span>
                                {item.label.slice(0, matchIndex)}
                                <mark>{item.label.slice(matchIndex, matchEnd)}</mark>
                                {item.label.slice(matchEnd)}
                              </span>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              }) : (
                <p className="header-page-search-empty" role="status">No matching pages</p>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="top-actions">
        <span className="header-actions-divider" aria-hidden="true" />
        <div ref={notificationsRef} style={{ position: 'relative' }}>
          <button
            className="icon-button notification"
            type="button"
            aria-label="Notifications"
            aria-expanded={notificationsOpen}
            aria-controls="header-notifications"
            onClick={() => setNotificationsOpen((open) => !open)}
          >
            <Bell size={19} />
          </button>
          {notificationsOpen && (
            <section
              id="header-notifications"
              role="dialog"
              aria-label="Notifications"
              style={{
                position: 'absolute',
                zIndex: 30,
                top: 'calc(100% + 10px)',
                right: 0,
                width: 'min(300px, calc(100vw - 32px))',
                padding: '16px',
                border: '1px solid #dce6e3',
                borderRadius: '8px',
                background: '#fff',
                boxShadow: '0 12px 32px #193a6220',
                color: '#354d4f',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                <strong>Notifications</strong>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Close notifications"
                  onClick={() => setNotificationsOpen(false)}
                >
                  <X size={16} />
                </button>
              </div>
              <p role="status" style={{ margin: '14px 0 2px', color: '#718486', fontSize: '13px' }}>
                No notifications to display.
              </p>
            </section>
          )}
        </div>
        <Link
          className="header-avatar-button"
          href="/profile"
          aria-label={`User profile: ${userName}`}
          title="User profile"
        >
          <span className="header-avatar">{getInitials(userName)}</span>
          <ChevronDown size={14} aria-hidden="true" />
        </Link>
        <button className="icon-button logout-button" type="button" onClick={handleLogout} aria-label="Logout" title="Logout">
          <LogOut size={19} />
        </button>
      </div>
    </header>
  );
}

function HeaderDetail({ label, value, error, Icon }) {
  return (
    <div className="header-detail" title={error || undefined}>
      <span className="header-detail-icon">
        <Icon size={15} aria-hidden="true" />
      </span>
      <div className="header-detail-copy">
        <span className="header-detail-label">{label}</span>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

function firstText(...values) {
  return values.find((value) => typeof value === 'string' && value.trim())?.trim();
}

function getUnavailableValue(loaded, error) {
  if (!loaded) return 'Loading...';
  return error ? 'Unavailable' : '—';
}

function getInitials(value) {
  const initials = value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
  return initials || 'U';
}

function getInitialHeaderDetails() {
  if (typeof window === 'undefined') return emptyHeaderDetails();

  const authData = window.localStorage.getItem('authData') || '';
  return headerDetailsCache?.authData === authData
    ? hasBankProfileDetails(headerDetailsCache.details)
      ? headerDetailsCache.details
      : emptyHeaderDetails()
    : emptyHeaderDetails();
}

function emptyHeaderDetails() {
  return {
    profile: null,
    profileError: '',
    profileLoaded: false,
    bankProfile: null,
    bankProfileError: '',
  };
}

function hasBankProfileDetails(details) {
  return Boolean(details && Object.prototype.hasOwnProperty.call(details, 'bankProfile'));
}

function loadHeaderDetails() {
  const authData = window.localStorage.getItem('authData') || '';

  if (headerDetailsCache?.authData === authData) {
    if (hasBankProfileDetails(headerDetailsCache.details)) {
      return Promise.resolve(headerDetailsCache.details);
    }
    if (headerDetailsCache.promise) return headerDetailsCache.promise;
  }

  const cache = { authData, details: null, promise: null };
  headerDetailsCache = cache;
  cache.promise = Promise.allSettled([getUserProfile(), getBankProfile()]).then(
    ([profileResult, bankProfileResult]) => {
      const details = {
        profile: profileResult.status === 'fulfilled' ? profileResult.value : null,
        profileError: profileResult.status === 'rejected'
          ? profileResult.reason?.message || 'Unable to load user details.'
          : '',
        profileLoaded: true,
        bankProfile: bankProfileResult.status === 'fulfilled'
          ? bankProfileResult.value?.data || bankProfileResult.value
          : null,
        bankProfileError: bankProfileResult.status === 'rejected'
          ? bankProfileResult.reason?.message || 'Unable to load the bank profile.'
          : '',
      };

      if (headerDetailsCache === cache) {
        cache.details = details;
        cache.promise = null;
      }

      return details;
    },
  );

  return cache.promise;
}