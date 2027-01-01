'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Pencil } from 'lucide-react';
import AppShell from './AppShell';
import Card from './Card';
import PageHeader from './PageHeader';
import { getDepositLoanApplications } from '../services/deposit_loan';

const DETAIL_SECTIONS = [
  { key: 'accountInfo', title: 'Account Info' },
  { key: 'nomination', title: 'Nomination', rowsKey: 'nominees', rowsTitle: 'Nominee Details' },
  { key: 'securityDetails', title: 'Security Details', rowsKey: 'securities', rowsTitle: 'FD Details' },
  { key: 'limit', title: 'Limit' },
  { key: 'repayment', title: 'Repayment', rowsKey: 'repayments', rowsTitle: 'Repayment Schedule' },
  { key: 'basicDetails', title: 'Basic Details' },
  { key: 'disbursementDetails', title: 'Disbursement Details' },
];

const FIELD_LABELS = {
  accountNameType: 'A/c Name',
  accountOpeningDate: 'A/c Opening Date',
  accountNo: 'Account No.',
  accountStatus: 'Account Status',
  accountType: 'Account Type',
  aliasName: 'Alias Name',
  aliasType: 'Alias Type',
  baseCurrency: 'Currency',
  branch: 'Branch',
  cibilScore: 'CIBIL Score',
  customerNo: 'Customer No.',
  customerType: 'Customer Type',
  dateOfBirth: 'Date of Birth',
  depositAmount: 'Deposit Amount',
  depositDate: 'Deposit Date',
  disbursementMode: 'Disbursement Mode',
  effectiveDate: 'Effective Date',
  expiryDate: 'Expiry Date',
  firstName: 'First Name',
  freezeReason: 'Freeze Reason',
  freezeType: 'Freeze Type',
  hniIndicator: 'HNI Indicator',
  interestRatePercent: 'Interest Rate (%)',
  instalmentAmount: 'Instalment Amount',
  instalmentEndDate: 'Instalment End Date',
  instalmentFrequency: 'Instalment Frequency',
  instalmentStartDate: 'Instalment Start Date',
  lastName: 'Last Name',
  linkAccountId: 'Link Account ID',
  loanAmount: 'Loan Amount',
  margin: 'Margin (%)',
  maturityDate: 'Maturity Date',
  maturityValue: 'Maturity Value',
  middleName: 'Middle Name',
  modeOfOperation: 'Mode of Operation',
  moratoriumApplicable: 'Moratorium Applicable',
  moratoriumFromMonth: 'Moratorium From Month',
  moratoriumInterest: 'Moratorium Interest',
  moratoriumPeriodMonths: 'Moratorium Period (Months)',
  moratoriumPrincipal: 'Moratorium Principal',
  moratoriumToMonth: 'Moratorium To Month',
  natureOfAdvance: 'Nature of Advance',
  numberOfInstalments: 'No. of Instalments',
  offsetRatePercent: 'Offset Rate (%)',
  panNo: 'PAN',
  priorityCategory: 'Priority Category',
  prioritySector: 'Priority Sector',
  prioritySubCategory: 'Priority Sub Category',
  productCode: 'Product Code',
  productName: 'Product Name',
  relationshipManagerCode: 'Relationship Manager Code',
  relationshipManagerName: 'Relationship Manager Name',
  sanctionAmount: 'Sanction Amount',
  sanctionedAmount: 'Sanctioned Amount',
  sanctionedDate: 'Sanctioned Date',
  sanctionedLimit: 'Sanctioned Limit',
  sanctioningAuthority: 'Sanctioning Authority',
  schemeCode: 'Scheme Code',
  schemeName: 'Scheme Name',
  securityDescription: 'Security Description',
  securityId: 'Security ID',
  securityType: 'Security Type',
  sharePercentage: 'Share (%)',
  statementFrequency: 'Statement Frequency',
  tenureMonths: 'Tenure (Months)',
  totalInterestRatePercent: 'Total Interest Rate (%)',
  typeOfAdvance: 'Type of Advance',
  weakerCategory: 'Weaker Section Category',
  weakerSection: 'Weaker Section',
  womenCategory: 'Women Category',
};

function unwrapRecord(result) {
  const data = result?.data ?? result;
  return data?.fdApplication ?? data?.depositLoanApplication ?? data?.application ?? data;
}

function getApplicationId(record) {
  const row = unwrapRecord(record) ?? {};
  return String(row.fdApplicationId ?? row.id ?? row.applicationId ?? row._id ?? '').trim();
}

function getRows(result) {
  const data = result?.data ?? result;
  const rows = data?.content ?? data?.fdApplications ?? data?.applications ?? data?.data ?? data;
  return Array.isArray(rows) ? rows : [];
}

function getFieldLabel(key) {
  return FIELD_LABELS[key]
    ?? key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (character) => character.toUpperCase());
}

function formatValue(value) {
  if (value == null || String(value).trim() === '') return 'Not provided';
  return String(value);
}

