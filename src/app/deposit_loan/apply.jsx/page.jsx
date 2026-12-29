'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import AppShell from '../../../components/AppShell';
import {
  createDepositLoanApplication,
  getDepositLoanApplications,
  updateDepositLoanApplication,
} from '../../../services/deposit_loan';
import './deposit-loan-apply.css';

const tabs = [
  'Account Info',
  'Nomination',
  'Security Details',
  'Limit',
  'Repayment',
  'Basic Details',
  'Disbursement Details',
];

const BRANCH_OPTIONS = ['BR-001', '001 - Head Office', '002 - Main Branch'];
const PRODUCT_OPTIONS = ['FD01', 'Deposit Loan'];
const TITLE_OPTIONS = ['Mr', 'Mrs', 'Ms', 'Dr', 'M/s', 'Single'];
const MODE_OF_OP_OPTIONS = ['Single', 'Jointly', 'Either or Survivor', 'Anyone or Survivor'];
const FREEZE_TYPE_OPTIONS = ['None', 'Debit Freeze', 'Credit Freeze', 'Total Freeze'];
const YES_NO_OPTIONS = ['Yes', 'No'];
const FREQUENCY_OPTIONS = ['Monthly', 'Quarterly', 'Half-yearly', 'Yearly'];
const BASE_CCY_OPTIONS = ['INR'];
const RELATION_OPTIONS = ['Spouse', 'Son', 'Daughter', 'Father', 'Mother', 'Brother', 'Sister', 'Other'];
const SECURITY_TYPE_OPTIONS = ['Fixed Deposit', 'Recurring Deposit', 'Term Deposit', 'Other'];
const SECURITY_STATUS_OPTIONS = ['Active', 'Pledged', 'Lien Marked', 'Released', 'Closed'];
const MORATORIUM_FROM_OPTIONS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
const ASSET_CLASS_OPTIONS = ['Standard', 'Sub-Standard', 'Doubtful', 'Loss'];
const TERM_CODE_OPTIONS = ['12M'];
const BORROWER_CAT_OPTIONS = ['Individual'];
const WEAKER_CAT_OPTIONS = ['None'];
const PRIORITY_CAT_OPTIONS = ['None'];
const ADVANCE_TYPE_OPTIONS = ['Secured', 'Unsecured'];
const ADVANCE_NATURE_OPTIONS = ['Fixed Deposit'];
const INDUSTRY_TYPE_OPTIONS = ['Other'];
const DISBURSEMENT_MODE_OPTIONS = ['NEFT', 'RTGS', 'IMPS', 'Cheque'];

const nomineeColumns = [
  { key: 'fullName', label: 'Full Name', type: 'text', minWidth: 135 },
  { key: 'relation', label: 'Relation', type: 'select', options: RELATION_OPTIONS, placeholder: '-- Select --', minWidth: 96 },
  { key: 'dateOfBirth', label: 'Date of Birth', type: 'date', minWidth: 120 },
  { key: 'guardianName', label: 'Name of the Guardian (in case if Nominee is minor)', type: 'text', minWidth: 265 },
  { key: 'place', label: 'Place', type: 'text', minWidth: 95 },
  { key: 'documents', label: 'Documents', type: 'text', minWidth: 110 },
  { key: 'upload', label: 'Upload', type: 'file', minWidth: 140 },
  { key: 'mobile', label: 'Mobile', type: 'text', minWidth: 105 },
  { key: 'sharePercentage', label: '% of Share', type: 'text', minWidth: 100 },
];

const securityColumns = [
  { key: 'securityType', label: 'Security Type', type: 'select', options: SECURITY_TYPE_OPTIONS, placeholder: '-- Select --', minWidth: 108 },
  { key: 'securityDescription', label: 'Security Description', type: 'text', minWidth: 140 },
  { key: 'accountNo', label: 'Account No', type: 'text', minWidth: 98 },
  { key: 'depositDate', label: 'Deposit Date', type: 'date', minWidth: 116 },
  { key: 'depositAmount', label: 'Deposit Amount', type: 'text', minWidth: 112 },
  { key: 'interestRate', label: 'Int Rate', type: 'text', minWidth: 78 },
  { key: 'maturityValue', label: 'Maturity Value', type: 'text', minWidth: 112 },
  { key: 'maturityDate', label: 'Maturity Date', type: 'date', minWidth: 116 },
  { key: 'margin', label: 'Margin', type: 'text', minWidth: 78 },
  { key: 'sanctionedAmount', label: 'Sanctioned Amount', type: 'text', minWidth: 122 },
  { key: 'status', label: 'Status', type: 'select', options: SECURITY_STATUS_OPTIONS, placeholder: '-- Select --', minWidth: 72 },
];

const repaymentColumns = [
  { key: 'loanAmount', label: 'Loan Amount', type: 'text', minWidth: 140 },
  { key: 'instalmentStartDate', label: 'Instalment Start Date', type: 'date', minWidth: 130 },
  { key: 'rateOfInterest', label: 'Rate of Interest', type: 'text', minWidth: 140 },
  { key: 'instalmentFrequency', label: 'Instalment Frequency', type: 'select', options: FREQUENCY_OPTIONS, placeholder: '-- Select --', minWidth: 130 },
  { key: 'numberOfInstalments', label: 'No. of Instalments', type: 'text', minWidth: 140 },
  { key: 'instalmentAmount', label: 'Instalment Amount', type: 'text', minWidth: 140 },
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
    name: '', sanctionedLimit: '', cibilScore: '', effectiveDate: '', sanctionedDate: '',
    sanctioningAuthority: '', interestRatePercent: '', offsetRatePercent: '',
    totalInterestRatePercent: '0', emiDateFixed: '', bulletPayment: '',
    emiApplicable: '', instalmentAmount: '', tenureMonths: '',
    moratoriumApplicable: '', moratoriumPeriodMonths: '', moratoriumFromMonth: '',
    moratoriumToMonth: '', moratoriumPrincipal: '', moratoriumInterest: '',
    instalmentStartDate: '', instalmentEndDate: '', expiryDate: '',
    assetClassification: '', rescheduled: '',
  },
  repayment: { loanAmount: '', effectiveDate: '', repayments: [] },
  basicDetails: {
    name: '', sanctionedLimit: '', effectiveDate: '', termCode: '', borrowerCategory: '',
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
    limit: {
      ...emptyForm.limit,
      ...limit,
      totalInterestRatePercent: limit.totalInterestRatePercent ?? '0',
    },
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

function TextInput({
  id,
  name,
  value,
  onChange,
  placeholder = '',
  className = '',
  readOnly = false,
  isSystem = false,
  errorKey,
}) {
  const [validationError, setValidationError] = useState('');
  const handleChange = (event) => {
    const nextValue = event.target.value;
    const error = errorKey ? getValidationError(errorKey, nextValue) : '';
    setValidationError(error);
    if (!error) onChange(nextValue);
  };

  return (
    <span className="dl-cbs-control-wrap">
      <input
        id={id}
        name={name}
        type="text"
        className={`dl-cbs-input${isSystem ? ' is-system' : ''}${className ? ` ${className}` : ''}`}
        value={value ?? ''}
        onChange={handleChange}
        placeholder={placeholder}
        readOnly={readOnly}
        disabled={readOnly}
        aria-invalid={validationError ? 'true' : undefined}
      />
      {validationError && <span className="dl-cbs-error" role="alert">{validationError}</span>}
    </span>
  );
}

function DateInput({ id, name, value, onChange, className = '', readOnly = false }) {
  return (
    <input
      id={id}
      name={name}
      type="date"
      className={`dl-cbs-input${className ? ` ${className}` : ''}`}
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value)}
      placeholder="DD/MM/YYYY"
      readOnly={readOnly}
      disabled={readOnly}
    />
  );
}

