'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import AppShell from '../../../components/AppShell';
import {
  createDepositLoanApplication,
  getDepositLoanApplications,
  updateDepositLoanApplication,
} from '../../../services/deposit_loan';
import '../deposit-loan.css';

const tabs = ['Account Info', 'Nomination', 'Security Details', 'Limit', 'Repayment', 'Basic Details', 'Disbursement Details'];
const nomineeColumns = [
  { key: 'fullName', label: 'Full Name' },
  { key: 'relation', label: 'Relation' },
  { key: 'dateOfBirth', label: 'Date of Birth', type: 'date' },
  { key: 'guardianName', label: 'Name of the Guardian (if nominee is minor)' },
  { key: 'place', label: 'Place' },
  { key: 'documents', label: 'Documents' },
  { key: 'upload', label: 'Upload' },
  { key: 'mobile', label: 'Mobile' },
  { key: 'sharePercentage', label: '% of Share' },
];
const securityColumns = [
  { key: 'securityType', label: 'Security Type' },
  { key: 'securityDescription', label: 'Security Description' },
  { key: 'accountNo', label: 'Account No' },
  { key: 'depositDate', label: 'Deposit Date', type: 'date' },
  { key: 'depositAmount', label: 'Deposit Amount' },
  { key: 'interestRate', label: 'Int Rate' },
  { key: 'maturityValue', label: 'Maturity Value' },
  { key: 'maturityDate', label: 'Maturity Date', type: 'date' },
  { key: 'margin', label: 'Margin' },
  { key: 'sanctionedAmount', label: 'Sanctioned Amount' },
  { key: 'status', label: 'Status' },
];
const repaymentColumns = [
  { key: 'loanAmount', label: 'Loan Amount' },
  { key: 'instalmentStartDate', label: 'Instalment Start Date', type: 'date' },
  { key: 'rateOfInterest', label: 'Rate of Interest' },
  { key: 'instalmentFrequency', label: 'Instalment Frequency' },
  { key: 'numberOfInstalments', label: 'No. of Instalments' },
  { key: 'instalmentAmount', label: 'Instalment Amount' },
];

const text = (label, key, placeholder = '', wide = false) => ({ label, key, placeholder, wide });
const select = (label, key, options = []) => ({ label, key, type: 'select', options });
const date = (label, key) => ({ label, key, type: 'date' });

