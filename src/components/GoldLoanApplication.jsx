'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from '../lib/navigation';
import { Banknote, BarChart3, CheckCircle2, FilePlus2, ArrowLeft, ArrowRight, Check, ClipboardList, Landmark, Plus, ShieldCheck, Trash2, Eye, Pencil, UserRound, UsersRound, WalletCards, X } from 'lucide-react';
import AppShell from './AppShell';
import Card from './Card';
import PageHeader from './PageHeader';
import LeadDatePicker from './LeadDatePicker';
import { getLoanProducts } from '../services/loanProducts';
import { getLookupTypes } from '../services/lookups';
import { getBankBranches } from '../services/bank_branch';
import { confirmAction } from '../lib/confirm';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});
const normalizeLookupName = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function withCurrentLookupValue(options, currentValue) {
  const value = String(currentValue ?? '');
  return value && !options.some((option) => option.value === value)
    ? [{ value, label: value }, ...options]
    : options;
}

export const GOLD_LOAN_STORAGE_KEY = 'los.goldLoanApplications';

const getCurrentDateString = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

function calculateDaysPastDue(lastTransactionDate, todayDate) {
  if (!isValidDate(lastTransactionDate) || !isValidDate(todayDate)) return '';
  const lastTransactionTime = new Date(`${lastTransactionDate}T00:00:00Z`).getTime();
  const todayTime = new Date(`${todayDate}T00:00:00Z`).getTime();
  return Math.max(0, Math.floor((todayTime - lastTransactionTime) / 86400000));
}

const GOLD_FORM_LOOKUPS = {
  title: { label: 'Title', aliases: ['title', 'salutation'], optional: true },
  modeOfOperation: { label: 'Mode of Operation', aliases: ['modeofoperation'], optional: true },
  relation: { label: 'Nominee Relation', aliases: ['relation', 'relationship'], optional: true },
  freezeType: { label: 'Freeze Type', aliases: ['freezetype'], optional: true },
  statementFrequency: { label: 'Statement Frequency', aliases: ['statementfrequency'], optional: true },
  baseCurrency: { label: 'Base Currency', aliases: ['basecurrency', 'currency'], optional: true },
  assetClassification: { label: 'Asset Classification', aliases: ['assetclassification'], optional: true },
  instalmentCycle: { label: 'Instalment Cycle', aliases: ['instalmentcycle', 'installmentcycle'], optional: true },
  termCode: { label: 'Term Code', aliases: ['termcode'], optional: true },
  borrowerCategory: { label: 'Borrower Category', aliases: ['borrowercategory'], optional: true },
  weakerCategory: { label: 'Weaker Category', aliases: ['weakercategory'], optional: true },
  priorityCategory: { label: 'Priority Category', aliases: ['prioritycategory'], optional: true },
  prioritySubCategory: { label: 'Priority Sub-Category', aliases: ['prioritysubcategory'], optional: true },
  typeOfAdvance: { label: 'Type of Advance', aliases: ['typeofadvance'], optional: true },
  natureOfAdvance: { label: 'Nature of Advance', aliases: ['natureofadvance'], optional: true },
  industryType: { label: 'Industry Type', aliases: ['industrytype'], optional: true },
  industrySubType: { label: 'Industry Sub-Type', aliases: ['industrysubtype'], optional: true },
  npaFrequency: { label: 'NPA Frequency', aliases: ['npafrequency'], optional: true },
  purity: { label: 'Assessed Purity Carat', aliases: ['assessedpuritycarat', 'puritycarat', 'purity'], optional: true },
  disbursementMode: { label: 'Mode of Disbursement', aliases: ['modeofdisbursement', 'disbursementmode', 'paymentmode'], optional: true },
};

function hasLookupValue(lookupOptions, field, value) {
  return lookupOptions[field]?.some((option) => option.value === value) ?? false;
}

function calculateTotalInterestRate(interestRate, offsetRate) {
  const interestText = String(interestRate ?? '').trim();
  const offsetText = String(offsetRate ?? '').trim();
  if (!interestText && !offsetText) return '';
  const interest = interestText ? Number(interestText) : 0;
  const offset = offsetText ? Number(offsetText) : 0;
  if (!Number.isFinite(interest) || !Number.isFinite(offset)) return '';
  return String(Number((interest + offset).toFixed(2)));
}

function calculateGoldLoanInstalmentAmount(form) {
  const principal = Number(form.sanctionLimit);
  const tenureMonths = Number(form.tenureMonths);
  const annualRate = Number(form.totalInterestRate || form.interestRate);
  const instalments = Number(form.instalments);
  const frequencyMonths = {
    Monthly: 1,
    Quarterly: 3,
    'Half Yearly': 6,
  }[form.interestPayment];

  if (
    !Number.isFinite(principal)
    || principal <= 0
    || !Number.isInteger(tenureMonths)
    || tenureMonths <= 0
    || !Number.isFinite(annualRate)
    || annualRate < 0
    || annualRate > 100
    || !Number.isInteger(instalments)
    || instalments <= 0
    || instalments > tenureMonths
  ) return '';

  if (form.interestPayment === 'Maturity') {
    return (principal * (1 + annualRate / 1200) ** tenureMonths).toFixed(2);
  }
  if (!frequencyMonths) return '';

  const installmentPeriodMonths = tenureMonths / instalments;
  const ratePerFrequency = annualRate / (100 * (12 / frequencyMonths));
  const ratePerInstalment = (1 + ratePerFrequency) ** (installmentPeriodMonths / frequencyMonths) - 1;
  const payment = ratePerInstalment === 0
    ? principal / instalments
    : (principal * ratePerInstalment) / (1 - (1 + ratePerInstalment) ** -instalments);

  return Number.isFinite(payment) ? payment.toFixed(2) : '';
}

function createNominee(id) {
  return {
    id,
    fullName: '',
    relation: '',
    dob: '',
    guardian: '',
    place: '',
    documents: '',
    uploadFileName: '',
    mobile: '',
    sharePct: '',
  };
}

function getLimitTotal(inventoryItems) {
  const total = inventoryItems.reduce((sum, item) => {
    const text = String(item.limit ?? '').trim();
    const value = Number(text);
    return text && Number.isFinite(value) && value > 0 ? sum + value : sum;
  }, 0);
  return total > 0 ? String(Math.round(total * 100) / 100) : '';
}

export function isGoldLoanApplication(application) {
  return String(application.product || application.loanType || '').trim().toLowerCase() === 'gold loan';
}

export function normalizeGoldLoanApplication(application, fallbackId) {
  const payload = application?.data ?? application;
  const record = payload?.goldLoanApplication
    ?? payload?.goldApplication
    ?? payload?.application
    ?? payload
    ?? {};
  const form = record?.goldLoanForm
    ?? payload?.goldLoanForm
    ?? {};
  const merged = {
    ...record,
    goldLoanForm: form,
  };
  const id = record?.id
    ?? record?.applicationId
    ?? record?.goldApplicationId
    ?? fallbackId;
  const customerName = getCustomerName(merged);

  return {
    ...merged,
    ...(id !== undefined && id !== null ? { id: String(id) } : {}),
    product: record?.product ?? record?.loanType ?? 'Gold Loan',
    customer: record?.customer ?? record?.customerName ?? customerName,
    customerName: record?.customerName ?? customerName,
    customerId: record?.customerId ?? form.customerId,
    branch: record?.branch ?? form.branch,
    amount: record?.amount ?? form.sanctionLimit,
  };
}

export function readSavedGoldLoanApplications() {
  const savedApplications = window.localStorage.getItem(GOLD_LOAN_STORAGE_KEY);
  if (!savedApplications) return [];

  const parsedApplications = JSON.parse(savedApplications);
  if (!Array.isArray(parsedApplications)) {
    throw new Error('Saved Gold Loan applications have an invalid format.');
  }

  return parsedApplications;
}

export function persistGoldLoanApplication(application) {
  const savedApplications = readSavedGoldLoanApplications().filter(
    (saved) => getApplicationId(saved) !== getApplicationId(application),
  );
  window.localStorage.setItem(
    GOLD_LOAN_STORAGE_KEY,
    JSON.stringify([...savedApplications, application]),
  );
}

export function createApplicationForm(application) {
  const savedForm = application.goldLoanForm
    && typeof application.goldLoanForm === 'object'
    && !Array.isArray(application.goldLoanForm)
    ? application.goldLoanForm
    : {};
  const initialForm = createInitialForm();
  const borrowerName = getCustomerName(application);
  const nameParts = borrowerName === 'Not available' ? [] : borrowerName.trim().split(/\s+/);
  const savedSecurity = savedForm.security && typeof savedForm.security === 'object'
    ? savedForm.security
    : {};
  const applicationSecurity = application.security && typeof application.security === 'object'
    ? application.security
    : {};
  const savedCharges = savedForm.charges && typeof savedForm.charges === 'object'
    ? savedForm.charges
    : {};
  const applicationCharges = application.charges && typeof application.charges === 'object'
    ? application.charges
    : {};
  const savedBasicDetails = savedForm.basicDetails && typeof savedForm.basicDetails === 'object'
    ? savedForm.basicDetails
    : {};
  const applicationBasicDetails = application.basicDetails && typeof application.basicDetails === 'object'
    ? application.basicDetails
    : {};
  const savedDisbursement = savedForm.disbursement && typeof savedForm.disbursement === 'object'
    ? savedForm.disbursement
    : {};
  const applicationDisbursement = application.disbursement && typeof application.disbursement === 'object'
    ? application.disbursement
    : {};
  const savedRelatedParties = Array.isArray(savedForm.relatedParties)
    ? savedForm.relatedParties
    : Array.isArray(application.relatedParties)
      ? application.relatedParties
      : initialForm.relatedParties;
  const relatedParties = savedRelatedParties.map((party, index) => ({
    ...initialForm.relatedParties[0],
    ...(party && typeof party === 'object' ? party : {}),
    id: party?.id || `party-${index + 1}`,
  }));
  const savedNominees = Array.isArray(savedForm.nominees)
    ? savedForm.nominees
    : Array.isArray(application.nominees)
      ? application.nominees
      : initialForm.nominees;
  const nominees = (savedNominees.length ? savedNominees : initialForm.nominees)
    .map((nominee, index) => ({
      ...createNominee(`nominee-${index + 1}`),
      ...(nominee && typeof nominee === 'object' ? nominee : {}),
      id: nominee?.id || `nominee-${index + 1}`,
    }));
  const savedInventoryItems = Array.isArray(savedSecurity.inventoryItems)
    ? savedSecurity.inventoryItems
    : Array.isArray(applicationSecurity.inventoryItems)
      ? applicationSecurity.inventoryItems
      : initialForm.security.inventoryItems;
  const inventoryItems = (savedInventoryItems.length ? savedInventoryItems : initialForm.security.inventoryItems)
    .map((item, index) => ({
      ...initialForm.security.inventoryItems[index],
      ...(item && typeof item === 'object' ? item : {}),
      id: item?.id || `inventory-${index + 1}`,
    }))
    .filter((item) => Object.entries(item)
      .some(([field, value]) => field !== 'id' && String(value ?? '').trim()));
  if (inventoryItems.length === 0) {
    inventoryItems.push(...initialForm.security.inventoryItems);
  }
  const limitTotal = getLimitTotal(inventoryItems);
  const sanctionLimit = savedForm.sanctionLimit || application.amount || limitTotal;
  const tenureMonths = savedForm.tenureMonths || application.tenureMonths || '';
  const nestedFields = new Set(['relatedParties', 'nominees', 'charges', 'basicDetails', 'security', 'disbursement']);
  const applicationFields = Object.fromEntries(
    Object.keys(initialForm)
      .filter((field) => {
        const value = application[field];
        return !nestedFields.has(field)
          && value !== undefined
          && value !== null
          && !(typeof value === 'string' && !value.trim());
      })
      .map((field) => [field, application[field]]),
  );

  const mergedForm = {
    ...initialForm,
    ...applicationFields,
    ...savedForm,
    customerId: savedForm.customerId || application.customerId || '',
    branch: savedForm.branch || application.branch || '',
    firstName: savedForm.firstName || application.firstName || nameParts[0] || '',
    lastName: savedForm.lastName || application.lastName
      || (nameParts.length > 1 ? nameParts.slice(1).join(' ') : ''),
    sanctionLimit,
    relatedParties,
    nominees,
    charges: {
      ...initialForm.charges,
      ...applicationCharges,
      ...savedCharges,
      sanctionLimit,
      tenureMonths,
    },
    basicDetails: { ...initialForm.basicDetails, ...applicationBasicDetails, ...savedBasicDetails },
    security: {
      ...initialForm.security,
      ...applicationSecurity,
      ...savedSecurity,
      limitAvailable: limitTotal,
      inventoryItems,
    },
    disbursement: {
      ...initialForm.disbursement,
      ...applicationDisbursement,
      ...savedDisbursement,
    },
  };

  if (!isValidDate(mergedForm.effectiveDate)) {
    mergedForm.effectiveDate = getCurrentDateString();
  }
  if (!isValidDate(mergedForm.sanctionedDate) || mergedForm.sanctionedDate < mergedForm.effectiveDate) {
    mergedForm.sanctionedDate = mergedForm.effectiveDate;
  }
  mergedForm.repaymentType = getGoldLoanRepaymentType(mergedForm);
  if (!isValidDate(mergedForm.expiryDate)) {
    mergedForm.expiryDate = calculateGoldLoanExpiryDate(mergedForm);
  }
  if (!isValidDate(mergedForm.repaymentStartDate)) {
    mergedForm.repaymentStartDate = calculateGoldLoanRepaymentStartDate(mergedForm);
  }
  mergedForm.totalInterestRate = calculateTotalInterestRate(mergedForm.interestRate, mergedForm.offsetRate);
  mergedForm.instalmentAmount = mergedForm.instalmentAmount || calculateGoldLoanInstalmentAmount(mergedForm);
  mergedForm.dpd = calculateDaysPastDue(mergedForm.lastTransactionDate, getCurrentDateString());

  return mergedForm;
}

export function getApplicationId(application) {
  return application.id
    || application.applicationId
    || application.goldApplicationId
    || 'Not available';
}

export function getCustomerName(application) {
  if (!application) return 'Not available';
  const form = application.goldLoanForm || application.retailLoanForm || {};
  const borrower = application.borrower || application.customerDetails || {};

  let title = form.title || borrower.title || application.title || '';
  let firstName = form.firstName || borrower.firstName || application.firstName || '';
  let lastName = form.lastName || borrower.lastName || application.lastName || '';

  if (!firstName && (application.customer || application.customerName || borrower.fullName || borrower.name)) {
    const rawName = (application.customer || application.customerName || borrower.fullName || borrower.name || '').trim();
    const parts = rawName.split(/\s+/);
    if (/^(mr|mrs|ms|dr|miss|shri|smt)\.?$/i.test(parts[0])) {
      if (!title) title = parts[0];
      firstName = parts[1] || '';
      lastName = parts.slice(2).join(' ') || '';
    } else {
      firstName = parts[0] || '';
      lastName = parts.slice(1).join(' ') || '';
    }
  }

  let formattedTitle = title ? title.trim() : '';
  if (/^(mr|mrs|ms|dr)$/i.test(formattedTitle)) {
    formattedTitle = `${formattedTitle.charAt(0).toUpperCase()}${formattedTitle.slice(1).toLowerCase()}.`;
  }

  const combined = [formattedTitle, firstName, lastName].filter(Boolean).join(' ').trim();
  if (combined) return combined;

  return (
    application.customer ||
    application.customerName ||
    borrower.fullName ||
    borrower.name ||
    'Not available'
  );
}

export function getCustomerCategory(application, customers) {
  const customer = customers.find(
    (record) => record.id === application.customerId,
  );
  const category =
    application.customerCategory ||
    application.category ||
    customer?.type ||
    '';
  const normalizedCategory = String(category).trim().toLowerCase();

  if (
    ['retail', 'individual', 'person'].some((value) =>
      normalizedCategory.includes(value),
    )
  ) {
    return 'Retail';
  }

  if (
    ['corporate', 'company', 'business', 'proprietorship', 'partnership'].some(
      (value) => normalizedCategory.includes(value),
    )
  ) {
    return 'Corporate';
  }

  return 'Not specified';
}

export function getStatusLabel(status) {
  const normalizedStatus = String(status || '').trim().toLowerCase();
  const knownStatuses = {
    approved: 'Approved',
    disbursed: 'Disbursed',
    rejected: 'Rejected',
    pending: 'Pending',
    draft: 'Pending',
    'in review': 'Under Review',
    'under review': 'Under Review',
    'awaiting kyc': 'Awaiting KYC',
    returned: 'Returned',
  };

  return knownStatuses[normalizedStatus] || status || 'Not available';
}

export function formatAmount(amount) {
  if (typeof amount === 'number' && Number.isFinite(amount)) {
    return currencyFormatter.format(amount);
  }

  if (typeof amount !== 'string') return 'Not available';

  const numericAmount = Number(amount.replace(/[^\d.-]/g, ''));
  return Number.isFinite(numericAmount) && amount.trim()
    ? currencyFormatter.format(numericAmount)
    : 'Not available';
}

export function formatApplicationDate(date) {
  if (!date) return 'Not available';

  const parsedDate = new Date(date);
  if (Number.isNaN(parsedDate.getTime())) return 'Not available';

  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsedDate);
}

export function getStatusClass(status) {
  return getStatusLabel(status).toLowerCase().replace(/\s+/g, '-');
}


const steps = [
  'Account Info',
  'Nomination',
  'Security Details',
  'Limit',
  'Basic Details',
  'Charges & Fees',
  'Disbursement Details',
];
const STEP_ICONS = [
  UserRound,
  UsersRound,
  ShieldCheck,
  Landmark,
  ClipboardList,
  WalletCards,
  Banknote,
];
const VALIDATION_STEP_BY_FORM_STEP = [0, null, 1, 2, 4, 3, 6];

