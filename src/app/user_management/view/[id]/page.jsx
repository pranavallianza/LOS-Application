'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useRouter } from '../../../../lib/navigation';
import {
  ArrowLeft,
  Clock,
  Edit3,
  Lock,
  Shield,
  User,
  AlertCircle,
} from 'lucide-react';

import AppShell from '../../../../components/AppShell';
import Card from '../../../../components/Card';
import { getUserById, normalizeUserRecord } from '../../../../services/user_management';
import { normalizeTo24HourTime } from '../../../../utils/validation';

function ReadOnlyUserField({ label, value, type = 'text' }) {
  return (
    <div className="employee-view-field">
      <label className="form-label">{label}</label>
      <input className="form-input" type={type} value={value ?? ''} readOnly aria-label={label} />
    </div>
  );
}

export default function ViewUserPage() {
  const router = useRouter();
  const routeParams = useParams();
  const resolvedId = routeParams?.id;

  const [employee, setEmployee] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setEmployee(null);
    setError('');
    setLoading(true);

    const loadEmployee = async () => {
      if (!resolvedId) {
        setLoading(false);
        return;
      }

      const decodedId = (() => {
        try { return decodeURIComponent(String(resolvedId)); } catch { return String(resolvedId); }
      })();

      let directoryEmployee = null;
      try {
        const cached = JSON.parse(
          window.sessionStorage.getItem('los_user_management_view_record') || 'null',
        );
        if (cached?.employee && (String(cached.id) === String(resolvedId) || String(cached.id) === decodedId)) {
          directoryEmployee = normalizeUserRecord(cached.employee);
        }
      } catch (cacheError) {
        console.error('Unable to read the selected employee record.', cacheError);
      }

      try {
        const user = await getUserById(decodedId);
        if (!user || typeof user !== 'object') {
          throw new Error('The employee service returned no record for this ID.');
        }
        const normalizedUser = normalizeUserRecord(user);
        if (!normalizedUser?.id && !normalizedUser?.empNo && !normalizedUser?.employeeId && !normalizedUser?.name) {
          throw new Error('The employee service returned no record for this ID.');
        }
        if (!cancelled) setEmployee(normalizedUser);
      } catch (loadError) {
        if (!cancelled) {
          if (directoryEmployee) setEmployee(directoryEmployee);
          setError(loadError instanceof Error ? loadError.message : 'Unable to load user details.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadEmployee();
    return () => {
      cancelled = true;
    };
  }, [resolvedId]);

  if (loading) {
    return (
      <AppShell title="Employee Details">
        <div className="employee-details-page" style={{ padding: '60px 0', textAlign: 'center', color: '#7a8e91' }}>
          Loading employee details...
        </div>
      </AppShell>
    );
  }

  if (!employee) {
    return (
      <AppShell title="Employee Not Found">
        <div className="employee-details-page">
          <Card style={{ padding: '36px', textAlign: 'center', maxWidth: '560px', margin: '40px auto' }}>
            <div
              style={{
                width: '50px',
                height: '50px',
                borderRadius: '50%',
                background: '#fef2f2',
                color: '#dc2626',
                display: 'grid',
                placeItems: 'center',
                margin: '0 auto 16px',
              }}
            >
              <AlertCircle size={26} />
            </div>
            <h2 style={{ fontSize: '18px', color: '#173e46', margin: '0 0 8px' }}>
              Employee Record Not Found
            </h2>
            <p style={{ color: '#7a8e91', fontSize: '13px', margin: '0 0 24px' }}>
              {error || 'The requested employee identifier could not be located in the directory.'}
            </p>
            <button
              type="button"
              className="primary-button"
              onClick={() => router.push('/user_management')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
            >
              <ArrowLeft size={16} />
              Return to User Management
            </button>
          </Card>
        </div>
      </AppShell>
    );
  }

  const fullName = employee.name || employee.fullName || `${employee.firstName || ''} ${employee.lastName || ''}`.trim();
  const empId = employee.empNo || employee.employeeId;

  return (
    <AppShell title={`Employee: ${fullName}`}>
      <div className="employee-details-page employee-view-form">
        {error && (
          <div role="status" style={{ marginBottom: '16px', padding: '12px 16px', border: '1px solid #e8d9b2', borderRadius: '8px', background: '#fffbeb', color: '#765b20', fontSize: '13px' }}>
            Showing employee details from the directory because the full record could not be refreshed: {error}
          </div>
        )}
        <div className="employee-view-toolbar">
          <button
            type="button"
            className="secondary-button"
            onClick={() => router.push('/user_management')}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Back
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              const targetId = employee.id ?? empId;
              window.sessionStorage.setItem(
                'los_user_management_edit_record',
                JSON.stringify({ id: String(targetId), employee: { ...employee, id: String(targetId) } }),
              );
              router.push(`/user_management/edit/${encodeURIComponent(targetId)}`);
            }}
          >
            <Edit3 size={15} aria-hidden="true" />
            Edit Employee
          </button>
        </div>

        <section className="form-card employee-view-section">
          <div className="form-card-title"><User size={18} /><span>Employee and Personal Information</span></div>
          <div className="employee-view-grid employee-view-personal-grid">
            <ReadOnlyUserField label="Emp ID" value={empId} />
            <ReadOnlyUserField label="Title" value={employee.title} />
            <ReadOnlyUserField label="First Name" value={employee.firstName || fullName.split(' ')[0]} />
            <ReadOnlyUserField label="Middle Name" value={employee.middleName} />
            <ReadOnlyUserField label="Last Name" value={employee.lastName || fullName.split(' ').slice(1).join(' ')} />
            <ReadOnlyUserField label="Mobile" value={employee.mobile} />
            <ReadOnlyUserField label="Date of Birth" value={employee.dateOfBirth} />
          </div>
        </section>

        <section className="form-card employee-view-section">
          <div className="form-card-title"><Lock size={18} /><span>Login Information</span></div>
          <div className="employee-view-grid employee-view-login-grid">
            <ReadOnlyUserField label="User Name" value={employee.userName} />
            <ReadOnlyUserField label="Password" value="••••••••••••" />
            <ReadOnlyUserField label="Email ID" value={employee.email} />
          </div>
        </section>

        <section className="form-card employee-view-section">
          <div className="form-card-title"><Shield size={18} /><span>Role and Access Information</span></div>
          <div className="employee-view-grid employee-view-role-grid">
            <ReadOnlyUserField label="Designation" value={employee.designation || 'Staff'} />
            <ReadOnlyUserField label="User Role" value={employee.userRole || employee.role} />
            <ReadOnlyUserField label="System Role" value={employee.systemRole} />
            <ReadOnlyUserField label="Login Branch" value={employee.loginBranch || employee.branch || 'Head Office'} />
            <ReadOnlyUserField label="Status" value={employee.status} />
          </div>
        </section>

        <section className="form-card employee-view-section">
          <div className="form-card-title"><Clock size={18} /><span>Session and Login Settings</span></div>
          <div className="employee-view-grid employee-view-session-grid">
            <ReadOnlyUserField label="Session Timeout (in sec)" value={employee.sessionTimeout ?? employee.idleTimeout ?? employee.inactiveSessionTimeout} />
            <ReadOnlyUserField label="Login Time" value={normalizeTo24HourTime(employee.loginTime) || '09:00'} />
            <ReadOnlyUserField label="LogOut Time" value={normalizeTo24HourTime(employee.logoutTime) || '18:00'} />
          </div>
        </section>
      </div>
      <style jsx global>{`
        .los-page-wrap:has(.employee-details-page) {
          width: 100%;
          max-width: none;
          padding: 8px;
          background: #edf5f9;
          scrollbar-width: none;
        }
        .los-page-wrap:has(.employee-details-page)::-webkit-scrollbar {
          display: none;
        }
        .employee-details-page {
          width: 100%;
          max-width: none;
          min-height: calc(100vh - 78px);
          padding: 4px 8px 18px;
          color: #183b5d;
        }
        .employee-view-toolbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin: 0 0 10px;
        }
        .employee-view-toolbar button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          min-height: 32px;
          padding: 0 12px;
          border-radius: 3px !important;
          font-size: 11px;
        }
        .employee-details-page .form-card {
          padding: 12px 16px;
          border: 1px solid #a9bfd0 !important;
          border-radius: 3px !important;
          background: #edf5f9 !important;
          box-shadow: none !important;
        }
        .employee-details-page .form-card-title {
          min-height: 28px;
          margin-bottom: 0;
          border-color: #c1d0db;
          color: #183b5d;
          font-size: 13px;
        }
        .employee-details-page .form-card-title svg {
          color: #346c96 !important;
        }
        .employee-view-section {
          margin: 0 0 9px;
        }
        .employee-view-grid {
          display: grid;
          grid-template-columns: repeat(12, minmax(0, 1fr));
          gap: 9px 14px;
          margin-top: 10px;
        }
        .employee-view-personal-grid > .employee-view-field {
          grid-column: span 3;
        }
        .employee-view-personal-grid > .employee-view-field:nth-child(n + 5) {
          grid-column: span 4;
        }
        .employee-view-login-grid > .employee-view-field,
        .employee-view-session-grid > .employee-view-field {
          grid-column: span 4;
        }
        .employee-view-role-grid > .employee-view-field {
          grid-column: span 3;
        }
        .employee-view-role-grid > .employee-view-field:last-child {
          grid-column: span 6;
        }
        .employee-view-field {
          display: grid;
          grid-template-columns: minmax(90px, 40%) minmax(0, 1fr);
          align-items: center;
          gap: 8px;
          min-width: 0;
        }
        .employee-view-field .form-label {
          display: block;
          min-width: 0;
          margin: 0;
          color: #385169;
          font-size: 10px;
          line-height: 1.25;
        }
        .employee-view-field .form-input {
          width: 100%;
          min-width: 0;
          height: 32px;
          min-height: 32px;
          box-sizing: border-box;
          padding: 0 8px;
          border: 1px solid #a9bfd0 !important;
          border-radius: 3px !important;
          background: #f7fafc !important;
          color: #183b5d !important;
          font-size: 11px;
        }
        .employee-view-field .form-input[readonly] {
          cursor: default;
        }
        .employee-details-page .role-badge {
          border-color: #a9bfd0;
          border-radius: 3px;
          background: #dcebf6;
          color: #183b5d;
        }
        .employee-view-toolbar .primary-button {
          border-color: #346c96 !important;
          background: #346c96 !important;
          box-shadow: none !important;
        }
        .employee-view-toolbar .secondary-button {
          border-color: #a9bfd0 !important;
          background: #f7fafc !important;
          color: #183b5d !important;
        }
        @media (max-width: 900px) {
          .employee-view-grid {
            grid-template-columns: repeat(6, minmax(0, 1fr));
          }
          .employee-view-personal-grid > .employee-view-field,
          .employee-view-personal-grid > .employee-view-field:nth-child(n + 5),
          .employee-view-login-grid > .employee-view-field,
          .employee-view-role-grid > .employee-view-field,
          .employee-view-role-grid > .employee-view-field:last-child,
          .employee-view-session-grid > .employee-view-field {
            grid-column: span 3;
          }
        }
        @media (max-width: 480px) {
          .employee-details-page .form-card {
            padding: 11px !important;
          }
          .employee-view-grid {
            grid-template-columns: minmax(0, 1fr);
          }
          .employee-view-personal-grid > .employee-view-field,
          .employee-view-personal-grid > .employee-view-field:nth-child(n + 5),
          .employee-view-login-grid > .employee-view-field,
          .employee-view-role-grid > .employee-view-field,
          .employee-view-role-grid > .employee-view-field:last-child,
          .employee-view-session-grid > .employee-view-field {
            grid-column: 1 / -1;
          }
        }
      `}</style>
    </AppShell>
  );
}