const accountFields = [
  text('Customer No', 'customerNo'), text('Account No', 'accountNo', 'New account: leave blank'),
  select('Product Code', 'productCode', ['FD01', 'Deposit Loan']), text('Product Name', 'productName'),
  select('Scheme Code', 'schemeCode', ['FD-SCH']), text('Scheme Name', 'schemeName'),
  select('A/c Name', 'accountNameType', ['Single']), text('First Name', 'firstName'),
  text('Middle Name', 'middleName'), text('Last Name', 'lastName'),
  select('Alias Type', 'aliasType'), text('Alias Name', 'aliasName'),
  text('Customer Type', 'customerType', 'Set by the system'),
  select('Mode of Operation', 'modeOfOperation', ['Single']),
  text('Account Type', 'accountType', 'Set by the system'),
  select('Freeze Type', 'freezeType'), text('Freeze Reason', 'freezeReason'),
  text('Account Status', 'accountStatus', 'Set by the system'), text('PAN No', 'panNo'),
  select('Collect Charges', 'collectCharges', ['Yes', 'No']),
  select('Statement Frequency', 'statementFrequency', ['Monthly', 'Quarterly', 'Half-yearly', 'Yearly']),
  select('Allow Sweep', 'allowSweep', ['Yes', 'No']), date('Next Printing Date', 'nextPrintingDate'),
  select('Base CCY', 'baseCurrency', ['INR']), date('Last Transaction Date', 'lastTransactionDate'),
  text('Relationship Manager Code', 'relationshipManagerCode'),
  text('Relationship Manager Name', 'relationshipManagerName'),
  select('HNI Indicator', 'hniIndicator', ['Yes', 'No']),
];
const limitFields = [
  text('Name', 'name', '', true), text('Sanctioned Limit', 'sanctionedLimit'),
  text('CIBIL Score', 'cibilScore'), date('Sanctioned Date', 'sanctionedDate'),
  text('Sanctioning Authority', 'sanctioningAuthority'), text('Interest Rate %', 'interestRatePercent'),
  text('Offset Rate %', 'offsetRatePercent'), text('Total Interest Rate %', 'totalInterestRatePercent'),
  select('EMI Date Fixed', 'emiDateFixed', ['Yes', 'No']),
  select('Bullet Payment', 'bulletPayment', ['Yes', 'No']),
  select('EMI [Y/N]', 'emiApplicable', ['Yes', 'No']),
  text('Instalment Amount', 'instalmentAmount'), text('Tenure (months)', 'tenureMonths'),
  select('Moratorium [Y/N]', 'moratoriumApplicable', ['Yes', 'No']),
  text('Moratorium Period (months)', 'moratoriumPeriodMonths'),
  select('Moratorium from (month)', 'moratoriumFromMonth'),
  text('Moratorium to (month)', 'moratoriumToMonth'),
  select('Moratorium Principal', 'moratoriumPrincipal', ['Yes', 'No']),
  select('Moratorium Interest', 'moratoriumInterest', ['Yes', 'No']),
  date('Instalment Start Date', 'instalmentStartDate'), date('Instalment End Date', 'instalmentEndDate'),
  date('Expiry Date', 'expiryDate'), select('Asset Classification', 'assetClassification', ['Standard']),
  select('Rescheduled [Y/N]', 'rescheduled', ['Yes', 'No']),
];
const basicFields = [
  text('Name', 'name', '', true), text('Sanctioned Limit', 'sanctionedLimit'),
  select('Term Code', 'termCode', ['12M']),
  select('Borrower Category', 'borrowerCategory', ['Individual']),
  select('Weaker Section', 'weakerSection', ['Yes', 'No']),
  select('Weaker Category', 'weakerCategory', ['None']),
  select('Women Category', 'womenCategory', ['Yes', 'No']),
  select('Priority Sector', 'prioritySector', ['Yes', 'No']),
  select('Priority Category', 'priorityCategory', ['None']),
  select('Priority Sub Category', 'prioritySubCategory', ['None']),
  text('Purpose Code', 'purposeCode'), text('Purpose Sub Code', 'purposeSubCode'),
  select('Type of Advance', 'typeOfAdvance', ['Secured', 'Unsecured']),
  select('Nature of Advance', 'natureOfAdvance', ['Fixed Deposit']),
  select('Industry Type', 'industryType', ['Other']),
  select('NPA Frequency', 'npaFrequency', ['Monthly', 'Quarterly', 'Half-yearly', 'Yearly']),
  select('Industry Sub Type', 'industrySubType', ['Other']),
  select('Secured', 'secured', ['Yes', 'No']),
];
const disbursementFields = [
  text('Link Account ID', 'linkAccountId'),
  select('Branch', 'branch', ['BR-001', '001 - Head Office', '002 - Main Branch']),
  text('Sanction Amount', 'sanctionAmount'), date('Effective Date', 'effectiveDate'),
  select('Disbursement Mode', 'disbursementMode', ['NEFT', 'RTGS', 'IMPS', 'Cheque']),
];

const nameFieldKeys = new Set([
  'firstName',
  'middleName',
  'lastName',
  'aliasName',
  'relationshipManagerName',
  'name',
  'guardianName',
  'fullName',
  'sanctioningAuthority',
]);

const numericFieldKeys = new Set([
  'sanctionedLimit',
  'cibilScore',
  'interestRatePercent',
  'offsetRatePercent',
  'totalInterestRatePercent',
  'instalmentAmount',
  'tenureMonths',
  'moratoriumPeriodMonths',
  'mobile',
  'sharePercentage',
  'depositAmount',
  'interestRate',
  'maturityValue',
  'margin',
  'sanctionedAmount',
  'loanAmount',
  'rateOfInterest',
  'numberOfInstalments',
  'sanctionAmount',
]);

function getValidationError(key, value) {
  if (!value) return '';
  if (nameFieldKeys.has(key) && /\d/.test(value)) {
    return 'Numbers are not allowed in name fields.';
  }
  if (numericFieldKeys.has(key) && !/^[0-9]*[.]?[0-9]*$/.test(value)) {
    return 'Text is not allowed in number fields.';
  }
  return '';
}

