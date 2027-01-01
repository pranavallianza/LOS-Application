'use client';

import { useEffect, useState } from 'react';
import { useRouter } from '../../lib/navigation';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  CalendarDays,
  CircleCheck,
  CircleDollarSign,
  CirclePlus,
  Clock3,
  House,
  Mail,
  Printer,
  Search,
  ShieldCheck,
  Tag,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import AppShell from '../../components/AppShell';
import { persistRetailLoanApplication } from '../../components/RetailLoanApplicationForm';
import { assessLoanEligibility, getEligibilityLeads } from '../../services/loanEligibility';
import { getProductManagementProducts } from '../../services/productManagement';
import { describeApplicableRate, useApplicableInterestRate } from '../../hooks/useApplicableInterestRate';
import {
  getLoanProductTypeLabel,
  getRetailLead,
  getRetailLookups,
  loadLoanProductTypeNames,
  updateRetailLead,
} from '../../services/retail_lead_management';
import { confirmAction } from '../../lib/confirm';

const MAX_FINANCIAL_ROWS = 10;
const LOAN_AMOUNT_STEP = 1000;
const LEADS_PER_PAGE = 10;
const LOAN_PRODUCTS = [
  'Personal loan',
  'Home loan',
  'Vehicle loan',
  'Business loan',
  'Gold loan',
  'Other secured loan'
];

export function isSecuredProduct(productName) {
  return /home|vehicle|gold|secured/i.test(productName);
}

const makeRow = (id, type = '') => ({
  id,
  type,
  source: '',
  amount: ''
});

const initialForm = () => ({
  leadId: '',
  applicantName: '',
  productName: '',
  requestedAmount: '',
  annualInterestRate: '',
  securityValue: '',
  tenureMonths: '',
  cibilScore: '',
  existingMonthlyDebt: '0',
  rows: [makeRow(1)]
});