const borrowerNamePattern = /^[\p{L}\p{M}]+(?:[ '-][\p{L}\p{M}]+)*$/u;
const nameInputPattern = /^[\p{L}\p{M} '-]*$/u;
const codeInputPattern = /^[A-Za-z0-9_-]*$/;
const nameError = 'Use letters only. Spaces, apostrophes, and hyphens are allowed.';
const MIN_TEXT_LENGTH = 3;
const MAX_TEXT_LENGTH = 125;
const MAX_NAME_LENGTH = 50;
const MAX_DESCRIPTION_LENGTH = 50;
const MIN_BANK_ACCOUNT_LENGTH = 9;
const MAX_BANK_ACCOUNT_LENGTH = 18;

const createInitialForm = () => ({
  loanAccountNumber: '',
  effectiveDate: getCurrentDateString(),
  customerId: '',
  branch: '',
  title: '',
  firstName: '',
  middleName: '',
  lastName: '',
  aliasPrefix: '',
  aliasName: '',
  customerType: '',
  accountType: '',
  accountStatus: '',
  freezeType: '',
  freezeReason: '',
  panNumber: '',
  collectCharges: '',
  statementFrequency: '',
  allowSweep: '',
  baseCurrency: 'INR',
  nextPrintingDate: '',
  relationshipManagerCode: '',
  relationshipManagerName: '',
  hniIndicator: '',
  productCode: '',
  productName: '',
  schemeCode: '',
  schemeDescription: '',
  modeOfOperation: '',
  lastTransactionDate: '',
  dpd: '',
  nominees: [createNominee('nominee-1')],
  relatedParties: Array.from({ length: 1 }, (_, index) => ({
    id: `party-${index + 1}`,
    nameType: '',
    customerNo: '',
    salutation: '',
    firstName: '',
    middleName: '',
    lastName: '',
  })),
  sanctionLimit: '',
  interestRate: '',
  offsetRate: '',
  totalInterestRate: '',
  cibilScore: '',
  instalments: '',
  emi: '',
  emiFixed: '',
  bulletPayment: '',
  moratorium: '',
  moratoriumMonths: '',
  expiryDate: '',
  instalmentEndDate: '',
  assetClassification: '',
  instalmentCycle: '',
  rescheduled: '',
  customerSourced: '',
  interestPayment: '',
  instalmentAmount: '',
  tenureMonths: '',
  sanctionAuthority: '',
  sanctionedDate: getCurrentDateString(),
  repaymentType: '',
  repaymentStartDate: '',
  accountClosure: '',
  charges: {
    accountId: '',
    sanctionLimit: '',
    processingFees: '',
    penalInterestPercent: '',
    tenureMonths: '',
    valuationCharges: '',
    valuationFeesYn: '',
    documentationFeesYn: '',
    foreclosureChargesYn: '',
    processingFeesYn: '',
    stampingFeesYn: '',
  },
  basicDetails: {
    purposeLoan: '',
    sectorCode: '',
    womenSector: '',
    termCode: '',
    subSectorCode: '',
    borrowerCategory: '',
    weakerSection: '',
    weakerCategory: '',
    womenCategory: '',
    prioritySector: '',
    priorityCategory: '',
    prioritySubCategory: '',
    purposeCode: '',
    purposeSubCode: '',
    typeOfAdvance: '',
    natureOfAdvance: '',
    industryType: '',
    npaFrequency: '',
    industrySubType: '',
    secured: '',
  },
  security: {
    securityId: '',
    securityType: '',
    valuerCode: '',
    valuerDescription: '',
    marginPercent: '',
    limitAvailable: '',
    inventoryItems: Array.from({ length: 1 }, (_, index) => ({
      id: `inventory-${index + 1}`,
      itemId: '',
      ornamentDescription: '',
      grossWeight: '',
      netWeight: '',
      appraisalDate: '',
      purity: '',
      rate: '',
      amount: '',
      limit: '',
    })),
  },
  disbursement: {
    accountNumber: '',
    accountType: '',
    bankName: '',
    ifscCode: '',
    mode: '',
    type: '',
    amount: '',
    mobileNumber: '',
  },
});

const isValidDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year
    && date.getMonth() === month - 1
    && date.getDate() === day;
};

function addMonthsToDate(value, months) {
  if (!isValidDate(value) || !Number.isInteger(months)) return '';
  const [year, month, day] = value.split('-').map(Number);
  const targetMonth = year * 12 + month - 1 + months;
  const targetYear = Math.floor(targetMonth / 12);
  const targetMonthIndex = targetMonth % 12;
  const lastDay = new Date(targetYear, targetMonthIndex + 1, 0).getDate();
  return `${targetYear}-${String(targetMonthIndex + 1).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
}

function getGoldLoanRepaymentType(form) {
  if (form.emi === 'No') return 'Bullet';
  if (form.emi === 'Yes' && ['EMI', 'Partial'].includes(form.repaymentType)) return form.repaymentType;
  if (form.emi === 'Yes') return '';
  return form.repaymentType || '';
}

function shouldShowRepaymentStartDate(form) {
  return form.emi === 'Yes' && ['EMI', 'Partial'].includes(getGoldLoanRepaymentType(form));
}

function calculateGoldLoanExpiryDate(form) {
  const tenure = Number(form.tenureMonths);
  if (!isValidDate(form.sanctionedDate) || !Number.isInteger(tenure) || tenure <= 0) return '';
  return addMonthsToDate(form.sanctionedDate, tenure);
}

function calculateGoldLoanRepaymentStartDate(form) {
  if (!shouldShowRepaymentStartDate(form)) return '';
  if (!isValidDate(form.sanctionedDate)) return '';
  const startDate = addMonthsToDate(form.sanctionedDate, 1);
  const expiryDate = calculateGoldLoanExpiryDate(form);
  if (isValidDate(expiryDate) && startDate > expiryDate) return expiryDate;
  return startDate;
}

function validateTextLength(
  key,
  value,
  label,
  errors,
  required = true,
  minLength = MIN_TEXT_LENGTH,
  maxLength = MAX_TEXT_LENGTH,
) {
  const text = String(value ?? '').trim();
  if (!text) {
    if (required) errors[key] = `${label} is required.`;
    return;
  }
  if (text.length < minLength || text.length > maxLength) {
    errors[key] = `${label} must be between ${minLength} and ${maxLength} characters.`;
  }
}

function validateName(key, value, label, errors, required = true, maxLength = MAX_TEXT_LENGTH) {
  const text = String(value ?? '').trim();
  if (!text) {
    if (required) errors[key] = `${label} is required.`;
    return;
  }
  if (text.length < MIN_TEXT_LENGTH || text.length > maxLength) {
    errors[key] = `${label} must be between ${MIN_TEXT_LENGTH} and ${maxLength} characters.`;
    return;
  }
  if (!borrowerNamePattern.test(text)) {
    errors[key] = nameError;
  }
}

function validateDate(key, value, label, errors, required = false) {
  if (!String(value ?? '').trim()) {
    if (required) errors[key] = `${label} is required.`;
  } else if (!isValidDate(value)) {
    errors[key] = `Enter a valid ${label.toLowerCase()}.`;
  }
}

function validateNumber(key, value, label, errors, { required = false, positive = false } = {}) {
  if (!String(value ?? '').trim()) {
    if (required) errors[key] = `${label} is required.`;
    return;
  }
  const text = String(value).trim();
  const number = Number(text);
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)
    || !Number.isFinite(number)
    || number < 0
    || (positive && number === 0)) {
    errors[key] = `${label} must be a ${positive ? 'positive' : 'non-negative'} number.`;
  }
}

function validateCode(key, value, label, errors, required = false) {
  const text = String(value ?? '').trim();
  if (!text) {
    if (required) errors[key] = `${label} is required.`;
    return;
  }
  if (text.length < MIN_TEXT_LENGTH || text.length > 30 || !/^[A-Za-z0-9_-]+$/.test(text)) {
    errors[key] = `${label} must be 3–30 characters and contain only letters, numbers, hyphens, or underscores.`;
  }
}

function validateIdentifier(key, value, label, errors, required = true) {
  const text = String(value ?? '').trim();
  if (!text) {
    if (required) errors[key] = `${label} is required.`;
    return;
  }
  if (text.length < MIN_TEXT_LENGTH || text.length > MAX_TEXT_LENGTH) {
    errors[key] = `${label} must be between ${MIN_TEXT_LENGTH} and ${MAX_TEXT_LENGTH} characters.`;
    return;
  }
  if (!/^[A-Za-z0-9_-]+$/.test(text)) {
    errors[key] = `${label} can contain only letters, numbers, hyphens, and underscores.`;
  }
}

function validatePercentage(key, value, label, errors, required = false) {
  validateNumber(key, value, label, errors, { required });
  if (String(value ?? '').trim()) {
    const number = Number(value);
    if (Number.isFinite(number) && (number < 0 || number > 100)) {
      errors[key] = `${label} must be between 0 and 100%.`;
    }
  }
}

function validateWholeNumber(key, value, label, errors, { required = false, min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  if (!String(value ?? '').trim()) {
    if (required) errors[key] = `${label} is required.`;
    return;
  }
  const text = String(value).trim();
  const number = Number(text);
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(number) || number < min || number > max) {
    errors[key] = `${label} must be a whole number between ${min} and ${max}.`;
  }
}

function validateInventoryItem(item, index, lookupOptions) {
  const errors = {};
  const prefix = `security.inventoryItems.${index}.`;
  validateIdentifier(`${prefix}itemId`, item.itemId, 'Inventory item ID', errors);
  validateTextLength(`${prefix}ornamentDescription`, item.ornamentDescription, 'Ornament description', errors, true, MIN_TEXT_LENGTH, MAX_DESCRIPTION_LENGTH);
  validateNumber(`${prefix}grossWeight`, item.grossWeight, 'Gross weight', errors, { required: true, positive: true });
  validateNumber(`${prefix}netWeight`, item.netWeight, 'Net weight', errors, { required: true, positive: true });
  validateDate(`${prefix}appraisalDate`, item.appraisalDate, 'Appraisal date', errors, true);
  validateLookupField(`${prefix}purity`, item.purity, 'Purity', lookupOptions, 'purity', errors);
  validateNumber(`${prefix}rate`, item.rate, 'Rate', errors, { required: true, positive: true });
  validateNumber(`${prefix}amount`, item.amount, 'Amount', errors, { positive: true });
  validateNumber(`${prefix}limit`, item.limit, 'Limit', errors, { positive: true });
  if (
    String(item.grossWeight ?? '').trim()
    && String(item.netWeight ?? '').trim()
    && Number(item.netWeight) > Number(item.grossWeight)
  ) {
    errors[`${prefix}netWeight`] = 'Net weight cannot exceed gross weight.';
  }
  if (
    String(item.amount ?? '').trim()
    && String(item.limit ?? '').trim()
    && Number(item.limit) > Number(item.amount)
  ) {
    errors[`${prefix}limit`] = 'Item limit cannot exceed the assessed amount.';
  }
  return errors;
}

function validateSecurity(values, lookupOptions) {
  const errors = {};
  const security = values.security;
  const key = (field) => `security.${field}`;

  validateCode(key('valuerCode'), security.valuerCode, 'Valuer code', errors, true);
  validateTextLength(key('valuerDescription'), security.valuerDescription, 'Valuer description', errors);
  validatePercentage(key('marginPercent'), security.marginPercent, 'Margin', errors, true);
  validateNumber(key('limitAvailable'), security.limitAvailable, 'Limit available for sanction', errors, { positive: true });

  const filledItems = security.inventoryItems
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => Object.entries(item)
      .some(([field, value]) => field !== 'id' && String(value ?? '').trim()));

  if (filledItems.length === 0) {
    errors['security.inventoryItems'] = 'Enter at least one gold item.';
  }

  security.inventoryItems.forEach((item, index) => {
    Object.assign(errors, validateInventoryItem(item, index, lookupOptions));
  });
  return errors;
}

function validateYesNo(key, value, label, errors, required = true) {
  const text = String(value ?? '').trim();
  if (!text) {
    if (required) errors[key] = `${label} is required.`;
  } else if (!['Yes', 'No'].includes(text)) {
    errors[key] = `Select Yes or No for ${label.toLowerCase()}.`;
  }
}

function validateLookupField(key, value, label, lookupOptions, field, errors, required = true) {
  const text = String(value ?? '').trim();
  if (!text) {
    if (required) errors[key] = `${label} is required.`;
  } else if (lookupOptions[field]?.length && !hasLookupValue(lookupOptions, field, text)) {
    errors[key] = `Select a valid ${label.toLowerCase()}.`;
  }
}

function validateNominees(values, lookupOptions) {
  const errors = {};
  const nominees = Array.isArray(values.nominees) ? values.nominees : [];
  const populated = nominees.filter((nominee) => Object.entries(nominee)
    .some(([field, value]) => field !== 'id' && String(value ?? '').trim()));

  if (!populated.length) {
    errors.nominees = 'Add at least one nominee.';
    return errors;
  }

  let totalShare = 0;
  populated.forEach((nominee) => {
    const prefix = `nominees.${nominee.id}.`;
    validateName(`${prefix}fullName`, nominee.fullName, 'Nominee name', errors, true, MAX_NAME_LENGTH);
    validateLookupField(`${prefix}relation`, nominee.relation, 'Nominee relation', lookupOptions, 'relation', errors);
    validateDate(`${prefix}dob`, nominee.dob, 'Date of birth', errors);
    if (nominee.dob && isValidDate(nominee.dob) && nominee.dob > getCurrentDateString()) {
      errors[`${prefix}dob`] = 'Date of birth cannot be in the future.';
    }
    if (nominee.dob && isValidDate(nominee.dob) && !errors[`${prefix}dob`]) {
      const [birthYear, birthMonth, birthDay] = nominee.dob.split('-').map(Number);
      const today = new Date();
      const age = today.getFullYear() - birthYear
        - (today.getMonth() + 1 < birthMonth
          || (today.getMonth() + 1 === birthMonth && today.getDate() < birthDay)
          ? 1
          : 0);
      if (age < 18 && !String(nominee.guardian ?? '').trim()) {
        errors[`${prefix}guardian`] = 'Guardian name is required for a minor nominee.';
      }
    }
    validateTextLength(`${prefix}guardian`, nominee.guardian, 'Guardian name', errors, false, 1, MAX_NAME_LENGTH);
    validateTextLength(`${prefix}place`, nominee.place, 'Place', errors, false, 1, MAX_TEXT_LENGTH);
    validateTextLength(`${prefix}documents`, nominee.documents, 'Documents', errors, false, 1, MAX_TEXT_LENGTH);
    if (!/^[6-9]\d{9}$/.test(String(nominee.mobile ?? '').trim())) {
      errors[`${prefix}mobile`] = 'Enter a valid 10-digit Indian mobile number.';
    }
    validatePercentage(`${prefix}sharePct`, nominee.sharePct, 'Share', errors, true);
    if (String(nominee.sharePct ?? '').trim() && Number.isFinite(Number(nominee.sharePct))) {
      totalShare += Number(nominee.sharePct);
    }
  });
  if (totalShare > 100) {
    const lastNominee = populated[populated.length - 1];
    errors[`nominees.${lastNominee.id}.sharePct`] = 'Total nominee shares cannot exceed 100%.';
  }
  return errors;
}

function getBankAccountNumberError(value) {
  const accountNumber = String(value ?? '');
  if (!accountNumber) return 'Account number is required.';
  if (/\p{L}/u.test(accountNumber)) return 'Only numeric values are allowed.';
  if (!/^\d+$/.test(accountNumber)) return 'Special characters are not allowed.';
  if (accountNumber.length < MIN_BANK_ACCOUNT_LENGTH) {
    return 'Account number must contain at least 9 digits.';
  }
  if (accountNumber.length > MAX_BANK_ACCOUNT_LENGTH) {
    return 'Account number cannot exceed 18 digits.';
  }
  return '';
}

function validateStep(stepIndex, values, lookupOptions = {}) {
  const errors = {};

  if (stepIndex === 0) {
    validateIdentifier('loanAccountNumber', values.loanAccountNumber, 'Loan account number', errors, false);
    validateDate('effectiveDate', values.effectiveDate, 'Effective date', errors, true);
    validateIdentifier('customerId', values.customerId, 'Customer number', errors);
    validateTextLength('branch', values.branch, 'Branch', errors, true, 1, 50);
    validateLookupField('title', values.title, 'Title', lookupOptions, 'title', errors);
    validateName('firstName', values.firstName, 'First name', errors, true, MAX_NAME_LENGTH);
    validateName('middleName', values.middleName, 'Middle name', errors, false, MAX_NAME_LENGTH);
    validateName('lastName', values.lastName, 'Last name', errors, true, MAX_NAME_LENGTH);
    if (values.loanAccountNumber) validateIdentifier('loanAccountNumber', values.loanAccountNumber, 'Account number', errors);
    validateCode('productCode', values.productCode, 'Product code', errors, true);
    validateTextLength('productName', values.productName, 'Product description', errors, true, MIN_TEXT_LENGTH, MAX_DESCRIPTION_LENGTH);
    validateLookupField('modeOfOperation', values.modeOfOperation, 'Mode of operation', lookupOptions, 'modeOfOperation', errors);
    validateLookupField('aliasPrefix', values.aliasPrefix, 'Alias title', lookupOptions, 'title', errors, false);
    validateTextLength('aliasName', values.aliasName, 'Alias name', errors, false, 1, MAX_NAME_LENGTH);
    validateLookupField('freezeType', values.freezeType, 'Freeze type', lookupOptions, 'freezeType', errors, false);
    validateTextLength('freezeReason', values.freezeReason, 'Freeze reason', errors, false, 1, MAX_TEXT_LENGTH);
    if (values.freezeType && /freeze/i.test(values.freezeType) && !String(values.freezeReason ?? '').trim()) {
      errors.freezeReason = 'Freeze reason is required when the account is frozen.';
    }
    const pan = String(values.panNumber ?? '').trim().toUpperCase();
    if (pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) errors.panNumber = 'Enter a valid PAN number.';
    validateYesNo('collectCharges', values.collectCharges, 'Collect charges', errors);
    validateLookupField('statementFrequency', values.statementFrequency, 'Statement frequency', lookupOptions, 'statementFrequency', errors);
    validateYesNo('allowSweep', values.allowSweep, 'Allow sweep', errors);
    validateLookupField('baseCurrency', values.baseCurrency, 'Base currency', lookupOptions, 'baseCurrency', errors);
    validateDate('nextPrintingDate', values.nextPrintingDate, 'Next printing date', errors);
    validateDate('lastTransactionDate', values.lastTransactionDate, 'Last transaction date', errors);
    if (values.lastTransactionDate && isValidDate(values.effectiveDate)
      && isValidDate(values.lastTransactionDate) && values.lastTransactionDate < values.effectiveDate) {
      errors.lastTransactionDate = 'Last transaction date cannot precede the effective date.';
    }
    if (values.lastTransactionDate && isValidDate(values.lastTransactionDate)
      && values.lastTransactionDate > getCurrentDateString()) {
      errors.lastTransactionDate = 'Last transaction date cannot be after today.';
    }
    if (values.relationshipManagerCode || values.relationshipManagerName) {
      validateCode('relationshipManagerCode', values.relationshipManagerCode, 'Relationship manager code', errors, true);
      validateName('relationshipManagerName', values.relationshipManagerName, 'Relationship manager name', errors, true, MAX_NAME_LENGTH);
    }
    validateYesNo('hniIndicator', values.hniIndicator, 'HNI indicator', errors);
  }

  if (stepIndex === 1) {
    Object.assign(errors, validateSecurity(values, lookupOptions));
  }

  if (stepIndex === 2) {
    validateNumber('sanctionLimit', values.sanctionLimit, 'Sanction limit', errors, { required: true, positive: true });
    validatePercentage('interestRate', values.interestRate, 'Interest rate', errors, true);
    validatePercentage('offsetRate', values.offsetRate, 'Offset rate', errors);
    validateNumber('totalInterestRate', values.totalInterestRate, 'Total interest rate', errors, { required: true });
    if (String(values.totalInterestRate ?? '').trim() && Number(values.totalInterestRate) > 100) {
      errors.totalInterestRate = 'Total interest rate cannot exceed 100%.';
    }
    validateWholeNumber('cibilScore', values.cibilScore, 'CIBIL score', errors, { min: 0, max: 900 });
    validateDate('sanctionedDate', values.sanctionedDate, 'Sanctioned date', errors, true);
    if (isValidDate(values.effectiveDate) && isValidDate(values.sanctionedDate)
      && values.sanctionedDate < values.effectiveDate) {
      errors.sanctionedDate = 'Sanctioned date cannot precede the effective date.';
    }
    validateWholeNumber('tenureMonths', values.tenureMonths, 'Tenure', errors, { required: true, min: 1, max: 600 });
    validateName('sanctionAuthority', values.sanctionAuthority, 'Sanction authority', errors, true, MAX_NAME_LENGTH);
    validateYesNo('emiFixed', values.emiFixed, 'EMI date fixed', errors);
    validateYesNo('emi', values.emi, 'EMI', errors);
    validateYesNo('bulletPayment', values.bulletPayment, 'Bullet payment', errors);
    validateYesNo('moratorium', values.moratorium, 'Moratorium', errors);
    if (values.moratorium === 'Yes') {
      validateWholeNumber('moratoriumMonths', values.moratoriumMonths, 'Moratorium period', errors, { required: true, min: 1, max: 600 });
    } else {
      validateWholeNumber('moratoriumMonths', values.moratoriumMonths, 'Moratorium period', errors, { min: 0, max: 600 });
    }
    if (values.emi === 'Yes') {
      validateNumber('instalmentAmount', values.instalmentAmount, 'Instalment amount', errors, { required: true, positive: true });
      validateDate('repaymentStartDate', values.repaymentStartDate, 'Instalment start date', errors, true);
      validateDate('instalmentEndDate', values.instalmentEndDate, 'Instalment end date', errors, true);
    } else {
      validateNumber('instalmentAmount', values.instalmentAmount, 'Instalment amount', errors, { positive: true });
      validateDate('repaymentStartDate', values.repaymentStartDate, 'Instalment start date', errors);
      validateDate('instalmentEndDate', values.instalmentEndDate, 'Instalment end date', errors);
    }
    validateDate('expiryDate', values.expiryDate, 'Expiry date', errors, true);
    validateLookupField('assetClassification', values.assetClassification, 'Asset classification', lookupOptions, 'assetClassification', errors);
    validateLookupField('instalmentCycle', values.instalmentCycle, 'Instalment cycle', lookupOptions, 'instalmentCycle', errors);
    validateYesNo('rescheduled', values.rescheduled, 'Rescheduled', errors);
    if (!['Walkin', 'Lead by staff', 'Referred by Customer'].includes(values.customerSourced)) {
      errors.customerSourced = 'Select how the customer was sourced.';
    }
    if (!['EMI', 'Bullet', 'Partial', 'Interest Payment'].includes(values.repaymentType)) {
      errors.repaymentType = 'Select a repayment type.';
    }
    if (isValidDate(values.sanctionedDate) && isValidDate(values.expiryDate)
      && values.expiryDate <= values.sanctionedDate) {
      errors.expiryDate = 'Expiry date must be after the sanctioned date.';
    }
    if (isValidDate(values.repaymentStartDate) && isValidDate(values.instalmentEndDate)
      && values.repaymentStartDate > values.instalmentEndDate) {
      errors.instalmentEndDate = 'Instalment end date cannot precede its start date.';
    }
    if (isValidDate(values.sanctionedDate) && isValidDate(values.repaymentStartDate)
      && values.repaymentStartDate < values.sanctionedDate) {
      errors.repaymentStartDate = 'Instalment start date cannot precede the sanctioned date.';
    }
    if (isValidDate(values.sanctionedDate) && isValidDate(values.instalmentEndDate)
      && values.instalmentEndDate < values.sanctionedDate) {
      errors.instalmentEndDate = 'Instalment end date cannot precede the sanctioned date.';
    }
    if (isValidDate(values.instalmentEndDate) && isValidDate(values.expiryDate)
      && values.instalmentEndDate > values.expiryDate) {
      errors.instalmentEndDate = 'Instalment end date cannot be after the expiry date.';
    }
  }

  if (stepIndex === 3) {
    const charges = values.charges;
    validateIdentifier('charges.accountId', charges.accountId, 'Account ID', errors);
    validateNumber('charges.sanctionLimit', charges.sanctionLimit, 'Sanction limit', errors, { required: true, positive: true });
    for (const [field, label] of [
      ['valuationFeesYn', 'Valuation fees'],
      ['documentationFeesYn', 'Documentation fees'],
      ['foreclosureChargesYn', 'Foreclosure charges'],
      ['processingFeesYn', 'Processing fees'],
      ['stampingFeesYn', 'Stamping fees'],
    ]) {
      validateYesNo(`charges.${field}`, charges[field], label, errors);
    }
  }

  if (stepIndex === 4) {
    const basic = values.basicDetails;
    for (const [field, label, lookupField] of [
      ['termCode', 'Term code', 'termCode'],
      ['borrowerCategory', 'Borrower category', 'borrowerCategory'],
      ['weakerCategory', 'Weaker category', 'weakerCategory'],
      ['priorityCategory', 'Priority category', 'priorityCategory'],
      ['prioritySubCategory', 'Priority sub-category', 'prioritySubCategory'],
      ['typeOfAdvance', 'Type of advance', 'typeOfAdvance'],
      ['natureOfAdvance', 'Nature of advance', 'natureOfAdvance'],
      ['industryType', 'Industry type', 'industryType'],
      ['npaFrequency', 'NPA frequency', 'npaFrequency'],
      ['industrySubType', 'Industry sub-type', 'industrySubType'],
    ]) {
      validateLookupField(`basicDetails.${field}`, basic[field], label, lookupOptions, lookupField, errors);
    }
    for (const field of ['weakerSection', 'womenCategory', 'prioritySector', 'secured']) {
      validateYesNo(`basicDetails.${field}`, basic[field], field.replace(/([A-Z])/g, ' $1'), errors);
    }
    validateCode('basicDetails.purposeCode', basic.purposeCode, 'Purpose code', errors, true);
    validateCode('basicDetails.purposeSubCode', basic.purposeSubCode, 'Purpose sub-code', errors, true);
  }

  if (stepIndex === 5) {
    values.relatedParties.forEach((party) => {
      const hasPartyData = Object.entries(party)
        .some(([field, value]) => field !== 'id' && String(value ?? '').trim());
      if (!hasPartyData) return;
      const prefix = `relatedParties.${party.id}.`;
      if (!hasLookupValue(lookupOptions, 'nameType', party.nameType)) {
        errors[`${prefix}nameType`] = 'Select a name type from the lookup list.';
      }
      validateIdentifier(`${prefix}customerNo`, party.customerNo, 'Customer number', errors);
      if (!hasLookupValue(lookupOptions, 'title', party.salutation)) {
        errors[`${prefix}salutation`] = 'Select a salutation from the lookup list.';
      }
      validateName(`${prefix}firstName`, party.firstName, 'First name', errors, true, MAX_NAME_LENGTH);
      validateName(`${prefix}middleName`, party.middleName, 'Middle name', errors, false, MAX_NAME_LENGTH);
      validateName(`${prefix}lastName`, party.lastName, 'Last name', errors, true, MAX_NAME_LENGTH);
    });
  }

  if (stepIndex === 6) {
    const disbursement = values.disbursement;
    validateLookupField('disbursement.mode', disbursement.mode, 'Disbursement mode', lookupOptions, 'disbursementMode', errors);
  }

  return errors;
}

function getStepErrors(stepIndex, values, lookupOptions = {}) {
  if (stepIndex === 1) return validateNominees(values, lookupOptions);
  const validationStep = VALIDATION_STEP_BY_FORM_STEP[stepIndex];
  return validationStep === null || validationStep === undefined
    ? {}
    : validateStep(validationStep, values, lookupOptions);
}

function LoanField({
  id,
  label,
  value,
  onChange,
  error,
  type = 'text',
  required = false,
  options,
  placeholder,
  list,
  min,
  max,
  maxLength,
  step,
  readOnly = false,
  strictName = false,
  onInvalidNameInput,
  strictCode = false,
  onInvalidCodeInput,
  numericOnly = false,
  onInvalidNumericInput,
  onInvalidLengthInput,
  showRequiredOnBlur = true,
  disabled = false,
}) {
  const [showTouchedRequiredError, setShowTouchedRequiredError] = useState(false);
  const hasError = error || (
    showTouchedRequiredError && required && !String(value ?? '').trim()
  );
  const displayedError = hasError ? `Enter valid ${label}.` : '';
  const handleValueChange = (nextValue) => {
    setShowTouchedRequiredError(false);
    onChange(nextValue);
  };
  const handleChange = (event) => {
    const nextValue = event.target.value;
    if (numericOnly && !/^\d*$/.test(nextValue)) {
      onInvalidNumericInput?.(nextValue);
      return;
    }
    if (strictName && !nameInputPattern.test(nextValue)) {
      onInvalidNameInput?.();
      return;
    }
    if (strictCode && (!codeInputPattern.test(nextValue) || (maxLength && nextValue.length > maxLength))) {
      onInvalidCodeInput?.();
      return;
    }
    if (maxLength && nextValue.length > maxLength) {
      onInvalidLengthInput?.();
      return;
    }
    handleValueChange(nextValue);
  };

  const handleBeforeInput = (event) => {
    if (
      (!strictName && !strictCode && !numericOnly && !maxLength)
      || !event.nativeEvent.inputType?.startsWith('insert')
    ) return;
    const inserted = event.nativeEvent.data;
    if (inserted == null) return;
    const input = event.currentTarget;
    const nextValue = value.slice(0, input.selectionStart)
      + inserted
      + value.slice(input.selectionEnd);
    if (numericOnly && !/^\d+$/.test(inserted)) {
      event.preventDefault();
      onInvalidNumericInput?.(inserted);
      return;
    }
    if (maxLength && nextValue.length > maxLength) {
      event.preventDefault();
      onInvalidLengthInput?.();
      return;
    }
    if (
      strictName
      && !nameInputPattern.test(nextValue)
    ) {
      event.preventDefault();
      onInvalidNameInput?.();
    }
    if (strictCode && (!codeInputPattern.test(nextValue) || (maxLength && nextValue.length > maxLength))) {
      event.preventDefault();
      onInvalidCodeInput?.();
    }
  };

  const handlePaste = (event) => {
    const pasted = event.clipboardData.getData('text');
    const input = event.currentTarget;
    const nextValue = value.slice(0, input.selectionStart)
      + pasted
      + value.slice(input.selectionEnd);
    if (numericOnly && !/^\d*$/.test(pasted)) {
      event.preventDefault();
      onInvalidNumericInput?.(pasted);
      return;
    }
    if (maxLength && nextValue.length > maxLength) {
      event.preventDefault();
      onInvalidLengthInput?.();
      return;
    }
    if (
      strictName
      && !nameInputPattern.test(nextValue)
    ) {
      event.preventDefault();
      onInvalidNameInput?.();
    }
    if (strictCode && (!codeInputPattern.test(nextValue) || (maxLength && nextValue.length > maxLength))) {
      event.preventDefault();
      onInvalidCodeInput?.();
    }
  };
  const handleBlur = (event) => {
    if (showRequiredOnBlur
      && !event.currentTarget.contains(event.relatedTarget)
      && required
      && !String(value ?? '').trim()) {
      setShowTouchedRequiredError(true);
    }
  };

  return (
    <label className="loan-field" htmlFor={id} onBlurCapture={handleBlur}>
      <span>{label}{required ? <> <em>*</em></> : ''}</span>
      {options ? (
        <select
          id={id}
          value={value}
          onChange={(event) => handleValueChange(event.target.value)}
          disabled={readOnly || disabled}
          aria-invalid={Boolean(displayedError)}
          aria-describedby={displayedError ? `${id}-error` : undefined}
          required={required}
        >
          <option value="">{placeholder || '-- Select --'}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      ) : type === 'date' ? (
        <LeadDatePicker
          id={id}
          label={label}
          value={value}
          onChange={handleValueChange}
          min={min}
          max={max}
          required={required}
          disabled={readOnly || disabled}
          invalid={Boolean(displayedError)}
          popupPlacement="side"
        />
      ) : (
        <input
          id={id}
          type={type}
          value={value}
          onChange={handleChange}
          onBeforeInput={handleBeforeInput}
          onPaste={handlePaste}
          placeholder={placeholder}
          list={list}
          min={min}
          max={max}
          maxLength={maxLength}
          step={step}
          readOnly={readOnly}
          disabled={readOnly || disabled}
          inputMode={numericOnly ? 'numeric' : type === 'number' ? 'decimal' : undefined}
          onKeyDown={type === 'number' ? (event) => {
            if (['e', 'E', '+', '-'].includes(event.key)) event.preventDefault();
          } : undefined}
          aria-invalid={Boolean(displayedError)}
          aria-describedby={displayedError ? `${id}-error` : undefined}
          required={required}
        />
      )}
      {displayedError && <span className="field-error" id={`${id}-error`} role="alert">{displayedError}</span>}
    </label>
  );
}

const goldLoanDetailLabels = {
  loanAccountNumber: 'Loan Account Number',
  effectiveDate: 'Effective Date',
  accountStatus: 'Account Status',
  lastTransactionDate: 'Last Transaction Date',
  dpd: 'DPD (Days Past Due)',
  customerId: 'Customer ID',
  title: 'Title',
  firstName: 'First Name',
  middleName: 'Middle Name',
  lastName: 'Last Name',
  productCode: 'Product Code',
  productName: 'Product Description',
  schemeCode: 'Scheme Code',
  schemeDescription: 'Scheme Description',
  modeOfOperation: 'Mode of Operation',
  sanctionLimit: 'Sanction Limit',
  tenureMonths: 'Tenure',
  interestRate: 'Interest Rate',
  sanctionAuthority: 'Sanction Authority',
  instalments: 'Number of Instalments',
  sanctionedDate: 'Sanctioned Date',
  emi: 'EMI',
  instalmentAmount: 'Instalment Amount',
  expiryDate: 'Expiry Date',
  repaymentType: 'Repayment Type',
  customerSourced: 'Customer Sourced',
  repaymentStartDate: 'Repayment Start Date',
  interestPayment: 'Interest Payment',
  accountClosure: 'Account Closure',
  securityId: 'Security ID',
  securityType: 'Security Type',
  valuerCode: 'Valuer Code',
  valuerDescription: 'Valuer Description',
  marginPercent: 'Margin',
  limitAvailable: 'Limit Available for Sanction',
  itemId: 'Inventory Item ID',
  ornamentDescription: 'Ornament Description',
  grossWeight: 'Gross Weight',
  netWeight: 'Net Weight',
  appraisalDate: 'Appraisal Date',
  purity: 'Assessed Purity',
  rate: 'Rate',
  amount: 'Amount',
  limit: 'Item Limit',
  processingFees: 'Processing Fees',
  penalInterestPercent: 'Penal Interest',
  valuationCharges: 'Valuation Charges',
  purposeLoan: 'Purpose of Loan',
  sectorCode: 'Sector Code',
  womenSector: 'Women Sector',
  termCode: 'Term Code',
  subSectorCode: 'Sub-Sector Code',
  accountNumber: 'Account Number',
  accountType: 'Type of Account',
  bankName: 'Bank Name',
  ifscCode: 'IFSC Code',
  mode: 'Mode of Disbursement',
  type: 'Disbursement Type',
  mobileNumber: 'Mobile Number',
};

function hasDetailValue(value) {
  if (typeof value === 'string') return value.trim() !== '';
  if (typeof value === 'number') return Number.isFinite(value);
  return typeof value === 'boolean';
}

function displayGoldLoanValue(value) {
  return hasDetailValue(value) ? String(value) : 'Not Provided';
}

function formatGoldLoanDetail(field, value) {
  if (!hasDetailValue(value)) return 'Not Provided';
  if (field.toLowerCase().includes('date')) return formatApplicationDate(value);
  if (
    ['sanctionLimit', 'instalmentAmount', 'limitAvailable', 'processingFees', 'valuationCharges', 'rate', 'amount', 'limit']
      .includes(field)
  ) {
    return formatAmount(value);
  }
  if (['interestRate', 'marginPercent', 'penalInterestPercent'].includes(field)) {
    return `${value}%`;
  }
  if (['grossWeight', 'netWeight'].includes(field)) return `${value} g`;
  if (field === 'tenureMonths') return `${value} months`;
  return String(value);
}

function getGoldLoanDetailEntries(values, fields) {
  return fields
    .map(([field, label]) => ({
      label: label || goldLoanDetailLabels[field] || field,
      value: formatGoldLoanDetail(field, values[field]),
    }));
}

function GoldLoanDetailSection({ title, entries, children }) {
  if (!entries.length && !children) return null;

  return (
    <section className="gold-view-section">
      <h2>{title}</h2>
      {entries.length > 0 && (
        <dl className="gold-view-detail-grid">
          {entries.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {children}
    </section>
  );
}

export function GoldLoanApplicationView({
  application,
  onBack,
  backLabel = 'Loan Dashboard',
}) {
  const [activeTab, setActiveTab] = useState('overview');
  const form = createApplicationForm(application);
  const applicationId = getApplicationId(application);
  const customerName = getCustomerName(application) === 'Not available'
    ? [form.firstName, form.middleName, form.lastName].filter(Boolean).join(' ')
    : getCustomerName(application);
  const loanType = application.product || application.loanType || 'Gold Loan';
  const loanAmount = formatAmount(form.sanctionLimit || application.amount);
  const populatedParties = form.relatedParties.filter((party) => (
    Object.entries(party).some(([field, value]) => field !== 'id' && hasDetailValue(value))
  ));
  const populatedInventory = form.security.inventoryItems.filter((item) => (
    Object.entries(item).some(([field, value]) => field !== 'id' && hasDetailValue(value))
  ));
  const applicationInfo = getGoldLoanDetailEntries({
    loanAccountNumber: form.loanAccountNumber,
    effectiveDate: form.effectiveDate,
    accountStatus: form.accountStatus,
    lastTransactionDate: form.lastTransactionDate,
    dpd: calculateDaysPastDue(form.lastTransactionDate, getCurrentDateString()),
  }, [
    ['loanAccountNumber'],
    ['effectiveDate'],
    ['accountStatus'],
    ['lastTransactionDate'],
    ['dpd'],
  ]);
  const overviewDetails = [
    { label: 'Application ID', value: applicationId },
    { label: 'Customer', value: customerName },
    ...getGoldLoanDetailEntries(form, [['customerId']]),
    { label: 'Loan Amount', value: loanAmount },
    { label: 'Loan Type', value: loanType },
    ...applicationInfo.slice(0, 1),
    ...(hasDetailValue(application.branch) ? [{ label: 'Branch', value: application.branch }] : []),
    ...(hasDetailValue(application.status)
      ? [{ label: 'Current Status', value: getStatusLabel(application.status) }]
      : []),
    ...getGoldLoanDetailEntries(form, [
      ['productName'],
      ['schemeCode'],
      ['interestRate'],
      ['tenureMonths'],
    ]),
  ];
  const applicationInformation = [
    ...applicationInfo,
    ...(hasDetailValue(application.applicationDate || application.createdAt || application.date)
      ? [{
        label: 'Application Date',
        value: formatApplicationDate(application.applicationDate || application.createdAt || application.date),
      }]
      : []),
    ...(hasDetailValue(application.updated)
      ? [{ label: 'Last Updated', value: application.updated }]
      : []),
    ...(hasDetailValue(application.branch) ? [{ label: 'Branch', value: application.branch }] : []),
    ...(hasDetailValue(application.status)
      ? [{ label: 'Application Status', value: getStatusLabel(application.status) }]
      : []),
  ];
  const borrowerDetails = getGoldLoanDetailEntries(form, [
    ['customerId'],
    ['title'],
    ['firstName'],
    ['middleName'],
    ['lastName'],
  ]);
  const productDetails = getGoldLoanDetailEntries(form, [
    ['productCode'],
    ['productName'],
    ['schemeCode'],
    ['schemeDescription'],
    ['modeOfOperation'],
  ]);
  const securityDetails = getGoldLoanDetailEntries(form.security, [
    ['securityId'],
    ['securityType'],
    ['valuerCode'],
    ['valuerDescription'],
    ['marginPercent'],
    ['limitAvailable'],
  ]);
  const financialDetails = getGoldLoanDetailEntries(form, [
    ['sanctionLimit'],
    ['tenureMonths'],
    ['interestRate'],
    ['sanctionAuthority'],
    ['instalments'],
    ['sanctionedDate'],
    ['emi'],
    ['instalmentAmount'],
    ['expiryDate'],
    ['repaymentType'],
    ['customerSourced'],
    ['repaymentStartDate'],
    ['interestPayment'],
    ['accountClosure'],
  ]);
  const chargeDetails = getGoldLoanDetailEntries(form.charges, [
    ['sanctionLimit'],
    ['tenureMonths', 'Tenure'],
    ['processingFees'],
    ['valuationCharges'],
    ['penalInterestPercent'],
  ]);
  const basicDetails = getGoldLoanDetailEntries(form.basicDetails, [
    ['purposeLoan'],
    ['sectorCode'],
    ['womenSector'],
    ['termCode'],
    ['subSectorCode'],
  ]);
  const bankDetails = getGoldLoanDetailEntries(form.disbursement, [
    ['accountNumber'],
    ['accountType'],
    ['bankName'],
    ['ifscCode'],
    ['mode'],
    ['type'],
    ['amount', 'Disbursement Amount'],
    ['mobileNumber'],
  ]);
  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'borrower', label: 'Borrower Details' },
    { id: 'security', label: 'Security Details' },
    { id: 'loan', label: 'Loan Details' },
    { id: 'charges', label: 'Charges & Fees' },
    { id: 'basic', label: 'Basic Details' },
    { id: 'related', label: 'Related Party' },
    { id: 'disbursement', label: 'Disbursement' },
  ];
  useEffect(() => {
    setActiveTab('overview');
  }, [applicationId]);

  const handleTabKeyDown = (event) => {
    const currentIndex = tabs.findIndex((tab) => tab.id === activeTab);
    let targetIndex = currentIndex;
    if (event.key === 'ArrowRight') targetIndex = (currentIndex + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') targetIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') targetIndex = 0;
    else if (event.key === 'End') targetIndex = tabs.length - 1;
    else return;

    event.preventDefault();
    setActiveTab(tabs[targetIndex].id);
    event.currentTarget.parentElement
      ?.querySelectorAll('[role="tab"]')
      [targetIndex]?.focus();
  };

  return (
    <AppShell title={`View: ${getApplicationId(application)}`}>
      <div className="gold-view-page">
        <PageHeader
          title="View Gold Loan Application"
          description={`Application ID: ${getApplicationId(application)}`}
          action={(
            <button
              className="icon-button loan-dashboard-back"
              type="button"
              onClick={onBack}
              aria-label={`Back to ${backLabel}`}
              title={`Back to ${backLabel}`}
            >
              <ArrowLeft size={19} aria-hidden="true" />
            </button>
          )}
        />
        <Card className="gold-view-card">
          <div className="gold-view-summary" aria-label="Application summary">
            <div className="gold-view-summary-item gold-view-summary-customer">
              <span>Customer</span><strong>{customerName || 'Not provided'}</strong>
            </div>
            <div className="gold-view-summary-item gold-view-summary-amount">
              <span>Loan Amount</span><strong>{loanAmount}</strong>
            </div>
            <div className="gold-view-summary-item">
              <span>Loan Type</span><strong>{loanType}</strong>
            </div>
            <div className="gold-view-summary-item">
              <span>Branch</span><strong>{application.branch || 'Not provided'}</strong>
            </div>
            <div className="gold-view-summary-item">
              <span>Status</span>
              <strong>
                <span className={`gold-view-status ${getStatusClass(application.status)}`}>
                  {getStatusLabel(application.status)}
                </span>
              </strong>
            </div>
            <div className="gold-view-summary-item">
              <span>Loan Account</span>
              <strong>{form.loanAccountNumber || 'Not provided'}</strong>
            </div>
          </div>

          <nav className="gold-view-tabs" role="tablist" aria-label="Application details sections">
            {tabs.map((tab) => (
              <button
                className={`gold-view-tab ${activeTab === tab.id ? 'active' : ''}`}
                id={`gold-view-tab-${tab.id}`}
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                aria-controls="gold-view-tabpanel"
                tabIndex={activeTab === tab.id ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={handleTabKeyDown}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          <div
            className="gold-view-tabpanel"
            id="gold-view-tabpanel"
            role="tabpanel"
            aria-labelledby={`gold-view-tab-${activeTab}`}
            tabIndex={0}
          >
            {activeTab === 'overview' && (
              <GoldLoanDetailSection title="Application Overview" entries={overviewDetails}>
                <div className="gold-view-overview-caption">
                  Select a section above to review the complete application details.
                </div>
              </GoldLoanDetailSection>
            )}
            {activeTab === 'borrower' && (
              <>
                <GoldLoanDetailSection title="Application Information" entries={applicationInformation} />
                <GoldLoanDetailSection title="Borrower Details" entries={borrowerDetails} />
              </>
            )}
            {activeTab === 'security' && (
              <GoldLoanDetailSection title="Security Details" entries={securityDetails}>
                {populatedInventory.length > 0 && (
                  <div className="gold-view-table-wrap">
                    <table className="gold-view-table">
                      <thead>
                        <tr>
                          <th scope="col">Item ID</th>
                          <th scope="col">Ornament</th>
                          <th scope="col">Gross Weight</th>
                          <th scope="col">Net Weight</th>
                          <th scope="col">Appraisal Date</th>
                          <th scope="col">Purity</th>
                          <th scope="col">Rate</th>
                          <th scope="col">Appraised Value</th>
                          <th scope="col">Eligible Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {populatedInventory.map((item, index) => (
                          <tr key={item.id || `inventory-${index}`}>
                            <td>{displayGoldLoanValue(item.itemId)}</td>
                            <td>{displayGoldLoanValue(item.ornamentDescription)}</td>
                            <td>{hasDetailValue(item.grossWeight) ? `${item.grossWeight} g` : 'Not Provided'}</td>
                            <td>{hasDetailValue(item.netWeight) ? `${item.netWeight} g` : 'Not Provided'}</td>
                            <td>{hasDetailValue(item.appraisalDate) ? formatApplicationDate(item.appraisalDate) : 'Not Provided'}</td>
                            <td>{displayGoldLoanValue(item.purity)}</td>
                            <td>{hasDetailValue(item.rate) ? formatAmount(item.rate) : 'Not Provided'}</td>
                            <td>{hasDetailValue(item.amount) ? formatAmount(item.amount) : 'Not Provided'}</td>
                            <td>{hasDetailValue(item.limit) ? formatAmount(item.limit) : 'Not Provided'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {populatedInventory.length === 0 && (
                  <p className="gold-view-empty">No security inventory items have been provided.</p>
                )}
              </GoldLoanDetailSection>
            )}
            {activeTab === 'loan' && (
              <>
                <GoldLoanDetailSection title="Product and Scheme Details" entries={productDetails} />
                <GoldLoanDetailSection title="Loan and Repayment Details" entries={financialDetails} />
              </>
            )}
            {activeTab === 'charges' && (
              <GoldLoanDetailSection title="Charges and Fees" entries={chargeDetails} />
            )}
            {activeTab === 'basic' && (
              <GoldLoanDetailSection title="Basic Details" entries={basicDetails} />
            )}
            {activeTab === 'related' && (
              <GoldLoanDetailSection title="Related Parties" entries={[]}>
                {populatedParties.length > 0 && (
                  <div className="gold-view-table-wrap">
                    <table className="gold-view-table">
                      <thead>
                        <tr>
                          <th scope="col">Party Type</th>
                          <th scope="col">Customer Number</th>
                          <th scope="col">Title</th>
                          <th scope="col">First Name</th>
                          <th scope="col">Middle Name</th>
                          <th scope="col">Last Name</th>
                        </tr>
                      </thead>
                      <tbody>
                        {populatedParties.map((party, index) => (
                          <tr key={party.id || `party-${index}`}>
                            <td>{party.nameType || '—'}</td>
                            <td>{party.customerNo || '—'}</td>
                            <td>{party.salutation || '—'}</td>
                            <td>{party.firstName || '—'}</td>
                            <td>{party.middleName || '—'}</td>
                            <td>{party.lastName || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {populatedParties.length === 0 && (
                  <p className="gold-view-empty">No related parties have been provided.</p>
                )}
              </GoldLoanDetailSection>
            )}
            {activeTab === 'disbursement' && (
              <GoldLoanDetailSection title="Disbursement and Bank Details" entries={bankDetails} />
            )}
          </div>
          {!application.goldLoanForm && (
            <p className="gold-view-readonly-note">
              This development record contains dashboard details only; no additional Gold Loan form data is saved yet.
            </p>
          )}
          <p className="gold-view-readonly-note">This application is read-only.</p>
        </Card>
        <style jsx>{`
          .gold-view-page { min-width: 0; }
          :global(.gold-view-card) {
            min-width: 0;
            padding: 22px;
          }
          :global(.loan-dashboard-back) {
            width: 40px;
            height: 40px;
            border: 1px solid #dfe8e8;
            border-radius: 8px;
            background: #fff;
            transition: background .16s ease, border-color .16s ease, color .16s ease;
          }
          :global(.loan-dashboard-back:hover) {
            border-color: #b8d4cf;
            color: #165f5c;
            background: #edf6f4;
          }
          .gold-view-page :global(.page-header) {
            align-items: flex-start;
            margin-bottom: 22px;
          }
          .gold-view-page :global(.page-header h1) {
            margin-bottom: 5px;
            color: #173e46;
            font-size: 25px;
          }
          .gold-view-page :global(.page-header p) {
            color: #718185;
            font-size: 12px;
          }
          .gold-view-summary {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 11px;
            padding-bottom: 18px;
            border-bottom: 1px solid #e8eeee;
          }
          .gold-view-summary-item {
            min-width: 0;
            display: flex;
            flex-direction: column;
            align-items: flex-start;
            justify-content: center;
            gap: 7px;
            min-height: 82px;
            padding: 13px 15px;
            border: 1px solid #e5ecec;
            border-radius: 8px;
            background: #fcfdfd;
            box-shadow: 0 2px 7px rgb(23 63 73 / 3%);
            transition: border-color .16s ease, box-shadow .16s ease, transform .16s ease;
          }
          .gold-view-summary-item:hover {
            border-color: #c9dedb;
            box-shadow: 0 4px 12px rgb(23 63 73 / 6%);
            transform: translateY(-1px);
          }
          .gold-view-summary-item > span {
            color: #718185;
            font-size: 11px;
            font-weight: 600;
            line-height: 1.35;
          }
          .gold-view-summary-item strong {
            max-width: 100%;
            overflow-wrap: anywhere;
            color: #34565b;
            font-size: 13px;
            font-weight: 700;
            line-height: 1.45;
          }
          .gold-view-summary-customer { border-left: 3px solid #5b9c91; }
          .gold-view-summary-amount { border-left: 3px solid #7195b4; }
          .gold-view-summary-amount strong { color: #173f49; font-size: 15px; }
          .gold-view-status {
            display: inline-flex;
            align-items: center;
            min-height: 24px;
            padding: 5px 9px;
            border-radius: 20px;
            color: #617377;
            background: #eef2f2;
            font-size: 11px;
            font-weight: 700;
            line-height: 1;
            white-space: normal;
          }
          .gold-view-status.approved, .gold-view-status.disbursed { color: #31815e; background: #e7f3eb; }
          .gold-view-status.pending, .gold-view-status.awaiting-kyc, .gold-view-status.returned { color: #a16f35; background: #fbf1e2; }
          .gold-view-status.under-review { color: #4d7c9f; background: #eaf1f7; }
          .gold-view-status.rejected { color: #a95757; background: #faeaea; }
          .gold-view-tabs {
            display: flex;
            gap: 5px;
            width: 100%;
            margin: 18px 0 14px;
            padding: 5px;
            overflow-x: auto;
            border: 1px solid #e3ebea;
            border-radius: 9px;
            background: #f7faf9;
            scrollbar-width: thin;
            scrollbar-color: #bdcfcc transparent;
          }
          .gold-view-tab {
            flex: 0 0 auto;
            min-height: 37px;
            padding: 8px 13px;
            border: 1px solid transparent;
            border-radius: 6px;
            color: #65777a;
            background: transparent;
            font-size: 11px;
            font-weight: 600;
            white-space: nowrap;
            transition: color .16s ease, background .16s ease, border-color .16s ease;
          }
          .gold-view-tab:hover {
            border-color: #d7e6e3;
            color: #165f5c;
            background: #edf6f4;
          }
          .gold-view-tab.active {
            border-color: #c5ddda;
            color: #145e5b;
            background: #e8f3f1;
            box-shadow: inset 0 -2px 0 #177e7a;
            font-weight: 700;
          }
          .gold-view-tab:focus-visible {
            outline: 3px solid rgb(23 126 122 / 22%);
            outline-offset: 1px;
          }
          .gold-view-tabpanel { min-width: 0; }
          .gold-view-tabpanel:focus-visible {
            outline: 2px solid rgb(23 126 122 / 28%);
            outline-offset: 3px;
          }
          .gold-view-tabpanel :global(.gold-view-section + .gold-view-section) { margin-top: 13px; }
          :global(.gold-view-section) {
            min-width: 0;
            padding: 17px;
            border: 1px solid #e2eaea;
            border-radius: 9px;
            background: #fff;
            box-shadow: 0 2px 8px rgb(23 63 73 / 3%);
          }
          :global(.gold-view-section h2) {
            margin: 0 0 13px;
            padding-bottom: 10px;
            border-bottom: 1px solid #edf2f1;
            color: #173e46;
            font: 700 14px Manrope, sans-serif;
          }
          :global(.gold-view-detail-grid) {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 9px;
            margin: 0;
          }
          :global(.gold-view-detail-grid > div) {
            min-width: 0;
            padding: 10px 11px;
            border: 1px solid #edf2f1;
            border-radius: 7px;
            background: #fbfdfd;
          }
          :global(.gold-view-detail-grid dt) {
            margin-bottom: 5px;
            color: #718185;
            font-size: 11px;
            line-height: 1.4;
          }
          :global(.gold-view-detail-grid dd) {
            margin: 0;
            overflow-wrap: anywhere;
            color: #34565b;
            font-size: 12px;
            font-weight: 650;
            line-height: 1.5;
          }
          .gold-view-overview-caption {
            margin-top: 13px;
            color: #718185;
            font-size: 11px;
          }
          .gold-view-table-wrap {
            width: 100%;
            margin-top: 15px;
            overflow-x: auto;
            border: 1px solid #e7eeed;
            border-radius: 7px;
          }
          .gold-view-table {
            width: 100%;
            min-width: 780px;
            border-collapse: collapse;
            color: #405d61;
            font-size: 11px;
            text-align: left;
          }
          .gold-view-table th {
            padding: 11px 12px;
            border: 0;
            border-bottom: 1px solid #e7eeed;
            color: #718185;
            background: #f7faf9;
            font-size: 9px;
            letter-spacing: .45px;
            text-transform: uppercase;
            white-space: nowrap;
          }
          .gold-view-table td {
            padding: 11px 12px;
            border-bottom: 1px solid #edf2f1;
            color: #34565b;
            line-height: 1.45;
            vertical-align: top;
          }
          .gold-view-table tbody tr:last-child td { border-bottom: 0; }
          .gold-view-table tbody tr:hover { background: #fbfdfd; }
          .gold-view-empty {
            margin: 14px 0 0;
            padding: 18px;
            border: 1px dashed #dce7e5;
            border-radius: 7px;
            color: #718185;
            font-size: 12px;
            text-align: center;
          }
          .gold-view-readonly-note {
            margin: 15px 0 0;
            color: #718185;
            font-size: 11px;
          }
          @media (max-width: 850px) {
            .gold-view-summary { grid-template-columns: repeat(2, minmax(0, 1fr)); }
            :global(.gold-view-detail-grid) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          }
          @media (max-width: 520px) {
            :global(.gold-view-card) { padding: 14px; }
            .gold-view-summary { grid-template-columns: 1fr; }
            .gold-view-page :global(.page-header) { align-items: center; gap: 12px; }
            .gold-view-page :global(.page-header h1) { font-size: 21px; }
            .gold-view-tabs { margin-top: 14px; }
            .gold-view-tab { min-height: 35px; padding: 7px 11px; }
            :global(.gold-view-detail-grid) { grid-template-columns: 1fr; }
            :global(.gold-view-section) { padding: 14px; }
          }
        `}</style>
      </div>
    </AppShell>
  );
}

export function LoanApplicationFormPage({
  onBack,
  application,
  onSave,
  onCreate,
  readOnly = false,
  backLabel = 'Loan Dashboard',
}) {
  const router = useRouter();
  const isEditMode = Boolean(application);
  const [form, setForm] = useState(() => (
    application ? createApplicationForm(application) : createInitialForm()
  ));
  const [currentStep, setCurrentStep] = useState(0);
  const [validationErrors, setValidationErrors] = useState({});
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);
  const [touchedDisbursementFields, setTouchedDisbursementFields] = useState(() => new Set());
  const [products, setProducts] = useState([]);
  const [productsError, setProductsError] = useState('');
  const [branchOptions, setBranchOptions] = useState([]);
  const [branchError, setBranchError] = useState('');
  const [lookupOptions, setLookupOptions] = useState({});
  const [lookupsLoading, setLookupsLoading] = useState(true);
  const [lookupError, setLookupError] = useState('');
  const [partyToDelete, setPartyToDelete] = useState(null);
  const [showFrontendSuccess, setShowFrontendSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isConfirmingNext, setIsConfirmingNext] = useState(false);
  const [isFormDirty, setIsFormDirty] = useState(false);
  const [saveError, setSaveError] = useState('');
  const nextNomineeId = useRef(form.nominees.reduce((highestId, nominee) => {
    const match = /^nominee-(\d+)$/.exec(nominee.id);
    return match ? Math.max(highestId, Number(match[1])) : highestId;
  }, 0));
  const nextPartyId = useRef(form.relatedParties.reduce((highestId, party) => {
    const match = /^party-(\d+)$/.exec(party.id);
    return match ? Math.max(highestId, Number(match[1])) : highestId;
  }, 0));
  const nextInventoryId = useRef(form.security.inventoryItems.reduce((highestId, item) => {
    const match = /^inventory-(\d+)$/.exec(item.id);
    return match ? Math.max(highestId, Number(match[1])) : highestId;
  }, 0));
  const cancelDeleteButtonRef = useRef(null);
  const confirmDeleteButtonRef = useRef(null);
  const successNavigationTimeout = useRef(null);
  const getGoldLookupOptions = (field, currentValue) => (
    withCurrentLookupValue(lookupOptions[field] || [], currentValue)
  );
  const isGoldLookupDisabled = (field) => lookupsLoading || !lookupOptions[field]?.length;
  const getLookupOptionsOrText = (field, currentValue) => (
    lookupOptions[field]?.length ? getGoldLookupOptions(field, currentValue) : undefined
  );
  const getBranchOptions = (currentValue) => (
    branchOptions.length ? withCurrentLookupValue(branchOptions, currentValue) : undefined
  );
  const productCodeOptions = products
    .filter((product) => product.code)
    .map((product) => ({
      value: String(product.code),
      label: `${product.code} - ${product.name}`,
    }));

  useEffect(() => () => {
    if (successNavigationTimeout.current) {
      window.clearTimeout(successNavigationTimeout.current);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadProducts() {
      let accessToken;
      try {
        const authData = JSON.parse(window.localStorage.getItem('authData') || '{}');
        accessToken = authData.accessToken;
      } catch {
        setProductsError('Product suggestions could not be loaded. You can enter product details manually.');
        return;
      }

      try {
        const result = await getLoanProducts(controller.signal, accessToken);
        if (!controller.signal.aborted) setProducts(Array.isArray(result) ? result : []);
      } catch {
        if (!controller.signal.aborted) {
          setProductsError('Product suggestions could not be loaded. You can enter product details manually.');
        }
      }
    }

    loadProducts();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getBankBranches(controller.signal)
      .then((branches) => {
        if (controller.signal.aborted) return;
        setBranchOptions(branches
          .filter((branch) => branch?.branchCode)
          .map((branch) => ({
            value: String(branch.branchCode),
            label: branch.branchName
              ? `${branch.branchName} (${branch.branchCode})`
              : String(branch.branchCode),
          })));
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setBranchError(error instanceof Error ? error.message : 'Branch options could not be loaded.');
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadGoldLoanLookups() {
      try {
        const lookupTypes = (await getLookupTypes(controller.signal))
          .filter((lookup) => lookup.status === 'Active');
        const optionsByField = {};
        const unavailable = [];

        Object.entries(GOLD_FORM_LOOKUPS).forEach(([field, definition]) => {
          const lookup = lookupTypes.find((item) => (
            [item.code, item.name, item.description]
              .some((value) => definition.aliases.includes(normalizeLookupName(value)))
          ));
          if (!lookup) {
            optionsByField[field] = [];
            if (!definition.optional) unavailable.push(definition.label);
            return;
          }

          const subLookups = Array.isArray(lookup.subLookups) ? lookup.subLookups : [];
          optionsByField[field] = subLookups
            .filter((option) => {
              const status = String(option.status ?? '').toUpperCase();
              return status ? status === 'ACTIVE' : option.isActive !== false;
            })
            .map((option) => {
              const code = option.code || option.subLookupCode || option.sub_lookup_code || '';
              const name = option.name || option.subLookupName || option.sub_lookup_name || '';
              const description = option.description
                || option.subLookupDescription
                || option.sub_lookup_description
                || '';
              return {
                value: definition.useCodeValue && code ? code : name || code || description,
                label: description || name || code,
              };
            })
            .filter((option) => option.value && option.label);
          if (!optionsByField[field].length && !definition.optional) unavailable.push(definition.label);
        });

        if (!controller.signal.aborted) {
          setLookupOptions(optionsByField);
          setLookupError(unavailable.length
            ? `Lookup options are unavailable for: ${unavailable.join(', ')}.`
            : '');
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setLookupError(error instanceof Error ? error.message : 'Unable to load gold loan lookup options.');
        }
      } finally {
        if (!controller.signal.aborted) setLookupsLoading(false);
      }
    }

    loadGoldLoanLookups();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!partyToDelete) return undefined;
    cancelDeleteButtonRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setPartyToDelete(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [partyToDelete]);

  const updateForm = (nextForm, fieldKeys = [], stepIndex = VALIDATION_STEP_BY_FORM_STEP[currentStep]) => {
    setForm(nextForm);
    setIsFormDirty(true);
    setShowFrontendSuccess(false);
    if (!fieldKeys.length) return;
    const stepErrors = stepIndex === null || stepIndex === undefined
      ? {}
      : validateStep(stepIndex, nextForm, lookupOptions);
    setValidationErrors((previousErrors) => {
      const nextErrors = { ...previousErrors };
      fieldKeys.forEach((key) => {
        if (stepErrors[key]) nextErrors[key] = stepErrors[key];
        else delete nextErrors[key];
      });
      return nextErrors;
    });
  };

  const updateField = (field, value) => {
    const nextForm = { ...form, [field]: value };
    const fieldKeys = [field];

    if (field === 'lastTransactionDate') {
      nextForm.dpd = calculateDaysPastDue(value, getCurrentDateString());
      fieldKeys.push('dpd');
    }

    if (field === 'effectiveDate') {
      fieldKeys.push('lastTransactionDate');
    }

    if (field === 'sanctionLimit') {
      nextForm.charges = { ...form.charges, sanctionLimit: value };
      fieldKeys.push('charges.sanctionLimit');
    }

    if (field === 'tenureMonths') {
      nextForm.charges = { ...form.charges, tenureMonths: value };
      nextForm.expiryDate = calculateGoldLoanExpiryDate(nextForm);
      fieldKeys.push('charges.tenureMonths', 'expiryDate');
    }

    if (field === 'interestRate' || field === 'offsetRate') {
      nextForm.totalInterestRate = calculateTotalInterestRate(
        field === 'interestRate' ? value : form.interestRate,
        field === 'offsetRate' ? value : form.offsetRate,
      );
      fieldKeys.push('totalInterestRate');
    }

    if (field === 'sanctionedDate') {
      nextForm.expiryDate = calculateGoldLoanExpiryDate(nextForm);
      fieldKeys.push('expiryDate');
    }

    const validationStep = ['customerId', 'branch', 'effectiveDate'].includes(field)
      ? 0
      : VALIDATION_STEP_BY_FORM_STEP[currentStep];
    updateForm(nextForm, fieldKeys, validationStep);
  };

  const updateParty = (partyId, field, value) => {
    updateForm({
      ...form,
      relatedParties: form.relatedParties.map((party) => (
        party.id === partyId ? { ...party, [field]: value } : party
      )),
    }, [`relatedParties.${partyId}.${field}`], 5);
  };

  const isRelatedPartyComplete = (party) => {
    const requiredFields = ['nameType', 'customerNo', 'salutation', 'firstName', 'lastName'];
    if (!requiredFields.every((field) => String(party[field] ?? '').trim())) return false;
    return Object.keys(validateStep(5, { ...form, relatedParties: [party] }, lookupOptions)).length === 0;
  };
  const canAddRelatedParty = form.relatedParties.length === 0
    || form.relatedParties.every(isRelatedPartyComplete);

  const addRelatedParty = () => {
    if (!canAddRelatedParty) return;
    nextPartyId.current += 1;
    updateForm({
      ...form,
      relatedParties: [
        ...form.relatedParties,
        {
          id: `party-${nextPartyId.current}`,
          nameType: '',
          customerNo: '',
          salutation: '',
          firstName: '',
          middleName: '',
          lastName: '',
        },
      ],
    });
  };

  const removeRelatedParty = (partyId) => {
    const nextForm = {
      ...form,
      relatedParties: form.relatedParties.filter((party) => party.id !== partyId),
    };
    setForm(nextForm);
    setIsFormDirty(true);
    setShowFrontendSuccess(false);
    setValidationErrors((errors) => Object.fromEntries(
      Object.entries(errors).filter(([key]) => !key.startsWith(`relatedParties.${partyId}.`)),
    ));
  };

  const confirmRemoveRelatedParty = () => {
    if (!partyToDelete) return;
    removeRelatedParty(partyToDelete);
    setPartyToDelete(null);
  };

  const trapDeleteDialogFocus = (event) => {
    if (event.key !== 'Tab') return;
    if (event.shiftKey && document.activeElement === cancelDeleteButtonRef.current) {
      event.preventDefault();
      confirmDeleteButtonRef.current?.focus();
    } else if (!event.shiftKey && document.activeElement === confirmDeleteButtonRef.current) {
      event.preventDefault();
      cancelDeleteButtonRef.current?.focus();
    }
  };

  const goToPreviousStep = () => {
    setValidationErrors({});
    setCurrentStep((step) => Math.max(step - 1, 0));
    setShowFrontendSuccess(false);
  };

  const goToNextStep = async () => {
    if (isConfirmingNext || currentStep >= steps.length - 1) return;

    const stepErrors = getStepErrors(currentStep, form, lookupOptions);
    if (Object.keys(stepErrors).length > 0) {
      setValidationErrors(stepErrors);
      return;
    }

    setIsConfirmingNext(true);
    try {
      if (
        !isEditMode
        && !(await confirmAction({
          title: 'Continue application',
          message: `Continue to ${steps[currentStep + 1]}?`,
          confirmLabel: 'Continue',
          finalMessage: 'Please confirm again to continue.',
        }))
      ) {
        return;
      }

      setValidationErrors({});
      setCurrentStep((step) => Math.min(step + 1, steps.length - 1));
      setShowFrontendSuccess(false);
    } finally {
      setIsConfirmingNext(false);
    }
  };

  const handleCancel = () => handleReturnToDashboard();
  const renderStepOk = () => (
    !readOnly && currentStep < steps.length - 1 ? (
      <div className="gold-section-ok-row gold-next-step-ok-row">
        <button
          className="loan-secondary-btn"
          type="button"
          onClick={goToNextStep}
          disabled={isConfirmingNext}
        >
          {isConfirmingNext ? 'Confirming...' : 'OK'}
        </button>
      </div>
    ) : null
  );

  const renderSectionContext = (fields, className = '') => (
    <div className={`loan-form-grid gold-section-context ${className}`}>
      {fields.map((field) => (
        <LoanField
          key={field.id}
          id={`context-${currentStep}-${field.id}`}
          label={field.label}
          value={field.value ?? ''}
          onChange={field.onChange || (() => {})}
          error={field.error}
          options={field.options}
          type={field.type || 'text'}
          readOnly={field.readOnly ?? true}
          required={field.required || false}
          placeholder={field.placeholder}
          maxLength={field.maxLength}
          strictCode={field.strictCode}
          onInvalidCodeInput={field.onInvalidCodeInput}
        />
      ))}
    </div>
  );

  const selectProductCode = (code) => {
    const matchedProduct = products.find((product) => String(product.code) === code);
    updateForm({
      ...form,
      productCode: code,
      productName: matchedProduct?.name || form.productName,
    }, ['productCode', 'productName'], 0);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (readOnly) return;
    if (isSubmitting) return;
    setHasAttemptedSubmit(true);

    const allErrors = steps.reduce((errors, _, index) => (
      { ...errors, ...getStepErrors(index, form, lookupOptions) }
    ), {});
    setValidationErrors(allErrors);

    if (Object.keys(allErrors).length > 0) {
      const invalidStep = steps.findIndex((_, index) => (
        Object.keys(getStepErrors(index, form, lookupOptions)).length > 0
      ));
      setCurrentStep(invalidStep >= 0 ? invalidStep : 0);
      return;
    }

    if (isEditMode) {
      if (typeof onSave !== 'function') {
        setSaveError('Changes could not be saved because the local save handler is unavailable.');
        return;
      }

      setIsSubmitting(true);
      setSaveError('');
      try {
        const customerName = [form.firstName, form.middleName, form.lastName]
          .filter(Boolean)
          .join(' ')
          .trim();
        await onSave({
          ...application,
          ...(customerName ? { customer: customerName, customerName } : {}),
          ...(form.sanctionLimit ? { amount: String(form.sanctionLimit) } : {}),
          branch: form.branch,
          goldLoanForm: form,
        });
        setIsFormDirty(false);
        setShowFrontendSuccess(true);
      } catch (error) {
        setSaveError(
          `Changes could not be saved${error instanceof Error ? `: ${error.message}` : '.'}`,
        );
        setShowFrontendSuccess(false);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (typeof onCreate === 'function') {
      setIsSubmitting(true);
      setSaveError('');
      try {
        await onCreate(form);
        setIsFormDirty(false);
        setShowFrontendSuccess(true);
        successNavigationTimeout.current = window.setTimeout(
          () => router.push('/gold_loan_application'),
          1500,
        );
      } catch (error) {
        setSaveError(
          `Application could not be saved${error instanceof Error ? `: ${error.message}` : '.'}`,
        );
        setShowFrontendSuccess(false);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    setSaveError('Application could not be submitted because the save handler is unavailable.');
    setShowFrontendSuccess(false);
    setIsSubmitting(false);
  };

  const selectProduct = (name) => {
    const matchedProduct = products.find(
      (product) => String(product.name ?? '').toLowerCase() === name.trim().toLowerCase(),
    );
    const fieldKeys = ['productName'];
    if (matchedProduct) fieldKeys.push('productCode');
    updateForm({
      ...form,
      productName: name,
      ...(matchedProduct ? { productCode: String(matchedProduct.id ?? '') } : {}),
    }, fieldKeys, 0);
  };

  const relatedPartyError = (party, field) => (
    validationErrors[`relatedParties.${party.id}.${field}`]
  );

  const invalidNameInput = (field) => {
    setValidationErrors((errors) => ({ ...errors, [field]: nameError }));
  };

  const invalidCodeInput = (field) => {
    if (field.startsWith('disbursement.')) {
      setTouchedDisbursementFields((fields) => new Set([...fields, field.slice('disbursement.'.length)]));
    }
    setValidationErrors((errors) => ({
      ...errors,
      [field]: 'Use letters, numbers, hyphens, and underscores only.',
    }));
  };

  const invalidNumericInput = (field, attemptedValue) => {
    if (field.startsWith('disbursement.')) {
      setTouchedDisbursementFields((fields) => new Set([...fields, field.slice('disbursement.'.length)]));
    }
    const message = /\p{L}/u.test(attemptedValue)
      ? 'Only numeric values are allowed.'
      : 'Special characters are not allowed.';
    setValidationErrors((errors) => ({
      ...errors,
      [field]: message,
    }));
  };

  const invalidAccountNumberLengthInput = () => {
    setTouchedDisbursementFields((fields) => new Set([...fields, 'accountNumber']));
    setValidationErrors((errors) => ({
      ...errors,
      'disbursement.accountNumber': 'Account number cannot exceed 18 digits.',
    }));
  };

  const invalidLengthInput = (field, label, maxLength) => {
    if (field.startsWith('disbursement.')) {
      setTouchedDisbursementFields((fields) => new Set([...fields, field.slice('disbursement.'.length)]));
    }
    setValidationErrors((errors) => ({
      ...errors,
      [field]: `${label} must be ${maxLength} characters or fewer.`,
    }));
  };

  const updateSectionField = (section, field, value) => {
    const nextForm = {
      ...form,
      [section]: { ...form[section], [field]: value },
    };
    if (section === 'disbursement') {
      setTouchedDisbursementFields((fields) => new Set([...fields, field]));
    }
    updateForm(nextForm, [`${section}.${field}`]);
  };

  const updateNominee = (nomineeId, field, value) => {
    const nominees = form.nominees.map((nominee) => (
      nominee.id === nomineeId ? { ...nominee, [field]: value } : nominee
    ));
    const nextForm = { ...form, nominees };
    setForm(nextForm);
    setIsFormDirty(true);
    setShowFrontendSuccess(false);
    const errors = validateNominees(nextForm, lookupOptions);
    setValidationErrors((previousErrors) => ({
      ...Object.fromEntries(
        Object.entries(previousErrors).filter(([key]) => !key.startsWith('nominees')),
      ),
      ...errors,
    }));
  };

  const addNominee = () => {
    nextNomineeId.current += 1;
    setForm((current) => ({
      ...current,
      nominees: [...current.nominees, createNominee(`nominee-${nextNomineeId.current}`)],
    }));
    setIsFormDirty(true);
    setShowFrontendSuccess(false);
  };

  const removeNominee = (nomineeId) => {
    const remaining = form.nominees.filter((nominee) => nominee.id !== nomineeId);
    const nextForm = {
      ...form,
      nominees: remaining.length ? remaining : [createNominee('nominee-1')],
    };
    setForm(nextForm);
    setIsFormDirty(true);
    setShowFrontendSuccess(false);
    setValidationErrors((previousErrors) => ({
      ...Object.fromEntries(
        Object.entries(previousErrors).filter(([key]) => !key.startsWith(`nominees.${nomineeId}.`)),
      ),
      ...validateNominees(nextForm, lookupOptions),
    }));
  };

  const nomineeFieldError = (nominee, field) => (
    validationErrors[`nominees.${nominee.id}.${field}`]
  );

  const disbursementFieldError = (field) => (
    hasAttemptedSubmit || touchedDisbursementFields.has(field)
      ? validationErrors[`disbursement.${field}`]
      : undefined
  );

  const updateInventoryItem = (index, field, value) => {
    const inventoryItems = form.security.inventoryItems.map((item, itemIndex) => (
      itemIndex === index ? { ...item, [field]: value } : item
    ));
    const limitAvailable = getLimitTotal(inventoryItems);
    const nextForm = {
      ...form,
      security: {
        ...form.security,
        inventoryItems,
        limitAvailable,
      },
    };
    const prefix = `security.inventoryItems.${index}.`;
    const fieldKeys = [`${prefix}${field}`];
    if (limitAvailable || validationErrors['security.limitAvailable']) {
      fieldKeys.push('security.limitAvailable');
    }
    if (field === 'amount' && String(form.security.inventoryItems[index].limit ?? '').trim()) {
      fieldKeys.push(`${prefix}limit`);
    }
    if (field === 'grossWeight' && String(form.security.inventoryItems[index].netWeight ?? '').trim()) {
      fieldKeys.push(`${prefix}netWeight`);
    }
    updateForm(nextForm, fieldKeys, 1);
  };

  const addInventoryItem = () => {
    const lastIndex = form.security.inventoryItems.length - 1;
    const rowErrors = validateInventoryItem(
      form.security.inventoryItems[lastIndex],
      lastIndex,
      lookupOptions,
    );
    if (Object.keys(rowErrors).length > 0) {
      setValidationErrors((errors) => ({ ...errors, ...rowErrors }));
      return;
    }

    nextInventoryId.current += 1;
    const nextIndex = nextInventoryId.current;
    const nextForm = {
      ...form,
      security: {
        ...form.security,
        inventoryItems: [
          ...form.security.inventoryItems,
          {
            id: `inventory-${nextIndex}`,
            itemId: '',
            ornamentDescription: '',
            grossWeight: '',
            netWeight: '',
            appraisalDate: '',
            purity: '',
            rate: '',
            amount: '',
            limit: '',
          },
        ],
      },
    };
    setForm(nextForm);
    setIsFormDirty(true);
    setShowFrontendSuccess(false);
  };

  const removeInventoryItem = (itemId) => {
    const remainingItems = form.security.inventoryItems.length === 1
      ? [{
        ...form.security.inventoryItems[0],
        itemId: '',
        ornamentDescription: '',
        grossWeight: '',
        netWeight: '',
        appraisalDate: '',
        purity: '',
        rate: '',
        amount: '',
        limit: '',
      }]
      : form.security.inventoryItems.filter((item) => item.id !== itemId);
    const limitAvailable = getLimitTotal(remainingItems);
    const nextForm = {
      ...form,
      security: {
        ...form.security,
        inventoryItems: remainingItems,
        limitAvailable,
      },
    };
    setForm(nextForm);
    setIsFormDirty(true);
    setShowFrontendSuccess(false);
    setValidationErrors((errors) => {
      const nextErrors = Object.fromEntries(
        Object.entries(errors).filter(([key]) => !key.startsWith('security.inventoryItems.')),
      );
      if (limitAvailable || !errors['security.limitAvailable']) {
        delete nextErrors['security.limitAvailable'];
      }
      return nextErrors;
    });
  };

  const navigateToStep = (targetStep) => {
    setCurrentStep(targetStep);
    if (readOnly || !hasAttemptedSubmit) setValidationErrors({});
    else setValidationErrors(getStepErrors(targetStep, form, lookupOptions));
    if (!readOnly) setShowFrontendSuccess(false);
  };

  const handleReturnToDashboard = async () => {
    if (
      isFormDirty
      && !(await confirmAction({
        title: 'Discard changes',
        message: `Return to the ${backLabel} and discard ${isEditMode ? 'unsaved changes' : 'this application'}?`,
        confirmLabel: 'Discard',
        tone: 'danger',
      }))
    ) {
      return;
    }

    if (typeof onBack === 'function') {
      onBack();
    } else {
      router.push('/loan_application');
    }
  };

  return (
    <AppShell>
      <div className="loan-application-shell gold-loan-application-page">
        <Card className="loan-application-card">
          <div className="loan-form-layout">
            <div className="loan-form-tab-header">
              <button
                className="loan-form-back"
                type="button"
                onClick={handleReturnToDashboard}
                aria-label={`Back to ${backLabel}`}
                title={`Back to ${backLabel}`}
              >
                <ArrowLeft size={14} aria-hidden="true" />
              </button>
              <nav className={`loan-form-nav ${currentStep === 0 ? 'gold-account-info-nav' : ''}`} role="tablist" aria-label="Gold Loan application sections">
                {steps.map((label, index) => {
                  const isCurrent = index === currentStep;
                  return (
                    <button
                      className={`loan-form-nav-item ${isCurrent ? 'active' : ''}`}
                      key={label}
                      type="button"
                      role="tab"
                      onClick={() => navigateToStep(index)}
                      aria-selected={isCurrent}
                      aria-controls="gold-loan-form-panel"
                      id={`gold-loan-tab-${index}`}
                    >
                      {label}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className={`loan-form-panel ${currentStep === 0 ? 'gold-account-info-panel' : ''} ${currentStep < steps.length - 1 ? 'gold-reference-step-panel' : ''}`} id="gold-loan-form-panel" role="tabpanel" aria-labelledby={`gold-loan-tab-${currentStep}`}>
          {showFrontendSuccess && (
            <div className="bank-master-success" role="status">
              <Check size={17} aria-hidden="true" />
              <span>
                {isEditMode
                  ? 'Changes saved in this browser.'
                  : typeof onCreate === 'function'
                    ? 'Gold Loan Application Submitted Successfully.'
                    : 'Application submitted successfully.'}
              </span>
            </div>
          )}
          {saveError && <div className="bank-master-alert" role="alert">{saveError}</div>}
          {lookupError && (
            <div className="bank-master-alert" role="alert">
              Unable to load dropdown values: {lookupError}
            </div>
          )}
          {lookupsLoading && <div className="bank-master-alert" role="status">Loading dropdown values...</div>}

          <form onSubmit={handleSubmit} noValidate>
            <fieldset className="loan-form-readonly-fieldset" disabled={readOnly}>
            {currentStep === 0 && (
              <div className="loan-form-section gold-maintenance-section gold-account-info-section gold-next-step-section">
                <div className="loan-form-section-inner gold-maintenance-fields">
                  <div className="loan-form-grid gold-account-grid gold-account-primary-grid">
                    <LoanField id="customerId" label="Customer No" value={form.customerId} onChange={(value) => updateField('customerId', value)} error={validationErrors.customerId} maxLength={MAX_TEXT_LENGTH} strictCode onInvalidCodeInput={() => invalidCodeInput('customerId')} required />
                    <LoanField id="branch" label="Branch" value={form.branch} onChange={(value) => updateField('branch', value)} options={getBranchOptions(form.branch)} error={validationErrors.branch} required />
                    <LoanField id="loanAccountNumber" label="Account No" value={form.loanAccountNumber} onChange={(value) => updateField('loanAccountNumber', value)} error={validationErrors.loanAccountNumber} maxLength={MAX_TEXT_LENGTH} strictCode onInvalidCodeInput={() => invalidCodeInput('loanAccountNumber')} placeholder="New account: leave blank" />
                    <LoanField id="effectiveDate" label="A/c Opening Date" type="date" value={form.effectiveDate} onChange={(value) => updateField('effectiveDate', value)} error={validationErrors.effectiveDate} required />
                  </div>
                  {branchError && <p className="field-error" role="status">Branch list unavailable: {branchError}. Enter a branch code.</p>}

                  <div className="loan-form-grid gold-account-grid gold-account-product-grid gold-form-row">
                    <div className="gold-account-product-pair">
                      <LoanField
                        id="productCode"
                        label="Product Code"
                        value={form.productCode}
                        onChange={productCodeOptions.length ? selectProductCode : (value) => updateField('productCode', value)}
                        options={productCodeOptions.length ? withCurrentLookupValue(productCodeOptions, form.productCode) : undefined}
                        error={validationErrors.productCode}
                        maxLength={30}
                        strictCode
                        onInvalidCodeInput={() => invalidCodeInput('productCode')}
                        required
                      />
                      <LoanField id="productName" label="Product Name" value={form.productName} onChange={(value) => updateField('productName', value)} error={validationErrors.productName} maxLength={MAX_DESCRIPTION_LENGTH} readOnly={productCodeOptions.length > 0} placeholder="Product Name" required />
                    </div>
                  </div>
                  {productsError && <p className="field-error" role="status">{productsError} Enter product details manually.</p>}

                  <div className="loan-form-grid gold-account-name-grid gold-form-row">
                    <LoanField id="title" label="A/c Name" value={form.title} onChange={(value) => updateField('title', value)} options={getLookupOptionsOrText('title', form.title)} error={validationErrors.title} required />
                    <LoanField id="firstName" label="First Name" value={form.firstName} onChange={(value) => updateField('firstName', value)} error={validationErrors.firstName} strictName maxLength={MAX_NAME_LENGTH} onInvalidNameInput={() => invalidNameInput('firstName')} placeholder="First Name" required />
                    <LoanField id="middleName" label="Middle Name" value={form.middleName} onChange={(value) => updateField('middleName', value)} error={validationErrors.middleName} strictName maxLength={MAX_NAME_LENGTH} onInvalidNameInput={() => invalidNameInput('middleName')} placeholder="Middle Name" />
                    <LoanField id="lastName" label="Last Name" value={form.lastName} onChange={(value) => updateField('lastName', value)} error={validationErrors.lastName} strictName maxLength={MAX_NAME_LENGTH} onInvalidNameInput={() => invalidNameInput('lastName')} placeholder="Last Name" required />
                  </div>
                  <div className="loan-form-grid gold-account-grid gold-account-alias-grid gold-form-row">
                    <div className="gold-account-alias-pair">
                      <LoanField id="aliasPrefix" label="Alias Name" value={form.aliasPrefix} onChange={(value) => updateField('aliasPrefix', value)} options={getLookupOptionsOrText('title', form.aliasPrefix)} error={validationErrors.aliasPrefix} />
                      <LoanField id="aliasName" label="Alias Value" value={form.aliasName} onChange={(value) => updateField('aliasName', value)} error={validationErrors.aliasName} maxLength={MAX_NAME_LENGTH} placeholder="Alias Name" />
                    </div>
                    <LoanField id="accountType" label="Account Type" value={form.accountType} onChange={() => {}} placeholder="Set by the system" readOnly />
                  </div>
                  <div className="loan-form-grid gold-account-grid gold-account-system-grid gold-form-row">
                    <LoanField id="customerType" label="Customer Type" value={form.customerType} onChange={() => {}} placeholder="Set by the system" readOnly />
                    <LoanField id="modeOfOperation" label="Mode of Operation" value={form.modeOfOperation} onChange={(value) => updateField('modeOfOperation', value)} options={getLookupOptionsOrText('modeOfOperation', form.modeOfOperation)} error={validationErrors.modeOfOperation} required />
                    <LoanField id="accountStatus" label="Account Status" value={form.accountStatus} onChange={() => {}} placeholder="Set by the system" readOnly />
                  </div>
                  <div className="loan-form-grid gold-account-grid gold-account-freeze-grid gold-form-row">
                    <LoanField id="freezeType" label="Freeze Type" value={form.freezeType} onChange={(value) => updateField('freezeType', value)} options={getLookupOptionsOrText('freezeType', form.freezeType)} error={validationErrors.freezeType} />
                    <LoanField id="freezeReason" label="Freeze Reason" value={form.freezeReason} onChange={(value) => updateField('freezeReason', value)} error={validationErrors.freezeReason} maxLength={MAX_TEXT_LENGTH} />
                    <LoanField id="panNumber" label="PAN No" value={form.panNumber} onChange={(value) => updateField('panNumber', value.toUpperCase())} error={validationErrors.panNumber} maxLength={10} />
                  </div>
                  <div className="loan-form-grid gold-account-grid gold-account-charges-grid gold-form-row">
                    <LoanField id="collectCharges" label="Collect Charges" value={form.collectCharges} onChange={(value) => updateField('collectCharges', value)} options={['Yes', 'No'].map((value) => ({ value, label: value }))} error={validationErrors.collectCharges} required />
                    <LoanField id="statementFrequency" label="Statement Frequency" value={form.statementFrequency} onChange={(value) => updateField('statementFrequency', value)} options={getLookupOptionsOrText('statementFrequency', form.statementFrequency)} error={validationErrors.statementFrequency} required />
                    <LoanField id="allowSweep" label="Allow Sweep" value={form.allowSweep} onChange={(value) => updateField('allowSweep', value)} options={['Yes', 'No'].map((value) => ({ value, label: value }))} error={validationErrors.allowSweep} required />
                    <LoanField id="nextPrintingDate" label="Next Printing Date" type="date" value={form.nextPrintingDate} onChange={(value) => updateField('nextPrintingDate', value)} error={validationErrors.nextPrintingDate} />
                  </div>
                  <div className="loan-form-grid gold-account-grid gold-account-dates-grid gold-form-row">
                    <LoanField id="baseCurrency" label="Base CCY" value={form.baseCurrency} onChange={(value) => updateField('baseCurrency', value)} options={getLookupOptionsOrText('baseCurrency', form.baseCurrency)} error={validationErrors.baseCurrency} required />
                    <LoanField id="lastTransactionDate" label="Last Transaction Date" type="date" value={form.lastTransactionDate} onChange={(value) => updateField('lastTransactionDate', value)} error={validationErrors.lastTransactionDate} max={getCurrentDateString()} />
                    <LoanField id="hniIndicator" label="HNI Indicator" value={form.hniIndicator} onChange={(value) => updateField('hniIndicator', value)} options={['Yes', 'No'].map((value) => ({ value, label: value }))} error={validationErrors.hniIndicator} required />
                  </div>
                  <div className="loan-form-grid gold-account-manager-grid gold-form-row">
                    <LoanField id="relationshipManagerCode" label="Relationship Manager" value={form.relationshipManagerCode} onChange={(value) => updateField('relationshipManagerCode', value)} error={validationErrors.relationshipManagerCode} maxLength={30} strictCode onInvalidCodeInput={() => invalidCodeInput('relationshipManagerCode')} placeholder="Code" />
                    <LoanField id="relationshipManagerName" label="Relationship Manager Name" value={form.relationshipManagerName} onChange={(value) => updateField('relationshipManagerName', value)} error={validationErrors.relationshipManagerName} maxLength={MAX_NAME_LENGTH} strictName onInvalidNameInput={() => invalidNameInput('relationshipManagerName')} placeholder="Relationship Manager Name" />
                  </div>
                </div>
              </div>
            )}

            {currentStep === 1 && (
              <div className="loan-form-section gold-maintenance-section gold-nomination-section gold-next-step-section">
                <div className="loan-form-section-inner gold-maintenance-fields">
                  {renderSectionContext([
                    { id: 'customer-no', label: 'Customer No', value: form.customerId, onChange: (value) => updateField('customerId', value), error: validationErrors.customerId, maxLength: MAX_TEXT_LENGTH, strictCode: true, onInvalidCodeInput: () => invalidCodeInput('customerId'), readOnly: false, required: true },
                    { id: 'branch', label: 'Branch', value: form.branch, onChange: (value) => updateField('branch', value), options: getBranchOptions(form.branch), error: validationErrors.branch, readOnly: false, required: true },
                    { id: 'customer-name', label: 'Name', value: [form.firstName, form.middleName, form.lastName].filter(Boolean).join(' ') },
                    { id: 'effective-date', label: 'Effective Date', value: form.effectiveDate, type: 'date', onChange: (value) => updateField('effectiveDate', value), error: validationErrors.effectiveDate, readOnly: false, required: true },
                  ], 'gold-form-context')}
                  {validationErrors.nominees && <p className="field-error" role="alert">{validationErrors.nominees}</p>}
                  <div className="gold-table-actions">
                    <button className="secondary-button" type="button" onClick={addNominee}>
                      <Plus size={15} aria-hidden="true" /> Add Nominee Details
                    </button>
                    <button className="secondary-button" type="button" onClick={() => removeNominee(form.nominees[form.nominees.length - 1].id)}>
                      Remove Nominee Details
                    </button>
                  </div>
                  <div className="loan-data-table-wrap gold-data-table-wrap">
                    <table className="loan-data-table gold-nominee-table">
                      <colgroup>
                        <col style={{ width: '3.3%' }} />
                        <col style={{ width: '9.3%' }} />
                        <col style={{ width: '6.6%' }} />
                        <col style={{ width: '9.4%' }} />
                        <col style={{ width: '25%' }} />
                        <col style={{ width: '8%' }} />
                        <col style={{ width: '9.9%' }} />
                        <col style={{ width: '10%' }} />
                        <col style={{ width: '8.5%' }} />
                        <col style={{ width: '10%' }} />
                      </colgroup>
                      <thead>
                        <tr>
                          <th scope="col">Sr</th>
                          <th scope="col">Full Name</th>
                          <th scope="col">Relation</th>
                          <th scope="col">Date of Birth</th>
                          <th scope="col">Name of Guardian (if nominee is minor)</th>
                          <th scope="col">Place</th>
                          <th scope="col">Documents</th>
                          <th scope="col">Upload</th>
                          <th scope="col">Mobile</th>
                          <th scope="col">% of Share</th>
                        </tr>
                      </thead>
                      <tbody>
                        {form.nominees.map((nominee, index) => (
                          <tr key={nominee.id}>
                            <td>{index + 1}</td>
                            <td><LoanField id={`${nominee.id}-fullName`} label="Full Name" value={nominee.fullName} onChange={(value) => updateNominee(nominee.id, 'fullName', value)} error={nomineeFieldError(nominee, 'fullName')} maxLength={MAX_NAME_LENGTH} strictName onInvalidNameInput={() => invalidNameInput(`nominees.${nominee.id}.fullName`)} required /></td>
                            <td><LoanField id={`${nominee.id}-relation`} label="Relation" value={nominee.relation} onChange={(value) => updateNominee(nominee.id, 'relation', value)} options={getLookupOptionsOrText('relation', nominee.relation)} error={nomineeFieldError(nominee, 'relation')} required /></td>
                            <td><LoanField id={`${nominee.id}-dob`} label="Date of Birth" type="date" value={nominee.dob} onChange={(value) => updateNominee(nominee.id, 'dob', value)} error={nomineeFieldError(nominee, 'dob')} /></td>
                            <td><LoanField id={`${nominee.id}-guardian`} label="Guardian Name" value={nominee.guardian} onChange={(value) => updateNominee(nominee.id, 'guardian', value)} error={nomineeFieldError(nominee, 'guardian')} maxLength={MAX_NAME_LENGTH} /></td>
                            <td><LoanField id={`${nominee.id}-place`} label="Place" value={nominee.place} onChange={(value) => updateNominee(nominee.id, 'place', value)} error={nomineeFieldError(nominee, 'place')} maxLength={MAX_TEXT_LENGTH} /></td>
                            <td><LoanField id={`${nominee.id}-documents`} label="Documents" value={nominee.documents} onChange={(value) => updateNominee(nominee.id, 'documents', value)} error={nomineeFieldError(nominee, 'documents')} maxLength={MAX_TEXT_LENGTH} /></td>
                            <td>
                              <label className="gold-upload-field" htmlFor={`${nominee.id}-upload`}>
                                <span className="sr-only">Upload nominee document</span>
                                <span className="gold-upload-label">Upload document</span>
                                <input id={`${nominee.id}-upload`} type="file" onChange={(event) => updateNominee(nominee.id, 'uploadFileName', event.target.files?.[0]?.name || '')} />
                                {nominee.uploadFileName && <span className="gold-upload-name">{nominee.uploadFileName}</span>}
                              </label>
                            </td>
                            <td><LoanField id={`${nominee.id}-mobile`} label="Mobile" type="tel" value={nominee.mobile} onChange={(value) => updateNominee(nominee.id, 'mobile', value.replace(/\D/g, '').slice(0, 10))} error={nomineeFieldError(nominee, 'mobile')} maxLength={10} required /></td>
                            <td><LoanField id={`${nominee.id}-sharePct`} label="Share (%)" type="number" min="0" max="100" step="0.01" value={nominee.sharePct} onChange={(value) => updateNominee(nominee.id, 'sharePct', value)} error={nomineeFieldError(nominee, 'sharePct')} required /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                {renderStepOk()}
              </div>
            )}

            {currentStep === 3 && (
              <div className="loan-form-section gold-maintenance-section gold-limit-section gold-next-step-section">
                <div className="loan-form-section-inner gold-maintenance-fields">
                  {renderSectionContext([
                    { id: 'customer-name', label: 'Name', value: [form.firstName, form.middleName, form.lastName].filter(Boolean).join(' ') },
                    { id: 'branch', label: 'Branch', value: form.branch, onChange: (value) => updateField('branch', value), options: getBranchOptions(form.branch), error: validationErrors.branch, readOnly: false, required: true },
                  ], 'gold-form-context gold-name-context')}
                  <div className="loan-form-grid gold-limit-entry-grid gold-limit-entry-three-grid gold-form-row">
                    <LoanField id="sanctionLimit" label="Sanctioned Limit" type="number" min="0.01" step="any" value={form.sanctionLimit} onChange={(value) => updateField('sanctionLimit', value)} error={validationErrors.sanctionLimit} required />
                    <LoanField id="cibilScore" label="CIBIL Score" type="number" min="0" max="900" step="1" value={form.cibilScore} onChange={(value) => updateField('cibilScore', value)} error={validationErrors.cibilScore} />
                    <LoanField id="effectiveDate-limit" label="Effective Date" type="date" value={form.effectiveDate} onChange={(value) => updateField('effectiveDate', value)} error={validationErrors.effectiveDate} required />
                  </div>
                  <div className="loan-form-grid gold-limit-entry-grid gold-limit-rate-grid gold-form-row">
                    <LoanField id="sanctionedDate" label="Sanctioned Date" type="date" value={form.sanctionedDate} onChange={(value) => updateField('sanctionedDate', value)} error={validationErrors.sanctionedDate} required />
                    <LoanField id="sanctionAuthority" label="Sanctioning Authority" value={form.sanctionAuthority} onChange={(value) => updateField('sanctionAuthority', value)} error={validationErrors.sanctionAuthority} maxLength={MAX_NAME_LENGTH} required />
                    <LoanField id="interestRate" label="Interest Rate (%)" type="number" min="0" max="100" step="0.01" value={form.interestRate} onChange={(value) => updateField('interestRate', value)} error={validationErrors.interestRate} required />
                    <LoanField id="offsetRate" label="Offset Rate (%)" type="number" min="0" max="100" step="0.01" value={form.offsetRate} onChange={(value) => updateField('offsetRate', value)} error={validationErrors.offsetRate} />
                    <LoanField id="totalInterestRate" label="Total Interest Rate (%)" type="number" value={form.totalInterestRate} error={validationErrors.totalInterestRate} readOnly required />
                  </div>
                  <div className="loan-form-grid gold-limit-entry-grid gold-limit-repayment-grid gold-form-row">
                    <LoanField id="emiFixed" label="EMI Date Fixed" value={form.emiFixed} onChange={(value) => updateField('emiFixed', value)} options={['Yes', 'No'].map((value) => ({ value, label: value }))} error={validationErrors.emiFixed} required />
                    <LoanField id="emi" label="EMI (Y/N)" value={form.emi} onChange={(value) => updateField('emi', value)} options={['Yes', 'No'].map((value) => ({ value, label: value }))} error={validationErrors.emi} required />
                    <LoanField id="bulletPayment" label="Bullet Payment" value={form.bulletPayment} onChange={(value) => updateField('bulletPayment', value)} options={['Yes', 'No'].map((value) => ({ value, label: value }))} error={validationErrors.bulletPayment} required />
                    <LoanField id="instalmentAmount" label="Instalment Amount" type="number" min="0.01" step="any" value={form.instalmentAmount} onChange={(value) => updateField('instalmentAmount', value)} error={validationErrors.instalmentAmount} required={form.emi === 'Yes'} />
                    <LoanField id="tenureMonths" label="Tenure (months)" type="number" min="1" max="600" step="1" value={form.tenureMonths} onChange={(value) => updateField('tenureMonths', value)} error={validationErrors.tenureMonths} required />
                    <LoanField id="moratorium" label="Moratorium (Y/N)" value={form.moratorium} onChange={(value) => updateField('moratorium', value)} options={['Yes', 'No'].map((value) => ({ value, label: value }))} error={validationErrors.moratorium} required />
                    <LoanField id="moratoriumMonths" label="Moratorium Period (months)" type="number" min="0" max="600" step="1" value={form.moratoriumMonths} onChange={(value) => updateField('moratoriumMonths', value)} error={validationErrors.moratoriumMonths} disabled={form.moratorium === 'No'} />
                    <LoanField id="repaymentStartDate" label="Instalment Start Date" type="date" value={form.repaymentStartDate} onChange={(value) => updateField('repaymentStartDate', value)} error={validationErrors.repaymentStartDate} required={form.emi === 'Yes'} />
                    <LoanField id="instalmentEndDate" label="Instalment End Date" type="date" value={form.instalmentEndDate} onChange={(value) => updateField('instalmentEndDate', value)} error={validationErrors.instalmentEndDate} required={form.emi === 'Yes'} />
                    <LoanField id="expiryDate" label="Expiry Date" type="date" value={form.expiryDate} onChange={(value) => updateField('expiryDate', value)} error={validationErrors.expiryDate} required />
                  </div>
                  <div className="loan-form-grid gold-limit-entry-grid gold-limit-classification-grid gold-form-row">
                    <LoanField id="assetClassification" label="Asset Classification" value={form.assetClassification} onChange={(value) => updateField('assetClassification', value)} options={getLookupOptionsOrText('assetClassification', form.assetClassification)} error={validationErrors.assetClassification} required />
                    <LoanField id="instalmentCycle" label="Instalment Cycle" value={form.instalmentCycle} onChange={(value) => updateField('instalmentCycle', value)} options={getLookupOptionsOrText('instalmentCycle', form.instalmentCycle)} error={validationErrors.instalmentCycle} required />
                    <LoanField id="rescheduled" label="Rescheduled (Y/N)" value={form.rescheduled} onChange={(value) => updateField('rescheduled', value)} options={['Yes', 'No'].map((value) => ({ value, label: value }))} error={validationErrors.rescheduled} required />
                  </div>
                  <div className="loan-gold-radio-bar">
                    <fieldset className="loan-radio-group">
                      <legend>Customer Sourced</legend>
                      {['Walkin', 'Lead by staff', 'Referred by Customer'].map((value) => (
                        <label key={value}>
                          <input type="radio" name="gold-customer-sourced" checked={form.customerSourced === value} onChange={() => updateField('customerSourced', value)} />
                          {value}
                        </label>
                      ))}
                      {validationErrors.customerSourced && <span className="field-error" role="alert">{validationErrors.customerSourced}</span>}
                    </fieldset>
                    <fieldset className="loan-radio-group">
                      <legend>Repayment Type</legend>
                      {['EMI', 'Bullet', 'Partial', 'Interest Payment'].map((value) => (
                        <label key={value}>
                          <input type="radio" name="gold-repayment-type" checked={form.repaymentType === value} onChange={() => updateField('repaymentType', value)} />
                          {value}
                        </label>
                      ))}
                      {validationErrors.repaymentType && <span className="field-error" role="alert">{validationErrors.repaymentType}</span>}
                    </fieldset>
                  </div>
                </div>
                {renderStepOk()}
              </div>
            )}

            {currentStep === 5 && (
              <div className="loan-form-section gold-maintenance-section gold-charges-section gold-next-step-section">
                <div className="loan-form-section-inner gold-maintenance-fields">
                  {renderSectionContext([
                    {
                      id: 'account-id',
                      label: 'Account ID',
                      value: form.charges.accountId,
                      onChange: (value) => updateSectionField('charges', 'accountId', value),
                      error: validationErrors['charges.accountId'],
                      required: true,
                      readOnly: false,
                    },
                    { id: 'branch', label: 'Branch', value: form.branch, onChange: (value) => updateField('branch', value), options: getBranchOptions(form.branch), error: validationErrors.branch, readOnly: false, required: true },
                    { id: 'sanction-amount', label: 'Sanction Amount', value: form.sanctionLimit },
                    { id: 'effective-date', label: 'Effective Date', value: form.effectiveDate, type: 'date', onChange: (value) => updateField('effectiveDate', value), error: validationErrors.effectiveDate, readOnly: false, required: true },
                  ], 'gold-form-context gold-charge-context')}
                  <div className="gold-charges-list">
                    {[
                      ['valuationFeesYn', 'Valuation Fees'],
                      ['documentationFeesYn', 'Documentation Fees'],
                      ['foreclosureChargesYn', 'Foreclosure Charges'],
                      ['processingFeesYn', 'Processing Fees'],
                      ['stampingFeesYn', 'Stamping Fees'],
                    ].map(([field, label]) => (
                      <LoanField
                        key={field}
                        id={`charges-${field}`}
                        label={label}
                        value={form.charges[field]}
                        onChange={(value) => updateSectionField('charges', field, value)}
                        options={['Yes', 'No'].map((value) => ({ value, label: value }))}
                        error={validationErrors[`charges.${field}`]}
                        required
                      />
                    ))}
                  </div>
                </div>
                {renderStepOk()}
              </div>
            )}

            {currentStep === 4 && (
              <div className="loan-form-section gold-maintenance-section gold-basic-section gold-next-step-section">
                <div className="loan-form-section-inner gold-maintenance-fields">
                  {renderSectionContext([
                    { id: 'customer-name', label: 'Name', value: [form.firstName, form.middleName, form.lastName].filter(Boolean).join(' ') },
                    { id: 'branch', label: 'Branch', value: form.branch, onChange: (value) => updateField('branch', value), options: getBranchOptions(form.branch), error: validationErrors.branch, readOnly: false, required: true },
                    { id: 'sanction-limit', label: 'Sanctioned Limit', value: form.sanctionLimit },
                    { id: 'effective-date', label: 'Effective Date', value: form.effectiveDate, type: 'date', onChange: (value) => updateField('effectiveDate', value), error: validationErrors.effectiveDate, readOnly: false, required: true },
                  ], 'gold-form-context gold-name-context')}
                  <div className="loan-form-grid gold-basic-maintenance-grid gold-basic-reference-grid gold-form-row">
                    <LoanField id="basic-termCode" label="Term Code" value={form.basicDetails.termCode} onChange={(value) => updateSectionField('basicDetails', 'termCode', value)} options={getLookupOptionsOrText('termCode', form.basicDetails.termCode)} error={validationErrors['basicDetails.termCode']} required />
                    <LoanField id="basic-borrowerCategory" label="Borrower Category" value={form.basicDetails.borrowerCategory} onChange={(value) => updateSectionField('basicDetails', 'borrowerCategory', value)} options={getLookupOptionsOrText('borrowerCategory', form.basicDetails.borrowerCategory)} error={validationErrors['basicDetails.borrowerCategory']} required />
                    <LoanField id="basic-weakerSection" label="Weaker Section" value={form.basicDetails.weakerSection} onChange={(value) => updateSectionField('basicDetails', 'weakerSection', value)} options={['Yes', 'No'].map((value) => ({ value, label: value }))} error={validationErrors['basicDetails.weakerSection']} required />
                    <LoanField id="basic-weakerCategory" label="Weaker Category" value={form.basicDetails.weakerCategory} onChange={(value) => updateSectionField('basicDetails', 'weakerCategory', value)} options={getLookupOptionsOrText('weakerCategory', form.basicDetails.weakerCategory)} error={validationErrors['basicDetails.weakerCategory']} required />
                    <LoanField id="basic-womenCategory" label="Women Category" value={form.basicDetails.womenCategory} onChange={(value) => updateSectionField('basicDetails', 'womenCategory', value)} options={['Yes', 'No'].map((value) => ({ value, label: value }))} error={validationErrors['basicDetails.womenCategory']} required />
                    <LoanField id="basic-prioritySector" label="Priority Sector" value={form.basicDetails.prioritySector} onChange={(value) => updateSectionField('basicDetails', 'prioritySector', value)} options={['Yes', 'No'].map((value) => ({ value, label: value }))} error={validationErrors['basicDetails.prioritySector']} required />
                    <LoanField id="basic-priorityCategory" label="Priority Category" value={form.basicDetails.priorityCategory} onChange={(value) => updateSectionField('basicDetails', 'priorityCategory', value)} options={getLookupOptionsOrText('priorityCategory', form.basicDetails.priorityCategory)} error={validationErrors['basicDetails.priorityCategory']} required />
                    <LoanField id="basic-prioritySubCategory" label="Priority Sub Category" value={form.basicDetails.prioritySubCategory} onChange={(value) => updateSectionField('basicDetails', 'prioritySubCategory', value)} options={getLookupOptionsOrText('prioritySubCategory', form.basicDetails.prioritySubCategory)} error={validationErrors['basicDetails.prioritySubCategory']} required />
                    <LoanField id="basic-purposeCode" label="Purpose Code" value={form.basicDetails.purposeCode} onChange={(value) => updateSectionField('basicDetails', 'purposeCode', value)} error={validationErrors['basicDetails.purposeCode']} maxLength={30} strictCode onInvalidCodeInput={() => invalidCodeInput('basicDetails.purposeCode')} required />
                    <LoanField id="basic-purposeSubCode" label="Purpose Sub Code" value={form.basicDetails.purposeSubCode} onChange={(value) => updateSectionField('basicDetails', 'purposeSubCode', value)} error={validationErrors['basicDetails.purposeSubCode']} maxLength={30} strictCode onInvalidCodeInput={() => invalidCodeInput('basicDetails.purposeSubCode')} required />
                    <LoanField id="basic-typeOfAdvance" label="Type of Advance" value={form.basicDetails.typeOfAdvance} onChange={(value) => updateSectionField('basicDetails', 'typeOfAdvance', value)} options={getLookupOptionsOrText('typeOfAdvance', form.basicDetails.typeOfAdvance)} error={validationErrors['basicDetails.typeOfAdvance']} required />
                    <LoanField id="basic-natureOfAdvance" label="Nature of Advance" value={form.basicDetails.natureOfAdvance} onChange={(value) => updateSectionField('basicDetails', 'natureOfAdvance', value)} options={getLookupOptionsOrText('natureOfAdvance', form.basicDetails.natureOfAdvance)} error={validationErrors['basicDetails.natureOfAdvance']} required />
                    <LoanField id="basic-industryType" label="Industry Type" value={form.basicDetails.industryType} onChange={(value) => updateSectionField('basicDetails', 'industryType', value)} options={getLookupOptionsOrText('industryType', form.basicDetails.industryType)} error={validationErrors['basicDetails.industryType']} required />
                    <LoanField id="basic-npaFrequency" label="NPA Frequency" value={form.basicDetails.npaFrequency} onChange={(value) => updateSectionField('basicDetails', 'npaFrequency', value)} options={getLookupOptionsOrText('npaFrequency', form.basicDetails.npaFrequency)} error={validationErrors['basicDetails.npaFrequency']} required />
                    <LoanField id="basic-industrySubType" label="Industry Sub-Type" value={form.basicDetails.industrySubType} onChange={(value) => updateSectionField('basicDetails', 'industrySubType', value)} options={getLookupOptionsOrText('industrySubType', form.basicDetails.industrySubType)} error={validationErrors['basicDetails.industrySubType']} required />
                    <LoanField id="basic-secured" label="Secured" value={form.basicDetails.secured} onChange={(value) => updateSectionField('basicDetails', 'secured', value)} options={['Yes', 'No'].map((value) => ({ value, label: value }))} error={validationErrors['basicDetails.secured']} required />
                  </div>
                </div>
                {renderStepOk()}
              </div>
            )}

            {currentStep === 2 && (
              <div className="loan-form-section gold-maintenance-section gold-security-section gold-next-step-section">
                <div className="loan-form-section-inner gold-maintenance-fields">
                  {renderSectionContext([
                    { id: 'customer-no', label: 'Customer No', value: form.customerId, onChange: (value) => updateField('customerId', value), error: validationErrors.customerId, maxLength: MAX_TEXT_LENGTH, strictCode: true, onInvalidCodeInput: () => invalidCodeInput('customerId'), readOnly: false, required: true },
                    { id: 'branch', label: 'Branch', value: form.branch, onChange: (value) => updateField('branch', value), options: getBranchOptions(form.branch), error: validationErrors.branch, readOnly: false, required: true },
                    { id: 'customer-name', label: 'Name', value: [form.firstName, form.middleName, form.lastName].filter(Boolean).join(' ') },
                    { id: 'effective-date', label: 'Effective Date', value: form.effectiveDate, type: 'date', onChange: (value) => updateField('effectiveDate', value), error: validationErrors.effectiveDate, readOnly: false, required: true },
                  ], 'gold-form-context')}
                  <div className="loan-form-grid gold-valuer-grid gold-form-row">
                    <LoanField id="valuerCode" label="Valuer Code" value={form.security.valuerCode} onChange={(value) => updateSectionField('security', 'valuerCode', value)} error={validationErrors['security.valuerCode']} maxLength={30} strictCode onInvalidCodeInput={() => invalidCodeInput('security.valuerCode')} placeholder="Code" required />
                    <LoanField id="valuerDescription" label="Valuer Name" value={form.security.valuerDescription} onChange={(value) => updateSectionField('security', 'valuerDescription', value)} error={validationErrors['security.valuerDescription']} maxLength={MAX_NAME_LENGTH} strictName onInvalidNameInput={() => invalidNameInput('security.valuerDescription')} placeholder="Valuer Name" required />
                  </div>
                  <div className="gold-table-actions gold-security-actions">
                    <button className="secondary-button" type="button" onClick={addInventoryItem}>
                      <Plus size={15} aria-hidden="true" /> Add Security Details
                    </button>
                    <button className="secondary-button" type="button" onClick={() => removeInventoryItem(form.security.inventoryItems[form.security.inventoryItems.length - 1].id)}>
                      Remove Security Details
                    </button>
                  </div>
                  <div className="loan-data-table-wrap gold-data-table-wrap">
                    <table className="loan-data-table gold-inventory-table">
                      <colgroup>
                        <col style={{ width: '4%' }} />
                        <col style={{ width: '11%' }} />
                        <col style={{ width: '14%' }} />
                        <col style={{ width: '8%' }} />
                        <col style={{ width: '8%' }} />
                        <col style={{ width: '9%' }} />
                        <col style={{ width: '20%' }} />
                        <col style={{ width: '7%' }} />
                        <col style={{ width: '9.5%' }} />
                        <col style={{ width: '9.5%' }} />
                      </colgroup>
                      <thead>
                        <tr>
                          <th scope="col">Sr.</th>
                          <th scope="col">Inventory Item ID</th>
                          <th scope="col">Ornament Description</th>
                          <th scope="col">Gross Weight</th>
                          <th scope="col">Net Weight</th>
                          <th scope="col">Appraisal Date</th>
                          <th scope="col">Assessed Purity Carat</th>
                          <th scope="col">Rate</th>
                          <th scope="col">Amount (Rs.)</th>
                          <th scope="col">Limit (Rs.)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {form.security.inventoryItems.map((item, index) => {
                          const fieldError = (field) => validationErrors[`security.inventoryItems.${index}.${field}`];
                          return (
                            <tr key={item.id}>
                              <td>{index + 1}</td>
                              <td><LoanField id={`${item.id}-itemId`} label="Inventory Item ID" value={item.itemId} onChange={(value) => updateInventoryItem(index, 'itemId', value)} error={fieldError('itemId')} required /></td>
                              <td><LoanField id={`${item.id}-description`} label="Ornament Description" value={item.ornamentDescription} onChange={(value) => updateInventoryItem(index, 'ornamentDescription', value)} error={fieldError('ornamentDescription')} maxLength={MAX_DESCRIPTION_LENGTH} onInvalidLengthInput={() => invalidLengthInput(`security.inventoryItems.${index}.ornamentDescription`, 'Ornament description', MAX_DESCRIPTION_LENGTH)} required /></td>
                              <td><LoanField id={`${item.id}-grossWeight`} label="Gross Weight" type="number" min="0.01" step="any" value={item.grossWeight} onChange={(value) => updateInventoryItem(index, 'grossWeight', value)} error={fieldError('grossWeight')} required /></td>
                              <td><LoanField id={`${item.id}-netWeight`} label="Net Weight" type="number" min="0.01" step="any" value={item.netWeight} onChange={(value) => updateInventoryItem(index, 'netWeight', value)} error={fieldError('netWeight')} required /></td>
                              <td><LoanField id={`${item.id}-appraisalDate`} label="Appraisal Date" type="date" value={item.appraisalDate} onChange={(value) => updateInventoryItem(index, 'appraisalDate', value)} error={fieldError('appraisalDate')} required /></td>
                              <td><LoanField id={`${item.id}-purity`} label="Purity" value={item.purity} onChange={(value) => updateInventoryItem(index, 'purity', value)} options={getLookupOptionsOrText('purity', item.purity)} error={fieldError('purity')} required /></td>
                              <td><LoanField id={`${item.id}-rate`} label="Rate" type="number" min="0.01" step="any" value={item.rate} onChange={(value) => updateInventoryItem(index, 'rate', value)} error={fieldError('rate')} required /></td>
                              <td><LoanField id={`${item.id}-amount`} label="Amount" value={item.amount} placeholder="Auto" readOnly /></td>
                              <td><LoanField id={`${item.id}-limit`} label="Limit" value={item.limit} placeholder="Auto" readOnly /></td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {validationErrors['security.inventoryItems'] && (
                    <span className="field-error" role="alert">Enter valid Gold Items.</span>
                  )}
                </div>

                <div className="loan-form-section-inner gold-limit-row-wrap">
                  <div className="gold-limit-row">
                    <LoanField id="marginPercent" label="Margin (%)" type="number" min="0" max="100" step="any" value={form.security.marginPercent} onChange={(value) => updateSectionField('security', 'marginPercent', value)} error={validationErrors['security.marginPercent']} required />
                    <LoanField id="limitAvailable" label="Limit Available for Sanction" value={form.security.limitAvailable} placeholder="Auto" error={validationErrors['security.limitAvailable']} readOnly />
                  </div>
                </div>
                {renderStepOk()}
              </div>
            )}

            {currentStep === 6 && (
              <div className="loan-form-section gold-maintenance-section">
                <div className="loan-form-section-inner gold-maintenance-fields">
                  {renderSectionContext([
                    { id: 'account-id', label: 'Account ID', value: form.loanAccountNumber || 'New account' },
                    { id: 'branch', label: 'Branch', value: form.branch, onChange: (value) => updateField('branch', value), options: getBranchOptions(form.branch), error: validationErrors.branch, readOnly: false, required: true },
                    { id: 'sanction-amount', label: 'Sanction Amount', value: form.sanctionLimit },
                    { id: 'effective-date', label: 'Effective Date', value: form.effectiveDate, type: 'date', onChange: (value) => updateField('effectiveDate', value), error: validationErrors.effectiveDate, readOnly: false, required: true },
                  ], 'gold-form-context gold-disbursement-context')}
                  <div className="gold-disbursement-panel">
                    <LoanField
                      id="disbursementMode"
                      label="Disbursement Mode"
                      value={form.disbursement.mode}
                      onChange={(value) => updateSectionField('disbursement', 'mode', value)}
                      options={getLookupOptionsOrText('disbursementMode', form.disbursement.mode)}
                      error={validationErrors['disbursement.mode']}
                      required
                    />
                  </div>
                </div>
              </div>
            )}

            </fieldset>
            <div className="loan-step-actions">
              {currentStep > 0 && (
                <button
                  className="loan-secondary-btn"
                  type="button"
                  onClick={goToPreviousStep}
                >
                  <ArrowLeft size={16} aria-hidden="true" />
                  Previous
                </button>
              )}
              {currentStep < steps.length - 1 && readOnly && (
                <button
                  className="loan-primary-btn"
                  type="button"
                  onClick={goToNextStep}
                  disabled={isConfirmingNext}
                >
                  {isConfirmingNext ? 'Confirming...' : 'Next'}
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              )}
              {!readOnly && currentStep === steps.length - 1 && (
                <button className="loan-primary-btn" type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Saving...' : isEditMode ? 'Save Changes' : 'Submit'}
                  <Check size={16} aria-hidden="true" />
                </button>
              )}
              {!readOnly && (
                <button className="loan-secondary-btn" type="button" onClick={handleCancel}>
                  Cancel
                </button>
              )}
              {!readOnly && currentStep === 0 && (
                <button
                  className="loan-primary-btn"
                  type="button"
                  onClick={goToNextStep}
                  disabled={isConfirmingNext}
                >
                  {isConfirmingNext ? 'Confirming...' : 'OK'}
                </button>
              )}
            </div>
          </form>
            </div>
          </div>
        </Card>

        {partyToDelete && (
          <div className="loan-delete-overlay" role="presentation">
            <section
              className="loan-delete-dialog"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="loan-delete-title"
              aria-describedby="loan-delete-message"
              onKeyDown={trapDeleteDialogFocus}
            >
              <h2 id="loan-delete-title">Delete related party</h2>
              <p id="loan-delete-message">Are you sure you want to delete this related party?</p>
              <div className="loan-delete-actions">
                <button
                  ref={cancelDeleteButtonRef}
                  className="loan-delete-cancel"
                  type="button"
                  onClick={() => setPartyToDelete(null)}
                >
                  Cancel
                </button>
                <button
                  ref={confirmDeleteButtonRef}
                  className="loan-delete-confirm"
                  type="button"
                  onClick={confirmRemoveRelatedParty}
                  data-confirm="single"
                >
                  Delete
                </button>
              </div>
            </section>
          </div>
        )}
        <style jsx>{`
          .loan-form-readonly-fieldset {
            min-width: 0;
            margin: 0;
            padding: 0;
            border: 0;
          }

          .loan-application-shell {
            min-width: 0;
            display: flex;
            flex: 1;
            flex-direction: column;
            min-height: 0;
            margin-top: 0;
          }

          :global(.loan-dashboard-back) {
            width: 40px;
            height: 40px;
            border: 1px solid #dfe8e8;
            background: #fff;
          }

          :global(.loan-form-back) {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 24px;
            height: 24px;
            min-height: 24px;
            margin-bottom: 0;
            padding: 0;
            border: 1px solid #315f80;
            border-radius: 3px;
            background: #315f80;
            color: #fff;
            font: inherit;
            font-size: 12px;
            font-weight: 650;
            cursor: pointer;
            transition: border-color .15s ease, background .15s ease, color .15s ease;
          }
          :global(.loan-form-back:hover) {
            border-color: #244b67;
            background: #244b67;
            color: #fff;
          }

          :global(.loan-dashboard-back:hover) {
            border-color: #b8d4cf;
          }

          :global(.loan-application-shell.gold-loan-application-page .loan-application-card) {
            position: relative;
            display: flex;
            flex: 1;
            flex-direction: column;
            min-height: 0;
            padding: 6px 12px 12px;
          }

          .loan-form-layout {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            grid-template-rows: auto minmax(0, 1fr);
            gap: 0;
            flex: 1;
            min-height: 0;
            align-content: stretch;
          }

          /* Keep every section tab visible without a horizontal scrollbar. */
          .loan-form-nav {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 4px;
            width: 100%;
            min-width: 0;
            overflow: visible;
            padding: 8px 10px 0;
            border-right: 0;
            border-bottom: 1px solid #d5e4e9;
            background: #f4f8fa;
            scrollbar-width: thin;
          }

          .loan-form-nav-item {
            min-height: 44px;
            display: inline-flex;
            flex: 1 1 130px;
            align-items: center;
            justify-content: center;
            gap: 7px;
            white-space: normal;
            padding: 10px 14px;
            border: 1px solid transparent;
            border-bottom: 3px solid transparent;
            border-radius: 6px 6px 0 0;
            background: transparent;
            color: #536d79;
            font-size: 12px;
            font-weight: 700;
            text-align: left;
          }

          .loan-form-nav-item:hover {
            color: #175f78;
            background: #eaf3f6;
          }

          .loan-form-nav-item.active {
            border-color: #d5e4e9;
            border-bottom-color: #1c7792;
            color: #125c78;
            background: #e5f1f5;
          }

          .loan-form-nav-number {
            width: 24px;
            height: 24px;
            display: grid;
            flex: 0 0 24px;
            place-items: center;
            border: 0;
            border-radius: 7px;
            color: #fff;
            background: #368262;
            font-size: 11px;
          }

          .loan-form-nav-item.active .loan-form-nav-number {
            border: 0;
            color: #fff;
            background: #368262;
          }

          .loan-form-nav-item.complete .loan-form-nav-number {
            border: 0;
            color: #fff;
            background: #368262;
          }

          .loan-form-panel {
            min-width: 0;
            min-height: 0;
            overflow-y: auto;
            overscroll-behavior: contain;
            scrollbar-width: thin;
          }

          :global(.loan-application-shell .gold-maintenance-section) {
            padding: 0;
            border: 1px solid #d4e5ec;
            border-radius: 6px;
            background: #eaf4f8;
          }

          :global(.loan-application-shell .gold-maintenance-fields) {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            gap: 14px;
            margin: 0;
            padding: 16px;
          }

          :global(.loan-application-shell .gold-maintenance-fields > .loan-form-grid),
          :global(.loan-application-shell .gold-account-grid),
          :global(.loan-application-shell .gold-account-name-grid),
          :global(.loan-application-shell .gold-account-manager-grid),
          :global(.loan-application-shell .gold-section-context),
          :global(.loan-application-shell .gold-limit-entry-grid),
          :global(.loan-application-shell .gold-basic-maintenance-grid),
          :global(.loan-application-shell .gold-valuer-grid) {
            grid-template-columns: repeat(4, minmax(0, 1fr));
            align-items: start;
            gap: 12px 16px;
          }

          :global(.loan-application-shell .gold-maintenance-fields > .gold-section-context) {
            padding-bottom: 14px;
            border-bottom: 1px solid #d1e2e8;
          }

          :global(.loan-application-shell .gold-maintenance-fields .loan-field input),
          :global(.loan-application-shell .gold-maintenance-fields .loan-field select),
          :global(.loan-application-shell .gold-maintenance-fields .loan-field textarea) {
            border-color: #c9dce4;
            border-radius: 4px;
          }

          :global(.loan-application-shell .gold-maintenance-fields .loan-field input[readonly]) {
            background: #f2f6f7;
            color: #526b76;
          }

          :global(.loan-application-shell .gold-table-actions) {
            display: flex;
            flex-wrap: wrap;
            gap: 8px;
            align-items: center;
          }

          :global(.loan-application-shell .gold-table-actions button) {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            min-height: 34px;
            padding: 0 12px;
            border: 1px solid #bfd4dc;
            border-radius: 4px;
            background: #fff;
            color: #225d72;
            font-size: 12px;
            font-weight: 700;
          }

          :global(.loan-application-shell .gold-data-table-wrap) {
            min-width: 0;
            overflow: visible;
          }

          :global(.loan-application-shell .gold-data-table-wrap .loan-data-table) {
            width: 100%;
            min-width: 0;
            table-layout: fixed;
          }

          :global(.loan-application-shell .gold-data-table-wrap th),
          :global(.loan-application-shell .gold-data-table-wrap td) {
            min-width: 0;
            overflow-wrap: anywhere;
          }

          :global(.loan-application-shell .gold-nominee-table .loan-field),
          :global(.loan-application-shell .gold-nominee-table .loan-field input),
          :global(.loan-application-shell .gold-nominee-table .loan-field select) {
            min-width: 0;
          }

          :global(.loan-application-shell .gold-nominee-table .loan-field input),
          :global(.loan-application-shell .gold-nominee-table .loan-field select) {
            padding-right: 7px;
            padding-left: 7px;
          }

          :global(.loan-application-shell .gold-nominee-table th) {
            padding: 7px 4px;
            font-size: 9px;
            line-height: 1.25;
            white-space: normal;
          }

          :global(.loan-application-shell .gold-nominee-table td) {
            padding: 5px 4px;
          }

          :global(.loan-application-shell .gold-nominee-table .loan-field > span:first-child) {
            display: none;
          }

          :global(.loan-application-shell .gold-upload-field) {
            min-width: 0;
          }

          :global(.loan-application-shell .gold-upload-label) {
            color: #365c6c;
            font-size: 10px;
            font-weight: 600;
          }

          :global(.loan-application-shell .gold-upload-field input) {
            max-width: 100%;
            min-width: 0;
            font-size: 9px;
          }

          :global(.loan-application-shell .gold-charges-list) {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 12px 16px;
          }

          :global(.loan-application-shell .loan-gold-radio-bar) {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 14px 24px;
          }

          :global(.loan-application-shell .loan-radio-group) {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 10px 16px;
            min-width: 0;
            margin: 0;
            padding: 10px 12px;
            border: 1px solid #d1e2e8;
            border-radius: 4px;
            background: rgba(255, 255, 255, 0.65);
          }

          :global(.loan-application-shell .loan-radio-group legend) {
            padding: 0 5px;
            color: #365c6c;
            font-size: 12px;
            font-weight: 700;
          }

          :global(.loan-application-shell .loan-radio-group label) {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            color: #355360;
            font-size: 12px;
          }

          :global(.loan-application-shell .loan-form-panel .loan-step-actions) {
            justify-content: flex-end;
            margin-top: 16px;
            padding-top: 14px;
          }

          :global(.loan-application-shell) {
            font-size: 11px;
          }

          :global(.loan-application-shell .loan-form-section-inner) {
            margin-top: 0;
            padding-top: 10px;
            padding-bottom: 10px;
          }

          :global(.loan-application-shell .loan-form-section-inner + .loan-form-section-inner) {
            margin-top: 12px;
          }

          :global(.loan-application-shell .panel-heading) {
            min-height: 34px;
            margin-bottom: 8px;
          }

          .gold-charges-section .loan-form-section-inner {
            max-width: 820px;
          }

          .gold-limit-row-wrap {
            padding: 10px 16px 12px !important;
          }

          .gold-limit-row {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 16px 20px;
          }

          .gold-limit-row > * {
            min-width: 0;
          }

          :global(.loan-application-shell .loan-field) {
            gap: 5px;
            font-size: 9px;
          }

          :global(.loan-application-shell .loan-field input),
          :global(.loan-application-shell .loan-field select),
          :global(.loan-application-shell .loan-field textarea) {
            height: 38px;
            min-height: 38px;
            font-size: 10px;
          }

          :global(.loan-application-shell .loan-field .lead-calendar-picker .lead-date-picker-trigger) {
            height: 38px;
            min-height: 38px;
            font-size: 10px;
          }

          :global(.loan-application-shell .loan-form-nav-item) {
            font-size: 11px;
          }

          :global(.loan-application-shell .loan-data-table td:nth-child(8)),
          :global(.loan-application-shell .loan-data-table td:nth-child(9)),
          :global(.loan-application-shell .loan-data-table td:nth-child(10)) {
            min-width: 105px;
          }

          :global(.loan-application-shell .loan-data-table td:nth-child(8) input),
          :global(.loan-application-shell .loan-data-table td:nth-child(9) input),
          :global(.loan-application-shell .loan-data-table td:nth-child(10) input) {
            min-height: 42px;
            font-size: 11px;
          }

          :global(.loan-application-shell .gold-inventory-table th) {
            padding: 7px 5px;
            text-align: center;
            font-size: 9px;
            line-height: 1.25;
          }

          :global(.loan-application-shell .gold-inventory-table td) {
            padding: 6px 5px;
            text-align: center;
          }

          :global(.loan-application-shell .gold-inventory-table .loan-field > span:first-child) {
            display: none;
          }

          :global(.loan-application-shell .gold-inventory-table td:nth-child(2) input),
          :global(.loan-application-shell .gold-inventory-table td:nth-child(3) input) {
            min-height: 40px;
            padding: 0 8px;
            font-size: 11px;
          }

          :global(.loan-application-shell .page-header h1) {
            font-size: 25px;
          }

          :global(.loan-application-shell .loan-form-section h2) {
            font-size: 17px;
          }

          :global(.loan-application-shell .loan-field) {
            min-width: 0;
            gap: 5px;
            font-size: 9px;
            line-height: 1.3;
          }

          :global(.loan-application-shell .loan-field input),
          :global(.loan-application-shell .loan-field select),
          :global(.loan-application-shell .loan-field textarea) {
            box-sizing: border-box;
            width: 100%;
            min-width: 0;
            height: 40px;
            min-height: 40px;
            padding: 0 10px;
            border-radius: 8px;
            background: #fff;
            font-family: inherit;
            font-size: 10px;
          }

          :global(.loan-application-shell .loan-field .lead-calendar-picker .lead-date-picker-trigger) {
            box-sizing: border-box;
            width: 100%;
            height: 40px;
            min-height: 40px;
            padding: 0 10px;
            border-radius: 8px;
            font-family: inherit;
            font-size: 12px;
          }

          .gold-borrower-four-grid,
          .gold-four-column-grid,
          .gold-standard-width-grid {
            grid-template-columns: repeat(4, minmax(0, 1fr));
            align-items: start;
            gap: 16px 20px;
          }

          .gold-borrower-three-grid,
          .gold-three-column-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
            align-items: start;
            gap: 16px 20px;
          }

          .gold-borrower-two-grid,
          .gold-two-column-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            align-items: start;
            gap: 16px 20px;
          }

          .gold-borrower-row,
          .gold-form-row {
            margin-top: 16px;
          }

          .gold-borrower-four-grid > *,
          .gold-standard-width-grid > *,
          .gold-borrower-three-grid > *,
          .gold-borrower-two-grid > *,
          .gold-three-column-grid > *,
          .gold-four-column-grid > *,
          .gold-two-column-grid > * {
            min-width: 0;
          }

          :global(.loan-field em) {
            color: #dc2626;
            font-style: normal;
          }

          :global(.loan-primary-btn) {
            background: #177e7a;
            border-color: #177e7a;
            color: #fff;
            box-shadow: 0 6px 18px rgba(23, 126, 122, 0.18);
          }

          .borrower-information-grid {
            grid-template-columns: repeat(4, minmax(0, 1fr));
            align-items: start;
            gap: 14px;
          }

          .borrower-information-grid > * {
            min-width: 0;
          }

          .loan-data-table-wrap {
            width: 100%;
            max-width: 100%;
            overflow: visible;
          }

          .gold-inventory-toolbar {
            display: flex;
            justify-content: flex-end;
            margin-bottom: 12px;
          }

          .loan-data-table {
            width: 100%;
            border-collapse: collapse;
          }

          .repayment-assumption,
          .section-help {
            margin: 12px 0 0;
            color: #708087;
            font-size: 12px;
            line-height: 1.55;
          }

          .repayment-table-scroll {
            overflow-x: auto;
            margin-top: 18px;
            border: 1px solid #dfe8eb;
            border-radius: 7px;
          }

          .repayment-table {
            min-width: 850px;
          }

          .repayment-empty {
            min-height: 140px;
            margin-top: 18px;
          }

          .security-file-control {
            position: relative;
            width: 100%;
            min-height: 42px;
            display: flex;
            align-items: center;
            gap: 8px;
            overflow: hidden;
            padding: 0 11px;
            border: 1px solid #dfe8eb;
            border-radius: 8px;
            color: #35535d;
            background: #f7fafb;
            font-size: 12px;
            font-weight: 500;
          }

          .security-file-control > span {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }

          .security-file-control input {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            cursor: pointer;
            opacity: 0;
          }

          .security-file-control:focus-within {
            border-color: #177e7a;
            box-shadow: 0 0 0 3px #177e7a1a;
          }

          .security-file-help {
            color: #7c8b8f;
            font-size: 10px;
            font-weight: 400;
            line-height: 1.4;
          }

          .security-message {
            margin-top: 14px;
            padding: 10px 12px;
            border: 1px solid #c9e6d6;
            border-radius: 7px;
            color: #25613d;
            background: #f1fbf5;
            font-size: 12px;
          }

          .security-actions {
            display: flex;
            justify-content: flex-end;
            gap: 10px;
            margin-top: 16px;
          }

          .workflow-unavailable {
            min-height: 180px;
            flex-direction: column;
            gap: 8px;
            padding: 24px;
            text-align: center;
          }

          .workflow-unavailable strong {
            color: #395b60;
          }

          .workflow-unavailable span {
            max-width: 460px;
            color: #708087;
            font-size: 12px;
            line-height: 1.5;
          }

          .loan-form-nav {
            display: flex;
            flex: 1 1 auto;
            flex-wrap: wrap;
            align-items: center;
            gap: 4px;
            min-width: 0;
            width: auto;
            padding: 5px 3px 0;
            border-bottom: 1px solid #afc4d2;
            background: #fff;
          }

          .loan-form-tab-header {
            display: flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
          }

          :global(.loan-form-tab-header .loan-form-back) {
            flex: 0 0 28px;
            width: 28px;
            height: 28px;
            min-height: 28px;
          }

          .loan-form-nav-item {
            flex: 1 1 125px;
            min-width: 0;
            min-height: 32px;
            padding: 5px 8px;
            border: 1px solid #b7cbd8;
            border-radius: 4px 4px 0 0;
            background: #f7fafc;
            color: #315a75;
            font-size: 10px;
            font-weight: 500;
            text-align: center;
            white-space: normal;
          }

          .loan-form-nav-item:hover {
            background: #e9f2f8;
            color: #1d4e6d;
          }

          .loan-form-nav-item.active {
            border-color: #9fb8c8;
            border-bottom: 3px solid #315f80;
            background: #dcebf5;
            color: #1d4e6d;
            font-weight: 700;
          }

          .loan-form-panel {
            padding: 4px 6px 6px;
            border: 1px solid #b7cbd7;
            border-top: 0;
            background: #edf5fa;
            scrollbar-width: none;
          }

          :global(.loan-form-panel::-webkit-scrollbar) {
            display: none;
          }

          :global(.loan-application-shell .gold-maintenance-section) {
            border: 0;
            border-radius: 0;
            background: transparent;
          }

          :global(.loan-application-shell .gold-maintenance-fields) {
            gap: 5px;
            padding: 3px 5px;
          }

          :global(.loan-application-shell .gold-maintenance-fields > .loan-form-grid),
          :global(.loan-application-shell .gold-account-grid),
          :global(.loan-application-shell .gold-account-name-grid),
          :global(.loan-application-shell .gold-account-manager-grid),
          :global(.loan-application-shell .gold-section-context),
          :global(.loan-application-shell .gold-limit-entry-grid),
          :global(.loan-application-shell .gold-basic-maintenance-grid),
          :global(.loan-application-shell .gold-valuer-grid) {
            gap: 8px 14px;
          }

          :global(.loan-application-shell .gold-maintenance-fields > .gold-account-primary-grid),
          :global(.loan-application-shell .gold-maintenance-fields > .gold-account-charges-grid),
          :global(.loan-application-shell .gold-maintenance-fields > .gold-account-dates-grid),
          :global(.loan-application-shell .gold-maintenance-fields > .gold-section-context) {
            grid-template-columns: repeat(4, minmax(0, 1fr));
          }

          :global(.loan-application-shell .gold-maintenance-fields > .gold-account-manager-grid),
          :global(.loan-application-shell .gold-maintenance-fields > .gold-valuer-grid) {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          :global(.loan-application-shell .gold-maintenance-fields > .gold-account-product-grid),
          :global(.loan-application-shell .gold-maintenance-fields > .gold-account-name-grid),
          :global(.loan-application-shell .gold-maintenance-fields > .gold-account-alias-grid),
          :global(.loan-application-shell .gold-maintenance-fields > .gold-account-freeze-grid) {
            grid-template-columns: repeat(4, minmax(0, 1fr));
          }

          :global(.loan-application-shell .gold-maintenance-fields > .gold-limit-entry-grid),
          :global(.loan-application-shell .gold-maintenance-fields > .gold-basic-maintenance-grid) {
            grid-template-columns: repeat(4, minmax(0, 1fr));
          }

          :global(.loan-application-shell .gold-maintenance-fields > .gold-limit-entry-three-grid) {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }

          :global(.loan-application-shell .gold-form-row) {
            margin-top: 5px;
          }

          :global(.loan-application-shell .gold-section-context) {
            padding-bottom: 7px;
            border-bottom: 1px solid #cfdee7;
          }

          :global(.loan-application-shell .loan-field) {
            display: grid;
            grid-template-columns: minmax(72px, 40%) minmax(0, 1fr);
            align-items: center;
            gap: 7px;
            color: #284c66;
            font-size: 12px;
            font-weight: 500;
          }

          :global(.loan-application-shell .loan-field > span:first-child) {
            margin: 0;
            color: #244e6c;
            font-size: 12px;
            font-weight: 600;
            text-align: left;
            line-height: 1.2;
          }

          :global(.loan-application-shell .loan-field input),
          :global(.loan-application-shell .loan-field select),
          :global(.loan-application-shell .loan-field textarea) {
            width: 100%;
            min-width: 0;
            height: 28px;
            min-height: 28px;
            padding: 0 7px;
            border: 1px solid #b5c8d6;
            border-radius: 3px;
            background-color: #f7fbff;
            color: #244b66;
            font-size: 11px;
          }

          :global(.loan-application-shell .loan-field select) {
            padding-right: 22px;
          }

          :global(.loan-application-shell .loan-field input[readonly]) {
            background: #eaf2f7;
            color: #607989;
          }

          :global(.loan-application-shell .loan-field input:disabled),
          :global(.loan-application-shell .loan-field select:disabled) {
            background: #edf4f8;
            color: #657f8e;
            opacity: 1;
          }

          :global(.loan-application-shell .loan-field .lead-calendar-picker) {
            min-width: 0;
          }

          :global(.loan-application-shell .loan-field .lead-calendar-picker .lead-date-picker-trigger) {
            width: 100%;
            min-width: 0;
            height: 28px;
            min-height: 28px;
            padding: 0 7px;
            border: 1px solid #b5c8d6;
            border-radius: 3px;
            background: #f7fbff;
            color: #244b66;
            font-size: 11px;
          }

          :global(.loan-application-shell .loan-field .field-error) {
            grid-column: 2;
            margin-top: 1px;
            font-size: 9px;
            line-height: 1.2;
          }

          :global(.loan-application-shell .gold-data-table-wrap .loan-field) {
            display: block;
          }

          :global(.loan-application-shell .gold-data-table-wrap .loan-field > span:first-child) {
            display: none;
          }

          :global(.loan-application-shell .gold-data-table-wrap .loan-field input),
          :global(.loan-application-shell .gold-data-table-wrap .loan-field select) {
            height: 23px;
            min-height: 23px;
            padding: 0 5px;
            font-size: 9px;
          }

          :global(.loan-application-shell .gold-data-table-wrap .loan-field .field-error) {
            font-size: 9px;
          }

          :global(.loan-application-shell .gold-upload-label) {
            display: none;
          }

          :global(.loan-application-shell .gold-nominee-table),
          :global(.loan-application-shell .gold-inventory-table) {
            border: 1px solid #8198a7;
            background: #fff;
            font-size: 9px;
          }

          :global(.loan-application-shell .gold-nominee-table th),
          :global(.loan-application-shell .gold-inventory-table th) {
            padding: 4px;
            border: 1px solid #b5c7d2;
            background: #dceaf4;
            color: #244e6c;
            font-size: 9px;
            text-align: left;
          }

          :global(.loan-application-shell .gold-nominee-table td),
          :global(.loan-application-shell .gold-inventory-table td) {
            padding: 4px;
            border: 1px solid #b5c7d2;
          }

          :global(.loan-application-shell .gold-nominee-table .loan-field),
          :global(.loan-application-shell .gold-inventory-table .loan-field) {
            display: block;
          }

          :global(.loan-application-shell .gold-table-actions) {
            gap: 5px;
          }

          :global(.loan-application-shell .gold-table-actions button) {
            min-height: 25px;
            padding: 0 8px;
            border-radius: 3px;
            color: #274f6b;
            font-size: 10px;
          }

          :global(.loan-application-shell .loan-form-panel .loan-step-actions button) {
            min-width: 60px;
            min-height: 26px;
            padding: 0 12px;
            border-radius: 3px;
            font-size: 10px;
          }

          :global(.loan-application-shell .loan-form-panel .loan-step-actions) {
            justify-content: flex-start;
            gap: 7px;
            margin-top: 8px;
            padding-top: 7px;
            border-top: 1px solid #c6d6df;
          }

          :global(.loan-application-shell .loan-form-panel .loan-step-actions .loan-primary-btn) {
            margin-left: auto;
          }

          :global(.loan-application-shell .loan-primary-btn) {
            background: #315f80;
            border-color: #315f80;
            box-shadow: none;
          }

          .loan-form-nav-item:focus-visible,
          :global(.loan-dashboard-back:focus-visible) {
            outline: 3px solid #177e7a55;
            outline-offset: 2px;
          }

          @media (max-width: 1000px) {
            .loan-form-layout {
              grid-template-columns: minmax(0, 1fr);
              gap: 0;
            }

            :global(.loan-application-shell .gold-maintenance-fields > .loan-form-grid),
            :global(.loan-application-shell .gold-account-grid),
            :global(.loan-application-shell .gold-account-name-grid),
            :global(.loan-application-shell .gold-account-manager-grid),
            :global(.loan-application-shell .gold-section-context),
            :global(.loan-application-shell .gold-limit-entry-grid),
            :global(.loan-application-shell .gold-limit-entry-three-grid),
            :global(.loan-application-shell .gold-basic-maintenance-grid),
            :global(.loan-application-shell .gold-valuer-grid) {
              grid-template-columns: repeat(2, minmax(0, 1fr));
            }

            :global(.loan-application-shell .gold-data-table-wrap .loan-data-table),
            :global(.loan-application-shell .gold-data-table-wrap .loan-data-table tbody),
            :global(.loan-application-shell .gold-data-table-wrap .loan-data-table tbody tr),
            :global(.loan-application-shell .gold-data-table-wrap .loan-data-table tbody td) {
              display: block;
              width: 100%;
            }

            :global(.loan-application-shell .gold-data-table-wrap .loan-data-table colgroup),
            :global(.loan-application-shell .gold-data-table-wrap .loan-data-table thead) {
              display: none;
            }

            :global(.loan-application-shell .gold-data-table-wrap .loan-data-table tbody) {
              display: grid;
              gap: 10px;
            }

            :global(.loan-application-shell .gold-data-table-wrap .loan-data-table tbody tr) {
              display: grid;
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 10px;
              padding: 12px;
              border: 1px solid #d6e5ea;
              border-radius: 7px;
              background: #fff;
            }

            :global(.loan-application-shell .gold-data-table-wrap .loan-data-table tbody td) {
              min-width: 0;
              padding: 0;
              border: 0;
              text-align: left;
            }

            :global(.loan-application-shell .gold-data-table-wrap .loan-data-table tbody td:first-child) {
              grid-column: 1 / -1;
              padding-bottom: 6px;
              border-bottom: 1px solid #edf2f3;
              color: #17637a;
              font-size: 11px;
              font-weight: 700;
            }

            :global(.loan-application-shell .gold-nominee-table tbody td:first-child::before) {
              content: "Nominee ";
            }

            :global(.loan-application-shell .gold-inventory-table tbody td:first-child::before) {
              content: "Security item ";
            }

            :global(.loan-application-shell .gold-inventory-table .loan-field > span:first-child) {
              display: block;
            }

            :global(.loan-application-shell .gold-nominee-table .loan-field > span:first-child) {
              display: block;
            }

            :global(.loan-application-shell .gold-upload-label) {
              display: block;
            }

            :global(.loan-application-shell .gold-data-table-wrap .loan-field),
            :global(.loan-application-shell .gold-data-table-wrap .loan-field input),
            :global(.loan-application-shell .gold-data-table-wrap .loan-field select) {
              min-width: 0;
            }

            .gold-borrower-four-grid {
              grid-template-columns: repeat(4, minmax(0, 1fr));
              gap: 12px;
            }

            .gold-standard-width-grid {
              grid-template-columns: repeat(4, minmax(0, 1fr));
              gap: 12px;
            }

            .gold-four-column-grid {
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 16px;
            }

            .gold-borrower-three-grid,
            .gold-three-column-grid {
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 16px;
            }
          }

          @media (max-width: 720px) {
            :global(.loan-application-card) {
              padding: 16px;
            }

            .loan-form-tab-header {
              align-items: flex-start;
              gap: 5px;
            }

            .loan-form-layout {
              grid-template-columns: 1fr;
              gap: 0;
              min-height: 0;
            }

            .loan-form-nav {
              display: flex;
              flex-wrap: wrap;
              gap: 3px;
              overflow: visible;
              padding: 3px 3px 0;
              border-right: 0;
              border-bottom: 1px solid #d5e4e9;
            }

            .loan-form-nav-item {
              flex: 1 1 calc(50% - 3px);
              min-width: 0;
              min-height: 30px;
              padding: 4px 5px;
              font-size: 10px;
              white-space: normal;
            }

            .loan-form-nav-number {
              width: 23px;
              height: 23px;
              flex-basis: 23px;
            }

            :global(.loan-application-shell .gold-charges-list),
            :global(.loan-application-shell .loan-gold-radio-bar) {
              grid-template-columns: repeat(2, minmax(0, 1fr));
            }

            .gold-borrower-four-grid,
            .gold-standard-width-grid,
            .gold-borrower-three-grid,
            .gold-borrower-two-grid,
            .gold-three-column-grid,
            .gold-four-column-grid,
            .gold-two-column-grid {
              grid-template-columns: repeat(2, minmax(0, 1fr));
            }

            .security-actions {
              flex-direction: column-reverse;
            }

            .security-actions button {
              width: 100%;
            }
          }

          @media (max-width: 440px) {
            .gold-limit-row {
              grid-template-columns: 1fr;
            }

            :global(.loan-application-shell .gold-data-table-wrap .loan-data-table tbody tr) {
              grid-template-columns: minmax(0, 1fr);
            }

            :global(.loan-application-shell .gold-maintenance-fields > .loan-form-grid),
            :global(.loan-application-shell .gold-account-grid),
            :global(.loan-application-shell .gold-account-name-grid),
            :global(.loan-application-shell .gold-account-manager-grid),
            :global(.loan-application-shell .gold-section-context),
            :global(.loan-application-shell .gold-limit-entry-grid),
            :global(.loan-application-shell .gold-basic-maintenance-grid),
            :global(.loan-application-shell .gold-valuer-grid),
            :global(.loan-application-shell .gold-charges-list),
            :global(.loan-application-shell .loan-gold-radio-bar) {
              grid-template-columns: 1fr;
            }

            .gold-borrower-four-grid,
            .gold-standard-width-grid,
            .gold-borrower-three-grid,
            .gold-borrower-two-grid,
            .gold-three-column-grid,
            .gold-four-column-grid,
            .gold-two-column-grid {
              grid-template-columns: 1fr;
            }
          }

          @media (max-width: 720px) {
            :global(.loan-application-shell .loan-form-panel .loan-step-actions .loan-primary-btn) {
              margin-left: 0;
            }
          }

          :global(.loan-application-shell .gold-account-info-section) {
            border: 0;
            border-radius: 4px;
            background: #eaf4f8;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-maintenance-fields) {
            gap: 7px 14px;
            padding: 10px 12px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid) {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid) {
            width: 50%;
            grid-template-columns: repeat(4, minmax(0, 1fr));
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid .loan-field) {
            grid-template-columns: minmax(48px, 66px) minmax(0, 1fr);
            gap: 4px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-product-grid),
          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid),
          :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid),
          :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid),
          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid),
          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid),
          :global(.loan-application-shell .gold-account-info-section .gold-account-manager-grid) {
            grid-template-columns: repeat(4, minmax(0, 1fr));
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .loan-field:nth-child(3)) {
            grid-column: 3 / 5;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field:first-child) {
            grid-column: 1 / 3;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:nth-child(2)) {
            grid-column: 2 / 4;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field) {
            grid-column: span 2;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:nth-child(1)) {
            grid-column: 1 / 3;
            grid-row: 1;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:nth-child(2)) {
            grid-column: 3 / 5;
            grid-row: 1;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:nth-child(3)) {
            grid-column: 3 / 5;
            grid-row: 2;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:nth-child(4)) {
            grid-column: 3 / 5;
            grid-row: 3;
          }

          :global(.loan-application-shell .gold-account-info-section .loan-field) {
            grid-template-columns: minmax(72px, 120px) minmax(0, 1fr);
            gap: 6px;
            font-size: 11px;
          }

          :global(.loan-application-shell .gold-account-info-section .loan-field > span:first-child) {
            color: #244e6c;
            font-size: 11px;
            text-align: right;
          }

          :global(.loan-application-shell .gold-account-info-section .loan-field input),
          :global(.loan-application-shell .gold-account-info-section .loan-field select),
          :global(.loan-application-shell .gold-account-info-section .loan-field .lead-calendar-picker .lead-date-picker-trigger) {
            height: 30px;
            min-height: 30px;
            border-color: #b5c8d6;
            border-radius: 3px;
            background-color: #f7fbff;
            font-size: 11px;
          }

          @media (max-width: 1000px) {
            :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid) {
              width: 100%;
              grid-template-columns: repeat(2, minmax(0, 1fr));
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-product-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-manager-grid) {
              grid-template-columns: repeat(2, minmax(0, 1fr));
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .loan-field:nth-child(3)),
            :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field:first-child),
            :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:nth-child(2)),
            :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field) {
              grid-column: auto;
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field) {
              grid-column: auto;
              grid-row: auto;
            }
          }

          @media (max-width: 720px) {
            :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-product-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-manager-grid) {
              width: 100%;
              grid-template-columns: repeat(2, minmax(0, 1fr));
            }
          }

          @media (max-width: 440px) {
            :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-product-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-manager-grid) {
              grid-template-columns: minmax(0, 1fr);
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .loan-field:nth-child(3)),
            :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field:first-child),
            :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:nth-child(2)),
            :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field),
            :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field) {
              grid-column: auto;
              grid-row: auto;
            }

            :global(.loan-application-shell .gold-account-info-section .loan-field) {
              grid-template-columns: minmax(88px, 35%) minmax(0, 1fr);
            }
          }

          :global(.loan-application-shell .gold-account-info-section) {
            background: #eaf4f8;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-maintenance-fields) {
            gap: 6px 14px;
            padding: 8px 12px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid),
          :global(.loan-application-shell .gold-account-info-section .gold-account-product-grid),
          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid),
          :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid),
          :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid),
          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid),
          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid) {
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 6px 14px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(1)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(3)) {
            grid-column: 1 / 3;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(2)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(4)) {
            grid-column: 4 / 5;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair),
          :global(.loan-application-shell .gold-account-info-section .gold-account-scheme-pair) {
            display: grid;
            grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
            align-items: center;
            gap: 6px;
            min-width: 0;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair) {
            grid-column: 1 / 3;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-scheme-pair) {
            grid-column: 3 / 5;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair > .loan-field:first-child),
          :global(.loan-application-shell .gold-account-info-section .gold-account-scheme-pair > .loan-field:first-child) {
            grid-template-columns: minmax(76px, 84px) minmax(0, 1fr);
            gap: 5px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair > .loan-field:nth-child(2) > span:first-child),
          :global(.loan-application-shell .gold-account-info-section .gold-account-scheme-pair > .loan-field:nth-child(2) > span:first-child),
          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid > .loan-field:not(:first-child) > span:first-child),
          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-pair > .loan-field:nth-child(2) > span:first-child) {
            position: absolute;
            width: 1px;
            height: 1px;
            margin: -1px;
            padding: 0;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
            white-space: nowrap;
            border: 0;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair > .loan-field:nth-child(2)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-scheme-pair > .loan-field:nth-child(2)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid > .loan-field:not(:first-child)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-pair > .loan-field:nth-child(2)) {
            grid-template-columns: minmax(0, 1fr);
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid) {
            width: 50%;
            grid-template-columns: repeat(4, minmax(0, 1fr));
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid > .loan-field:first-child) {
            grid-template-columns: minmax(58px, 66px) minmax(0, 1fr);
            gap: 4px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid > .loan-field:first-child select),
          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-pair > .loan-field:first-child select) {
            max-width: 44px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid > .loan-field:not(:first-child) input) {
            max-width: 138px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .gold-account-alias-pair) {
            display: grid;
            grid-column: 1 / 4;
            grid-template-columns: minmax(0, 150px) minmax(0, 1fr);
            align-items: center;
            gap: 6px;
            min-width: 0;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-pair > .loan-field:first-child) {
            grid-template-columns: minmax(76px, 84px) minmax(0, 1fr);
            gap: 5px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .loan-field) {
            grid-column: 4 / 5;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field:nth-child(1)) {
            grid-column: 1 / 2;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field:nth-child(2)) {
            grid-column: 2 / 4;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field:nth-child(3)) {
            grid-column: 4 / 5;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:first-child),
          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(1)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(3)) {
            grid-column: 1 / 2;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:nth-child(2)) {
            grid-column: 2 / 4;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(2)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(4)) {
            grid-column: 4 / 5;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:nth-child(1)) {
            grid-column: 1 / 2;
            grid-row: 1;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:nth-child(2)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:nth-child(3)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:nth-child(4)) {
            grid-column: 4 / 5;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:nth-child(2)) {
            grid-row: 1;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:nth-child(3)) {
            grid-row: 2;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:nth-child(4)) {
            grid-row: 3;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-manager-grid) {
            grid-template-columns: 180px minmax(0, 430px);
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-manager-grid > .loan-field:first-child) {
            grid-template-columns: minmax(0, 130px) 50px;
            gap: 5px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-manager-grid > .loan-field:nth-child(2)) {
            grid-template-columns: minmax(0, 1fr);
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-manager-grid > .loan-field:nth-child(2) > span:first-child) {
            position: absolute;
            width: 1px;
            height: 1px;
            margin: -1px;
            padding: 0;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
            white-space: nowrap;
            border: 0;
          }

          .gold-account-info-nav {
            flex-wrap: nowrap;
            justify-content: flex-start;
            gap: 0;
            padding: 3px 0 0;
          }

          .gold-account-info-nav .loan-form-nav-item {
            flex: 0 0 auto;
            min-height: 30px;
            padding: 4px 12px;
            white-space: nowrap;
          }

          @media (max-width: 720px) {
            .gold-account-info-nav {
              flex-wrap: wrap;
            }

            .gold-account-info-nav .loan-form-nav-item {
              white-space: normal;
            }
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair > .loan-field:nth-child(2) .field-error),
          :global(.loan-application-shell .gold-account-info-section .gold-account-scheme-pair > .loan-field:nth-child(2) .field-error),
          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid > .loan-field:not(:first-child) .field-error),
          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-pair > .loan-field:nth-child(2) .field-error),
          :global(.loan-application-shell .gold-account-info-section .gold-account-manager-grid > .loan-field:nth-child(2) .field-error) {
            grid-column: 1;
          }

          :global(.loan-application-shell .gold-account-info-section .loan-field) {
            grid-template-columns: minmax(78px, 86px) minmax(0, 1fr);
            gap: 5px;
            font-size: 11px;
          }

          :global(.loan-application-shell .gold-account-info-section .loan-field > span:first-child) {
            font-size: 11px;
            text-align: right;
            white-space: nowrap;
          }

          :global(.loan-application-shell .gold-account-info-section .loan-field input),
          :global(.loan-application-shell .gold-account-info-section .loan-field select),
          :global(.loan-application-shell .gold-account-info-section .loan-field .lead-calendar-picker .lead-date-picker-trigger) {
            box-sizing: border-box;
            height: 26px;
            min-height: 26px;
            padding: 0 7px;
            border-color: #b5c8d6;
            border-radius: 3px;
            background: #f7fbff;
            font-size: 11px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(1) input) {
            max-width: 106px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(2) select),
          :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(3) input),
          :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(4) .lead-date-picker-trigger),
          :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair > .loan-field:first-child select),
          :global(.loan-application-shell .gold-account-info-section .gold-account-scheme-pair > .loan-field:first-child select),
          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .loan-field input),
          :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field input),
          :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field select),
          :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:first-child select),
          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field select),
          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field input),
          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field select) {
            max-width: 136px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair > .loan-field:nth-child(2) input),
          :global(.loan-application-shell .gold-account-info-section .gold-account-scheme-pair > .loan-field:nth-child(2) input) {
            max-width: none;
          }

          @media (max-width: 1000px) {
            :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid) {
              grid-template-columns: repeat(2, minmax(0, 1fr));
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field) {
              grid-column: auto;
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair),
            :global(.loan-application-shell .gold-account-info-section .gold-account-scheme-pair) {
              grid-column: span 2;
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid) {
              width: 100%;
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .gold-account-alias-pair) {
              grid-column: 1 / 2;
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-manager-grid) {
              grid-template-columns: 180px minmax(0, 430px);
            }
          }

          @media (max-width: 720px) {
            :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field),
            :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(n)),
            :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair),
            :global(.loan-application-shell .gold-account-info-section .gold-account-scheme-pair),
            :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid > .loan-field),
            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .gold-account-alias-pair),
            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .loan-field),
            :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field),
            :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field),
            :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field),
            :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field) {
              grid-column: 1 / -1;
              grid-row: auto;
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair),
            :global(.loan-application-shell .gold-account-info-section .gold-account-scheme-pair) {
              grid-template-columns: minmax(150px, 0.9fr) minmax(0, 1.1fr);
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .gold-account-alias-pair) {
              grid-template-columns: minmax(0, 150px) minmax(0, 1fr);
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-manager-grid) {
              grid-template-columns: minmax(0, 180px) minmax(0, 1fr);
            }
          }

          @media (max-width: 440px) {
            :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-product-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-manager-grid) {
              grid-template-columns: minmax(0, 1fr);
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair),
            :global(.loan-application-shell .gold-account-info-section .gold-account-scheme-pair),
            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .gold-account-alias-pair) {
              grid-template-columns: minmax(0, 1fr);
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-manager-grid) {
              grid-template-columns: minmax(0, 180px) minmax(0, 1fr);
            }
          }

          :global(.loan-application-shell .gold-account-info-panel) {
            padding: 4px 6px 6px;
            background: #eaf4f8;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(1)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(3)) {
            justify-self: start;
            width: 300px;
            margin-left: 72px;
            grid-template-columns: 86px 136px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(2)) {
            margin-left: 36px;
            grid-template-columns: 42px 136px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(4)) {
            margin-left: -40px;
            grid-template-columns: 120px 136px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair) {
            box-sizing: border-box;
            padding-left: 72px;
            grid-template-columns: 220px minmax(0, 1fr);
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-scheme-pair) {
            box-sizing: border-box;
            padding-left: 100px;
            grid-template-columns: 250px minmax(0, 1fr);
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid) {
            box-sizing: border-box;
            width: calc(50% - 72px);
            margin-left: 72px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid > .loan-field:first-child) {
            grid-template-columns: 84px 44px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .gold-account-alias-pair) {
            margin-left: 72px;
            grid-template-columns: 150px minmax(0, 1fr);
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field:nth-child(2)) {
            margin-left: 150px;
            grid-template-columns: 120px 136px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:nth-child(2)) {
            margin-left: 150px;
            grid-template-columns: 120px 258px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:first-child) {
            margin-left: 72px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field) {
            grid-template-columns: 120px 136px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(1)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(3)) {
            grid-template-columns: 86px 136px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(2)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(4)) {
            grid-template-columns: 120px 136px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-manager-grid) {
            grid-template-columns: 216px minmax(0, 430px);
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-manager-grid > .loan-field:first-child) {
            grid-template-columns: 158px 50px;
          }

          @media (max-width: 1000px) {
            :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid) {
              grid-template-columns: repeat(2, minmax(0, 1fr));
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field),
            :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(n)),
            :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair),
            :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .gold-account-alias-pair),
            :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field),
            :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field),
            :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field) {
              margin-left: 0;
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(n)) {
              width: auto;
              grid-column: auto;
              grid-template-columns: minmax(78px, 86px) minmax(0, 136px);
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid) {
              width: 100%;
            }
          }

          @media (max-width: 720px) {
            :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(n)),
            :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair),
            :global(.loan-application-shell .gold-account-info-section .gold-account-scheme-pair),
            :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .gold-account-alias-pair),
            :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field),
            :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field),
            :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field),
            :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field) {
              grid-column: 1 / -1;
              grid-row: auto;
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair),
            :global(.loan-application-shell .gold-account-info-section .gold-account-scheme-pair) {
              grid-template-columns: minmax(0, 1fr);
              padding-left: 0;
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid) {
              width: 100%;
            }
          }

          @media (max-width: 440px) {
            :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-product-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid) {
              grid-template-columns: minmax(0, 1fr);
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(n)) {
              grid-column: 1;
            }
          }

          :global(.loan-application-shell .gold-account-info-section .gold-maintenance-fields) {
            gap: 2px 14px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-form-row) {
            margin-top: 2px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(1)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(3)) {
            margin-left: 56px;
            grid-template-columns: 78px 136px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(2)) {
            margin-left: -8px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(4)) {
            margin-left: -84px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair) {
            padding-left: 60px;
            grid-template-columns: 190px minmax(0, 1fr);
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair > .loan-field:first-child) {
            grid-template-columns: 74px 136px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-scheme-pair) {
            padding-left: 56px;
            grid-template-columns: 202px minmax(0, 1fr);
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-scheme-pair > .loan-field:first-child) {
            grid-template-columns: 71px 136px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid) {
            width: calc(50% - 110px);
            margin-left: 40px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid > .loan-field:first-child) {
            grid-template-columns: 74px 44px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .gold-account-alias-pair) {
            box-sizing: border-box;
            width: 550px;
            max-width: calc(100% - 40px);
            margin-left: 40px;
            grid-template-columns: 115px minmax(0, 1fr);
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-pair > .loan-field:first-child) {
            grid-template-columns: 74px 44px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .loan-field) {
            margin-left: -56px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field:first-child),
          :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:first-child),
          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(1)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(3)) {
            margin-left: 56px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field:nth-child(2)) {
            margin-left: 96px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field:nth-child(3)) {
            margin-left: -56px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:nth-child(2)) {
            margin-left: 39px;
            grid-template-columns: 143px 258px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(1)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(3)) {
            grid-template-columns: 78px 136px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(2)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(4)) {
            margin-left: -123px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:first-child) {
            margin-left: 15px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:nth-child(2)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:nth-child(3)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:nth-child(4)) {
            margin-left: -154px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-manager-grid) {
            grid-template-columns: 200px minmax(0, 430px);
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-manager-grid > .loan-field:first-child) {
            grid-template-columns: 142px 50px;
          }

          @media (max-width: 1000px) {
            :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid) {
              grid-template-columns: repeat(2, minmax(0, 1fr));
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(n)),
            :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .gold-account-alias-pair),
            :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field),
            :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field),
            :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field),
            :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field) {
              margin-left: 0;
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid > .loan-field:nth-child(n)) {
              width: auto;
              grid-column: auto;
              grid-template-columns: minmax(78px, 86px) minmax(0, 136px);
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid) {
              width: 100%;
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .gold-account-alias-pair) {
              width: 100%;
              max-width: 100%;
            }
          }

          @media (max-width: 720px) {
            :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair),
            :global(.loan-application-shell .gold-account-info-section .gold-account-scheme-pair) {
              grid-column: 1 / -1;
              grid-template-columns: minmax(0, 1fr);
              padding-left: 0;
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .gold-account-alias-pair) {
              grid-column: 1 / -1;
              grid-template-columns: 115px minmax(0, 1fr);
            }
          }

          @media (max-width: 440px) {
            :global(.loan-application-shell .gold-account-info-section .gold-account-primary-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-product-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid),
            :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid) {
              grid-template-columns: minmax(0, 1fr);
            }
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid) {
            width: calc(50% - 80px);
            margin-left: 56px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid > .loan-field:first-child) {
            grid-template-columns: 84px 44px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .gold-account-alias-pair) {
            width: 503px;
            max-width: calc(100% - 52px);
            margin-left: 52px;
            grid-template-columns: 128px minmax(0, 1fr);
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field:nth-child(2)) {
            margin-left: 116px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field:nth-child(3)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .loan-field) {
            margin-left: -56px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:nth-child(2)) {
            margin-left: 68px;
            grid-template-columns: 174px 258px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:nth-child(3)) {
            grid-column: 4 / 5;
            grid-row: 1;
            margin-left: 5px;
            grid-template-columns: 66px 136px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:first-child) {
            grid-column: 1 / 2;
            grid-row: 1;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair) {
            grid-column: 1 / -1;
            grid-template-columns: 230px minmax(0, 360px);
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair > .loan-field:first-child) {
            grid-template-columns: 90px 136px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-product-pair > .loan-field:nth-child(2) input) {
            max-width: 360px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:nth-child(2)) {
            grid-column: 2 / 4;
            grid-row: 1;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(1)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(3)) {
            grid-column: 1 / 2;
            margin-left: 56px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(2)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(4)) {
            grid-column: 4 / 5;
            margin-left: -85px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(1)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(2)) {
            grid-row: 1;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(3)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(4)) {
            grid-row: 2;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:nth-child(1)) {
            grid-column: 1 / 2;
            grid-row: 1;
            margin-left: 15px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:nth-child(2)) {
            grid-column: 4 / 5;
            grid-row: 1;
            margin-left: -79px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:nth-child(3)) {
            grid-column: 4 / 5;
            grid-row: 2;
            margin-left: -86px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field:first-child),
          :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:first-child),
          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(1)),
          :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(3)) {
            margin-left: 56px;
          }

          @media (max-width: 1000px) {
            :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid) {
              width: 100%;
              margin-left: 0;
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .gold-account-alias-pair) {
              width: 100%;
              max-width: 100%;
              margin-left: 0;
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-system-grid > .loan-field),
            :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field),
            :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field),
            :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field) {
              margin-left: 0;
            }
          }

          @media (max-width: 720px) {
            :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:nth-child(1)),
            :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:nth-child(2)),
            :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:nth-child(3)),
            :global(.loan-application-shell .gold-account-info-section .gold-account-charges-grid > .loan-field:nth-child(n)),
            :global(.loan-application-shell .gold-account-info-section .gold-account-dates-grid > .loan-field:nth-child(n)) {
              grid-column: 1 / -1;
              grid-row: auto;
              margin-left: 0;
            }
          }

          :global(.loan-application-shell .gold-account-info-panel .loan-step-actions) {
            margin-top: 0;
            padding: 8px 12px 12px;
            border: 0;
            background: #eaf4f8;
          }

          :global(.loan-application-shell .loan-form-panel:not(.gold-account-info-panel)) {
            background: #eaf4f8;
          }

          :global(.loan-application-shell .loan-form-panel:not(.gold-account-info-panel) .gold-maintenance-section) {
            border-color: #b5c8d6;
            border-radius: 4px;
            background: #eaf4f8;
          }

          :global(.loan-application-shell .loan-form-panel:not(.gold-account-info-panel) .gold-maintenance-fields) {
            gap: 6px;
            padding: 8px 12px;
          }

          :global(.loan-application-shell .loan-form-panel:not(.gold-account-info-panel) .gold-maintenance-section .loan-field) {
            gap: 5px;
            font-size: 11px;
          }

          :global(.loan-application-shell .loan-form-panel:not(.gold-account-info-panel) .gold-maintenance-section .loan-field > span:first-child) {
            color: #244e6c;
            font-size: 11px;
          }

          :global(.loan-application-shell .loan-form-panel:not(.gold-account-info-panel) .gold-maintenance-section .loan-field input),
          :global(.loan-application-shell .loan-form-panel:not(.gold-account-info-panel) .gold-maintenance-section .loan-field select),
          :global(.loan-application-shell .loan-form-panel:not(.gold-account-info-panel) .gold-maintenance-section .loan-field .lead-calendar-picker .lead-date-picker-trigger) {
            box-sizing: border-box;
            height: 26px;
            min-height: 26px;
            padding: 0 7px;
            border-color: #b5c8d6;
            border-radius: 3px;
            background: #f7fbff;
            font-size: 11px;
          }

          :global(.loan-application-shell .loan-form-panel:not(.gold-account-info-panel) .gold-maintenance-section .gold-data-table-wrap .loan-field input),
          :global(.loan-application-shell .loan-form-panel:not(.gold-account-info-panel) .gold-maintenance-section .gold-data-table-wrap .loan-field select) {
            height: 23px;
            min-height: 23px;
            padding: 0 5px;
            font-size: 9px;
          }

          :global(.loan-application-shell .loan-form-panel:not(.gold-account-info-panel) .gold-maintenance-section .gold-data-table-wrap .loan-field > span:first-child) {
            font-size: 9px;
          }

          :global(.loan-application-shell .loan-form-panel:not(.gold-account-info-panel) .gold-maintenance-section .loan-radio-group) {
            border-color: #b5c8d6;
            background: #f7fbff;
          }

          :global(.loan-application-shell .loan-form-panel:not(.gold-account-info-panel) .gold-maintenance-section .loan-radio-group legend),
          :global(.loan-application-shell .loan-form-panel:not(.gold-account-info-panel) .gold-maintenance-section .loan-radio-group label) {
            color: #244e6c;
            font-size: 11px;
          }

          :global(.loan-application-shell .loan-form-panel:not(.gold-account-info-panel) .loan-step-actions) {
            margin-top: 0;
            padding: 8px 12px 12px;
            border: 0;
            background: #eaf4f8;
          }

          :global(.loan-application-shell .gold-maintenance-fields > .loan-form-grid.gold-form-context) {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            align-items: center;
            gap: 8px 14px;
            margin: 0 0 2px;
            padding: 3px 12px 8px;
          }

          :global(.loan-application-shell .gold-nomination-section .gold-form-context) {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            margin-bottom: 8px;
            padding-bottom: 10px;
            border-bottom: 1px solid #b5c8d6;
          }

          :global(.loan-application-shell .gold-charges-section .gold-charge-context) {
            margin-bottom: 8px;
            padding-bottom: 10px;
            border-bottom: 1px solid #b5c8d6;
          }

          :global(.loan-application-shell .gold-disbursement-context) {
            margin-bottom: 8px;
            padding-bottom: 10px;
            border-bottom: 1px solid #b5c8d6;
          }

          :global(.loan-application-shell .gold-form-context > .loan-field:first-child),
          :global(.loan-application-shell .gold-form-context > .loan-field:nth-child(3)) {
            margin-left: 38px;
            grid-template-columns: 120px minmax(0, 1fr);
          }

          :global(.loan-application-shell .gold-nomination-section .gold-form-context > .loan-field:first-child),
          :global(.loan-application-shell .gold-nomination-section .gold-form-context > .loan-field:nth-child(3)) {
            grid-template-columns: 103px minmax(0, 1fr);
          }

          :global(.loan-application-shell .gold-charge-context > .loan-field:first-child),
          :global(.loan-application-shell .gold-charge-context > .loan-field:nth-child(3)) {
            grid-template-columns: 103px minmax(0, 1fr);
          }

          :global(.loan-application-shell .gold-disbursement-context > .loan-field:first-child),
          :global(.loan-application-shell .gold-disbursement-context > .loan-field:nth-child(3)) {
            grid-template-columns: 103px minmax(0, 1fr);
          }

          :global(.loan-application-shell .gold-nomination-section .gold-form-context .loan-field > span:first-child) {
            font-size: 12px;
          }

          :global(.loan-application-shell .gold-form-context > .loan-field:first-child input) {
            max-width: 106px;
          }

          :global(.loan-application-shell .gold-form-context > .loan-field:nth-child(3) input) {
            max-width: 495px;
          }

          :global(.loan-application-shell .gold-form-context > .loan-field:nth-child(2)),
          :global(.loan-application-shell .gold-form-context > .loan-field:nth-child(4)) {
            width: 236px;
            margin-right: clamp(0px, 8vw, 120px);
            justify-self: end;
            grid-template-columns: 95px 136px;
          }

          :global(.loan-application-shell .gold-nomination-section .gold-table-actions) {
            margin: 2px 0 9px;
          }

          :global(.loan-application-shell .gold-nomination-section .gold-table-actions button) {
            min-height: 26px;
            border-color: #b5c8d6;
            background: #f7fbff;
            font-size: 11px;
          }

          :global(.loan-application-shell .gold-nomination-section .gold-nominee-table) {
            font-size: 11px;
          }

          :global(.loan-application-shell .gold-nomination-section .gold-nominee-table th) {
            font-size: 11px;
            padding: 7px 4px;
            background: #d6e8f4;
          }

          :global(.loan-application-shell .loan-form-panel:not(.gold-account-info-panel) .gold-nomination-section .gold-nominee-table .loan-field input),
          :global(.loan-application-shell .loan-form-panel:not(.gold-account-info-panel) .gold-nomination-section .gold-nominee-table .loan-field select),
          :global(.loan-application-shell .loan-form-panel:not(.gold-account-info-panel) .gold-nomination-section .gold-nominee-table .loan-field .lead-calendar-picker .lead-date-picker-trigger) {
            box-sizing: border-box;
            height: 26px;
            min-height: 26px;
            padding: 0 5px;
            border-color: #b5c8d6;
            border-radius: 3px;
            background: #f7fbff;
            font-size: 11px;
          }

          :global(.loan-application-shell .gold-security-section .gold-valuer-grid) {
            width: max-content;
            max-width: 100%;
            margin-left: 38px;
            grid-template-columns: 194px 294px;
            gap: 0;
          }

          :global(.loan-application-shell .gold-security-section .gold-valuer-grid > .loan-field:first-child) {
            grid-template-columns: 120px 68px;
          }

          :global(.loan-application-shell .gold-security-section .gold-valuer-grid > .loan-field:nth-child(2)) {
            grid-template-columns: minmax(0, 1fr);
          }

          :global(.loan-application-shell .gold-security-section .gold-valuer-grid > .loan-field:nth-child(2) > span:first-child) {
            position: absolute;
            width: 1px;
            height: 1px;
            margin: -1px;
            padding: 0;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
            white-space: nowrap;
            border: 0;
          }

          :global(.loan-application-shell .gold-security-section .gold-inventory-table) {
            font-size: 11px;
          }

          :global(.loan-application-shell .gold-security-section .gold-inventory-table th) {
            font-size: 11px;
          }

          :global(.loan-application-shell .gold-security-section .gold-inventory-table .loan-field input),
          :global(.loan-application-shell .gold-security-section .gold-inventory-table .loan-field select),
          :global(.loan-application-shell .gold-security-section .gold-inventory-table .loan-field .lead-calendar-picker .lead-date-picker-trigger) {
            height: 26px;
            min-height: 26px;
            font-size: 11px;
          }

          :global(.loan-application-shell .gold-security-section .gold-limit-row) {
            gap: 14px;
          }

          :global(.loan-application-shell .gold-security-section .gold-limit-row > .loan-field:first-child) {
            margin-left: 38px;
            grid-template-columns: 120px 136px;
          }

          :global(.loan-application-shell .gold-security-section .gold-limit-row > .loan-field:nth-child(2)) {
            width: 300px;
            margin-right: clamp(0px, 8vw, 120px);
            justify-self: end;
            grid-template-columns: minmax(0, 1fr) 136px;
          }

          :global(.loan-application-shell .gold-limit-section .gold-form-context > .loan-field:first-child input) {
            max-width: 495px;
          }

          :global(.loan-application-shell .gold-limit-section .gold-limit-entry-three-grid) {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }

          :global(.loan-application-shell .gold-limit-section .gold-limit-rate-grid),
          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid),
          :global(.loan-application-shell .gold-limit-section .gold-limit-classification-grid) {
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 6px 14px;
          }

          :global(.loan-application-shell .gold-limit-section .gold-limit-entry-grid .loan-field) {
            grid-template-columns: minmax(0, 1fr) 136px;
          }

          :global(.loan-application-shell .gold-limit-section .gold-limit-entry-grid .loan-field > span:first-child) {
            text-align: right;
            white-space: nowrap;
          }

          :global(.loan-application-shell .gold-limit-section .gold-limit-rate-grid > .loan-field:nth-child(1)) {
            grid-column: 1;
            grid-row: 1;
          }

          :global(.loan-application-shell .gold-limit-section .gold-limit-rate-grid > .loan-field:nth-child(2)) {
            grid-column: 3;
            grid-row: 1;
          }

          :global(.loan-application-shell .gold-limit-section .gold-limit-rate-grid > .loan-field:nth-child(3)) {
            grid-column: 1;
            grid-row: 2;
          }

          :global(.loan-application-shell .gold-limit-section .gold-limit-rate-grid > .loan-field:nth-child(4)) {
            grid-column: 2;
            grid-row: 2;
          }

          :global(.loan-application-shell .gold-limit-section .gold-limit-rate-grid > .loan-field:nth-child(5)) {
            grid-column: 3;
            grid-row: 2;
          }

          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(1)),
          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(2)),
          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(5)),
          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(8)) {
            grid-column: 1;
          }

          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(3)),
          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(4)),
          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(7)),
          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(10)) {
            grid-column: 3;
          }

          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(6)),
          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(9)) {
            grid-column: 2;
          }

          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(1)),
          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(3)) {
            grid-row: 1;
          }

          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(2)),
          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(4)) {
            grid-row: 2;
          }

          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(5)),
          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(6)),
          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(7)) {
            grid-row: 3;
          }

          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(8)),
          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(9)),
          :global(.loan-application-shell .gold-limit-section .gold-limit-repayment-grid > .loan-field:nth-child(10)) {
            grid-row: 4;
          }

          :global(.loan-application-shell .gold-limit-section .gold-limit-classification-grid > .loan-field) {
            grid-row: 1;
          }

          :global(.loan-application-shell .gold-reference-step-panel .loan-step-actions) {
            justify-content: flex-start;
            border-top: 1px solid #b5c8d6;
            background: #fff;
          }

          :global(.loan-application-shell .gold-reference-step-panel .loan-step-actions .loan-primary-btn) {
            margin-left: 0;
          }

          @media (max-width: 1000px) {
            :global(.loan-application-shell .gold-limit-section .gold-limit-entry-grid) {
              grid-template-columns: repeat(2, minmax(0, 1fr));
            }

            :global(.loan-application-shell .gold-limit-section .gold-limit-entry-grid.gold-limit-rate-grid > .loan-field:nth-child(n)),
            :global(.loan-application-shell .gold-limit-section .gold-limit-entry-grid.gold-limit-repayment-grid > .loan-field:nth-child(n)),
            :global(.loan-application-shell .gold-limit-section .gold-limit-entry-grid.gold-limit-classification-grid > .loan-field:nth-child(n)) {
              grid-column: auto;
              grid-row: auto;
            }
          }

          @media (max-width: 720px) {
            :global(.loan-application-shell .gold-nomination-section .gold-form-context) {
              grid-template-columns: minmax(0, 1fr);
            }

            :global(.loan-application-shell .gold-nomination-section .gold-form-context > .loan-field:nth-child(n)) {
              width: 100%;
              margin: 0;
              justify-self: stretch;
              grid-template-columns: minmax(100px, 35%) minmax(0, 1fr);
            }

            :global(.loan-application-shell .gold-maintenance-fields > .loan-form-grid.gold-form-context) {
              grid-template-columns: minmax(0, 1fr);
            }

            :global(.loan-application-shell .gold-form-context > .loan-field:first-child),
            :global(.loan-application-shell .gold-form-context > .loan-field:nth-child(2)),
            :global(.loan-application-shell .gold-form-context > .loan-field:nth-child(3)),
            :global(.loan-application-shell .gold-form-context > .loan-field:nth-child(4)) {
              width: 100%;
              margin: 0;
              justify-self: stretch;
              grid-template-columns: minmax(100px, 35%) minmax(0, 1fr);
            }

            :global(.loan-application-shell .gold-security-section .gold-valuer-grid) {
              width: 100%;
              margin-left: 0;
              grid-template-columns: minmax(0, 1fr);
              gap: 6px;
            }

            :global(.loan-application-shell .gold-security-section .gold-valuer-grid > .loan-field) {
              grid-template-columns: minmax(100px, 35%) minmax(0, 1fr);
            }

            :global(.loan-application-shell .gold-security-section .gold-valuer-grid > .loan-field:first-child),
            :global(.loan-application-shell .gold-security-section .gold-valuer-grid > .loan-field:nth-child(2)) {
              grid-template-columns: minmax(100px, 35%) minmax(0, 1fr);
            }

            :global(.loan-application-shell .gold-security-section .gold-valuer-grid > .loan-field:nth-child(2) > span:first-child) {
              position: static;
              width: auto;
              height: auto;
              margin: 0;
              padding: 0;
              overflow: visible;
              clip: auto;
              white-space: normal;
              border: 0;
            }

            :global(.loan-application-shell .gold-limit-section .gold-limit-entry-grid) {
              grid-template-columns: minmax(0, 1fr);
            }

            :global(.loan-application-shell .gold-limit-section .gold-limit-entry-grid > .loan-field) {
              grid-column: 1;
              grid-row: auto;
            }

            :global(.loan-application-shell .gold-limit-section .gold-limit-entry-grid.gold-limit-rate-grid > .loan-field:nth-child(n)),
            :global(.loan-application-shell .gold-limit-section .gold-limit-entry-grid.gold-limit-repayment-grid > .loan-field:nth-child(n)),
            :global(.loan-application-shell .gold-limit-section .gold-limit-entry-grid.gold-limit-classification-grid > .loan-field:nth-child(n)) {
              grid-column: 1;
              grid-row: auto;
            }

            :global(.loan-application-shell .gold-security-section .gold-limit-row > .loan-field) {
              width: 100%;
              margin: 0;
              justify-self: stretch;
            }
          }

          :global(.loan-application-shell .gold-name-context > .loan-field:first-child input) {
            max-width: 495px;
          }

          :global(.loan-application-shell .gold-name-context > .loan-field:nth-child(3) input),
          :global(.loan-application-shell .gold-charge-context > .loan-field:first-child input),
          :global(.loan-application-shell .gold-charge-context > .loan-field:nth-child(3) input) {
            max-width: 136px;
          }

          :global(.loan-application-shell .gold-disbursement-context > .loan-field:first-child input),
          :global(.loan-application-shell .gold-disbursement-context > .loan-field:nth-child(3) input) {
            max-width: 136px;
          }

          :global(.loan-application-shell .gold-disbursement-panel) {
            width: 271px;
            max-width: 100%;
            margin-left: 23px;
          }

          :global(.loan-application-shell .gold-disbursement-panel .loan-field) {
            grid-template-columns: 130px 136px;
          }

          :global(.loan-application-shell .gold-disbursement-panel .loan-field > span:first-child) {
            text-align: right;
            white-space: nowrap;
          }

          :global(.loan-application-shell .gold-basic-reference-grid) {
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 6px 14px;
          }

          :global(.loan-application-shell .gold-basic-reference-grid .loan-field) {
            grid-template-columns: minmax(0, 1fr) 136px;
          }

          :global(.loan-application-shell .gold-basic-reference-grid .loan-field > span:first-child) {
            text-align: right;
            white-space: nowrap;
          }

          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(1)),
          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(3)),
          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(6)),
          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(9)),
          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(11)),
          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(13)),
          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(16)) {
            grid-column: 1;
          }

          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(4)),
          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(7)),
          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(14)) {
            grid-column: 2;
          }

          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(2)),
          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(5)),
          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(8)),
          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(10)),
          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(12)),
          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(15)) {
            grid-column: 3;
          }

          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(-n+2)) {
            grid-row: 1;
          }

          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(n+3):nth-child(-n+5)) {
            grid-row: 2;
          }

          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(n+6):nth-child(-n+8)) {
            grid-row: 3;
          }

          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(n+9):nth-child(-n+10)) {
            grid-row: 4;
          }

          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(n+11):nth-child(-n+12)) {
            grid-row: 5;
          }

          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(n+13):nth-child(-n+15)) {
            grid-row: 6;
          }

          :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(16)) {
            grid-row: 7;
          }

          :global(.loan-application-shell .gold-charges-section .gold-charges-list) {
            width: 264px;
            max-width: 100%;
            grid-template-columns: minmax(0, 1fr);
            gap: 8px;
            margin-left: 30px;
          }

          :global(.loan-application-shell .gold-charges-section .gold-charges-list .loan-field) {
            grid-template-columns: 123px 136px;
          }

          :global(.loan-application-shell .loan-form-panel:not(.gold-account-info-panel) .gold-charges-section .gold-charges-list .loan-field > span:first-child) {
            text-align: right;
            white-space: nowrap;
            font-size: 12px;
          }

          :global(.loan-application-shell .gold-next-step-section) {
            display: flex;
            min-height: 410px;
            flex-direction: column;
          }

          :global(.loan-application-shell .gold-next-step-section .gold-maintenance-fields) {
            width: 100%;
          }

          :global(.loan-application-shell .gold-next-step-section .gold-next-step-ok-row) {
            justify-content: flex-start;
            margin-top: auto;
            padding: 8px 12px 12px;
          }

          :global(.loan-application-shell .gold-next-step-section .gold-next-step-ok-row button) {
            min-width: 68px;
            min-height: 26px;
            padding: 0 12px;
            border: 1px solid #b5c8d6;
            border-radius: 3px;
            background: #f7fbff;
            color: #274f6b;
            font-size: 10px;
          }

          :global(.loan-application-shell .gold-account-info-panel .loan-step-actions) {
            justify-content: flex-end;
          }

          :global(.loan-application-shell .gold-account-info-panel .loan-step-actions .loan-primary-btn) {
            margin-left: 0;
          }

          :global(.loan-application-shell .gold-account-info-panel .loan-step-actions button),
          :global(.loan-application-shell .gold-reference-step-panel .loan-step-actions button) {
            min-width: 60px;
            min-height: 26px;
            padding: 0 12px;
            border-radius: 3px;
            font-size: 10px;
          }

          @media (max-width: 1000px) {
            :global(.loan-application-shell .gold-basic-reference-grid) {
              grid-template-columns: repeat(2, minmax(0, 1fr));
            }

            :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(n)) {
              grid-column: auto;
              grid-row: auto;
            }
          }

          @media (max-width: 720px) {
            :global(.loan-application-shell .gold-basic-reference-grid) {
              grid-template-columns: minmax(0, 1fr);
            }

            :global(.loan-application-shell .gold-basic-reference-grid > .loan-field:nth-child(n)) {
              grid-column: 1;
              grid-row: auto;
            }

            :global(.loan-application-shell .gold-charges-section .gold-charges-list) {
              width: 100%;
              margin-left: 0;
            }

            :global(.loan-application-shell .gold-charges-section .gold-charges-list .loan-field) {
              grid-template-columns: minmax(0, 1fr) 136px;
            }

            :global(.loan-application-shell .gold-disbursement-panel) {
              width: 100%;
              margin-left: 0;
            }

            :global(.loan-application-shell .gold-disbursement-panel .loan-field) {
              grid-template-columns: minmax(100px, 35%) minmax(0, 1fr);
            }
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid) {
            box-sizing: border-box;
            width: 545px;
            max-width: 100%;
            margin-left: 83px;
            grid-template-columns: 119px repeat(3, 136px);
            gap: 6px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid > .loan-field:first-child) {
            width: 119px;
            margin: 0;
            grid-template-columns: 70px 44px;
            gap: 5px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid > .loan-field:first-child select),
          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-pair > .loan-field:first-child select) {
            width: 44px;
            min-width: 44px;
            max-width: 44px;
            padding-right: 2px;
            padding-left: 2px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid > .loan-field:not(:first-child)) {
            width: 136px;
            margin: 0;
            grid-template-columns: minmax(0, 1fr);
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid > .loan-field:not(:first-child) input) {
            width: 100%;
            max-width: 136px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .gold-account-alias-pair) {
            box-sizing: border-box;
            width: 564px;
            max-width: calc(100% - 83px);
            margin-left: 83px;
            grid-column: 1 / 4;
            grid-template-columns: 119px minmax(0, 439px);
            gap: 6px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-pair > .loan-field:first-child) {
            margin: 0;
            grid-template-columns: 70px 44px;
            gap: 5px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-pair > .loan-field:nth-child(2)) {
            margin: 0;
            grid-template-columns: minmax(0, 1fr);
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-pair > .loan-field:nth-child(2) input) {
            width: 100%;
            max-width: 439px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .loan-field) {
            margin-left: -56px;
            grid-column: 4 / 5;
            grid-template-columns: 86px 136px;
          }

          :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:nth-child(3)) {
            grid-column: 4 / 5;
            grid-row: 1;
            margin-left: -15px;
            grid-template-columns: 48px 136px;
          }

          @media (max-width: 1000px) {
            :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid) {
              width: 100%;
              margin-left: 0;
              grid-template-columns: 119px repeat(3, minmax(0, 1fr));
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid > .loan-field:not(:first-child)) {
              width: auto;
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .gold-account-alias-pair) {
              width: 100%;
              max-width: 100%;
              margin-left: 0;
              grid-template-columns: 119px minmax(0, 1fr);
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .loan-field) {
              grid-column: 1 / -1;
              width: max-content;
              max-width: 100%;
              margin-left: 0;
              grid-template-columns: 86px 136px;
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:nth-child(3)) {
              grid-column: 1 / -1;
              grid-row: auto;
              margin-left: 0;
            }
          }

          @media (max-width: 720px) {
            :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid) {
              grid-template-columns: minmax(0, 1fr);
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid > .loan-field:first-child),
            :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid > .loan-field:not(:first-child)) {
              width: 100%;
              grid-column: 1 / -1;
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-name-grid > .loan-field:not(:first-child) input) {
              max-width: 100%;
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .gold-account-alias-pair) {
              grid-column: 1 / -1;
              grid-template-columns: 119px minmax(0, 1fr);
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-alias-grid > .loan-field) {
              width: 100%;
              grid-template-columns: minmax(100px, 35%) minmax(0, 136px);
            }

            :global(.loan-application-shell .gold-account-info-section .gold-account-freeze-grid > .loan-field:nth-child(3)) {
              grid-template-columns: minmax(100px, 35%) minmax(0, 136px);
            }
          }
        `}</style>
      </div>
    </AppShell>
  );
}