const emptyForm = {
  accountInfo: {
    customerNo: '', accountNo: '', productCode: '', productName: '', branch: '',
    accountOpeningDate: '', schemeCode: '', schemeName: '', accountNameType: '',
    firstName: '', middleName: '', lastName: '', aliasType: '', aliasName: '',
    customerType: '', modeOfOperation: '', accountType: '', freezeType: '',
    freezeReason: '', accountStatus: '', panNo: '', collectCharges: '',
    statementFrequency: '', allowSweep: '', nextPrintingDate: '',
    lastTransactionDate: '', baseCurrency: '', relationshipManagerCode: '',
    relationshipManagerName: '', hniIndicator: '',
  },
  nomination: { effectiveDate: '', customerNo: '', name: '', nominees: [] },
  securityDetails: { securityId: '', accountId: '', effectiveDate: '', securities: [] },
  limit: {
    name: '', sanctionedLimit: '', cibilScore: '', sanctionedDate: '',
    sanctioningAuthority: '', interestRatePercent: '', offsetRatePercent: '',
    totalInterestRatePercent: '', emiDateFixed: '', bulletPayment: '',
    emiApplicable: '', instalmentAmount: '', tenureMonths: '',
    moratoriumApplicable: '', moratoriumPeriodMonths: '', moratoriumFromMonth: '',
    moratoriumToMonth: '', moratoriumPrincipal: '', moratoriumInterest: '',
    instalmentStartDate: '', instalmentEndDate: '', expiryDate: '',
    assetClassification: '', rescheduled: '',
  },
  repayment: { loanAmount: '', effectiveDate: '', repayments: [] },
  basicDetails: {
    name: '', sanctionedLimit: '', termCode: '', borrowerCategory: '',
    weakerSection: '', weakerCategory: '', womenCategory: '', prioritySector: '',
    priorityCategory: '', prioritySubCategory: '', purposeCode: '',
    purposeSubCode: '', typeOfAdvance: '', natureOfAdvance: '', industryType: '',
    npaFrequency: '', industrySubType: '', secured: '',
  },
  disbursementDetails: {
    linkAccountId: '', branch: '', sanctionAmount: '', effectiveDate: '',
    disbursementMode: '',
  },
};

function createEmptyRow(columns) {
  return Object.fromEntries(columns.map(({ key }) => [key, '']));
}

function normalizeRows(rows, columns) {
  const source = Array.isArray(rows) && rows.length ? rows : [createEmptyRow(columns)];
  return source.map((row) => Object.fromEntries(columns.map(({ key }) => [key, row?.[key] ?? ''])));
}

function unwrapRecord(result) {
  const data = result?.data ?? result;
  return data?.fdApplication ?? data?.depositLoanApplication ?? data?.application ?? data;
}

function normalizeForm(result) {
  const record = unwrapRecord(result) ?? {};
  const accountInfo = record.accountInfo ?? record;
  const nomination = record.nomination ?? {};
  const securityDetails = record.securityDetails ?? {};
  const limit = record.limit ?? {};
  const repayment = record.repayment ?? {};
  const basicDetails = record.basicDetails ?? {};
  const disbursementDetails = record.disbursementDetails ?? {};

  return {
    accountInfo: { ...emptyForm.accountInfo, ...accountInfo },
    nomination: {
      ...emptyForm.nomination,
      ...nomination,
      nominees: normalizeRows(nomination.nominees, nomineeColumns),
    },
    securityDetails: {
      ...emptyForm.securityDetails,
      ...securityDetails,
      securities: normalizeRows(securityDetails.securities, securityColumns),
    },
    limit: { ...emptyForm.limit, ...limit },
    repayment: {
      ...emptyForm.repayment,
      ...repayment,
      repayments: normalizeRows(repayment.repayments, repaymentColumns),
    },
    basicDetails: { ...emptyForm.basicDetails, ...basicDetails },
    disbursementDetails: { ...emptyForm.disbursementDetails, ...disbursementDetails },
  };
}

function getApplicationId(record) {
  const row = unwrapRecord(record) ?? {};
  return String(row.fdApplicationId ?? row.id ?? row.applicationId ?? row._id ?? '').trim();
}

function getResponseRows(result) {
  const data = result?.data ?? result;
  const rows = data?.content ?? data?.fdApplications ?? data?.applications ?? data?.data ?? data;
  return Array.isArray(rows) ? rows : [];
}

function pickKeys(source, keys) {
  return Object.fromEntries(keys.map((key) => [key, source?.[key] ?? '']));
}

