'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Landmark,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserRound,
  UsersRound,
  WalletCards,
  X,
} from 'lucide-react';
import { State } from 'country-state-city';
import AppShell from './AppShell';
import Card from './Card';
import LeadDatePicker from './LeadDatePicker';
import { getApplicationId, getCustomerName } from './GoldLoanApplication';
import { getLookupTypes } from '../services/lookups';
import { getBankBranches } from '../services/bank_branch';
import { getLoanProducts } from '../services/loanProducts';
import { describeApplicableRate, useApplicableInterestRate } from '../hooks/useApplicableInterestRate';
import { getSanctionCase, getSanctionQueue } from '../services/sanction';
import { useRouter } from '../lib/navigation';
import { confirmAction } from '../lib/confirm';

export const RETAIL_LOAN_STORAGE_KEY = 'los.retailLoanApplications';
const normalizeLookupName = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function withCurrentLookupValue(options, currentValue) {
  const value = String(currentValue ?? '');
  return value && !options.some((option) => option.value === value)
    ? [{ value, label: value }, ...options]
    : options;
}

function getCustomerPickerCode(customer) {
  return String(
    customer?.customerCode
      ?? customer?.customer_code
      ?? customer?.code
      ?? customer?.id
      ?? '',
  ).trim();
}

// The customer API returns lookup fields (such as title) as { code, name }; use the name.
function toCustomerText(value) {
  if (value && typeof value === 'object') return value.name ?? value.code ?? '';
  return value;
}

function firstCustomerValue(...values) {
  const value = values.map(toCustomerText).find((candidate) => (
    candidate !== undefined
    && candidate !== null
    && String(candidate).trim()
  ));
  return value === undefined ? '' : String(value).trim();
}

function splitCustomerName(value) {
  const parts = String(value || '').trim().split(/\s+/).filter(Boolean);
  let title = '';
  if (parts.length && /^(mr|mrs|ms|dr|miss|shri|smt)\.?$/i.test(parts[0])) {
    title = parts.shift();
  }
  return {
    title,
    firstName: parts[0] || '',
    middleName: parts.length > 2 ? parts.slice(1, -1).join(' ') : '',
    lastName: parts.length > 1 ? parts[parts.length - 1] : '',
  };
}

function getCustomerNameFields(customer) {
  const customerForm = customer?.onboardingForm || customer?.formData || customer || {};
  const personal = customerForm.personal || customer?.personal || {};
  const fullName = firstCustomerValue(
    customer?.fullName,
    customer?.customerName,
    customer?.name,
    customerForm !== customer ? customerForm.fullName : '',
  );
  const parsedName = splitCustomerName(fullName);
  const title = firstCustomerValue(personal.title, customerForm.title, customer?.title);

  return {
    title: title || parsedName.title,
    firstName: firstCustomerValue(
      personal.firstName,
      customerForm.firstName,
      customer?.firstName,
      customerForm !== customer ? customerForm.fullName : '',
      parsedName.firstName,
    ),
    middleName: firstCustomerValue(personal.middleName, customerForm.middleName, customer?.middleName)
      || parsedName.middleName,
    lastName: firstCustomerValue(personal.lastName, customerForm.lastName, customer?.lastName)
      || parsedName.lastName,
  };
}

function getCustomerPickerName(customer) {
  if (!customer) return 'Name not available';
  const { title, firstName, middleName, lastName } = getCustomerNameFields(customer);
  const normalizedTitle = title.trim();
  const formattedTitle = /^(mr|mrs|ms|dr)$/i.test(normalizedTitle)
    ? `${normalizedTitle.charAt(0).toUpperCase()}${normalizedTitle.slice(1).toLowerCase()}.`
    : normalizedTitle;
  return [formattedTitle, firstName, middleName, lastName].filter(Boolean).join(' ').trim()
    || customer.fullName
    || customer.name
    || 'Name not available';
}

const INDIAN_STATE_OPTIONS = State.getStatesOfCountry('IN')
  .map(({ name }) => ({ value: name, label: name }));

const RETAIL_STEPS = [
  'Borrower Details',
  'Related Party',
  'Loan Details',
  'Repayment Chart',
  'Basic Details',
  'Security Details',
  'Insurance Details',
  'Disbursement',
];
const RETAIL_STEP_ICONS = [
  UserRound,
  UsersRound,
  Landmark,
  BarChart3,
  WalletCards,
  ShieldCheck,
  WalletCards,
  Landmark,
];
const REPAYMENT_PAGE_SIZE = 10;

let nextPartySequence = 1;
const blankRelatedParty = () => ({
  id: `party-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${nextPartySequence++}`,
  nameType: '',
  relation: '',
  customerNo: '',
  salutation: '',
  firstName: '',
  middleName: '',
  lastName: '',
});

const RELATED_PARTY_FIELDS = ['nameType', 'relation', 'customerNo', 'salutation', 'firstName', 'middleName', 'lastName'];

// A blank related-party row is omitted when the form is saved.
const isBlankRelatedParty = (party) => RELATED_PARTY_FIELDS.every((field) => !String(party?.[field] ?? '').trim());

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year
    && date.getMonth() === month - 1
    && date.getDate() === day;
}

function isValidMonthValue(value) {
  return /^\d{4}-\d{2}$/.test(String(value || '').trim());
}

function normalizeMoratoriumMonthValue(value) {
  const text = String(value || '').trim();
  if (isValidMonthValue(text)) return `${text}-01`;
  if (isValidDate(text)) return `${text.slice(0, 7)}-01`;
  return '';
}

function getMoratoriumMonthInputValue(value) {
  const text = String(value || '').trim();
  if (isValidMonthValue(text)) return text;
  if (isValidDate(text)) return text.slice(0, 7);
  return '';
}

function formatMoratoriumMonthText(value) {
  const monthValue = getMoratoriumMonthInputValue(value);
  if (!monthValue) return '';
  return new Date(`${monthValue}-01T00:00:00`).toLocaleDateString('en-IN', {
    month: 'long',
  });
}

function getFutureMonthMinValue() {
  const now = new Date();
  const futureMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return `${futureMonth.getFullYear()}-${String(futureMonth.getMonth() + 1).padStart(2, '0')}`;
}

function addMonthsToDate(value, months) {
  if (!isValidDate(value) || !Number.isInteger(months)) return '';
  const [year, month, day] = value.split('-').map(Number);
  const targetMonth = year * 12 + month - 1 + months;
  const targetYear = Math.floor(targetMonth / 12);
  const targetMonthIndex = targetMonth % 12;
  const lastDay = new Date(targetYear, targetMonthIndex + 1, 0).getDate();
  return `${targetYear}-${String(targetMonthIndex + 1).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
}

function calculateInstalmentEndDate(startDate, tenureMonths, frequency = 'Monthly') {
  const periods = getInstalmentPeriods(tenureMonths, frequency);
  if (!isValidDate(startDate) || !periods.length) return '';
  if (periods.length === 1) return startDate;
  return addMonthsToDate(startDate, periods.slice(0, -1).reduce((total, months) => total + months, 0));
}

function applyEmiFixDateDay(value, fixDate) {
  if (!isValidDate(value)) return '';
  if (fixDate === '5' || fixDate === '10') {
    const [year, month] = value.split('-').map(Number);
    const lastDay = new Date(year, month, 0).getDate();
    const day = Math.min(Number(fixDate), lastDay);
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  if (fixDate === 'Current Date') {
    const [year, month] = value.split('-').map(Number);
    const currentDay = Number(getTodayDate().split('-')[2]);
    const lastDay = new Date(year, month, 0).getDate();
    const day = Math.min(Number.isInteger(currentDay) && currentDay > 0 ? currentDay : 1, lastDay);
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  return value;
}

// Flow: Lead -> Loan Eligibility -> Customer Onboarding -> Sanction -> Retail Loan Application.
// A sanctioned customer's application starts from the sanctioned terms, in this order so each
// field's recalculation (EMI, schedule, total rate) sees the ones before it.
function getSanctionFormValues(terms) {
  const numberText = (value) => (value === null || value === undefined || value === '' ? '' : String(Number(value)));
  const authority = String(terms?.sanctioningAuthority || '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
  return [
    ['sanctionedDate', terms?.sanctionDate || terms?.decidedAt?.slice?.(0, 10) || ''],
    ['sanctioningAuthority', authority],
    ['loanAmount', numberText(terms?.sanctionedAmount)],
    ['tenureMonths', numberText(terms?.tenureMonths)],
    ['offsetRate', '0'],
    ['interestRate', numberText(terms?.interestRate)],
  ].filter(([, value]) => value !== '');
}

function calculateInstalmentStartDate(sanctionedDate, fixDate) {
  if (!isValidDate(sanctionedDate)) return '';
  if (fixDate === 'Current Date') {
    const today = getTodayDate();
    return today < sanctionedDate ? sanctionedDate : today;
  }
  const day = Number(fixDate);
  if (![5, 10].includes(day)) return '';
  const [year, month, sanctionDay] = sanctionedDate.split('-').map(Number);
  const candidateDay = Math.max(day, 1);
  const candidate = `${year}-${String(month).padStart(2, '0')}-${String(candidateDay).padStart(2, '0')}`;
  if (sanctionDay <= day) return candidate;
  return addMonthsToDate(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`, 1);
}

function isMoratoriumPeriodConfigured(form) {
  return form.emiApplicable === 'Yes'
    && form.moratoriumApplicable === 'Yes'
    && Number.isInteger(Number(form.moratoriumMonths))
    && Number(form.moratoriumMonths) > 0;
}

function isInstallmentScheduleDelayedByMoratorium(form) {
  return isMoratoriumPeriodConfigured(form) && form.interestMoratorium === 'Yes';
}

function getMoratoriumFromDate(form) {
  if (!isMoratoriumPeriodConfigured(form)) return '';
  const selectedFrom = normalizeMoratoriumMonthValue(form.moratoriumFrom);
  if (isValidDate(selectedFrom)) return selectedFrom;
  if (!isValidDate(form.sanctionedDate)) return '';
  return normalizeMoratoriumMonthValue(addMonthsToDate(form.sanctionedDate, 1));
}

function getMoratoriumEndMonthDate(form) {
  const moratoriumFrom = normalizeMoratoriumMonthValue(form.moratoriumFrom || getMoratoriumFromDate(form));
  const months = Number(form.moratoriumMonths);
  if (!isValidDate(moratoriumFrom) || !Number.isInteger(months) || months <= 0) return '';
  return normalizeMoratoriumMonthValue(addMonthsToDate(moratoriumFrom, months - 1));
}

function calculateMoratoriumToDate(form) {
  return getMoratoriumEndMonthDate(form);
}

function getMoratoriumToDate(form) {
  const selectedTo = normalizeMoratoriumMonthValue(form.moratoriumEndDate);
  if (isMoratoriumPeriodConfigured(form) && isValidDate(selectedTo)) return selectedTo;
  return calculateMoratoriumToDate(form);
}

function getMoratoriumEndDate(sanctionedDate, moratoriumMonths) {
  const fromDate = isValidDate(sanctionedDate)
    ? normalizeMoratoriumMonthValue(addMonthsToDate(sanctionedDate, 1))
    : '';
  const months = Number(moratoriumMonths);
  if (!isValidDate(fromDate) || !Number.isInteger(months) || months <= 0) return '';
  return normalizeMoratoriumMonthValue(addMonthsToDate(fromDate, months - 1));
}

function hasActiveMoratorium(form) {
  return isMoratoriumPeriodConfigured(form)
    && (form.principalMoratorium === 'Yes' || form.interestMoratorium === 'Yes');
}

function hasPaymentDuringMoratorium(form) {
  if (!isMoratoriumPeriodConfigured(form)) return false;
  if (form.principalMoratorium === 'No') return true;
  return form.interestMoratorium === 'No'
    && Number(calculateTotalInterestRate(form.interestRate, form.offsetRate)) > 0;
}

function getRepaymentTenureMonths(form) {
  const tenure = Number(form.tenureMonths);
  if (!Number.isInteger(tenure) || tenure <= 0) return tenure;
  return isMoratoriumPeriodConfigured(form)
    ? tenure
    : tenure;
}

function calculateRepaymentStartDate(form) {
  if (form.emiApplicable !== 'Yes' || !isValidDate(form.sanctionedDate)) return '';
  let startDate = '';
  if (isMoratoriumPeriodConfigured(form)) {
    const moratoriumEndMonth = getMoratoriumToDate(form);
    if (!isValidDate(moratoriumEndMonth)) return '';
    startDate = normalizeMoratoriumMonthValue(addMonthsToDate(moratoriumEndMonth, 1));
  } else {
    startDate = addMonthsToDate(form.sanctionedDate, 1);
  }
  return applyEmiFixDateDay(startDate, form.emiFixDate);
}

function calculateRepaymentEndDate(form) {
  if (form.emiApplicable !== 'Yes') return '';
  return calculateInstalmentEndDate(
    calculateRepaymentStartDate(form),
    Number(form.tenureMonths),
    form.emiType,
  );
}

function getInstalmentPeriods(tenureMonths, frequency = 'Monthly') {
  const tenure = Number(tenureMonths);
  if (!String(tenureMonths ?? '').trim() || !Number.isInteger(tenure) || tenure <= 0) return [];
  const interval = frequency === 'Quarterly' ? 3 : 1;
  const periods = [];
  for (let remaining = tenure; remaining > 0; remaining -= interval) {
    periods.push(Math.min(interval, remaining));
  }
  return periods;
}

function formatDateText(value) {
  if (!isValidDate(value)) return '';
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getTodayDate() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}

function calculateDaysPastDue(lastTransactionDate, todayDate) {
  if (!isValidDate(lastTransactionDate) || !isValidDate(todayDate)) return '';
  const lastTransactionTime = new Date(`${lastTransactionDate}T00:00:00Z`).getTime();
  const todayTime = new Date(`${todayDate}T00:00:00Z`).getTime();
  return Math.max(0, Math.floor((todayTime - lastTransactionTime) / 86400000));
}