const numberValue = value => {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const POLICY = {
  maxFoir: 50,
  reviewFoir: 40,
  cibilFloor: 650,
  maxHomeLtv: {
    upTo30L: 90,
    upTo75L: 80,
    above75L: 75
  }
};

function calculateEmi(principal, annualRate, tenureMonths) {
  if (
    !Number.isFinite(principal)
    || !Number.isFinite(annualRate)
    || !Number.isFinite(tenureMonths)
    || principal <= 0
    || annualRate < 0
    || tenureMonths <= 0
  ) return 0;

  const monthlyRate = annualRate / 1200;
  if (monthlyRate === 0) return principal / tenureMonths;

  const factor = (1 + monthlyRate) ** tenureMonths;
  return (principal * monthlyRate * factor) / (factor - 1);
}

function calculatePrincipal(emi, annualRate, tenureMonths) {
  if (
    !Number.isFinite(emi)
    || !Number.isFinite(annualRate)
    || !Number.isFinite(tenureMonths)
    || emi <= 0
    || annualRate < 0
    || tenureMonths <= 0
  ) return 0;

  const monthlyRate = annualRate / 1200;
  if (monthlyRate === 0) return emi * tenureMonths;
  return (emi * (1 - (1 + monthlyRate) ** -tenureMonths)) / monthlyRate;
}

function homeLtvLimit(amount) {
  if (amount <= 3000000) return POLICY.maxHomeLtv.upTo30L;
  if (amount <= 7500000) return POLICY.maxHomeLtv.upTo75L;
  return POLICY.maxHomeLtv.above75L;
}

function actionFor(value, goodLimit, reviewLimit) {
  if (!Number.isFinite(value)) return 'Enter details';
  if (value <= goodLimit) return 'Within limit';
  if (value <= reviewLimit) return 'Review';
  return 'Outside limit';
}

function calculateAssessment(form) {
  const requestedAmount = numberValue(form.requestedAmount);
  const annualInterestRate = numberValue(form.annualInterestRate);
  const tenureMonths = numberValue(form.tenureMonths);
  const securityValue = numberValue(form.securityValue);
  const cibilScore = numberValue(form.cibilScore);
  const existingMonthlyDebt = numberValue(form.existingMonthlyDebt) || 0;
  const totalIncome = form.rows.reduce(
    (total, row) => total + (row.type === 'Income' ? numberValue(row.amount) || 0 : 0),
    0
  );
  const totalExpenses = form.rows.reduce(
    (total, row) => total + (row.type === 'Expense' ? numberValue(row.amount) || 0 : 0),
    0
  );
  const netIncome = Math.max(0, totalIncome - totalExpenses);
  const requestedEmi = requestedAmount && annualInterestRate !== null && tenureMonths
    ? calculateEmi(requestedAmount, annualInterestRate, tenureMonths)
    : 0;
  const totalMonthlyObligations = existingMonthlyDebt + requestedEmi;
  const foir = netIncome > 0 ? (totalMonthlyObligations / netIncome) * 100 : null;
  const dti = totalIncome > 0 ? (totalMonthlyObligations / totalIncome) * 100 : null;
  const ltv = securityValue > 0 && requestedAmount
    ? (requestedAmount / securityValue) * 100
    : null;
  const maxAffordableEmi = Math.max(
    0,
    Math.min(
      netIncome - existingMonthlyDebt,
      (netIncome * POLICY.maxFoir) / 100 - existingMonthlyDebt
    )
  );
  const affordableAmount = annualInterestRate !== null && tenureMonths
    ? calculatePrincipal(maxAffordableEmi, annualInterestRate, tenureMonths)
    : 0;
  const ltvLimit = /home/i.test(form.productName) && requestedAmount
    ? homeLtvLimit(requestedAmount)
    : null;
  const securityLimitAmount = ltvLimit !== null && securityValue
    ? (securityValue * ltvLimit) / 100
    : Infinity;
  const eligibleAmount = requestedAmount !== null
    ? Math.max(0, Math.min(requestedAmount, affordableAmount, securityLimitAmount))
    : 0;
  const eligibleEmi = eligibleAmount > 0 && annualInterestRate !== null && tenureMonths
    ? calculateEmi(eligibleAmount, annualInterestRate, tenureMonths)
    : 0;

  return {
    totalIncome,
    totalExpenses,
    netIncome,
    existingMonthlyDebt,
    requestedEmi,
    foir,
    foirStatus: actionFor(foir, POLICY.reviewFoir, POLICY.maxFoir),
    dti,
    dtiStatus: actionFor(dti, POLICY.reviewFoir, POLICY.maxFoir),
    ltv,
    ltvLimit,
    ltvStatus: ltv === null
      ? 'Optional'
      : ltvLimit === null
        ? 'Calculated'
        : actionFor(ltv, ltvLimit - 5, ltvLimit),
    eligibleAmount,
    eligibleEmi,
    cibilScore,
    cibilStatus: cibilScore === null
      ? 'Enter details'
      : cibilScore === 0
      ? 'Refer for review'
      : cibilScore >= POLICY.cibilFloor ? 'Within limit' : 'Outside limit'
  };
}

const REQUIRED_FIELDS = [
  ['leadId', 'Lead ID', 'Lead ID is required.'],
  ['applicantName', 'Applicant name', 'The selected lead has no applicant name. Add it in Lead Management.'],
  ['productName', 'Loan product', 'Loan product name could not be resolved from the selected lead.'],
  ['requestedAmount', 'Loan amount', 'Loan amount is required.'],
  ['annualInterestRate', 'Interest rate', 'Interest rate is required.'],
  ['tenureMonths', 'Tenure', 'Tenure is required.'],
  ['cibilScore', 'CIBIL score', 'CIBIL score is required.']
];

const isBlank = value => !String(value ?? '').trim();
const isRowComplete = row => !isBlank(row.type) && !isBlank(row.source) && !isBlank(row.amount);

/** Labels of the required details that are still empty; the check can start once there are none. */
function missingDetails(form, hasLead) {
  // The name and product come with the lead, so without one only the lead is asked for.
  const leadFields = ['leadId', 'applicantName', 'productName'];
  const missing = REQUIRED_FIELDS
    .filter(([field]) => isBlank(form[field]) && (hasLead || !leadFields.includes(field)))
    .map(([, label]) => label);
  if (!hasLead) missing.unshift('Lead ID (choose a verified lead from the search)');
  if (!form.rows.length || !form.rows.every(isRowComplete)) missing.push('Income and expenses');
  return missing;
}

/** Problems with the values entered so far, by field. Empty fields are left to the required checks. */
function findValueErrors(form) {
  const errors = {};
  const check = (field, isValid, message) => {
    if (isBlank(form[field])) return;
    const value = Number(form[field]);
    if (!Number.isFinite(value) || !isValid(value)) errors[field] = message(value);
  };

  check(
    'requestedAmount',
    value => value >= LOAN_AMOUNT_STEP && value % LOAN_AMOUNT_STEP === 0,
    value => value < LOAN_AMOUNT_STEP
      ? 'Loan amount must be at least ₹1,000.'
      : 'Loan amount must be in multiples of ₹1,000.'
  );
  check('annualInterestRate', value => value >= 0 && value <= 100, () => 'Interest rate must be between 0 and 100.');
  check(
    'tenureMonths',
    value => Number.isInteger(value) && value >= 1 && value <= 480,
    () => 'Tenure must be a whole number from 1 to 480 months.'
  );
  check('securityValue', value => value >= 0, () => 'Security value cannot be negative.');
  check('existingMonthlyDebt', value => value >= 0, () => 'Existing monthly debt cannot be negative.');
  check(
    'cibilScore',
    value => value === 0 || (Number.isInteger(value) && value >= 300 && value <= 900),
    () => 'CIBIL score must be between 300 and 900, or 0 if there is no credit history.'
  );
  form.rows.forEach(row => {
    if (!isBlank(row.amount) && !(Number(row.amount) >= 0)) {
      errors[`row-${row.id}-amount`] = 'Amount cannot be negative.';
    }
  });

  return errors;
}

function validateAssessmentForm(form) {
  const errors = findValueErrors(form);

  REQUIRED_FIELDS.forEach(([field, , message]) => {
    if (isBlank(form[field])) errors[field] = message;
  });

  const rows = Array.isArray(form.rows) ? form.rows : [];
  rows.forEach(row => {
    if (isBlank(row.type)) errors[`row-${row.id}-type`] = 'Select a type.';
    if (isBlank(row.source)) errors[`row-${row.id}-source`] = 'Source is required.';
    if (isBlank(row.amount)) errors[`row-${row.id}-amount`] = 'Amount is required.';
  });

  if (!rows.some(row => row.type === 'Income')) {
    errors.income = 'Add at least one income entry.';
  } else if (rows.every(row => isRowComplete(row) && !errors[`row-${row.id}-amount`])) {
    const totalOf = type => rows.reduce(
      (total, row) => total + (row.type === type ? Number(row.amount) : 0),
      0
    );
    if (totalOf('Income') <= 0) {
      errors.income = 'Total income must be more than zero.';
    } else if (totalOf('Expense') >= totalOf('Income')) {
      errors.rows = 'Total expenses must be less than total income.';
    }
  }

  return errors;
}

/** The service names table rows by position (rows[0].amount); the page names them by row id. */
function toPageErrors(validationErrors, rows) {
  return Object.fromEntries(Object.entries(validationErrors).map(([field, message]) => {
    const match = /^rows\[(\d+)\]\.(type|source|amount)$/.exec(field);
    const row = match ? rows[Number(match[1])] : null;
    return [
      row ? `row-${row.id}-${match[2]}` : field,
      typeof message === 'string' ? message : JSON.stringify(message)
    ];
  }));
}

const FIELDS_WITH_INLINE_ERRORS = new Set([
  ...REQUIRED_FIELDS.map(([field]) => field),
  'securityValue',
  'existingMonthlyDebt',
  'income',
  'rows'
]);
const hasInlineError = field => FIELDS_WITH_INLINE_ERRORS.has(field) || /^row-\d+-(type|source|amount)$/.test(field);

function combineAssessment(backendAssessment, localAssessment, form) {
  const eligibleAmount = Number.isFinite(backendAssessment.eligibleAmount)
    ? backendAssessment.eligibleAmount
    : localAssessment.eligibleAmount;
  const hasBackendEmi = Number.isFinite(backendAssessment.eligibleEmi);

  return {
    ...localAssessment,
    ...backendAssessment,
    eligibleAmount,
    eligibleAmountSource: Number.isFinite(backendAssessment.eligibleAmount) ? 'backend' : 'frontend',
    eligibleEmi: hasBackendEmi
      ? backendAssessment.eligibleEmi
      : calculateEmi(
        eligibleAmount,
        numberValue(form.annualInterestRate),
        numberValue(form.tenureMonths)
      ),
    eligibleEmiSource: hasBackendEmi ? 'backend' : 'frontend',
    foir: Number.isFinite(backendAssessment.foir) ? backendAssessment.foir : localAssessment.foir,
    foirSource: Number.isFinite(backendAssessment.foir) ? 'backend' : 'frontend',
    foirStatus: backendAssessment.foirStatus || localAssessment.foirStatus,
    dti: Number.isFinite(backendAssessment.dti) ? backendAssessment.dti : localAssessment.dti,
    dtiSource: Number.isFinite(backendAssessment.dti) ? 'backend' : 'frontend',
    dtiStatus: backendAssessment.dtiStatus || localAssessment.dtiStatus,
    ltv: Number.isFinite(backendAssessment.ltv) ? backendAssessment.ltv : localAssessment.ltv,
    ltvSource: Number.isFinite(backendAssessment.ltv) ? 'backend' : 'frontend',
    ltvStatus: backendAssessment.ltvStatus || localAssessment.ltvStatus,
    cibilStatus: backendAssessment.cibilStatus || localAssessment.cibilStatus
  };
}

const leadValue = (lead, ...fields) => {
  for (const field of fields) {
    const value = lead?.[field];
    if (value !== undefined && value !== null && String(value).trim() !== '') return value;
  }
  return '';
};

function getLeadName(lead) {
  const personNameParts = [
    leadValue(lead, 'firstName', 'first_name'),
    leadValue(lead, 'middleName', 'middle_name'),
    leadValue(lead, 'lastName', 'last_name')
  ].filter(Boolean);
  const prefix = leadValue(lead, 'namePrefix', 'name_prefix', 'title');
  return personNameParts.length
    ? [prefix, ...personNameParts].filter(Boolean).join(' ')
    : String(leadValue(lead, 'customerName', 'customer_name', 'name', 'applicantName', 'applicant_name') || '');
}

function getLeadId(lead) {
  return String(leadValue(lead, 'leadId', 'lead_id', 'id', '_id')).trim();
}

function getLeadEmail(lead) {
  return String(leadValue(
    lead,
    'email',
    'emailAddress',
    'email_address',
    'registeredEmail',
    'registered_email'
  ) || '').trim();
}

function eligibilityEmailDraft(lead, form, assessment) {
  const applicantName = getLeadName(lead) || form.applicantName || 'Customer';
  const productName = form.productName || 'loan product';
  const isEligible = assessment.isEligible;
  const subject = isEligible
    ? `Preliminary eligibility update - ${productName}`
    : `Loan eligibility update - ${productName}`;
  const body = [`Dear ${applicantName},`];

  if (isEligible) {
    body.push(
      `With reference to your interest in ${productName} for a requested loan amount of Rs. ${money(numberValue(form.requestedAmount))}, we are pleased to inform you that the preliminary eligibility assessment indicates that your application is eligible to proceed to the next stage, based on the information provided.`
    );
    if (assessment.eligibleAmountSource === 'backend' && Number.isFinite(assessment.eligibleAmount)) {
      body.push(`The indicative eligible amount returned by the assessment service is Rs. ${money(assessment.eligibleAmount)}.`);
    }
    if (Number.isFinite(assessment.finalInterestRate)) {
      body.push(`The indicative interest rate returned by the assessment service is ${assessment.finalInterestRate}%.`);
    }
    if (assessment.eligibleEmiSource === 'backend' && Number.isFinite(assessment.eligibleEmi)) {
      body.push(`The indicative monthly EMI returned by the assessment service is Rs. ${money(assessment.eligibleEmi)}.`);
    }
    body.push(
      'This is a preliminary eligibility outcome only. It does not constitute a final loan sanction or an unconditional commitment to disburse a loan. Any loan terms remain subject to document verification, credit assessment, and the applicable lending policies and approvals.'
    );
    body.push('If you wish to proceed or need clarification, please contact us.');
  } else {
    body.push(
      `After reviewing the information provided for ${productName} for a requested loan amount of Rs. ${money(numberValue(form.requestedAmount))}, the preliminary eligibility assessment indicates that the application does not currently meet the eligibility criteria.`
    );
    body.push(
      'This outcome is based on the information available at the time of assessment and is not a final loan sanction or commitment. If you need clarification or believe any information should be updated, please contact us.'
    );
  }

  body.push('Yours sincerely,\nAuthorized Signatory\nFor and on behalf of the Bank / Financial Institution');
  return { subject, body: body.join('\n\n') };
}

const statusToken = value => String(value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

function getLeadStatusOptions(lookups) {
  const lookupTypes = Array.isArray(lookups) ? lookups : [];
  const statusLookup = lookupTypes.find(lookup => String(lookup.code || '') === '301001')
    || lookupTypes.find(lookup => statusToken(lookup.name) === 'status');
  if (Array.isArray(statusLookup?.subLookups) && statusLookup.subLookups.length) {
    return statusLookup.subLookups;
  }
  return Array.isArray(statusLookup?.sub_lookups)
    ? statusLookup.sub_lookups
    : statusLookup?.subLookups || [];
}

function getLeadStatus(lead, statusOptions = []) {
  const statusValues = [
    'status',
    'leadStatus',
    'lead_status',
    'lead_status_name',
    'leadStatusName',
    'statusName',
    'lead_status_code',
    'leadStatusCode',
    'statusCode',
    'status_code',
    'backendStatus',
    'backend_status'
  ].map(field => leadValue(lead, field)).filter(Boolean);

  for (const value of statusValues) {
    const rawValue = String(value).trim();
    const matchedOption = statusOptions.find(option => {
      const optionCode = String(
        option.code || option.sub_lookup_code || option.subLookupCode || ''
      ).trim();
      return optionCode === rawValue
        || String(option.id || '').trim() === rawValue
        || statusToken(option.name) === statusToken(rawValue)
        || statusToken(option.description) === statusToken(rawValue);
    });
    if (matchedOption) {
      return String(matchedOption.name || matchedOption.description || rawValue).trim();
    }
  }

  const namedStatus = statusValues.find(value =>
    ['entered', 'verified', 'customerapprovalpending', 'rejected', 'customeronboardpending',
      'undersanction', 'loanapplicationpending', 'disbursalpending', 'disbursed']
      .includes(statusToken(value))
  );
  return String(namedStatus || statusValues[0] || '').trim();
}

function isVerifiedLead(lead, statusOptions) {
  return statusToken(getLeadStatus(lead, statusOptions)) === 'verified';
}

function leadStatusToken(status) {
  return String(status || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

const normalizeProductToken = value => String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
const looksLikeProductCode = value => /^[a-z0-9_-]+$/i.test(value) && /\d/.test(value);

function getLeadProductLabel(lead, products) {
  const directProductName = String(leadValue(
    lead,
    'loanProductTypeName',
    'loan_product_type_name',
    'loanProductName',
    'loan_product_name',
    'productName',
    'product_name'
  ) ?? '').trim();
  const productCode = String(leadValue(lead, 'loanProductType', 'loan_product_type', 'product') ?? '').trim();
  const candidates = [directProductName, productCode].filter(Boolean);
  const matchedProduct = products?.find(product => candidates.some(value => {
    const token = normalizeProductToken(value);
    return token === normalizeProductToken(product.productCode)
      || token === normalizeProductToken(product.productName);
  }));
  if (matchedProduct?.productName) return String(matchedProduct.productName).trim();

  for (const value of candidates) {
    const lookupLabel = getLoanProductTypeLabel(value);
    if (lookupLabel && normalizeProductToken(lookupLabel) !== normalizeProductToken(value)) {
      return lookupLabel;
    }
  }

  if (products === undefined) {
    return getLoanProductTypeLabel(directProductName || productCode);
  }

  return directProductName && !looksLikeProductCode(directProductName)
    ? directProductName
    : '';
}

function getLeadProduct(lead, products) {
  const value = String(getLeadProductLabel(lead, products) || '').trim();
  if (products !== undefined) return value;
  const exactMatch = LOAN_PRODUCTS.find(product => product.toLowerCase() === value.toLowerCase());
  if (exactMatch) return exactMatch;
  if (/personal/i.test(value)) return 'Personal loan';
  if (/home/i.test(value)) return 'Home loan';
  if (/vehicle|car|auto/i.test(value)) return 'Vehicle loan';
  if (/business/i.test(value)) return 'Business loan';
  if (/gold/i.test(value)) return 'Gold loan';
  if (/secured/i.test(value)) return 'Other secured loan';
  return '';
}

const money = value => (
  Number.isFinite(value)
    ? value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : '—'
);

const percent = value => (
  Number.isFinite(value) ? `${value.toFixed(2)}%` : '—'
);

function firstValue(source, ...keys) {
  for (const key of keys) {
    if (source?.[key] !== undefined && source[key] !== null && source[key] !== '') {
      return source[key];
    }
  }
  return null;
}

/** Status of one ratio (FOIR, DTI, LTV, CIBIL_SCORE) from the backend's ratios list, set by the rule engine. */
function ratioStatus(ratios, code) {
  if (!Array.isArray(ratios)) return null;
  const ratio = ratios.find(item => String(item?.code ?? '').toUpperCase() === code);
  return ratio?.status || null;
}

/** The rate the backend assessed at (base rate plus any Override offset), else the entered rate. */
function assessedRate(assessment, form) {
  return Number.isFinite(assessment?.finalInterestRate)
    ? assessment.finalInterestRate
    : numberValue(form.annualInterestRate);
}

function rateText(assessment, form) {
  const rate = assessedRate(assessment, form);
  if (rate === null) return 'Not available';
  return Number.isFinite(assessment?.rateOffset) && assessment.rateOffset > 0
    ? `${rate}% p.a. (${form.annualInterestRate}% + ${assessment.rateOffset}% rule offset)`
    : `${rate}% p.a.`;
}

function formatMessages(value) {
  if (Array.isArray(value)) {
    return value.map(item => (
      typeof item === 'string'
        ? item
        : item?.message ?? item?.defaultMessage ?? JSON.stringify(item)
    ));
  }
  if (typeof value === 'string' && value.trim()) return [value];
  if (value && typeof value === 'object') {
    return Object.entries(value).map(([field, message]) => (
      `${field}: ${typeof message === 'string' ? message : message?.message ?? JSON.stringify(message)}`
    ));
  }
  return [];
}

function reportText(value) {
  if (value === undefined || value === null || String(value).trim() === '') return 'Not available';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) {
    const items = value.map(reportText).filter(item => item !== 'Not available');
    return items.length ? items.join(', ') : 'Not available';
  }
  if (typeof value === 'object') {
    return reportText(firstValue(value, 'name', 'label', 'value', 'description'));
  }
  return String(value).trim();
}

function reportCurrency(value) {
  if (value === undefined || value === null || String(value).trim() === '') return 'Not available';
  const numericValue = typeof value === 'number'
    ? value
    : Number(String(value).replace(/[₹,\s]/g, ''));
  return Number.isFinite(numericValue) ? `₹${money(numericValue)}` : 'Not available';
}

function maskReportIdentifier(value) {
  const identifier = String(value ?? '').replace(/\s/g, '');
  if (!identifier) return 'Not available';
  return `${'*'.repeat(Math.max(4, identifier.length - 4))}${identifier.slice(-4)}`;
}

function CamReportSection({ number, title, fields, children }) {
  return (
    <section className="cam-report-section">
      <div className="cam-report-section-heading">
        <span>{number}</span>
        <h3>{title}</h3>
      </div>
      <dl className="cam-report-facts">
        {fields.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{reportText(value)}</dd>
          </div>
        ))}
      </dl>
      {children}
    </section>
  );
}

function CamReport({ lead, form, assessment, totals, statusOptions }) {
  const generatedAt = new Date(assessment.generatedAt);
  const formattedGeneratedAt = Number.isNaN(generatedAt.getTime())
    ? 'Not available'
    : new Intl.DateTimeFormat('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short'
      }).format(generatedAt);
  const address = [
    leadValue(lead, 'addressLine1', 'address_line1', 'address', 'residentialAddress', 'residential_address'),
    leadValue(lead, 'addressLine2', 'address_line2'),
    leadValue(lead, 'city', 'district'),
    leadValue(lead, 'state', 'stateName', 'state_name'),
    leadValue(lead, 'pinCode', 'pin_code', 'postalCode', 'postal_code')
  ].filter(Boolean).join(', ');

  return (
    <section className="cam-report-print" aria-labelledby="cam-report-title">
      <div className="cam-report-brandbar">
        <strong>LOS / LOAN ORIGINATION SYSTEM</strong>
        <span>CONFIDENTIAL · INTERNAL DRAFT</span>
      </div>
      <header className="cam-report-header">
        <div>
          <h2 id="cam-report-title">Credit Appraisal Memorandum (CAM)</h2>
          <p>Prepared from the lead and loan eligibility service records</p>
        </div>
        <div className="cam-report-generated">
          <span>Generated</span>
          <strong>{formattedGeneratedAt}</strong>
        </div>
      </header>
      <div className="cam-report-toolbar">
        <p>Review the source data and backend assessment before taking any credit decision.</p>
        <button className="cam-report-print-button" type="button" onClick={() => window.print()}>
          <Printer size={15} /> Print / Save as PDF
        </button>
      </div>
      <div className="cam-report-reference">
        {[
          ['Lead ID', getLeadId(lead)],
          ['Assessment reference', assessment.assessmentId],
          ['Loan product', form.productName],
          ['Backend decision', assessment.decision]
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{reportText(value)}</strong>
          </div>
        ))}
      </div>

      <CamReportSection
        number="01"
        title="Proposal summary"
        fields={[
          ['Applicant', getLeadName(lead) || form.applicantName],
          ['Customer / lead type', leadValue(lead, 'customerType', 'customer_type', 'leadType', 'lead_type')],
          ['Lead status', getLeadStatus(lead)],
          ['Loan product from lead API', getLeadProduct(lead) || getLeadProductLabel(lead)],
          ['Requested amount from lead API', reportCurrency(leadValue(lead, 'loanAmount', 'loan_amount', 'requestedAmount', 'requested_amount', 'amount'))],
          ['Requested amount', reportCurrency(numberValue(form.requestedAmount))],
          ['Indicative eligible amount', reportCurrency(assessment.eligibleAmount)],
          ['Eligible amount source', assessment.eligibleAmountSource === 'backend' ? 'Backend response' : 'Frontend formula estimate (indicative only)'],
          ['Interest rate', rateText(assessment, form)],
          ['Tenure', form.tenureMonths ? `${form.tenureMonths} months` : 'Not available'],
          ['Indicative EMI', reportCurrency(assessment.eligibleEmi)],
          ['EMI source', assessment.eligibleEmiSource === 'backend' ? 'Backend response' : 'Frontend formula estimate (indicative only)'],
          ['Loan purpose', leadValue(lead, 'loanPurpose', 'loan_purpose', 'purposeOfLoan', 'purpose_of_loan', 'purpose', 'loanPurposeDescription')]
        ]}
      />

      <CamReportSection
        number="02"
        title="Borrower profile and KYC"
        fields={[
          ['Date of birth', leadValue(lead, 'dateOfBirth', 'date_of_birth', 'dob', 'birthDate', 'birth_date')],
          ['Gender', leadValue(lead, 'gender', 'sex')],
          ['Marital status', leadValue(lead, 'maritalStatus', 'marital_status')],
          ['Dependents', leadValue(lead, 'dependents', 'numberOfDependents', 'number_of_dependents')],
          ['Mobile', leadValue(lead, 'mobileNumber', 'mobile_number', 'mobile', 'phoneNumber', 'phone_number')],
          ['Email', leadValue(lead, 'email', 'emailAddress', 'email_address')],
          ['PAN (masked)', maskReportIdentifier(leadValue(lead, 'panCard', 'pan_card', 'panNumber', 'pan_number', 'pan'))],
          ['Aadhaar (masked)', maskReportIdentifier(leadValue(lead, 'aadhaarCard', 'aadhaar_card', 'aadhaarNumber', 'aadhaar_number', 'aadhaar', 'aadharNumber', 'aadhar_number'))],
          ['Passport (masked)', maskReportIdentifier(leadValue(lead, 'passportNo', 'passport_no', 'passportNumber', 'passport_number'))],
          ['Occupation', leadValue(lead, 'occupation', 'employmentType', 'employment_type', 'profession')],
          ['Employer / business', leadValue(lead, 'employerName', 'employer_name', 'businessName', 'business_name', 'companyName', 'company_name')],
          ['Entity / legal name', leadValue(lead, 'entityName', 'organizationName', 'organization_name', 'legalName', 'legal_name')],
          ['Registration number', leadValue(lead, 'registrationNo', 'registrationNumber', 'registration_number', 'cin', 'llpin')],
          ['Residential address', address],
          ['Lead created / referred', leadValue(lead, 'referralDate', 'referral_date', 'leadDate', 'lead_date', 'createdAt', 'created_at')],
          ['Branch', leadValue(lead, 'branchName', 'branch_name', 'branch')],
          ['Sourcing channel', leadValue(lead, 'acquisitionChannel', 'acquisition_channel', 'leadAcquisitionChannel', 'lead_acquisition_channel', 'source', 'leadSource', 'lead_source', 'channel')],
          ['Assigned officer', leadValue(lead, 'assignedToName', 'assigned_to_name', 'assignedCheckerName', 'assignedViewerName')],
          ['Assigned by', leadValue(lead, 'assignedBy', 'assigned_by', 'createdBy', 'created_by')],
          ['Sourcing partner', leadValue(lead, 'partnerName', 'partner_name', 'agentPartnerName', 'agent_partner_name')],
          ['Sourcing partner ID', leadValue(lead, 'partnerId', 'partner_id', 'sourcingAgentPartnerId')],
          ['Primary bank account (masked)', maskReportIdentifier(leadValue(lead, 'primaryBankAccount', 'primary_bank_account', 'accountNumber', 'account_number'))]
        ]}
      />

      <CamReportSection
        number="03"
        title="Financial position"
        fields={[
          ['Total monthly income entered', reportCurrency(totals.Income)],
          ['Total monthly expenses entered', reportCurrency(totals.Expense)],
          ['Existing monthly debt', reportCurrency(numberValue(form.existingMonthlyDebt))],
          ['Annual income from lead record', reportCurrency(leadValue(lead, 'annualIncome', 'annual_income'))],
          ['Monthly income from lead record', reportCurrency(leadValue(lead, 'monthlyIncome', 'monthly_income', 'grossMonthlyIncome', 'gross_monthly_income'))],
          ['EMI reported on lead', reportCurrency(leadValue(lead, 'monthlyEmi', 'monthly_emi', 'emi'))],
          ['Other deductions / EMI commitments', reportCurrency(leadValue(lead, 'deductions', 'deductionsOrEmisPayable', 'deductions_or_emis_payable'))],
          ['Instalments reported', leadValue(lead, 'instalments', 'numberOfInstalments', 'number_of_instalments')]
        ]}
      >
        {form.rows.length > 0 && (
          <div className="cam-report-table-wrap">
            <table className="cam-report-table">
              <thead>
                <tr><th>Type</th><th>Source</th><th>Monthly amount</th></tr>
              </thead>
              <tbody>
                {form.rows.map(row => (
                  <tr key={row.id}>
                    <td>{reportText(row.type)}</td>
                    <td>{reportText(row.source)}</td>
                    <td>{reportCurrency(numberValue(row.amount))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CamReportSection>

      <CamReportSection
        number="04"
        title="Facility and security"
        fields={[
          ['Facility type', form.productName],
          ['Security / collateral type', leadValue(lead, 'collateralType', 'collateral_type', 'securityType', 'security_type', 'collateral', 'downPaymentCollateral')],
          ['Security value', reportCurrency(numberValue(form.securityValue))],
          ['Collateral description', leadValue(lead, 'collateralDescription', 'collateral_description', 'securityDescription', 'security_description', 'collateral')],
          ['Existing loans / liabilities', leadValue(lead, 'existingLoans', 'existing_loans', 'otherLiabilities', 'other_liabilities')]
        ]}
      />

      <CamReportSection
        number="05"
        title="Credit and eligibility assessment"
        fields={[
          ['CIBIL score', assessment.cibilScore],
          ['CIBIL status', assessment.cibilStatus],
          ['FOIR', Number.isFinite(assessment.foir) ? percent(assessment.foir) : null],
          ['FOIR status', assessment.foirStatus],
          ['DTI', Number.isFinite(assessment.dti) ? percent(assessment.dti) : null],
          ['DTI status', assessment.dtiStatus],
          ['LTV', Number.isFinite(assessment.ltv) ? percent(assessment.ltv) : null],
          ['LTV status', assessment.ltvStatus],
          ['Ratio values source', `FOIR: ${assessment.foirSource}; DTI: ${assessment.dtiSource}; LTV: ${assessment.ltvSource}`],
          ['Eligibility decision', assessment.decision]
        ]}
      />

      <section className="cam-report-section">
        <div className="cam-report-section-heading">
          <span>06</span>
          <h3>Assessment notes and recommendation</h3>
        </div>
        {assessment.reasons.length ? (
          <ul className="cam-report-notes">
            {assessment.reasons.map((reason, index) => <li key={`${index}-${reason}`}>{reason}</li>)}
          </ul>
        ) : (
          <p className="cam-report-empty">No additional decision reasons were returned by the eligibility service.</p>
        )}
        {assessment.validationMessages.length > 0 && (
          <>
            <h4>Backend validation messages</h4>
            <ul className="cam-report-notes">
              {assessment.validationMessages.map((message, index) => (
                <li key={`${index}-${message}`}>{message}</li>
              ))}
            </ul>
          </>
        )}
        <p className="cam-report-recommendation">
          {assessment.isEligible
            ? 'The backend returned an eligible outcome for further review. Complete document verification and obtain the required delegated credit approval before sanction.'
            : 'Follow the backend assessment outcome and applicable institutional policy. This draft does not override the assessment decision.'}
        </p>
      </section>

      <footer className="cam-report-disclaimer">
        <strong>Important</strong>
        <p>
          This is an internal working draft generated from information returned by the lead and eligibility services and data entered on this screen. Any frontend-calculated values are indicative estimates, not backend-approved figures. It is not a loan sanction, credit commitment, or an RBI-prescribed universal CAM format. Verify KYC, bureau, financial, and security documents and apply your institution&apos;s current credit policy before making a decision.
        </p>
      </footer>
    </section>
  );
}

function normalizeAssessment(result, assessmentId, form) {
  const outerResponse = result?.data && typeof result.data === 'object'
    ? { ...result, ...result.data }
    : result || {};
  const assessmentDetails = outerResponse.assessment
    ?? outerResponse.assessmentResult
    ?? outerResponse.assessment_result
    ?? outerResponse.result;
  const response = assessmentDetails && typeof assessmentDetails === 'object'
    ? { ...outerResponse, ...assessmentDetails }
    : outerResponse;
  const metrics = response.metrics ?? response.ratios ?? {};
  const eligibilityValue = firstValue(response, 'isEligible', 'is_eligible', 'eligible', 'approved', 'isApproved');
  const decisionValue = firstValue(response, 'decision', 'eligibilityStatus', 'eligibility_status', 'status');
  const decisionText = typeof decisionValue === 'string'
    ? decisionValue
    : typeof eligibilityValue === 'string' ? eligibilityValue : '';
  const normalizedDecisionText = decisionText.replace(/[_-]+/g, ' ');
  const hasEligibilityValue = eligibilityValue !== null;
  const eligibilityValueText = typeof eligibilityValue === 'string' ? eligibilityValue.trim() : '';
  const explicitEligible = eligibilityValue === true
    || /^(true|yes|eligible|approved)$/i.test(eligibilityValueText);
  const explicitRejected = eligibilityValue === false
    || /^(false|no|not eligible|ineligible|rejected|declined)$/i.test(eligibilityValueText);
  // decisionCode is ELIGIBLE, REFER_FOR_REVIEW or NOT_ELIGIBLE. A referral is neither eligible
  // nor rejected, even though the backend reports eligible: false for it.
  const decisionCode = String(firstValue(response, 'decisionCode', 'decision_code') ?? '').toUpperCase();
  const isEligible = decisionCode
    ? decisionCode === 'ELIGIBLE'
    : hasEligibilityValue
    ? explicitEligible
    : /eligible|approved/i.test(normalizedDecisionText)
      && !/not eligible|ineligible|rejected|declined|not approved/i.test(normalizedDecisionText);
  const isRejected = decisionCode
    ? decisionCode === 'NOT_ELIGIBLE'
    : hasEligibilityValue
    ? explicitRejected
    : /\b(?:not eligible|ineligible|rejected|declined|not approved)\b/i.test(normalizedDecisionText);
  const validation = firstValue(response, 'validation', 'validationResult', 'validation_result', 'validationErrors', 'validation_errors', 'errors');
  const validationMessages = formatMessages(
    validation && typeof validation === 'object'
      ? validation.errors ?? validation.messages ?? validation.violations
      : validation
  );
  const reasons = formatMessages(firstValue(
    response,
    'reasons',
    'reason',
    'messages',
    'validationMessages',
    'validation_messages'
  ));
  const message = firstValue(response, 'message', 'description');
  if (!reasons.length && message) reasons.push(String(message));

  return {
    assessmentId,
    decision: decisionText || (typeof eligibilityValue === 'boolean' ? (eligibilityValue ? 'Eligible' : 'Not Eligible') : 'Assessment received'),
    isEligible,
    isRejected,
    eligibleAmount: numberValue(firstValue(
      response,
      'eligibleAmount',
      'eligible_amount',
      'maxEligibleAmount',
      'max_eligible_amount',
      'eligibleLoanAmount',
      'eligible_loan_amount'
    )),
    eligibleEmi: numberValue(firstValue(response, 'eligibleEmi', 'eligible_emi', 'emi', 'monthlyEmi', 'monthly_emi')),
    foir: numberValue(firstValue(response, 'foir', 'foirRatio') ?? firstValue(metrics, 'foir', 'foirRatio')),
    foirStatus: firstValue(response, 'foirStatus', 'foir_status') ?? firstValue(metrics, 'foirStatus', 'foir_status') ?? ratioStatus(response.ratios, 'FOIR'),
    dti: numberValue(firstValue(response, 'dti', 'dtiRatio') ?? firstValue(metrics, 'dti', 'dtiRatio')),
    dtiStatus: firstValue(response, 'dtiStatus', 'dti_status') ?? firstValue(metrics, 'dtiStatus', 'dti_status') ?? ratioStatus(response.ratios, 'DTI'),
    ltv: numberValue(firstValue(response, 'ltv', 'ltvRatio') ?? firstValue(metrics, 'ltv', 'ltvRatio')),
    ltvStatus: firstValue(response, 'ltvStatus', 'ltv_status') ?? firstValue(metrics, 'ltvStatus', 'ltv_status') ?? ratioStatus(response.ratios, 'LTV'),
    cibilScore: numberValue(firstValue(response, 'cibilScore', 'cibil_score')) ?? numberValue(form.cibilScore),
    cibilStatus: firstValue(response, 'cibilStatus', 'cibil_status') ?? ratioStatus(response.ratios, 'CIBIL_SCORE'),
    finalInterestRate: numberValue(firstValue(response, 'finalInterestRate', 'final_interest_rate')),
    rateOffset: numberValue(firstValue(response, 'rateOffset', 'rate_offset')),
    reasons,
    validation,
    validationMessages
  };
}

export default function LoanEligibilityPage() {
  const [loanProductNamesLoaded, setLoanProductNamesLoaded] = useState(false);
  const [loanProductLookupError, setLoanProductLookupError] = useState('');
  const [loanProducts, setLoanProducts] = useState([]);
  const [loanProductsLoaded, setLoanProductsLoaded] = useState(false);
  const [loanProductsError, setLoanProductsError] = useState('');
  useEffect(() => {
    let active = true;
    loadLoanProductTypeNames()
      .then(() => { if (active) setLoanProductNamesLoaded(true); })
      .catch(error => {
        if (active) {
          setLoanProductLookupError(
            error instanceof Error ? error.message : 'Unable to load loan product names.'
          );
          setLoanProductNamesLoaded(true);
        }
      });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const loadProducts = async () => {
      const pageSize = 100;
      const firstPage = await getProductManagementProducts({
        page: 0,
        size: pageSize,
        signal: controller.signal,
      });
      const products = [...firstPage.items];
      for (let page = 1; page < firstPage.totalPages; page += 1) {
        const result = await getProductManagementProducts({
          page,
          size: pageSize,
          signal: controller.signal,
        });
        products.push(...result.items);
      }
      if (active) setLoanProducts(products);
    };

    loadProducts()
      .catch(error => {
        if (active && !controller.signal.aborted) {
          setLoanProductsError(error instanceof Error ? error.message : 'Unable to load product names.');
        }
      })
      .finally(() => {
        if (active && !controller.signal.aborted) setLoanProductsLoaded(true);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);
  const router = useRouter();
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [assessment, setAssessment] = useState(null);
  const [localEstimate, setLocalEstimate] = useState(null);
  const [saving, setSaving] = useState(false);
  const [continuing, setContinuing] = useState(false);
  const [formError, setFormError] = useState('');
  const [apiValidationErrors, setApiValidationErrors] = useState([]);
  const [leadPickerOpen, setLeadPickerOpen] = useState(false);
  const [leads, setLeads] = useState([]);
  const [leadSearch, setLeadSearch] = useState('');
  const [leadPage, setLeadPage] = useState(0);
  const [leadHasNext, setLeadHasNext] = useState(false);
  const [leadTotalPages, setLeadTotalPages] = useState(null);
  const [leadStatusOptions, setLeadStatusOptions] = useState([]);
  const [leadLoading, setLeadLoading] = useState(false);
  const [leadError, setLeadError] = useState('');
  const [leadRetryCount, setLeadRetryCount] = useState(0);
  const [verifiedLeadId, setVerifiedLeadId] = useState('');
  const [leadVerificationWarning, setLeadVerificationWarning] = useState(null);
  const [selectedLead, setSelectedLead] = useState(null);
  const [leadStatusMessage, setLeadStatusMessage] = useState('');
  const [emailComposerOpen, setEmailComposerOpen] = useState(false);
  const [emailSendNotice, setEmailSendNotice] = useState('');

  const activeSelectedLead = selectedLead && form.leadId.trim() === getLeadId(selectedLead)
    ? selectedLead
    : null;
  const registeredLeadEmail = getLeadEmail(activeSelectedLead);
  const customerEmailDraft = assessment && activeSelectedLead && (assessment.isEligible || assessment.isRejected)
    ? eligibilityEmailDraft(activeSelectedLead, form, assessment)
    : null;
  const apiLoanProductName = activeSelectedLead ? getLeadProductLabel(activeSelectedLead, loanProducts) : '';
  useEffect(() => {
    if (!assessment || !activeSelectedLead) {
      setEmailComposerOpen(false);
      setEmailSendNotice('');
    }
  }, [assessment, activeSelectedLead]);
  useEffect(() => {
    if (!activeSelectedLead || (!loanProductNamesLoaded && !loanProductsLoaded)) return;
    const productName = getLeadProduct(activeSelectedLead, loanProducts);
    if (!productName) return;
    setForm(current => (
      current.leadId.trim() === getLeadId(activeSelectedLead) && current.productName !== productName
        ? { ...current, productName }
        : current
    ));
    setErrors(current => current.productName ? { ...current, productName: '' } : current);
  }, [activeSelectedLead, loanProductNamesLoaded, loanProducts, loanProductsLoaded]);
  const securedProduct = isSecuredProduct(form.productName);
  // The amount can be changed here, so say what the lead asked for when it is no longer the same.
  const leadAmount = activeSelectedLead
    ? numberValue(String(leadValue(activeSelectedLead, 'loanAmount', 'loan_amount', 'requestedAmount', 'requested_amount', 'amount')).replace(/,/g, ''))
    : null;
  const leadAmountNote = leadAmount !== null && leadAmount !== numberValue(form.requestedAmount)
    ? `Lead asked for ₹${leadAmount.toLocaleString('en-IN')}. `
    : '';
  // The lead's Loan Product Type code is the loan product code in Product Management, so the
  // rate is looked up only while the product shown is still the lead's own.
  const rateProductCode = activeSelectedLead && form.productName && form.productName === getLeadProduct(activeSelectedLead, loanProducts)
    ? String(leadValue(activeSelectedLead, 'loanProductType', 'loan_product_type') || '').trim()
    : '';
  const applicableRate = useApplicableInterestRate({
    productCode: rateProductCode,
    amount: form.requestedAmount,
    tenureMonths: form.tenureMonths,
    lookupKey: activeSelectedLead ? getLeadId(activeSelectedLead) : ''
  });
  const rateFromMaster = applicableRate.status === 'found';

  useEffect(() => {
    if (applicableRate.status !== 'found') return;
    if (Number(form.annualInterestRate) === applicableRate.rate && String(form.annualInterestRate).trim() !== '') return;
    update('annualInterestRate', String(applicableRate.rate));
    // Only a new lookup result should overwrite the rate.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applicableRate]);
  const displayedCalculation = assessment || localEstimate;
  const decision = assessment
    ? assessment.decision
    : 'Assessment Pending';
  const normalizedLeadSearch = leadSearch.trim();

  useEffect(() => {
    if (!leadPickerOpen) return undefined;

    const controller = new AbortController();
    setLeadLoading(true);
    setLeadError('');

    const timeoutId = window.setTimeout(async () => {
      try {
        const lookups = await getRetailLookups();
        if (controller.signal.aborted) return;
        const statusOptions = getLeadStatusOptions(lookups);
        const verifiedStatus = statusOptions.find(option =>
          statusToken(option.name || option.description) === 'verified'
        );
        const statusFilter = normalizedLeadSearch
          ? ''
          : String(
              verifiedStatus?.code
              || verifiedStatus?.sub_lookup_code
              || verifiedStatus?.subLookupCode
              || verifiedStatus?.name
              || 'Verified'
            );
        const result = await getEligibilityLeads({
          page: leadPage,
          size: LEADS_PER_PAGE,
          status: statusFilter,
          search: normalizedLeadSearch,
          signal: controller.signal
        });
        if (controller.signal.aborted) return;
        setLeadStatusOptions(statusOptions);
        setLeads(result.items);
        setLeadHasNext(result.hasNext);
        setLeadTotalPages(result.totalPages);
      } catch (error) {
        if (controller.signal.aborted) return;
        setLeads([]);
        setLeadStatusOptions([]);
        setLeadHasNext(false);
        setLeadTotalPages(null);
        setLeadError(error instanceof Error ? error.message : 'Unable to load leads.');
      } finally {
        if (!controller.signal.aborted) setLeadLoading(false);
      }
    }, normalizedLeadSearch ? 300 : 0);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [leadPickerOpen, leadPage, normalizedLeadSearch, leadRetryCount]);

  function openLeadPicker() {
    setLeadPickerOpen(true);
    setLeadSearch('');
    setLeadPage(0);
    setLeads([]);
    setLeadHasNext(false);
    setLeadTotalPages(null);
    setLeadError('');
    setLeadVerificationWarning(null);
  }

  function selectLead(lead) {
    const leadId = getLeadId(lead);
    const leadStatus = getLeadStatus(lead, leadStatusOptions);
    if (!isVerifiedLead(lead, leadStatusOptions)) {
      setLeadVerificationWarning({ leadId, status: leadStatus });
      return;
    }

    // Nothing entered for a previously selected lead may be used for another one.
    const isAnotherLead = Boolean(selectedLead) && getLeadId(selectedLead) !== leadId;
    const startFrom = current => (isAnotherLead ? initialForm() : current);

    setLeadVerificationWarning(null);
    setVerifiedLeadId(leadId);
    setSelectedLead(lead);
    const applicantName = getLeadName(lead).trim();
    const productName = getLeadProduct(lead, loanProducts);
    const nextValues = {
      leadId,
      // Always the selected lead's own name: the field is read-only on this page.
      applicantName,
      ...(productName ? { productName } : {})
    };
    const leadLoanAmount = leadValue(lead, 'loanAmount', 'loan_amount', 'requestedAmount', 'requested_amount', 'amount');
    const requestedAmount = leadLoanAmount;
    const annualInterestRate = leadValue(lead, 'annualInterestRate', 'annual_interest_rate', 'interestRate', 'interest_rate');
    let tenureMonths = leadValue(lead, 'tenureMonths', 'tenure_months', 'loanTenureMonths', 'loan_tenure_months');
    if (tenureMonths === '') {
      const tenure = Number(leadValue(lead, 'tenure'));
      const tenureUnit = String(leadValue(lead, 'tenureUnit', 'tenure_unit') || 'month').toLowerCase();
      const multiplier = /year/.test(tenureUnit) ? 12 : /quarter/.test(tenureUnit) ? 3 : 1;
      if (Number.isFinite(tenure) && tenure > 0 && Number.isInteger(tenure * multiplier)) {
        tenureMonths = String(tenure * multiplier);
      }
    }
    // The lead has no collateral value: its "collateral" is the down payment and "securityAmount"
    // the total repayable, so neither is a security value.
    const securityValue = leadValue(lead, 'securityValue', 'security_value');
    // Existing debt is the EMIs of the lead's current credit facilities. The lead's own
    // monthlyEmi is the EMI of the loan applied for, which the assessment adds separately.
    const facilityEmis = [
      ...(Array.isArray(lead?.existingBankCreditFacilities) ? lead.existingBankCreditFacilities : []),
      ...(Array.isArray(lead?.otherBankCreditFacilities) ? lead.otherBankCreditFacilities : [])
    ]
      .map(facility => Number(String(facility?.emi ?? '').replace(/,/g, '')))
      .filter(emi => Number.isFinite(emi) && emi > 0);
    const existingMonthlyDebt = leadValue(lead, 'existingMonthlyDebt', 'existing_monthly_debt')
      || (facilityEmis.length ? String(facilityEmis.reduce((total, emi) => total + emi, 0)) : '');
    const cibilScore = leadValue(lead, 'cibilScore', 'cibil_score');
    const incomeSource = String(leadValue(lead, 'incomeSource', 'income_source') || '').trim();
    const monthlyIncome = leadValue(lead, 'grossMonthlyIncome', 'gross_monthly_income', 'monthlyIncome', 'monthly_income');
    const annualIncome = leadValue(lead, 'annualIncome', 'annual_income');
    const takeHomePay = leadValue(lead, 'takeHomePay', 'take_home_pay');
    const parsedMonthlyIncome = monthlyIncome !== ''
      ? Number(String(monthlyIncome).replace(/,/g, ''))
      : annualIncome !== ''
        ? Number(String(annualIncome).replace(/,/g, '')) / 12
        : Number(String(takeHomePay).replace(/,/g, ''));
    const importedIncome = Number.isFinite(parsedMonthlyIncome) && parsedMonthlyIncome > 0
      ? { source: incomeSource || 'Monthly income', amount: parsedMonthlyIncome.toFixed(2) }
      : null;

    [
      ['requestedAmount', requestedAmount],
      ['annualInterestRate', annualInterestRate],
      ['tenureMonths', tenureMonths],
      ['securityValue', securityValue],
      ['existingMonthlyDebt', existingMonthlyDebt],
      ['cibilScore', cibilScore]
    ].forEach(([field, value]) => {
      if (value !== '') nextValues[field] = String(value).replace(/,/g, '').trim();
    });

    setForm(previous => {
      const current = startFrom(previous);
      // The lead's income is filled in again below.
      let rows = current.rows.filter(row => !row.fromLead);
      if (!rows.length) rows = [makeRow(1)];
      // An edited row is still the lead's income, even with another source name (isLeadIncome).
      if (importedIncome && !rows.some(row =>
        row.type === 'Income' &&
        (row.isLeadIncome || row.source.trim().toLowerCase() === importedIncome.source.toLowerCase())
      )) {
        const emptyIncomeRow = rows.find(row =>
          row.type !== 'Expense' && !row.source.trim() && !row.amount.trim()
        );
        if (emptyIncomeRow) {
          rows = rows.map(row => row.id === emptyIncomeRow.id
            ? { ...row, type: 'Income', ...importedIncome, fromLead: true, isLeadIncome: true }
            : row);
        } else if (rows.length < MAX_FINANCIAL_ROWS) {
          rows = [...rows, {
            ...makeRow(Math.max(0, ...rows.map(row => row.id)) + 1, 'Income'),
            ...importedIncome,
            fromLead: true,
            isLeadIncome: true
          }];
        }
      }
      return { ...current, ...nextValues, rows };
    });
    // Show at once if a value taken from the lead is not allowed here.
    setErrors(findValueErrors({ ...startFrom(form), ...nextValues }));
    setAssessment(null);
    setLocalEstimate(null);
    setLeadStatusMessage('');
    setFormError('');
    setApiValidationErrors([]);
    setLeadPickerOpen(false);
  }

  function update(field, value) {
    // Changing the ID of a selected lead starts over, as its values belong to that lead only.
    const leavesLead = field === 'leadId' && Boolean(selectedLead);
    if (field === 'leadId') {
      setVerifiedLeadId('');
      setSelectedLead(null);
    }
    setForm(current => ({
      ...(leavesLead ? initialForm() : current),
      [field]: value,
      ...(field === 'leadId' ? { productName: '', applicantName: '' } : {})
    }));
    setErrors(current => ({
      ...(leavesLead ? {} : current),
      [field]: '',
      ...(field === 'productName' ? { securityValue: '' } : {})
    }));
    setAssessment(null);
    setLocalEstimate(null);
    setLeadStatusMessage('');
    setFormError('');
    setApiValidationErrors([]);
  }

  /** Checks one value when the user leaves it, so half-typed numbers are not flagged. */
  function checkValue(errorKey) {
    const message = findValueErrors(form)[errorKey];
    if (message) setErrors(current => ({ ...current, [errorKey]: message }));
  }

  function updateRow(id, field, value) {
    setForm(current => ({
      ...current,
      rows: current.rows.map(row => row.id === id ? { ...row, [field]: value, fromLead: false } : row)
    }));
    setErrors(current => {
      const sourceErrors = field === 'source' || field === 'type'
        ? Object.fromEntries(form.rows.map(row => [`row-${row.id}-source`, '']))
        : {};
      return {
        ...current,
        ...sourceErrors,
        [`row-${id}-source`]: '',
        [`row-${id}-amount`]: '',
        [`row-${id}-type`]: '',
        rows: '',
        income: ''
      };
    });
    setAssessment(null);
    setLocalEstimate(null);
    setLeadStatusMessage('');
    setFormError('');
    setApiValidationErrors([]);
  }

  function openCustomerEmail() {
    setEmailSendNotice('');
    setEmailComposerOpen(true);
  }

  function showEmailIntegrationNotice() {
    setEmailSendNotice('Email sending is not connected yet. No email was sent.');
  }

  function addRow() {
    setForm(current => {
      if (current.rows.length >= MAX_FINANCIAL_ROWS) return current;
      return {
        ...current,
        rows: [...current.rows, makeRow(Math.max(0, ...current.rows.map(row => row.id)) + 1)]
      };
    });
    setErrors(current => ({ ...current, rows: '' }));
    setAssessment(null);
    setLocalEstimate(null);
    setLeadStatusMessage('');
    setFormError('');
    setApiValidationErrors([]);
  }

  function removeRow(id) {
    setForm(current => ({
      ...current,
      rows: current.rows.filter(row => row.id !== id)
    }));
    setErrors(current => ({
      ...current,
      ...Object.fromEntries(form.rows.map(row => [`row-${row.id}-source`, ''])),
      [`row-${id}-source`]: '',
      [`row-${id}-amount`]: '',
      rows: '',
      income: ''
    }));
    setAssessment(null);
    setLocalEstimate(null);
    setLeadStatusMessage('');
    setFormError('');
    setApiValidationErrors([]);
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    if (
      !form.leadId.trim()
      || verifiedLeadId !== form.leadId.trim()
      || !selectedLead
      || getLeadId(selectedLead) !== form.leadId.trim()
      || !isVerifiedLead(selectedLead, leadStatusOptions)
    ) {
      setLeadVerificationWarning({
        leadId: form.leadId.trim(),
        status: activeSelectedLead ? getLeadStatus(activeSelectedLead, leadStatusOptions) : '',
        selectionRequired: !activeSelectedLead
      });
      return;
    }
    const validationErrors = validateAssessmentForm(form);
    if (Object.keys(validationErrors).length) {
      setErrors(validationErrors);
      setFormError('');
      setApiValidationErrors([]);
      return;
    }
    if (!(await confirmAction({
      title: 'Submit eligibility assessment',
      message: 'Submit this eligibility assessment for calculation?',
      confirmLabel: 'Submit',
    }))) return;

    const localAssessment = calculateAssessment(form);
    setErrors({});
    setAssessment(null);
    setLocalEstimate(localAssessment);
    setLeadStatusMessage('');
    setFormError('');
    setApiValidationErrors([]);
    setSaving(true);
    try {
      const apiResult = await assessLoanEligibility({
        leadId: form.leadId.trim(),
        applicantName: form.applicantName.trim(),
        productName: form.productName,
        requestedAmount: numberValue(form.requestedAmount),
        annualInterestRate: numberValue(form.annualInterestRate),
        tenureMonths: numberValue(form.tenureMonths),
        securityValue: numberValue(form.securityValue),
        existingMonthlyDebt: numberValue(form.existingMonthlyDebt) ?? 0,
        cibilScore: numberValue(form.cibilScore),
        calculated_metrics: {
          foir: localAssessment.foir,
          dti: localAssessment.dti,
          ltv: localAssessment.ltv,
          max_affordable_loan: localAssessment.eligibleAmount
        },
        rows: form.rows.map(row => ({
          type: row.type,
          source: row.source.trim(),
          amount: numberValue(row.amount)
        }))
      });

      const backendAssessment = normalizeAssessment(
          apiResult.result,
          apiResult.assessmentId,
          form
        );
      const assessmentResult = {
        ...combineAssessment(backendAssessment, localAssessment, form),
        generatedAt: new Date().toISOString()
      };
      setAssessment(assessmentResult);

      const nextLeadStatus = backendAssessment.isEligible
        ? 'Customer Approval Pending'
        : backendAssessment.isRejected ? 'Rejected' : '';
      if (nextLeadStatus) {
        try {
          let updatedLead = await updateRetailLead(form.leadId.trim(), { status: nextLeadStatus });
          if (!getLeadStatus(updatedLead, leadStatusOptions)) {
            updatedLead = await getRetailLead(form.leadId.trim());
          }

          const updatedStatus = getLeadStatus(updatedLead, leadStatusOptions);
          if (!updatedStatus || leadStatusToken(updatedStatus) !== leadStatusToken(nextLeadStatus)) {
            throw new Error(`The lead service did not confirm the ${nextLeadStatus} status.`);
          }

          setSelectedLead(current => current
            ? { ...current, ...updatedLead, status: nextLeadStatus, leadStatus: nextLeadStatus }
            : current);
          setLeadStatusMessage(`Lead status updated to ${nextLeadStatus}.`);
        } catch (error) {
          const statusError = error instanceof Error ? error.message : 'Unable to update the lead status.';
          setFormError(`Eligibility was assessed as ${assessmentResult.decision}, but the lead status could not be updated: ${statusError}`);
        }
      } else {
        setLeadStatusMessage('Eligibility is pending or requires review; the lead status was not changed.');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Please try again.';
      const validationErrors = toPageErrors(error?.validationErrors || {}, form.rows);
      const wasRejected = Object.keys(validationErrors).length > 0;
      setFormError(wasRejected ? errorMessage : `Eligibility could not be checked. ${errorMessage}`);
      setErrors(validationErrors);
      setApiValidationErrors(
        Object.entries(validationErrors)
          .filter(([field]) => !hasInlineError(field))
          .map(([field, message]) => ({ field, message }))
      );
      if (wasRejected) setLocalEstimate(null);
      setAssessment(null);
    } finally {
      setSaving(false);
    }
  }

  async function saveAndContinue() {
    if (
      !assessment?.isEligible
      || assessment.eligibleAmountSource !== 'backend'
      || !Number.isFinite(assessment.eligibleAmount)
      || saving
      || continuing
    ) return;

    setContinuing(true);
    setFormError('');
    try {
      const leadResponse = await getRetailLead(form.leadId.trim());
      const lead = leadResponse?.lead ?? leadResponse;
      if (!lead || typeof lead !== 'object' || getLeadId(lead) !== form.leadId.trim()) {
        throw new Error('The lead service did not return the selected lead.');
      }
      if (leadStatusToken(getLeadStatus(lead, leadStatusOptions)) !== leadStatusToken('Customer Approval Pending')) {
        throw new Error('The lead must be in Customer Approval Pending status before continuing.');
      }

      const fullName = form.applicantName.trim().split(/\s+/);
      const applicationId = `ELIG-${Date.now()}`;
      const application = {
        id: applicationId,
        customer: form.applicantName.trim(),
        customerName: form.applicantName.trim(),
        leadId: form.leadId.trim(),
        product: form.productName,
        productName: form.productName,
        amount: String(assessment.eligibleAmount),
        status: 'Draft',
        applicationDate: new Date().toISOString().slice(0, 10),
        eligibilityAssessment: {
          decision: assessment.decision,
          requestedAmount: numberValue(form.requestedAmount),
          eligibleAmount: assessment.eligibleAmount,
          interestRate: assessedRate(assessment, form),
          tenureMonths: numberValue(form.tenureMonths),
          emi: assessment.eligibleEmi,
          foir: assessment.foir,
          dti: assessment.dti,
          ltv: assessment.ltv,
          cibilScore: assessment.cibilScore
        },
        retailLoanForm: {
          firstName: fullName[0] || '',
          middleName: fullName.length > 2 ? fullName.slice(1, -1).join(' ') : '',
          lastName: fullName.length > 1 ? fullName[fullName.length - 1] : '',
          productName: form.productName,
          loanAmount: String(assessment.eligibleAmount),
          interestRate: String(assessedRate(assessment, form)),
          tenureMonths: String(numberValue(form.tenureMonths)),
          securityValue: securedProduct ? String(numberValue(form.securityValue)) : ''
        }
      };

      persistRetailLoanApplication(application);
      router.push(
        `/customer_management/customer_onboarding?leadId=${encodeURIComponent(form.leadId.trim())}`
      );
    } catch (error) {
      setFormError(error instanceof Error
        ? `Unable to continue to Customer Onboarding: ${error.message}`
        : 'Unable to continue to Customer Onboarding. The lead could not be loaded.');
    } finally {
      setContinuing(false);
    }
  }

  async function reset() {
    if (!(await confirmAction({
      title: 'Cancel eligibility assessment',
      message: 'Cancel this eligibility assessment? All entered details and results will be cleared.',
      confirmLabel: 'Clear the assessment',
      tone: 'danger',
    }))) return;
    setForm(initialForm());
    setVerifiedLeadId('');
    setLeadVerificationWarning(null);
    setSelectedLead(null);
    setErrors({});
    setAssessment(null);
    setLocalEstimate(null);
    setLeadStatusMessage('');
    setFormError('');
    setApiValidationErrors([]);
  }

  const totals = form.rows.reduce((result, row) => {
    const amount = numberValue(row.amount) || 0;
    if (row.type) result[row.type] += amount;
    return result;
  }, { Income: 0, Expense: 0 });
  const missing = missingDetails(form, Boolean(activeSelectedLead));
  const displayedLeads = normalizedLeadSearch
    ? leads
    : leads.filter(lead => isVerifiedLead(lead, leadStatusOptions));
  return (
    <AppShell title="Loan Eligibility">
      <style>{styles}</style>
      <div className="eligibility-page">
        <header className="eligibility-heading">
          <div className="eligibility-brand">
            <span className="eligibility-brand-icon" aria-hidden="true"><House size={34} /></span>
            <span className="eligibility-brand-divider" aria-hidden="true" />
            <div className="eligibility-heading-copy">
              <h1 className="eligibility-title">Loan Eligibility</h1>
              <p>Check your loan eligibility instantly</p>
            </div>
          </div>
          <output className={`eligibility-status ${
            !assessment
              ? 'pending'
              : assessment.isEligible
                ? 'checked'
                : /review|refer|pending|received/i.test(assessment.decision)
                  ? 'review'
                  : 'rejected'
          }`}>
            {!assessment ? <Clock3 size={16} aria-hidden="true" /> : assessment.isEligible ? <CircleCheck size={16} aria-hidden="true" /> : <AlertTriangle size={16} aria-hidden="true" />}
            {decision}
          </output>
        </header>

        <form onSubmit={submit} noValidate>
          <fieldset className="eligibility-form-fields" disabled={saving || continuing}>
            <div className="eligibility-layout">
              <div className="eligibility-main">
                <section className="form-panel">
                  <h2 className="section-title applicant-title">
                    <span className="section-title-icon"><UserRound size={19} aria-hidden="true" /></span>
                    Applicant Details
                  </h2>
                  <div className="eligibility-fields applicant-fields">
                    <label className="eligibility-field lead-id-field" htmlFor="eligibility-lead-id">
                      <span>Lead ID *</span>
                      <div className="lead-id-control">
                        <input
                          id="eligibility-lead-id"
                          value={form.leadId}
                          onClick={openLeadPicker}
                          onChange={event => update('leadId', event.target.value)}
                          required
                          aria-invalid={Boolean(errors.leadId)}
                          aria-describedby={errors.leadId ? 'eligibility-lead-id-error' : undefined}
                        />
                        <button
                          className="lead-search-button"
                          type="button"
                          onClick={openLeadPicker}
                          aria-label="Search leads"
                          title="Search leads"
                        >
                          <Search size={17} />
                        </button>
                      </div>
                      {errors.leadId && <small className="field-error" id="eligibility-lead-id-error">{errors.leadId}</small>}
                    </label>
                    <Field
                      label="Name of the applicant *"
                      value={form.applicantName}
                      error={errors.applicantName}
                      required
                      readOnly
                      placeholder={activeSelectedLead ? 'Name unavailable' : 'Select a verified lead'}
                      helpText="Taken from the selected lead."
                    />
                  </div>
                </section>

                <section className="form-panel">
                  <h2 className="section-title loan-title">
                    <span className="section-title-icon"><Banknote size={19} aria-hidden="true" /></span>
                    Loan Details
                  </h2>
                  <div className="eligibility-fields loan-fields">
                    <label className="eligibility-field" htmlFor="eligibility-product-name">
                      <span>Loan Product *</span>
                      <input
                        id="eligibility-product-name"
                        value={activeSelectedLead ? apiLoanProductName : ''}
                        placeholder={!activeSelectedLead ? 'Select a verified lead' : loanProductsLoaded ? 'Product name unavailable' : 'Loading product name…'}
                        readOnly
                        required
                        aria-readonly="true"
                        aria-invalid={Boolean(errors.productName)}
                        aria-describedby={errors.productName ? 'eligibility-product-name-error' : undefined}
                      />
                      {activeSelectedLead && !apiLoanProductName && (loanProductsError || loanProductLookupError) ? (
                        <small className="field-error" role="alert">
                          Product name could not be loaded: {loanProductsError || loanProductLookupError}
                        </small>
                      ) : null}
                      {errors.productName && (
                        <small className="field-error" id="eligibility-product-name-error">
                          {errors.productName}
                        </small>
                      )}
                    </label>
                    <Field
                      label="Loan Amount (₹) *"
                      value={form.requestedAmount}
                      onChange={value => update('requestedAmount', value)}
                      onBlur={() => checkValue('requestedAmount')}
                      error={errors.requestedAmount}
                      inputMode="decimal"
                      required
                      helpText={`${leadAmountNote}Minimum ₹1,000, in multiples of ₹1,000.`}
                    />
                    <Field
                      label="Interest Rate (%) *"
                      value={form.annualInterestRate}
                      onChange={value => update('annualInterestRate', value)}
                      onBlur={() => checkValue('annualInterestRate')}
                      error={errors.annualInterestRate}
                      inputMode="decimal"
                      required
                      readOnly={rateFromMaster}
                      helpText={describeApplicableRate(applicableRate) || undefined}
                    />
                    <Field
                      label="Tenure (months) *"
                      value={form.tenureMonths}
                      onChange={value => update('tenureMonths', value)}
                      onBlur={() => checkValue('tenureMonths')}
                      error={errors.tenureMonths}
                      inputMode="numeric"
                      required
                    />
                    <Field
                      label="Security Value (₹)"
                      value={form.securityValue}
                      onChange={value => update('securityValue', value)}
                      onBlur={() => checkValue('securityValue')}
                      error={errors.securityValue}
                      inputMode="decimal"
                      helpText="Enter the offered security value to calculate LTV."
                    />
                    <Field
                      label="Existing Monthly Debt (₹)"
                      value={form.existingMonthlyDebt}
                      onChange={value => update('existingMonthlyDebt', value)}
                      onBlur={() => checkValue('existingMonthlyDebt')}
                      error={errors.existingMonthlyDebt}
                      inputMode="decimal"
                      helpText="Current monthly EMIs on other loans."
                    />
                  </div>
                </section>

                <section className="form-panel income-panel">
                  <div className="panel-heading">
                    <h2 className="section-title income-title">
                      <span className="section-title-icon"><CircleDollarSign size={19} aria-hidden="true" /></span>
                      Income and Expenses
                    </h2>
                    <button
                      className="add-row"
                      type="button"
                      onClick={addRow}
                      disabled={form.rows.length >= MAX_FINANCIAL_ROWS}
                    >
                      <CirclePlus size={15} /> Add entry
                    </button>
                  </div>
                  <p className="table-help">
                    For each entry, select the type, then enter its source and monthly amount. At least one income entry is required.
                    <span className="row-count">
                      {form.rows.length >= MAX_FINANCIAL_ROWS
                        ? `Maximum ${MAX_FINANCIAL_ROWS} reached`
                        : `${form.rows.length}/${MAX_FINANCIAL_ROWS} entries`}
                    </span>
                  </p>
                  <div className="table-scroll">
                    <table className="eligibility-table income-table">
                      <thead>
                        <tr>
                          <th>Type *</th>
                          <th>Income / Expense Source *</th>
                          <th>Income Amount (₹) *</th>
                          <th>Expense Amount (₹) *</th>
                          <th aria-label="Actions" />
                        </tr>
                      </thead>
                      <tbody>
                        {form.rows.map(row => (
                          <tr key={row.id}>
                            <td>
                              <select
                                aria-label={`Type for row ${row.id}`}
                                value={row.type}
                                onChange={event => updateRow(row.id, 'type', event.target.value)}
                                required
                                aria-invalid={Boolean(errors[`row-${row.id}-type`])}
                                aria-describedby={errors[`row-${row.id}-type`] ? `row-${row.id}-type-error` : undefined}
                              >
                                <option value="" disabled>Select type</option>
                                <option value="Income">Income</option>
                                <option value="Expense">Expense</option>
                              </select>
                              {errors[`row-${row.id}-type`] && (
                                <small className="table-field-error" id={`row-${row.id}-type-error`}>
                                  {errors[`row-${row.id}-type`]}
                                </small>
                              )}
                            </td>
                            <td>
                              <input
                                id={`row-${row.id}-source`}
                                aria-label={`${row.type || 'Income or expense'} source for row ${row.id}`}
                                value={row.source}
                                onChange={event => updateRow(row.id, 'source', event.target.value)}
                                required
                                placeholder={row.type === 'Income' ? 'e.g. Salary' : row.type === 'Expense' ? 'e.g. Rent' : 'e.g. Salary or Rent'}
                                aria-invalid={Boolean(errors[`row-${row.id}-source`])}
                                aria-describedby={errors[`row-${row.id}-source`] ? `row-${row.id}-source-error` : undefined}
                              />
                              {errors[`row-${row.id}-source`] && (
                                <small className="table-field-error" id={`row-${row.id}-source-error`}>
                                  {errors[`row-${row.id}-source`]}
                                </small>
                              )}
                              {row.fromLead && <small className="row-origin">Filled in from the lead</small>}
                            </td>
                            {!row.type && (
                              <td className="amount-hint" colSpan="2">Select a type to enter the amount</td>
                            )}
                            {row.type && <td>
                              {row.type === 'Income' && (
                                <>
                                  <input
                                    id={`row-${row.id}-amount`}
                                    aria-label={`Income amount for row ${row.id}`}
                                    value={row.amount}
                                    onChange={event => updateRow(row.id, 'amount', event.target.value)}
                                    onBlur={() => checkValue(`row-${row.id}-amount`)}
                                    type="number"
                                    inputMode="decimal"
                                    step="any"
                                    min="0"
                                    required
                                    aria-invalid={Boolean(errors[`row-${row.id}-amount`])}
                                    aria-describedby={errors[`row-${row.id}-amount`] ? `row-${row.id}-amount-error` : undefined}
                                  />
                                  {errors[`row-${row.id}-amount`] && (
                                    <small className="table-field-error" id={`row-${row.id}-amount-error`}>
                                      {errors[`row-${row.id}-amount`]}
                                    </small>
                                  )}
                                </>
                              )}
                            </td>}
                            {row.type && <td>
                              {row.type === 'Expense' && (
                                <>
                                  <input
                                    id={`row-${row.id}-amount`}
                                    aria-label={`Expense amount for row ${row.id}`}
                                    value={row.amount}
                                    onChange={event => updateRow(row.id, 'amount', event.target.value)}
                                    onBlur={() => checkValue(`row-${row.id}-amount`)}
                                    type="number"
                                    inputMode="decimal"
                                    step="any"
                                    min="0"
                                    required
                                    aria-invalid={Boolean(errors[`row-${row.id}-amount`])}
                                    aria-describedby={errors[`row-${row.id}-amount`] ? `row-${row.id}-amount-error` : undefined}
                                  />
                                  {errors[`row-${row.id}-amount`] && (
                                    <small className="table-field-error" id={`row-${row.id}-amount-error`}>
                                      {errors[`row-${row.id}-amount`]}
                                    </small>
                                  )}
                                </>
                              )}
                            </td>}
                            <td>
                              <button
                                className="row-remove"
                                type="button"
                                aria-label={`Remove row ${row.id}`}
                                onClick={() => removeRow(row.id)}
                              >
                                <Trash2 size={15} />
                              </button>
                            </td>
                          </tr>
                        ))}
                        <tr className="total-row">
                          <td colSpan="2">Total</td>
                          <td>{money(totals.Income)}</td>
                          <td>{money(totals.Expense)}</td>
                          <td />
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  {errors.income && <small className="field-error" role="alert">{errors.income}</small>}
                  {errors.rows && <small className="field-error" role="alert">{errors.rows}</small>}
                </section>
              </div>

              <aside className="assessment-panel">
                <h2 className="visually-hidden">Assessment</h2>
                <div className={`eligibility-results ${displayedCalculation ? 'calculated' : 'pending'}`}>
                  <ResultField
                    icon={CircleCheck}
                    label={displayedCalculation?.eligibleAmountSource === 'frontend' || (!assessment && localEstimate)
                      ? 'Estimated eligible amount'
                      : 'Indicative eligible amount'}
                    value={displayedCalculation
                      ? Number.isFinite(displayedCalculation.eligibleAmount) ? money(displayedCalculation.eligibleAmount) : 'Not provided'
                      : 'Pending'}
                  />
                  <ResultField icon={Banknote} label="Interest" value={displayedCalculation ? `${assessedRate(assessment, form)}%` : '—'} />
                  <ResultField icon={CalendarDays} label="Tenure" value={displayedCalculation ? `${form.tenureMonths} mo` : '—'} />
                  <ResultField
                    icon={Tag}
                    label={displayedCalculation?.eligibleEmiSource === 'frontend' || (!assessment && localEstimate)
                      ? 'Estimated EMI'
                      : 'EMI'}
                    value={displayedCalculation
                      ? Number.isFinite(displayedCalculation.eligibleEmi) ? money(displayedCalculation.eligibleEmi) : 'Not provided'
                      : '—'}
                  />
                </div>
                <p className={`assessment-state ${displayedCalculation ? 'calculated' : ''}`} role="status">
                  {assessment
                    ? assessment.eligibleAmountSource === 'frontend'
                      || assessment.eligibleEmiSource === 'frontend'
                      || assessment.foirSource === 'frontend'
                      || assessment.dtiSource === 'frontend'
                      || (assessment.ltvSource === 'frontend' && Number.isFinite(assessment.ltv))
                      ? 'Decision received. Some of the figures below are estimates.'
                      : 'Assessment complete.'
                    : localEstimate
                      ? saving
                        ? 'Checking eligibility. The figures below are estimates until it finishes.'
                        : 'The eligibility check did not finish. The figures below are estimates only.'
                      : 'Results are pending assessment.'}
                </p>
                {localEstimate && (
                  <p className="assessment-estimate-note">
                    Estimates are for guidance only. The final decision follows the eligibility check and the bank&apos;s policy.
                  </p>
                )}

                <div className="table-scroll ratio-scroll">
                  <table className="eligibility-table ratio-table">
                    <thead>
                      <tr><th>Financial ratio</th><th>Result</th><th>Status</th></tr>
                    </thead>
                    <tbody>
                      <tr>
                        <th scope="row" title="Fixed Obligation to Income Ratio: existing monthly debt plus proposed EMI divided by monthly income after regular expenses.">
                          FOIR <span className="ratio-description">Debt + proposed EMI ÷ net income</span>
                        </th>
                        <td><span className="ratio-value">{displayedCalculation ? percent(displayedCalculation.foir) : 'Pending'}</span></td>
                        <td>{displayedCalculation ? <span className="ratio-status">{displayedCalculation.foirStatus || '—'}</span> : null}</td>
                      </tr>
                      <tr>
                        <th scope="row" title="Debt-to-Income Ratio: existing monthly debt plus proposed EMI divided by gross monthly income.">
                          DTI <span className="ratio-description">Debt + proposed EMI ÷ gross income</span>
                        </th>
                        <td><span className="ratio-value">{displayedCalculation ? percent(displayedCalculation.dti) : 'Pending'}</span></td>
                        <td>{displayedCalculation ? <span className="ratio-status">{displayedCalculation.dtiStatus || '—'}</span> : null}</td>
                      </tr>
                      <tr>
                        <th scope="row" title="Loan-to-Value Ratio: requested loan amount divided by the value of the security offered.">
                          LTV <span className="ratio-description">Requested loan ÷ security value</span>
                        </th>
                        <td><span className="ratio-value">{displayedCalculation ? percent(displayedCalculation.ltv) : 'Pending'}</span></td>
                        <td>{displayedCalculation ? <span className="ratio-status">{displayedCalculation.ltvStatus || '—'}</span> : null}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="cibil-score-entry">
                  <label className="eligibility-field" htmlFor="eligibility-cibil-score">
                    <span>CIBIL score *</span>
                    <input
                      id="eligibility-cibil-score"
                      className="score-input"
                      aria-label="CIBIL score"
                      value={form.cibilScore}
                      onChange={event => update('cibilScore', event.target.value)}
                      onBlur={() => checkValue('cibilScore')}
                      type="number"
                      inputMode="numeric"
                      step="any"
                      min="0"
                      max="900"
                      required
                      aria-invalid={Boolean(errors.cibilScore)}
                      aria-describedby={errors.cibilScore ? 'eligibility-cibil-score-error' : 'eligibility-cibil-score-help'}
                    />
                  </label>
                  <ShieldCheck className="cibil-score-icon" size={20} aria-hidden="true" />
                  {displayedCalculation ? <span className="cibil-score-status">{displayedCalculation.cibilStatus || '—'}</span> : null}
                </div>
                {errors.cibilScore ? (
                  <small className="field-error" id="eligibility-cibil-score-error">
                    {errors.cibilScore}
                  </small>
                ) : (
                  <small className="field-help" id="eligibility-cibil-score-help">
                    300 to 900. Enter 0 if there is no credit history (goes to manual review).
                  </small>
                )}

                {formError && <p className="form-error" role="alert">{formError}</p>}
                {apiValidationErrors.length > 0 && (
                  <ul className="form-error-list" role="alert">
                    {apiValidationErrors.map(({ field, message }) => (
                      <li key={`${field}-${message}`}>{message}</li>
                    ))}
                  </ul>
                )}

                <div className="eligibility-actions">
                  {missing.length > 0 && (
                    <p className="missing-details" id="eligibility-missing-details">
                      To check eligibility, complete: {missing.join(', ')}.
                    </p>
                  )}
                  <button
                    className="primary-button"
                    type="submit"
                    disabled={saving || missing.length > 0}
                    aria-describedby={missing.length > 0 ? 'eligibility-missing-details' : undefined}
                    data-no-confirm=""
                  >
                    {saving ? 'Checking eligibility…' : <><Search size={17} aria-hidden="true" /> Check eligibility <ArrowRight size={17} aria-hidden="true" /></>}
                  </button>
                  <button className="secondary-button" type="button" onClick={reset}>
                    Cancel
                  </button>
                  {assessment?.isEligible && assessment.eligibleAmountSource === 'backend' && Number.isFinite(assessment.eligibleAmount) && (
                    <button className="continue-button" type="button" onClick={saveAndContinue} disabled={continuing}>
                      {continuing ? 'Loading customer…' : 'Save & Continue'}
                    </button>
                  )}
                </div>
              </aside>
            </div>

            {assessment && (
              <div className={`assessment-result ${
                assessment.isEligible
                  ? 'eligible'
                  : /review|refer|pending|received/i.test(assessment.decision)
                    ? 'review'
                    : 'not-eligible'
              }`} role="status">
                <strong>{assessment.decision}</strong>
                {assessment.reasons.length > 0 && (
                  <ul>{assessment.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
                )}
                {assessment.validationMessages.length > 0 && (
                  <div>
                    <strong>Points to check</strong>
                    <ul>{assessment.validationMessages.map((message, index) => <li key={`${index}-${message}`}>{message}</li>)}</ul>
                  </div>
                )}
                {leadStatusMessage && <p className="assessment-note">{leadStatusMessage}</p>}
                {!assessment.reasons.length && (
                  <p className="assessment-note">
                    The eligibility result and rules are provided by the assessment service.
                  </p>
                )}
                {(assessment.isEligible || assessment.isRejected) && (
                  <div className="customer-email-action">
                    <div className="customer-email-recipient">
                      <Mail size={17} aria-hidden="true" />
                      <div>
                        <strong>Customer email</strong>
                        <span>{registeredLeadEmail || 'No registered email on this lead'}</span>
                      </div>
                    </div>
                    <button className="customer-email-preview-button" type="button" onClick={openCustomerEmail}>
                      Preview email
                    </button>
                  </div>
                )}
              </div>
            )}

            {assessment && selectedLead && (
              <CamReport
                lead={selectedLead}
                form={form}
                assessment={assessment}
                totals={totals}
                statusOptions={leadStatusOptions}
              />
            )}

          </fieldset>
        </form>

        {emailComposerOpen && customerEmailDraft && (
          <div
            className="customer-email-overlay"
            role="presentation"
            onMouseDown={event => {
              if (event.target === event.currentTarget) setEmailComposerOpen(false);
            }}
          >
            <section
              className="customer-email-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="customer-email-title"
              onKeyDown={event => {
                if (event.key === 'Escape') setEmailComposerOpen(false);
              }}
            >
              <header className="customer-email-header">
                <div>
                  <h2 id="customer-email-title">Customer email preview</h2>
                  <p>{assessment.isEligible ? 'Eligible outcome' : 'Not eligible outcome'} · Review the draft before sending</p>
                </div>
                <button
                  className="lead-picker-close"
                  type="button"
                  onClick={() => setEmailComposerOpen(false)}
                  aria-label="Close email preview"
                >
                  <X size={18} />
                </button>
              </header>
              <div className="customer-email-fields">
                <div className="customer-email-field">
                  <span>To</span>
                  <strong>{registeredLeadEmail || 'No registered email address found on this lead'}</strong>
                </div>
                <div className="customer-email-field">
                  <span>Subject</span>
                  <strong>{customerEmailDraft.subject}</strong>
                </div>
                <div className="customer-email-message">
                  <span>Message</span>
                  <pre>{customerEmailDraft.body}</pre>
                </div>
              </div>
              <p className="customer-email-integration-note">
                Frontend preview only. Email service integration is pending; this screen will not send an email.
              </p>
              {emailSendNotice && <p className="customer-email-send-notice" role="status">{emailSendNotice}</p>}
              <footer className="customer-email-footer">
                <button className="secondary-button" type="button" onClick={() => setEmailComposerOpen(false)}>
                  Close
                </button>
                <button
                  className="primary-button"
                  type="button"
                  onClick={showEmailIntegrationNotice}
                  disabled={!registeredLeadEmail}
                >
                  Send email
                </button>
              </footer>
            </section>
          </div>
        )}

        {leadPickerOpen && (
          <div
            className="lead-picker-overlay"
            role="presentation"
            onMouseDown={event => {
              if (event.target === event.currentTarget) setLeadPickerOpen(false);
            }}
          >
            <section
              className="lead-picker-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="lead-picker-title"
              onKeyDown={event => {
                if (event.key === 'Escape') setLeadPickerOpen(false);
              }}
            >
              <header className="lead-picker-header">
                <div>
                  <h2 id="lead-picker-title">Select a lead</h2>
                  <p>Verified leads are shown by default.</p>
                </div>
                <button
                  className="lead-picker-close"
                  type="button"
                  onClick={() => setLeadPickerOpen(false)}
                  aria-label="Close lead search"
                >
                  <X size={18} />
                </button>
              </header>
              <label className="lead-picker-search" htmlFor="lead-picker-search">
                <Search size={17} aria-hidden="true" />
                <input
                  id="lead-picker-search"
                  type="search"
                  value={leadSearch}
                  onChange={event => {
                    setLeadSearch(event.target.value);
                    setLeadPage(0);
                  }}
                  placeholder="Search by lead ID or applicant name"
                  autoComplete="off"
                  autoFocus
                />
              </label>
              {leadError && (
                <p className="lead-picker-error" role="alert">
                  {leadError}
                  <button
                    className="lead-picker-retry"
                    type="button"
                    onClick={() => setLeadRetryCount(current => current + 1)}
                  >
                    Retry
                  </button>
                </p>
              )}
              <div className="lead-picker-table-wrap">
                <table className="lead-picker-table">
                  <thead>
                    <tr>
                      <th scope="col">Lead ID</th>
                      <th scope="col">Applicant</th>
                      <th scope="col">Loan product</th>
                      <th scope="col">Loan amount (Rs.)</th>
                      <th scope="col">Backend status</th>
                      <th scope="col" aria-label="Action" />
                    </tr>
                  </thead>
                  <tbody>
                    {leadLoading ? (
                      <tr>
                        <td className="lead-picker-empty" colSpan="6">Loading leads...</td>
                      </tr>
                    ) : leadError ? (
                      <tr>
                        <td className="lead-picker-empty" colSpan="6">Leads could not be loaded.</td>
                      </tr>
                    ) : displayedLeads.length ? (
                      displayedLeads.map((lead, index) => {
                        const leadId = getLeadId(lead);
                        const leadStatus = getLeadStatus(lead, leadStatusOptions);
                        const isVerified = isVerifiedLead(lead, leadStatusOptions);
                        return (
                          <tr key={leadId || index}>
                            <td className="lead-picker-id">{leadId || '—'}</td>
                            <td>{getLeadName(lead) || '—'}</td>
                            <td>{getLeadProduct(lead, loanProducts) || getLeadProductLabel(lead, loanProducts) || '—'}</td>
                            <td>{leadValue(lead, 'loanAmount', 'loan_amount', 'requestedAmount', 'requested_amount', 'amount') || '—'}</td>
                            <td>
                              <span className={`lead-picker-status ${isVerified ? 'verified' : 'unverified'}`}>
                                {leadStatus || 'Unknown'}
                              </span>
                            </td>
                            <td data-label="Action">
                              {isVerified ? (
                                <button
                                  className="lead-picker-select"
                                  type="button"
                                  onClick={() => selectLead(lead)}
                                  disabled={!leadId}
                                >
                                  Select
                                </button>
                              ) : (
                                <span
                                  className="lead-picker-unavailable"
                                  title="Only leads with the Verified status can be checked for loan eligibility."
                                >
                                  Not available
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td className="lead-picker-empty" colSpan="6">
                          {normalizedLeadSearch
                            ? 'No leads match your search.'
                            : 'No verified leads are available. Search to view other statuses.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {(leadPage > 0 || leadHasNext || (leadTotalPages && leadTotalPages > 1)) && (
                <nav className="lead-picker-pagination" aria-label="Lead search pages">
                  <span>
                    Page {leadPage + 1}{leadTotalPages ? ` of ${leadTotalPages}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => setLeadPage(current => Math.max(0, current - 1))}
                    disabled={leadLoading || leadPage === 0}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => setLeadPage(current => current + 1)}
                    disabled={leadLoading || !leadHasNext}
                  >
                    Next
                  </button>
                </nav>
              )}
            </section>
          </div>
        )}

        {leadVerificationWarning && (
          <div
            className="lead-verification-overlay"
            role="presentation"
            onMouseDown={event => {
              if (event.target === event.currentTarget) setLeadVerificationWarning(null);
            }}
          >
            <section
              className="lead-verification-dialog"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="lead-verification-title"
              aria-describedby="lead-verification-description"
              onKeyDown={event => {
                if (event.key === 'Escape') {
                  event.stopPropagation();
                  setLeadVerificationWarning(null);
                }
              }}
            >
              <div className="lead-verification-icon" aria-hidden="true">
                <AlertTriangle size={21} />
              </div>
              <h2 id="lead-verification-title">Lead verification required</h2>
              <p id="lead-verification-description">
                {leadVerificationWarning.selectionRequired
                  ? 'Select a verified lead from the search list before checking loan eligibility.'
                  : `Lead ${leadVerificationWarning.leadId || ''} is currently ${leadVerificationWarning.status || 'not verified'}. Only leads with the Verified status can be checked for loan eligibility.`}
              </p>
              <div className="lead-verification-actions">
                <button
                  className="lead-verification-close"
                  type="button"
                  autoFocus
                  onClick={() => (leadPickerOpen ? setLeadVerificationWarning(null) : openLeadPicker())}
                >
                  {leadPickerOpen ? 'Back to leads' : 'Select a lead'}
                </button>
                <button
                  className="lead-verification-go"
                  type="button"
                  onClick={() => {
                    setLeadVerificationWarning(null);
                    setLeadPickerOpen(false);
                    router.push('/lead_management');
                  }}
                >
                  Go to Lead Management
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}

function Field({
  label,
  value,
  onChange,
  onBlur,
  error,
  inputMode,
  required = false,
  autoComplete = 'off',
  helpText,
  placeholder,
  readOnly = false
}) {
  const id = `eligibility-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const errorId = `${id}-error`;
  const describedBy = [
    helpText ? `${id}-help` : null,
    error ? errorId : null
  ].filter(Boolean).join(' ') || undefined;
  return (
    <label className="eligibility-field" htmlFor={id}>
      <span>{label}</span>
      <input
        id={id}
        value={value}
        onChange={event => onChange?.(event.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        type={inputMode ? 'number' : 'text'}
        inputMode={inputMode || 'text'}
        step={inputMode ? 'any' : undefined}
        required={required}
        readOnly={readOnly}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        autoComplete={autoComplete}
      />
      {helpText && <small className="field-help" id={`${id}-help`}>{helpText}</small>}
      {error && <small className="field-error" id={errorId}>{error}</small>}
    </label>
  );
}

function ResultField({ label, value, icon: Icon }) {
  return (
    <div className="result-field">
      {Icon ? <Icon className="result-field-icon" size={18} aria-hidden="true" /> : null}
      <span>{label}</span>
      <output>{value}</output>
    </div>
  );
}

const styles = `
.los-page-wrap:has(> .eligibility-page){display:flex;align-items:flex-start;justify-content:center;width:100%;max-width:none;margin:0 auto;box-sizing:border-box}
.eligibility-page{width:100%;max-width:1360px;min-width:0;margin:0 auto;padding:28px 32px 40px;border-radius:14px;background:#f5f8f7;color:#294244;font-family:"Google Sans",Arial,sans-serif}
.eligibility-heading{display:flex;min-height:30px;align-items:center;justify-content:space-between;gap:16px;margin:0 0 10px}
.eligibility-title{margin:0;color:#193f42;font-size:28px;font-weight:750;letter-spacing:-.03em}
.eligibility-status{display:block;max-width:190px;overflow:hidden;padding:5px 11px;border:1px solid #dfe5ec;border-radius:999px;background:#f8fafc;color:#607085;font-size:11px;text-overflow:ellipsis;white-space:nowrap}
.eligibility-status.checked{border-color:#cfe3da;background:#edf6f1;color:#2c6c56;font-weight:650}
.eligibility-status.pending{border-color:#d6dde4;background:#f4f7fa;color:#576675}
.eligibility-status.review{border-color:#e7d19c;background:#fff8e8;color:#805c12;font-weight:600}
.eligibility-status.rejected{border-color:#efc4c4;background:#fff3f3;color:#9a3434;font-weight:600}
.eligibility-form-fields{min-width:0;margin:0;padding:0;border:0}
.eligibility-layout{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:start}
.eligibility-main{display:grid;gap:14px;min-width:0}
.form-panel,.assessment-panel{min-width:0;padding:20px;border:1px solid #dfe9e6;border-radius:12px;background:#fff;box-shadow:0 5px 18px rgba(29,63,58,.045)}
.assessment-panel{position:static;top:auto}
.form-panel h2,.assessment-panel h2{margin:0;color:#23474c;font-size:17px;font-weight:750}
.form-panel h2{padding-bottom:11px;border-bottom:1px solid #edf1f5}
.eligibility-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px 18px;align-items:start}
.applicant-fields{grid-template-columns:minmax(150px,.62fr) minmax(0,1.38fr)}
.eligibility-field{display:grid;gap:6px;min-width:0;color:#4c6563;font-size:12px;font-weight:600;line-height:1.4}
.form-panel h2+.eligibility-fields{margin-top:14px}
.eligibility-field input,.eligibility-field select,.result-field input{width:100%;height:42px;min-width:0;padding:0 12px;border:1px solid #cbd9d7;border-radius:7px;background:#fff;color:#294244;font:14px var(--font-sans, "IBM Plex Sans", system-ui, sans-serif);transition:border-color .15s,box-shadow .15s}
.eligibility-field input:focus,.eligibility-field select:focus,.score-input:focus,.result-field input:focus{outline:3px solid rgba(23,126,122,.12);border-color:#568e88}
.eligibility-field input[readonly]{background:#f4f8f6;color:#315b54;font-weight:650}
.eligibility-field input[aria-invalid=true],.eligibility-field select[aria-invalid=true],.score-input[aria-invalid=true],.result-field input[aria-invalid=true]{border-color:#bd4d4d;background:#fffafa}
.field-help{color:#667d7b;font-size:11px;font-weight:400;line-height:1.45}
.lead-id-field{max-width:270px}
.lead-id-control{display:flex;align-items:center;gap:6px;min-width:0}
.lead-id-control input{flex:1;width:0}
.lead-search-button{display:grid;flex:0 0 38px;width:38px;height:38px;place-items:center;border:1px solid #cbd9d7;border-radius:7px;background:#f5f9f7;color:#26766d;cursor:pointer}
.lead-search-button:hover{border-color:#9bbdb5;background:#edf5f2;color:#176e67}
.lead-picker-overlay{position:fixed;inset:0;z-index:80;display:grid;place-items:center;padding:20px;background:#17283da6}
.lead-picker-dialog{display:flex;flex-direction:column;width:min(820px,100%);max-height:88vh;overflow:hidden;border:1px solid #dce3eb;border-radius:10px;background:#fff;box-shadow:0 24px 70px #0d262d40}
.lead-picker-header{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:17px 20px;border-bottom:1px solid #e5eaf0;background:#f8fafc}
.lead-picker-header h2{margin:0;color:#263c56;font-size:18px}
.lead-picker-header p{margin:4px 0 0;color:#718096;font-size:12px}
.lead-picker-close{display:grid;flex:0 0 34px;width:34px;height:34px;place-items:center;border:1px solid #dce3eb;border-radius:5px;background:#fff;color:#566b83;cursor:pointer}
.lead-picker-close:hover{background:#f1f4f8}
.lead-picker-search{display:flex;align-items:center;gap:9px;height:40px;margin:16px 18px 10px;padding:0 11px;border:1px solid #cbd4df;border-radius:6px;color:#718096}
.lead-picker-search:focus-within{border-color:#7892ad;box-shadow:0 0 0 3px #45678919}
.lead-picker-search input{width:100%;height:100%;border:0;outline:0;background:transparent;color:#263c56;font:12px Arial,sans-serif}
.lead-picker-table-wrap{flex:1;min-height:0;max-width:100%;margin:0 18px 18px;overflow:auto;border:1px solid #e1e6ed;border-radius:5px}
.lead-picker-table{width:100%;min-width:760px;border-collapse:collapse;table-layout:auto}
.lead-picker-table th,.lead-picker-table td{height:45px;padding:8px 11px;border-bottom:1px solid #edf0f4;text-align:left;color:#3d5067;font-size:12px}
.lead-picker-table th{position:sticky;top:0;background:#f4f6f9;color:#62748a;font-size:10px;font-weight:700;text-transform:uppercase}
.lead-picker-table tbody tr:hover{background:#f8fafc}
.lead-picker-table tbody tr:last-child td{border-bottom:0}
.lead-picker-id{color:#456789!important;font-weight:750}
.lead-picker-status{display:inline-flex;align-items:center;padding:4px 8px;border:1px solid;border-radius:999px;font-size:10px;font-weight:700;white-space:nowrap}
.lead-picker-status.verified{border-color:#c8d8e8;background:#edf3f9;color:#345a7e}
.lead-picker-status.unverified{border-color:#ead3a6;background:#fff8e9;color:#805d1b}
.lead-picker-select{min-height:30px;padding:0 11px;border:1px solid #456789;border-radius:5px;background:#456789;color:#fff;font-size:11px;font-weight:700;cursor:pointer}
.lead-picker-select:hover{background:#345574}
.lead-picker-select:disabled{opacity:.5;cursor:not-allowed}
.lead-picker-unavailable{color:#64748b;font-size:11px;font-weight:600;white-space:nowrap}
.lead-picker-empty{height:90px!important;text-align:center!important;color:#718284!important}
.lead-picker-error{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 18px 10px;padding:9px 11px;border:1px solid #e7cccc;border-radius:5px;background:#fff7f7;color:#a43838;font-size:12px}
.lead-picker-retry,.lead-picker-pagination button{min-height:30px;padding:0 10px;border:1px solid #cbd4df;border-radius:5px;background:#fff;color:#3d5067;font-size:11px;cursor:pointer}
.lead-picker-retry:hover,.lead-picker-pagination button:hover:not(:disabled){background:#f4f6f9}
.lead-picker-pagination{display:flex;align-items:center;justify-content:flex-end;gap:8px;margin:0 18px 14px;color:#718096;font-size:11px}
.lead-picker-pagination button:disabled{opacity:.5;cursor:not-allowed}
.lead-verification-overlay{position:fixed;inset:0;z-index:90;display:grid;place-items:center;padding:18px;background:#17283d70}
.lead-verification-dialog{width:min(440px,100%);padding:24px;border:1px solid #e1e6ed;border-radius:12px;background:#fff;box-shadow:0 24px 70px #0d262d40}
.lead-verification-icon{display:grid;width:42px;height:42px;place-items:center;border-radius:50%;background:#fff5df;color:#a66a08}
.lead-verification-dialog h2{margin:15px 0 7px;color:#263c56;font-size:18px}
.lead-verification-dialog p{margin:0;color:#5c6e83;font-size:13px;line-height:1.55}
.lead-verification-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:20px}
.lead-verification-actions button{min-height:36px;padding:0 12px;border:1px solid #cbd4df;border-radius:6px;background:#fff;color:#3d5067;font-size:12px;font-weight:600;cursor:pointer}
.lead-verification-actions .lead-verification-go{border-color:#456789;background:#456789;color:#fff}
.lead-verification-actions .lead-verification-go:hover{background:#345574}
.lead-verification-actions .lead-verification-close:hover{background:#f5f8f7}
.panel-heading{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:9px}
.table-help{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 10px;color:#6b7b8e;font-size:11px;line-height:1.45}
.row-count{flex:none;color:#647c96;font-size:10px;font-weight:700}
.add-row{display:inline-flex;min-height:34px;align-items:center;gap:6px;padding:5px 11px;border:1px solid #cbd5e0;border-radius:7px;background:#f8fafc;color:#425c78;font-size:12px;font-weight:600;cursor:pointer}
.add-row:hover{border-color:#829ab5;background:#f0f4f8}
.add-row:disabled{opacity:.5;cursor:not-allowed}
.table-scroll{overflow-x:auto;border-radius:6px}
.eligibility-table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:11px}
.eligibility-table th,.eligibility-table td{height:40px;padding:5px 6px;border-bottom:1px solid #e5e9ef;text-align:center;vertical-align:middle}
.eligibility-table thead th{position:sticky;top:0;z-index:1;height:32px;background:#f4f6f9;color:#61738a;font-size:10px;font-weight:600}
.eligibility-table tbody th{color:#414950}
.eligibility-table td input,.eligibility-table td select{width:100%;height:34px;min-width:0;padding:0 7px;border:1px solid #cfd8e2;border-radius:6px;background:#fff;color:#263548;font-size:12px}
.table-field-error{display:block;margin-top:3px;color:#a52e2e;font-size:9px;font-weight:400;text-align:left}
.income-table{min-width:600px}
.income-table th:first-child{width:12%}.income-table th:nth-child(2){width:24%}.income-table th:nth-child(3),.income-table th:nth-child(4){width:26%}.income-table th:last-child{width:12%}
.income-table tbody td:nth-child(2){text-align:left}
.income-table .total-row{height:28px;font-weight:600}
.total-row td{height:28px;border-bottom:0}
.row-remove{display:inline-grid;width:23px;height:25px;place-items:center;border:0;border-radius:5px;background:transparent;color:#a34a4a;cursor:pointer}
.row-remove:hover{background:#fff0f0}
.assessment-panel h2{margin-bottom:8px}
.eligibility-results{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:0 0 8px;padding:10px 12px;border:1px solid #e1e8ef;border-radius:10px;background:#fff;color:#263548;box-shadow:0 3px 12px #1a304708}
.eligibility-results.pending,.eligibility-results.calculated{background:#fff}
.result-field{display:grid;gap:2px;min-width:0;color:#64748b;font-size:10px;font-weight:600}
.result-field output,.result-field input{display:flex;align-items:center;justify-content:flex-start;min-width:0;height:22px;padding:0;border:0;border-radius:4px;background:transparent;color:#20364a;font:700 13px Arial,sans-serif;text-align:left;overflow-wrap:anywhere}
.eligibility-results .result-field:first-child{grid-column:auto;padding-bottom:0;border-bottom:0}
.eligibility-results .result-field:first-child output{justify-content:flex-start;font-size:13px}
.eligibility-results .result-field input{height:24px;padding:0 6px;border:1px solid #cbd5e1;background:#fff}
.ratio-scroll{margin-top:2px}
.ratio-table th:first-child{width:46%}.ratio-table th:nth-child(2){width:28%}.ratio-table th:last-child{width:26%}
.ratio-table thead th{height:24px}
.ratio-table th[scope=row]{color:#415670;text-align:left;font-weight:600}
.ratio-table td:last-child{color:#64748a;font-size:9px}
.ratio-description{display:block;margin-top:2px;color:#737b81;font-size:8px;font-weight:400;line-height:1.25}
.assessment-state{margin:0 0 6px;color:#718096;font-size:9px;line-height:1.3}
.assessment-state.calculated{color:#456789;font-weight:600}
.assessment-estimate-note{margin:0 0 8px;color:#737b81;font-size:9px;line-height:1.35}
.score-input{text-align:center}
.assessment-panel>.field-error{margin:2px 0 4px}
.eligibility-actions{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:10px}
.primary-button,.secondary-button,.continue-button{display:inline-flex;min-width:0;min-height:38px;align-items:center;justify-content:center;gap:6px;padding:6px 8px;border:1px solid #d2d5d7;border-radius:7px;background:#fff;color:#30383e;font-size:11px;font-weight:600;line-height:1.25;text-align:center;cursor:pointer}
.primary-button{border-color:#177E7A;background:#177E7A;color:#fff}
.primary-button:hover{border-color:#126965;background:#126965}
.continue-button{grid-column:1/-1;border-color:#177E7A;background:#177E7A;color:#fff}
.continue-button:hover{border-color:#126965;background:#126965}
.secondary-button:hover{border-color:#aeb5ba;background:#f7f8f8}
.primary-button:disabled{opacity:.65;cursor:wait}
.assessment-result{margin:10px 0;padding:12px 14px;border:1px solid #cbd9e7;border-radius:8px;background:#f1f5f9;color:#344f6d;font-size:13px;line-height:1.5}
.assessment-result.eligible{border-color:#cbd9e7;background:#f1f5f9;color:#344f6d}
.assessment-result.review{border-color:#e7d19c;background:#fff9ed;color:#79570f}
.assessment-result p{margin:6px 0 0}
.assessment-note{font-size:11px;font-weight:700;letter-spacing:.025em}
.assessment-result ul{margin:7px 0 0;padding-left:20px}
.assessment-result.not-eligible{border-color:#e3bcbc;background:#fff6f6;color:#8f3030}
.customer-email-action{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:12px;padding:10px 12px;border:1px solid #dce5f2;border-radius:10px;background:#fff}
.customer-email-recipient{display:flex;align-items:center;gap:9px;min-width:0;color:#4b4ac6}
.customer-email-recipient>div{display:grid;gap:2px;min-width:0}
.customer-email-recipient strong{color:#26375d;font-size:11px}
.customer-email-recipient span{overflow-wrap:anywhere;color:#65728c;font-size:10px}
.customer-email-preview-button{flex:none;min-height:32px;padding:0 11px;border:1px solid #4d55c9;border-radius:7px;background:#f4f4ff;color:#4144b8;font-size:10px;font-weight:700;cursor:pointer}
.customer-email-preview-button:hover{background:#e9eaff}
.customer-email-overlay{position:fixed;inset:0;z-index:110;display:grid;place-items:center;padding:18px;background:#17283da6}
.customer-email-dialog{display:flex;flex-direction:column;width:min(680px,100%);max-height:90vh;overflow:hidden;border:1px solid #dce3eb;border-radius:14px;background:#fff;box-shadow:0 24px 70px #0d262d40}
.customer-email-header{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:17px 20px;border-bottom:1px solid #e5eaf0;background:#f8f9ff}
.customer-email-header h2{margin:0;color:#26375d;font-size:17px}
.customer-email-header p{margin:4px 0 0;color:#69758f;font-size:11px}
.customer-email-fields{display:grid;gap:11px;min-height:0;padding:16px 20px;overflow:auto}
.customer-email-field{display:grid;gap:4px}
.customer-email-field span,.customer-email-message>span{color:#69758f;font-size:10px;font-weight:700;text-transform:uppercase}
.customer-email-field strong{padding:9px 10px;border:1px solid #e1e6f0;border-radius:7px;background:#fafbfe;color:#26364c;font-size:12px;font-weight:600;overflow-wrap:anywhere}
.customer-email-message{display:grid;gap:5px}
.customer-email-message pre{min-height:170px;margin:0;padding:12px;border:1px solid #e1e6f0;border-radius:7px;background:#fff;color:#334155;font:12px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;white-space:pre-wrap;overflow-wrap:anywhere}
.customer-email-integration-note{margin:0 20px;padding:10px 11px;border:1px solid #ead8a8;border-radius:7px;background:#fff9e9;color:#765713;font-size:10px;line-height:1.45}
.customer-email-send-notice{margin:10px 20px 0;padding:9px 11px;border:1px solid #d7dff0;border-radius:7px;background:#f3f6ff;color:#3e5180;font-size:11px}
.customer-email-footer{display:flex;justify-content:flex-end;gap:10px;padding:12px 20px;border-top:1px solid #e8ebf2}
.customer-email-footer .primary-button{min-height:36px;border-radius:7px;font-size:11px}
.customer-email-footer .primary-button:disabled{cursor:not-allowed}
.field-error{display:block;color:#a52e2e;font-size:10px;font-weight:400;line-height:1.4}
.form-error{margin:10px 0;padding:10px 12px;border:1px solid #e3bcbc;border-radius:7px;background:#fff6f6;color:#8f3030;font-size:12px}
.form-error-list{margin:0 0 10px;padding:10px 12px 10px 30px;border:1px solid #e3bcbc;border-radius:7px;background:#fff6f6;color:#8f3030;font-size:12px}
.cam-report-print{margin:14px 0 0;padding:0 22px 22px;border:1px solid #dfe5ec;border-radius:11px;background:#fff;box-shadow:0 3px 14px #1a30470a;color:#27364a;font-family:"Google Sans",Arial,sans-serif}
.cam-report-brandbar{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 -22px 28px;padding:12px 22px;background:#177E7A;color:#fff}
.cam-report-brandbar strong{font-size:11px;letter-spacing:.04em}
.cam-report-brandbar span{font-size:9px;letter-spacing:.03em}
.cam-report-header{position:relative;display:flex;align-items:flex-end;justify-content:center;gap:20px;padding-bottom:15px;text-align:center}
.cam-report-header>div:first-child{width:100%}
.cam-report-header h2{margin:0;color:#1f2f43;font-size:25px;letter-spacing:-.02em;text-transform:uppercase}
.cam-report-header p{margin:5px 0 0;color:#718096;font-size:11px}
.cam-report-generated{position:absolute;right:0;bottom:15px;display:grid;gap:4px;min-width:130px;text-align:right}
.cam-report-generated span,.cam-report-reference span{color:#718096;font-size:9px}
.cam-report-generated strong,.cam-report-reference strong{color:#334a64;font-size:11px;overflow-wrap:anywhere}
.cam-report-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:12px 0}
.cam-report-toolbar p{margin:0;color:#66788e;font-size:10px;line-height:1.4}
.cam-report-print-button{display:inline-flex;flex:0 0 auto;min-height:34px;align-items:center;justify-content:center;gap:7px;padding:0 11px;border:1px solid #177E7A;border-radius:6px;background:#177E7A;color:#fff;font-size:11px;font-weight:600;cursor:pointer}
.cam-report-print-button:hover{background:#126965}
.cam-report-reference{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0;margin-bottom:16px;border:1px solid #dce3eb;background:#f1f5f9}
.cam-report-reference>div{display:grid;grid-template-columns:minmax(90px,.8fr) minmax(0,1.5fr);align-items:center;gap:10px;min-width:0;padding:11px 12px;border-bottom:1px solid #dce3eb}
.cam-report-reference>div:nth-child(odd){border-right:1px solid #dce3eb}
.cam-report-reference>div:nth-last-child(-n+2){border-bottom:0}
.cam-report-section{margin-top:14px;break-inside:avoid}
.cam-report-section-heading{display:flex;align-items:center;gap:12px;margin-bottom:3px;padding-bottom:7px;border-bottom:1px solid #dce3eb}
.cam-report-section-heading>span{display:grid;width:24px;height:24px;flex:0 0 24px;place-items:center;border-radius:4px;background:#177E7A;color:#fff;font-size:10px;font-weight:700}
.cam-report-section-heading h3{margin:0;color:#1f334c;font-size:15px;font-weight:700}
.cam-report-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 20px;margin:0}
.cam-report-facts>div{display:grid;grid-template-columns:minmax(115px,.9fr) minmax(0,1.1fr);align-items:start;gap:10px;padding:8px 7px;border-bottom:1px solid #e1e6ec}
.cam-report-facts dt{color:#718096;font-size:10px}
.cam-report-facts dd{margin:0;color:#293746;font-size:11px;font-weight:700;overflow-wrap:anywhere}
.cam-report-table-wrap{margin-top:8px;overflow-x:auto}
.cam-report-table{width:100%;border-collapse:collapse;font-size:10px}
.cam-report-table th,.cam-report-table td{padding:7px 8px;border:1px solid #e2e7ed;text-align:left}
.cam-report-table th{background:#177E7A;color:#fff;font-size:9px;text-transform:uppercase}
.cam-report-table td:last-child{text-align:right}
.cam-report-notes{margin:8px 0;padding-left:19px;color:#43566d;font-size:10px;line-height:1.5}
.cam-report-empty{margin:8px 0;color:#718096;font-size:10px}
.cam-report-section h4{margin:12px 0 0;color:#52677f;font-size:10px}
.cam-report-recommendation{margin:11px 0 0;padding:10px 12px;border-left:3px solid #177E7A;background:#f1f5f9;color:#344f6d;font-size:10px;line-height:1.5}
.cam-report-disclaimer{margin-top:16px;padding:11px 13px;border:1px solid #e4e9ef;border-radius:6px;background:#f8fafc;color:#5a6c81}
.cam-report-disclaimer strong{color:#344b65;font-size:10px}
.cam-report-disclaimer p{margin:4px 0 0;font-size:9px;line-height:1.5}
@media(max-width:980px) and (min-width:761px){.eligibility-page{padding:20px}.form-panel,.assessment-panel{padding:18px}.eligibility-fields{gap:12px}}
@media(max-width:760px){.eligibility-layout{grid-template-columns:minmax(0,1fr)}.assessment-panel{position:static}.eligibility-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.eligibility-results{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:480px){.eligibility-page{padding:14px;border-radius:0}.eligibility-layout{grid-template-columns:minmax(0,1fr)}.eligibility-heading{margin-bottom:10px}.eligibility-title{font-size:20px}.form-panel,.assessment-panel{padding:12px}.eligibility-fields,.applicant-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.lead-id-field{max-width:none}.table-help{align-items:flex-start;flex-direction:column;gap:4px}.lead-picker-overlay{padding:10px}.lead-picker-header{padding:14px}.lead-picker-table-wrap{margin:0 12px 12px}.lead-picker-search{margin:12px 12px 8px}}
@media(max-width:360px){.eligibility-fields,.applicant-fields{grid-template-columns:1fr}}
@media(max-width:840px){
  .lead-picker-dialog{max-height:92dvh}
  .lead-picker-table-wrap{margin:0 12px 12px;overflow:auto;border:0}
  .lead-picker-table,.lead-picker-table thead,.lead-picker-table tbody,.lead-picker-table tbody tr,.lead-picker-table tbody td{display:block}
  .lead-picker-table{min-width:0}
  .lead-picker-table thead{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}
  .lead-picker-table tbody{display:grid;gap:10px}
  .lead-picker-table tbody tr:not(:has(.lead-picker-empty)){padding:10px 13px;border:1px solid #e1e8ef;border-radius:9px;background:#fff}
  .lead-picker-table tbody tr:not(:has(.lead-picker-empty)):hover{background:#f8fafc}
  .lead-picker-table tbody td{display:grid;grid-template-columns:minmax(100px,.42fr) minmax(0,1fr);align-items:start;gap:10px;height:auto;padding:6px 0;border:0;white-space:normal;overflow-wrap:anywhere}
  .lead-picker-table tbody td:before{content:attr(data-label);color:#718096;font-size:10px;font-weight:700}
  .lead-picker-table tbody td[data-label="Lead ID"]{color:#345a7e;font-weight:750}
  .lead-picker-table tbody td[data-label="Action"]{grid-template-columns:1fr;justify-items:end;padding-top:9px;border-top:1px solid #edf0f4}
  .lead-picker-table tbody td[data-label="Action"]:before{display:none}
  .lead-picker-table tbody td.lead-picker-empty{display:block!important;height:auto!important;padding:25px 12px;text-align:center}
}
@media(max-width:560px){.cam-report-print{padding:0 14px 14px}.cam-report-brandbar{align-items:flex-start;flex-direction:column;margin:0 -14px 20px;padding:10px 14px}.cam-report-header{align-items:center;flex-direction:column}.cam-report-header h2{font-size:20px}.cam-report-generated{position:static;text-align:center}.cam-report-toolbar{align-items:flex-start;flex-direction:column}.cam-report-reference{grid-template-columns:minmax(0,1fr)}.cam-report-reference>div{border-right:0!important;border-bottom:1px solid #dce3eb!important}.cam-report-reference>div:last-child{border-bottom:0!important}.cam-report-facts{grid-template-columns:minmax(0,1fr)}}

.eligibility-page{position:relative;box-sizing:border-box;width:100%;max-width:none;min-width:0;min-height:calc(100vh - 108px);padding:16px 20px 28px;border-radius:0;background:radial-gradient(760px 360px at 56% -8%,rgba(190,231,255,.42),transparent 72%),linear-gradient(135deg,#f3f5ff 0%,#f8fbff 52%,#eff4ff 100%);color:#182750}
.los-page-wrap:has(> .eligibility-page){box-sizing:border-box;min-width:0;padding:16px 20px 24px}
.los-page-wrap .eligibility-page{box-sizing:border-box;width:100%;max-width:none;min-width:0}
.eligibility-heading{min-height:62px;margin-bottom:12px}
.eligibility-brand{display:flex;align-items:center;gap:16px;min-width:0}
.eligibility-brand-icon{display:grid;width:54px;height:54px;flex:0 0 54px;place-items:center;border-radius:15px;background:linear-gradient(145deg,#eee9ff,#dceaff);color:#6652d7}
.eligibility-brand-divider{width:1px;height:42px;background:#8795cf}
.eligibility-heading-copy{display:grid;gap:1px}
.eligibility-title{color:#111c4d;font-size:25px;font-weight:800;letter-spacing:-.035em}
.eligibility-heading-copy p{margin:0;color:#475988;font-size:13px;font-weight:600}
.eligibility-status{display:inline-flex;max-width:min(360px,42%);align-items:center;gap:8px;padding:10px 15px;border:1px solid #ffe2cc;border-radius:999px;background:#fff0e4;color:#a33f0b;font-size:12px;font-weight:750}
.eligibility-status.pending{border-color:#dbe4ff;background:#edf1ff;color:#4554ac}
.eligibility-status.checked{border-color:#c7efde;background:#e8fbf2;color:#178459}
.eligibility-status.review{border-color:#dbe4ff;background:#edf1ff;color:#4554ac}
.assessment-result.review{border-color:#dbe4ff;background:#edf1ff;color:#344a8f}
.eligibility-status.rejected{border-color:#f2c8ce;background:#fff0f2;color:#b43e50}
.eligibility-layout{width:100%;min-width:0;grid-template-columns:minmax(0,3fr) minmax(330px,1fr);gap:14px;align-items:stretch}
.eligibility-main{gap:14px}
.form-panel,.assessment-panel{padding:14px;border:1px solid #e6e9f8;border-radius:15px;background:rgba(255,255,255,.96);box-shadow:0 6px 18px rgba(67,83,151,.08)}
.form-panel h2.section-title{display:flex;width:max-content;max-width:100%;align-items:center;gap:8px;margin:0 0 10px;padding:4px 13px 4px 4px;border:0;border-radius:999px;background:#edf1ff;color:#25345d;font-size:14px;font-weight:800;line-height:1.2}
.section-title-icon{display:grid;width:28px;height:28px;flex:0 0 28px;place-items:center;border-radius:50%;background:linear-gradient(145deg,#7197e5,#6256cf);color:#fff}
.applicant-title,.loan-title,.income-title{background:#edf1ff!important}
.applicant-title .section-title-icon,.loan-title .section-title-icon,.income-title .section-title-icon{background:linear-gradient(145deg,#7197e5,#6256cf)}
.form-panel h2.section-title+.eligibility-fields{margin-top:0}
.applicant-fields{grid-template-columns:minmax(0,.64fr) minmax(0,1.36fr)}
.lead-id-field{max-width:none}
.eligibility-field{color:#58658d;font-size:11px;font-weight:650}
.eligibility-field input,.eligibility-field select,.result-field input{height:38px;border:1px solid #d9deef;border-radius:8px;background:#f5f6fc;color:#18284b;font-size:12px}
.eligibility-field input::placeholder{color:#8994b3}
.eligibility-field input:focus,.eligibility-field select:focus,.score-input:focus,.result-field input:focus{outline:3px solid rgba(98,89,221,.12);border-color:#8b87e5}
.eligibility-field input[readonly]{background:#f1f3fb;color:#17254d}
.lead-search-button{width:34px;height:34px;border-color:#d6dcef;border-radius:8px;background:#f6f7fd;color:#4540a5}
.panel-heading{margin-bottom:4px}
.panel-heading .section-title{margin:0}
.add-row{min-height:34px;padding:4px 11px;border-color:#d8e1ff;border-radius:999px;background:#f0f3ff;color:#475caa;font-size:11px;font-weight:750}
.add-row:hover{border-color:#b9c9f8;background:#e6ecff}
.table-help{margin:4px 0 6px;color:#475569;font-size:12px}
.row-count{color:#475569;font-size:12px}
.row-origin{display:block;margin-top:2px;color:#2c6c56;font-size:11px;text-align:left}
.eligibility-table td.amount-hint{color:#475569;font-size:12px}
.missing-details{margin:0 0 4px;color:#475569;font-size:12px;line-height:1.4}
.table-scroll{border-radius:10px}
.income-table{min-width:0}
.eligibility-table{font-size:11px}
.eligibility-table thead th{height:29px;background:transparent;color:#59668b;font-size:11px;font-weight:700}
.eligibility-table th,.eligibility-table td{height:42px;padding:4px 6px;border-color:#edf0f7}
.income-table th:first-child{width:16%}
.income-table th:nth-child(2){width:27%}
.income-table th:nth-child(3),.income-table th:nth-child(4){width:27%}
.income-table th:last-child{width:44px}
.income-table td input,.income-table td select{height:36px;padding:0 8px;border-color:#d9deef;border-radius:8px;background:#f5f6fc;color:#18284b;font-size:11px}
.income-table tbody td:nth-child(2){text-align:left}
.income-table .total-row td{height:38px;border:0;background:#edf1ff;color:#344887;font-size:12px;font-weight:800}
.income-table .total-row td:first-child{padding-left:15px;border-radius:9px 0 0 9px;text-align:left}
.income-table .total-row td:last-child{border-radius:0 9px 9px 0}
.row-remove{width:34px;height:34px;border-radius:9px;background:#fff0f1;color:#db5360}
.row-remove:hover{background:#ffe0e4}
.assessment-panel{position:static;display:flex;min-width:0;height:100%;flex-direction:column;padding:14px;border-color:#e5e6f7;border-radius:17px;background:linear-gradient(160deg,#fff 0%,#fbfbff 100%);box-shadow:0 8px 22px rgba(75,77,166,.12)}
.visually-hidden{position:absolute!important;width:1px!important;height:1px!important;margin:-1px!important;padding:0!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important}
.eligibility-results{grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;margin:0 0 10px;padding:0;border:0;border-radius:0;background:transparent;box-shadow:none}
.eligibility-results.pending,.eligibility-results.calculated{background:transparent}
.result-field{justify-items:center;gap:4px;padding:11px 6px;border:1px solid #edf0f8;border-radius:13px;background:#f2f4fb;color:#59658d;font-size:10px;text-align:center}
.result-field-icon{color:#287994}
.result-field output,.result-field input{justify-content:center;height:auto;min-height:20px;border:0;background:transparent;color:#17254d;font-size:15px;font-weight:800;text-align:center}
.eligibility-results .result-field:first-child{position:relative;grid-column:1/-1;grid-template-columns:40px minmax(0,1fr);grid-template-rows:auto auto;justify-items:start;gap:1px 10px;margin-bottom:1px;padding:8px 0 13px;border:0;border-bottom:1px solid #edf0f8;border-radius:0;background:transparent;text-align:left}
.eligibility-results .result-field:first-child .result-field-icon{grid-column:1;grid-row:1/3;width:38px;height:38px;padding:8px;border-radius:50%;background:#35c983;color:#fff}
.eligibility-results .result-field:first-child span{grid-column:2;grid-row:1;align-self:end;color:#243456;font-size:13px;font-weight:750;text-align:left}
.eligibility-results .result-field:first-child output{grid-column:2;grid-row:2;align-self:start;color:#123e48;font-size:29px;font-style:italic;font-weight:850;text-align:left}
.result-field:not(:first-child) .result-field-icon{width:20px;height:20px;margin-bottom:2px}
.result-field:not(:first-child) span{color:#58648a;font-size:10px}
.result-field:not(:first-child) output{color:#263766;font-size:15px}
.assessment-state{margin:0 0 7px;color:#7983a1;font-size:9px;line-height:1.4}
.assessment-state.calculated{color:#51689c}
.assessment-estimate-note{margin:0 0 8px;color:#727d98;font-size:9px;line-height:1.4}
.ratio-scroll{margin-top:0;overflow:visible}
.ratio-table{table-layout:fixed}
.ratio-table thead{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.ratio-table th:first-child{width:62%}
.ratio-table th:nth-child(2){width:19%}
.ratio-table th:last-child{width:19%}
.ratio-table tbody tr{border-bottom:1px solid #edf0f8}
.ratio-table th,.ratio-table td{height:42px;padding:4px 2px;border:0}
.ratio-table th[scope=row]{color:#1e2d4d;font-size:12px;font-weight:750;text-align:left}
.ratio-description{margin-top:1px;color:#687493;font-size:9px;line-height:1.25}
.ratio-table td:nth-child(2){color:#4d3bd0;font-size:10px;font-weight:750;text-align:right}
.ratio-table td:nth-child(3){color:#4d3bd0;font-size:10px;font-weight:750;text-align:right}
.ratio-value,.ratio-status{display:inline-flex;min-height:28px;align-items:center;justify-content:center;padding:0 12px;border-radius:999px;background:#f0edff;color:#4d3bd0;font-size:10px;font-weight:750;white-space:nowrap}
.ratio-status{background:#e8f7ef;color:#248258}
.cibil-score-entry{display:grid;grid-template-columns:minmax(0,1fr) 40px auto;align-items:end;gap:8px;margin-top:8px}
.cibil-score-entry .eligibility-field{gap:5px}
.cibil-score-entry .eligibility-field input{height:38px;background:#fff}
.cibil-score-icon{box-sizing:border-box;width:40px;height:40px;padding:9px;border-radius:10px;background:#e3f6f1;color:#30ad8a}
.cibil-score-status{max-width:100px;padding-bottom:12px;color:#53658d;font-size:10px;font-weight:700}
.assessment-panel>.field-error{margin:3px 0 0}
.eligibility-actions{grid-template-columns:minmax(0,1fr);gap:5px;margin-top:auto;padding-top:12px}
.primary-button{min-height:52px;border:0;border-radius:13px;background:linear-gradient(105deg,#24bfbe 0%,#3e7ae4 57%,#673bd6 100%);box-shadow:0 7px 16px rgba(74,101,215,.18);font-size:14px;font-weight:750}
.primary-button:hover{border:0;background:linear-gradient(105deg,#19aaa9 0%,#356cce 57%,#5931c2 100%)}
.primary-button svg:first-child{margin-right:2px}
.primary-button:disabled{opacity:.68}
.secondary-button{min-height:34px;border:0;background:transparent;color:#4c37d3;font-size:13px;font-weight:750}
.secondary-button:hover{border:0;background:#f2f0ff;color:#3522b5}
.continue-button{min-height:44px;border-radius:10px;background:#177e7a;font-size:12px}
.continue-button:hover{background:#126965}
.assessment-result{border-color:#d8e4f4;border-radius:12px;background:#f4f7ff;color:#293d68}
.eligibility-page{min-height:0;padding:12px 16px 18px;background:#f9fbfd;color:#243247;font-family:"Google Sans",Arial,sans-serif}
.eligibility-page button,.eligibility-page input,.eligibility-page select{font-family:inherit}
.eligibility-heading{min-height:46px;margin-bottom:8px}
.eligibility-brand{gap:11px}
.eligibility-brand-icon{width:42px;height:42px;flex-basis:42px;border-radius:12px}
.eligibility-brand-divider{height:32px;background:#d7deea}
.eligibility-title{font-size:21px;font-weight:700;letter-spacing:-.02em;color:#22324a}
.eligibility-heading-copy p{font-size:12px;font-weight:400;color:#475569}
.eligibility-status{padding:7px 11px;font-size:12px;font-weight:650}
.eligibility-layout{gap:10px}
.eligibility-main{gap:10px}
.form-panel,.assessment-panel{padding:11px;border-color:#e8edf3;border-radius:11px;background:#fff;box-shadow:0 2px 8px rgba(31,49,71,.035)}
.form-panel h2.section-title{gap:7px;margin-bottom:7px;padding:3px 10px 3px 3px;background:#f2f6fb;color:#334155;font-size:12px;font-weight:650}
.section-title-icon{width:24px;height:24px;flex-basis:24px;background:#e8eff8;color:#60758f}
.applicant-title,.loan-title,.income-title{background:#f2f6fb!important}
.applicant-title .section-title-icon,.loan-title .section-title-icon,.income-title .section-title-icon{background:#e8eff8;color:#60758f}
.eligibility-fields{gap:10px 12px}
.eligibility-field{gap:4px;color:#334155;font-size:12px;font-weight:550;line-height:1.3}
.field-help{color:#475569;font-size:11px}
.field-error,.table-field-error{font-size:11px}
.eligibility-field input,.eligibility-field select,.result-field input{height:34px;padding:0 9px;border-color:#dce4ec;border-radius:6px;background:#fff;color:#26364b;font-size:12px}
.eligibility-field input[readonly]{background:#f8fafc;color:#344256}
.panel-heading{margin-bottom:2px}
.add-row{min-height:30px}
.eligibility-table th,.eligibility-table td{height:36px;padding:3px 5px}
.income-table td input,.income-table td select{height:31px;border-color:#dce4ec;border-radius:6px;background:#fff;font-size:12px}
.income-table td select{padding-right:26px;appearance:none;background:#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23334155' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") no-repeat right 10px center}
.income-table .total-row td{height:32px;background:#f2f6fb;color:#334155;font-size:12px}
.eligibility-table thead th{color:#334155;font-size:12px;text-transform:none;letter-spacing:normal}
.assessment-panel{border-color:#e8edf3;background:#fff}
.eligibility-results{gap:7px;margin-bottom:7px}
.result-field{padding:8px 5px;border-color:#edf1f5;border-radius:9px;background:#f8fafc}
.eligibility-results .result-field:first-child{padding:6px 0 9px}
.eligibility-results .result-field:first-child .result-field-icon{width:32px;height:32px;padding:7px;background:#e8f4ef;color:#43836a}
.eligibility-results .result-field:first-child span{font-size:11px}
.eligibility-results .result-field:first-child output{font-size:24px}
.assessment-state,.assessment-estimate-note{color:#475569;font-size:12px}
.result-field:not(:first-child) span{color:#475569;font-size:11px}
.ratio-table th,.ratio-table td{height:36px}
.ratio-table th[scope=row]{font-size:12px;text-transform:none;letter-spacing:normal}
.ratio-description{margin-top:2px;color:#475569;font-size:11px;line-height:1.35}
.ratio-value,.ratio-status{min-height:24px;padding:0 9px;font-size:11px}
.cibil-score-entry{gap:6px;margin-top:6px}
.cibil-score-entry .eligibility-field input{height:34px}
.cibil-score-icon{width:34px;height:34px;padding:7px}
.cibil-score-status{padding-bottom:10px;color:#334155;font-size:11px}
.eligibility-actions{padding-top:8px}
.primary-button{min-height:42px;border-radius:9px;font-size:12px}
.primary-button:disabled{opacity:.55;cursor:not-allowed}
.secondary-button{min-height:30px;font-size:12px}
@media(max-width:1100px){.eligibility-layout{grid-template-columns:minmax(0,2fr) minmax(310px,1fr)}}
@media(max-width:920px){.eligibility-layout{grid-template-columns:minmax(0,1fr)}.assessment-panel{position:static;height:auto}.eligibility-page{max-width:none}}
@media(max-width:760px){.los-page-wrap:has(> .eligibility-page){padding:10px 10px 14px}.eligibility-page{min-height:0;padding:10px}.eligibility-layout{grid-template-columns:minmax(0,1fr)}.assessment-panel{height:auto}.eligibility-brand{gap:9px}.eligibility-brand-icon{width:38px;height:38px;flex-basis:38px}.eligibility-title{font-size:19px}.eligibility-status{max-width:44%;padding:6px 9px;font-size:11px}.form-panel,.assessment-panel{padding:10px}.eligibility-fields,.applicant-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.income-table{min-width:620px}.table-scroll{overflow-x:auto}}
@media(max-width:480px){.eligibility-heading{align-items:flex-start;flex-wrap:wrap}.eligibility-status{max-width:none}.eligibility-fields,.applicant-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.eligibility-results{grid-template-columns:repeat(3,minmax(0,1fr))}.assessment-panel{padding:10px}}
@media(max-width:360px){.eligibility-fields,.applicant-fields{grid-template-columns:minmax(0,1fr)}}
@media(max-width:560px){.customer-email-action{align-items:stretch;flex-direction:column}.customer-email-preview-button{align-self:flex-start}.customer-email-overlay{padding:10px}.customer-email-dialog{max-height:92dvh}.customer-email-header,.customer-email-fields{padding-right:14px;padding-left:14px}.customer-email-integration-note,.customer-email-send-notice{margin-right:14px;margin-left:14px}.customer-email-footer{padding-right:14px;padding-left:14px}}
.los-page-wrap:has(> .eligibility-page){width:100%;max-width:none;overflow-x:hidden}
.eligibility-page,.eligibility-form-fields,.eligibility-layout,.eligibility-main,.form-panel,.assessment-panel{min-width:0}
.eligibility-page{max-width:100%;overflow-x:hidden}
.ratio-scroll{width:100%;max-width:100%;min-width:0;overflow:hidden}
.ratio-table{width:100%;max-width:100%;min-width:0;table-layout:fixed}
.ratio-table th:first-child,.ratio-table tbody th:first-child{width:48%}
.ratio-table thead th:nth-child(2),.ratio-table tbody td:nth-child(2){width:26%}
.ratio-table thead th:last-child,.ratio-table tbody td:last-child{width:26%}
.ratio-table th[scope=row],.ratio-table td{min-width:0;overflow-wrap:anywhere}
.ratio-table td:nth-child(2),.ratio-table td:nth-child(3){text-align:center}
.ratio-value,.ratio-status{max-width:100%;padding:0 6px;white-space:normal;overflow-wrap:anywhere;line-height:1.2}
@page{size:A4 portrait;margin:14mm}
@media print{
  body *{visibility:hidden!important}
  .cam-report-print,.cam-report-print *{visibility:visible!important}
  .cam-report-print{position:absolute!important;top:0!important;left:0!important;width:100%!important;max-width:none!important;margin:0!important;padding:0!important;border:0!important;border-radius:0!important;box-shadow:none!important;background:#fff!important;color:#111!important}
  .cam-report-brandbar,.cam-report-section-heading>span,.cam-report-table th{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .cam-report-toolbar{display:none!important}
  .cam-report-section,.cam-report-table tr{break-inside:avoid}
  .cam-report-table-wrap{overflow:visible}
}
`;