function buildPayload(form) {
  const accountKeys = Object.keys(emptyForm.accountInfo);
  const limitKeys = Object.keys(emptyForm.limit);
  const basicKeys = Object.keys(emptyForm.basicDetails);
  const disbursementKeys = Object.keys(emptyForm.disbursementDetails);

  return {
    accountInfo: pickKeys(form.accountInfo, accountKeys),
    nomination: {
      effectiveDate: form.nomination.effectiveDate ?? '',
      nominees: form.nomination.nominees.map((row) => pickKeys(row, nomineeColumns.map(({ key }) => key))),
    },
    securityDetails: {
      securityId: form.securityDetails.securityId ?? '',
      accountId: form.securityDetails.accountId ?? '',
      effectiveDate: form.securityDetails.effectiveDate ?? '',
      securities: form.securityDetails.securities.map((row) => pickKeys(row, securityColumns.map(({ key }) => key))),
    },
    limit: pickKeys(form.limit, limitKeys),
    repayment: {
      loanAmount: form.repayment.loanAmount ?? '',
      effectiveDate: form.repayment.effectiveDate ?? '',
      repayments: form.repayment.repayments.map((row) => pickKeys(row, repaymentColumns.map(({ key }) => key))),
    },
    basicDetails: pickKeys(form.basicDetails, basicKeys),
    disbursementDetails: pickKeys(form.disbursementDetails, disbursementKeys),
  };
}

