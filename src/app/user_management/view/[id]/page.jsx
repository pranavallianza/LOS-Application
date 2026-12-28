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
import PageHeader from '../../../../components/PageHeader';
import Card from '../../../../components/Card';
import { getUserById, normalizeUserRecord } from '../../../../services/user_management';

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

      let directoryEmployee = null;
      try {
        const cached = JSON.parse(
          window.sessionStorage.getItem('los_user_management_view_record') || 'null',
        );
        if (cached?.employee && String(cached.id) === String(resolvedId)) {
          directoryEmployee = normalizeUserRecord(cached.employee);
        }
      } catch (cacheError) {
        console.error('Unable to read the selected employee record.', cacheError);
      }

      try {
        const user = await getUserById(resolvedId);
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
        <PageHeader
          eyebrow="EMPLOYEE DIRECTORY"
          title="View Employee"
          action={
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                className="secondary-button"
                onClick={() => router.push('/user_management')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
              >
                <ArrowLeft size={16} />
                Back
              </button>
              <button
                type="button"
                className="primary-button"
                onClick={() => router.push(`/user_management/edit/${employee.id ?? empId}`)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
              >
                <Edit3 size={15} />
                Edit Employee
              </button>
            </div>
          }
        />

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
            <ReadOnlyUserField label="Login Time" value={employee.loginTime || '09:00 AM'} />
            <ReadOnlyUserField label="LogOut Time" value={employee.logoutTime || '06:00 PM'} />
          </div>
        </section>
      </div>
      <style jsx global>{`
        .los-page-wrap:has(.employee-details-page) { width:100%; max-width:none; padding:12px; background:#edf5f9; }
        .employee-details-page { max-width:none; min-height:calc(100vh - 78px); padding:10px 8px 22px; color:#183b5d; }
        .employee-details-page .page-header { margin:0 0 12px; }
        .employee-details-page .page-header h1 { color:#183c60; font:700 20px Manrope,sans-serif; letter-spacing:0; }
        .employee-details-page .page-header p { color:#526a80; }
        .employee-details-page .form-card { padding:16px 20px; border:1px solid #a9bfd0!important; border-radius:3px!important; background:#edf5f9!important; box-shadow:none!important; }
        .employee-details-page .form-card-title { border-color:#c1d0db; color:#183b5d; }
        .employee-details-page .form-card-title svg { color:#346c96!important; }
        .employee-view-section { margin:0 0 12px; }
        .employee-view-grid { display:grid; gap:16px 18px; margin-top:16px; }
        .employee-view-personal-grid { grid-template-columns:.55fr .55fr 1.3fr 1.3fr 1.3fr; }
        .employee-view-login-grid { grid-template-columns:repeat(3,minmax(0,1fr)); }
        .employee-view-role-grid { grid-template-columns:repeat(5,minmax(0,1fr)); }
        .employee-view-session-grid { grid-template-columns:repeat(4,minmax(0,1fr)); }
        .employee-view-field { min-width:0; }
        .employee-view-field .form-label { display:block; margin:0 0 8px; color:#385169; }
        .employee-view-field .form-input { width:100%; min-height:40px; box-sizing:border-box; border:1px solid #a9bfd0!important; border-radius:3px!important; background:#f7fafc!important; color:#183b5d!important; }
        .employee-view-field .form-input[readonly] { cursor:default; }
        .employee-details-page .employee-details-grid { align-items:start; gap:12px; }
        .employee-details-page .employee-details-grid > .form-card > div[style*="display: grid"] { gap:8px!important; }
        .employee-details-page .employee-details-grid > .form-card > div[style*="display: grid"] > div { display:grid!important; grid-template-columns:minmax(100px,.65fr) minmax(0,1.35fr); align-items:center; gap:12px; padding:0 0 8px!important; border-bottom:1px solid #c1d0db!important; }
        .employee-details-page .employee-details-grid > .form-card > div[style*="display: grid"] > div:last-child { padding-bottom:0!important; border-bottom:0!important; }
        .employee-details-page .employee-details-grid > .form-card > div[style*="display: grid"] > div > span { color:#526a80!important; }
        .employee-details-page .employee-details-grid > .form-card > div[style*="display: grid"] > div > strong,
        .employee-details-page .employee-details-grid > .form-card > div[style*="display: grid"] > div > span:last-child { display:block; min-height:36px; box-sizing:border-box; padding:9px 11px; border:1px solid #a9bfd0; border-radius:3px; background:#f7fafc; color:#183b5d!important; font-size:12px!important; font-weight:500; letter-spacing:normal!important; }
        .employee-details-page .role-badge { border-color:#a9bfd0; border-radius:3px; background:#dcebf6; color:#183b5d; }
        .employee-details-page .primary-button { border-color:#346c96!important; border-radius:3px!important; background:#346c96!important; box-shadow:none!important; }
        .employee-details-page .secondary-button { border-color:#a9bfd0!important; border-radius:3px!important; background:#f7fafc!important; color:#183b5d!important; }
        @media(max-width:700px) {
          .employee-details-page .form-card { padding:13px!important; }
          .employee-details-page .employee-details-grid > .form-card > div[style*="display: grid"] > div { grid-template-columns:1fr; gap:5px; }
          .employee-view-personal-grid,.employee-view-login-grid,.employee-view-role-grid,.employee-view-session-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
          .employee-view-personal-grid .employee-view-field:nth-child(3),.employee-view-personal-grid .employee-view-field:nth-child(4),.employee-view-personal-grid .employee-view-field:nth-child(5) { grid-column:span 2; }
        }
        @media(max-width:480px) {
          .employee-view-personal-grid,.employee-view-login-grid,.employee-view-role-grid,.employee-view-session-grid { grid-template-columns:1fr; }
          .employee-view-personal-grid .employee-view-field:nth-child(n) { grid-column:auto; }
        }
      `}</style>
    </AppShell>
  );
}