function SelectInput({
  id,
  name,
  value,
  onChange,
  options = [],
  placeholder = '-- Select --',
  className = '',
  readOnly = false,
}) {
  return (
    <select
      id={id}
      name={name}
      className={`dl-cbs-select${className ? ` ${className}` : ''}`}
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value)}
      disabled={readOnly}
    >
      <option value="">{placeholder}</option>
      {options.map((item) => (
        <option key={item} value={item}>{item}</option>
      ))}
    </select>
  );
}

function FormTable({
  tableClassName,
  columns,
  rows,
  onChange,
  readOnly,
  showSr = true,
  addLabel,
  removeLabel,
}) {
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
      onChange(rows.map((row, index) => (index === rowIndex ? { ...row, [key]: value } : row)));
    }
  };

  const addRow = () => onChange([...rows, createEmptyRow(columns)]);
  const removeLastRow = () => onChange(rows.length > 1 ? rows.slice(0, -1) : rows);

  return (
    <div>
      {!readOnly && (
        <div className="dl-cbs-table-actions">
          <button type="button" className="dl-cbs-btn-light" onClick={addRow}>
            {addLabel}
          </button>
          {removeLabel && (
            <button type="button" className="dl-cbs-btn-light" onClick={removeLastRow}>
              {removeLabel}
            </button>
          )}
        </div>
      )}
      <div className="dl-cbs-table-wrap">
        <table className={`dl-cbs-table ${tableClassName}`}>
          <thead>
            <tr>
              {showSr && <th>Sr</th>}
              {columns.map(({ key, label, minWidth }) => (
                <th key={key} style={minWidth ? { minWidth } : undefined}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {showSr && <td className="dl-cbs-sr">{rowIndex + 1}</td>}
                {columns.map(({ key, label, type, options, placeholder }) => {
                  const err = validationErrors[`${rowIndex}:${key}`];
                  return (
                    <td key={key}>
                      {type === 'select' ? (
                        <select
                          aria-label={label}
                          className="dl-cbs-select"
                          value={row[key] ?? ''}
                          onChange={(event) => updateRow(rowIndex, key, event.target.value)}
                          disabled={readOnly}
                        >
                          <option value="">{placeholder || '-- Select --'}</option>
                          {options.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      ) : type === 'date' ? (
                        <input
                          aria-label={label}
                          type="date"
                          className="dl-cbs-input"
                          value={row[key] ?? ''}
                          onChange={(event) => updateRow(rowIndex, key, event.target.value)}
                          placeholder="DD/MM/YYYY"
                          readOnly={readOnly}
                          disabled={readOnly}
                        />
                      ) : type === 'file' ? (
                        <input
                          aria-label={label}
                          type="file"
                          disabled={readOnly}
                          onChange={(event) => {
                            const fileName = event.target.files?.[0]?.name ?? '';
                            updateRow(rowIndex, key, fileName);
                          }}
                        />
                      ) : (
                        <input
                          aria-label={label}
                          type="text"
                          className="dl-cbs-input"
                          value={row[key] ?? ''}
                          onChange={(event) => updateRow(rowIndex, key, event.target.value)}
                          readOnly={readOnly}
                          disabled={readOnly}
                          aria-invalid={err ? 'true' : undefined}
                        />
                      )}
                      {err && <span className="dl-cbs-error" role="alert">{err}</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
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
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : 'The deposit loan application could not be loaded.');
        }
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

  const updateBranch = (value) => {
    updateSection('accountInfo', 'branch', value);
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

  const pageTitle = isView
    ? 'Deposit Loan Account Creation'
    : isEdit
      ? 'Deposit Loan Account Creation'
      : 'Deposit Loan Account Creation';

  if (!loaded) {
    return (
      <AppShell title={pageTitle}>
        <main className="dl-cbs-page">
          <div className="dl-cbs-titlebar"><h1>{pageTitle}</h1></div>
          <div className="dl-cbs-body"><p className="dl-cbs-status-msg">Loading application details...</p></div>
        </main>
      </AppShell>
    );
  }

  if (loadError) {
    return (
      <AppShell title={pageTitle}>
        <main className="dl-cbs-page">
          <div className="dl-cbs-titlebar"><h1>{pageTitle}</h1></div>
          <div className="dl-cbs-body">
            <p className="dl-cbs-alert" role="alert">{loadError}</p>
            <button type="button" className="dl-cbs-btn-cancel" onClick={() => router.push('/deposit_loan')}>
              Back to Deposit Loan Customers
            </button>
          </div>
        </main>
      </AppShell>
    );
  }

  const acc = form.accountInfo;
  const nom = form.nomination;
  const sec = form.securityDetails;
  const lim = form.limit;
  const rep = form.repayment;
  const bas = form.basicDetails;
  const dis = form.disbursementDetails;

  const renderBranchField = (idPrefix) => (
    <div className="dl-cbs-field">
      <label className="dl-cbs-label dl-cbs-label-right" htmlFor={`${idPrefix}-branch`}>Branch</label>
      <SelectInput
        id={`${idPrefix}-branch`}
        value={acc.branch}
        onChange={updateBranch}
        options={BRANCH_OPTIONS}
        className="dl-w-std"
        readOnly={readOnly}
      />
    </div>
  );

  const renderEffectiveDateField = (section, idPrefix, labelText = 'Effective Date') => (
    <div className="dl-cbs-field">
      <label className="dl-cbs-label dl-cbs-label-right" htmlFor={`${idPrefix}-effective-date`}>{labelText}</label>
      <DateInput
        id={`${idPrefix}-effective-date`}
        value={form[section].effectiveDate}
        onChange={(value) => updateSection(section, 'effectiveDate', value)}
        className="dl-w-date"
        readOnly={readOnly}
      />
    </div>
  );

  return (
    <AppShell title={pageTitle}>
      <main className="dl-cbs-page">
        <div className="dl-cbs-titlebar">
          <h1>Deposit Loan Account Creation</h1>
        </div>

        <div className="dl-cbs-body">
          <nav className="dl-cbs-tabs" aria-label="Account sections">
            {tabs.map((tab) => (
              <button
                type="button"
                key={tab}
                className={`dl-cbs-tab${tab === activeTab ? ' active' : ''}`}
                onClick={() => setActiveTab(tab)}
              >
                {tab}
              </button>
            ))}
          </nav>

          <section className="dl-cbs-panel">
            <div className="dl-cbs-panel-content">
              {/* TAB 1: Account Info */}
              {activeTab === 'Account Info' && (
                <div className="dl-cbs-form-area dl-cbs-account-layout">
                  <div className="dl-cbs-account-left">
                    <div className="dl-cbs-field">
                      <label className="dl-cbs-label dl-cbs-label-left" htmlFor="acc-customer-no">Customer No</label>
                      <TextInput id="acc-customer-no" value={acc.customerNo} onChange={(v) => updateSection('accountInfo', 'customerNo', v)} className="dl-w-cust" readOnly={readOnly} />
                    </div>

                    <div className="dl-cbs-field">
                      <label className="dl-cbs-label dl-cbs-label-left" htmlFor="acc-account-no">Account No</label>
                      <TextInput id="acc-account-no" value={acc.accountNo} onChange={(v) => updateSection('accountInfo', 'accountNo', v)} placeholder="New account: leave blank" className="dl-w-acct" readOnly={readOnly} />
                    </div>

                    <div className="dl-cbs-product-row">
                      <div className="dl-cbs-product-left">
                        <label className="dl-cbs-label dl-cbs-label-left" htmlFor="acc-product-code">Product Code</label>
                        <SelectInput id="acc-product-code" value={acc.productCode} onChange={(v) => updateSection('accountInfo', 'productCode', v)} options={PRODUCT_OPTIONS} className="dl-cbs-product-code-select" readOnly={readOnly} />
                        <input
                          id="acc-product-name"
                          aria-label="Product Name"
                          type="text"
                          className="dl-cbs-input dl-cbs-product-name-input"
                          value={acc.productName ?? ''}
                          onChange={(e) => updateSection('accountInfo', 'productName', e.target.value)}
                          placeholder="Product Name"
                          readOnly={readOnly}
                          disabled={readOnly}
                        />
                      </div>
                    </div>

                    <div className="dl-cbs-field" style={{ marginTop: 4 }}>
                      <label className="dl-cbs-label dl-cbs-label-left" htmlFor="acc-name-type">A/c Name</label>
                      <div className="dl-cbs-name-group">
                        <SelectInput id="acc-name-type" value={acc.accountNameType} onChange={(v) => updateSection('accountInfo', 'accountNameType', v)} options={TITLE_OPTIONS} placeholder="--" className="dl-cbs-title-select" readOnly={readOnly} />
                        <TextInput id="acc-first-name" errorKey="firstName" value={acc.firstName} onChange={(v) => updateSection('accountInfo', 'firstName', v)} placeholder="First Name" className="dl-cbs-name-part" readOnly={readOnly} />
                        <TextInput id="acc-middle-name" errorKey="middleName" value={acc.middleName} onChange={(v) => updateSection('accountInfo', 'middleName', v)} placeholder="Middle Name" className="dl-cbs-name-part" readOnly={readOnly} />
                        <TextInput id="acc-last-name" errorKey="lastName" value={acc.lastName} onChange={(v) => updateSection('accountInfo', 'lastName', v)} placeholder="Last Name" className="dl-cbs-name-part" readOnly={readOnly} />
                      </div>
                    </div>

                    <div className="dl-cbs-field">
                      <label className="dl-cbs-label dl-cbs-label-left" htmlFor="acc-alias-type">Alias Name</label>
                      <div className="dl-cbs-alias-group">
                        <SelectInput id="acc-alias-type" value={acc.aliasType} onChange={(v) => updateSection('accountInfo', 'aliasType', v)} options={TITLE_OPTIONS} placeholder="--" className="dl-cbs-title-select" readOnly={readOnly} />
                        <TextInput id="acc-alias-name" errorKey="aliasName" value={acc.aliasName} onChange={(v) => updateSection('accountInfo', 'aliasName', v)} placeholder="Alias Name" className="dl-cbs-alias-input" readOnly={readOnly} />
                      </div>
                    </div>

                    <div className="dl-cbs-account-pair">
                      <div className="dl-cbs-field">
                        <label className="dl-cbs-label dl-cbs-label-c1" htmlFor="acc-customer-type">Customer Type</label>
                        <TextInput id="acc-customer-type" value={acc.customerType} onChange={(v) => updateSection('accountInfo', 'customerType', v)} placeholder="Set by the system" className="dl-w-std" isSystem readOnly={readOnly} />
                      </div>
                      <div className="dl-cbs-field">
                        <label className="dl-cbs-label dl-cbs-label-c2" htmlFor="acc-mode-of-op">Mode of Operation</label>
                        <SelectInput id="acc-mode-of-op" value={acc.modeOfOperation} onChange={(v) => updateSection('accountInfo', 'modeOfOperation', v)} options={MODE_OF_OP_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                      </div>
                    </div>

                    <div className="dl-cbs-account-pair">
                      <div className="dl-cbs-field">
                        <label className="dl-cbs-label dl-cbs-label-c1" htmlFor="acc-freeze-type">Freeze Type</label>
                        <SelectInput id="acc-freeze-type" value={acc.freezeType} onChange={(v) => updateSection('accountInfo', 'freezeType', v)} options={FREEZE_TYPE_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                      </div>
                      <div className="dl-cbs-field">
                        <label className="dl-cbs-label dl-cbs-label-c2" htmlFor="acc-freeze-reason">Freeze Reason</label>
                        <TextInput id="acc-freeze-reason" value={acc.freezeReason} onChange={(v) => updateSection('accountInfo', 'freezeReason', v)} className="dl-w-reason" readOnly={readOnly} />
                      </div>
                    </div>

                    <div className="dl-cbs-field">
                      <label className="dl-cbs-label dl-cbs-label-left" htmlFor="acc-collect-charges">Collect Charges</label>
                      <SelectInput id="acc-collect-charges" value={acc.collectCharges} onChange={(v) => updateSection('accountInfo', 'collectCharges', v)} options={YES_NO_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                    </div>

                    <div className="dl-cbs-field">
                      <label className="dl-cbs-label dl-cbs-label-left" htmlFor="acc-allow-sweep">Allow Sweep</label>
                      <SelectInput id="acc-allow-sweep" value={acc.allowSweep} onChange={(v) => updateSection('accountInfo', 'allowSweep', v)} options={YES_NO_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                    </div>

                    <div className="dl-cbs-field">
                      <label className="dl-cbs-label dl-cbs-label-left" htmlFor="acc-base-ccy">Base CCY</label>
                      <SelectInput id="acc-base-ccy" value={acc.baseCurrency} onChange={(v) => updateSection('accountInfo', 'baseCurrency', v)} options={BASE_CCY_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                    </div>

                    <div className="dl-cbs-field">
                      <label className="dl-cbs-label dl-cbs-label-left" htmlFor="acc-rm-code">Relationship Manager</label>
                      <div className="dl-cbs-rm-group">
                        <TextInput id="acc-rm-code" value={acc.relationshipManagerCode} onChange={(v) => updateSection('accountInfo', 'relationshipManagerCode', v)} placeholder="Code" className="dl-cbs-rm-code" readOnly={readOnly} />
                        <TextInput id="acc-rm-name" errorKey="relationshipManagerName" value={acc.relationshipManagerName} onChange={(v) => updateSection('accountInfo', 'relationshipManagerName', v)} placeholder="Relationship Manager Name" className="dl-cbs-rm-name" readOnly={readOnly} />
                      </div>
                    </div>
                  </div>

                  <div className="dl-cbs-account-right">
                    {renderBranchField('acc')}

                    <div className="dl-cbs-field">
                      <label className="dl-cbs-label dl-cbs-label-right" htmlFor="acc-opening-date">A/c Opening Date</label>
                      <DateInput id="acc-opening-date" value={acc.accountOpeningDate} onChange={(v) => updateSection('accountInfo', 'accountOpeningDate', v)} className="dl-w-date" readOnly={readOnly} />
                    </div>

                    <div className="dl-cbs-field">
                      <label className="dl-cbs-label dl-cbs-label-right" htmlFor="acc-account-type">Account Type</label>
                      <TextInput id="acc-account-type" value={acc.accountType} onChange={(v) => updateSection('accountInfo', 'accountType', v)} placeholder="Set by the system" className="dl-w-std" isSystem readOnly={readOnly} />
                    </div>

                    <div className="dl-cbs-field">
                      <label className="dl-cbs-label dl-cbs-label-right" htmlFor="acc-account-status">Account Status</label>
                      <TextInput id="acc-account-status" value={acc.accountStatus} onChange={(v) => updateSection('accountInfo', 'accountStatus', v)} placeholder="Set by the system" className="dl-w-std" isSystem readOnly={readOnly} />
                    </div>

                    <div className="dl-cbs-field">
                      <label className="dl-cbs-label dl-cbs-label-right" htmlFor="acc-pan-no">PAN No</label>
                      <TextInput id="acc-pan-no" value={acc.panNo} onChange={(v) => updateSection('accountInfo', 'panNo', v)} className="dl-w-std" readOnly={readOnly} />
                    </div>

                    <div className="dl-cbs-field">
                      <label className="dl-cbs-label dl-cbs-label-right" htmlFor="acc-statement-freq">Statement frequency</label>
                      <SelectInput id="acc-statement-freq" value={acc.statementFrequency} onChange={(v) => updateSection('accountInfo', 'statementFrequency', v)} options={FREQUENCY_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                    </div>

                    <div className="dl-cbs-field">
                      <label className="dl-cbs-label dl-cbs-label-right" htmlFor="acc-next-print-date">Next Printing Date</label>
                      <DateInput id="acc-next-print-date" value={acc.nextPrintingDate} onChange={(v) => updateSection('accountInfo', 'nextPrintingDate', v)} className="dl-w-date" readOnly={readOnly} />
                    </div>

                    <div className="dl-cbs-field">
                      <label className="dl-cbs-label dl-cbs-label-right" htmlFor="acc-last-txn-date">Last Transaction Date</label>
                      <DateInput id="acc-last-txn-date" value={acc.lastTransactionDate} onChange={(v) => updateSection('accountInfo', 'lastTransactionDate', v)} className="dl-w-date" readOnly={readOnly} />
                    </div>

                    <div className="dl-cbs-field">
                      <label className="dl-cbs-label dl-cbs-label-right" htmlFor="acc-hni-indicator">HNI Indicator</label>
                      <SelectInput id="acc-hni-indicator" value={acc.hniIndicator} onChange={(v) => updateSection('accountInfo', 'hniIndicator', v)} options={YES_NO_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: Nomination */}
              {activeTab === 'Nomination' && (
                <div>
                  <div className="dl-cbs-form-area dl-cbs-head-rows dl-cbs-rows">
                    <div className="dl-cbs-row-split">
                      <div className="dl-cbs-field">
                        <label className="dl-cbs-label dl-cbs-label-left" htmlFor="nom-customer-no">Customer No</label>
                        <TextInput id="nom-customer-no" value={nom.customerNo} onChange={(v) => updateSection('nomination', 'customerNo', v)} className="dl-w-cust" readOnly={readOnly} />
                      </div>
                      {renderBranchField('nom')}
                    </div>
                    <div className="dl-cbs-row-split">
                      <div className="dl-cbs-field" style={{ flex: '1 1 auto' }}>
                        <label className="dl-cbs-label dl-cbs-label-left" htmlFor="nom-name">Name</label>
                        <TextInput id="nom-name" errorKey="name" value={nom.name} onChange={(v) => updateSection('nomination', 'name', v)} className="dl-w-wide-nom" readOnly={readOnly} />
                      </div>
                      {renderEffectiveDateField('nomination', 'nom')}
                    </div>
                  </div>
                  <hr className="dl-cbs-divider" />
                  <FormTable
                    tableClassName="dl-cbs-nom-table"
                    columns={nomineeColumns}
                    rows={nom.nominees}
                    onChange={(rows) => updateSection('nomination', 'nominees', rows)}
                    readOnly={readOnly}
                    showSr
                    addLabel="Add Nominee Details"
                    removeLabel="Remove Nominee Details"
                  />
                </div>
              )}

              {/* TAB 3: Security Details */}
              {activeTab === 'Security Details' && (
                <div>
                  <div className="dl-cbs-form-area dl-cbs-head-rows dl-cbs-rows">
                    <div className="dl-cbs-row-split">
                      <div className="dl-cbs-field">
                        <label className="dl-cbs-label dl-cbs-label-left" htmlFor="sec-security-id">Security ID</label>
                        <TextInput id="sec-security-id" value={sec.securityId} onChange={(v) => updateSection('securityDetails', 'securityId', v)} className="dl-w-std" readOnly={readOnly} />
                      </div>
                      {renderBranchField('sec')}
                    </div>
                    <div className="dl-cbs-row-split">
                      <div className="dl-cbs-field">
                        <label className="dl-cbs-label dl-cbs-label-left" htmlFor="sec-account-id">Account ID</label>
                        <TextInput id="sec-account-id" value={sec.accountId} onChange={(v) => updateSection('securityDetails', 'accountId', v)} className="dl-w-std" readOnly={readOnly} />
                      </div>
                      {renderEffectiveDateField('securityDetails', 'sec')}
                    </div>
                  </div>
                  <hr className="dl-cbs-divider" />
                  <FormTable
                    tableClassName="dl-cbs-sec-table"
                    columns={securityColumns}
                    rows={sec.securities}
                    onChange={(rows) => updateSection('securityDetails', 'securities', rows)}
                    readOnly={readOnly}
                    showSr
                    addLabel="Add Security Details"
                    removeLabel="Remove Security Details"
                  />
                </div>
              )}

              {/* TAB 4: Limit */}
              {activeTab === 'Limit' && (
                <div>
                  <div className="dl-cbs-form-area dl-cbs-head-rows dl-cbs-rows">
                    <div className="dl-cbs-row-split">
                      <div className="dl-cbs-field" style={{ flex: '1 1 auto' }}>
                        <label className="dl-cbs-label dl-cbs-label-left" htmlFor="lim-name">Name</label>
                        <TextInput id="lim-name" errorKey="name" value={lim.name} onChange={(v) => updateSection('limit', 'name', v)} className="dl-w-wide" readOnly={readOnly} />
                      </div>
                      {renderBranchField('lim')}
                    </div>
                    <div className="dl-cbs-3col-row">
                      <div className="dl-cbs-3col-cell">
                        <label className="dl-cbs-label dl-cbs-label-c1" htmlFor="lim-sanctioned-limit">Sanctioned Limit</label>
                        <span className="dl-cbs-c1-slot">
                          <TextInput id="lim-sanctioned-limit" errorKey="sanctionedLimit" value={lim.sanctionedLimit} onChange={(v) => updateSection('limit', 'sanctionedLimit', v)} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                      <div className="dl-cbs-3col-cell is-col2">
                        <label className="dl-cbs-label dl-cbs-label-c2" htmlFor="lim-cibil-score">CIBIL Score</label>
                        <TextInput id="lim-cibil-score" errorKey="cibilScore" value={lim.cibilScore} onChange={(v) => updateSection('limit', 'cibilScore', v)} className="dl-w-std" readOnly={readOnly} />
                      </div>
                      <div className="dl-cbs-3col-cell is-col3">
                        <label className="dl-cbs-label dl-cbs-label-c3" htmlFor="lim-effective-date">Effective Date</label>
                        <span className="dl-cbs-c3-slot">
                          <DateInput id="lim-effective-date" value={lim.effectiveDate} onChange={(v) => updateSection('limit', 'effectiveDate', v)} className="dl-w-date" readOnly={readOnly} />
                        </span>
                      </div>
                    </div>
                  </div>
                  <hr className="dl-cbs-divider" />
                  <div className="dl-cbs-form-area dl-cbs-rows">
                    <div className="dl-cbs-3col-row">
                      <div className="dl-cbs-3col-cell">
                        <label className="dl-cbs-label dl-cbs-label-c1" htmlFor="lim-sanctioned-date">Sanctioned Date</label>
                        <span className="dl-cbs-c1-slot">
                          <DateInput id="lim-sanctioned-date" value={lim.sanctionedDate} onChange={(v) => updateSection('limit', 'sanctionedDate', v)} className="dl-w-date" readOnly={readOnly} />
                        </span>
                      </div>
                      <div />
                      <div className="dl-cbs-3col-cell is-col3">
                        <label className="dl-cbs-label dl-cbs-label-c3" htmlFor="lim-sanctioning-auth">Sanctioning Authority</label>
                        <span className="dl-cbs-c3-slot">
                          <TextInput id="lim-sanctioning-auth" errorKey="sanctioningAuthority" value={lim.sanctioningAuthority} onChange={(v) => updateSection('limit', 'sanctioningAuthority', v)} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                    </div>

                    <div className="dl-cbs-3col-row">
                      <div className="dl-cbs-3col-cell">
                        <label className="dl-cbs-label dl-cbs-label-c1" htmlFor="lim-interest-rate">Interest Rate %</label>
                        <span className="dl-cbs-c1-slot">
                          <TextInput id="lim-interest-rate" errorKey="interestRatePercent" value={lim.interestRatePercent} onChange={(v) => updateSection('limit', 'interestRatePercent', v)} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                      <div className="dl-cbs-3col-cell is-col2">
                        <label className="dl-cbs-label dl-cbs-label-c2" htmlFor="lim-offset-rate">Offset Rate %</label>
                        <TextInput id="lim-offset-rate" errorKey="offsetRatePercent" value={lim.offsetRatePercent} onChange={(v) => updateSection('limit', 'offsetRatePercent', v)} className="dl-w-offset" readOnly={readOnly} />
                      </div>
                      <div className="dl-cbs-3col-cell is-col3">
                        <label className="dl-cbs-label dl-cbs-label-c3" htmlFor="lim-total-interest">Total Interest Rate %</label>
                        <span className="dl-cbs-c3-slot">
                          <TextInput id="lim-total-interest" errorKey="totalInterestRatePercent" value={lim.totalInterestRatePercent} onChange={(v) => updateSection('limit', 'totalInterestRatePercent', v)} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                    </div>

                    <div className="dl-cbs-3col-row">
                      <div className="dl-cbs-3col-cell">
                        <label className="dl-cbs-label dl-cbs-label-c1" htmlFor="lim-emi-date-fixed">EMI Date Fixed</label>
                        <span className="dl-cbs-c1-slot">
                          <SelectInput id="lim-emi-date-fixed" value={lim.emiDateFixed} onChange={(v) => updateSection('limit', 'emiDateFixed', v)} options={YES_NO_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                      <div />
                      <div className="dl-cbs-3col-cell is-col3">
                        <label className="dl-cbs-label dl-cbs-label-c3" htmlFor="lim-bullet-payment">Bullet Payment</label>
                        <span className="dl-cbs-c3-slot">
                          <SelectInput id="lim-bullet-payment" value={lim.bulletPayment} onChange={(v) => updateSection('limit', 'bulletPayment', v)} options={YES_NO_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                    </div>

                    <div className="dl-cbs-3col-row">
                      <div className="dl-cbs-3col-cell">
                        <label className="dl-cbs-label dl-cbs-label-c1" htmlFor="lim-emi-applicable">EMI [Y/N]</label>
                        <span className="dl-cbs-c1-slot">
                          <SelectInput id="lim-emi-applicable" value={lim.emiApplicable} onChange={(v) => updateSection('limit', 'emiApplicable', v)} options={YES_NO_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                      <div />
                      <div className="dl-cbs-3col-cell is-col3">
                        <label className="dl-cbs-label dl-cbs-label-c3" htmlFor="lim-instalment-amt">Instalment Amount</label>
                        <span className="dl-cbs-c3-slot">
                          <TextInput id="lim-instalment-amt" errorKey="instalmentAmount" value={lim.instalmentAmount} onChange={(v) => updateSection('limit', 'instalmentAmount', v)} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                    </div>

                    <div className="dl-cbs-3col-row">
                      <div className="dl-cbs-3col-cell">
                        <label className="dl-cbs-label dl-cbs-label-c1" htmlFor="lim-tenure">Tenure</label>
                        <span className="dl-cbs-c1-slot">
                          <TextInput id="lim-tenure" errorKey="tenureMonths" value={lim.tenureMonths} onChange={(v) => updateSection('limit', 'tenureMonths', v)} className="dl-w-std" readOnly={readOnly} />
                          <span className="dl-cbs-unit">mths</span>
                        </span>
                      </div>
                      <div className="dl-cbs-3col-cell is-col2">
                        <label className="dl-cbs-label dl-cbs-label-c2" htmlFor="lim-moratorium">Moratorium [Y/N]</label>
                        <SelectInput id="lim-moratorium" value={lim.moratoriumApplicable} onChange={(v) => updateSection('limit', 'moratoriumApplicable', v)} options={YES_NO_OPTIONS} placeholder="--" className="dl-w-short-select" readOnly={readOnly} />
                      </div>
                      <div className="dl-cbs-3col-cell is-col3">
                        <label className="dl-cbs-label dl-cbs-label-c3" htmlFor="lim-moratorium-period">Moratorium Period</label>
                        <span className="dl-cbs-c3-slot">
                          <TextInput id="lim-moratorium-period" errorKey="moratoriumPeriodMonths" value={lim.moratoriumPeriodMonths} onChange={(v) => updateSection('limit', 'moratoriumPeriodMonths', v)} className="dl-w-std" readOnly={readOnly} />
                          <span className="dl-cbs-unit-float">mths</span>
                        </span>
                      </div>
                    </div>

                    <div className="dl-cbs-3col-row">
                      <div className="dl-cbs-3col-cell">
                        <label className="dl-cbs-label dl-cbs-label-c1" htmlFor="lim-moratorium-from">Moratorium from</label>
                        <span className="dl-cbs-c1-slot">
                          <SelectInput id="lim-moratorium-from" value={lim.moratoriumFromMonth} onChange={(v) => updateSection('limit', 'moratoriumFromMonth', v)} options={MORATORIUM_FROM_OPTIONS} placeholder="Select" className="dl-w-std" readOnly={readOnly} />
                          <span className="dl-cbs-unit">month</span>
                        </span>
                      </div>
                      <div />
                      <div className="dl-cbs-3col-cell is-col3">
                        <label className="dl-cbs-label dl-cbs-label-c3" htmlFor="lim-moratorium-to">Moratorium to</label>
                        <span className="dl-cbs-c3-slot">
                          <TextInput id="lim-moratorium-to" value={lim.moratoriumToMonth} onChange={(v) => updateSection('limit', 'moratoriumToMonth', v)} className="dl-w-mor-to" readOnly={readOnly} />
                          <span className="dl-cbs-unit">month</span>
                        </span>
                      </div>
                    </div>

                    <div className="dl-cbs-3col-row">
                      <div className="dl-cbs-3col-cell">
                        <label className="dl-cbs-label dl-cbs-label-c1" htmlFor="lim-moratorium-principal">Moratorium Principal</label>
                        <span className="dl-cbs-c1-slot">
                          <SelectInput id="lim-moratorium-principal" value={lim.moratoriumPrincipal} onChange={(v) => updateSection('limit', 'moratoriumPrincipal', v)} options={YES_NO_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                      <div />
                      <div className="dl-cbs-3col-cell is-col3">
                        <label className="dl-cbs-label dl-cbs-label-c3" htmlFor="lim-moratorium-interest">Moratorium Interest</label>
                        <span className="dl-cbs-c3-slot">
                          <SelectInput id="lim-moratorium-interest" value={lim.moratoriumInterest} onChange={(v) => updateSection('limit', 'moratoriumInterest', v)} options={YES_NO_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                    </div>

                    <div className="dl-cbs-3col-row">
                      <div className="dl-cbs-3col-cell">
                        <label className="dl-cbs-label dl-cbs-label-c1" htmlFor="lim-inst-start">Instalment Start Date</label>
                        <span className="dl-cbs-c1-slot">
                          <DateInput id="lim-inst-start" value={lim.instalmentStartDate} onChange={(v) => updateSection('limit', 'instalmentStartDate', v)} className="dl-w-date" readOnly={readOnly} />
                        </span>
                      </div>
                      <div className="dl-cbs-3col-cell is-col2">
                        <label className="dl-cbs-label dl-cbs-label-c2" htmlFor="lim-inst-end">Instalment End Date</label>
                        <DateInput id="lim-inst-end" value={lim.instalmentEndDate} onChange={(v) => updateSection('limit', 'instalmentEndDate', v)} className="dl-w-date" readOnly={readOnly} />
                      </div>
                      <div className="dl-cbs-3col-cell is-col3">
                        <label className="dl-cbs-label dl-cbs-label-c3" htmlFor="lim-expiry-date">Expiry Date</label>
                        <span className="dl-cbs-c3-slot">
                          <DateInput id="lim-expiry-date" value={lim.expiryDate} onChange={(v) => updateSection('limit', 'expiryDate', v)} className="dl-w-date" readOnly={readOnly} />
                        </span>
                      </div>
                    </div>

                    <div className="dl-cbs-3col-row">
                      <div className="dl-cbs-3col-cell">
                        <label className="dl-cbs-label dl-cbs-label-c1" htmlFor="lim-asset-class">Asset Classification</label>
                        <span className="dl-cbs-c1-slot">
                          <SelectInput id="lim-asset-class" value={lim.assetClassification} onChange={(v) => updateSection('limit', 'assetClassification', v)} options={ASSET_CLASS_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                      <div />
                      <div className="dl-cbs-3col-cell is-col3">
                        <label className="dl-cbs-label dl-cbs-label-c3" htmlFor="lim-rescheduled">Rescheduled [Y/N]</label>
                        <span className="dl-cbs-c3-slot">
                          <SelectInput id="lim-rescheduled" value={lim.rescheduled} onChange={(v) => updateSection('limit', 'rescheduled', v)} options={YES_NO_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 5: Repayment */}
              {activeTab === 'Repayment' && (
                <div>
                  <div className="dl-cbs-form-area dl-cbs-head-rows dl-cbs-rows">
                    <div className="dl-cbs-row-split">
                      <div className="dl-cbs-field">
                        <label className="dl-cbs-label dl-cbs-label-left" htmlFor="rep-loan-amount">Loan Amount</label>
                        <TextInput id="rep-loan-amount" errorKey="loanAmount" value={rep.loanAmount} onChange={(v) => updateSection('repayment', 'loanAmount', v)} className="dl-w-std" readOnly={readOnly} />
                      </div>
                      {renderBranchField('rep')}
                    </div>
                    <div className="dl-cbs-row-split">
                      <div />
                      {renderEffectiveDateField('repayment', 'rep')}
                    </div>
                  </div>
                  <hr className="dl-cbs-divider" />
                  <FormTable
                    tableClassName="dl-cbs-rep-table"
                    columns={repaymentColumns}
                    rows={rep.repayments}
                    onChange={(rows) => updateSection('repayment', 'repayments', rows)}
                    readOnly={readOnly}
                    showSr={false}
                    addLabel="Add"
                  />
                </div>
              )}

              {/* TAB 6: Basic Details */}
              {activeTab === 'Basic Details' && (
                <div>
                  <div className="dl-cbs-form-area dl-cbs-head-rows dl-cbs-rows">
                    <div className="dl-cbs-row-split">
                      <div className="dl-cbs-field" style={{ flex: '1 1 auto' }}>
                        <label className="dl-cbs-label dl-cbs-label-left" htmlFor="bas-name">Name</label>
                        <TextInput id="bas-name" errorKey="name" value={bas.name} onChange={(v) => updateSection('basicDetails', 'name', v)} className="dl-w-wide" readOnly={readOnly} />
                      </div>
                      {renderBranchField('bas')}
                    </div>
                    <div className="dl-cbs-row-split">
                      <div className="dl-cbs-field">
                        <label className="dl-cbs-label dl-cbs-label-left" htmlFor="bas-sanctioned-limit">Sanctioned Limit</label>
                        <TextInput id="bas-sanctioned-limit" errorKey="sanctionedLimit" value={bas.sanctionedLimit} onChange={(v) => updateSection('basicDetails', 'sanctionedLimit', v)} className="dl-w-std" readOnly={readOnly} />
                      </div>
                      {renderEffectiveDateField('basicDetails', 'bas')}
                    </div>
                  </div>
                  <hr className="dl-cbs-divider" />
                  <div className="dl-cbs-form-area dl-cbs-rows">
                    <div className="dl-cbs-3col-row">
                      <div className="dl-cbs-3col-cell">
                        <label className="dl-cbs-label dl-cbs-label-c1" htmlFor="bas-term-code">Term Code</label>
                        <span className="dl-cbs-c1-slot">
                          <SelectInput id="bas-term-code" value={bas.termCode} onChange={(v) => updateSection('basicDetails', 'termCode', v)} options={TERM_CODE_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                      <div />
                      <div className="dl-cbs-3col-cell is-col3">
                        <label className="dl-cbs-label dl-cbs-label-c3" htmlFor="bas-borrower-cat">Borrower Category</label>
                        <span className="dl-cbs-c3-slot">
                          <SelectInput id="bas-borrower-cat" value={bas.borrowerCategory} onChange={(v) => updateSection('basicDetails', 'borrowerCategory', v)} options={BORROWER_CAT_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                    </div>

                    <div className="dl-cbs-3col-row">
                      <div className="dl-cbs-3col-cell">
                        <label className="dl-cbs-label dl-cbs-label-c1" htmlFor="bas-weaker-section">Weaker Section</label>
                        <span className="dl-cbs-c1-slot">
                          <SelectInput id="bas-weaker-section" value={bas.weakerSection} onChange={(v) => updateSection('basicDetails', 'weakerSection', v)} options={YES_NO_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                      <div className="dl-cbs-3col-cell is-col2">
                        <label className="dl-cbs-label dl-cbs-label-c2" htmlFor="bas-weaker-cat">Weaker Category</label>
                        <SelectInput id="bas-weaker-cat" value={bas.weakerCategory} onChange={(v) => updateSection('basicDetails', 'weakerCategory', v)} options={WEAKER_CAT_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                      </div>
                      <div className="dl-cbs-3col-cell is-col3">
                        <label className="dl-cbs-label dl-cbs-label-c3" htmlFor="bas-women-cat">Women Category</label>
                        <span className="dl-cbs-c3-slot">
                          <SelectInput id="bas-women-cat" value={bas.womenCategory} onChange={(v) => updateSection('basicDetails', 'womenCategory', v)} options={YES_NO_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                    </div>

                    <div className="dl-cbs-3col-row">
                      <div className="dl-cbs-3col-cell">
                        <label className="dl-cbs-label dl-cbs-label-c1" htmlFor="bas-priority-sector">Priority Sector</label>
                        <span className="dl-cbs-c1-slot">
                          <SelectInput id="bas-priority-sector" value={bas.prioritySector} onChange={(v) => updateSection('basicDetails', 'prioritySector', v)} options={YES_NO_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                      <div className="dl-cbs-3col-cell is-col2">
                        <label className="dl-cbs-label dl-cbs-label-c2" htmlFor="bas-priority-cat">Priority Category</label>
                        <SelectInput id="bas-priority-cat" value={bas.priorityCategory} onChange={(v) => updateSection('basicDetails', 'priorityCategory', v)} options={PRIORITY_CAT_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                      </div>
                      <div className="dl-cbs-3col-cell is-col3">
                        <label className="dl-cbs-label dl-cbs-label-c3" htmlFor="bas-priority-sub">Priority Sub Category</label>
                        <span className="dl-cbs-c3-slot">
                          <SelectInput id="bas-priority-sub" value={bas.prioritySubCategory} onChange={(v) => updateSection('basicDetails', 'prioritySubCategory', v)} options={PRIORITY_CAT_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                    </div>

                    <div className="dl-cbs-3col-row">
                      <div className="dl-cbs-3col-cell">
                        <label className="dl-cbs-label dl-cbs-label-c1" htmlFor="bas-purpose-code">Purpose Code</label>
                        <span className="dl-cbs-c1-slot">
                          <TextInput id="bas-purpose-code" value={bas.purposeCode} onChange={(v) => updateSection('basicDetails', 'purposeCode', v)} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                      <div />
                      <div className="dl-cbs-3col-cell is-col3">
                        <label className="dl-cbs-label dl-cbs-label-c3" htmlFor="bas-purpose-sub">Purpose Sub Code</label>
                        <span className="dl-cbs-c3-slot">
                          <TextInput id="bas-purpose-sub" value={bas.purposeSubCode} onChange={(v) => updateSection('basicDetails', 'purposeSubCode', v)} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                    </div>

                    <div className="dl-cbs-3col-row">
                      <div className="dl-cbs-3col-cell">
                        <label className="dl-cbs-label dl-cbs-label-c1" htmlFor="bas-type-advance">Type of Advance</label>
                        <span className="dl-cbs-c1-slot">
                          <SelectInput id="bas-type-advance" value={bas.typeOfAdvance} onChange={(v) => updateSection('basicDetails', 'typeOfAdvance', v)} options={ADVANCE_TYPE_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                      <div />
                      <div className="dl-cbs-3col-cell is-col3">
                        <label className="dl-cbs-label dl-cbs-label-c3" htmlFor="bas-nature-advance">Nature of Advance</label>
                        <span className="dl-cbs-c3-slot">
                          <SelectInput id="bas-nature-advance" value={bas.natureOfAdvance} onChange={(v) => updateSection('basicDetails', 'natureOfAdvance', v)} options={ADVANCE_NATURE_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                    </div>

                    <div className="dl-cbs-3col-row">
                      <div className="dl-cbs-3col-cell">
                        <label className="dl-cbs-label dl-cbs-label-c1" htmlFor="bas-industry-type">Industry Type</label>
                        <span className="dl-cbs-c1-slot">
                          <SelectInput id="bas-industry-type" value={bas.industryType} onChange={(v) => updateSection('basicDetails', 'industryType', v)} options={INDUSTRY_TYPE_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                      <div className="dl-cbs-3col-cell is-col2">
                        <label className="dl-cbs-label dl-cbs-label-c2" htmlFor="bas-npa-freq">NPA Frequency</label>
                        <SelectInput id="bas-npa-freq" value={bas.npaFrequency} onChange={(v) => updateSection('basicDetails', 'npaFrequency', v)} options={FREQUENCY_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                      </div>
                      <div className="dl-cbs-3col-cell is-col3">
                        <label className="dl-cbs-label dl-cbs-label-c3" htmlFor="bas-industry-sub">Industry Sub Type</label>
                        <span className="dl-cbs-c3-slot">
                          <SelectInput id="bas-industry-sub" value={bas.industrySubType} onChange={(v) => updateSection('basicDetails', 'industrySubType', v)} options={INDUSTRY_TYPE_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                    </div>

                    <div className="dl-cbs-3col-row">
                      <div className="dl-cbs-3col-cell">
                        <label className="dl-cbs-label dl-cbs-label-c1" htmlFor="bas-secured">Secured</label>
                        <span className="dl-cbs-c1-slot">
                          <SelectInput id="bas-secured" value={bas.secured} onChange={(v) => updateSection('basicDetails', 'secured', v)} options={YES_NO_OPTIONS} className="dl-w-std" readOnly={readOnly} />
                        </span>
                      </div>
                      <div />
                      <div />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 7: Disbursement Details */}
              {activeTab === 'Disbursement Details' && (
                <div>
                  <div className="dl-cbs-form-area dl-cbs-head-rows dl-cbs-rows">
                    <div className="dl-cbs-row-split">
                      <div className="dl-cbs-field">
                        <label className="dl-cbs-label dl-cbs-label-left" htmlFor="dis-link-account">Link Account ID</label>
                        <TextInput id="dis-link-account" value={dis.linkAccountId} onChange={(v) => updateSection('disbursementDetails', 'linkAccountId', v)} className="dl-w-std" readOnly={readOnly} />
                      </div>
                      {renderBranchField('dis')}
                    </div>
                    <div className="dl-cbs-row-split">
                      <div className="dl-cbs-field">
                        <label className="dl-cbs-label dl-cbs-label-left" htmlFor="dis-sanction-amount">Sanction Amount</label>
                        <TextInput id="dis-sanction-amount" errorKey="sanctionAmount" value={dis.sanctionAmount} onChange={(v) => updateSection('disbursementDetails', 'sanctionAmount', v)} className="dl-w-std" readOnly={readOnly} />
                      </div>
                      {renderEffectiveDateField('disbursementDetails', 'dis')}
                    </div>
                  </div>
                  <hr className="dl-cbs-divider" />
                  <div className="dl-cbs-disb-box">
                    <div className="dl-cbs-field">
                      <label className="dl-cbs-label" htmlFor="dis-mode">Disbursement Mode</label>
                      <SelectInput
                        id="dis-mode"
                        value={dis.disbursementMode}
                        onChange={(v) => updateSection('disbursementDetails', 'disbursementMode', v)}
                        options={DISBURSEMENT_MODE_OPTIONS}
                        className="dl-w-std"
                        readOnly={readOnly}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="dl-cbs-ok-row">
              <button type="button" className="dl-cbs-ok-btn">OK</button>
            </div>
          </section>

          {saveError && (
            <p className="dl-cbs-alert" role="alert" style={{ marginTop: 10 }}>
              {saveError}
            </p>
          )}

          <footer className="dl-cbs-footer">
            {!isView && (
              <button type="button" className="dl-cbs-btn-submit" onClick={submit} disabled={saving}>
                {saving ? 'Submitting...' : 'Submit'}
              </button>
            )}
            <button type="button" className="dl-cbs-btn-cancel" onClick={() => router.push('/deposit_loan')}>
              Cancel
            </button>
          </footer>
        </div>
      </main>
    </AppShell>
  );
}

export default function DepositLoanApplicationPage() {
  return (
    <Suspense
      fallback={(
        <AppShell title="Deposit Loan Account Creation">
          <main className="dl-cbs-page">
            <div className="dl-cbs-titlebar"><h1>Deposit Loan Account Creation</h1></div>
            <div className="dl-cbs-body"><p className="dl-cbs-status-msg">Loading...</p></div>
          </main>
        </AppShell>
      )}
    >
      <DepositLoanApplicationContent />
    </Suspense>
  );
}