function getSectionValues(record, sectionKey) {
  const value = record?.[sectionKey];
  const sectionValues = value && typeof value === 'object' && !Array.isArray(value)
    ? value
    : {};
  if (sectionKey === 'nomination') {
    const accountInfo = record?.accountInfo ?? record ?? {};
    const accountName = accountInfo.aliasName
      || [accountInfo.firstName, accountInfo.middleName, accountInfo.lastName].filter(Boolean).join(' ');
    return {
      ...sectionValues,
      customerNo: sectionValues.customerNo || accountInfo.customerNo || '',
      name: sectionValues.name || accountName || '',
    };
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  return sectionKey === 'accountInfo' ? record ?? {} : {};
}

function DetailFields({ values, rowsKey }) {
  const entries = Object.entries(values).filter(([key, value]) => (
    key !== rowsKey && (value == null || typeof value !== 'object')
  ));

  if (!entries.length) return <p className="dl-view-empty">No details available.</p>;

  return (
    <dl className="dl-view-fields">
      {entries.map(([key, value]) => (
        <div className="dl-view-field" key={key}>
          <dt>{getFieldLabel(key)}</dt>
          <dd>{formatValue(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function DetailRows({ rows, title }) {
  const visibleRows = (Array.isArray(rows) ? rows : []).filter((row) => (
    row && typeof row === 'object' && Object.values(row).some((value) => (
      value != null && String(value).trim() !== ''
    ))
  ));

  if (!visibleRows.length) return <p className="dl-view-empty">{title}: no records.</p>;

  const columns = [...new Set(visibleRows.flatMap((row) => Object.keys(row)))];
  return (
    <div className="dl-view-table-wrap">
      <table className="dl-view-table">
        <thead>
          <tr>{columns.map((key) => <th key={key}>{getFieldLabel(key)}</th>)}</tr>
        </thead>
        <tbody>
          {visibleRows.map((row, index) => (
            <tr key={index}>
              {columns.map((key) => <td key={key}>{formatValue(row[key])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function DepositLoanApplicationDetails({ id }) {
  const router = useRouter();
  const [record, setRecord] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [activeSectionKey, setActiveSectionKey] = useState(DETAIL_SECTIONS[0].key);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    const load = async () => {
      let apiError = null;
      let application = null;
      try {
        const result = await getDepositLoanApplications({
          page: 0,
          size: 100,
          search: '',
          signal: controller.signal,
        });
        application = getRows(result).find((row) => getApplicationId(row) === id) ?? null;
      } catch (requestError) {
        if (controller.signal.aborted) return;
        apiError = requestError;
      }

      if (!application) {
        try {
          const stored = JSON.parse(window.sessionStorage.getItem('depositLoanApplication') || 'null');
          if (getApplicationId(stored) === id) application = stored;
        } catch {
          window.sessionStorage.removeItem('depositLoanApplication');
        }
      }

      if (cancelled) return;
      if (application) setRecord(unwrapRecord(application));
      else setError(apiError instanceof Error
        ? apiError.message
        : 'The requested Deposit Loan application could not be found.');
      setLoaded(true);
    };

    load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [id]);

  const backToDashboard = () => router.push('/deposit_loan');
  const activeSectionIndex = DETAIL_SECTIONS.findIndex(({ key }) => key === activeSectionKey);
  const activeSection = DETAIL_SECTIONS[activeSectionIndex] ?? DETAIL_SECTIONS[0];
  const activeSectionValues = getSectionValues(record, activeSection.key);

  if (!loaded || !record) {
    return (
      <AppShell title="Deposit Loan Application Details">
        <main className="dl-view-page">
          <PageHeader
            title={loaded ? 'Unable to Load Application' : 'Loading Application'}
            description={loaded ? error : 'Loading Deposit Loan application details...'}
            action={(
              <button className="dl-view-button secondary" type="button" onClick={backToDashboard}>
                <ArrowLeft size={16} aria-hidden="true" /> Back to applications
              </button>
            )}
          />
        </main>
      </AppShell>
    );
  }

  return (
    <AppShell title="Deposit Loan Application Details">
      <main className="dl-view-page">
        <PageHeader
          title="Deposit Loan Application Details"
          description={`Application ID: ${id}`}
          action={(
            <div className="dl-view-actions">
              <button className="dl-view-button secondary" type="button" onClick={backToDashboard}>
                <ArrowLeft size={16} aria-hidden="true" /> Back
              </button>
              <button
                className="dl-view-button primary"
                type="button"
                onClick={() => router.push(`/deposit_loan/apply.jsx?mode=edit&id=${encodeURIComponent(id)}`)}
              >
                <Pencil size={15} aria-hidden="true" /> Edit
              </button>
            </div>
          )}
        />
        <Card className="dl-view-card">
          <nav className="dl-view-tabs" role="tablist" aria-label="Application detail sections">
            {DETAIL_SECTIONS.map(({ key, title }, index) => (
              <button
                type="button"
                role="tab"
                key={key}
                id={`dl-view-tab-${key}`}
                aria-controls="dl-view-tabpanel"
                aria-selected={key === activeSection.key}
                className={key === activeSection.key ? 'active' : ''}
                onClick={() => setActiveSectionKey(key)}
              >
                {index + 1}. {title}
              </button>
            ))}
          </nav>
          <section
            className="dl-view-section"
            id="dl-view-tabpanel"
            role="tabpanel"
            aria-labelledby={`dl-view-tab-${activeSection.key}`}
          >
            <h2>{activeSection.title}</h2>
            <DetailFields values={activeSectionValues} rowsKey={activeSection.rowsKey} />
            {activeSection.rowsKey && (
              <DetailRows rows={activeSectionValues[activeSection.rowsKey]} title={activeSection.rowsTitle} />
            )}
          </section>
          <div className="dl-view-nav">
            <button
              className="dl-view-button secondary"
              type="button"
              onClick={() => setActiveSectionKey(DETAIL_SECTIONS[activeSectionIndex - 1].key)}
              disabled={activeSectionIndex === 0}
            >
              Previous
            </button>
            <span>Section {activeSectionIndex + 1} of {DETAIL_SECTIONS.length}</span>
            <button
              className="dl-view-button secondary"
              type="button"
              onClick={() => setActiveSectionKey(DETAIL_SECTIONS[activeSectionIndex + 1].key)}
              disabled={activeSectionIndex === DETAIL_SECTIONS.length - 1}
            >
              Next
            </button>
          </div>
        </Card>
      </main>
    </AppShell>
  );
}
