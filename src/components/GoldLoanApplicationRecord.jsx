'use client';

import { useEffect, useState } from 'react';
import { useRouter } from '../lib/navigation';
import { ArrowLeft } from 'lucide-react';
import AppShell from './AppShell';
import Card from './Card';
import PageHeader from './PageHeader';
import {
  LoanApplicationFormPage,
  isGoldLoanApplication,
  normalizeGoldLoanApplication,
} from './GoldLoanApplication';
import GoldLoanApplicationView from './GoldLoanApplicationView';
import {
  getGoldLoanApplication,
  updateGoldLoanApplication,
} from '../services/gold_loan_application';

export default function GoldLoanApplicationRecord({ id, mode }) {
  const router = useRouter();
  const [application, setApplication] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const dashboardPath = '/gold_loan_application';

  useEffect(() => {
    const controller = new AbortController();
    setLoaded(false);
    setApplication(null);
    setLoadError('');

    getGoldLoanApplication(id, controller.signal)
      .then((result) => {
        const responseData = result?.data ?? result;
        const record = responseData?.goldLoanApplication
          ?? responseData?.goldApplication
          ?? responseData?.application
          ?? responseData;
        if (
          !record
          || (
            !record.goldLoanForm
            && record.id === undefined
            && record.applicationId === undefined
            && record.goldApplicationId === undefined
          )
        ) {
          throw new Error('The gold loan application service returned an unsupported application record.');
        }

        const normalized = normalizeGoldLoanApplication(result, id);
        if (!isGoldLoanApplication(normalized)) throw new Error('The returned record is not a Gold Loan application.');
        setApplication(normalized);
      })
      .catch((error) => {
        if (error?.name === 'AbortError' || error?.code === 'ERR_CANCELED') return;
        setLoadError(
          error instanceof Error
            ? error.message
            : 'The Gold Loan application could not be loaded.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoaded(true);
      });

    return () => controller.abort();
  }, [id]);

  const returnToDashboard = () => router.push(dashboardPath);

  const saveApplication = async (updatedApplication) => {
    const result = await updateGoldLoanApplication(id, updatedApplication);
    const responseData = result?.data ?? result;
    const responseRecord = responseData?.goldLoanApplication
      ?? responseData?.goldApplication
      ?? responseData?.application
      ?? responseData;
    const savedApplication = responseRecord?.goldLoanForm
      ? normalizeGoldLoanApplication(responseRecord, id)
      : updatedApplication;

    setApplication((current) => ({ ...current, ...savedApplication }));
  };

  if (!loaded) {
    return (
      <AppShell title="Gold Loan Application">
        <Card className="gold-application-message">
          <p>Loading application details...</p>
        </Card>
      </AppShell>
    );
  }

  if (loadError || !application) {
    return (
      <AppShell title="Gold Loan Application">
        <PageHeader
          title={loadError ? 'Unable to Load Application' : 'Gold Loan Application Not Found'}
          action={(
            <button
              className="icon-button loan-dashboard-back"
              type="button"
              onClick={returnToDashboard}
              aria-label="Back to Gold Loan Dashboard"
              title="Back to Gold Loan Dashboard"
            >
              <ArrowLeft size={19} aria-hidden="true" />
            </button>
          )}
        />
        <Card className="gold-application-message">
          <p>{loadError || 'The requested Gold Loan application could not be found.'}</p>
          <button className="loan-secondary-btn" type="button" onClick={returnToDashboard}>
            <ArrowLeft size={16} aria-hidden="true" />
            Return to Gold Loan Dashboard
          </button>
        </Card>
      </AppShell>
    );
  }

  if (mode === 'view') {
    return (
      <GoldLoanApplicationView
        key={id}
        application={application}
        onBack={returnToDashboard}
        backLabel="Gold Loan Dashboard"
      />
    );
  }

  return (
    <LoanApplicationFormPage
      key={id}
      application={application}
      onBack={returnToDashboard}
      onSave={saveApplication}
      backLabel="Gold Loan Dashboard"
    />
  );
}
