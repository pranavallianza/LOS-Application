'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useRouter } from '../../../../lib/navigation';
import { AlertCircle, ArrowLeft } from 'lucide-react';

import AppShell from '../../../../components/AppShell';
import UserForm from '../../../../components/UserForm';
import Card from '../../../../components/Card';
import { getUserById, normalizeUserRecord } from '../../../../services/user_management';

export default function EditUserPage() {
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
          window.sessionStorage.getItem('los_user_management_edit_record') || 'null',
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
      <AppShell title="Edit Employee">
        <div style={{ padding: '60px 0', textAlign: 'center', color: '#7a8e91' }}>
          Loading employee details...
        </div>
      </AppShell>
    );
  }

  if (!employee) {
    return (
      <AppShell title="Employee Not Found">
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
      </AppShell>
    );
  }

  return (
    <AppShell title={`Edit: ${employee.name || employee.fullName}`}>
      {error && (
        <div role="status" style={{ maxWidth: '900px', margin: '0 auto 16px', padding: '12px 16px', border: '1px solid #e8d9b2', borderRadius: '8px', background: '#fffbeb', color: '#765b20', fontSize: '13px' }}>
          Showing the employee details from the directory because the full record could not be refreshed: {error}
        </div>
      )}
      <UserForm mode="edit" initialData={employee} />
    </AppShell>
  );
}
