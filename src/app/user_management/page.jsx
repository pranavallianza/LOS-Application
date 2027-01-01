'use client';

import { useEffect, useMemo, useState } from 'react';

import { useRouter } from '../../lib/navigation';

import {

  Edit3,
  Eye,
  Plus,

  Search,

  X,

  CheckCircle2,
  UserRound,
  ChevronLeft,
  ChevronRight,

} from 'lucide-react';

import AppShell from '../../components/AppShell';

import PageHeader from '../../components/PageHeader';

import Card from '../../components/Card';
import { PermissionGate } from '../../components/AccessControl';
import { getLeads } from '../../services/localLeads';
import { getIndividualCustomers } from '../../services/individual_customer_onboarding.js';
import { getUsers, normalizeUserRecord } from '../../services/user_management';

const USERS_PER_PAGE = 5;

// normalizeUserRecord is provided by ../../services/user_management

export default function UserManagementPage() {

  const router = useRouter();

  const [employees, setEmployees] = useState([]);

  const [usersLoading, setUsersLoading] = useState(true);

  const [usersError, setUsersError] = useState('');

  const [leads, setLeads] = useState([]);

  const [customers, setCustomers] = useState([]);

  const [customersError, setCustomersError] = useState('');

  const [searchInput, setSearchInput] = useState('');

  const [searchQuery, setSearchQuery] = useState('');

  const [currentPage, setCurrentPage] = useState(1);

  const [notification, setNotification] = useState('');

  useEffect(() => {
    let cancelled = false;
    let notificationTimer;

    const loadUsers = async () => {
      try {
        const users = await getUsers();
        if (!cancelled) setEmployees(users.map(normalizeUserRecord));
      } catch (error) {
        if (!cancelled) {
          setUsersError(error instanceof Error ? error.message : 'Unable to load users.');
        }
      } finally {
        if (!cancelled) setUsersLoading(false);
      }
    };

    const loadCustomers = async () => {
      try {
        const customerRecords = await getIndividualCustomers({ size: 100 });
        if (!cancelled) setCustomers(customerRecords);
      } catch (error) {
        if (!cancelled) {
          setCustomersError(
            error instanceof Error ? error.message : 'Unable to load customers.',
          );
        }
      }
    };

    loadUsers();
    loadCustomers();

    setLeads(getLeads());

    if (typeof window !== 'undefined') {

      const flash = window.sessionStorage.getItem('los_user_notification');

      if (flash) {

        setNotification(flash);

        window.sessionStorage.removeItem('los_user_notification');

        notificationTimer = setTimeout(() => setNotification(''), 6000);

      }

    }

    return () => {
      cancelled = true;
      if (notificationTimer) clearTimeout(notificationTimer);
    };

  }, []);

  // Search logic: triggers only when Search button is clicked or Enter is pressed

  const handleSearch = () => {

    setCurrentPage(1);

    setSearchQuery(searchInput.trim());

  };

  const filteredRecords = useMemo(() => {

    const q = searchQuery.trim().toLowerCase();

    if (!q) return employees;

    return employees.filter((record) => {

      const values = [

        record.empNo,
        record.emp_no,
        record.employeeId,
        record.employee_id,

        record.title,

        record.name,

        record.fullName,

        record.mobile,

        record.branch,

        record.loginBranch,
        record.login_branch_name,

        record.designation,

        record.jobTitle,

        record.position,

        record.systemRole,

        record.system_role,

        record.userRole,

        record.user_role,

        record.role,

        record.status,

      ];

      return values.some((value) => String(value ?? '').toLowerCase().includes(q));

    });

  }, [employees, searchQuery]);

  const pageCount = Math.max(1, Math.ceil(filteredRecords.length / USERS_PER_PAGE));
  const visiblePage = Math.min(currentPage, pageCount);
  const pageStart = filteredRecords.length ? (visiblePage - 1) * USERS_PER_PAGE : 0;
  const pageEnd = Math.min(pageStart + USERS_PER_PAGE, filteredRecords.length);
  const paginatedRecords = filteredRecords.slice(pageStart, pageEnd);

  const tableColumns = ['Sr. No.', 'Emp. No.', 'Employee Name', 'Mobile Number', 'Branch', 'Designation', 'User Role', 'Status', 'Action'];

  const handleEdit = (emp) => {
    const id = emp.id ?? emp.userId ?? emp.user_id ?? emp.empNo ?? emp.employeeId;
    if (!id) {
      setUsersError('This employee record does not have an ID and cannot be edited.');
      return;
    }

    const editRecord = {
      id: emp.id,
      empNo: emp.empNo,
      employeeId: emp.employeeId,
      firstName: emp.firstName,
      middleName: emp.middleName,
      lastName: emp.lastName,
      name: emp.name,
      fullName: emp.fullName,
      title: emp.title,
      gender: emp.gender,
      mobile: emp.mobile,
      dateOfBirth: String(emp.dateOfBirth || '').slice(0, 10),
      userName: emp.userName,
      email: emp.email,
      allow2FA: emp.allow2FA,
      twoFAEnabled: emp.twoFAEnabled,
      designation: emp.designation,
      userRole: emp.userRole,
      roleId: emp.roleId,
      role: emp.role,
      systemRole: emp.systemRole,
      status: emp.status,
      allowMultiBranch: emp.allowMultiBranch,
      multiBranchAccess: emp.multiBranchAccess,
      loginBranch: emp.loginBranch,
      loginBranchId: emp.loginBranchId,
      branch: emp.branch,
      allowLoginOnHolidays: emp.allowLoginOnHolidays,
      loginOnHolidays: emp.loginOnHolidays,
      sessionTimeout: emp.sessionTimeout,
      idleTimeout: emp.idleTimeout,
      inactiveSessionTimeout: emp.inactiveSessionTimeout,
      badLogins: emp.badLogins,
      loginTime: emp.loginTime || '09:00',
      logoutTime: emp.logoutTime || '18:00',
    };
    window.sessionStorage.setItem(
      'los_user_management_edit_record',
      JSON.stringify({ id: String(id), employee: { ...editRecord, id: String(id) } }),
    );
    router.push(`/user_management/edit/${encodeURIComponent(id)}`);
  };

  const handleView = (emp) => {
    const id = emp.id ?? emp.userId ?? emp.user_id ?? emp.empNo ?? emp.employeeId;
    if (!id) {
      setUsersError('This employee record does not have an ID and cannot be viewed.');
      return;
    }

    window.sessionStorage.setItem(
      'los_user_management_view_record',
      JSON.stringify({ id: String(id), employee: { ...emp, id: String(id) } }),
    );
    router.push(`/user_management/view/${encodeURIComponent(id)}`);
  };

  return (

    <AppShell title="User Management">

      <div className="user-management-page">

      <div style={{ marginTop: '-15px', marginBottom: '26px' }}>
        <h1 style={{ margin: 0, color: '#23474C', font: '700 23px Manrope' }}>
          User Management
        </h1>
      </div>

      {/* Notification Banner */}

      {notification && (

        <div

          style={{

            display: 'flex',

            alignItems: 'center',

            justifyContent: 'space-between',

            padding: '12px 18px',

            borderRadius: '8px',

            background: '#eef8f5',

            border: '1px solid #cce8e0',

            color: '#13715b',

            fontSize: '13px',

            fontWeight: 500,

            marginBottom: '20px',

            boxShadow: '0 2px 6px rgba(19, 113, 91, 0.06)',

          }}

        >

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>

            <CheckCircle2 size={18} color="#13715b" />

            <span>{notification}</span>

          </div>

          <button

            type="button"

            onClick={() => setNotification('')}

            style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#13715b', display: 'grid', placeItems: 'center' }}

            aria-label="Dismiss notification"

          >

            <X size={16} />

          </button>

        </div>

      )}


      <div
        className="user-management-overview"
        style={{

          display: 'grid',

          alignItems: 'center',

          gap: '12px',

          marginBottom: '20px',

        }}

      >

        {[

          { key: 'leads', label: 'Total Leads', count: leads.length },

          {
            key: 'customers',
            label: 'Total Customers',
            count: customersError ? '!' : customers.length,
            title: customersError,
          },

          { key: 'employees', label: 'Total Employees', count: employees.length },

        ].map((summary) => {

          return (

            <article

              key={summary.key}

              aria-label={
                summary.title
                  ? `${summary.label}: ${summary.title}`
                  : `${summary.label}: ${summary.count}`
              }

              title={summary.title || undefined}

              style={{

                height: '44px',
                minHeight: '44px',

                padding: '0 14px',

                display: 'flex',

                alignItems: 'center',

                justifyContent: 'space-between',

                gap: '10px',

                border: '1px solid #C6DACF',

                borderRadius: '8px',

                background: '#fff',

                boxShadow: '0 2px 8px rgba(17, 39, 45, 0.03)',

                textAlign: 'left',

              }}

            >

              <span style={{ fontSize: '12px', color: '#718185', fontWeight: 600, whiteSpace: 'nowrap' }}>

                {summary.label}

              </span>

              <strong style={{
                display: 'inline-grid',
                placeItems: 'center',
                minWidth: '28px',
                height: '28px',
                padding: '0 5px',
                borderRadius: '7px',
                background: '#DCFCE7',
                font: '700 16px Manrope',
                color: '#1e3f45',
              }}>

                {summary.count}

              </strong>

            </article>

          );

        })}

      {/* =====================================================

          ENHANCED PROMINENT SEARCH BAR SECTION

      ===================================================== */}

      <div

        className="workspace-toolbar"

        style={{

          display: 'contents',

        }}

      >

        <div className="prominent-search-bar">

          <div className="prominent-search-input">

            <Search size={18} />

            <input

              type="text"

              aria-label="Search employees"

              placeholder="Search employees..."

              value={searchInput}

              onChange={(e) => setSearchInput(e.target.value)}

              onKeyDown={(e) => {

                if (e.key === 'Enter') {

                  handleSearch();

                }

              }}

            />

            {searchInput && (

              <button

                type="button"

                onClick={() => {
                  setSearchInput('');
                  setSearchQuery('');
                  setCurrentPage(1);
                }}

                style={{

                  border: 'none',

                  background: 'transparent',

                  cursor: 'pointer',

                  color: '#7a8e91',

                  padding: '0 4px',

                  display: 'grid',

                  placeItems: 'center',

                }}

                title="Clear input"

                aria-label="Clear employee search"

              >

                <X size={16} />

              </button>

            )}

          </div>

          <button

            type="button"

            className="primary-button"

            onClick={handleSearch}

            style={{

              height: '50px',

              padding: '0 22px',

              fontSize: '13px',

              display: 'inline-flex',

              alignItems: 'center',

              gap: '8px',
              flexShrink: 0,
              background: '#167c78',
              color: '#fff',
              border: '1px solid #167c78',
              boxShadow: '0 4px 12px rgba(23, 126, 122, 0.15)',
            }}

          >

            <Search size={15} />

            Search

          </button>

        </div>

        <PermissionGate module="user-management" action="create">
          <button
            type="button"
            className="primary-button"
            onClick={() => router.push('/user_management/add')}

          style={{

            height: '44px',

            padding: '0 20px',

            fontSize: '13px',

            display: 'inline-flex',

            alignItems: 'center',
            gap: '8px',
            fontWeight: 600,
            background: '#167c78',
            color: '#fff',
            border: '1px solid #167c78',
            boxShadow: '0 4px 12px rgba(23, 126, 122, 0.15)',
          }}

        >

          <Plus size={16} />

          Add User

        </button>
        </PermissionGate>

      </div>
      </div>

      {/* =====================================================

          IMPROVED EMPLOYEE TABLE

          - All column headers bold

          - Column: Employee Name (renamed from Name of the Employee)

          - Reduced excessive spacing between Employee Name and Mobile

          - Subtle row separators and clean hover effect

          - Properly aligned Action column

      ===================================================== */}

      <Card className="table-panel">

        <div className="panel-heading" style={{ marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>

          <div>

            <h2>Employee Directory</h2>

            <p>

              Showing {filteredRecords.length} of {employees.length} employees

              {searchQuery ? ` matching "${searchQuery}"` : ''}

            </p>

          </div>

        </div>

        <div className="table-scroll">

          <table className="employee-directory-table" style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>

            <thead>

              <tr>

                {tableColumns.map((column) => (

                  <th

                    key={column}

                    style={{

                      width: {
                        'Sr. No.': '58px',
                        'Emp. No.': '105px',
                        'Employee Name': '210px',
                        'Mobile Number': '125px',
                        Branch: '140px',
                        Designation: '155px',
                        'User Role': '125px',
                        Status: '105px',
                        Action: '72px',
                      }[column],
                      fontWeight: 700,
                      fontSize: '10px',
                      color: '#173e46',
                      textAlign: ['Sr. No.', 'Action'].includes(column) ? 'center' : undefined,

                    }}

                  >

                    {column}

                  </th>

                ))}

              </tr>

            </thead>

            <tbody>

              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '48px 16px', color: '#7a898b' }}>
                    <div style={{ display: 'grid', placeItems: 'center', gap: '8px' }}>
                      <UserRound size={32} color="#9bb0af" />
                      <strong style={{ color: '#173e46', fontSize: '14px' }}>
                        {usersLoading
                          ? 'Loading users...'
                          : usersError
                            ? 'Unable to load users'
                            : 'No employees found'}
                      </strong>
                      <span style={{ fontSize: '12px' }}>
                        {usersError
                          ? usersError
                          : searchQuery
                            ? 'Try clearing or modifying your search terms.'
                            : 'Click "Add User" to register a new employee.'}
                      </span>
                    </div>

                  </td>

                </tr>

              ) : (
                <>
                  {paginatedRecords.map((emp, index) => (
                  <tr

                    key={emp.id || emp.empNo || index}

                    style={{

                      transition: 'background-color 0.15s ease',

                      borderBottom: '1px solid #edf2f1',

                    }}

                  >

                    <td style={{ color: '#708087', fontSize: '12px', padding: '11px 9px', textAlign: 'center' }}>

                      {pageStart + index + 1}

                    </td>

                    <td style={{ padding: '11px 9px' }}>

                      <strong className="id-text" style={{ fontSize: '12px', fontWeight: 700 }}>

                        {emp.empNo || emp.emp_no || emp.employeeId || emp.employee_id}

                      </strong>

                    </td>

                    <td style={{ padding: '11px 9px', whiteSpace: 'normal', overflowWrap: 'anywhere' }}>

                      <strong style={{ fontSize: '13px', color: '#173e46' }}>

                        {[emp.title, emp.name || emp.fullName].filter(Boolean).join(' ')}

                      </strong>

                      {emp.userName && (
                        <span style={{ fontSize: '10px', color: '#889a9c', display: 'block', marginTop: '2px', overflowWrap: 'anywhere' }}>
                          @{emp.userName}
                        </span>
                      )}

                    </td>

                    <td style={{ color: '#2c4751', fontSize: '11px', padding: '11px 9px', whiteSpace: 'nowrap' }}>

                      {emp.mobile || '-'}

                    </td>

                    <td style={{ color: '#2c4751', fontSize: '11px', padding: '11px 9px', whiteSpace: 'normal', overflowWrap: 'anywhere' }}>

                      {emp.branch || emp.loginBranch || emp.login_branch_name || '-'}

                    </td>

                    <td style={{ color: '#2c4751', fontSize: '11px', padding: '11px 9px', whiteSpace: 'normal', overflowWrap: 'anywhere' }}>

                      {emp.designation || emp.jobTitle || emp.position || '-'}

                    </td>

                    <td style={{ padding: '11px 9px' }}>
                      <span className="role-badge employee-role-badge" style={{ fontWeight: 600, maxWidth: '100%', whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
                        {emp.userRole || emp.user_role || emp.role || '-'}
                      </span>
                    </td>

                    <td style={{ padding: '11px 9px' }}>
                      <span
                        className={`employee-status-badge status-${String(emp.status || '').toLowerCase()}`}
                        style={{
                          display: 'inline-block',
                          padding: '5px 9px',
                          borderRadius: '20px',
                          fontSize: '10px',
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                          border: '1px solid #e2e8f0',
                        }}
                      >
                        {emp.status || 'Not set'}
                      </span>
                    </td>

                    <td style={{ padding: '8px', textAlign: 'center' }}>
                      <PermissionGate module="user-management" action="view">
                        <button
                          type="button"
                          className="icon-button"
                          title="View Employee"
                          aria-label={`View ${emp.name || emp.fullName}`}
                          onClick={() => handleView(emp)}
                          style={{
                            display: 'inline-grid',
                            placeItems: 'center',
                            width: '32px',
                            height: '32px',
                            border: '1px solid #d8e2e1',
                            borderRadius: '6px',
                            color: '#315d5b',
                            background: '#fff',
                          }}
                        >
                          <Eye size={15} aria-hidden="true" />
                        </button>
                      </PermissionGate>
                      <PermissionGate module="user-management" action="edit">
                        <button
                          type="button"
                          className="icon-button"
                          title="Edit Employee"
                          aria-label={`Edit ${emp.name || emp.fullName}`}
                          onClick={() => handleEdit(emp)}
                          style={{
                            display: 'inline-grid',
                            placeItems: 'center',
                            width: '32px',
                            height: '32px',
                            border: '1px solid #d8e2e1',
                            borderRadius: '6px',
                            color: '#167c78',
                            background: '#fff',
                          }}
                        >
                          <Edit3 size={15} aria-hidden="true" />
                        </button>
                      </PermissionGate>
                    </td>

                  </tr>

                  ))}
                </>

              )}

            </tbody>

          </table>

        </div>

        <footer
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '14px',
            padding: '11px 14px',
            borderTop: '1px solid #e8eeec',
            color: '#718284',
            fontSize: '10px',
          }}
        >
          <span>
            Showing {filteredRecords.length ? pageStart + 1 : 0}–{pageEnd} of {filteredRecords.length}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
            <button
              type="button"
              aria-label="Previous page"
              onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
              disabled={visiblePage === 1}
              style={{
                display: 'grid',
                placeItems: 'center',
                width: '30px',
                height: '30px',
                border: '1px solid #d8e3e1',
                borderRadius: '4px',
                background: '#fff',
                color: '#456567',
                cursor: visiblePage === 1 ? 'not-allowed' : 'pointer',
                opacity: visiblePage === 1 ? 0.45 : 1,
              }}
            >
              <ChevronLeft size={15} />
            </button>
            <span style={{ minWidth: '48px', textAlign: 'center', color: '#496163', fontWeight: 700 }}>
              {visiblePage} / {pageCount}
            </span>
            <button
              type="button"
              aria-label="Next page"
              onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))}
              disabled={visiblePage === pageCount}
              style={{
                display: 'grid',
                placeItems: 'center',
                width: '30px',
                height: '30px',
                border: '1px solid #d8e3e1',
                borderRadius: '4px',
                background: '#fff',
                color: '#456567',
                cursor: visiblePage === pageCount ? 'not-allowed' : 'pointer',
                opacity: visiblePage === pageCount ? 0.45 : 1,
              }}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </footer>

      </Card>

      </div>

      <style jsx global>{`
        .los-page-wrap:has(.user-management-page) { width:100%; max-width:none; padding:12px; background:#edf5f9; }
        .user-management-page { max-width:none; min-height:calc(100vh - 78px); padding:10px 8px 22px; color:#183b5d; }
        .user-management-page h1 { color:#183c60!important; font:700 20px Manrope,sans-serif!important; letter-spacing:0; }
        .user-management-page .user-management-overview { grid-template-columns:repeat(12,minmax(0,1fr)); gap:10px!important; margin-bottom:12px!important; }
        .user-management-page .user-management-overview article { min-height:60px!important; height:auto!important; padding:8px 12px!important; border-color:#a9bfd0!important; border-radius:3px!important; background:#edf5f9!important; box-shadow:none!important; }
        .user-management-page .user-management-overview article { grid-column:span 3; }
        .user-management-page .user-management-overview article span { color:#526a80!important; }
        .user-management-page .user-management-overview article strong { border-radius:3px!important; background:#dcebf6!important; color:#183b5d!important; }
        .user-management-page .prominent-search-bar { min-height:42px; gap:8px; margin-bottom:12px; padding:6px 8px; border:1px solid #a9bfd0; border-radius:3px; background:#edf5f9; box-shadow:none; }
        .user-management-page .user-management-overview > .workspace-toolbar { display:contents!important; }
        .user-management-page .user-management-overview .prominent-search-bar { grid-column:1 / span 4; grid-row:2; }
        .user-management-page .user-management-overview .workspace-toolbar > .primary-button { grid-column:10 / span 3; grid-row:1; min-height:60px!important; height:60px!important; justify-content:center; }
        .user-management-page .prominent-search-input { min-height:34px; border-color:#a9bfd0; border-radius:3px; background:#f7fafc; }
        .user-management-page .prominent-search-input input { color:#183b5d; font-size:12px; }
        .user-management-page .primary-button { border-color:#346c96!important; border-radius:3px!important; background:#346c96!important; box-shadow:none!important; }
        .user-management-page .primary-button:hover { border-color:#285a80!important; background:#285a80!important; }
        .user-management-page .table-panel { overflow:hidden; padding:0; border:1px solid #a9bfd0; border-radius:3px; background:#edf5f9; box-shadow:none; }
        .user-management-page .panel-heading { min-height:42px; align-items:center!important; margin:0!important; padding:8px 12px; border-bottom:1px solid #c1d0db; }
        .user-management-page .panel-heading h2 { color:#183b5d; font:700 15px Manrope,sans-serif; }
        .user-management-page .panel-heading p { color:#71869a; font-size:11px; }
        .user-management-page .table-scroll { overflow-x:auto; border:0; border-radius:0; }
        .user-management-page .employee-directory-table { min-width:900px; color:#385169; font-size:12px; }
        .user-management-page .employee-directory-table th { padding:10px 9px; border:1px solid #a9bfd0; background:#dcebf6; color:#183b5d; font-size:11px; }
        .user-management-page .employee-directory-table td { padding:9px; border-bottom:1px solid #c1d0db; background:#edf5f9; }
        .user-management-page .employee-directory-table tbody tr:hover td { background:#dcebf6; }
        .user-management-page .id-text { color:#183b5d!important; }
        .user-management-page .role-badge { border-color:#a9bfd0!important; border-radius:3px!important; background:#dcebf6!important; color:#183b5d!important; }
        .user-management-page .employee-status-badge { border-radius:3px; }
        .user-management-page .icon-button { border-color:#a9bfd0!important; border-radius:3px!important; background:#f7fafc!important; color:#183b5d!important; }
        .user-management-page footer { border-color:#c1d0db!important; background:#edf5f9; color:#526a80!important; }
        .user-management-page footer button { border-color:#a9bfd0!important; border-radius:3px!important; background:#f7fafc!important; color:#183b5d!important; }
        @media(max-width:760px) {
          .user-management-page .user-management-overview { grid-template-columns:1fr; }
          .user-management-page .user-management-overview article { grid-column:auto; }
          .user-management-page .user-management-overview .prominent-search-bar,
          .user-management-page .user-management-overview .workspace-toolbar > .primary-button { grid-column:auto; grid-row:auto; min-height:44px!important; height:44px!important; }
          .user-management-page .prominent-search-bar { flex-wrap:wrap; }
        }
      `}</style>

    </AppShell>

  );

}
