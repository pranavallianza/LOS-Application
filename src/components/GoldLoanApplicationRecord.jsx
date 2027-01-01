'use client';

import { useEffect, useState } from 'react';
import { useRouter } from '../lib/navigation';
import { ArrowLeft } from 'lucide-react';
import AppShell from './AppShell';
import Card from './Card';
import PageHeader from './PageHeader';
import {
  GoldLoanApplicationView,
  LoanApplicationFormPage,
  getStatusLabel,
  isGoldLoanApplication,
  normalizeGoldLoanApplication,
} from './GoldLoanApplication';
import {
  getGoldLoanApplication,
  updateGoldLoanApplication,
} from '../services/gold_loan_application';

function getApplicationRecord(result) {
  const responseData = result?.data ?? result;
  return responseData?.goldLoanApplication
    ?? responseData?.goldApplication
    ?? responseData?.application
    ?? responseData;
}

function normalizeRequestedApplication(result, requestedId) {
  const record = getApplicationRecord(result);
  const recordId = record?.id ?? record?.applicationId ?? record?.goldApplicationId;
  const loanType = record?.product ?? record?.loanType;

  if (
    recordId === undefined
    || recordId === null
    || String(recordId).trim() !== String(requestedId ?? '').trim()
  ) {
    throw new Error('The returned application ID does not match the requested ID.');
  }
  if (!String(loanType ?? '').trim()) {
    throw new Error('The returned application has no loan type.');
  }

  const normalized = normalizeGoldLoanApplication(result);
  if (!isGoldLoanApplication(normalized)) {
    throw new Error('The returned record is not a Gold Loan application.');
  }
  return normalized;
}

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
      .then((result) => setApplication(normalizeRequestedApplication(result, id)))
      .catch((error) => {
        if (controller.signal.aborted || error?.name === 'AbortError' || error?.code === 'ERR_CANCELED') return;
        setLoadError('Unable to load this Gold Loan application. Please try again.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoaded(true);
      });

    return () => controller.abort();
  }, [id]);

  const returnToDashboard = () => router.push(dashboardPath);

  const saveApplication = async (updatedApplication) => {
    const result = await updateGoldLoanApplication(id, updatedApplication);
    if (result?.success === false || result?.data?.success === false) {
      throw new Error('The Gold Loan application update was unsuccessful.');
    }

    const refreshedResult = await getGoldLoanApplication(id);
    const refreshedResponseData = refreshedResult?.data ?? refreshedResult;
    const refreshedRecord = getApplicationRecord(refreshedResult);
    const savedForm = refreshedRecord?.goldLoanForm ?? refreshedResponseData?.goldLoanForm;
    if (!savedForm || typeof savedForm !== 'object' || Array.isArray(savedForm)) {
      throw new Error('The saved application response did not include saved form values.');
    }
    const savedApplication = normalizeRequestedApplication(refreshedResult, id);

    setApplication((current) => (
      String(current?.id ?? '').trim() === String(savedApplication.id ?? '').trim()
        ? savedApplication
        : current
    ));
    return savedApplication;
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

  if (
    mode !== 'edit'
    || ['Approved', 'Disbursed', 'Rejected'].includes(getStatusLabel(application.status))
  ) {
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