const NAME_PATTERN = /^[\p{L}\p{M}]+(?:[ '-][\p{L}\p{M}]+)*$/u;
const NAME_INPUT_PATTERN = /^[\p{L}\p{M} '-]*$/u;
const CODE_PATTERN = /^[A-Za-z0-9_-]+$/;
const CODE_INPUT_PATTERN = /^[A-Za-z0-9_-]*$/;
const TEXT_PATTERN = /^[\p{L}\p{M}0-9][\p{L}\p{M}0-9 .,'&()/-]*$/u;
const ADDRESS_PATTERN = /^[\p{L}\p{M}0-9][\p{L}\p{M}0-9 .,'&#()/:+-]*$/u;
const REMARKS_PATTERN = /^[\p{L}\p{M}0-9 .,'&#()/:+-]*$/u;
const INPUT_VALIDATION = {
  loanAccountNumber: [CODE_INPUT_PATTERN, 'Use letters, numbers, hyphens, and underscores only.'],
  firstName: [NAME_INPUT_PATTERN, 'Use letters, spaces, apostrophes, or hyphens only.'],
  middleName: [NAME_INPUT_PATTERN, 'Use letters, spaces, apostrophes, or hyphens only.'],
  lastName: [NAME_INPUT_PATTERN, 'Use letters, spaces, apostrophes, or hyphens only.'],
  insuranceCompany: [NAME_INPUT_PATTERN, 'Use letters, spaces, apostrophes, or hyphens only.'],
  sanctioningAuthority: [NAME_INPUT_PATTERN, 'Use letters, spaces, apostrophes, or hyphens only.'],
  productCode: [CODE_INPUT_PATTERN, 'Use letters, numbers, hyphens, and underscores only.'],
  schemeCode: [CODE_INPUT_PATTERN, 'Use letters, numbers, hyphens, and underscores only.'],
  securityId: [CODE_INPUT_PATTERN, 'Use letters, numbers, hyphens, and underscores only.'],
  pincode: [/^\d*$/, 'PIN code must contain digits only.'],
  valuerName: [NAME_INPUT_PATTERN, 'Use letters, spaces, apostrophes, or hyphens only.'],
  policyNumber: [/^[A-Za-z0-9/-]*$/, 'Use letters, numbers, hyphens, or slashes only.'],
  disbursementAccountNumber: [/^\d*$/, 'Account number must contain digits only.'],
  ifscCode: [/^[A-Za-z0-9]*$/, 'IFSC code must contain letters and numbers only.'],
  bankName: [NAME_INPUT_PATTERN, 'Use letters, spaces, apostrophes, or hyphens only.'],
  beneficiaryAccountName: [NAME_INPUT_PATTERN, 'Use letters, spaces, apostrophes, or hyphens only.'],
  beneficiaryMobileNumber: [/^\d*$/, 'Mobile number must contain digits only.'],
};
const RETAIL_FORM_LOOKUPS = {
  title: { label: 'Title', aliases: ['title', 'salutation'] },
  accountStatus: { label: 'Account Status', aliases: ['accountstatus'] },
  modeOfOperation: { label: 'Mode of Operation', aliases: ['modeofoperation'] },
  nameType: { label: 'Name Type', aliases: ['relatedpartytype', 'partytype', 'nametype'] },
  relation: { label: 'Relation', aliases: ['relation', 'relationship', 'partyrelation'] },
  emiApplicable: { label: 'EMI', aliases: ['emi', 'emiapplicable', 'yesno', 'yesorno'] },
  emiFixDate: { label: 'EMI Fix Date', aliases: ['emifixdate', 'installmentfixdate', 'repaymentday'] },
  emiType: { label: 'EMI Frequency', aliases: ['emifrequency', 'repaymentfrequency', 'frequency'] },
  moratoriumApplicable: { label: 'Moratorium', aliases: ['moratorium', 'moratoriumapplicable', 'yesno', 'yesorno'] },
  moratoriumFrom: {
    label: 'Moratorium From',
    aliases: ['moratoriumfrom', 'month', 'monthofyear', 'moratoriummonth'],
    useCodeValue: true,
    codeSuffixLength: 2,
  },
  principalMoratorium: { label: 'Principal Moratorium', aliases: ['principalmoratorium', 'principalmoratoriumapplicable', 'yesno', 'yesorno'] },
  interestMoratorium: { label: 'Interest Moratorium', aliases: ['interestmoratorium', 'interestmoratoriumapplicable', 'yesno', 'yesorno'] },
  purposeCode: { label: 'Purpose Code', aliases: ['purposecode', 'purpose', 'purposeofloan', 'purposeloan', 'loanpurpose'], useCodeValue: true },
  prioritySector: { label: 'Priority Sector', aliases: ['prioritysector', 'prioritysectorflag', 'prioritysectoryn', 'yesno', 'yesorno'] },
  prioritySectorCode: { label: 'Priority Code', aliases: ['prioritysectorcode', 'prioritycode', 'sectorcode'], useCodeValue: true },
  industryType: { label: 'Industry Type', aliases: ['industrytype', 'industry'] },
  industrySubType: { label: 'Industry Sub Type', aliases: ['industrysubtype', 'subindustrytype', 'subsector', 'subsectorcode'] },
  physicallyChallenged: { label: 'Physically Challenged', aliases: ['physicallychallenged', 'physicallychallengedyn', 'disabilitystatus', 'yesno', 'yesorno'] },
  termCode: {
    label: 'Term Code',
    aliases: [
      'termcode',
      'loantermcode',
      'term',
      'terms',
      'loanterm',
      'loanterms',
      'loantermtype',
      'termtype',
      'tenure',
      'tenurecode',
      'tenuretype',
      'loantenure',
      'loantenurecode',
      'loantenuretype',
      'repaymentterm',
      'repaymenttermcode',
      'loanrepaymentterm',
      'termcategory',
      'tenurecategory',
    ],
    useCodeValue: true,
  },
  securityType: { label: 'Security Type', aliases: ['securitytype'] },
  assetType: { label: 'Asset Type', aliases: ['assettype'] },
  policyType: { label: 'Policy Type', aliases: ['policytype', 'insurancetype'] },
  premiumFrequency: { label: 'Premium Frequency', aliases: ['premiumfrequency', 'paymentfrequency'] },
  policyStatus: { label: 'Policy Status', aliases: ['policystatus'] },
  autoRenew: { label: 'Auto Renew', aliases: ['autorenew', 'yesno', 'yesorno'] },
  disbursementMode: { label: 'Payment Mode', aliases: ['paymentmode', 'disbursementmode'] },
};
const RETAIL_BASIC_LOOKUP_FIELDS = [
  'purposeCode',
  'prioritySector',
  'prioritySectorCode',
  'industryType',
  'industrySubType',
  'physicallyChallenged',
  'termCode',
];
function isValidAmount(value) {
  const text = String(value ?? '').trim();
  return /^(?:\d+)(?:\.\d{1,2})?$/.test(text)
    && Number.isFinite(Number(text))
    && Number(text) > 0;
}

function getSynchronizedSecurityValue(value) {
  return isValidAmount(value) ? String(value).trim() : '';
}

function isValidPercentage(value) {
  const text = String(value ?? '').trim();
  return /^(?:\d+)(?:\.\d{1,2})?$/.test(text)
    && Number.isFinite(Number(text))
    && Number(text) >= 0
    && Number(text) <= 100;
}

function calculateTotalInterestRate(interestRate, offsetRate) {
  const interest = String(interestRate ?? '').trim();
  const offset = String(offsetRate ?? '').trim();
  if (!interest || !isValidPercentage(interest) || (offset && !isValidPercentage(offset))) return '';
  const total = Number(interest) + (offset ? Number(offset) : 0);
  return String(Math.round(total * 100) / 100);
}

export function calculateInstalmentAmount(loanAmount, tenureMonths, totalInterestRate, frequency = 'Monthly') {
  const amountText = String(loanAmount ?? '').trim();
  const tenureText = String(tenureMonths ?? '').trim();
  const rateText = String(totalInterestRate ?? '').trim();
  const amount = Number(amountText);
  const tenure = Number(tenureText);
  const annualRate = Number(rateText);

  if (
    !amountText
    || !tenureText
    || !rateText
    || !Number.isFinite(amount)
    || amount <= 0
    || !Number.isInteger(tenure)
    || tenure <= 0
    || !isValidPercentage(rateText)
    || !Number.isFinite(annualRate)
  ) {
    return '';
  }

  const periods = getInstalmentPeriods(tenure, frequency);
  const monthlyRate = annualRate / 1200;
  let accumulatedGrowth = 1;
  const discountFactorTotal = periods.reduce((total, months) => {
    accumulatedGrowth *= (1 + monthlyRate) ** months;
    return total + 1 / accumulatedGrowth;
  }, 0);
  const payment = monthlyRate === 0
    ? amount / periods.length
    : amount / discountFactorTotal;

  return Number.isFinite(payment) ? payment.toFixed(2) : '';
}

function validateText(value, label, { required = false, minLength = 3, maxLength = 50, pattern = TEXT_PATTERN } = {}) {
  const text = String(value ?? '').trim();
  if (!text) return required ? `${label} is required.` : '';
  if (text.length < minLength || text.length > maxLength) {
    return `${label} must be between ${minLength} and ${maxLength} characters.`;
  }
  if (!pattern.test(text)) return `Enter a valid ${label.toLowerCase()}.`;
  return '';
}

function validateCode(value, label, { required = false, minLength = 3, maxLength = 30 } = {}) {
  const text = String(value ?? '').trim();
  if (!text) return required ? `${label} is required.` : '';
  if (text.length < minLength || text.length > maxLength || !CODE_PATTERN.test(text)) {
    return `${label} must be 3–30 characters and contain only letters, numbers, hyphens, or underscores.`;
  }
  return '';
}

function validatePolicyNumber(value) {
  const raw = String(value ?? '');
  const text = raw.trim();
  if (!text) return '';
  if (/\s/.test(raw)) return 'Spaces are not allowed in policy number.';
  if (!/^[A-Za-z0-9]+(?:[-/][A-Za-z0-9]+)*$/.test(text)) {
    return 'Enter a valid alphanumeric policy number.';
  }
  if (text.length < 5 || text.length > 25) {
    return 'Policy number must be between 5 and 25 characters.';
  }
  return '';
}

function validateAmount(value, label, required = false) {
  const text = String(value ?? '').trim();
  if (!text) return required ? `${label} is required.` : '';
  return isValidAmount(text) ? '' : `${label} must be a positive amount with up to 2 decimal places.`;
}

function validateRate(value, label, required = false) {
  const text = String(value ?? '').trim();
  if (!text) return required ? `${label} is required.` : '';
  return isValidPercentage(text) ? '' : `${label} must be between 0 and 100%.`;
}

function validateDate(value, label, required = false) {
  const text = String(value ?? '').trim();
  if (!text) return required ? `${label} is required.` : '';
  return isValidDate(text) ? '' : `Enter a valid ${label.toLowerCase()}.`;
}

function validateRelatedParty(party, index, lookupOptions) {
  const errors = {};
  const prefix = `relatedParties.${index}.`;
  if (party.nameType && !lookupOptions.nameType?.some((option) => option.value === party.nameType)) {
    errors[`${prefix}nameType`] = 'Select a valid name type.';
  }
  if (party.relation && !lookupOptions.relation?.some((option) => option.value === party.relation)) {
    errors[`${prefix}relation`] = 'Select a valid relation.';
  }
  errors[`${prefix}customerNo`] = validateCode(party.customerNo, 'Customer number');
  if (party.salutation && !lookupOptions.title?.some((option) => option.value === party.salutation)) {
    errors[`${prefix}salutation`] = 'Select a valid salutation.';
  }
  errors[`${prefix}firstName`] = validateText(party.firstName, 'First name', { pattern: NAME_PATTERN });
  errors[`${prefix}middleName`] = validateText(party.middleName, 'Middle name', { pattern: NAME_PATTERN });
  errors[`${prefix}lastName`] = validateText(party.lastName, 'Last name', { pattern: NAME_PATTERN });
  return Object.fromEntries(Object.entries(errors).filter(([, error]) => error));
}

function validateDisbursementField(form, field, fieldValue = form[field], lookupOptions = {}) {
  const rawValue = String(fieldValue ?? '');
  const value = rawValue.trim();
  const requiredMessages = {
    disbursementMode: 'Payment mode is required.',
    disbursementAccountNumber: 'Account number is required.',
    ifscCode: 'IFSC code is required.',
    bankName: 'Bank name is required.',
    beneficiaryAccountName: 'Account name is required.',
    beneficiaryMobileNumber: 'Mobile number is required.',
    disbursementAmount: 'Amount is required.',
  };

  if (!value) return requiredMessages[field] || '';

  if (field === 'disbursementMode') {
    return lookupOptions.disbursementMode?.some((option) => option.value === value)
      ? ''
      : 'Select a valid payment mode.';
  }
  if (field === 'disbursementAccountNumber') {
    if (!/^\d+$/.test(rawValue)) return 'Account number must contain digits only.';
    if (rawValue.length < 9) return 'Account number must contain at least 9 digits.';
    if (rawValue.length > 18) return 'Account number cannot exceed 18 digits.';
  }
  if (field === 'ifscCode' && !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(value)) {
    return 'Enter a valid 11-character IFSC code.';
  }
  if (field === 'bankName') {
    if (value.length < 3) return 'Bank name must contain at least 3 characters.';
    if (value.length > 50) return 'Bank name cannot exceed 50 characters.';
    if (!NAME_PATTERN.test(value)) return 'Enter a valid bank name using letters only.';
  }
  if (field === 'beneficiaryAccountName') {
    if (value.length < 3) return 'Account name must contain at least 3 characters.';
    if (value.length > 50) return 'Account name cannot exceed 50 characters.';
    if (!NAME_PATTERN.test(value)) return 'Enter a valid account name using letters only.';
  }
  if (field === 'beneficiaryMobileNumber' && !/^[6-9]\d{9}$/.test(rawValue)) {
    return 'Enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.';
  }
  if (field === 'disbursementAmount') {
    if (!/^\d+(\.\d{1,2})?$/.test(rawValue) || !Number.isFinite(Number(rawValue))) {
      return 'Enter a valid amount with up to 2 decimal places.';
    }
    if (Number(rawValue) <= 0) return 'Amount must be greater than zero.';
  }
  return '';
}

export function createInitialRetailLoanForm(application) {
  const savedForm = application?.retailLoanForm
    && typeof application.retailLoanForm === 'object'
    && !Array.isArray(application.retailLoanForm)
    ? application.retailLoanForm
    : {};
  const goldLoan = application?.goldLoanForm
    && typeof application.goldLoanForm === 'object'
    && !Array.isArray(application.goldLoanForm)
    ? application.goldLoanForm
    : {};
  const savedCustomerName = application ? getCustomerName(application) : '';
  const nameParts = savedCustomerName && savedCustomerName !== 'Not available'
    ? savedCustomerName.split(/\s+/).filter(Boolean)
    : [];

  const retailProductName = application?.productName
    || goldLoan.productName
    || (application?.product && !/gold/i.test(application.product) ? application.product : '');
  const retailProductCode = application?.productCode || goldLoan.productCode || '';
  const retailSchemeCode = application?.schemeCode || goldLoan.schemeCode || '';
  const retailSchemeDesc = application?.schemeDescription || goldLoan.schemeDescription || '';

  const rawAccountNo = application?.loanAccountNumber || goldLoan.loanAccountNumber || '';
  const retailAccountNo = rawAccountNo ? rawAccountNo.replace(/^GLA-/i, 'RLA-') : '';

  const initialAmount = String(application?.amount ?? goldLoan.sanctionLimit ?? '').replace(/[^\d.]/g, '');

  const initialForm = {
    loanAccountNumber: retailAccountNo,
    effectiveDate: application?.effectiveDate || goldLoan.effectiveDate || getTodayDate(),
    customerId: application?.customerId || goldLoan.customerId || '',
    branch: application?.branch || goldLoan.branch || '',
    title: application?.title || goldLoan.title || '',
    firstName: nameParts[0] || goldLoan.firstName || '',
    middleName: nameParts.length > 2 ? nameParts.slice(1, -1).join(' ') : (goldLoan.middleName || ''),
    lastName: nameParts.length > 1 ? nameParts[nameParts.length - 1] : (goldLoan.lastName || ''),
    productCode: retailProductCode,
    productName: retailProductName,
    schemeCode: retailSchemeCode,
    schemeDescription: retailSchemeDesc,
    accountStatus: application?.accountStatus || goldLoan.accountStatus || application?.status || '',
    modeOfOperation: application?.modeOfOperation || goldLoan.modeOfOperation || '',
    lastTransactionDate: application?.lastTransactionDate || goldLoan.lastTransactionDate || application?.applicationDate || '',
    sanctionedDate: application?.sanctionedDate || goldLoan.sanctionedDate || application?.applicationDate || '',
    loanAmount: initialAmount,
    interestRate: application?.interestRate || goldLoan.interestRate || '',
    offsetRate: application?.offsetRate || '',
    totalInterestRate: application?.totalInterestRate || '',
    moratorium: application?.moratorium || '',
    moratoriumMonths: application?.moratoriumMonths ?? application?.moratorium ?? savedForm.moratoriumMonths ?? savedForm.moratorium ?? '',
    moratoriumApplicable: ['Yes', 'No'].includes(application?.moratoriumApplicable)
      ? application.moratoriumApplicable
      : ['Yes', 'No'].includes(savedForm.moratoriumApplicable)
        ? savedForm.moratoriumApplicable
        : Number(application?.moratoriumMonths ?? application?.moratorium ?? savedForm.moratoriumMonths ?? savedForm.moratorium) > 0
          ? 'Yes'
          : 'No',
    moratoriumFrom: application?.moratoriumFrom || '',
    moratoriumEndDate: '',
    principalMoratorium: application?.principalMoratorium || '',
    interestMoratorium: application?.interestMoratorium || '',
    expiryDate: application?.expiryDate || goldLoan.expiryDate || '',
    instalmentAmount: application?.instalmentAmount || goldLoan.instalmentAmount || '',
    instalmentStartDate: application?.instalmentStartDate || goldLoan.repaymentStartDate || '',
    sanctioningAuthority: application?.sanctioningAuthority || goldLoan.sanctionAuthority || '',
    tenureMonths: application?.tenureMonths || goldLoan.tenureMonths || '',
    emiApplicable: application?.emiApplicable || 'Yes',
    emiFixDate: application?.emiFixDate || savedForm.emiFixDate || 'Current Date',
    emiType: application?.emiType || 'Monthly',
    bulletPayment: application?.bulletPayment || '',
    instalmentEndDate: application?.instalmentEndDate || application?.expiryDate || goldLoan.expiryDate || '',
    purposeCode: application?.purposeCode || goldLoan.basicDetails?.purposeLoan || '',
    prioritySector: application?.prioritySector || (goldLoan.basicDetails?.womenSector === 'Yes' ? 'Yes' : ''),
    prioritySectorCode: application?.prioritySectorCode || goldLoan.basicDetails?.sectorCode || '',
    industryType: application?.industryType || '',
    industrySubType: application?.industrySubType || '',
    physicallyChallenged: application?.physicallyChallenged || '',
    termCode: application?.termCode || goldLoan.basicDetails?.termCode || '',
    securityId: application?.securityId || goldLoan.security?.securityId || '',
    securityType: application?.securityType || '',
    securityEffectiveDate: application?.securityEffectiveDate || application?.effectiveDate || goldLoan.effectiveDate || '',
    assetType: application?.assetType || '',
    securityAmount: application?.securityAmount || goldLoan.security?.limitAvailable || '',
    marginPercent: application?.marginPercent || goldLoan.security?.marginPercent || '',
    assetAddress: application?.assetAddress || '',
    assetAddressLine2: application?.assetAddressLine2 || '',
    city: application?.city || '',
    state: application?.state || '',
    pincode: application?.pincode || '',
    valuationAmount: application?.valuationAmount || '',
    valuerName: application?.valuerName || goldLoan.security?.valuerDescription || '',
    valuationDate: application?.valuationDate || application?.effectiveDate || goldLoan.effectiveDate || '',
    inspectionBy: application?.inspectionBy || '',
    inspectionDate: application?.inspectionDate || application?.effectiveDate || goldLoan.effectiveDate || '',
    inspectionReportName: application?.inspectionReportName || '',
    securityValue: application?.securityValue || '',
    insuranceCompany: application?.insuranceCompany || '',
    policyType: application?.policyType || '',
    premiumFrequency: application?.premiumFrequency || '',
    policyStatus: application?.policyStatus || '',
    autoRenew: application?.autoRenew || '',
    policyNumber: application?.policyNumber || '',
    insuranceIssueDate: application?.insuranceIssueDate || application?.effectiveDate || goldLoan.effectiveDate || '',
    premiumAmount: application?.premiumAmount || '',
    sumAssured: application?.sumAssured || '',
    insuranceExpiryDate: application?.insuranceExpiryDate || application?.expiryDate || goldLoan.expiryDate || '',
    disbursementAccountNumber: application?.disbursementAccountNumber || goldLoan.disbursement?.accountNumber || '',
    bankName: application?.bankName || goldLoan.disbursement?.bankName || '',
    ifscCode: application?.ifscCode || goldLoan.disbursement?.ifscCode || '',
    disbursementMode: application?.disbursementMode || goldLoan.disbursement?.mode || '',
    disbursementAmount: application?.disbursementAmount || goldLoan.disbursement?.amount || initialAmount,
    beneficiaryAccountName: application?.beneficiaryAccountName || goldLoan.disbursement?.accountName || '',
    beneficiaryMobileNumber: application?.beneficiaryMobileNumber || goldLoan.disbursement?.mobileNumber || '',
    remarks: application?.remarks || goldLoan.disbursement?.remarks || '',
    relatedParties: Array.isArray(savedForm.relatedParties)
      ? savedForm.relatedParties.map((party) => ({ ...blankRelatedParty(), ...party }))
      : Array.isArray(goldLoan.relatedParties)
        ? goldLoan.relatedParties.map((party) => ({ ...blankRelatedParty(), ...party }))
        : [blankRelatedParty()],
  };

  const savedFormFields = Object.fromEntries(
    Object.entries(savedForm).filter(([key]) => key !== 'disbursementAccountType'),
  );
  const formFields = Object.keys(initialForm).filter((key) => key !== 'relatedParties');
  const numericFields = new Set([
    'loanAmount',
    'interestRate',
    'offsetRate',
    'totalInterestRate',
    'moratorium',
    'moratoriumMonths',
    'instalmentAmount',
    'tenureMonths',
    'securityAmount',
    'marginPercent',
    'valuationAmount',
    'securityValue',
    'premiumAmount',
    'sumAssured',
    'disbursementAmount',
  ]);
  const applicationFields = Object.fromEntries(
    formFields
      .filter((key) => (
        application?.[key] !== undefined
        && application?.[key] !== null
        && !(typeof application[key] === 'string' && !application[key].trim())
      ))
      .map((key) => [
        key,
        numericFields.has(key)
          ? String(application[key]).replace(/[^\d.-]/g, '')
          : application[key],
      ]),
  );

  const mergedForm = {
    ...initialForm,
    ...applicationFields,
    ...savedFormFields,
    relatedParties: Array.isArray(savedForm.relatedParties)
      ? savedForm.relatedParties.map((party) => ({ ...blankRelatedParty(), ...party }))
      : initialForm.relatedParties,
  };

  if (!isValidDate(mergedForm.effectiveDate)) mergedForm.effectiveDate = getTodayDate();
  if (!mergedForm.relatedParties.length) mergedForm.relatedParties = [blankRelatedParty()];
  if (!['Monthly', 'Quarterly'].includes(mergedForm.emiType)) mergedForm.emiType = 'Monthly';
  if (!['5', '10', 'Current Date'].includes(String(mergedForm.emiFixDate))) {
    mergedForm.emiFixDate = 'Current Date';
  }
  mergedForm.moratoriumMonths = String(mergedForm.moratoriumMonths ?? mergedForm.moratorium ?? '');
  if (!['Yes', 'No'].includes(mergedForm.moratoriumApplicable)) {
    mergedForm.moratoriumApplicable = Number(mergedForm.moratoriumMonths) > 0 ? 'Yes' : 'No';
  }
  if (mergedForm.emiApplicable === 'No') {
    mergedForm.moratoriumApplicable = 'No';
  }
  if (mergedForm.moratoriumApplicable === 'No') {
    Object.assign(mergedForm, {
      moratorium: '',
      moratoriumMonths: '',
      moratoriumFrom: '',
      moratoriumEndDate: '',
      principalMoratorium: '',
      interestMoratorium: '',
    });
  }
  mergedForm.bulletPayment = mergedForm.emiApplicable === 'Yes' ? '' : 'Yes';
  mergedForm.totalInterestRate = calculateTotalInterestRate(mergedForm.interestRate, mergedForm.offsetRate);
  mergedForm.expiryDate = /^\d+$/.test(String(mergedForm.tenureMonths ?? ''))
    && Number(mergedForm.tenureMonths) > 0
    ? addMonthsToDate(mergedForm.sanctionedDate, Number(mergedForm.tenureMonths))
    : '';
  mergedForm.moratoriumFrom = getMoratoriumFromDate(mergedForm);
  mergedForm.moratoriumEndDate = calculateMoratoriumToDate(mergedForm);
  mergedForm.instalmentStartDate = calculateRepaymentStartDate(mergedForm);
  mergedForm.instalmentEndDate = calculateRepaymentEndDate(mergedForm);
  if (mergedForm.emiApplicable === 'Yes') {
    mergedForm.expiryDate = mergedForm.instalmentEndDate || '';
  }
  if (mergedForm.emiApplicable === 'No') {
    mergedForm.emiFixDate = '';
    mergedForm.emiType = '';
    mergedForm.instalmentAmount = '';
  } else {
    const firstScheduledPayment = getRepaymentRows(mergedForm)
      .find((row) => row.instalment > 0);
    mergedForm.instalmentAmount = firstScheduledPayment
      ? firstScheduledPayment.instalment.toFixed(2)
      : '';
  }
  mergedForm.securityValue = getSynchronizedSecurityValue(mergedForm.securityAmount);
  return mergedForm;
}

export function readSavedRetailLoanApplications() {
  if (typeof window === 'undefined') return [];
  const value = window.localStorage.getItem(RETAIL_LOAN_STORAGE_KEY);
  if (!value) return [];

  const parsed = JSON.parse(value);
  if (!Array.isArray(parsed)) {
    throw new Error('Saved Retail Loan applications have an invalid format.');
  }
  return parsed;
}

export function persistRetailLoanApplication(application) {
  if (typeof window === 'undefined') return;
  const saved = readSavedRetailLoanApplications().filter(
    (record) => getApplicationId(record) !== getApplicationId(application),
  );
  window.localStorage.setItem(
    RETAIL_LOAN_STORAGE_KEY,
    JSON.stringify([...saved, application]),
  );
}

function RetailField({
  label,
  name,
  value,
  onChange,
  type = 'text',
  options,
  error,
  required = false,
  readOnly = false,
  disabled = false,
  placeholder,
  lookupCode,
  className = '',
  inputPattern,
  invalidInputMessage,
  scrollable = false,
  maxVisibleOptions = 10,
  ...inputProps
}) {
  const [inputError, setInputError] = useState('');
  const inputId = `field-${name}`;
  const fieldError = inputError
    || (typeof error === 'string' ? error : error ? `Enter a valid ${label.toLowerCase()}.` : '');
  const hasValue = value !== undefined && value !== null && String(value).trim() !== '';
  useEffect(() => {
    setInputError('');
  }, [value]);
  const handleInputChange = (nextValue) => {
    if (inputPattern && !inputPattern.test(nextValue)) {
      setInputError(invalidInputMessage || `Enter a valid ${label.toLowerCase()}.`);
      return;
    }
    setInputError('');
    onChange(name, nextValue);
  };
  return (
    <div
      className={`retail-field ${hasValue ? 'has-value' : ''} ${fieldError ? 'has-error' : ''} ${className}`}
      onBlurCapture={type === 'date' ? (event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) inputProps.onBlur?.(event);
      } : undefined}
    >
      <label htmlFor={inputId} className="retail-field-label">
        <span>{label}</span>
        {required && <span className="retail-required" aria-hidden="true"> *</span>}
      </label>
      {options ? scrollable ? (
        <ScrollableRetailSelect
          id={inputId}
          name={name}
          value={value}
          options={options}
          placeholder={placeholder || (lookupCode ? `Select ${lookupCode}` : 'Select')}
          disabled={readOnly || disabled}
          required={required}
          invalid={Boolean(fieldError)}
          describedBy={fieldError ? `${inputId}-error` : undefined}
          maxVisibleOptions={maxVisibleOptions}
          onBlur={inputProps.onBlur}
          onChange={(nextValue) => onChange(name, nextValue)}
        />
      ) : (
        <div className="retail-select-wrapper">
          <select
            id={inputId}
            name={name}
            value={value ?? ''}
            onChange={(event) => onChange(name, event.target.value)}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={fieldError ? `${inputId}-error` : undefined}
            disabled={readOnly || disabled}
            required={required}
            className="retail-select-control"
            {...inputProps}
          >
            <option value="">{placeholder || (lookupCode ? `Select ${lookupCode}` : 'Select')}</option>
            {options.map((option) => {
              const optVal = typeof option === 'object' ? option.value : option;
              const optLabel = typeof option === 'object' ? option.label : option;
              return (
                <option value={optVal} key={optVal}>{optLabel}</option>
              );
            })}
          </select>
          <span className="retail-select-chevron" aria-hidden="true">
            <ChevronDown size={15} />
          </span>
        </div>
      ) : (
        type === 'date' ? (
          <LeadDatePicker
            id={inputId}
            name={name}
            label={label}
            popupPlacement="side"
            value={value ?? ''}
            onChange={(nextValue) => handleInputChange(nextValue)}
            min={inputProps.min}
            max={inputProps.max}
            disabled={readOnly || disabled}
            required={required}
            invalid={Boolean(fieldError)}
          />
        ) : (
          <input
            {...inputProps}
            id={inputId}
            name={name}
            type={type}
            value={value ?? ''}
            onChange={(event) => handleInputChange(event.target.value)}
            onKeyDown={type === 'number' ? (event) => {
              if (['e', 'E', '+', '-'].includes(event.key)) event.preventDefault();
              inputProps.onKeyDown?.(event);
            } : inputProps.onKeyDown}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={fieldError ? `${inputId}-error` : undefined}
            readOnly={readOnly}
            disabled={disabled}
            required={required}
            placeholder={placeholder}
            className="retail-input-control"
          />
        )
      )}
      {fieldError && (
        <span className="retail-field-error-text" id={`${inputId}-error`} role="alert">
          {fieldError}
        </span>
      )}
    </div>
  );
}

function ScrollableRetailSelect({
  id,
  name,
  value,
  options,
  placeholder,
  disabled,
  required,
  invalid,
  describedBy,
  maxVisibleOptions,
  onBlur,
  onChange,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const normalizedOptions = options.map((option) => (
    typeof option === 'object'
      ? option
      : { value: option, label: option }
  ));
  const selectedOption = normalizedOptions.find((option) => option.value === value);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutsideClick = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  const selectOption = (nextValue) => {
    onChange(nextValue);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="retail-select-wrapper retail-scrollable-select">
      <button
        id={id}
        name={name}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-invalid={invalid}
        aria-describedby={describedBy}
        aria-required={required}
        disabled={disabled}
        className="retail-select-control retail-scrollable-select-trigger"
        onClick={() => setOpen((current) => !current)}
        onBlur={onBlur}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false);
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            setOpen((current) => !current);
          }
        }}
      >
        <span>{selectedOption?.label || placeholder}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div
          className="retail-scrollable-select-menu"
          role="listbox"
          aria-label={placeholder}
          style={{ maxHeight: `${maxVisibleOptions * 36 + 8}px` }}
        >
          <button
            type="button"
            role="option"
            aria-selected={!value}
            className="retail-scrollable-select-option"
            onClick={() => selectOption('')}
          >
            {placeholder}
          </button>
          {normalizedOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={option.value === value}
              className="retail-scrollable-select-option"
              onClick={() => selectOption(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function getRepaymentRows(form) {
  if (form.emiApplicable === 'No') return [];
  const amount = Number(form.loanAmount);
  const tenure = Number(form.tenureMonths);
  const totalRate = calculateTotalInterestRate(form.interestRate, form.offsetRate);
  if (
    !Number.isFinite(amount)
    || amount <= 0
    || !Number.isInteger(tenure)
    || tenure <= 0
    || !isValidPercentage(totalRate)
  ) {
    return [];
  }

  const roundToCents = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
  const monthlyRate = Number(totalRate) / 12 / 100;
  const calculateEmi = (principal, months) => {
    if (!Number.isFinite(principal) || principal <= 0 || !Number.isInteger(months) || months <= 0) return 0;
    const growth = (1 + monthlyRate) ** months;
    const amount = monthlyRate === 0
      ? principal / months
      : (principal * monthlyRate * growth) / (growth - 1);
    const rounded = roundToCents(amount);
    if (roundToCents(rounded * months) < roundToCents(principal)) {
      throw new Error('The calculated EMI cannot repay the principal within the selected tenure.');
    }
    return { amount, rounded };
  };
  const makeDateLabel = (dateValue, isMoratorium = false) => {
    if (!dateValue) return '';
    const date = new Date(`${dateValue}T00:00:00`);
    const label = date.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    return isMoratorium ? `Moratorium - ${label}` : label;
  };
  const groupMonthlyRows = (monthlyRows, periodMonths, startDate, isMoratorium = false) => {
    let monthOffset = 0;
    return periodMonths.map((months, index) => {
      const group = monthlyRows.slice(monthOffset, monthOffset + months);
      if (!group.length) return null;
      const openingBalance = group[0].openingBalance;
      const lastRow = group[group.length - 1];
      const dateOffset = isMoratorium ? monthOffset + months : monthOffset;
      const dateValue = isValidDate(startDate) ? addMonthsToDate(startDate, dateOffset) : '';
      monthOffset += months;
      return {
        month: dateValue ? makeDateLabel(dateValue, isMoratorium) : index + 1,
        openingBalance,
        instalment: roundToCents(group.reduce((sum, row) => sum + row.instalment, 0)),
        interest: roundToCents(group.reduce((sum, row) => sum + row.interest, 0)),
        principal: roundToCents(group.reduce((sum, row) => sum + row.principal, 0)),
        capitalizedInterest: roundToCents(group.reduce((sum, row) => sum + row.capitalizedInterest, 0)),
        balance: lastRow.balance,
        moratorium: isMoratorium,
      };
    }).filter(Boolean);
  };
  const createAmortizationRows = (principal, months) => {
    const emi = calculateEmi(principal, months);
    if (!emi || emi.amount <= 0) return [];
    let balance = principal;
    return Array.from({ length: months }, (_, month) => {
      const openingBalance = balance;
      const interestAmount = openingBalance * monthlyRate;
      const principalAmount = month === months - 1
        ? balance
        : Math.min(balance, Math.max(0, emi.amount - interestAmount));
      balance = month === months - 1
        ? 0
        : Math.max(0, balance - principalAmount);
      const interest = roundToCents(interestAmount);
      const principal = month === months - 1
        ? roundToCents(openingBalance)
        : roundToCents(emi.rounded - interest);
      return {
        openingBalance: roundToCents(openingBalance),
        instalment: month === months - 1
          ? roundToCents(principal + interest)
          : emi.rounded,
        interest,
        principal,
        capitalizedInterest: 0,
        balance: roundToCents(balance),
      };
    });
  };
  const periods = getInstalmentPeriods(tenure, form.emiType);
  const delayedMoratorium = isInstallmentScheduleDelayedByMoratorium(form);
  const moratoriumMonths = Number(form.moratoriumMonths);

  if (delayedMoratorium) {
    if (
      !Number.isInteger(moratoriumMonths)
      || moratoriumMonths <= 0
      || moratoriumMonths > tenure
      || !isValidDate(form.moratoriumFrom)
      || !isValidDate(form.instalmentStartDate)
    ) {
      return [];
    }

    const moratoriumPeriods = getInstalmentPeriods(moratoriumMonths, form.emiType);
    const repaymentPeriods = periods;
    let balance = amount;
    const moratoriumInterestAmount = amount * monthlyRate * moratoriumMonths;
    const moratoriumInterestTotal = roundToCents(moratoriumInterestAmount);
    const principalIsDeferred = form.principalMoratorium === 'Yes';
    const regularEmi = principalIsDeferred ? null : calculateEmi(amount, tenure);
    let regularBalance = amount;
    const moratoriumMonthlyRows = [];

    for (let month = 0; month < moratoriumMonths; month += 1) {
      const openingBalance = roundToCents(balance);
      const principalAmount = principalIsDeferred
        ? 0
        : month === tenure - 1
          ? regularBalance
          : Math.min(
            regularBalance,
            Math.max(0, regularEmi.amount - regularBalance * monthlyRate),
          );
      const principal = roundToCents(principalAmount);
      const capitalizedInterest = month === moratoriumMonths - 1
        ? moratoriumInterestTotal
        : 0;
      regularBalance = Math.max(0, regularBalance - principalAmount);
      balance = Math.max(0, balance - principalAmount + (
        month === moratoriumMonths - 1 ? moratoriumInterestAmount : 0
      ));
      moratoriumMonthlyRows.push({
        openingBalance,
        instalment: roundToCents(principal),
        interest: 0,
        principal,
        capitalizedInterest,
        balance: roundToCents(balance),
      });
    }
    const moratoriumRows = groupMonthlyRows(
      moratoriumMonthlyRows,
      moratoriumPeriods,
      form.moratoriumFrom,
      true,
    );

    const postMoratoriumMonthlyRows = createAmortizationRows(balance, tenure);
    if (!postMoratoriumMonthlyRows.length) return moratoriumRows;
    return [
      ...moratoriumRows,
      ...groupMonthlyRows(
        postMoratoriumMonthlyRows,
        repaymentPeriods,
        form.instalmentStartDate,
      ),
    ];
  }

  const monthlyRows = createAmortizationRows(amount, tenure);
  if (!monthlyRows.length) return [];
  return groupMonthlyRows(
    monthlyRows,
    periods,
    form.instalmentStartDate,
  );
}

function formatRupees(value) {
  return Number.isFinite(value)
    ? value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : '—';
}

export default function RetailLoanApplicationForm({
  application,
  onBack,
  onCreate,
  onSave,
  readOnly = false,
  backLabel = 'Loan Dashboard',
}) {
  const router = useRouter();
  const isEditMode = Boolean(application);
  const [form, setForm] = useState(() => createInitialRetailLoanForm(application));
  const [currentStep, setCurrentStep] = useState(0);
  const [errors, setErrors] = useState({});
  const [dirty, setDirty] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [saveError, setSaveError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lookupOptions, setLookupOptions] = useState({});
  const [lookupCodes, setLookupCodes] = useState({});
  const [lookupsLoading, setLookupsLoading] = useState(true);
  const [lookupsError, setLookupsError] = useState('');
  const [customerPickerOpen, setCustomerPickerOpen] = useState(false);
  const [customerPickerSearch, setCustomerPickerSearch] = useState('');
  const [customerPickerCustomers, setCustomerPickerCustomers] = useState([]);
  const [customerPickerLoading, setCustomerPickerLoading] = useState(false);
  const [customerPickerError, setCustomerPickerError] = useState('');
  const [customerSelectionLoading, setCustomerSelectionLoading] = useState(false);
  const [repaymentPage, setRepaymentPage] = useState(0);
  // The backend resolves the branch by code and the product by an existing loan product code.
  const [branchOptions, setBranchOptions] = useState([]);
  const [productOptions, setProductOptions] = useState([]);
  const [masterDataError, setMasterDataError] = useState('');
  // Product chosen on the customer's lead: { status: 'loading' | 'loaded' | 'none' | 'error', leadId, code, name, message }.
  const [leadProduct, setLeadProduct] = useState(null);
  // Sanction of the selected customer: { status: 'loading' | 'loaded' | 'none' | 'error', terms, message }.
  const [customerSanction, setCustomerSanction] = useState(null);
  const [sanctionPromptCustomer, setSanctionPromptCustomer] = useState(null);
  const [pendingSanctionFields, setPendingSanctionFields] = useState([]);
  const [todayDate, setTodayDate] = useState(getTodayDate);
  const submissionLock = useRef(false);
  const customerSelectionController = useRef(null);
  const repaymentRows = useMemo(() => getRepaymentRows(form), [form]);
  const visibleStepIndices = RETAIL_STEPS
    .map((_, index) => index)
    .filter((index) => index !== 3 || form.emiApplicable === 'Yes');
  const currentStepPosition = visibleStepIndices.indexOf(currentStep);
  const repaymentPageCount = Math.ceil(repaymentRows.length / REPAYMENT_PAGE_SIZE);
  const repaymentPageIndex = Math.min(repaymentPage, Math.max(0, repaymentPageCount - 1));
  const repaymentPageStart = repaymentPageIndex * REPAYMENT_PAGE_SIZE;
  const visibleRepaymentRows = repaymentRows.slice(
    repaymentPageStart,
    repaymentPageStart + REPAYMENT_PAGE_SIZE,
  );
  const filteredCustomerPickerCustomers = useMemo(() => {
    const query = customerPickerSearch.trim().toLowerCase();
    if (!query) return customerPickerCustomers;
    return customerPickerCustomers.filter((customer) => (
      `${getCustomerPickerCode(customer)} ${getCustomerPickerName(customer)}`
        .toLowerCase()
        .includes(query)
    ));
  }, [customerPickerCustomers, customerPickerSearch]);
  const totalScheduledInterest = repaymentRows.reduce(
    (total, row) => total + row.interest + (row.capitalizedInterest || 0),
    0,
  );

  useEffect(() => {
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = setTimeout(() => setTodayDate(getTodayDate()), nextMidnight.getTime() - now.getTime());
    return () => clearTimeout(timer);
  }, [todayDate]);

  useEffect(() => {
    setRepaymentPage(0);
  }, [
    form.loanAmount,
    form.tenureMonths,
    form.interestRate,
    form.offsetRate,
    form.emiType,
    form.emiApplicable,
    form.instalmentAmount,
    form.instalmentStartDate,
  ]);

  useEffect(() => {
    if (form.emiApplicable === 'No' && currentStep === 3) setCurrentStep(2);
  }, [currentStep, form.emiApplicable]);

  useEffect(() => {
    if (!customerPickerOpen) return undefined;

    const controller = new AbortController();
    setCustomerPickerCustomers([]);
    setCustomerPickerError('');
    setCustomerPickerLoading(true);

    async function loadCustomers() {
      try {
        const sanctionResult = await getSanctionQueue({
          status: 'Sanctioned',
          page: 0,
          size: 10,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;

        if (!controller.signal.aborted) setCustomerPickerCustomers(sanctionResult.items);
      } catch (error) {
        if (!controller.signal.aborted) {
          setCustomerPickerError(error instanceof Error ? error.message : 'Unable to load customers.');
        }
      } finally {
        if (!controller.signal.aborted) setCustomerPickerLoading(false);
      }
    }

    loadCustomers();
    return () => controller.abort();
  }, [customerPickerOpen]);

  useEffect(() => {
    if (customerPickerOpen) return;
    customerSelectionController.current?.abort();
    customerSelectionController.current = null;
    setCustomerSelectionLoading(false);
  }, [customerPickerOpen]);

  useEffect(() => {
    if (!customerPickerOpen) return undefined;

    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setCustomerPickerOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [customerPickerOpen]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadRetailLookups() {
      setLookupsLoading(true);
      try {
        const lookupTypes = (await getLookupTypes(controller.signal))
          .filter((lookup) => lookup.status === 'Active');
        const optionsByField = {};
        const lookupCodesByField = {};
        const unavailable = [];

        Object.entries(RETAIL_FORM_LOOKUPS).forEach(([field, definition]) => {
          const lookup = lookupTypes.find((item) => (
            [item.code, item.name, item.description]
              .some((value) => definition.aliases.includes(normalizeLookupName(value)))
          ));
          if (!lookup) {
            optionsByField[field] = [];
            lookupCodesByField[field] = '';
            unavailable.push(definition.label);
            return;
          }

          lookupCodesByField[field] = lookup.code;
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
              const lookupCode = definition.codeSuffixLength
                ? code.slice(-definition.codeSuffixLength)
                : code;
              return {
                value: definition.useCodeValue && code ? lookupCode : name || code || description,
                label: description || name || code,
              };
            })
            .filter((option) => option.value && option.label);
          if (!optionsByField[field].length) unavailable.push(definition.label);
        });

        if (!controller.signal.aborted) {
          setLookupOptions(optionsByField);
          setLookupCodes(lookupCodesByField);
          setLookupsError(unavailable.length
            ? `Lookup options are unavailable for: ${unavailable.join(', ')}.`
            : '');
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setLookupsError(error instanceof Error ? error.message : 'Unable to load retail loan lookup options.');
        }
      } finally {
        if (!controller.signal.aborted) setLookupsLoading(false);
      }
    }

    loadRetailLookups();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.allSettled([getBankBranches(controller.signal), getLoanProducts(controller.signal)])
      .then(([branchesResult, productsResult]) => {
        if (controller.signal.aborted) return;
        const problems = [];
        if (branchesResult.status === 'fulfilled') {
          setBranchOptions(branchesResult.value
            .filter((branch) => branch?.branchCode)
            .map((branch) => ({
              id: branch.id,
              value: String(branch.branchCode),
              label: branch.branchName ? `${branch.branchName} (${branch.branchCode})` : String(branch.branchCode),
            })));
        } else {
          problems.push(`branches (${branchesResult.reason?.message || 'unavailable'})`);
        }
        if (productsResult.status === 'fulfilled') {
          setProductOptions(productsResult.value
            .filter((product) => product?.code)
            .map((product) => ({
              value: product.code,
              label: product.name ? `${product.code} - ${product.name}` : product.code,
              name: product.name || '',
            })));
        } else {
          problems.push(`loan products (${productsResult.reason?.message || 'unavailable'})`);
        }
        setMasterDataError(problems.length ? `Unable to load ${problems.join(' and ')}.` : '');
      });
    return () => controller.abort();
  }, []);

  // The lead saves the Loan Product Type lookup code, which is the loan product code used here.
  const leadProductLoaded = leadProduct?.status === 'loaded';
  const leadProductMatch = leadProductLoaded
    ? productOptions.find((option) => option.value === leadProduct.code)
    : null;

  useEffect(() => {
    if (!leadProductLoaded) return;
    const productCode = leadProduct.code;
    const productName = leadProductMatch?.name || leadProduct.name;
    setForm((current) => (
      current.productCode === productCode && current.productName === productName
        ? current
        : { ...current, productCode, productName }
    ));
    setErrors((current) => {
      if (!current.productCode && !current.productName) return current;
      const next = { ...current };
      delete next.productCode;
      delete next.productName;
      return next;
    });
  }, [leadProductLoaded, leadProduct, leadProductMatch]);

  const getRetailLookupOptions = (field, currentValue = form[field]) => (
    withCurrentLookupValue(lookupOptions[field] || [], currentValue)
  );
  const hasRetailLookupValue = (field, value) => (
    lookupOptions[field]?.some((option) => option.value === value)
  );

  const updateField = (name, value) => {
    const nextForm = { ...form, [name]: value };
    if (name === 'customerId' && value !== form.customerId) {
      setCustomerSanction(null);
      setSanctionPromptCustomer(null);
      setPendingSanctionFields([]);
    }
    if (name === 'productCode') {
      const product = productOptions.find((option) => option.value === value);
      if (product?.name) nextForm.productName = product.name;
    }
    const changedFields = new Set([name]);
    // The priority code only applies to a priority-sector loan.
    if (name === 'prioritySector' && value !== 'Yes' && nextForm.prioritySectorCode) {
      nextForm.prioritySectorCode = '';
      changedFields.add('prioritySectorCode');
    }
    if (name === 'moratoriumApplicable' && value === 'No') {
      Object.assign(nextForm, {
        moratorium: '',
        moratoriumMonths: '',
        moratoriumFrom: '',
        moratoriumEndDate: '',
        principalMoratorium: '',
        interestMoratorium: '',
      });
      ['moratorium', 'moratoriumMonths', 'moratoriumFrom', 'moratoriumEndDate', 'principalMoratorium', 'interestMoratorium']
        .forEach((field) => changedFields.add(field));
    }
    if (name === 'emiApplicable') {
      if (value === 'No') {
        Object.assign(nextForm, {
          emiFixDate: '',
          emiType: '',
          instalmentAmount: '',
          instalmentStartDate: '',
          instalmentEndDate: '',
          moratorium: '',
          moratoriumApplicable: 'No',
          moratoriumMonths: '',
          moratoriumFrom: '',
          moratoriumEndDate: '',
          principalMoratorium: '',
          interestMoratorium: '',
          bulletPayment: 'Yes',
        });
        [
          'emiFixDate',
          'emiType',
          'instalmentAmount',
          'instalmentStartDate',
          'instalmentEndDate',
          'moratorium',
          'moratoriumApplicable',
          'moratoriumMonths',
          'moratoriumFrom',
          'moratoriumEndDate',
          'principalMoratorium',
          'interestMoratorium',
          'bulletPayment',
        ]
          .forEach((field) => changedFields.add(field));
      } else {
        Object.assign(nextForm, {
          emiFixDate: form.emiFixDate || 'Current Date',
          emiType: form.emiType || 'Monthly',
          bulletPayment: '',
        });
        changedFields.add('bulletPayment');
      }
    }
    if (name === 'interestRate' || name === 'offsetRate') {
      nextForm.totalInterestRate = calculateTotalInterestRate(
        name === 'interestRate' ? value : form.interestRate,
        name === 'offsetRate' ? value : form.offsetRate,
      );
      changedFields.add('totalInterestRate');
    }
    if (['loanAmount', 'tenureMonths', 'interestRate', 'offsetRate', 'emiType', 'emiApplicable'].includes(name)) {
      nextForm.instalmentAmount = nextForm.emiApplicable === 'Yes'
        ? calculateInstalmentAmount(
          nextForm.loanAmount,
          nextForm.tenureMonths,
          nextForm.totalInterestRate,
          nextForm.emiType,
        )
        : '';
      changedFields.add('instalmentAmount');
    }
    if (['sanctionedDate', 'tenureMonths', 'emiFixDate', 'emiType', 'emiApplicable'].includes(name)) {
      nextForm.expiryDate = /^\d+$/.test(String(nextForm.tenureMonths ?? ''))
        && Number(nextForm.tenureMonths) > 0
        ? addMonthsToDate(nextForm.sanctionedDate, Number(nextForm.tenureMonths))
        : '';
      ['expiryDate'].forEach((field) => changedFields.add(field));
    }
    if ([
      'sanctionedDate',
      'loanAmount',
      'tenureMonths',
      'interestRate',
      'offsetRate',
      'emiApplicable',
      'emiFixDate',
      'emiType',
      'moratoriumApplicable',
      'moratoriumMonths',
      'moratoriumFrom',
      'moratoriumEndDate',
      'principalMoratorium',
      'interestMoratorium',
    ].includes(name)) {
      const shouldAutoCalculateMoratoriumDates = [
        'sanctionedDate',
        'tenureMonths',
        'emiApplicable',
        'emiFixDate',
        'emiType',
        'moratoriumApplicable',
        'moratoriumMonths',
        'loanAmount',
        'interestRate',
        'offsetRate',
      ].includes(name);
      if (shouldAutoCalculateMoratoriumDates) {
        if (!isMoratoriumPeriodConfigured(nextForm)) {
          nextForm.moratoriumFrom = '';
          nextForm.moratoriumEndDate = '';
        } else if (['emiApplicable', 'moratoriumApplicable'].includes(name)) {
          nextForm.moratoriumFrom = normalizeMoratoriumMonthValue(nextForm.moratoriumFrom) || getMoratoriumFromDate(nextForm) || normalizeMoratoriumMonthValue(addMonthsToDate(getTodayDate(), 1));
          nextForm.moratoriumEndDate = calculateMoratoriumToDate(nextForm);
        } else {
          nextForm.moratoriumFrom = normalizeMoratoriumMonthValue(nextForm.moratoriumFrom) || getMoratoriumFromDate(nextForm);
          nextForm.moratoriumEndDate = calculateMoratoriumToDate(nextForm);
        }
      } else {
        nextForm.moratoriumFrom = normalizeMoratoriumMonthValue(nextForm.moratoriumFrom);
        nextForm.moratoriumEndDate = normalizeMoratoriumMonthValue(nextForm.moratoriumEndDate);
        if (name === 'moratoriumFrom' && isMoratoriumPeriodConfigured(nextForm)) {
          nextForm.moratoriumEndDate = calculateMoratoriumToDate(nextForm);
        } else if (name === 'moratoriumEndDate' && isMoratoriumPeriodConfigured(nextForm)) {
          nextForm.moratoriumEndDate = calculateMoratoriumToDate(nextForm);
        } else if (['principalMoratorium', 'interestMoratorium'].includes(name) && isMoratoriumPeriodConfigured(nextForm)) {
          nextForm.moratoriumFrom = normalizeMoratoriumMonthValue(nextForm.moratoriumFrom) || getMoratoriumFromDate(nextForm);
          nextForm.moratoriumEndDate = calculateMoratoriumToDate(nextForm);
        }
      }
      nextForm.instalmentStartDate = calculateRepaymentStartDate(nextForm);
      nextForm.instalmentEndDate = calculateRepaymentEndDate(nextForm);
      if (nextForm.emiApplicable === 'Yes') {
        nextForm.expiryDate = nextForm.instalmentEndDate || '';
        const firstScheduledPayment = getRepaymentRows(nextForm)
          .find((row) => row.instalment > 0);
        nextForm.instalmentAmount = firstScheduledPayment
          ? firstScheduledPayment.instalment.toFixed(2)
          : '';
      } else {
        nextForm.instalmentAmount = '';
      }
      ['moratoriumFrom', 'moratoriumEndDate', 'instalmentStartDate', 'instalmentEndDate', 'instalmentAmount', 'expiryDate']
        .forEach((field) => changedFields.add(field));
    }
    if (name === 'securityAmount') {
      nextForm.securityValue = getSynchronizedSecurityValue(value);
      changedFields.add('securityValue');
    }

    const dependentFields = {
      effectiveDate: ['lastTransactionDate', 'sanctionedDate', 'securityEffectiveDate'],
      lastTransactionDate: ['effectiveDate'],
      sanctionedDate: ['effectiveDate', 'expiryDate', 'instalmentStartDate', 'instalmentEndDate'],
      expiryDate: ['sanctionedDate', 'instalmentStartDate', 'instalmentEndDate'],
      instalmentStartDate: ['sanctionedDate', 'expiryDate', 'instalmentEndDate'],
      instalmentEndDate: ['instalmentStartDate', 'expiryDate'],
      securityEffectiveDate: ['effectiveDate', 'valuationDate', 'inspectionDate'],
      valuationDate: ['securityEffectiveDate'],
      inspectionDate: ['securityEffectiveDate'],
      insuranceIssueDate: ['insuranceExpiryDate'],
      insuranceExpiryDate: ['insuranceIssueDate'],
    };
    (dependentFields[name] || []).forEach((field) => changedFields.add(field));

    setForm(nextForm);
    setDirty(true);
    setSaveMessage('');
    setErrors((current) => {
      const currentStepErrors = RETAIL_STEPS.reduce(
        (allErrors, _, index) => ({ ...allErrors, ...validateStep(index, nextForm) }),
        {},
      );
      const fieldsToRefresh = new Set([...changedFields, ...Object.keys(current)]);
      const next = { ...current };
      fieldsToRefresh.forEach((field) => {
        if (currentStepErrors[field]) next[field] = currentStepErrors[field];
        else delete next[field];
      });
      return next;
    });
  };

  const clearCustomerDetails = () => {
    customerSelectionController.current?.abort();
    customerSelectionController.current = null;
    setForm(createInitialRetailLoanForm());
    setCurrentStep(0);
    setRepaymentPage(0);
    setCustomerSelectionLoading(false);
    setCustomerSanction(null);
    setSanctionPromptCustomer(null);
    setPendingSanctionFields([]);
    setDirty(false);
    setSaveMessage('');
    setErrors({});
  };

  // Lets the rate lookup below apply its result through the latest form state.
  const updateFieldRef = useRef(updateField);
  updateFieldRef.current = updateField;

  // The interest rate comes from the product's approved Interest Rate Master sheet when one
  // covers this amount and tenure; otherwise it stays a manual entry.
  const applicableRate = useApplicableInterestRate({
    productCode: form.productCode,
    amount: form.loanAmount,
    tenureMonths: form.tenureMonths,
    enabled: !readOnly,
  });
  const rateFromMaster = applicableRate.status === 'found';
  // Amount, tenure and rate come from the sanction and are not edited here.
  const sanctionLocked = customerSanction?.status === 'loaded' && !readOnly;
  const sanctionDateFromApi = Boolean(
    customerSanction?.terms?.sanctionDate || customerSanction?.terms?.decidedAt,
  );

  useEffect(() => {
    if (applicableRate.status !== 'found') return;
    if (sanctionLocked) return;
    if (String(form.interestRate ?? '').trim() !== '' && Number(form.interestRate) === applicableRate.rate) return;
    updateFieldRef.current('interestRate', String(applicableRate.rate));
    // Only a new lookup result should overwrite the rate.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applicableRate]);

  // Applies the sanctioned terms one field per render, through the latest form state.
  useEffect(() => {
    if (!pendingSanctionFields.length) return;
    const [[name, value], ...rest] = pendingSanctionFields;
    updateFieldRef.current(name, value);
    setPendingSanctionFields(rest);
  }, [pendingSanctionFields]);

  const selectPickerCustomer = (customer) => {
    const customerCode = getCustomerPickerCode(customer);
    if (!customerCode) {
      setCustomerPickerError('This customer does not have a customer ID.');
      return;
    }

    if (customerSelectionLoading) return;
    const controller = new AbortController();
    customerSelectionController.current?.abort();
    customerSelectionController.current = controller;
    setCustomerSelectionLoading(true);
    setCustomerPickerError('');

    async function loadSelectedCustomer() {
      try {
        const sanctionCase = await getSanctionCase(customerCode, controller.signal);
        if (controller.signal.aborted) return;
        const customerDetails = sanctionCase?.customer;
        if (
          !customerDetails
          || typeof customerDetails !== 'object'
          || Array.isArray(customerDetails)
        ) {
          throw new Error('The sanction service returned an invalid customer record.');
        }

        const selectedCustomer = { ...customer, ...customerDetails };
        const nameFields = getCustomerNameFields(selectedCustomer);
        const customerForm = customerDetails.onboardingForm
          || customerDetails.formData
          || customerDetails;
        const personalDetails = customerDetails.personal || {};
        const productCode = firstCustomerValue(personalDetails.productCode);
        const productName = firstCustomerValue(personalDetails.productDescription);
        // The customer carries a branch ID; the application needs that branch's code.
        const customerBranchId = firstCustomerValue(
          customerDetails.branchId,
          customerForm.branchId,
          customer.branchId,
        );
        const branch = branchOptions.find((option) => String(option.id) === customerBranchId)?.value
          || firstCustomerValue(customerDetails.branchCode, sanctionCase.branchCode, customer.branchCode);
        const customerFields = {
          customerId: customerCode,
          ...nameFields,
          ...(branch ? { branch } : {}),
          ...(productCode ? { productCode } : {}),
          ...(productName ? { productName } : {}),
        };

        setForm((current) => ({ ...current, ...customerFields }));
        setDirty(true);

        // The sanction case includes the customer's onboarding profile and selected loan product.
        const leadId = firstCustomerValue(personalDetails.leadId, customerDetails.leadId, customerForm.leadId);
        if (productCode) {
          setLeadProduct({
            status: 'loaded',
            leadId,
            code: productCode,
            name: productName || productCode,
          });
        } else if (leadId) {
          setLeadProduct({ status: 'error', leadId, message: 'The lead has no loan product type.' });
        } else {
          setLeadProduct({ status: 'none' });
        }
        setSaveMessage('');
        setErrors((current) => {
          const next = { ...current };
          Object.keys(customerFields).forEach((field) => delete next[field]);
          return next;
        });
        setCustomerPickerOpen(false);
        setCustomerPickerSearch('');

        setSanctionPromptCustomer(null);
        const terms = sanctionCase.sanction || sanctionCase;
        setCustomerSanction({ status: 'loaded', terms });
        setPendingSanctionFields(getSanctionFormValues(terms));
      } catch (error) {
        if (!controller.signal.aborted) {
          setCustomerPickerError(
            error instanceof Error ? error.message : 'Unable to load customer details.',
          );
        }
      } finally {
        if (customerSelectionController.current === controller) {
          customerSelectionController.current = null;
          setCustomerSelectionLoading(false);
        }
      }
    }

    loadSelectedCustomer();
  };

  const updateDisbursementField = (name, value) => {
    setForm((current) => ({ ...current, [name]: value }));
    setDirty(true);
    setSaveMessage('');
    setErrors((current) => {
      const error = validateDisbursementField(form, name, value, lookupOptions);
      if (error) return { ...current, [name]: error };
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  };

  const blurDisbursementField = (name) => {
    setErrors((current) => {
      const error = validateDisbursementField(form, name, form[name], lookupOptions);
      if (error) return { ...current, [name]: error };
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  };

  const updateRelatedParty = (index, field, value) => {
    const inputPattern = field === 'customerNo'
      ? CODE_INPUT_PATTERN
      : ['firstName', 'middleName', 'lastName'].includes(field)
        ? NAME_INPUT_PATTERN
        : null;
    if (inputPattern && !inputPattern.test(value)) {
      setErrors((current) => ({
        ...current,
        [`relatedParties.${index}.${field}`]: field === 'customerNo'
          ? 'Use letters, numbers, hyphens, and underscores only.'
          : 'Use letters, spaces, apostrophes, or hyphens only.',
      }));
      return;
    }
    const nextParty = { ...form.relatedParties[index], [field]: value };
    const nextForm = {
      ...form,
      relatedParties: form.relatedParties.map((party, row) => row === index ? nextParty : party),
    };
    setForm(nextForm);
    setDirty(true);
    setErrors((current) => {
      const next = { ...current };
      const partyErrors = validateRelatedParty(nextParty, index, lookupOptions);
      const key = `relatedParties.${index}.${field}`;
      if (partyErrors[key]) next[key] = partyErrors[key];
      else delete next[key];
      return next;
    });
  };

  const blurRelatedPartyField = (index, field) => {
    const partyErrors = validateRelatedParty(form.relatedParties[index], index, lookupOptions);
    const key = `relatedParties.${index}.${field}`;
    setErrors((current) => {
      if (partyErrors[key]) return { ...current, [key]: partyErrors[key] };
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const validateStep = (step, values = form) => {
    const next = {};
    const putError = (field, error) => {
      if (error) next[field] = error;
    };
    const validateWholeNumber = (field, label, { required = false, min = 0, max = 600 } = {}) => {
      const text = String(values[field] ?? '').trim();
      if (!text) {
        if (required) next[field] = `${label} is required.`;
        return;
      }
      const number = Number(text);
      if (!/^\d+$/.test(text) || !Number.isSafeInteger(number) || number < min || number > max) {
        next[field] = `${label} must be a whole number between ${min} and ${max}.`;
      }
    };

    if (step === 0) {
      putError('loanAccountNumber', validateCode(values.loanAccountNumber, 'Loan account number'));
      putError('effectiveDate', validateDate(values.effectiveDate, 'Effective date', true));
      if (!String(values.customerId ?? '').trim()) next.customerId = 'Customer ID is required.';
      if (!hasRetailLookupValue('title', values.title)) next.title = 'Select a valid title.';
      putError('firstName', validateText(values.firstName, 'First name', { required: true, pattern: NAME_PATTERN }));
      putError('middleName', validateText(values.middleName, 'Middle name', { pattern: NAME_PATTERN }));
      putError('lastName', validateText(values.lastName, 'Last name', { required: true, pattern: NAME_PATTERN }));
      putError('productCode', validateCode(values.productCode, 'Product code', { required: true }));
      putError('productName', validateText(values.productName, 'Product description', { required: true }));
      putError('branch', validateText(values.branch, 'Branch', { required: true, minLength: 2, maxLength: 50 }));
      if (!hasRetailLookupValue('accountStatus', values.accountStatus)) next.accountStatus = 'Select a valid account status.';
      if (!hasRetailLookupValue('modeOfOperation', values.modeOfOperation)) next.modeOfOperation = 'Select a valid mode of operation.';
      putError('lastTransactionDate', validateDate(values.lastTransactionDate, 'Last transaction date'));
      if (isValidDate(values.effectiveDate) && isValidDate(values.lastTransactionDate)
        && values.lastTransactionDate < values.effectiveDate) {
        next.lastTransactionDate = 'Last transaction date cannot precede the effective date.';
      }
    }

    if (step === 1) {
      values.relatedParties.forEach((party, index) => {
        Object.assign(next, validateRelatedParty(party, index, lookupOptions));
      });
    }

    if (step === 2) {
      putError('sanctionedDate', validateDate(values.sanctionedDate, 'Sanction date', true));
      putError('sanctioningAuthority', validateText(values.sanctioningAuthority, 'Sanction authority', {
        required: true,
        maxLength: 50,
        pattern: NAME_PATTERN,
      }));
      putError('loanAmount', validateAmount(values.loanAmount, 'Loan amount', true));
      validateWholeNumber('tenureMonths', 'Tenure', { required: true, min: 1 });
      putError('interestRate', validateRate(values.interestRate, 'Interest rate', true));
      putError('offsetRate', validateRate(values.offsetRate, 'Offset rate'));
      putError('totalInterestRate', values.totalInterestRate
        ? validateRate(values.totalInterestRate, 'Total interest rate', true)
        : '');
      if (values.emiApplicable === 'Yes' && !hasRetailLookupValue('moratoriumApplicable', values.moratoriumApplicable)) {
        next.moratoriumApplicable = 'Select Yes or No for Moratorium.';
      }
      if (values.emiApplicable === 'Yes' && values.moratoriumApplicable === 'Yes') {
        validateWholeNumber('moratoriumMonths', 'Moratorium months', { required: true, min: 1 });
        putError('moratoriumFrom', values.moratoriumFrom
          ? validateDate(values.moratoriumFrom, 'Moratorium from month', true)
          : '');
        if (!hasRetailLookupValue('principalMoratorium', values.principalMoratorium)) {
          next.principalMoratorium = 'Select Yes or No for Principal Moratorium.';
        }
        if (!hasRetailLookupValue('interestMoratorium', values.interestMoratorium)) {
          next.interestMoratorium = 'Select Yes or No for Interest Moratorium.';
        }
        const moratoriumMonthsText = String(values.moratoriumMonths ?? '').trim();
        const moratoriumMonths = Number(moratoriumMonthsText);
        const moratoriumPeriodConfigured = /^\d+$/.test(moratoriumMonthsText) && moratoriumMonths > 0;
        if (moratoriumPeriodConfigured) {
          const tenure = Number(values.tenureMonths);
          if (Number.isInteger(tenure) && moratoriumMonths > tenure) {
            next.moratoriumMonths = 'Moratorium months cannot exceed the approved loan tenure.';
          }
          if (isValidDate(values.moratoriumFrom) && isValidDate(values.sanctionedDate)
            && values.moratoriumFrom <= values.sanctionedDate) {
            next.moratoriumFrom = 'Moratorium from month must be after the sanction date.';
          }
          const moratoriumEndDate = getMoratoriumEndDate(values.sanctionedDate, moratoriumMonths);
          if (!isInstallmentScheduleDelayedByMoratorium(values)
            && isValidDate(moratoriumEndDate) && isValidDate(values.expiryDate)
            && moratoriumEndDate > values.expiryDate) {
            next.moratoriumMonths = 'Moratorium end date cannot be after the loan expiry date.';
          }
        }
      }
      if (!hasRetailLookupValue('emiApplicable', values.emiApplicable)) {
        next.emiApplicable = 'Select Yes or No for EMI.';
      }
      if (values.emiApplicable === 'No') {
        putError('expiryDate', validateDate(values.expiryDate, 'Expiry date', true));
        if (values.bulletPayment !== 'Yes') {
          next.bulletPayment = 'Bullet Payment must be Yes.';
        }
      } else if (values.emiApplicable === 'Yes') {
        if (!hasRetailLookupValue('emiFixDate', String(values.emiFixDate))) {
          next.emiFixDate = 'Select a valid EMI fix date.';
        }
        if (!hasRetailLookupValue('emiType', values.emiType)) {
          next.emiType = 'Select a valid EMI frequency.';
        }
        putError('instalmentAmount', validateAmount(values.instalmentAmount, 'Instalment amount', true));
        putError('instalmentStartDate', validateDate(values.instalmentStartDate, 'Instalment start date', true));
        putError('instalmentEndDate', validateDate(values.instalmentEndDate, 'Instalment end date', true));
      }
      if (values.emiApplicable === 'No'
        && isValidDate(values.sanctionedDate) && isValidDate(values.expiryDate)
        && values.expiryDate <= values.sanctionedDate) {
        next.expiryDate = 'Expiry date must be after the sanction date.';
      }
      if (values.emiApplicable === 'Yes'
        && isValidDate(values.sanctionedDate) && isValidDate(values.instalmentStartDate)
        && values.instalmentStartDate < values.sanctionedDate) {
        next.instalmentStartDate = 'Instalment start date cannot precede the sanction date.';
      }
      if (values.emiApplicable === 'Yes'
        && isValidDate(values.expiryDate) && isValidDate(values.instalmentStartDate)
        && !isInstallmentScheduleDelayedByMoratorium(values)
        && values.instalmentStartDate > values.expiryDate) {
        next.instalmentStartDate = 'Instalment start date cannot be after the expiry date.';
      }
      if (values.emiApplicable === 'Yes'
        && isValidDate(values.instalmentStartDate) && isValidDate(values.instalmentEndDate)
        && values.instalmentEndDate < values.instalmentStartDate) {
        next.instalmentEndDate = 'Instalment end date cannot precede the start date.';
      }
    }

    if (step === 4) {
      RETAIL_BASIC_LOOKUP_FIELDS.forEach((field) => {
        if (field === 'prioritySectorCode' && values.prioritySector !== 'Yes') return;
        if (!String(values[field] ?? '').trim()) {
          next[field] = `${RETAIL_FORM_LOOKUPS[field].label} is required.`;
        }
      });
    }

    if (step === 5) {
      putError('securityId', validateCode(values.securityId, 'Security ID'));
      if (!hasRetailLookupValue('securityType', values.securityType)) next.securityType = 'Select a security type.';
      putError('securityEffectiveDate', validateDate(values.securityEffectiveDate, 'Security effective date', false));
      putError('assetType', validateText(values.assetType, 'Asset type'));
      putError('securityAmount', validateAmount(values.securityAmount, 'Security amount', false));
      putError('marginPercent', validateRate(values.marginPercent, 'Margin', false));
      putError('assetAddress', validateText(values.assetAddress, 'Address', {
        maxLength: 125,
        pattern: ADDRESS_PATTERN,
      }));
      putError('assetAddressLine2', validateText(values.assetAddressLine2, 'Address line 2', {
        maxLength: 125,
        pattern: ADDRESS_PATTERN,
      }));
      putError('city', validateText(values.city, 'City'));
      putError('state', validateText(values.state, 'State'));
      putError('pincode', String(values.pincode ?? '').trim() && !/^\d{6}$/.test(String(values.pincode ?? '').trim()) ? 'Enter a 6-digit PIN code.' : '');
      putError('valuationAmount', validateAmount(values.valuationAmount, 'Valuation amount', false));
      putError('valuerName', validateText(values.valuerName, 'Valuer name', { pattern: NAME_PATTERN }));
      putError('valuationDate', validateDate(values.valuationDate, 'Valuation date', false));
      putError('inspectionBy', validateText(values.inspectionBy, 'Inspection by'));
      putError('inspectionDate', validateDate(values.inspectionDate, 'Inspection date', false));
      if (String(values.inspectionReportName ?? '').trim() && !/\.(pdf|jpe?g|png)$/i.test(String(values.inspectionReportName).trim())) {
        next.inspectionReportName = 'Select a PDF, JPG, or PNG inspection report.';
      }
      if (isValidDate(values.effectiveDate) && isValidDate(values.securityEffectiveDate)
        && values.securityEffectiveDate < values.effectiveDate) {
        next.securityEffectiveDate = 'Security effective date cannot precede the effective date.';
      }
      if (isValidDate(values.securityEffectiveDate) && isValidDate(values.valuationDate)
        && values.valuationDate < values.securityEffectiveDate) {
        next.valuationDate = 'Valuation date cannot precede the security effective date.';
      }
      if (isValidDate(values.securityEffectiveDate) && isValidDate(values.inspectionDate)
        && values.inspectionDate < values.securityEffectiveDate) {
        next.inspectionDate = 'Inspection date cannot precede the security effective date.';
      }
    }

    if (step === 6) {
      putError('securityValue', validateAmount(values.securityValue, 'Security value'));
      putError('premiumAmount', validateAmount(values.premiumAmount, 'Premium amount'));
      putError('insuranceCompany', validateText(values.insuranceCompany, 'Insurance company', {
        pattern: NAME_PATTERN,
      }));
      putError('sumAssured', validateAmount(values.sumAssured, 'Sum assured'));
      putError('policyNumber', validatePolicyNumber(values.policyNumber));
      putError('insuranceExpiryDate', validateDate(values.insuranceExpiryDate, 'Insurance expiry date'));
      putError('insuranceIssueDate', validateDate(values.insuranceIssueDate, 'Insurance issue date'));
      if (isValidDate(values.insuranceIssueDate) && isValidDate(values.insuranceExpiryDate)
        && values.insuranceExpiryDate <= values.insuranceIssueDate) {
        next.insuranceExpiryDate = 'Insurance expiry date must be after the issue date.';
      }
    }

    if (step === 7) {
      [
        'disbursementMode',
        'disbursementAccountNumber',
        'ifscCode',
        'bankName',
        'beneficiaryAccountName',
        'beneficiaryMobileNumber',
        'disbursementAmount',
      ].forEach((field) => {
        const error = validateDisbursementField(values, field, values[field], lookupOptions);
        if (error) next[field] = error;
      });
      putError('remarks', validateText(values.remarks, 'Remarks', {
        minLength: 1,
        maxLength: 250,
        pattern: REMARKS_PATTERN,
      }));
    }

    return next;
  };

  const navigateToStep = (target) => {
    if (readOnly) {
      setCurrentStep(target);
      setErrors({});
      return;
    }
    if (target > currentStep) {
      const stepErrors = validateStep(currentStep);
      if (Object.keys(stepErrors).length) {
        setErrors(stepErrors);
        return;
      }
    }
    setErrors({});
    setCurrentStep(target);
    setTimeout(() => setErrors({}), 0);
  };

  const blurField = (name) => {
    const allErrors = RETAIL_STEPS.reduce(
      (combined, _, index) => ({ ...combined, ...validateStep(index) }),
      {},
    );
    setErrors((current) => {
      if (allErrors[name]) return { ...current, [name]: allErrors[name] };
      const next = { ...current };
      delete next[name];
      return next;
    });
  };

  const cancel = async () => {
    if (dirty && !(await confirmAction({
      title: 'Discard changes',
      message: `Return to the ${backLabel} and discard unsaved changes?`,
      confirmLabel: 'Discard',
      tone: 'danger',
    }))) return;
    onBack?.();
  };

  const submit = async (event) => {
    event.preventDefault();
    if (readOnly) return;
    if (currentStepPosition < visibleStepIndices.length - 1) return;
    if (isSubmitting || submissionLock.current) return;
    const nextErrors = RETAIL_STEPS.reduce(
      (allErrors, _, index) => ({ ...allErrors, ...validateStep(index) }),
      {},
    );
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      const firstInvalidStep = RETAIL_STEPS.findIndex((_, index) => (
        Object.keys(validateStep(index)).length > 0
      ));
      setCurrentStep(firstInvalidStep < 0 ? 0 : firstInvalidStep);
      return;
    }

    const normalizedForm = Object.fromEntries(
      Object.entries(form).map(([key, value]) => [
        key,
        key === 'relatedParties'
          ? value.filter((party) => !isBlankRelatedParty(party)).map((party) => Object.fromEntries(
            Object.entries(party)
              .filter(([partyKey]) => partyKey !== 'id')
              .map(([partyKey, partyValue]) => [
                partyKey,
                typeof partyValue === 'string' ? partyValue.trim() : partyValue,
              ]),
          ))
          : typeof value === 'string' ? value.trim() : value,
      ]),
    );
    const firstScheduleRow = getRepaymentRows(normalizedForm)[0];
    if (firstScheduleRow) {
      Object.assign(normalizedForm, {
        Month: String(firstScheduleRow.month),
        'Principal Amount (Rs.)': formatRupees(firstScheduleRow.openingBalance),
        'Installment Amount (Rs.)': formatRupees(firstScheduleRow.instalment),
        'Interest (Rs.)': formatRupees(firstScheduleRow.interest),
        'Principal (Rs.)': formatRupees(firstScheduleRow.principal),
        'Balance Amount (Rs.)': formatRupees(firstScheduleRow.balance),
      });
    }
    const fullName = [normalizedForm.firstName, normalizedForm.middleName, normalizedForm.lastName]
      .filter(Boolean)
      .join(' ')
      .trim();
    const updatedApplication = {
      ...(application || {}),
      id: getApplicationId(application || {}) === 'Not available'
        ? `RL-${window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`}`
        : getApplicationId(application),
      customer: fullName,
      customerName: fullName,
      customerId: normalizedForm.customerId,
      product: normalizedForm.productName || application?.product || 'Retail Personal Loan',
      amount: normalizedForm.loanAmount,
      branch: normalizedForm.branch,
      applicationDate: application?.applicationDate || new Date().toISOString().slice(0, 10),
      status: application?.status || 'Pending',
      retailLoanForm: normalizedForm,
    };

    try {
      submissionLock.current = true;
      setIsSubmitting(true);
      if (isEditMode) {
        if (!onSave) throw new Error('The loan application update action is unavailable.');
        await onSave(updatedApplication);
      } else {
        if (!onCreate) throw new Error('The loan application create action is unavailable.');
        await onCreate(updatedApplication);
      }
      setDirty(false);
      setSaveError('');
      setSaveMessage(isEditMode ? 'Changes saved successfully.' : 'Retail Loan application saved successfully.');
      setTimeout(() => {
        onBack?.();
      }, 1000);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'The application could not be saved.');
      setSaveMessage('');
      submissionLock.current = false;
      setIsSubmitting(false);
    }
  };

  const clearStep = () => {
    const fieldsByStep = [
      ['loanAccountNumber', 'effectiveDate', 'customerId', 'branch', 'title', 'firstName', 'middleName', 'lastName', 'productCode', 'productName', 'schemeCode', 'schemeDescription', 'accountStatus', 'modeOfOperation', 'lastTransactionDate'],
      ['relatedParties'],
      ['sanctionedDate', 'loanAmount', 'interestRate', 'offsetRate', 'totalInterestRate', 'moratorium', 'moratoriumApplicable', 'moratoriumMonths', 'moratoriumFrom', 'moratoriumEndDate', 'principalMoratorium', 'interestMoratorium', 'expiryDate', 'instalmentAmount', 'instalmentStartDate', 'sanctioningAuthority', 'tenureMonths', 'emiApplicable', 'emiFixDate', 'emiType', 'bulletPayment', 'instalmentEndDate'],
      [],
      ['purposeCode', 'prioritySector', 'prioritySectorCode', 'industryType', 'industrySubType', 'physicallyChallenged', 'termCode'],
      ['securityId', 'securityType', 'securityEffectiveDate', 'assetType', 'securityAmount', 'marginPercent', 'assetAddress', 'assetAddressLine2', 'city', 'state', 'pincode', 'valuationAmount', 'valuerName', 'valuationDate', 'inspectionBy', 'inspectionDate', 'inspectionReportName'],
      ['policyType', 'premiumFrequency', 'policyStatus', 'autoRenew', 'insuranceCompany', 'policyNumber', 'insuranceIssueDate', 'premiumAmount', 'sumAssured', 'insuranceExpiryDate'],
      [
        'disbursementMode',
        'disbursementAccountNumber',
        'ifscCode',
        'bankName',
        'beneficiaryAccountName',
        'beneficiaryMobileNumber',
        'disbursementAmount',
        'remarks',
      ],
    ];
    setForm((current) => {
      const cleared = { ...current };
      fieldsByStep[currentStep].forEach((field) => {
        cleared[field] = field === 'relatedParties'
          ? [blankRelatedParty()]
          : '';
      });
      if (currentStep === 2) cleared.moratoriumApplicable = 'No';
      if (currentStep === 5) cleared.securityValue = '';
      return cleared;
    });
    setErrors({});
    setDirty(true);
  };

  const input = (label, name, options = {}) => {
    const [inputPattern, invalidInputMessage] = INPUT_VALIDATION[name] || [];
    const { pickerOnly = false, ...fieldOptions } = options;
    const lockedForEdit = isEditMode && (
      currentStep === 2
      || ['loanAccountNumber', 'customerId', 'effectiveDate', 'productCode', 'productName', 'lastTransactionDate', 'title', 'firstName'].includes(name)
    );
    const lookupDisabled = Object.prototype.hasOwnProperty.call(RETAIL_FORM_LOOKUPS, name)
      && (lookupsLoading || !lookupOptions[name]?.length);
    return (
      <RetailField
        key={name}
        label={label}
        name={name}
        value={form[name]}
        onChange={updateField}
        onBlur={() => blurField(name)}
        error={errors[name]}
        lookupCode={lookupCodes[name]}
        inputPattern={inputPattern}
        invalidInputMessage={invalidInputMessage}
        {...fieldOptions}
        readOnly={readOnly || lockedForEdit || Boolean(fieldOptions.readOnly) || pickerOnly}
        disabled={readOnly || lockedForEdit || Boolean(fieldOptions.readOnly) || Boolean(fieldOptions.disabled) || lookupDisabled}
      />
    );
  };

  return (
    <AppShell title={readOnly ? 'View Retail Loan Application' : isEditMode ? ' Retail Loan Application' : 'Retail Loan Application'}>
      <div className="retail-form-page">
        <Card className="loan-application-card">
          <div className="retail-form-container">
            <div className="retail-form-topbar">
              <h1 className="retail-form-title">Retail Loan Application</h1>
              <button
                className="retail-step-back"
                type="button"
                onClick={cancel}
                aria-label={`Back to ${backLabel}`}
                title={`Back to ${backLabel}`}
              >
                <ArrowLeft size={16} aria-hidden="true" />
              </button>
            </div>
            {/* Step Navigation Bar */}
            <nav className="retail-stepper" aria-label="Retail loan application steps">
              {visibleStepIndices.map((index) => {
                const step = RETAIL_STEPS[index];
                const isCurrent = index === currentStep;
                const isComplete = index < currentStep;
                const StepIcon = RETAIL_STEP_ICONS[index];
                return (
                  <button
                    type="button"
                    key={step}
                    className={`retail-step-item ${isCurrent ? 'active' : ''} ${isComplete ? 'complete' : ''}`}
                    onClick={() => navigateToStep(index)}
                    aria-current={isCurrent ? 'step' : undefined}
                    aria-label={`Step ${index + 1}: ${step}${isComplete ? ', completed' : ''}`}
                  >
                    <span className="retail-step-circle">
                      <StepIcon size={14} strokeWidth={2} aria-hidden="true" />
                    </span>
                    <span className="retail-step-title">{step}</span>
                  </button>
                );
              })}
            </nav>

            <form className="retail-form-panel" onSubmit={submit} noValidate>
              {saveMessage && (
                <div className="retail-alert success" role="status">
                  <Check size={16} aria-hidden="true" />
                  <span>{saveMessage}</span>
                </div>
              )}
              {saveError && (
                <div className="retail-alert error" role="alert">
                  <span>{saveError}</span>
                </div>
              )}
              {lookupsError && (
                <div className="retail-alert error" role="alert">
                  <span>Unable to load dropdown values: {lookupsError}</span>
                </div>
              )}
              {masterDataError && (
                <div className="retail-alert error" role="alert">
                  <span>{masterDataError}</span>
                </div>
              )}
              {lookupsLoading && <div className="retail-alert" role="status">Loading dropdown values...</div>}

              {/* Step 0: Borrower Details */}
              {currentStep === 0 && (
                <section className="retail-section-card retail-form-rows borrower-details-step">
                  <div className="retail-grid four-column">
                    {input('Loan Account No', 'loanAccountNumber', { maxLength: 30, placeholder: 'e.g. RL-2026-001' })}
                    <div className="customer-id-search-pair borrower-customer-id-row">
                      <div className="customer-id-input-wrap">
                        {input('Customer ID', 'customerId', {
                          required: true,
                          placeholder: 'Select Customer ID',
                          className: 'customer-id-clear-field customer-id-picker-field',
                          pickerOnly: true,
                          onClick: readOnly || isEditMode ? undefined : () => {
                            setCustomerPickerSearch('');
                            setCustomerPickerOpen(true);
                          },
                          'aria-haspopup': readOnly || isEditMode ? undefined : 'dialog',
                        })}
                        {!readOnly && !isEditMode && String(form.customerId ?? '').trim() && (
                          <button
                            type="button"
                            className="customer-id-clear-trigger"
                            aria-label="Clear customer details"
                            title="Clear customer details"
                            onClick={clearCustomerDetails}
                          >
                            <X size={15} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        className="customer-picker-trigger"
                        aria-label="Search customers"
                        title="Search customers"
                        disabled={readOnly || isEditMode}
                        onClick={() => {
                          setCustomerPickerSearch('');
                          setCustomerPickerOpen(true);
                        }}
                      >
                        <Search size={17} aria-hidden="true" />
                      </button>
                    </div>
                    {input('Branch', 'branch', {
                      required: true,
                      options: withCurrentLookupValue(branchOptions, form.branch),
                      placeholder: 'Select branch',
                    })}
                    {input('Effective Date', 'effectiveDate', { type: 'date', required: true, readOnly: true })}
                  </div>
                  <div className="retail-grid borrower-details-grid">
                    <div className="borrower-name-fields-row">
                      {input('Title', 'title', {
                        options: getRetailLookupOptions('title'),
                        required: true,
                        className: 'borrower-title-field',
                      })}
                      {input('First Name', 'firstName', {
                        required: true,
                        maxLength: 50,
                        placeholder: 'Enter first name',
                      })}
                    </div>
                    <div className="borrower-name-fields-row">
                      {input('Middle Name', 'middleName', {
                        maxLength: 50,
                        placeholder: 'Enter middle name',
                      })}
                      {input('Last Name', 'lastName', {
                        required: true,
                        maxLength: 50,
                        placeholder: 'Enter last name',
                      })}
                    </div>
                  </div>
                  <div className="retail-grid four-column">
                    {input('Product Code', 'productCode', {
                      required: true,
                      options: withCurrentLookupValue(productOptions, form.productCode),
                      placeholder: productOptions.length ? 'Select loan product' : 'No loan products configured',
                      disabled: leadProductLoaded || leadProduct?.status === 'loading',
                      scrollable: true,
                      maxVisibleOptions: 6,
                    })}
                    {input('Product Description', 'productName', {
                      required: true,
                      maxLength: 50,
                      readOnly: leadProductLoaded,
                    })}
                    {input('Account Status', 'accountStatus', {
                      className: 'column-four',
                      options: getRetailLookupOptions('accountStatus'),
                      required: true,
                    })}
                  </div>
                  <div className="retail-grid four-column">
                    {input('Mode of Operation', 'modeOfOperation', {
                      options: getRetailLookupOptions('modeOfOperation'),
                      required: true,
                    })}
                    {input('Last Transaction Date', 'lastTransactionDate', { type: 'date', min: form.effectiveDate, max: todayDate })}
                    {input('DPD (Days Past Due)', 'dpd', {
                      value: calculateDaysPastDue(form.lastTransactionDate, todayDate),
                      readOnly: true,
                    })}
                  </div>
                </section>
              )}

              {/* Step 1: Related Party */}
              {currentStep === 1 && (
                <section className="retail-section-card">
                  <div className="retail-section-header with-action">
                    <div>
                      <h3 className="retail-section-title">Related Party Information</h3>
                    </div>
                    <button
                      type="button"
                      className="retail-btn-secondary add-btn"
                      disabled={readOnly}
                      onClick={() => {
                        const lastPartyIndex = form.relatedParties.length - 1;
                        const partyErrors = validateRelatedParty(
                          form.relatedParties[lastPartyIndex],
                          lastPartyIndex,
                          lookupOptions,
                        );
                        if (Object.keys(partyErrors).length > 0) {
                          setErrors((current) => ({
                            ...Object.fromEntries(
                              Object.entries(current).filter(
                                ([field]) => !field.startsWith('relatedParties.'),
                              ),
                            ),
                            ...partyErrors,
                          }));
                          return;
                        }
                        setForm((current) => ({
                          ...current,
                          relatedParties: [...current.relatedParties, blankRelatedParty()],
                        }));
                        setDirty(true);
                        setErrors((current) => Object.fromEntries(
                          Object.entries(current).filter(([field]) => !field.startsWith('relatedParties.')),
                        ));
                      }}
                    >
                      <Plus size={15} aria-hidden="true" /> Add Related Party
                    </button>
                  </div>
                  <div className="retail-table-wrap">
                    <table className="retail-data-table">
                      <thead>
                        <tr>
                          <th style={{ width: 44 }}>Sr.</th>
                          <th>Name Type</th>
                          <th>Relation</th>
                          <th>Customer No</th>
                          <th>Sal</th>
                          <th>First Name</th>
                          <th>Middle Name</th>
                          <th>Last Name</th>
                          <th style={{ width: 48 }} aria-label="Actions" />
                        </tr>
                      </thead>
                      <tbody>
                        {form.relatedParties.map((party, index) => (
                          <tr key={party.id || index}>
                            <td className="row-number">{index + 1}</td>
                            {[
                              ['nameType', getRetailLookupOptions('nameType', party.nameType), false],
                              ['relation', getRetailLookupOptions('relation', party.relation), false],
                              ['customerNo', null, false],
                              ['salutation', getRetailLookupOptions('title', party.salutation), false],
                              ['firstName', null, false],
                              ['middleName', null, false],
                              ['lastName', null, false],
                            ].map(([field, options, required]) => (
                              <td key={field} className="related-party-cell">
                                <div className="related-party-field">
                                  {options ? (
                                    <div className="table-select-wrapper">
                                      <select
                                        aria-label={`${field} for related party ${index + 1}`}
                                        value={party[field] || ''}
                                        onChange={(event) => updateRelatedParty(index, field, event.target.value)}
                                        onBlur={() => blurRelatedPartyField(index, field)}
                                        disabled={readOnly || lookupsLoading || !lookupOptions[field === 'salutation' ? 'title' : field]?.length}
                                        aria-required={required}
                                        aria-invalid={Boolean(errors[`relatedParties.${index}.${field}`])}
                                        aria-describedby={errors[`relatedParties.${index}.${field}`]
                                          ? `related-party-${index}-${field}-error`
                                          : undefined}
                                        className="table-select"
                                      >
                                        <option value="">
                                          {lookupCodes[field === 'salutation' ? 'title' : field]
                                            ? `Select ${lookupCodes[field === 'salutation' ? 'title' : field]}`
                                            : 'Select'}
                                        </option>
                                        {options.map((option) => (
                                          <option key={option.value} value={option.value}>{option.label}</option>
                                        ))}
                                      </select>
                                      <ChevronDown size={13} className="table-chevron" />
                                    </div>
                                  ) : (
                                    <input
                                      aria-label={`${field} for related party ${index + 1}`}
                                      value={party[field] || ''}
                                      aria-invalid={Boolean(errors[`relatedParties.${index}.${field}`])}
                                      aria-required={required}
                                      disabled={readOnly}
                                      onChange={(event) => updateRelatedParty(index, field, event.target.value)}
                                      onBlur={() => blurRelatedPartyField(index, field)}
                                      className="table-input"
                                      placeholder={field}
                                      maxLength={field === 'customerNo' ? 30 : 50}
                                      aria-describedby={errors[`relatedParties.${index}.${field}`]
                                        ? `related-party-${index}-${field}-error`
                                        : undefined}
                                    />
                                  )}
                                  {errors[`relatedParties.${index}.${field}`] && (
                                    <small
                                      className="retail-field-error-text"
                                      id={`related-party-${index}-${field}-error`}
                                      role="alert"
                                    >
                                      {errors[`relatedParties.${index}.${field}`]}
                                    </small>
                                  )}
                                </div>
                              </td>
                            ))}
                            <td>
                              <button
                                className="retail-icon-btn danger"
                                type="button"
                                disabled={readOnly}
                                onClick={() => {
                                  const remaining = form.relatedParties.filter((_, row) => row !== index);
                                  setForm({
                                    ...form,
                                    relatedParties: remaining.length ? remaining : [blankRelatedParty()],
                                  });
                                  setErrors((current) => Object.fromEntries(
                                    Object.entries(current).filter(([field]) => !field.startsWith('relatedParties.')),
                                  ));
                                  setDirty(true);
                                }}
                                aria-label={`Remove related party ${index + 1}`}
                                title={`Remove related party ${index + 1}`}
                              >
                                <Trash2 size={14} aria-hidden="true" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* Step 2: Loan Details */}
              {currentStep === 2 && (
                <section className="retail-section-card retail-compact-details">
                  <div className="retail-section-header">
                    <h3 className="retail-section-title">Loan Details & Terms</h3>
                  </div>
                  <div className="retail-grid four-column">
                    {input('Sanction Date', 'sanctionedDate', {
                      type: 'date',
                      min: form.effectiveDate,
                      required: true,
                      readOnly: sanctionDateFromApi,
                    })}
                    {input('Sanction Authority', 'sanctioningAuthority', { required: true, maxLength: 50, placeholder: 'e.g. Branch Manager', readOnly: sanctionLocked })}
                    {input('Loan Amount (₹)', 'loanAmount', { type: 'number', min: '0', step: '0.01', required: true, placeholder: '0.00', readOnly: sanctionLocked })}
                    {input('Tenure (months)', 'tenureMonths', { type: 'number', min: '1', max: '600', step: '1', required: true, placeholder: 'e.g. 36', readOnly: sanctionLocked })}
                  </div>
                  <div className="retail-grid four-column">
                    {input('Interest Rate %', 'interestRate', { type: 'number', min: '0', max: '100', step: '0.01', required: true, placeholder: 'e.g. 10.50', readOnly: rateFromMaster || sanctionLocked })}
                    {input('Offset Rate %', 'offsetRate', { type: 'number', min: '0', max: '100', step: '0.01', placeholder: 'e.g. 0.00', readOnly: sanctionLocked })}
                    {input('Total Interest Rate %', 'totalInterestRate', { type: 'number', min: '0', max: '100', step: '0.01', required: true, readOnly: true })}
                    {input('EMI', 'emiApplicable', { options: getRetailLookupOptions('emiApplicable'), required: true })}
                  </div>
                  {!readOnly && !sanctionLocked && describeApplicableRate(applicableRate) && (
                    <p
                      className={`retail-product-source${applicableRate.status === 'none' ? ' warning' : ''}`}
                      role={applicableRate.status === 'none' ? 'alert' : 'status'}
                    >
                      {describeApplicableRate(applicableRate)}
                    </p>
                  )}
                  <div className="retail-grid four-column">
                    {form.emiApplicable === 'No' ? (
                      <>
                        {input('Bullet Payment', 'bulletPayment', { required: true, readOnly: true })}
                        {input('Expiry Date', 'expiryDate', {
                          className: 'retail-readonly-date',
                          type: 'text',
                          value: formatDateText(form.expiryDate),
                          required: true,
                          readOnly: true,
                        })}
                      </>
                    ) : form.emiApplicable === 'Yes' && form.moratoriumApplicable !== 'Yes' ? (
                      <>
                        {input('EMI Fix Date', 'emiFixDate', { options: getRetailLookupOptions('emiFixDate'), required: true })}
                        {input('EMI Frequency', 'emiType', { options: getRetailLookupOptions('emiType'), required: true })}
                        {input('Moratorium', 'moratoriumApplicable', { options: getRetailLookupOptions('moratoriumApplicable'), required: true })}
                        {input('Installment Amount (₹)', 'instalmentAmount', { type: 'number', min: '0', step: '0.01', required: true, readOnly: true, placeholder: 'Calculated automatically' })}
                      </>
                    ) : form.emiApplicable === 'Yes' && form.moratoriumApplicable === 'Yes' ? (
                      <>
                        {input('EMI Fix Date', 'emiFixDate', { options: getRetailLookupOptions('emiFixDate'), required: true })}
                        {input('EMI Frequency', 'emiType', { options: getRetailLookupOptions('emiType'), required: true })}
                        {input('Moratorium', 'moratoriumApplicable', { options: getRetailLookupOptions('moratoriumApplicable'), required: true })}
                        {input('Moratorium Months', 'moratoriumMonths', {
                          type: 'number',
                          min: '1',
                          max: form.tenureMonths || '600',
                          step: '1',
                          required: true,
                          placeholder: 'e.g. 3',
                        })}
                      </>
                    ) : null}
                  </div>
                  {form.emiApplicable === 'Yes' && form.moratoriumApplicable === 'Yes' && (
                    <div className="retail-grid four-column">
                      {input('Moratorium From', 'moratoriumFrom', {
                        options: getRetailLookupOptions(
                          'moratoriumFrom',
                          getMoratoriumMonthInputValue(form.moratoriumFrom).slice(5, 7),
                        ),
                        value: getMoratoriumMonthInputValue(form.moratoriumFrom).slice(5, 7),
                        onChange: (value) => {
                          const currentMonth = getMoratoriumMonthInputValue(form.moratoriumFrom);
                          const fallbackMonth = getFutureMonthMinValue();
                          const year = (currentMonth || fallbackMonth).slice(0, 4);
                          updateField('moratoriumFrom', value ? `${year}-${value}` : '');
                        },
                        required: true,
                      })}
                      {input('Moratorium To', 'moratoriumEndDate', {
                        className: 'retail-readonly-date',
                        type: 'text',
                        value: formatMoratoriumMonthText(form.moratoriumEndDate),
                        readOnly: true,
                      })}
                      {input('Principal Moratorium', 'principalMoratorium', {
                        options: getRetailLookupOptions('principalMoratorium'),
                        required: true,
                      })}
                      {input('Interest Moratorium', 'interestMoratorium', {
                        options: getRetailLookupOptions('interestMoratorium'),
                        required: true,
                      })}
                    </div>
                  )}
                  {form.emiApplicable === 'Yes' && form.moratoriumApplicable !== 'Yes' && (
                    <div className="retail-grid four-column">
                      {input('Installment Start Date', 'instalmentStartDate', { className: 'retail-readonly-date', type: 'text', value: formatDateText(form.instalmentStartDate), required: true, readOnly: true })}
                      {input('Installment End Date', 'instalmentEndDate', { className: 'retail-readonly-date', type: 'text', value: formatDateText(form.instalmentEndDate), readOnly: true, required: true })}
                      {input('Expiry Date', 'expiryDate', {
                        className: 'retail-readonly-date',
                        type: 'text',
                        value: formatDateText(form.expiryDate),
                        required: true,
                        readOnly: true,
                      })}
                    </div>
                  )}
                  {form.emiApplicable === 'Yes' && form.moratoriumApplicable === 'Yes' && (
                    <div className="retail-grid four-column">
                      {input('Installment Amount (₹)', 'instalmentAmount', { type: 'number', min: '0', step: '0.01', required: true, readOnly: true, placeholder: 'Calculated automatically' })}
                      {input('Installment Start Date', 'instalmentStartDate', { className: 'retail-readonly-date', type: 'text', value: formatDateText(form.instalmentStartDate), required: true, readOnly: true })}
                      {input('Installment End Date', 'instalmentEndDate', { className: 'retail-readonly-date', type: 'text', value: formatDateText(form.instalmentEndDate), readOnly: true, required: true })}
                      {input('Expiry Date', 'expiryDate', {
                        className: 'retail-readonly-date',
                        type: 'text',
                        value: formatDateText(form.expiryDate),
                        required: true,
                        readOnly: true,
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* Step 3: Repayment Chart */}
              {currentStep === 3 && form.emiApplicable === 'Yes' && (
                <section className="retail-section-card">
                  <div className="retail-section-header">
                    <h3 className="retail-section-title">Repayment Chart</h3>
                  </div>
                  <div className="retail-table-wrap">
                    <table className="retail-data-table chart-table">
                      <thead>
                        <tr>
                          <th>Sr. No.</th>
                          <th>Month</th>
                          <th>Principal Amount (Rs.)</th>
                          <th>Installment Amount (Rs.)</th>
                          <th>Interest (Rs.)</th>
                          <th>Principal (Rs.)</th>
                          <th>Balance Amount (Rs.)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {repaymentRows.length ? visibleRepaymentRows.map((row, index) => {
                          const rowIndex = repaymentPageStart + index;
                          return (
                            <tr key={rowIndex}>
                              <td className="row-number">{rowIndex + 1}</td>
                              <td>{row.month}</td>
                              <td>{formatRupees(row.openingBalance)}</td>
                              <td>{formatRupees(row.instalment)}</td>
                              <td>{formatRupees(row.interest)}</td>
                              <td>{formatRupees(row.principal)}</td>
                              <td><strong>{formatRupees(row.balance)}</strong></td>
                            </tr>
                          );
                        }) : (
                          <tr>
                            <td colSpan="7" className="table-empty-cell">
                              Enter a valid loan amount and tenure above to generate the repayment schedule.
                            </td>
                          </tr>
                        )}
                        {repaymentRows.length > 0 && Array.from(
                          { length: REPAYMENT_PAGE_SIZE - visibleRepaymentRows.length },
                          (_, index) => (
                            <tr key={`placeholder-${index}`} aria-hidden="true">
                              <td>&nbsp;</td>
                              <td>&nbsp;</td>
                              <td>&nbsp;</td>
                              <td>&nbsp;</td>
                              <td>&nbsp;</td>
                              <td>&nbsp;</td>
                              <td>&nbsp;</td>
                            </tr>
                          ),
                        )}
                      </tbody>
                    </table>
                  </div>
                  {repaymentRows.length > 0 && (
                    <p className="retail-section-subtitle">
                      Total interest (including capitalized moratorium interest): {formatRupees(totalScheduledInterest)}
                    </p>
                  )}
                  {repaymentPageCount > 1 && (
                    <nav className="retail-repayment-pagination" aria-label="Repayment schedule pages">
                      <span aria-live="polite">
                        Showing {repaymentPageStart + 1}-
                        {Math.min(repaymentPageStart + REPAYMENT_PAGE_SIZE, repaymentRows.length)}
                        {' '}of {repaymentRows.length}
                      </span>
                      <div className="retail-repayment-pagination-controls">
                        <button
                          type="button"
                          className="retail-btn-secondary"
                          onClick={() => setRepaymentPage((page) => Math.max(0, page - 1))}
                          disabled={repaymentPageIndex === 0}
                        >
                          Previous
                        </button>
                        <button
                          type="button"
                          className="retail-btn-secondary"
                          onClick={() => setRepaymentPage((page) => Math.min(repaymentPageCount - 1, page + 1))}
                          disabled={repaymentPageIndex >= repaymentPageCount - 1}
                        >
                          Next
                        </button>
                      </div>
                    </nav>
                  )}
                </section>
              )}

              {/* Step 4: Basic Details */}
              {currentStep === 4 && (
                <section className="retail-section-card retail-compact-details">
                  <div className="retail-section-header">
                    <h3 className="retail-section-title">Basic Details</h3>
                  </div>
                  <div className="retail-grid four-column">
                    {input('Purpose Code', 'purposeCode', { options: getRetailLookupOptions('purposeCode'), required: true })}
                    {input('Priority Sector', 'prioritySector', { options: getRetailLookupOptions('prioritySector'), required: true })}
                    {input('Priority Code', 'prioritySectorCode', {
                      className: 'column-four',
                      options: getRetailLookupOptions('prioritySectorCode'),
                      required: form.prioritySector === 'Yes',
                      disabled: form.prioritySector !== 'Yes',
                    })}
                  </div>
                  <div className="retail-grid four-column">
                    {input('Industry Type', 'industryType', { options: getRetailLookupOptions('industryType'), required: true })}
                    {input('Industry Sub Type', 'industrySubType', { options: getRetailLookupOptions('industrySubType'), required: true })}
                    {input('Physically Challenged', 'physicallyChallenged', { options: getRetailLookupOptions('physicallyChallenged'), required: true })}
                    {input('Term Code', 'termCode', { options: getRetailLookupOptions('termCode'), required: true })}
                  </div>
                </section>
              )}

              {/* Step 5: Security Details */}
              {currentStep === 5 && (
                <section className="retail-section-card retail-form-rows">
                  <div className="retail-grid three-equal-spread">
                    {input('Security ID', 'securityId', { maxLength: 30, placeholder: 'e.g. SEC-101' })}
                    {input('Security Type', 'securityType', {
                      options: getRetailLookupOptions('securityType'),
                      required: true,
                    })}
                    {input('Effective Date', 'securityEffectiveDate', { type: 'date', min: form.effectiveDate })}
                  </div>
                  <div className="retail-grid three-equal-spread">
                    {input('Asset Type', 'assetType', {
                      options: getRetailLookupOptions('assetType'),
                    })}
                    {input('Security Amount (₹)', 'securityAmount', { type: 'number', min: '0', step: '0.01', placeholder: '0.00' })}
                    {input('Margin %', 'marginPercent', { type: 'number', min: '0', max: '100', step: '0.01', placeholder: 'e.g. 20' })}
                  </div>
                  <div className="retail-grid security-address-row">
                    {input('Address', 'assetAddress', { maxLength: 125, placeholder: 'Address line 1' })}
                    {input('Address Line 2', 'assetAddressLine2', { maxLength: 125, placeholder: 'Address line 2' })}
                  </div>
                  <div className="retail-grid three-equal-spread">
                    {input('City', 'city', { placeholder: 'Enter city' })}
                    {input('State', 'state', {
                      options: withCurrentLookupValue(INDIAN_STATE_OPTIONS, form.state),
                    })}
                    {input('Pincode', 'pincode', { inputMode: 'numeric', maxLength: 6, placeholder: '6-digit PIN' })}
                  </div>
                  <div className="retail-grid three-equal-spread">
                    {input('Valuation Amount (₹)', 'valuationAmount', { type: 'number', min: '0', step: '0.01', placeholder: '0.00' })}
                    {input('Valuer Name', 'valuerName', { maxLength: 50, placeholder: 'Certified Valuer Name' })}
                    {input('Valuation Done On', 'valuationDate', { type: 'date', min: form.securityEffectiveDate })}
                  </div>
                  <div className="retail-grid three-equal-spread">
                    {input('Inspection By', 'inspectionBy', { maxLength: 50, placeholder: 'Inspector Name or Agency' })}
                    {input('Inspection Done On', 'inspectionDate', { type: 'date', min: form.securityEffectiveDate })}
                    <div className="retail-field">
                      <label className="retail-field-label">
                        Inspection Report
                      </label>
                      <label className="retail-file-picker">
                        <Upload size={16} aria-hidden="true" />
                        <span>{form.inspectionReportName || 'Click to select report document (.pdf, .jpg, .png)'}</span>
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png"
                          className="retail-hidden-file-input"
                          disabled={readOnly}
                          onChange={(event) => updateField('inspectionReportName', event.target.files?.[0]?.name || '')}
                        />
                      </label>
                      {errors.inspectionReportName && (
                        <span className="retail-field-error-text" role="alert">Enter valid Inspection Report.</span>
                      )}
                    </div>
                  </div>
                </section>
              )}

              {/* Step 6: Insurance Details */}
              {currentStep === 6 && (
                <section className="retail-section-card retail-form-rows">
                  <div className="retail-section-header">
                    <h3 className="retail-section-title">Insurance Policy & Coverage</h3>
                  </div>
                  <div className="retail-grid four-column">
                    {input('Policy Type', 'policyType', { options: getRetailLookupOptions('policyType') })}
                    {input('Premium Frequency', 'premiumFrequency', { options: getRetailLookupOptions('premiumFrequency') })}
                    {input('Policy Status', 'policyStatus', { options: getRetailLookupOptions('policyStatus') })}
                    {input('Auto Renew', 'autoRenew', { options: getRetailLookupOptions('autoRenew') })}
                  </div>
                  <div className="retail-grid four-column">
                    {input('Security Value (₹)', 'securityValue', { type: 'number', min: '0', step: '0.01', readOnly: true })}
                    {input('Premium Amount (₹)', 'premiumAmount', { type: 'number', min: '0', step: '0.01', placeholder: '0.00' })}
                    {input('Policy Number', 'policyNumber', { maxLength: 30, placeholder: 'Policy number' })}
                    {input('Sum Assured (₹)', 'sumAssured', { type: 'number', min: '0', step: '0.01', placeholder: '0.00' })}
                  </div>
                  <div className="retail-grid four-column">
                    {input('Insurance Company', 'insuranceCompany', {
                      className: 'span-two',
                      maxLength: 50,
                      placeholder: 'Insurer name',
                    })}
                    {input('Insurance Issue Date', 'insuranceIssueDate', { type: 'date' })}
                    {input('Insurance Expiry Date', 'insuranceExpiryDate', { type: 'date' })}
                  </div>
                </section>
              )}

              {/* Step 7: Disbursement */}
              {currentStep === 7 && (
                <section className="retail-section-card retail-form-rows">
                  <div className="retail-section-header">
                    <h3 className="retail-section-title">Disbursement Account & Mode</h3>
                  </div>
                  <div className="retail-grid four-column">
                    {input('Payment Mode', 'disbursementMode', {
                      options: getRetailLookupOptions('disbursementMode'),
                      required: true,
                      onChange: updateDisbursementField,
                      onBlur: () => blurDisbursementField('disbursementMode'),
                    })}
                  </div>
                  <div className="retail-section-header beneficiary-details-heading">
                    <h3 className="retail-section-title">Beneficiary Details</h3>
                  </div>
                  <div className="retail-grid four-column">
                    {input('Account No', 'disbursementAccountNumber', {
                      placeholder: 'Bank account number',
                      inputMode: 'numeric',
                      maxLength: 18,
                      required: true,
                      onChange: updateDisbursementField,
                      onBlur: () => blurDisbursementField('disbursementAccountNumber'),
                    })}
                    {input('IFSC Code', 'ifscCode', {
                      placeholder: '11-character IFSC',
                      maxLength: 11,
                      required: true,
                      onChange: updateDisbursementField,
                      onBlur: () => blurDisbursementField('ifscCode'),
                    })}
                    {input('Bank Name', 'bankName', {
                      placeholder: 'Bank name',
                      maxLength: 50,
                      required: true,
                      onChange: updateDisbursementField,
                      onBlur: () => blurDisbursementField('bankName'),
                    })}
                    {input('Account Name', 'beneficiaryAccountName', {
                      placeholder: 'Beneficiary account name',
                      maxLength: 50,
                      required: true,
                      onChange: updateDisbursementField,
                      onBlur: () => blurDisbursementField('beneficiaryAccountName'),
                    })}
                    {input('Mobile No', 'beneficiaryMobileNumber', {
                      inputMode: 'numeric',
                      placeholder: '10-digit mobile number',
                      maxLength: 10,
                      required: true,
                      onChange: updateDisbursementField,
                      onBlur: () => blurDisbursementField('beneficiaryMobileNumber'),
                    })}
                    {input('Amount (Rs.)', 'disbursementAmount', {
                      type: 'number',
                      min: '0',
                      step: '0.01',
                      placeholder: '0.00',
                      required: true,
                      onChange: updateDisbursementField,
                      onBlur: () => blurDisbursementField('disbursementAmount'),
                    })}
                    {input('Remarks', 'remarks', { maxLength: 250, placeholder: 'Remarks' })}
                  </div>
                </section>
              )}

              {/* Bottom Navigation */}
              <div className="retail-form-actions">
                <div className="retail-actions-group">
                  {(!readOnly || currentStep === 0) && (
                    <button type="button" className="retail-btn-secondary" onClick={cancel}>
                      {readOnly ? 'Back' : 'Cancel'}
                    </button>
                  )}
                  {currentStepPosition > 0 && (
                    <button
                      type="button"
                      className="retail-btn-secondary"
                      onClick={() => setCurrentStep(visibleStepIndices[currentStepPosition - 1])}
                    >
                      <ChevronLeft size={16} aria-hidden="true" /> Previous
                    </button>
                  )}
                </div>

                <div className="retail-actions-group">
                  {!readOnly && currentStep === 5 && (
                    <button type="button" className="retail-btn-secondary" onClick={clearStep}>
                      Clear
                    </button>
                  )}
                  {currentStepPosition < visibleStepIndices.length - 1 ? (
                    <button
                      key="retail-next-step"
                      type="button"
                      className="retail-btn-primary"
                      onClick={() => navigateToStep(visibleStepIndices[currentStepPosition + 1])}
                    >
                      Next <ChevronRight size={16} aria-hidden="true" />
                    </button>
                  ) : !readOnly ? (
                    <button
                      key="retail-submit-form"
                      type="submit"
                      className="retail-btn-primary"
                      disabled={isSubmitting || readOnly}
                    >
                      {isSubmitting ? 'Saving...' : isEditMode ? 'Save Changes' : 'Submit'}
                    </button>
                  ) : null}
                </div>
              </div>
            </form>

            {customerPickerOpen && (
              <div
                className="customer-picker-overlay"
                onMouseDown={() => setCustomerPickerOpen(false)}
              >
                <section
                  className="customer-picker-modal"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="customer-picker-title"
                  onMouseDown={(event) => event.stopPropagation()}
                >
                  <header className="customer-picker-header">
                    <div>
                      <h2 id="customer-picker-title">Select Customer</h2>
                      <p>Choose a customer linked to a sanctioned lead.</p>
                    </div>
                    <button
                      type="button"
                      className="customer-picker-close"
                      aria-label="Close customer search"
                      onClick={() => setCustomerPickerOpen(false)}
                    >
                      <X size={18} aria-hidden="true" />
                    </button>
                  </header>

                  <label className="customer-picker-search">
                    <Search size={17} aria-hidden="true" />
                    <input
                      type="search"
                      autoFocus
                      aria-label="Search customers by ID or name"
                      value={customerPickerSearch}
                      onChange={(event) => setCustomerPickerSearch(event.target.value)}
                      placeholder="Search customer ID or name"
                    />
                  </label>

                  {customerPickerError && (
                    <div className="customer-picker-message error" role="alert">
                      {customerPickerError}
                    </div>
                  )}
                  {customerSelectionLoading && (
                    <div className="customer-picker-message" role="status">
                      Loading selected customer details...
                    </div>
                  )}
                  {customerPickerLoading ? (
                    <div className="customer-picker-message" role="status">Loading customers...</div>
                  ) : !customerPickerError && filteredCustomerPickerCustomers.length === 0 ? (
                    <div className="customer-picker-message" role="status">
                      {customerPickerSearch.trim()
                        ? 'No customers match your search.'
                        : 'No customers linked to a sanctioned lead are available.'}
                    </div>
                  ) : !customerPickerError && (
                    <div className="customer-picker-results">
                      <table>
                        <thead>
                          <tr>
                            <th scope="col">Customer ID</th>
                            <th scope="col">Customer Name</th>
                            <th scope="col">Product</th>
                            <th scope="col">Sanctioned Amount</th>
                            <th scope="col">Select</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredCustomerPickerCustomers.map((customer, index) => {
                            const customerCode = getCustomerPickerCode(customer);
                            return (
                              <tr key={`${customerCode || 'customer'}-${index}`}>
                                <td>{customerCode || '—'}</td>
                                <td>{getCustomerPickerName(customer)}</td>
                                <td>{customer.productName || customer.sanction?.productName || '—'}</td>
                                <td>
                                  {customer.sanctionedAmount != null
                                    ? `₹${Number(customer.sanctionedAmount).toLocaleString('en-IN')}`
                                    : customer.sanction?.sanctionedAmount != null
                                      ? `₹${Number(customer.sanction.sanctionedAmount).toLocaleString('en-IN')}`
                                      : '—'}
                                </td>
                                <td className="customer-picker-action">
                                  <button
                                    type="button"
                                    className="customer-picker-select"
                                    disabled={!customerCode || customerSelectionLoading}
                                    onClick={() => selectPickerCustomer(customer)}
                                  >
                                    {customerSelectionLoading ? 'Loading...' : 'Select'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            )}

            {sanctionPromptCustomer && (
              <div
                className="customer-picker-overlay"
                onMouseDown={() => setSanctionPromptCustomer(null)}
              >
                <section
                  className="customer-picker-modal sanction-prompt-modal"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="sanction-prompt-title"
                  onMouseDown={(event) => event.stopPropagation()}
                >
                  <header className="customer-picker-header">
                    <div>
                      <h2 id="sanction-prompt-title">Customer Not Sanctioned</h2>
                      <p>
                        {sanctionPromptCustomer.customerName
                          ? `${sanctionPromptCustomer.customerName} (${sanctionPromptCustomer.customerCode})`
                          : sanctionPromptCustomer.customerCode}
                        {' '}has no current sanction.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="customer-picker-close"
                      aria-label="Close sanction prompt"
                      onClick={() => setSanctionPromptCustomer(null)}
                    >
                      <X size={18} aria-hidden="true" />
                    </button>
                  </header>
                  <div className="sanction-prompt-body">
                    <p>Sanction this customer before applying for a loan.</p>
                    <div className="sanction-prompt-actions">
                      <button
                        type="button"
                        className="customer-picker-select"
                        onClick={() => {
                          router.push(`/sanction?customer=${encodeURIComponent(sanctionPromptCustomer.customerCode)}`);
                          setSanctionPromptCustomer(null);
                        }}
                      >
                        Go to Sanction Page
                      </button>
                      <button
                        type="button"
                        className="sanction-prompt-close"
                        onClick={() => setSanctionPromptCustomer(null)}
                      >
                        Close
                      </button>
                    </div>
                  </div>
                </section>
              </div>
            )}
          </div>
        </Card>
      </div>

      <style jsx>{`
        .retail-form-page {
          min-width: 0;
          margin-top: -15px;
          color: #243039;
        }

        .retail-page-heading {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          margin-bottom: 16px;
        }

        :global(.retail-page-title) {
          flex: 1;
          min-width: 0;
          margin: 0;
        }

        :global(.retail-page-title h1) {
          margin: 0;
          font-size: 23px;
          letter-spacing: -0.5px;
        }

        :global(.retail-page-title p) {
          display: none;
        }

        :global(.loan-form-back) {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex: 0 0 auto;
          gap: 5px;
          min-height: 32px;
          padding: 0 10px;
          border: 1px solid #368262;
          border-radius: 8px;
          background: #368262;
          color: #fff;
          font: inherit;
          font-size: 12px;
          font-weight: 650;
          cursor: pointer;
          transition: border-color .15s ease, background .15s ease;
        }

        :global(.loan-form-back:hover) {
          border-color: #2d6e52;
          background: #2d6e52;
        }

        :global(.loan-dashboard-back) {
          width: 40px;
          height: 40px;
          border: 1px solid #dfe8e8;
          border-radius: 8px;
          background: #fff;
          color: #4a6369;
          display: grid;
          place-items: center;
          transition: border-color .15s ease, background .15s ease;
        }

        :global(.loan-dashboard-back:hover) {
          border-color: #b8d4cf;
          background: #f4faf9;
          color: #177e7a;
        }

        :global(.loan-application-card) {
          padding: 24px;
          border: 1px solid #dfe9eb;
          border-radius: 12px;
          background: #fff;
          box-shadow: 0 4px 20px rgba(18, 42, 54, 0.04);
        }

        .retail-form-container {
          display: flex;
          flex-direction: column;
          gap: 16px;
          min-height: 0;
        }

        /* 1. Step Navigation: Horizontal Stepper */
        .retail-stepper {
          display: flex;
          flex-direction: row;
          align-items: center;
          gap: 10px;
          width: 100%;
          min-width: 0;
          overflow-x: auto;
          overflow-y: hidden;
          padding: 2px 2px 16px;
          border-bottom: 0;
          scrollbar-width: thin;
          -webkit-overflow-scrolling: touch;
        }

        .retail-step-item {
          display: inline-flex;
          flex: 0 0 auto;
          align-items: center;
          gap: 7px;
          padding: 7px 12px;
          border: 1px solid #d5e5dc;
          border-radius: 8px;
          background: #fff;
          color: #245c47;
          font-family: inherit;
          font-size: 11px;
          font-weight: 600;
          white-space: nowrap;
          cursor: pointer;
          transition: background .15s ease, color .15s ease, border-color .15s ease;
        }

        .retail-step-item:hover {
          border-color: #c8e5d2;
          background: #e7f5ec;
          color: #245c47;
        }

        .retail-step-item.active {
          border-color: #c8e5d2;
          color: #245c47;
          background: #e7f5ec;
        }

        .retail-step-item.complete {
          color: #247b67;
        }

        .retail-step-circle {
          display: grid;
          width: 24px;
          height: 24px;
          flex: 0 0 24px;
          place-items: center;
          border: 1px solid #d7e2e3;
          border: 0;
          border-radius: 7px;
          background: #368262;
          color: #fff;
          font-size: 11px;
          font-weight: 700;
          transition: all .15s ease;
        }

        .retail-step-item.active .retail-step-circle {
          border: 0;
          background: #368262;
          color: #fff;
        }

        .retail-step-item.complete .retail-step-circle {
          border: 0;
          background: #368262;
          color: #fff;
        }

        .retail-step-title {
          line-height: 1.2;
        }

        /* 2. Form Panel */
        .retail-form-panel {
          min-width: 0;
          display: flex;
          flex-direction: column;
        }

        /* Alerts */
        .retail-alert {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 20px;
          padding: 12px 16px;
          border-radius: 8px;
          font-size: 13px;
          line-height: 1.4;
        }

        .retail-alert.success {
          border: 1px solid #bfe0d0 !important;
          background: #f0faf5 !important;
          color: #246e53 !important;
        }

        .retail-alert.success :global(svg) {
          color: #246e53 !important;
        }

        .retail-product-source {
          margin: -6px 0 12px;
          color: #08644f;
          font-size: 12px;
        }

        .retail-product-source.warning {
          color: #b54708;
        }

                .retail-alert.error {
          border: 1px solid #f3d4d4 !important;
          background: #fff5f5 !important;
          color: #b42318 !important;
        }

        .retail-alert.error :global(svg) {
          color: #b42318 !important;
        }

        /* 3. Section Cards */
        .retail-sections-stack {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .retail-section-card {
          border: 1px solid #dfe9eb;
          border-radius: 10px;
          background: #fff;
          padding: 20px 22px 18px;
          box-shadow: 0 1px 4px rgba(18, 42, 54, 0.02);
        }

        .retail-section-header {
          margin-bottom: 18px;
          padding-bottom: 10px;
          border-bottom: 1px solid #f0f4f5;
        }

        .retail-section-header.beneficiary-details-heading .retail-section-title {
          text-align: center;
        }

        .retail-section-header.with-action {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
        }

        .retail-section-title {
          margin: 0;
          color: #1d3b48;
          font-size: 14px;
          font-weight: 700;
          letter-spacing: -0.01em;
        }

        .retail-section-subtitle {
          margin: 4px 0 0;
          color: #708087;
          font-size: 12px;
        }

        /* 4. Grids */
        .retail-grid {
          display: grid;
          gap: 16px 20px;
        }

        .retail-grid.two-column {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          max-width: 920px;
        }

        .retail-grid.three-column {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }

        .retail-grid.three-equal-spread {
          grid-template-columns: repeat(3, minmax(0, calc(25% - 15px)));
          justify-content: space-between;
        }

        .retail-grid.four-column {
          grid-template-columns: repeat(4, minmax(0, 1fr));
        }

        .retail-grid.borrower-details-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .customer-id-search-pair {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 40px;
          align-items: start;
          gap: 10px;
          min-width: 0;
        }

        .customer-id-input-wrap {
          position: relative;
          min-width: 0;
        }

        :global(.customer-id-clear-field .retail-input-control) {
          padding-right: 38px;
        }

        :global(.customer-id-picker-field .retail-input-control) {
          cursor: pointer;
        }

        .borrower-customer-id-row,
        .borrower-name-fields-row {
          grid-column: 1 / -1;
        }

        .borrower-customer-id-row {
          max-width: 380px;
        }

        .borrower-name-fields-row {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px 20px;
          min-width: 0;
        }

        .customer-picker-trigger {
          display: grid;
          place-items: center;
          width: 40px;
          height: 40px;
          margin-top: 21px;
          border: 1px solid #177e7a;
          border-radius: 7px;
          background: #177e7a;
          color: #fff;
          cursor: pointer;
          transition: background .15s ease, border-color .15s ease;
        }

        .customer-id-clear-trigger {
          position: absolute;
          top: 41px;
          right: 8px;
          display: grid;
          place-items: center;
          width: 26px;
          height: 26px;
          padding: 0;
          border: 0;
          border-radius: 5px;
          background: transparent;
          color: #547076;
          cursor: pointer;
          transform: translateY(-50%);
          transition: background .15s ease, color .15s ease;
        }

        .customer-id-clear-trigger:hover:not(:disabled) {
          background: #eaf5f3;
          color: #147c75;
        }

        .customer-picker-trigger:hover:not(:disabled) {
          border-color: #126a67;
          background: #126a67;
        }

        .customer-picker-trigger:disabled {
          cursor: not-allowed;
          opacity: .55;
        }

        .customer-picker-trigger:focus-visible,
        .customer-id-clear-trigger:focus-visible,
        .customer-picker-close:focus-visible,
        .customer-picker-select:focus-visible {
          outline: 3px solid rgba(23, 126, 122, 0.3);
          outline-offset: 2px;
        }

        .customer-picker-overlay {
          position: fixed;
          inset: 0;
          z-index: 3000;
          display: grid;
          place-items: center;
          padding: 20px;
          background: rgba(15, 35, 45, .5);
        }

        .customer-picker-modal {
          display: flex;
          flex-direction: column;
          width: min(680px, 100%);
          max-height: min(760px, calc(100vh - 40px));
          overflow: hidden;
          border: 1px solid #dce6e8;
          border-radius: 12px;
          background: #fff;
          box-shadow: 0 20px 60px rgba(15, 35, 45, .24);
        }

        .sanction-prompt-modal {
          width: min(480px, 100%);
          max-height: none;
        }

        .sanction-prompt-body {
          padding: 0 22px 22px;
          color: #4a626b;
          font-size: 14px;
        }

        .sanction-prompt-body p {
          margin: 0 0 20px;
        }

        .sanction-prompt-actions {
          display: flex;
          flex-wrap: wrap;
          justify-content: flex-end;
          gap: 10px;
        }

        .sanction-prompt-close {
          min-height: 38px;
          padding: 0 16px;
          border: 1px solid #d7e2e5;
          border-radius: 7px;
          background: #fff;
          color: #4a626b;
          font: inherit;
          font-weight: 600;
          cursor: pointer;
        }

        .sanction-prompt-close:hover {
          background: #f3f7f8;
        }

        .customer-picker-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
          padding: 20px 22px 14px;
        }

        .customer-picker-header h2 {
          margin: 0;
          color: #1d3b48;
          font-size: 18px;
          font-weight: 700;
        }

        .customer-picker-header p {
          margin: 5px 0 0;
          color: #708087;
          font-size: 13px;
        }

        .customer-picker-close {
          display: grid;
          flex: 0 0 34px;
          place-items: center;
          width: 34px;
          height: 34px;
          border: 1px solid #d7e2e5;
          border-radius: 7px;
          background: #fff;
          color: #4a626b;
          cursor: pointer;
        }

        .customer-picker-close:hover {
          background: #f3f7f8;
        }

        .customer-picker-search {
          display: flex;
          align-items: center;
          gap: 9px;
          margin: 0 22px 14px;
          padding: 0 12px;
          border: 1px solid #d7e2e5;
          border-radius: 7px;
          color: #708087;
        }

        .customer-picker-search:focus-within {
          border-color: #177e7a;
          box-shadow: 0 0 0 3px rgba(23, 126, 122, .12);
        }

        .customer-picker-search input {
          width: 100%;
          min-width: 0;
          height: 42px;
          border: 0;
          outline: 0;
          color: #1b3541;
          font: inherit;
          font-size: 13px;
        }

        .customer-picker-message {
          padding: 24px 22px;
          color: #708087;
          font-size: 13px;
          text-align: center;
        }

        .customer-picker-message.error {
          color: #a53d3d;
          text-align: left;
        }

        .customer-picker-results {
          min-height: 0;
          margin: 0 22px 20px;
          overflow-x: hidden;
          overflow-y: auto;
          border: 1px solid #dce6e8;
          border-radius: 8px;
        }

        .customer-picker-results table {
          width: 100%;
          min-width: 0;
          table-layout: fixed;
          border-collapse: collapse;
          text-align: left;
        }

        .customer-picker-results th,
        .customer-picker-results td {
          box-sizing: border-box;
          width: 33.333%;
          padding: 11px 16px;
          border-bottom: 1px solid #edf1f3;
          color: #334d57;
          font-size: 13px;
          overflow-wrap: anywhere;
        }

        .customer-picker-results th {
          position: sticky;
          top: 0;
          background: #f7fafb;
          color: #526a73;
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
        }

        .customer-picker-results th:last-child,
        .customer-picker-results td:last-child {
          padding-right: 8px;
          padding-left: 8px;
          text-align: center;
        }

        .customer-picker-results td:first-child {
          color: #1d3b48;
          font-weight: 650;
        }

        .customer-picker-action {
          text-align: center;
        }

        .customer-picker-select {
          display: flex;
          box-sizing: border-box;
          align-items: center;
          justify-content: center;
          width: 100%;
          max-width: 76px;
          margin: 0 auto;
          min-height: 30px;
          padding: 0 8px;
          border: 1px solid #177e7a;
          border-radius: 6px;
          background: #fff;
          color: #177e7a;
          font: inherit;
          font-size: 12px;
          font-weight: 650;
          white-space: nowrap;
          cursor: pointer;
        }

        .customer-picker-select:hover:not(:disabled) {
          background: #eaf5f3;
        }

        .customer-picker-select:disabled {
          cursor: not-allowed;
          opacity: .5;
        }

        .retail-grid.full-width-grid {
          grid-template-columns: minmax(0, 1fr);
        }

        .retail-grid.borrower-grid {
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 14px;
        }

        .retail-compact-details > .retail-grid + .retail-grid {
          margin-top: 16px;
        }

        .retail-form-rows > .retail-grid + .retail-grid {
          margin-top: 16px;
        }

        .span-full {
          grid-column: 1 / -1;
        }

        .retail-grid.four-column > .span-two {
          grid-column: span 2;
        }

        .retail-grid.four-column > .column-four {
          grid-column: 4;
        }

        /* 5. Field Controls */
        :global(.retail-field) {
          display: flex;
          flex-direction: column;
          gap: 7px;
          min-width: 0;
        }

        :global(.retail-field-label) {
          display: flex;
          align-items: center;
          gap: 4px;
          color: #304b59;
          font-size: 11px;
          font-weight: 600;
          line-height: 1.3;
          text-align: left;
        }

        :global(.borrower-title-field .retail-field-label) {
          font-size: 10px;
        }

        :global(.retail-required) {
          color: #c74444;
          font-weight: 700;
        }

        :global(.retail-input-control),
        :global(.retail-select-control) {
          box-sizing: border-box;
          width: 100%;
          min-width: 0;
          height: 40px;
          padding: 0 10px;
          border: 1px solid #d7e2e5;
          border-radius: 8px;
          background: #fff;
          color: #1b3541;
          font-family: inherit;
          font-size: 12px;
          outline: none;
          transition: border-color .15s ease, box-shadow .15s ease, background .15s ease;
        }

        .retail-compact-details :global(.retail-input-control),
        .retail-compact-details :global(.retail-select-control) {
          height: 40px;
          padding: 0 10px;
          border-color: #c6dacf;
          background: #fff;
        }

        :global(.retail-field .lead-calendar-picker .lead-date-picker-trigger) {
          box-sizing: border-box;
          height: 40px;
          min-height: 40px;
          font-family: inherit;
          font-size: 12px;
        }

        :global(.retail-readonly-date .retail-input-control:read-only) {
          background: #fff;
          color: #1b3541;
          cursor: default;
        }

        .retail-compact-details :global(.retail-field .lead-calendar-picker .lead-date-picker-trigger) {
          border-color: #c6dacf;
          background: #fff;
        }

        :global(.retail-input-control:focus),
        :global(.retail-select-control:focus) {
          border-color: #177e7a;
          background: #fff;
          box-shadow: 0 0 0 3px rgba(23, 126, 122, 0.12);
        }

        .retail-compact-details :global(.retail-input-control:focus),
        .retail-compact-details :global(.retail-select-control:focus) {
          border-color: #368262;
          box-shadow: none;
        }

        .retail-compact-details :global(.retail-field .lead-calendar-picker .lead-date-picker-trigger:focus) {
          border-color: #368262;
          box-shadow: none;
        }

        :global(.retail-field.has-value .retail-input-control),
        :global(.retail-field.has-value .retail-select-control),
        :global(.retail-field.has-value .lead-calendar-picker .lead-date-picker-trigger) {
          border-color: #a8d7b7;
          background: #eff8f2;
        }

        :global(.retail-input-control::placeholder) {
          color: #8c9ea6;
        }

        :global(.retail-field.has-error .retail-input-control),
        :global(.retail-field.has-error .retail-select-control) {
          border-color: #dc2626;
          background: #fffafb;
        }

        :global(.retail-field.has-error .retail-input-control:focus),
        :global(.retail-field.has-error .retail-select-control:focus) {
          border-color: #dc2626;
          box-shadow: 0 0 0 3px rgba(220, 38, 38, 0.12);
        }

        :global(.retail-select-wrapper) {
          position: relative;
          display: flex;
          align-items: center;
          width: 100%;
        }

        :global(.retail-select-control) {
          appearance: none;
          padding-right: 34px;
          cursor: pointer;
        }

        :global(.retail-select-chevron) {
          position: absolute;
          right: 12px;
          display: grid;
          place-items: center;
          color: #60747a;
          pointer-events: none;
        }

        :global(.retail-scrollable-select-trigger) {
          display: flex;
          align-items: center;
          justify-content: space-between;
          text-align: left;
        }

        :global(.retail-scrollable-select-menu) {
          position: absolute;
          top: calc(100% + 6px);
          left: 0;
          z-index: 20;
          box-sizing: border-box;
          width: 100%;
          overflow-y: auto;
          padding: 4px;
          border: 1px solid #c8d8dc;
          border-radius: 8px;
          background: #fff;
          box-shadow: 0 8px 24px rgba(27, 53, 65, 0.16);
          scrollbar-width: thin;
        }

        :global(.retail-scrollable-select-option) {
          display: block;
          width: 100%;
          height: 36px;
          padding: 0 10px;
          border: 0;
          border-radius: 5px;
          background: #fff;
          color: #1b3541;
          font: inherit;
          font-size: 12px;
          text-align: left;
          cursor: pointer;
        }

        :global(.retail-scrollable-select-option:hover),
        :global(.retail-scrollable-select-option[aria-selected="true"]) {
          background: #eff8f2;
          color: #177e7a;
        }

        :global(.retail-field-error-text) {
          display: block;
          color: #b42318;
          font-size: 11px;
          font-weight: 500;
          line-height: 1.35;
          margin-top: 2px;
        }

        /* File Upload Picker */
        .retail-file-picker {
          display: flex;
          align-items: center;
          gap: 10px;
          min-height: 40px;
          padding: 0 14px;
          border: 1px dashed #c0d3d8;
          border-radius: 8px;
          background: #f8fbfc;
          color: #35535d;
          font-size: 13px;
          cursor: pointer;
          transition: border-color .15s ease, background .15s ease;
        }

        .retail-file-picker:hover {
          border-color: #177e7a;
          background: #f2f8f7;
          color: #177e7a;
        }

        .retail-hidden-file-input {
          display: none;
        }

        /* 6. Tables (Related Party & Repayment Chart) */
        .retail-table-wrap {
          width: 100%;
          overflow-x: auto;
          border: 1px solid #dfe8eb;
          border-radius: 8px;
          background: #fff;
        }

        .retail-data-table {
          width: 100%;
          min-width: 860px;
          border-collapse: collapse;
          font-size: 12px;
          color: #2e4652;
          text-align: left;
        }

        .retail-data-table th {
          background: #f4f8f9;
          color: #435e67;
          font-weight: 700;
          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: .04em;
          padding: 10px 12px;
          border-bottom: 1px solid #dfe8eb;
          white-space: nowrap;
        }

        .retail-data-table td {
          padding: 8px 10px;
          border-bottom: 1px solid #edf2f3;
          vertical-align: middle;
        }

        .retail-data-table.chart-table th,
        .retail-data-table.chart-table td {
          text-align: center;
        }

        .retail-data-table tbody tr:last-child td {
          border-bottom: none;
        }

        .retail-data-table tbody tr:hover {
          background: #fafcfd;
        }

        .retail-repayment-pagination {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          justify-content: flex-end;
          gap: 12px;
          margin-top: 14px;
          color: #708087;
          font-size: 12px;
        }

        .retail-repayment-pagination-controls {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .retail-repayment-pagination .retail-btn-secondary {
          min-height: 34px;
          padding: 0 12px;
        }

        .retail-repayment-pagination .retail-btn-secondary:disabled {
          opacity: .55;
          cursor: not-allowed;
        }

        .row-number {
          color: #708087;
          font-weight: 600;
          text-align: center;
        }

        .table-select-wrapper {
          position: relative;
          display: flex;
          align-items: center;
          min-width: 110px;
        }

        .table-select {
          box-sizing: border-box;
          width: 100%;
          height: 40px;
          padding: 0 24px 0 8px;
          border: 1px solid #d7e2e5;
          border-radius: 6px;
          background: #f8fbfc;
          color: #1b3541;
          font-family: inherit;
          font-size: 13px;
          appearance: none;
          outline: none;
        }

        .table-select:focus {
          border-color: #177e7a;
          background: #fff;
        }

        :global(.table-chevron) {
          position: absolute;
          right: 8px;
          color: #60747a;
          pointer-events: none;
        }

        .table-input {
          box-sizing: border-box;
          width: 100%;
          min-width: 90px;
          height: 40px;
          padding: 0 8px;
          border: 1px solid #d7e2e5;
          border-radius: 6px;
          background: #f8fbfc;
          color: #1b3541;
          font-family: inherit;
          font-size: 13px;
          outline: none;
        }

        .table-input:focus {
          border-color: #177e7a;
          background: #fff;
        }

        .related-party-cell {
          vertical-align: top;
        }

        .related-party-field {
          min-height: 72px;
        }

        .retail-icon-btn {
          display: grid;
          place-items: center;
          width: 30px;
          height: 30px;
          border: 1px solid transparent;
          border-radius: 6px;
          background: transparent;
          cursor: pointer;
          transition: background .15s ease, color .15s ease;
        }

        .retail-icon-btn.danger {
          color: #8c4a4a;
        }

        .retail-icon-btn.danger:hover {
          border-color: #f3d4d4;
          background: #fff4f4;
          color: #c72d2d;
        }

        .table-empty-cell {
          padding: 30px 16px !important;
          text-align: center;
          color: #708087;
          font-size: 13px;
        }

        /* 7. Bottom Navigation Buttons */
        .retail-form-actions {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          margin-top: 28px;
          padding-top: 20px;
          border-top: 1px solid #edf1f3;
        }

        .retail-actions-group {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 10px;
        }

        .retail-btn-secondary,
        .retail-btn-primary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 42px;
          min-width: 110px;
          padding: 0 18px;
          border-radius: 8px;
          font-family: inherit;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          transition: transform .15s ease, box-shadow .15s ease, background .15s ease, border-color .15s ease;
        }

        .retail-btn-secondary {
          border: 1px solid #dce5e8;
          background: #ffffff;
          color: #224c5f;
        }

        .retail-btn-secondary:hover {
          border-color: #cbd8dc;
          background: #f5f8f9;
          transform: translateY(-1px);
        }

        .retail-btn-secondary.add-btn {
          min-height: 36px;
          font-size: 12px;
          padding: 0 14px;
        }

        .retail-btn-primary {
          border: 1px solid #368262;
          background: #368262;
          color: #ffffff;
          box-shadow: 0 4px 14px rgba(54, 130, 98, 0.22);
        }

        .retail-btn-primary:hover {
          background: #2d6e52;
          border-color: #2d6e52;
          transform: translateY(-1px);
          box-shadow: 0 6px 18px rgba(54, 130, 98, 0.28);
        }

        .retail-btn-primary:disabled {
          opacity: 0.65;
          cursor: wait;
          transform: none;
          box-shadow: none;
        }

        .retail-step-item:focus-visible,
        .retail-btn-secondary:focus-visible,
        .retail-btn-primary:focus-visible,
        :global(.loan-form-back:focus-visible),
        :global(.loan-dashboard-back:focus-visible) {
          outline: 3px solid rgba(23, 126, 122, 0.35);
          outline-offset: 2px;
        }

        /* Responsive Breakpoints */
        @media (max-width: 1024px) {
          .retail-grid.borrower-grid {
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 12px;
          }
        }

        @media (max-width: 820px) {
          :global(.loan-application-card) {
            padding: 18px;
          }

          .retail-grid.three-column {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .retail-grid.three-equal-spread {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            justify-content: initial;
          }

          .retail-grid.four-column,
          .retail-grid.borrower-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .retail-grid.four-column > .column-four {
            grid-column: auto;
          }

          .retail-stepper {
            gap: 6px;
            padding-bottom: 12px;
          }

          .retail-step-item {
            padding: 6px 10px;
            font-size: 11px;
          }

          .retail-step-circle {
            width: 24px;
            height: 24px;
            flex-basis: 24px;
            font-size: 10px;
          }

          .retail-section-header.with-action {
            flex-direction: column;
            align-items: stretch;
          }

          .retail-section-header.with-action .retail-btn-secondary {
            align-self: flex-start;
          }
        }

        @media (max-width: 540px) {
          .customer-picker-results th:last-child,
          .customer-picker-results td:last-child {
            padding-right: 6px;
            padding-left: 6px;
          }

          :global(.loan-application-card) {
            padding: 14px 12px;
          }

          .retail-repayment-pagination {
            justify-content: center;
            flex-wrap: wrap;
          }

          .retail-section-card {
            padding: 14px 14px 12px;
          }

          .retail-grid.borrower-grid {
            grid-template-columns: 1fr;
          }

          .retail-grid.four-column {
            grid-template-columns: 1fr;
          }

          .retail-grid.borrower-details-grid,
          .borrower-name-fields-row {
            grid-template-columns: 1fr;
          }

          .borrower-customer-id-row {
            max-width: none;
          }

          .retail-grid.four-column > .span-two {
            grid-column: 1 / -1;
          }

          .retail-grid.two-column,
          .retail-grid.three-column,
          .retail-grid.three-equal-spread {
            grid-template-columns: 1fr;
            max-width: none;
          }

          .retail-form-actions {
            flex-direction: column-reverse;
            align-items: stretch;
            gap: 12px;
          }

          .retail-actions-group {
            width: 100%;
            justify-content: space-between;
          }

          .retail-actions-group .retail-btn-secondary,
          .retail-actions-group .retail-btn-primary {
            flex: 1;
            min-width: 0;
          }

          .retail-page-heading {
            align-items: flex-start;
          }

          :global(.retail-page-title h1) {
            font-size: 20px;
          }
        }

        /* Match the pale blue compact banking canvas used by the other loan pages. */
        :global(.los-page-wrap:has(.retail-form-page)) {
          width: 100%;
          max-width: none;
          padding: 12px 12px 24px;
          background: #edf5f9;
        }
        .retail-form-page {
          max-width: none;
          min-height: calc(100vh - 78px);
          margin-top: 0;
          padding: 10px 8px 22px;
          color: #183b5d;
        }
        .retail-page-heading { margin-bottom: 12px; }
        :global(.retail-page-title h1) {
          color: #183c60;
          font: 700 20px Manrope, sans-serif;
          letter-spacing: 0;
        }
        :global(.loan-form-back) {
          min-height: 32px;
          border: 1px solid #346c96;
          border-radius: 3px;
          background: #346c96;
          box-shadow: none;
        }
        :global(.loan-form-back:hover) { border-color: #285a80; background: #285a80; }
        :global(.loan-application-card) {
          padding: 16px 20px;
          border: 1px solid #a9bfd0;
          border-radius: 3px;
          background: #edf5f9;
          box-shadow: none;
        }
        .retail-form-container { gap: 12px; }
        .retail-stepper {
          gap: 0;
          padding: 0;
          border: 1px solid #a9bfd0;
          border-radius: 3px 3px 0 0;
          background: #f4f8fb;
        }
        .retail-step-item {
          min-height: 36px;
          padding: 5px 12px;
          border: 0;
          border-right: 1px solid #c6d5e0;
          border-radius: 0;
          background: transparent;
          color: #183b5d;
        }
        .retail-step-item:hover,
        .retail-step-item.active {
          border-color: #c6d5e0;
          background: #d7e8f5;
          color: #183b5d;
        }
        .retail-step-item.active { box-shadow: inset 0 -3px #346c96; }
        .retail-step-circle { border-radius: 3px; background: #346c96; }
        .retail-form-panel { border: 1px solid #a9bfd0; border-top: 0; border-radius: 0 0 3px 3px; background: #edf5f9; }
        .retail-section-card {
          border: 1px solid #a9bfd0;
          border-radius: 3px;
          background: #edf5f9;
          box-shadow: none;
        }
        .retail-section-header { border-color: #c1d0db; color: #183b5d; }
        .retail-section-header h2,.retail-section-header h3 { color: #183b5d; }
        .retail-grid label,.retail-field-label { color: #385169; }
        .retail-form-page input:not([type="checkbox"]):not([type="radio"]),
        .retail-form-page select,
        .retail-form-page textarea {
          border-color: #a9bfd0;
          border-radius: 3px;
          background: #f7fafc;
          color: #183b5d;
        }
        .retail-form-page input:focus,
        .retail-form-page select:focus,
        .retail-form-page textarea:focus { border-color: #628aa8; box-shadow: 0 0 0 2px #346c9618; }
        .retail-form-page table th { border-color: #a9bfd0; background: #dcebf6; color: #183b5d; }
        .retail-form-page table td { border-color: #c1d0db; background: #edf5f9; }
        .retail-btn-primary {
          border-color: #346c96;
          border-radius: 3px;
          background: #346c96;
          box-shadow: none;
        }
        .retail-btn-primary:hover { border-color: #285a80; background: #285a80; box-shadow: none; }
        .retail-btn-secondary { border-color: #a9bfd0; border-radius: 3px; background: #f7fafc; color: #183b5d; }
        .retail-btn-secondary:hover { border-color: #819fb4; background: #dcebf6; }
        :global(.los-page-wrap:has(.retail-form-page)) {
          padding: 8px 18px 16px;
          scrollbar-width: none;
        }
        :global(.los-page-wrap:has(.retail-form-page)::-webkit-scrollbar) {
          display: none;
        }
        .retail-form-page {
          width: 100%;
          max-width: none;
          min-width: 0;
          min-height: 0;
          padding: 0;
          background: #f3f7fb;
          color: #24465b;
        }
        :global(.los-main-content:has(.retail-form-page)) {
          scrollbar-width: none;
        }
        :global(.los-main-content:has(.retail-form-page)::-webkit-scrollbar) {
          display: none;
        }
        :global(.loan-application-card) {
          padding: 8px 18px 16px;
          border-color: #c9dbe5;
          border-radius: 14px;
          background: #f3f7fb;
          box-shadow: 0 8px 26px rgba(31, 72, 96, .07);
        }
        .retail-form-page :global(.loan-application-card) {
          width: 100%;
          max-width: none;
        }
        .retail-form-container {
          width: 100%;
          min-width: 0;
          gap: 0;
        }
        .retail-stepper {
          flex-wrap: wrap;
          gap: 0;
          overflow: visible;
          padding: 0 0 0;
          border: 0;
          border-bottom: 1px solid #bdcfda;
          border-radius: 0;
          background: #f8fbfd;
          scrollbar-width: none;
        }
        .retail-step-item {
          min-height: 38px;
          padding: 0 14px;
          border: 1px solid #c8d8e2;
          border-radius: 3px 3px 0 0;
          background: #fff;
          color: #567084;
        }
        .retail-step-item:hover,
        .retail-step-item.active {
          border-color: #9fbccc;
          background: #e1edf5;
          color: #244e68;
        }
        .retail-step-item.active { box-shadow: none; }
        .retail-step-item.complete { color: #456477; }
        .retail-step-title { font-size: 10px; font-weight: 600; }
        .retail-step-circle { display: none; }
        .retail-step-back {
          display: inline-flex;
          flex: 0 0 36px;
          align-items: center;
          justify-content: center;
          width: 36px;
          height: 36px;
          margin: 0 0 0 auto;
          border: 0;
          border-radius: 5px;
          background: #355f7c;
          color: #fff;
          cursor: pointer;
        }
        .retail-step-back:hover { background: #294f69; }
        .retail-step-back:focus-visible {
          outline: 3px solid rgba(53, 95, 124, .3);
          outline-offset: 2px;
        }
        .retail-form-panel {
          width: 100%;
          min-width: 0;
          border: 0;
          border-radius: 0;
          background: transparent;
        }
        .retail-form-panel > .retail-section-card {
          width: 100%;
          min-width: 0;
          padding: 12px 8px;
          border: 0;
          border-radius: 0;
          background: transparent;
          box-shadow: none;
        }
        .retail-section-header { border-color: #e3ebf0; }
        .retail-section-title { color: #24465b; }
        .retail-grid.four-column,
        .retail-grid.borrower-grid,
        .retail-grid.borrower-details-grid,
        .retail-grid.two-column,
        .retail-grid.three-column,
        .retail-grid.three-equal-spread {
          width: 100%;
          min-width: 0;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 18px 20px;
        }
        .retail-grid.two-column { max-width: none; }
        .retail-grid:has(> .retail-field:nth-child(3):last-child) {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }
        .retail-grid:has(> .retail-field:nth-child(3):last-child) > .retail-field.column-four {
          grid-column: auto;
        }
        .borrower-name-fields-row { display: contents; }
        .borrower-customer-id-row {
          grid-column: auto;
          max-width: none;
        }
        .customer-id-search-pair.borrower-customer-id-row {
          position: relative;
          display: block;
          min-height: 56px;
        }
        .customer-id-search-pair.borrower-customer-id-row .customer-id-input-wrap {
          width: 100%;
        }
        .customer-id-search-pair.borrower-customer-id-row .customer-picker-trigger {
          position: absolute;
          top: 3px;
          right: 3px;
          z-index: 1;
          width: 34px;
          min-width: 34px;
          min-height: 34px;
          height: 34px;
          border-radius: 6px;
        }
        :global(.retail-form-panel .customer-id-picker-field .retail-input-control) {
          box-sizing: border-box;
          height: 40px;
          min-height: 40px;
          padding-right: 48px;
          border-radius: 6px;
          font-size: 12px;
        }
        :global(.retail-form-panel .retail-field) {
          display: grid;
          grid-template-columns: 100px minmax(0, 1fr);
          grid-template-rows: 40px 16px;
          align-items: center;
          column-gap: 6px;
          row-gap: 0;
          min-width: 0;
        }
        :global(.retail-form-panel .retail-field-label) {
          grid-column: 1;
          margin: 0;
          color: #294b61;
          font-size: 11px;
          font-weight: 600;
          line-height: 1.3;
        }
        :global(.retail-form-panel .retail-field > .retail-input-control),
        :global(.retail-form-panel .retail-field > .retail-select-wrapper),
        :global(.retail-form-panel .retail-field > .lead-calendar-picker),
        :global(.retail-form-panel .retail-field > .retail-file-picker) {
          grid-column: 2;
          width: 100%;
          min-width: 0;
        }
        :global(.retail-form-panel .retail-field > .retail-field-error-text) {
          grid-column: 2;
          grid-row: 2;
          box-sizing: border-box;
          height: 16px;
          line-height: 16px;
          margin-top: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        :global(.retail-form-panel .retail-field:not(:has(> .retail-field-error-text))::after) {
          grid-column: 2;
          grid-row: 2;
          content: "";
          height: 16px;
        }
        :global(.retail-form-panel .retail-input-control),
        :global(.retail-form-panel .retail-select-control),
        :global(.retail-form-panel .lead-calendar-picker .lead-date-picker-trigger) {
          box-sizing: border-box;
          height: 40px;
          min-height: 40px;
          border-color: #cbd9df;
          border-radius: 6px;
          background-color: #fff;
          color: #24465b;
          font-size: 12px;
        }
        :global(.retail-form-panel .retail-field.has-value .retail-input-control),
        :global(.retail-form-panel .retail-field.has-value .retail-select-control),
        :global(.retail-form-panel .retail-field.has-value .lead-calendar-picker .lead-date-picker-trigger) {
          border-color: #a8c9d6;
          background: #fff;
        }
        .retail-form-actions {
          margin-top: 12px;
          padding-top: 12px;
          border-top: 1px solid #d6e2e8;
        }
        .retail-btn-primary {
          min-width: 74px;
          min-height: 36px;
          padding: 0 12px;
          border-color: #147d80;
          border-radius: 5px;
          background: #147d80;
          box-shadow: none;
        }
        .retail-btn-primary:hover {
          border-color: #116d70;
          background: #116d70;
          box-shadow: none;
        }
        @media (max-width: 820px) {
          .retail-grid.four-column,
          .retail-grid.borrower-grid,
          .retail-grid.borrower-details-grid,
          .retail-grid.two-column,
          .retail-grid.three-column,
          .retail-grid.three-equal-spread {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .borrower-customer-id-row { grid-column: 1 / -1; }
          .retail-grid:has(> .retail-field:nth-child(3):last-child) {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (max-width: 540px) {
          :global(.loan-application-card) { padding: 8px 12px 14px; }
          .retail-form-page { padding: 0; }
          .retail-grid.four-column,
          .retail-grid.borrower-grid,
          .retail-grid.borrower-details-grid,
          .retail-grid.two-column,
          .retail-grid.three-column,
          .retail-grid.three-equal-spread {
            grid-template-columns: minmax(0, 1fr);
          }
          .retail-grid:has(> .retail-field:nth-child(3):last-child) {
            grid-template-columns: minmax(0, 1fr);
          }
          :global(.retail-form-panel .retail-field) {
            grid-template-columns: 82px minmax(0, 1fr);
          }
          .retail-stepper { gap: 0; }
          .retail-step-back { margin-left: auto; }
        }

        @media (min-width: 821px) {
          .retail-form-page {
            display: flex;
            align-items: stretch;
          }

          .retail-form-page :global(.loan-application-card) {
            box-sizing: border-box;
            display: flex;
            min-height: clamp(470px, calc(100vh - 125px), 640px);
          }

          .retail-form-container,
          .retail-form-panel {
            flex: 1;
          }

          .borrower-details-step {
            display: flex;
            flex: 1;
            flex-direction: column;
            justify-content: space-evenly;
            gap: 12px;
            min-height: 390px;
          }

          .retail-form-actions { margin-top: auto; }
        }

        .customer-id-search-pair.borrower-customer-id-row { align-items: start; }
        .customer-picker-trigger { margin-top: 0; }
        .retail-step-back { align-self: center; }

        @media (max-width: 820px) {
          .retail-form-page :global(.loan-application-card) { min-height: 0; }
          .borrower-details-step {
            min-height: 0;
            justify-content: flex-start;
          }
        }

        /* Retail application reference layout */
        :global(.los-page-wrap:has(.retail-form-page)) {
          box-sizing: border-box;
          width: 100%;
          max-width: none;
          min-height: calc(100vh - 60px);
          padding: 0 36px;
          background: #edf4f8;
          scrollbar-width: none;
        }
        :global(.los-main-content:has(.retail-form-page)) { background: #edf4f8; }
        :global(.los-main-content:has(.retail-form-page)::-webkit-scrollbar),
        :global(.los-page-wrap:has(.retail-form-page)::-webkit-scrollbar) { display: none; }
        .retail-form-page {
          display: flex;
          width: 100%;
          min-height: calc(100vh - 60px);
          margin: 0;
          padding: 0;
          background: #edf4f8;
          color: #1e3d66;
          font-family: "Plus Jakarta Sans", Arial, sans-serif;
        }
        .retail-form-page :global(.loan-application-card) {
          box-sizing: border-box;
          display: flex;
          width: 100%;
          min-height: calc(100vh - 60px);
          padding: 0;
          border: 0;
          border-radius: 0;
          background: #edf4f8;
          box-shadow: none;
        }
        .retail-form-container { display: flex; width: 100%; min-height: 0; gap: 0; }
        .retail-stepper {
          flex: 0 0 46px;
          width: calc(100% + 72px);
          height: 46px;
          min-height: 46px;
          margin-left: -36px;
          overflow: hidden;
          padding: 0;
          border: 0;
          border-bottom: 1px solid #b4c6d6;
          background: #f4f9fd;
        }
        .retail-step-item {
          box-sizing: border-box;
          flex: 1 1 0;
          justify-content: center;
          min-width: 0;
          min-height: 46px;
          padding: 0 8px;
          border: 0;
          border-right: 1px solid #c5d0da;
          border-radius: 0;
          background: #f4f9fd;
          color: #1e3d66;
          font-size: 13.5px;
          font-weight: 600;
        }
        .retail-step-item:hover,
        .retail-step-item.active { border-color: #c5d0da; background: #cfe2f2; color: #1e3d66; }
        .retail-step-item.active { box-shadow: inset 0 -3px #2e5f8a; }
        .retail-step-title { font-size: 13.5px; font-weight: 600; }
        .retail-step-circle, .retail-step-back { display: none; }
        .retail-form-title {
          flex: 0 0 auto;
          margin: 26px 0 8px;
          color: #1e3d66;
          text-align: center;
          font-size: 19px;
          font-weight: 700;
          line-height: 1.3;
        }
        .retail-form-panel {
          display: flex;
          flex: 1 1 auto;
          flex-direction: column;
          min-height: 0;
          border: 0;
          background: transparent;
        }
        .retail-form-panel > .retail-section-card {
          box-sizing: border-box;
          width: 100%;
          min-width: 0;
          padding: 0;
          border: 0;
          border-radius: 0;
          background: transparent;
          box-shadow: none;
        }
        .retail-section-header {
          margin: 0 0 12px;
          padding: 0 0 8px;
          border-bottom: 1px solid #c5d0da;
        }
        .retail-section-title { color: #1e3d66; font-size: 15px; font-weight: 700; }
        .retail-grid.four-column,
        .retail-grid.borrower-grid,
        .retail-grid.borrower-details-grid,
        .retail-grid.two-column,
        .retail-grid.three-column,
        .retail-grid.three-equal-spread {
          width: 100%;
          min-width: 0;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 12px 14px;
          border: 0;
          border-radius: 0;
          background: transparent;
        }
        .retail-grid.two-column { max-width: none; }
        .retail-grid.full-width-grid { grid-template-columns: minmax(0, 1fr); }
        .retail-grid > .span-two { grid-column: span 2; }
        .retail-grid > .column-four { grid-column: auto; }
        :global(.retail-form-panel .retail-field) {
          display: grid;
          grid-template-columns: 170px minmax(0, 1fr);
          grid-template-rows: 34px auto;
          align-items: center;
          column-gap: 14px;
          row-gap: 0;
          min-width: 0;
        }
        :global(.retail-form-panel .retail-field-label) {
          grid-column: 1;
          grid-row: 1;
          margin: 0;
          color: #1e3d66;
          text-align: right;
          font-size: 14px;
          font-weight: 600;
          line-height: 1.25;
        }
        :global(.retail-form-panel .retail-field > .retail-input-control),
        :global(.retail-form-panel .retail-field > .retail-select-wrapper),
        :global(.retail-form-panel .retail-field > .lead-calendar-picker),
        :global(.retail-form-panel .retail-field > .retail-file-picker) {
          grid-column: 2;
          grid-row: 1;
          width: 100%;
          min-width: 0;
        }
        :global(.retail-form-panel .retail-field > .retail-field-error-text) {
          grid-column: 2;
          grid-row: 2;
          margin: 0;
        }
        :global(.retail-form-panel .retail-input-control),
        :global(.retail-form-panel .retail-select-control),
        :global(.retail-form-panel .lead-calendar-picker .lead-date-picker-trigger),
        :global(.retail-form-panel .retail-file-picker) {
          box-sizing: border-box;
          height: 34px;
          min-height: 34px;
          border: 1px solid #93abc2;
          border-radius: 4px;
          background: #fff;
          color: #1e3d66;
          font-family: "Plus Jakarta Sans", Arial, sans-serif;
          font-size: 14px;
          font-weight: 400;
        }
        :global(.retail-form-panel .retail-input-control:focus),
        :global(.retail-form-panel .retail-select-control:focus) {
          border-color: #2e5f8a;
          box-shadow: 0 0 0 1px #2e5f8a;
        }
        .retail-form-rows > .retail-grid + .retail-grid {
          margin-top: 12px;
          padding-top: 12px;
          border-top: 1px solid #c5d0da;
        }
        .retail-form-actions {
          display: flex;
          flex: 0 0 auto;
          justify-content: center;
          gap: 14px;
          margin-top: auto;
          padding: 16px 0 24px;
          border-top: 0;
        }
        .retail-actions-group { display: contents; }
        .retail-btn-primary,
        .retail-btn-secondary {
          box-sizing: border-box;
          min-width: 110px;
          height: 36px;
          min-height: 36px;
          padding: 0 14px;
          border: 1px solid #2e5f8a;
          border-radius: 4px;
          box-shadow: none;
          font-family: "Plus Jakarta Sans", Arial, sans-serif;
          font-size: 14px;
          font-weight: 600;
          transform: none;
        }
        .retail-btn-primary { background: #2e5f8a; color: #fff; }
        .retail-btn-primary:hover { border-color: #2e5f8a; background: #2e5f8a; box-shadow: none; }
        .retail-btn-secondary { background: #fff; color: #1e3d66; }
        .retail-btn-secondary:hover { border-color: #2e5f8a; background: #fff; }
        .retail-form-actions .retail-actions-group:first-child .retail-btn-secondary:has(svg) { order: 1; }
        .retail-form-actions .retail-btn-primary { order: 2; }
        .retail-form-actions .retail-actions-group:first-child .retail-btn-secondary:not(:has(svg)) { order: 3; }
        .retail-table-wrap { width: 100%; overflow: hidden; border: 1px solid #b4c6d6; border-radius: 0; }
        .retail-data-table { width: 100%; min-width: 0; border-collapse: collapse; color: #1e3d66; font-size: 14px; }
        .retail-data-table th {
          height: 40px;
          padding: 0 8px;
          border: 1px solid #b4c6d6;
          background: #dbe9f4;
          color: #1e3d66;
          text-align: center;
          font-size: 13px;
          font-weight: 700;
          letter-spacing: 0;
          text-transform: none;
        }
        .retail-data-table td { height: 40px; padding: 0 8px; border: 1px solid #b4c6d6; background: #fff; }
        .retail-data-table tbody tr:hover { background: #fff; }
        .retail-data-table.chart-table td { height: 40px; }
        @media (max-width: 820px) {
          :global(.los-page-wrap:has(.retail-form-page)) { padding: 0 16px; }
          .retail-stepper { width: calc(100% + 32px); margin-left: -16px; overflow-x: auto; }
          .retail-step-item { flex: 0 0 auto; }
          .retail-grid.four-column,
          .retail-grid.borrower-grid,
          .retail-grid.borrower-details-grid,
          .retail-grid.two-column,
          .retail-grid.three-column,
          .retail-grid.three-equal-spread { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          :global(.retail-form-panel .retail-field) { grid-template-columns: 120px minmax(0, 1fr); }
        }
        @media (max-width: 540px) {
          :global(.los-page-wrap:has(.retail-form-page)) { padding: 0 12px; }
          .retail-stepper { width: calc(100% + 24px); margin-left: -12px; }
          .retail-grid.four-column,
          .retail-grid.borrower-grid,
          .retail-grid.borrower-details-grid,
          .retail-grid.two-column,
          .retail-grid.three-column,
          .retail-grid.three-equal-spread { grid-template-columns: minmax(0, 1fr); }
          :global(.retail-form-panel .retail-field) { grid-template-columns: 110px minmax(0, 1fr); }
          .retail-form-actions { flex-wrap: wrap; }
        }

        /* Screenshot matched compact application shell */
        :global(.los-page-wrap:has(.retail-form-page)) {
          box-sizing: border-box;
          width: 100%;
          max-width: none;
          padding: 0 22px;
          background: #edf4f8;
        }
        .retail-form-page,
        .retail-form-page :global(.loan-application-card) {
          min-height: calc(100vh - 60px);
        }
        .retail-form-topbar {
          display: flex;
          flex: 0 0 64px;
          width: 100%;
          margin-left: 0;
          align-items: center;
          justify-content: space-between;
        }
        .retail-form-title {
          margin: 0;
          color: #1e3d66;
          text-align: left;
          font-size: 17px;
          font-weight: 700;
          line-height: 1.3;
        }
        .retail-step-back {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 40px;
          height: 40px;
          margin: 0;
          border: 0;
          border-radius: 5px;
          background: #2e5f8a;
          color: #fff;
          cursor: pointer;
        }
        .retail-stepper {
          flex: 0 0 36px;
          align-self: flex-start;
          width: min(920px, 100%);
          height: 27px;
          min-height: 27px;
          margin: 0 0 8px;
          gap: 10px;
          overflow: hidden;
          border: 1px solid #b4c6d6;
          border-radius: 5px;
          background: #f4f9fd;
        }
        .retail-step-item {
          min-height: 25px;
          padding: 0 12px;
          border-right: 0;
        }
        .retail-form-panel {
          box-sizing: border-box;
          width: 100%;
          margin-left: 0;
          padding: 9px;
          border: 1px solid #93abc2;
          border-radius: 6px;
          background: #edf4f8;
        }
        .retail-form-panel > .retail-section-card { padding: 0; }
        .borrower-details-step {
          display: flex;
          min-height: 0;
          flex: 1;
          flex-direction: column;
          justify-content: flex-start;
          gap: 0;
        }
        :global(.retail-form-panel .retail-field) {
          grid-template-columns: max-content minmax(0, 1fr);
          grid-template-rows: 31px auto;
          column-gap: 10px;
          min-height: 31px;
        }
        :global(.retail-form-panel .retail-field-label) {
          color: #1e3d66;
          font-size: 12px;
          font-weight: 600;
        }
        :global(.retail-form-panel .retail-input-control),
        :global(.retail-form-panel .retail-select-control),
        :global(.retail-form-panel .lead-calendar-picker .lead-date-picker-trigger),
        :global(.retail-form-panel .retail-file-picker) {
          height: 31px;
          min-height: 31px;
          border-color: #93abc2;
          border-radius: 5px;
          background: #fff;
          font-size: 12px;
        }
        .borrower-details-step > .retail-grid + .retail-grid {
          margin-top: 8px;
          padding-top: 19px;
          border-top: 1px solid #c5d0da;
        }
        .borrower-details-step .retail-grid { gap: 8px 10px; }
        .borrower-details-step > .retail-grid:nth-of-type(3) {
          margin-top: 8px;
          padding-top: 19px;
          border-top: 1px solid #c5d0da;
        }
        .customer-id-search-pair.borrower-customer-id-row { min-height: 31px; }
        .customer-id-search-pair.borrower-customer-id-row .customer-picker-trigger {
          width: 31px;
          min-width: 31px;
          height: 31px;
          min-height: 31px;
        }
        .retail-form-actions {
          justify-content: center;
          margin-top: auto;
          padding: 10px 0 0;
        }
        .retail-btn-primary,
        .retail-btn-secondary {
          height: 33px;
          min-height: 33px;
          border-radius: 5px;
          font-size: 12px;
        }
        @media (max-width: 820px) {
          :global(.los-page-wrap:has(.retail-form-page)) { padding: 0 12px; }
          .retail-stepper { width: 100%; }
          :global(.retail-form-panel .retail-field) { grid-template-columns: max-content minmax(0, 1fr); column-gap: 10px; }
        }
        @media (max-width: 540px) {
          .retail-form-topbar { flex-basis: 56px; }
          .retail-form-title { font-size: 20px; }
          .retail-stepper { width: 100%; }
          .retail-step-item { padding: 0 10px; }
          :global(.retail-form-panel .retail-field) { grid-template-columns: max-content minmax(0, 1fr); column-gap: 10px; }
        }
        @media (min-width: 541px) {
          .retail-form-panel .retail-grid.four-column,
          .retail-form-panel .retail-grid.borrower-grid,
          .retail-form-panel .retail-grid.borrower-details-grid,
          .retail-form-panel .retail-grid.two-column,
          .retail-form-panel .retail-grid.three-column,
          .retail-form-panel .retail-grid.three-equal-spread {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
          .retail-form-panel .borrower-customer-id-row { grid-column: auto; }
        }
        :global(.retail-form-panel .retail-field-label) {
          text-align: right !important;
          padding-right: 3px;
        }
        :global(.retail-form-panel .retail-field:not(:has(> .retail-field-error-text))::after) {
          display: none;
          height: 0;
        }

        /* =========================================================
           Exact reference match: Retail Loan Application & Step 1 (Borrower Details)
           ========================================================= */
        :global(.los-page-wrap:has(.retail-form-page)) {
          box-sizing: border-box;
          width: 100%;
          max-width: none;
          padding: 0 14px 20px;
          background: #eef4f8;
        }
        .retail-form-page,
        .retail-form-page :global(.loan-application-card) {
          min-height: 0;
          padding: 0;
          border: 0;
          border-radius: 0;
          background: transparent;
          box-shadow: none;
        }
        .retail-form-container {
          display: flex;
          flex-direction: column;
          width: 100%;
          min-height: 0;
          gap: 0;
        }

        /* Top bar: left title + right dark-blue square back button */
        .retail-form-topbar {
          display: flex;
          flex: 0 0 auto;
          width: 100%;
          min-height: 52px;
          padding: 8px 0 6px;
          margin: 0;
          align-items: center;
          justify-content: space-between;
        }
        .retail-form-title {
          margin: 0;
          color: #103258;
          text-align: left;
          font-size: 20px;
          font-weight: 700;
          letter-spacing: -0.01em;
          line-height: 1.2;
        }
        .retail-step-back {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 34px;
          height: 34px;
          min-width: 34px;
          margin: 0;
          padding: 0;
          border: 1px solid #2b5a84;
          border-radius: 5px;
          background: #2f5e89;
          color: #fff;
          cursor: pointer;
        }
        .retail-step-back:hover {
          background: #254d72;
          border-color: #254d72;
        }

        /* Connected tab strip flush with form panel */
        .retail-stepper {
          position: relative;
          z-index: 2;
          display: inline-flex;
          flex: 0 0 auto;
          flex-wrap: nowrap;
          align-items: stretch;
          align-self: flex-start;
          width: auto;
          max-width: 100%;
          height: auto;
          min-height: 36px;
          margin: 0 0 -1px;
          padding: 0;
          gap: 0;
          overflow-x: auto;
          overflow-y: hidden;
          border: 1px solid #bccfdc;
          border-bottom: 0;
          border-radius: 5px 5px 0 0;
          background: #f5f9fc;
          box-shadow: none;
          scrollbar-width: none;
        }
        .retail-stepper::-webkit-scrollbar {
          display: none;
        }
        .retail-step-item {
          display: inline-flex;
          flex: 0 0 auto;
          align-items: center;
          justify-content: center;
          gap: 0;
          height: 35px;
          min-height: 35px;
          padding: 0 18px;
          margin: 0;
          border: 0;
          border-right: 1px solid #c5d4e0;
          border-bottom: 1px solid #96adc2;
          border-radius: 0;
          background: #f6fafd;
          color: #163a5f;
          font-size: 13px;
          font-weight: 600;
          line-height: 1;
          white-space: nowrap;
          cursor: pointer;
          box-shadow: none;
        }
        .retail-step-item:first-child {
          border-top-left-radius: 4px;
        }
        .retail-step-item:last-child {
          border-right: 0;
          border-top-right-radius: 4px;
        }
        .retail-step-item:hover:not(.active) {
          background: #e9f2f9;
        }
        .retail-step-item.active {
          background: #d3e5f3;
          color: #0f2f52;
          font-weight: 700;
          border-bottom: 3px solid #2e5f8a;
          box-shadow: none;
        }
        .retail-step-item.complete:not(.active) {
          background: #f6fafd;
          color: #163a5f;
        }
        .retail-step-circle {
          display: none !important;
        }
        .retail-step-title {
          font-size: 13px;
          line-height: 1;
        }

        /* Main bordered panel */
        .retail-form-panel {
          position: relative;
          z-index: 1;
          display: flex;
          flex-direction: column;
          box-sizing: border-box;
          width: 100%;
          min-height: 0;
          margin: 0;
          padding: 16px 22px 16px;
          border: 1px solid #96adc2;
          border-radius: 0 6px 6px 6px;
          background: #edf4f8;
          box-shadow: none;
        }
        .retail-form-panel > .retail-section-card {
          padding: 0;
          border: 0;
          background: transparent;
          box-shadow: none;
        }

        /* Step 1: Borrower Details — 4 crisp horizontal bands in lockstep 3-column grid */
        .borrower-details-step {
          display: flex;
          flex: 0 0 auto;
          flex-direction: column;
          gap: 0;
          min-height: 0;
        }
        .borrower-details-step > .retail-grid,
        .borrower-details-step > .retail-grid.four-column,
        .borrower-details-step > .retail-grid.borrower-details-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          align-items: start;
          column-gap: 18px;
          row-gap: 12px;
          margin: 0;
          padding: 0;
        }
        .borrower-details-step > .retail-grid + .retail-grid,
        .borrower-details-step > .retail-grid:nth-of-type(3) {
          margin-top: 12px;
          padding-top: 0;
          border-top: 0 !important;
        }
        .borrower-details-step .borrower-name-fields-row {
          display: contents;
        }

        /* Unified right-aligned label + input geometry across all columns */
        :global(.borrower-details-step .retail-field) {
          display: grid;
          grid-template-columns: 148px minmax(0, 1fr);
          grid-template-rows: auto auto;
          align-items: center;
          column-gap: 10px;
          row-gap: 2px;
          min-width: 0;
          min-height: 0;
        }
        :global(.borrower-details-step .retail-field-label),
        :global(.borrower-details-step .borrower-title-field .retail-field-label) {
          grid-column: 1;
          grid-row: 1;
          display: flex !important;
          align-items: center !important;
          justify-content: flex-end !important;
          gap: 2px !important;
          width: 100%;
          margin: 0;
          padding: 0;
          color: #163a5f;
          text-align: right !important;
          font-size: 13px !important;
          font-weight: 700 !important;
          line-height: 1.2;
          white-space: nowrap;
        }
        :global(.borrower-details-step .retail-required) {
          color: #c62828;
          font-weight: 700;
        }
        :global(.borrower-details-step .retail-field > .retail-input-control),
        :global(.borrower-details-step .retail-field > .retail-select-wrapper),
        :global(.borrower-details-step .retail-field > .lead-calendar-picker),
        :global(.borrower-details-step .retail-field > .retail-file-picker) {
          grid-column: 2;
          grid-row: 1;
          width: 100%;
          min-width: 0;
        }
        :global(.borrower-details-step .retail-field > .retail-field-error-text) {
          grid-column: 2;
          grid-row: 2;
          height: auto;
          min-height: 0;
          line-height: 1.2;
          margin: 1px 0 0;
          font-size: 11px;
          white-space: normal;
        }
        :global(.borrower-details-step .retail-input-control),
        :global(.borrower-details-step .retail-select-control),
        :global(.borrower-details-step .lead-calendar-picker .lead-date-picker-trigger) {
          box-sizing: border-box;
          width: 100%;
          height: 36px;
          min-height: 36px;
          padding: 0 12px;
          border: 1px solid #9ab1c4;
          border-radius: 5px;
          background: #ffffff;
          color: #163a5f;
          font-size: 13px;
          font-weight: 400;
          box-shadow: none;
        }
        :global(.borrower-details-step .retail-input-control::placeholder) {
          color: #7e92a3;
        }
        :global(.borrower-details-step .retail-input-control:focus),
        :global(.borrower-details-step .retail-select-control:focus),
        :global(.borrower-details-step .lead-calendar-picker .lead-date-picker-trigger:focus) {
          border-color: #2e5f8a;
          box-shadow: 0 0 0 2px rgba(46, 95, 138, 0.14);
          outline: none;
        }
        :global(.borrower-details-step .retail-select-chevron),
        :global(.borrower-details-step .retail-scrollable-select-trigger svg) {
          color: #0e746b;
        }
        :global(.borrower-details-step .lead-calendar-picker .lead-date-picker-trigger svg) {
          color: #0e746b;
        }

        /* Customer ID * with flush attached teal search button */
        .borrower-details-step .customer-id-search-pair.borrower-customer-id-row {
          position: relative;
          display: flex !important;
          align-items: flex-start !important;
          gap: 0 !important;
          grid-column: auto;
          min-height: 36px;
          min-width: 0;
          width: 100%;
        }
        .borrower-details-step .customer-id-search-pair.borrower-customer-id-row .customer-id-input-wrap {
          position: relative;
          flex: 1 1 auto;
          min-width: 0;
          width: auto;
        }
        :global(.borrower-details-step .customer-id-picker-field .retail-input-control) {
          height: 36px;
          min-height: 36px;
          padding-right: 30px;
          border-radius: 5px 0 0 5px !important;
          border-right: 0 !important;
          font-size: 13px;
        }
        .borrower-details-step .customer-id-search-pair.borrower-customer-id-row .customer-id-clear-trigger {
          position: absolute;
          top: 18px;
          right: 6px;
          width: 22px;
          height: 22px;
          transform: translateY(-50%);
        }
        .borrower-details-step .customer-id-search-pair.borrower-customer-id-row .customer-picker-trigger {
          position: static;
          flex: 0 0 36px;
          width: 36px;
          min-width: 36px;
          height: 36px;
          min-height: 36px;
          margin: 0 !important;
          padding: 0;
          border: 1px solid #0e746b;
          border-radius: 0 5px 5px 0 !important;
          background: #0e746b;
          color: #ffffff;
        }
        .borrower-details-step .customer-id-search-pair.borrower-customer-id-row .customer-picker-trigger:hover:not(:disabled) {
          background: #0b5d56;
          border-color: #0b5d56;
        }

        /* Centered bottom action buttons (Next > and Cancel) */
        .retail-form-actions {
          display: flex;
          flex: 0 0 auto;
          align-items: center;
          justify-content: center;
          gap: 14px;
          margin: 18px 0 0;
          padding: 0;
          border: 0;
        }
        .retail-btn-primary,
        .retail-btn-secondary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          min-width: 108px;
          height: 36px;
          min-height: 36px;
          padding: 0 18px;
          border-radius: 5px;
          font-size: 13px;
          font-weight: 700;
          box-shadow: none;
        }
        .retail-btn-primary {
          border: 1px solid #2b5a84;
          background: #2f5e89;
          color: #ffffff;
        }
        .retail-btn-primary:hover:not(:disabled) {
          border-color: #244b6e;
          background: #244b6e;
        }
        .retail-btn-secondary {
          border: 1px solid #2f5e89;
          background: #ffffff;
          color: #163a5f;
        }
        .retail-btn-secondary:hover:not(:disabled) {
          background: #e6eff6;
        }

        /* Step 2: Loan Details & Terms — lockstep 3-column alignment */
        .retail-compact-details {
          display: flex;
          flex-direction: column;
          gap: 12px;
          min-height: 0;
        }
        .retail-compact-details .retail-section-header {
          display: none !important;
        }
        .retail-compact-details .retail-section-title {
          display: none !important;
        }
        .retail-compact-details > .retail-grid,
        .retail-compact-details > .retail-grid.four-column {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          align-items: start;
          column-gap: 18px;
          row-gap: 12px;
          margin: 0;
          padding: 0;
          border-top: 0 !important;
        }
        .retail-compact-details .retail-product-source {
          margin: 0;
          padding: 6px 10px;
          border: 1px solid #c8dce9;
          border-radius: 4px;
          background: #f4f9fc;
          color: #0b5d56;
          font-size: 12px;
          font-weight: 500;
          line-height: 1.35;
        }
        .retail-compact-details .retail-product-source.warning {
          border-color: #f0d2a8;
          background: #fff9f0;
          color: #b54708;
        }
        :global(.retail-compact-details .retail-field) {
          display: grid;
          grid-template-columns: 162px minmax(0, 1fr);
          grid-template-rows: auto auto;
          align-items: center;
          column-gap: 10px;
          row-gap: 2px;
          min-width: 0;
          min-height: 0;
        }
        :global(.retail-compact-details .retail-field-label) {
          grid-column: 1;
          grid-row: 1;
          display: flex !important;
          align-items: center !important;
          justify-content: flex-end !important;
          gap: 2px !important;
          width: 100%;
          margin: 0;
          padding: 0;
          color: #163a5f;
          text-align: right !important;
          font-size: 13px !important;
          font-weight: 700 !important;
          line-height: 1.2;
          white-space: nowrap;
        }
        :global(.retail-compact-details .retail-required) {
          color: #c62828;
          font-weight: 700;
        }
        :global(.retail-compact-details .retail-field > .retail-input-control),
        :global(.retail-compact-details .retail-field > .retail-select-wrapper),
        :global(.retail-compact-details .retail-field > .lead-calendar-picker),
        :global(.retail-compact-details .retail-field > .retail-file-picker) {
          grid-column: 2;
          grid-row: 1;
          width: 100%;
          min-width: 0;
        }
        :global(.retail-compact-details .retail-field > .retail-field-error-text) {
          grid-column: 2;
          grid-row: 2;
          height: auto;
          min-height: 0;
          line-height: 1.2;
          margin: 1px 0 0;
          font-size: 11px;
          white-space: normal;
        }
        :global(.retail-compact-details .retail-input-control),
        :global(.retail-compact-details .retail-select-control),
        :global(.retail-compact-details .lead-calendar-picker .lead-date-picker-trigger) {
          box-sizing: border-box;
          width: 100%;
          height: 36px;
          min-height: 36px;
          padding: 0 12px;
          border: 1px solid #9ab1c4;
          border-radius: 5px;
          background: #ffffff;
          color: #163a5f;
          font-size: 13px;
          font-weight: 400;
          box-shadow: none;
        }
        :global(.retail-compact-details .retail-input-control:focus),
        :global(.retail-compact-details .retail-select-control:focus),
        :global(.retail-compact-details .lead-calendar-picker .lead-date-picker-trigger:focus) {
          border-color: #2e5f8a;
          box-shadow: 0 0 0 2px rgba(46, 95, 138, 0.14);
          outline: none;
        }
        :global(.retail-compact-details .retail-select-chevron),
        :global(.retail-compact-details .lead-calendar-picker .lead-date-picker-trigger svg) {
          color: #0e746b;
        }

        /* Steps 5, 6, 7 (Security Details, Insurance Details, Disbursement) — lockstep alignment, no middle divider lines */
        .retail-form-rows:not(.borrower-details-step) {
          display: flex;
          flex-direction: column;
          gap: 12px;
          min-height: 0;
        }
        .retail-form-panel .retail-section-header:not(.with-action):not(.beneficiary-details-heading) {
          display: none !important;
        }
        .retail-form-panel .retail-section-header.with-action {
          justify-content: flex-end !important;
          margin: 0 0 8px !important;
          padding: 0 !important;
          border-bottom: 0 !important;
        }
        .retail-form-panel .retail-section-header.with-action > div:first-child {
          display: none !important;
        }
        .retail-form-panel .retail-section-header.beneficiary-details-heading {
          margin: 6px 0 0 !important;
          padding: 0 !important;
          border-bottom: 0 !important;
        }
        .retail-form-panel .retail-section-header.beneficiary-details-heading .retail-section-title {
          margin: 0;
          color: #0f2f52;
          font-size: 13.5px;
          font-weight: 700;
          text-align: left;
        }
        .retail-form-rows:not(.borrower-details-step) > .retail-grid,
        .retail-form-rows:not(.borrower-details-step) > .retail-grid.four-column,
        .retail-form-rows:not(.borrower-details-step) > .retail-grid.three-equal-spread {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          align-items: start;
          column-gap: 18px;
          row-gap: 12px;
          margin: 0 !important;
          padding: 0 !important;
          border-top: 0 !important;
        }
        .retail-form-rows:not(.borrower-details-step) > .retail-grid.security-address-row {
          grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        }
        .retail-form-rows:not(.borrower-details-step) > .retail-grid > .span-two {
          grid-column: auto;
        }
        :global(.retail-form-rows:not(.borrower-details-step) .retail-field) {
          display: grid;
          grid-template-columns: 162px minmax(0, 1fr);
          grid-template-rows: auto auto;
          align-items: center;
          column-gap: 10px;
          row-gap: 2px;
          min-width: 0;
          min-height: 0;
        }
        :global(.retail-form-rows:not(.borrower-details-step) .retail-field-label) {
          grid-column: 1;
          grid-row: 1;
          display: flex !important;
          align-items: center !important;
          justify-content: flex-end !important;
          gap: 2px !important;
          width: 100%;
          margin: 0;
          padding: 0;
          color: #163a5f;
          text-align: right !important;
          font-size: 13px !important;
          font-weight: 700 !important;
          line-height: 1.2;
          white-space: nowrap;
        }
        :global(.retail-form-rows:not(.borrower-details-step) .retail-required) {
          color: #c62828;
          font-weight: 700;
        }
        :global(.retail-form-rows:not(.borrower-details-step) .retail-field > .retail-input-control),
        :global(.retail-form-rows:not(.borrower-details-step) .retail-field > .retail-select-wrapper),
        :global(.retail-form-rows:not(.borrower-details-step) .retail-field > .lead-calendar-picker),
        :global(.retail-form-rows:not(.borrower-details-step) .retail-field > .retail-file-picker) {
          grid-column: 2;
          grid-row: 1;
          width: 100%;
          min-width: 0;
        }
        :global(.retail-form-rows:not(.borrower-details-step) .retail-field > .retail-field-error-text) {
          grid-column: 2;
          grid-row: 2;
          height: auto;
          min-height: 0;
          line-height: 1.2;
          margin: 1px 0 0;
          font-size: 11px;
          white-space: normal;
        }
        :global(.retail-form-rows:not(.borrower-details-step) .retail-input-control),
        :global(.retail-form-rows:not(.borrower-details-step) .retail-select-control),
        :global(.retail-form-rows:not(.borrower-details-step) .lead-calendar-picker .lead-date-picker-trigger),
        :global(.retail-form-rows:not(.borrower-details-step) .retail-file-picker) {
          box-sizing: border-box;
          width: 100%;
          height: 36px;
          min-height: 36px;
          padding: 0 12px;
          border: 1px solid #9ab1c4;
          border-radius: 5px;
          background: #ffffff;
          color: #163a5f;
          font-size: 13px;
          font-weight: 400;
          box-shadow: none;
        }
        :global(.retail-form-rows:not(.borrower-details-step) .retail-file-picker) {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 12px;
          cursor: pointer;
          overflow: hidden;
        }
        :global(.retail-form-rows:not(.borrower-details-step) .retail-file-picker span) {
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        :global(.retail-form-rows:not(.borrower-details-step) .retail-input-control:focus),
        :global(.retail-form-rows:not(.borrower-details-step) .retail-select-control:focus),
        :global(.retail-form-rows:not(.borrower-details-step) .lead-calendar-picker .lead-date-picker-trigger:focus) {
          border-color: #2e5f8a;
          box-shadow: 0 0 0 2px rgba(46, 95, 138, 0.14);
          outline: none;
        }
        :global(.retail-form-rows:not(.borrower-details-step) .retail-select-chevron),
        :global(.retail-form-rows:not(.borrower-details-step) .lead-calendar-picker .lead-date-picker-trigger svg) {
          color: #0e746b;
        }

        /* Responsive adjustments */
        @media (max-width: 1180px) {
          .borrower-details-step > .retail-grid,
          .borrower-details-step > .retail-grid.four-column,
          .borrower-details-step > .retail-grid.borrower-details-grid,
          .retail-compact-details > .retail-grid,
          .retail-compact-details > .retail-grid.four-column,
          .retail-form-rows:not(.borrower-details-step) > .retail-grid,
          .retail-form-rows:not(.borrower-details-step) > .retail-grid.four-column,
          .retail-form-rows:not(.borrower-details-step) > .retail-grid.three-equal-spread {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            column-gap: 18px;
          }
        }
        @media (max-width: 720px) {
          .borrower-details-step > .retail-grid,
          .borrower-details-step > .retail-grid.four-column,
          .borrower-details-step > .retail-grid.borrower-details-grid,
          .retail-compact-details > .retail-grid,
          .retail-compact-details > .retail-grid.four-column,
          .retail-form-rows:not(.borrower-details-step) > .retail-grid,
          .retail-form-rows:not(.borrower-details-step) > .retail-grid.four-column,
          .retail-form-rows:not(.borrower-details-step) > .retail-grid.three-equal-spread,
          .retail-form-rows:not(.borrower-details-step) > .retail-grid.security-address-row {
            grid-template-columns: minmax(0, 1fr) !important;
          }
          :global(.borrower-details-step .retail-field),
          :global(.retail-compact-details .retail-field),
          :global(.retail-form-rows:not(.borrower-details-step) .retail-field) {
            grid-template-columns: 140px minmax(0, 1fr);
            column-gap: 10px;
          }
        }
        @media (max-width: 520px) {
          .retail-form-panel {
            padding: 14px 12px;
            border-radius: 0 0 6px 6px;
          }
          :global(.borrower-details-step .retail-field),
          :global(.retail-compact-details .retail-field),
          :global(.retail-form-rows:not(.borrower-details-step) .retail-field) {
            grid-template-columns: minmax(0, 1fr);
          }
          :global(.borrower-details-step .retail-field-label),
          :global(.borrower-details-step .borrower-title-field .retail-field-label),
          :global(.retail-compact-details .retail-field-label),
          :global(.retail-form-rows:not(.borrower-details-step) .retail-field-label) {
            justify-content: flex-start !important;
            text-align: left !important;
          }
          :global(.borrower-details-step .retail-field > .retail-input-control),
          :global(.borrower-details-step .retail-field > .retail-select-wrapper),
          :global(.borrower-details-step .retail-field > .lead-calendar-picker),
          :global(.borrower-details-step .retail-field > .retail-file-picker),
          :global(.borrower-details-step .retail-field > .retail-field-error-text),
          :global(.retail-compact-details .retail-field > .retail-input-control),
          :global(.retail-compact-details .retail-field > .retail-select-wrapper),
          :global(.retail-compact-details .retail-field > .lead-calendar-picker),
          :global(.retail-compact-details .retail-field > .retail-file-picker),
          :global(.retail-compact-details .retail-field > .retail-field-error-text),
          :global(.retail-form-rows:not(.borrower-details-step) .retail-field > .retail-input-control),
          :global(.retail-form-rows:not(.borrower-details-step) .retail-field > .retail-select-wrapper),
          :global(.retail-form-rows:not(.borrower-details-step) .retail-field > .lead-calendar-picker),
          :global(.retail-form-rows:not(.borrower-details-step) .retail-field > .retail-file-picker),
          :global(.retail-form-rows:not(.borrower-details-step) .retail-field > .retail-field-error-text) {
            grid-column: 1;
            grid-row: auto;
          }
        }

        /* Match Customer Onboarding typography without changing layout or behavior. */
        :global(.retail-form-page),
        :global(.retail-form-page *),
        :global(.retail-form-page *::before),
        :global(.retail-form-page *::after) {
          font-family: "DM Sans", sans-serif !important;
        }

        :global(.retail-form-page .retail-field-label),
        :global(.retail-form-page .borrower-title-field .retail-field-label),
        :global(.retail-form-page .retail-form-panel .retail-field-label),
        :global(.retail-form-page .borrower-details-step .retail-field-label),
        :global(.retail-form-page .retail-compact-details .retail-field-label),
        :global(.retail-form-page .retail-form-rows:not(.borrower-details-step) .retail-field-label) {
          color: #244e6c !important;
          font-size: 11px !important;
          font-weight: 700 !important;
        }

        :global(.retail-form-page .retail-input-control),
        :global(.retail-form-page .retail-select-control),
        :global(.retail-form-page .lead-date-picker-trigger),
        :global(.retail-form-page textarea),
        :global(.retail-form-page input),
        :global(.retail-form-page select) {
          color: #182b3e !important;
          font-size: 12.5px !important;
          font-weight: 400 !important;
        }
      `}</style>
    </AppShell>
  );
}