function Field({ field, value, onChange, readOnly }) {
  const id = `deposit-${field.key}`;
  const [validationError, setValidationError] = useState('');
  const handleChange = (newValue) => {
    const error = getValidationError(field.key, newValue);
    setValidationError(error);
    if (!error) onChange(newValue);
  };
  const commonProps = {
    id,
    value: value ?? '',
    onChange: (event) => handleChange(event.target.value),
    disabled: readOnly,
    'aria-invalid': validationError ? 'true' : undefined,
  };
  return (
    <label className={`dl-field${field.wide ? ' dl-wide' : ''}`} htmlFor={id}>
      <span>{field.label}</span>
      {field.type === 'select' ? (
        <select {...commonProps}>
          <option value="">-- Select --</option>
          {field.options.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      ) : (
        <input
          {...commonProps}
          type={field.type === 'date' ? 'date' : 'text'}
          placeholder={field.placeholder || (field.type === 'date' ? 'DD/MM/YYYY' : '')}
          readOnly={readOnly}
        />
      )}
      {validationError && <span className="dl-validation-message" role="alert">{validationError}</span>}
    </label>
  );
}

function Grid({ fields, values, onChange, readOnly, className = '' }) {
  return (
    <div className={`dl-grid ${className}`.trim()}>
      {fields.map((field) => (
        <Field
          key={field.key}
          field={field}
          value={values[field.key]}
          onChange={(value) => onChange(field.key, value)}
          readOnly={readOnly}
        />
      ))}
    </div>
  );
}

function DataTable({ columns, rows, onChange, addLabel, readOnly }) {
  const [validationErrors, setValidationErrors] = useState({});
  const updateRow = (rowIndex, key, value) => {
    const errorKey = `${rowIndex}:${key}`;
    const error = getValidationError(key, value);
    setValidationErrors((current) => {
      const next = { ...current };
      if (error) next[errorKey] = error;
      else delete next[errorKey];
      return next;
    });
    if (!error) {
      onChange(rows.map((row, index) => index === rowIndex ? { ...row, [key]: value } : row));
    }
  };
  const add = () => onChange([...rows, createEmptyRow(columns)]);
  const remove = () => onChange(rows.length > 1 ? rows.slice(0, -1) : rows);

  return (
    <section className="dl-table-wrap">
      {!readOnly && (
        <div className="dl-table-actions">
          <button type="button" className="dl-button dl-secondary" onClick={add}>+ {addLabel}</button>
          <button type="button" className="dl-button dl-secondary" onClick={remove}>Remove last row</button>
        </div>
      )}
      <div className="dl-overflow">
        <table className="dl-table">
          <thead><tr><th>Sr</th>{columns.map(({ label, key }) => <th key={key}>{label}</th>)}</tr></thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                <td>{rowIndex + 1}</td>
                {columns.map(({ key, label, type }) => (
                  <td key={key}>
                    {type === 'date' ? (
                      <input aria-label={label} type="date" value={row[key] ?? ''} onChange={(event) => updateRow(rowIndex, key, event.target.value)} readOnly={readOnly} />
                    ) : (
                      <input aria-label={label} type="text" value={row[key] ?? ''} onChange={(event) => updateRow(rowIndex, key, event.target.value)} readOnly={readOnly} aria-invalid={validationErrors[`${rowIndex}:${key}`] ? 'true' : undefined} />
                    )}
                    {validationErrors[`${rowIndex}:${key}`] && <span className="dl-validation-message" role="alert">{validationErrors[`${rowIndex}:${key}`]}</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function DepositLoanApplicationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mode = searchParams.get('mode') || 'apply';
  const applicationId = searchParams.get('id') || '';
  const isView = mode === 'view';
  const isEdit = mode === 'edit';
  const readOnly = isView;
  const [form, setForm] = useState(() => normalizeForm(emptyForm));
  const [activeTab, setActiveTab] = useState(tabs[0]);
  const [loaded, setLoaded] = useState(!applicationId);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!applicationId) return;
    let cancelled = false;
    setLoaded(false);
    setLoadError('');

    const load = async () => {
      try {
        let record = null;
        try {
          const stored = JSON.parse(window.sessionStorage.getItem('depositLoanApplication') || 'null');
          if (getApplicationId(stored) === applicationId) record = stored;
        } catch {
          window.sessionStorage.removeItem('depositLoanApplication');
        }

        if (!record) {
          const result = await getDepositLoanApplications({ page: 0, size: 100, search: '' });
          record = getResponseRows(result).find((row) => getApplicationId(row) === applicationId);
        }

        if (!record) throw new Error('The requested deposit loan application could not be found.');
        if (!cancelled) setForm(normalizeForm(record));
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : 'The deposit loan application could not be loaded.');
      } finally {
        if (!cancelled) setLoaded(true);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [applicationId]);

  const updateSection = (section, key, value) => {
    setForm((current) => ({
      ...current,
      [section]: { ...current[section], [key]: value },
    }));
  };

  const updateCommon = (key, value) => {
    setForm((current) => ({
      ...current,
      accountInfo: { ...current.accountInfo, [key === 'branch' ? 'branch' : 'accountOpeningDate']: value },
      nomination: { ...current.nomination, effectiveDate: key === 'effectiveDate' ? value : current.nomination.effectiveDate },
      securityDetails: { ...current.securityDetails, effectiveDate: key === 'effectiveDate' ? value : current.securityDetails.effectiveDate },
      limit: { ...current.limit, sanctionedDate: key === 'effectiveDate' ? value : current.limit.sanctionedDate },
      repayment: { ...current.repayment, effectiveDate: key === 'effectiveDate' ? value : current.repayment.effectiveDate },
      disbursementDetails: { ...current.disbursementDetails, effectiveDate: key === 'effectiveDate' ? value : current.disbursementDetails.effectiveDate },
    }));
  };

  const submit = async () => {
    setSaving(true);
    setSaveError('');
    try {
      const payload = buildPayload(form);
      if (isEdit) {
        await updateDepositLoanApplication(applicationId, payload);
      } else {
        await createDepositLoanApplication(payload);
      }
      router.push('/deposit_loan');
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'The deposit loan application could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const activeIndex = tabs.indexOf(activeTab);
  const isLastTab = activeIndex === tabs.length - 1;
  const previous = () => setActiveTab(tabs[Math.max(0, activeIndex - 1)]);
  const next = () => setActiveTab(tabs[Math.min(tabs.length - 1, activeIndex + 1)]);

  if (!loaded) {
    return <AppShell title="Deposit Loan Application"><main className="deposit-loan-page dl-application"><p>Loading application details...</p></main></AppShell>;
  }
  if (loadError) {
    return <AppShell title="Deposit Loan Application"><main className="deposit-loan-page dl-application"><p role="alert">{loadError}</p><button className="dl-button dl-secondary" type="button" onClick={() => router.push('/deposit_loan')}>Back to Deposit Loan Customers</button></main></AppShell>;
  }

  const common = (
    <div className="dl-common">
      <Field field={select('Branch', 'branch', ['BR-001', '001 - Head Office', '002 - Main Branch'])} value={form.accountInfo.branch} onChange={(value) => updateCommon('branch', value)} readOnly={readOnly} />
      <Field field={date('Effective Date', 'effectiveDate')} value={form.accountInfo.accountOpeningDate} onChange={(value) => updateCommon('effectiveDate', value)} readOnly={readOnly} />
    </div>
  );

  return (
    <AppShell title={isView ? 'View Deposit Loan Application' : isEdit ? 'Edit Deposit Loan Application' : 'Deposit Loan Account Creation'}>
      <main className="deposit-loan-page dl-application">
        <div className="dl-application-topbar">
          <h1>{isView ? 'View Deposit Loan Application' : isEdit ? 'Edit Deposit Loan Application' : 'Deposit Loan Account Creation'}</h1>
          <button type="button" className="dl-back-button" onClick={() => router.push('/deposit_loan')}><ArrowLeft size={16} aria-hidden="true" /> Back</button>
        </div>
        <nav className="dl-tabs" aria-label="Account sections">
          {tabs.map((tab) => <button type="button" key={tab} className={tab === activeTab ? 'active' : ''} onClick={() => setActiveTab(tab)}>{tab}</button>)}
        </nav>
        <section className="dl-panel">
          <div className="dl-panel-heading"><div><h2>{activeTab}</h2><p>Enter the details for this section.</p></div>{common}</div>
          {activeTab === 'Account Info' && <><Grid fields={accountFields} values={form.accountInfo} onChange={(key, value) => updateSection('accountInfo', key, value)} readOnly={readOnly} /><p className="dl-note">Product availability and account defaults are configured by your administrator.</p></>}
          {activeTab === 'Nomination' && <><Grid fields={[text('Customer No', 'customerNo'), text('Name', 'name', '', true)]} values={form.nomination} onChange={(key, value) => updateSection('nomination', key, value)} readOnly={readOnly} /><DataTable columns={nomineeColumns} rows={form.nomination.nominees} onChange={(rows) => updateSection('nomination', 'nominees', rows)} addLabel="Add Nominee Details" readOnly={readOnly} /></>}
          {activeTab === 'Security Details' && <><Grid fields={[text('Security ID', 'securityId'), text('Account ID', 'accountId')]} values={form.securityDetails} onChange={(key, value) => updateSection('securityDetails', key, value)} readOnly={readOnly} /><DataTable columns={securityColumns} rows={form.securityDetails.securities} onChange={(rows) => updateSection('securityDetails', 'securities', rows)} addLabel="Add Security Details" readOnly={readOnly} /></>}
          {activeTab === 'Limit' && <Grid fields={limitFields} values={form.limit} onChange={(key, value) => updateSection('limit', key, value)} readOnly={readOnly} className="dl-limit-grid" />}
          {activeTab === 'Repayment' && <><Grid fields={[text('Loan Amount', 'loanAmount')]} values={form.repayment} onChange={(key, value) => updateSection('repayment', key, value)} readOnly={readOnly} /><DataTable columns={repaymentColumns} rows={form.repayment.repayments} onChange={(rows) => updateSection('repayment', 'repayments', rows)} addLabel="Add instalment" readOnly={readOnly} /></>}
          {activeTab === 'Basic Details' && <Grid fields={basicFields} values={form.basicDetails} onChange={(key, value) => updateSection('basicDetails', key, value)} readOnly={readOnly} className="dl-basic-grid" />}
          {activeTab === 'Disbursement Details' && <Grid fields={disbursementFields} values={form.disbursementDetails} onChange={(key, value) => updateSection('disbursementDetails', key, value)} readOnly={readOnly} />}
        </section>
        {saveError && <p className="dl-note" role="alert">{saveError}</p>}
        <footer className="dl-footer">
          {activeIndex > 0 && <button className="dl-button dl-secondary" type="button" onClick={previous}><ChevronLeft size={15} aria-hidden="true" /> Previous</button>}
          {isView ? (
            <button className="dl-button dl-primary" type="button" onClick={next} disabled={isLastTab}>Next <ChevronRight size={15} aria-hidden="true" /></button>
          ) : (
            isLastTab
              ? <button className="dl-button dl-primary" type="button" onClick={submit} disabled={saving}>{saving ? 'Submitting...' : 'Submit'}</button>
              : <button className="dl-button dl-primary" type="button" onClick={next}>Next <ChevronRight size={15} aria-hidden="true" /></button>
          )}
        </footer>
      </main>
    </AppShell>
  );
}

export default function DepositLoanApplicationPage() {
  return (
    <Suspense fallback={<AppShell title="Deposit Loan Application"><main className="deposit-loan-page dl-application"><p>Loading...</p></main></AppShell>}>
      <DepositLoanApplicationContent />
    </Suspense>
  );
}
