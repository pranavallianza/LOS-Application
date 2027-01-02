'use client';

import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
} from 'lucide-react';
import { State } from 'country-state-city';
import LeadDatePicker from './LeadDatePicker';
import { getRetailLookups } from '../services/retail_lead_management';
import { getUserProfile } from '../services/user_profile';
import { getProductManagementProducts } from '../services/productManagement';

/*
const verhoeffMultiplication = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

const verhoeffPermutation = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

const hasValidAadhaarChecksum = (value) => {
  let checksum = 0;
  const digits = value.split('').reverse().map(Number);

  digits.forEach((digit, index) => {
    checksum = verhoeffMultiplication[checksum][verhoeffPermutation[index % 8][digit]];
  });

  return checksum === 0;
};
*/

const normalizePan = (value) => {
  let pan = '';

  for (const character of value.toUpperCase().replace(/[^A-Z0-9]/g, '')) {
    const position = pan.length;
    const expectedPattern = position < 5 || position === 9 ? /^[A-Z]$/ : /^[0-9]$/;

    if (expectedPattern.test(character)) pan += character;
    if (pan.length === 10) break;
  }

  return pan;
};

const getAgeFromDob = (dateString) => {
  if (!dateString) return '';
  const dob = new Date(dateString);
  if (Number.isNaN(dob.getTime())) return '';

  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age -= 1;
  }

  return age;
};

const getTodayInputDate = () => {
  const today = new Date();
  const localDate = new Date(today.getTime() - today.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 10);
};

const normalizeLookupValue = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const getLoginBranchName = (profile) => {
  const loginBranch = profile?.login_branch;
  const branch = profile?.branch;
  const values = [
    typeof loginBranch === 'string' ? loginBranch : '',
    loginBranch?.branch_name,
    loginBranch?.branchName,
    loginBranch?.name,
    profile?.login_branch_name,
    profile?.loginBranch,
    profile?.loginBranchName,
    profile?.branch_name,
    profile?.branchName,
    typeof branch === 'string' ? branch : '',
    branch?.branch_name,
    branch?.branchName,
    branch?.name,
  ];
  return values.find((value) => typeof value === 'string' && value.trim())?.trim() || '';
};
const getStatusLookupOptions = (lookups) => {
  const statusLookup = (lookups || []).find((lookup) =>
    normalizeLookupValue(lookup.name) === 'status' || String(lookup.code || '') === '301001');
  return (statusLookup?.subLookups || [])
    .filter((option) => String(option.status || '').toUpperCase() !== 'INACTIVE')
    .slice()
    .sort((left, right) => (left.displayOrder ?? 0) - (right.displayOrder ?? 0));
};
const resolveStatusCode = (value, options) => {
  const rawValue = String(value || '').trim();
  if (!rawValue) return '';
  const exactMatch = options.find((option) =>
    String(option.code || option.sub_lookup_code || option.subLookupCode || '') === rawValue
    || normalizeLookupValue(option.name) === normalizeLookupValue(rawValue)
    || normalizeLookupValue(option.description) === normalizeLookupValue(rawValue));
  if (exactMatch) {
    return exactMatch.code || exactMatch.sub_lookup_code || exactMatch.subLookupCode || rawValue;
  }
  const valueToken = normalizeLookupValue(rawValue);
  const canonicalStatus = ['new', 'pending'].includes(valueToken) ? 'entered' : valueToken;
  const matches = options.filter((option) => {
    const optionName = normalizeLookupValue(option.name);
    const optionDescription = normalizeLookupValue(option.description);
    return optionName === canonicalStatus
      || optionDescription === canonicalStatus
      || (canonicalStatus === 'entered' && optionName.length >= 3 && canonicalStatus.startsWith(optionName));
  });
  const matched = matches.length === 1 ? matches[0] : undefined;
  return matched?.code || matched?.sub_lookup_code || matched?.subLookupCode || rawValue;
};
const lookupNamesByField = {
  namePrefix: ['Title', 'Name Prefix', 'Salutation'],
  residentialStatus: ['Residential Status'],
  gender: ['Gender'],
  maritalStatus: ['Marital Status'],
  addressType: ['Address Type'],
  loanProductType: ['Loan Product Type', 'Loan Product'],
  loanPurpose: ['Loan Purpose', 'Purpose of Loan'],
  tenureUnit: ['Unit', 'Tenure Unit', 'Tenure'],
  occupation: ['Occupation'],
  employerType: ['Employer Type'],
  employmentType: ['Employment Type'],
  acquisitionChannel: ['Acquisition Channel', 'Lead Acquisition Channel'],
};
const isBasicAadhaarNumber = (value) => /^[0-9]{12}$/.test(value);
const EMAIL_PATTERN = '[^\\s@]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+[A-Za-z]{2,63}';
const INDIAN_STATE_NAMES = State.getStatesOfCountry('IN')
  .map(({ name }) => name)
  .sort((left, right) => left.localeCompare(right));
const normalizeTitle = (title) => {
  const value = String(title || '').trim();
  const normalizedTitle = value.toLowerCase().replace(/\.$/, '');
  return { mr: 'Mr.', ms: 'Ms.', mrs: 'Mrs.' }[normalizedTitle] || value;
};
const titleGender = (title) => {
  const normalizedTitle = String(title || '').trim().toLowerCase().replace(/\.$/, '');
  if (normalizedTitle === 'mr') return 'Male';
  if (['ms', 'mrs', 'miss'].includes(normalizedTitle)) return 'Female';
  return '';
};
const creditFacilityFields = {
  existingBankCreditFacilities: [
    ['accountNumber', 'Account Number'],
    ['loanType', 'Loan Type'],
    ['limit', 'Limit'],
    ['emi', 'EMI'],
    ['outstanding', 'Outstanding'],
    ['dpd', 'DPD'],
    ['accountStatus', 'A/c Status'],
  ],
  otherBankCreditFacilities: [
    ['bankName', 'Bank Name'],
    ['accountNumber', 'Account Number'],
    ['loanType', 'Loan Type'],
    ['limit', 'Limit'],
    ['emi', 'EMI'],
    ['outstanding', 'Outstanding'],
  ],
};
const getCreditAccountError = (value) => {
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (!/^\d+$/.test(text)) return 'Account Number must contain numeric digits only.';
  if (text.length < 9 || text.length > 18) return 'Account Number must contain 9 to 18 digits.';
  return '';
};
const getBankNameError = (value) => {
  const text = String(value ?? '').trim();
  if (!text) return '';
  return /^[\p{L} ]+$/u.test(text) ? '' : 'Bank Name must contain letters and spaces only.';
};
const addressFields = [
  ['addressType', 'Address Type'],
  ['flatBuildingName', 'Flat / Building'],
  ['streetRoad', 'Street / Road'],
  ['landmark', 'Landmark'],
  ['city', 'City'],
  ['state', 'State'],
  ['pinCode', 'PIN Code'],
];
const numericCreditFacilityFields = new Set(['limit', 'emi', 'outstanding', 'dpd']);
const getCreditFacilityError = (collection, facility) => {
  const missing = creditFacilityFields[collection]
    .filter(([field]) => !String(facility[field] ?? '').trim())
    .map(([, label]) => label);
  const invalidNumbers = creditFacilityFields[collection]
    .filter(([field]) => numericCreditFacilityFields.has(field))
    .filter(([field]) => {
      const value = String(facility[field] ?? '').trim();
      const numberPattern = field === 'dpd' ? /^\d+$/ : /^\d+(?:\.\d{1,2})?$/;
      return value && (!numberPattern.test(value) || !Number.isFinite(Number(value)));
    })
    .map(([, label]) => label);
  const bankNameError = collection === 'otherBankCreditFacilities'
    ? getBankNameError(facility.bankName)
    : '';
  const accountNumberError = getCreditAccountError(facility.accountNumber);

  if (!missing.length && !invalidNumbers.length && !bankNameError && !accountNumberError) return '';
  return [
    missing.length ? `Complete ${missing.join(', ')}.` : '',
    invalidNumbers.length ? `Enter valid non-negative numbers for ${invalidNumbers.join(', ')}.` : '',
    bankNameError,
    accountNumberError,
  ].filter(Boolean).join(' ');
};
const getAddressError = (address) => {
  return addressFields
    .map(([field, label]) => getAddressFieldError(field, address[field], label))
    .filter(Boolean)
    .join(' ');
};
const getAddressFieldError = (field, value, label) => {
  const text = String(value ?? '').trim();
  if (!text) return `${label} is required.`;
  if (field === 'pinCode' && !/^\d{6}$/.test(text)) return 'Enter a valid 6-digit PIN code.';
  if (['city', 'state', 'addressType'].includes(field) && !/^[\p{L}\p{M}]+(?:[ .'-][\p{L}\p{M}]+)*$/u.test(text)) {
    return `Enter a valid ${label.toLowerCase()} using letters, spaces, hyphens, or apostrophes.`;
  }
  if (['flatBuildingName', 'streetRoad', 'landmark'].includes(field) && !/^[\p{L}\p{M}0-9]+(?:[ .,'#/&()-]+[\p{L}\p{M}0-9]+)*\)?$/u.test(text)) {
    // Words and numbers joined by separators, which may repeat: "Flat 12, Lotus Residency", "Plot 4/B".
    return `Enter a valid ${label.toLowerCase()}.`;
  }
  if (text.length > (field === 'streetRoad' ? 150 : 100)) return `${label} must be no more than ${field === 'streetRoad' ? 150 : 100} characters.`;
  return '';
};
const addressFieldAriaLabels = {
  addressType: 'type',
  flatBuildingName: 'flat or building',
  streetRoad: 'street or road',
  landmark: 'landmark',
  city: 'city',
  state: 'state',
  pinCode: 'PIN code',
};
const focusInvalidAddressField = (index, address) => {
  const [field] = addressFields.find(([key, label]) => getAddressFieldError(key, address[key], label)) || [];
  if (!field) return;
  document.querySelectorAll('.lead-address-row')[index]
    ?.querySelector(`[aria-label="Address ${index + 1} ${addressFieldAriaLabels[field]}"]`)
    ?.focus();
};
const createAddressDetailsRow = () => ({
  addressType: '',
  flatBuildingName: '',
  streetRoad: '',
  landmark: '',
  city: '',
  state: '',
  pinCode: '',
});
const createCreditFacilityRow = () => ({
  bankName: '',
  accountNumber: '',
  loanType: '',
  limit: '',
  emi: '',
  outstanding: '',
  dpd: '',
  accountStatus: '',
  statementRequested: false,
});

const getCustomerTypeFromAge = (age) => {
  if (age === '' || age === null || Number.isNaN(Number(age))) return '';
  if (Number(age) < 18) return 'Minor';
  if (Number(age) >= 60) return 'Senior Citizen';
  return 'Normal';
};

// Gross income is entered per month but stored on the lead as annualIncome (per year),
// which onboarding and loan eligibility (÷ 12) read as an annual figure.
function monthlyToAnnualIncome(monthly) {
  const text = String(monthly ?? '').trim();
  if (!text || !Number.isFinite(Number(text))) return text;
  return (Math.round(Number(text) * 12 * 100) / 100).toFixed(2);
}

function annualToMonthlyIncome(annual) {
  const text = String(annual ?? '').trim();
  if (!text || !Number.isFinite(Number(text))) return text;
  return String(Math.round((Number(text) / 12) * 100) / 100);
}

const initialForm = {
  namePrefix: '',
  firstName: '',
  middleName: '',
  lastName: '',
  dateOfBirth: '',
  passportExpiryDate: '',
  age: '',
  customerType: '',
  mobileNumber: '',
  email: '',
  otpNumber: '',
  panOtpNumber: '',
  otpSent: false,
  panCard: '',
  aadhaarCard: '',
  branch: '',
  addressDetails: [createAddressDetailsRow()],
  residentialStatus: '',
  gender: '',
  maritalStatus: '',
  passportNo: '',
  dependents: '',
  loanProductType: '',
  loanAmount: '',
  emiBounce: '',
  noOfBounce: '',
  interestRate: '',
  loanPurpose: '',
  otherLoanPurpose: '',
  securityAmount: '',
  tenure: '',
  tenureUnit: '',
  instalments: '',
  collateral: '',
  employmentType: '',
  occupation: '',
  employerType: '',
  yearsOfService: '',
  incomeSource: '',
  annualIncome: '',
  designation: '',
  employerName: '',
  empEmailId: '',
  location: '',
  state: '',
  takeHomePay: '',
  deductions: '',
  bankName: '',
  primaryBankAccount: '',
  existingBankCreditFacilities: [createCreditFacilityRow()],
  otherBankCreditFacilities: [createCreditFacilityRow()],
  acquisitionChannel: '',
  referralDate: '',
  partnerId: '',
  partnerName: '',
  employeeId: '',
  employeeName: '',
  status: 'Entered',
};

const getLeadFormValues = (lead) => {
  if (!lead) return initialForm;

  const rawNameParts = String(lead.customerName || lead.name || '').trim().split(/\s+/).filter(Boolean);
  const inferredTitle = /^(mr\.?|mrs\.?|ms\.?|miss|dr\.?)$/i.test(rawNameParts[0] || '') ? rawNameParts[0] : '';
  const title = normalizeTitle(lead.namePrefix || lead.title || inferredTitle);
  const nameParts = inferredTitle && !lead.namePrefix && !lead.title ? rawNameParts.slice(1) : rawNameParts;
  const loanPurposeValue = lead.loanPurpose || lead.purposeOfLoan || '';
  return {
    ...initialForm,
    ...lead,
    namePrefix: title,
    gender: titleGender(title) || lead.gender || '',
    firstName: lead.firstName || nameParts[0] || '',
    middleName: lead.middleName || (nameParts.length > 2 ? nameParts.slice(1, -1).join(' ') : ''),
    lastName: lead.lastName || (nameParts.length > 1 ? nameParts[nameParts.length - 1] : ''),
    mobileNumber: lead.mobileNumber || lead.mobile || '',
    email: lead.email || lead.emailAddress || '',
    panCard: lead.panCard || lead.panNumber || '',
    aadhaarCard: lead.aadhaarCard || lead.aadhaarNumber || '',
    branch: lead.branch || lead.branchName || '',
    addressDetails: Array.isArray(lead.addressDetails)
      ? lead.addressDetails.map((address) => ({ ...createAddressDetailsRow(), ...address }))
      : initialForm.addressDetails.map((address) => ({ ...address })),
    passportNo: lead.passportNo || lead.passportNumber || '',
    dependents: lead.dependents ?? lead.numberOfDependents ?? '',
    loanProductType: lead.loanProductType || lead.product || '',
    loanAmount: lead.loanAmount || String(lead.amount || '').replace(/,/g, ''),
    emiBounce: lead.emiBounce ?? '',
    noOfBounce: lead.noOfBounce ?? '',
    loanPurpose: loanPurposeValue,
    otherLoanPurpose: lead.otherLoanPurpose || '',
    employmentType: lead.employmentType === 'Employee' ? 'Salaried' : lead.employmentType || '',
    instalments: lead.instalments ?? lead.numberOfInstalments ?? '',
    monthlyEmi: lead.monthlyEmi ?? lead.emi ?? '',
    collateral: lead.collateral ?? lead.downPaymentCollateral ?? '',
    occupation: lead.occupation || '',
    employerType: lead.employerType || '',
    yearsOfService: lead.yearsOfService ?? '',
    // The form shows gross income per month; the lead stores it per year.
    annualIncome: annualToMonthlyIncome(lead.annualIncome),
    empEmailId: lead.empEmailId || '',
    incomeSource: lead.incomeSource || lead.income_source || '',
    existingBankCreditFacilities: Array.isArray(lead.existingBankCreditFacilities)
      ? lead.existingBankCreditFacilities.map((facility) => ({ ...createCreditFacilityRow(), ...facility }))
      : Array.isArray(lead.creditFacilities)
        ? lead.creditFacilities.map((facility) => ({ ...createCreditFacilityRow(), ...facility }))
        : initialForm.existingBankCreditFacilities.map((facility) => ({ ...facility })),
    otherBankCreditFacilities: Array.isArray(lead.otherBankCreditFacilities)
      ? lead.otherBankCreditFacilities.map((facility) => ({ ...createCreditFacilityRow(), ...facility }))
      : initialForm.otherBankCreditFacilities.map((facility) => ({ ...facility })),
    takeHomePay: lead.takeHomePay ?? '',
    deductions: lead.deductions ?? lead.deductionsOrEmisPayable ?? '',
    primaryBankAccount: lead.primaryBankAccount || lead.accountNumber || '',
    acquisitionChannel: lead.acquisitionChannel || lead.source || '',
    referralDate: lead.referralDate || lead.date || '',
    partnerId: lead.partnerId || lead.sourcingAgentPartnerId || '',
    partnerName: lead.partnerName || lead.agentPartnerName || '',
    employeeId: lead.employeeId ?? '',
    employeeName: lead.employeeName ?? '',
    status: lead.status || lead.leadStatus || 'Entered',
  };
};

const steps = [
  { title: 'Personal Details' },
  { title: 'Address Details' },
  { title: 'Loan Details' },
  { title: 'Income Profile' },
  { title: 'Referral Details' },
];
const newLeadInlineStyles = `
.lead-full-page{padding:22px 24px 32px;color:#20383a}
.lead-full-page .lead-page-content{display:flex;flex-direction:column;width:100%;min-height:0}
.lead-full-page .lead-modal-header{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:16px 24px;background:#fff}
.lead-full-page .lead-modal-header h1{margin:0;color:#23474c;font:700 23px Manrope}
.lead-full-page .lead-modal-header p{margin:5px 0 0;color:#718284;font-size:11px;line-height:1.5}
.lead-full-page .lead-modal-close{display:grid;place-items:center;flex:none;width:34px;height:34px;border:1px solid #dbe5e2;border-radius:5px;background:#fff;color:#53696b;cursor:pointer}
.lead-full-page .lead-modal-close:hover{background:#f2f7f5;color:#176e67}
.lead-full-page .lead-form{display:block;min-height:0;overflow:visible;padding:0}
.lead-full-page .lead-onboarding-card{flex:1;padding:18px 26px 28px}
.lead-full-page .loan-stepper{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;padding:8px;border:1px solid #e4ece9;border-radius:12px;background:#f7faf8}
.lead-full-page .loan-step{min-width:0;min-height:50px;justify-content:flex-start;padding:8px 10px;border:1px solid transparent;border-radius:8px;background:transparent;cursor:pointer}
.lead-full-page .loan-step:disabled{cursor:default;opacity:.72}
.lead-full-page .loan-step.active{border-color:#c8e1d5;background:#fff;box-shadow:0 2px 8px rgba(29,59,48,.06);opacity:1}
.lead-full-page .loan-step.done{color:#267055;opacity:1}
.lead-full-page .loan-step-bubble{flex-basis:28px;width:28px;height:28px;border-color:#ccdad5;color:#59756c}
.lead-full-page .loan-step.active .loan-step-bubble{border-color:#368262;background:#368262;color:#fff;box-shadow:none}
.lead-full-page .loan-step-text{display:inline;white-space:normal;text-align:left;line-height:1.3;font-size:11px}
.lead-full-page .loan-step:not(:last-child)::after{display:none}
.lead-full-page .lead-step-panel{min-width:0;padding:0}
.lead-full-page .lead-step-panel>h2{margin:0 0 22px;padding-bottom:14px;border-bottom:1px solid #e9efed;color:#1d3b48;font:700 23px Manrope}
.lead-full-page .lead-personal-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:start;gap:15px 16px}
.lead-full-page .lead-name-combo{display:grid;grid-template-columns:76px minmax(0,1fr);align-items:end;gap:8px;min-width:0}
.lead-full-page .lead-personal-demographics{grid-column:1/-1;display:grid;grid-template-columns:minmax(0,1fr) minmax(72px,.42fr) minmax(0,1fr);gap:15px;width:min(100%,780px)}
.lead-full-page .lead-personal-demographics .lead-calendar-picker .lead-date-picker-trigger{box-sizing:border-box;width:100%;height:48px;min-height:48px;padding:0 14px;border:1px solid #d7e1e4;border-radius:8px;background:#f8fbfc;color:#1d3b48;font:inherit;font-size:13px}
.lead-full-page .lead-personal-demographics .lead-calendar-picker .lead-date-picker-trigger:focus-visible{border-color:#7ea2d9;outline:none;box-shadow:0 0 0 4px rgba(80,130,216,.08)}
.lead-full-page .lead-personal-actions{grid-column:1/-1;display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px}
.lead-full-page .lead-field{display:flex;min-width:0;flex-direction:column;gap:7px;color:#425a57;font-size:11px;font-weight:650}
.lead-full-page .lead-field span em{color:#bb4646;font-style:normal}
.lead-full-page .lead-step-panel input,.lead-full-page .lead-step-panel select{box-sizing:border-box;width:100%;min-width:0;height:44px;min-height:44px;padding:0 13px;border:1px solid #d8e2df;border-radius:8px;background:#fff;color:#1d3b48;font:inherit;font-size:13px;outline:none;transition:border-color .15s,box-shadow .15s}
.lead-full-page .lead-step-panel input:focus,.lead-full-page .lead-step-panel select:focus{border-color:#7ea2d9;box-shadow:0 0 0 4px rgba(80,130,216,.08)}
.lead-full-page .lead-step-panel input:disabled,.lead-full-page .lead-step-panel select:disabled{background:#f1f5f4;color:#839291;cursor:not-allowed;opacity:1}
.lead-full-page .lead-step-panel input[aria-invalid=true]{border-color:#bd4848;background:#fffafa}
.lead-full-page .lead-step-panel input[readonly]{background:#f4f7f6;color:#66797a}
.lead-full-page .lead-computed-field{background:#f4f7f6!important}
.lead-full-page .lead-personal-demographics input{height:48px}
.lead-full-page .lead-personal-actions button,.lead-full-page .lead-verify-button,.lead-full-page .lead-otp-verify,.lead-full-page .lead-income-consent{display:inline-flex;align-items:center;justify-content:center;min-height:36px;padding:0 11px;border:1px solid #cbded9;border-radius:5px;background:#f3f8f6;color:#226b62;font-size:10px;font-weight:700;cursor:pointer}
.lead-full-page .lead-personal-actions button:hover,.lead-full-page .lead-verify-button:hover,.lead-full-page .lead-otp-verify:hover,.lead-full-page .lead-income-consent:hover{background:#e7f2ee}
.lead-full-page .lead-identity-field,.lead-full-page .lead-otp-field{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:8px;min-width:0}
.lead-full-page .lead-inline-hint,.lead-full-page .lead-otp-message{grid-column:1/-1;margin:0;color:#718284;font-size:10px;font-weight:500;line-height:1.45}
.lead-full-page .lead-inline-hint-error{color:#aa3b3b}
.lead-full-page .lead-otp-field{grid-template-columns:minmax(0,1fr) auto}
.lead-full-page .lead-otp-verify:disabled{cursor:not-allowed;opacity:.55}
.lead-full-page .lead-step-panel>div[style*="grid-template-columns"]{gap:15px 16px!important}
.lead-full-page .lead-income-content{display:grid;gap:18px}
.lead-full-page .lead-income-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:end;gap:14px}
.lead-full-page .lead-income-actions{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.lead-full-page .lead-income-actions button{min-height:42px;padding:7px;border:1px solid #d8e4e1;border-radius:5px;background:#f7faf9;color:#53696b;font-size:10px;font-weight:650;line-height:1.3}
.lead-full-page .lead-referral-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:end;gap:14px 16px}
.lead-full-page .lead-referral-grid .lead-field input,.lead-full-page .lead-referral-grid .lead-field select{width:100%;height:44px;min-height:44px;padding:0 13px;border:1px solid #d8e2df;border-radius:8px;background:#fff;color:#1d3b48;font-size:13px}
.lead-full-page .lead-referral-grid .lead-referral-date input[type=date]{display:block;box-sizing:border-box;width:100%;min-width:0;max-width:100%;padding:0 8px}
.lead-full-page .lead-referral-partner-name{max-width:250px}
.lead-full-page .lead-data-table-wrap{max-width:100%;overflow-x:auto}
.lead-full-page .lead-data-table{width:100%;min-width:880px;border-collapse:collapse;border:1px solid #dbe2e6;background:#fff}
.lead-full-page .lead-data-table th,.lead-full-page .lead-data-table td{padding:10px 12px;border:1px solid #dfe6ea;text-align:left;vertical-align:middle;font-size:12px;color:#2e4652}
.lead-full-page .lead-data-table th{background:#f3f7f8;font-weight:700}
.lead-full-page .lead-data-table tbody tr:nth-child(even){background:#fafcfd}
.lead-full-page .lead-data-table td input{width:100%;min-width:100px;min-height:38px;height:38px;padding:0 8px;border:1px solid #dfe8eb;border-radius:6px;background:#fff;color:#224250}
.lead-full-page .lead-data-table td button{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:32px;padding:0 8px;border:1px solid #d8e3e8;border-radius:6px;background:#f5f9fa;color:#31505d;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap}
.lead-full-page .lead-data-table td button:hover{background:#edf5f4}
.lead-full-page .lead-income-content .lead-income-table-wrap{max-width:100%;overflow:hidden}
.lead-full-page .lead-income-content .lead-income-table{width:100%;min-width:0;table-layout:fixed}
.lead-full-page .lead-income-content .lead-income-table th,.lead-full-page .lead-income-content .lead-income-table td{padding:7px 5px;font-size:10px;overflow-wrap:anywhere}
.lead-full-page .lead-income-content .lead-income-table th:first-child,.lead-full-page .lead-income-content .lead-income-table td:first-child{width:6%;text-align:center}
.lead-full-page .lead-income-content .lead-income-table td input{box-sizing:border-box;min-width:0;width:100%;height:34px;min-height:34px;padding:0 4px;font-size:10px}
.lead-full-page .lead-table-section{display:grid;gap:10px;min-width:0}
.lead-full-page .lead-table-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}
.lead-full-page .lead-table-heading h4{margin:0;color:#315456;font-size:12px;font-weight:750}
.lead-full-page .lead-table-add{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:34px;padding:0 10px;border:1px solid #cbded9;border-radius:5px;background:#f3f8f6;color:#226b62;font-size:10px;font-weight:700;cursor:pointer;white-space:nowrap}
.lead-full-page .lead-address-content,.lead-full-page .lead-credit-content{display:grid;gap:18px}
.lead-full-page .lead-address-rows{display:grid;gap:14px}
.lead-full-page .lead-address-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:end;gap:15px 16px;padding:16px;border:1px solid #dfe6ea;border-radius:8px;background:#fff}
.lead-full-page .lead-address-row .lead-address-street{grid-column:auto;width:100%}
.lead-full-page .lead-address-row>button{display:inline-flex;align-items:center;justify-content:center;justify-self:start;min-height:38px;padding:0 10px;border:1px solid #d8e3e8;border-radius:6px;background:#f5f9fa;color:#31505d;cursor:pointer}
.lead-full-page .lead-address-row>button:hover{background:#edf5f4}
.lead-full-page .lead-submit-error{margin:0 0 14px;padding:10px 12px;border:1px solid #efcaca;border-radius:5px;background:#fff5f5;color:#9d3030;font-size:12px;line-height:1.45}
.lead-full-page .lead-modal-footer{display:flex;justify-content:flex-end;gap:12px;margin-top:auto;padding-top:28px}
.lead-full-page .loan-form-actions{flex-direction:row;justify-content:space-between;padding-top:28px;gap:12px}
.lead-full-page .loan-form-actions .loan-back-button,.lead-full-page .loan-form-actions .loan-continue-button{height:46px;min-width:130px;padding:0 16px;border-radius:8px;font-size:13px}
@media(max-width:920px){.lead-full-page .loan-form-actions{flex-direction:row}}
@media(max-width:760px){.lead-full-page .loan-stepper{display:flex;overflow-x:auto;gap:6px;padding:6px}.lead-full-page .loan-step{flex:0 0 auto;min-width:132px;gap:6px;padding:7px}.lead-full-page .lead-step-text{font-size:10px}}
@media(max-width:760px){.lead-full-page{padding:14px 16px 24px}.lead-full-page .lead-page-content{width:100%}.lead-full-page .lead-onboarding-card{padding:14px 14px 20px}.lead-full-page .loan-stepper{gap:8px}.lead-full-page .loan-step{gap:6px}.lead-full-page .loan-step:not(:last-child)::after{width:12px;margin-left:4px}.lead-full-page .loan-step-text{font-size:10px}.lead-full-page .lead-personal-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}.lead-full-page .lead-personal-demographics{grid-template-columns:minmax(0,1.2fr) minmax(65px,.5fr) minmax(0,1fr);gap:10px}.lead-full-page .lead-income-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.lead-full-page .lead-referral-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.lead-full-page .lead-income-actions{grid-template-columns:repeat(2,minmax(0,1fr))}.lead-full-page .lead-address-row{grid-template-columns:repeat(2,minmax(0,1fr))}.lead-full-page .lead-income-table th,.lead-full-page .lead-income-table td{padding:5px 2px;font-size:9px}.lead-full-page .lead-income-table td input{height:30px;min-height:30px;padding:0 2px;font-size:9px}.lead-full-page .lead-modal-footer{flex-direction:row;flex-wrap:wrap;justify-content:flex-end}.lead-full-page .lead-modal-footer button{width:auto}}
@media(max-width:480px){.lead-full-page .lead-personal-grid,.lead-full-page .lead-referral-grid,.lead-full-page .lead-income-grid,.lead-full-page .lead-address-row{grid-template-columns:1fr}.lead-full-page .lead-name-combo{grid-template-columns:70px minmax(0,1fr)}.lead-full-page .lead-personal-demographics{grid-template-columns:1fr;width:100%}.lead-full-page .lead-personal-demographics,.lead-full-page .lead-identity-field{grid-column:1}.lead-full-page .lead-personal-actions{grid-column:1;justify-content:stretch}.lead-full-page .lead-personal-actions button{flex:1}.lead-full-page .lead-income-grid .lead-income-employer{grid-column:auto}.lead-full-page .lead-modal-footer{flex-wrap:wrap}.lead-full-page .lead-save-btn,.lead-full-page .lead-previous-btn{flex:1}.lead-full-page .lead-mobile-field,.lead-full-page .lead-identity-field,.lead-full-page .lead-otp-field{grid-template-columns:1fr}.lead-full-page .lead-verify-button,.lead-full-page .lead-otp-verify{width:100%}}
.lead-full-page{min-height:100vh;background:#f6f9f8;color:#233c3a}
.lead-full-page>.loan-onboarding-heading{max-width:1320px;margin:0 auto 18px!important}
.lead-full-page .lead-page-content{max-width:1320px;margin:0 auto}
.lead-full-page .loan-application-card.lead-onboarding-card{padding:20px 30px 24px;border:1px solid #d5e2de;border-radius:12px;background:#fff;box-shadow:0 8px 26px rgba(28,66,55,.045)}
.lead-full-page .loan-stepper{display:flex;align-items:center;gap:8px;overflow-x:auto;margin:0 0 20px;padding:5px 0 16px;border:0;border-bottom:1px solid #dce7e3;border-radius:0;background:transparent;scrollbar-width:thin}
.lead-full-page .loan-step{display:inline-flex;flex:0 0 auto;align-items:center;gap:7px;min-height:36px;padding:5px 11px;border:1px solid #d9e4e0;border-radius:999px;background:#fff;color:#5a716c;opacity:1}
.lead-full-page .loan-step:disabled{opacity:.68}
.lead-full-page .loan-step.active{border-color:#128277;background:#eaf6f3;color:#08776e;box-shadow:none}
.lead-full-page .loan-step.done{border-color:#b9d8cd;background:#f3faf7;color:#267055}
.lead-full-page .loan-step-bubble{flex:0 0 22px;width:22px;height:22px;border-color:#d3e2dd;background:#fff;color:#168277}
.lead-full-page .loan-step.active .loan-step-bubble{border-color:#128277;background:#128277;color:#fff}
.lead-full-page .loan-step-text{font-size:11px;font-weight:650;white-space:nowrap}
.lead-full-page .lead-step-panel>h2{margin:0 0 18px;padding:0 0 12px;border-bottom:1px solid #dce7e3;color:#183b3b;font-size:17px;font-weight:700;line-height:1.35}
.lead-full-page .lead-personal-grid{grid-template-columns:repeat(4,minmax(0,1fr));align-items:start;gap:16px 20px}
.lead-full-page .lead-personal-grid>.lead-name-combo{display:contents}
.lead-full-page .lead-personal-grid>.lead-field,.lead-full-page .lead-personal-grid>.lead-identity-field,.lead-full-page .lead-personal-grid>.lead-otp-field{grid-column:span 2}
.lead-full-page .lead-personal-grid>.lead-name-combo>.lead-field{grid-column:auto}
.lead-full-page .lead-personal-demographics{width:100%;max-width:none;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.lead-full-page .lead-personal-actions{grid-column:3/5;grid-row:2;align-self:end;justify-content:flex-end;align-items:center}
.lead-full-page .lead-field{gap:6px;color:#405b57;font-size:11px;font-weight:650}
.lead-full-page .lead-step-panel input,.lead-full-page .lead-step-panel select{box-sizing:border-box;height:40px;min-height:40px;border-color:#d4e0dc;border-radius:6px;background:#fff;font-size:12px}
.lead-full-page .lead-step-panel input:focus,.lead-full-page .lead-step-panel select:focus{border-color:#16877b;box-shadow:0 0 0 3px rgba(22,135,123,.12)}
.lead-full-page .lead-step-panel input[readonly],.lead-full-page .lead-computed-field{border-color:#59635f;background:#fff!important;color:#60736e}
.lead-full-page .lead-personal-demographics .lead-calendar-picker .lead-date-picker-trigger{height:40px;min-height:40px;padding:0 12px;border-color:#d4e0dc;border-radius:6px;background:#fff;font-size:12px}
.lead-full-page .lead-identity-field,.lead-full-page .lead-otp-field{grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:end}
.lead-full-page .lead-personal-actions button,.lead-full-page .lead-verify-button,.lead-full-page .lead-otp-verify,.lead-full-page .lead-income-consent{min-height:34px;padding:0 12px;border-color:#b9d8d1;border-radius:6px;background:#eef7f4;color:#14766c;font-size:11px}
.lead-full-page .lead-personal-actions button:hover,.lead-full-page .lead-verify-button:hover,.lead-full-page .lead-otp-verify:hover,.lead-full-page .lead-income-consent:hover{background:#e2f1ec}
.lead-full-page .lead-address-row{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;padding:18px;border-color:#e0e9e6;border-radius:9px;background:#fbfdfc}
.lead-full-page .lead-address-row .lead-address-street{grid-column:auto}
.lead-full-page .lead-address-content,.lead-full-page .lead-credit-content,.lead-full-page .lead-income-content{gap:20px}
.lead-full-page .lead-income-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:16px 20px}
.lead-full-page .lead-referral-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 20px}
.lead-full-page .lead-referral-grid .lead-referral-partner-name{max-width:none}
.lead-full-page .lead-step-panel>div[style*="grid-template-columns: repeat(2"]{gap:16px 20px!important}
.lead-full-page .lead-step-panel>div[style*="grid-template-columns: 1fr 120px"]{grid-template-columns:minmax(0,1fr) 120px!important}
.lead-full-page .lead-table-section{gap:12px;padding:16px;border:1px solid #e0e9e6;border-radius:9px;background:#fff}
.lead-full-page .lead-table-heading h4{color:#315653;font-size:13px}
.lead-full-page .lead-table-add{min-height:34px;border-radius:6px;font-size:11px}
.lead-full-page .lead-data-table{border-color:#e0e8e5;border-radius:6px}
.lead-full-page .lead-data-table th,.lead-full-page .lead-data-table td{padding:9px 10px;border-color:#e5ece9;font-size:11px}
.lead-full-page .lead-data-table th{background:#f3f8f6;color:#4b6560}
.lead-full-page .lead-data-table td input{box-sizing:border-box;min-height:34px;height:34px;border-radius:5px;font-size:11px}
.lead-full-page .lead-income-content .lead-income-table th,.lead-full-page .lead-income-content .lead-income-table td{padding:7px 5px;font-size:10px}
.lead-full-page .lead-modal-footer{justify-content:space-between;align-items:center;margin-top:22px;padding-top:16px;border-top:1px solid #e2ebe7}
.lead-full-page .loan-form-actions .loan-back-button,.lead-full-page .loan-form-actions .loan-continue-button{height:38px;min-width:104px;border-radius:6px;font-size:12px}
.lead-full-page .loan-form-actions .loan-continue-button{border-color:#117d73;background:#117d73;box-shadow:none}
.lead-full-page .loan-form-actions .loan-back-button{border-color:#d4e0dc;background:#fff;color:#47615c}
@media(max-width:900px){.lead-full-page>.loan-onboarding-heading,.lead-full-page .lead-page-content{max-width:100%}.lead-full-page .loan-application-card.lead-onboarding-card{padding:20px 26px 22px}.lead-full-page .lead-step-panel{padding:0 6px}.lead-full-page .lead-personal-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.lead-full-page .lead-personal-grid>.lead-name-combo{display:grid;grid-column:1/-1;grid-template-columns:72px minmax(0,1fr)}.lead-full-page .lead-personal-grid>.lead-personal-actions{grid-column:1/-1;grid-row:auto}.lead-full-page .lead-personal-demographics{grid-template-columns:repeat(3,minmax(0,1fr))}.lead-full-page .lead-income-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:560px){.lead-full-page{padding:14px 12px 24px}.lead-full-page .loan-application-card.lead-onboarding-card{padding:18px 18px 20px}.lead-full-page .lead-step-panel{padding:0}.lead-full-page .loan-stepper{gap:6px;margin-bottom:16px;padding-top:5px}.lead-full-page .loan-step{min-height:34px;padding:5px 9px}.lead-full-page .lead-step-panel>h2{font-size:16px}.lead-full-page .lead-personal-grid,.lead-full-page .lead-income-grid,.lead-full-page .lead-referral-grid,.lead-full-page .lead-address-row{grid-template-columns:1fr;gap:13px}.lead-full-page .lead-personal-grid>.lead-name-combo{display:grid;grid-column:1/-1;grid-row:auto;grid-template-columns:72px minmax(0,1fr);gap:10px}.lead-full-page .lead-personal-grid>.lead-field,.lead-full-page .lead-personal-grid>.lead-identity-field,.lead-full-page .lead-personal-grid>.lead-otp-field,.lead-full-page .lead-personal-grid>.lead-personal-actions{grid-column:1/-1;grid-row:auto}.lead-full-page .lead-personal-demographics{grid-template-columns:1fr}.lead-full-page .lead-personal-actions{justify-content:stretch}.lead-full-page .lead-personal-actions button{flex:1;min-width:0!important;padding:0 8px!important}.lead-full-page .lead-table-section{padding:12px}.lead-full-page .lead-table-heading{align-items:flex-start;flex-wrap:wrap}.lead-full-page .lead-income-content .lead-income-table{min-width:740px}.lead-full-page .lead-step-panel .lead-otp-field .lead-field input{width:100%}.lead-full-page .loan-form-actions .loan-back-button,.lead-full-page .loan-form-actions .loan-continue-button{min-width:90px}}
.lead-full-page{padding-left:48px;padding-right:48px}
.lead-full-page .loan-application-card.lead-onboarding-card{padding:22px 68px 26px}
.lead-full-page .lead-step-panel{padding:0 10px}
.lead-full-page .loan-stepper{margin-top:5px;padding-top:6px}
.lead-full-page .lead-personal-grid,.lead-full-page .lead-income-grid,.lead-full-page .lead-referral-grid,.lead-full-page .lead-address-row{row-gap:20px;column-gap:24px}
.lead-full-page .lead-personal-demographics{gap:20px}
.lead-full-page .lead-name-combo{column-gap:24px}
.lead-full-page .lead-step-panel>div[style*="grid-template-columns"]{gap:20px!important}
.lead-full-page .lead-address-row{padding:20px}
.lead-full-page .lead-step-panel input,.lead-full-page .lead-step-panel select,.lead-full-page .lead-personal-demographics .lead-calendar-picker .lead-date-picker-trigger,.lead-full-page .lead-data-table td input{border-color:rgba(0,0,0,.8)}
.lead-full-page .lead-step-panel input:focus,.lead-full-page .lead-step-panel select:focus,.lead-full-page .lead-personal-demographics .lead-calendar-picker .lead-date-picker-trigger:focus-visible{border-color:#08796f}
.lead-full-page .lead-step-panel input[name="age"]{width:76px;max-width:100%;background:#fff!important}
.lead-full-page .lead-personal-demographics .lead-field:last-child input{background:#fff!important}
.lead-full-page .lead-step-panel .lead-otp-field .lead-field input{width:160px;max-width:100%;background:#fff}
@media(max-width:900px){.lead-full-page .loan-application-card.lead-onboarding-card{padding:20px 52px 22px}.lead-full-page .lead-step-panel{padding:0 6px}}
@media(max-width:560px){.lead-full-page{padding-left:24px;padding-right:24px}.lead-full-page .loan-application-card.lead-onboarding-card{padding:18px 36px 20px}.lead-full-page .lead-step-panel{padding:0}.lead-full-page .lead-personal-grid,.lead-full-page .lead-income-grid,.lead-full-page .lead-referral-grid,.lead-full-page .lead-address-row{row-gap:16px;column-gap:14px}.lead-full-page .lead-personal-demographics{gap:16px}.lead-full-page .lead-personal-actions{grid-column:1/-1;grid-row:auto}.lead-full-page .lead-step-panel .lead-otp-field .lead-field input{width:100%}}
.lead-full-page{display:flex;width:100%;min-height:100vh;box-sizing:border-box;flex-direction:column;align-items:center;padding:24px clamp(24px,8vw,104px) 36px;background:#f1f7f5}
.los-page-wrap:has(.lead-full-page){max-width:none;padding:0;background:#f1f7f5}
.lead-full-page>.loan-onboarding-heading,.lead-full-page .lead-page-content{width:100%;max-width:1200px;margin-left:auto;margin-right:auto}
.lead-full-page .lead-page-content,.lead-full-page .lead-form{width:100%}
.lead-full-page .loan-application-card.lead-onboarding-card{display:flex;width:100%;flex-direction:column;gap:14px;padding:0;border:0;background:transparent;box-shadow:none}
.lead-full-page .loan-stepper{display:flex;align-items:center;gap:0;overflow-x:auto;margin:0;padding:8px 14px;border:1px solid #e6eeec;border-radius:12px;background:#fff;box-shadow:0 3px 12px rgba(31,72,65,.04);scrollbar-width:thin}
.lead-full-page .loan-step{display:inline-flex;flex:1 0 auto;align-items:center;justify-content:center;gap:7px;min-width:0;min-height:36px;padding:5px 10px;border:0;border-radius:7px;background:transparent;color:#5a716c}
.lead-full-page .loan-step:disabled{opacity:.62}
.lead-full-page .loan-step.active{background:#e8f5f2;color:#08776e;box-shadow:none}
.lead-full-page .loan-step.done{background:#f3faf7;color:#267055}
.lead-full-page .loan-step-bubble{display:grid;place-items:center;flex:0 0 20px;width:20px;height:20px;border:1px solid #d5e5e0;border-radius:50%;background:#f1f7f5;color:#18877d}
.lead-full-page .loan-step-bubble svg{display:block;width:12px;height:12px}
.lead-full-page .loan-step-bubble::before{content:none}
.lead-full-page .loan-step.active .loan-step-bubble{border-color:#128b7f;background:#128b7f;color:#fff}
.lead-full-page .loan-step-text{font-size:11px;font-weight:600;white-space:nowrap}
.lead-full-page .lead-step-panel{min-width:0;padding:24px 18px;border:1px solid #e5eeeb;border-radius:14px;background:#f3f7fb;box-shadow:0 10px 28px rgba(31,72,65,.07)}
.lead-full-page .lead-step-panel>h2{margin:0 0 20px;padding:0 0 14px;border-bottom:1px solid #edf2f0;color:#173b39;font-size:18px;font-weight:700;line-height:1.35}
.lead-full-page .lead-field{gap:6px;color:#294642;font-size:11px;font-weight:600}
.lead-full-page .lead-step-panel input,.lead-full-page .lead-step-panel select,.lead-full-page .lead-personal-demographics .lead-calendar-picker .lead-date-picker-trigger{height:42px;min-height:42px;padding:0 12px;border:1px solid #899793;border-radius:7px;background:#f8faf9;color:#233c3a;font-size:12px;box-shadow:none}
.lead-full-page .lead-step-panel input:not([aria-invalid="true"]):not(:disabled),.lead-full-page .lead-step-panel select:not(:disabled),.lead-full-page .lead-step-panel textarea:not(:disabled),.lead-full-page .lead-step-panel .lead-calendar-picker .lead-date-picker-trigger:not([aria-invalid="true"]):not(:disabled){background-color:#fff!important}
.lead-full-page .lead-step-panel input:focus,.lead-full-page .lead-step-panel select:focus,.lead-full-page .lead-personal-demographics .lead-calendar-picker .lead-date-picker-trigger:focus-visible{border-color:#16877b;outline:none;box-shadow:0 0 0 3px rgba(22,135,123,.12)}
.lead-full-page .lead-step-panel input[readonly]:not([name="age"]):not([name="customerType"]),.lead-full-page .lead-computed-field:not([name="age"]):not([name="customerType"]){border-color:#899793;background:#fff!important;color:#667b76}
.lead-full-page .lead-step-panel input[aria-invalid=true]{border-color:#bd4848;background:#fffafa}
.lead-full-page .lead-personal-actions button,.lead-full-page .lead-verify-button,.lead-full-page .lead-otp-verify,.lead-full-page .lead-income-consent,.lead-full-page .lead-table-add{min-height:36px;border:1px solid #cfe4df;border-radius:7px;background:#eaf6f3;color:#14766c;font-size:11px;font-weight:650}
.lead-full-page .lead-personal-actions button:hover,.lead-full-page .lead-verify-button:hover,.lead-full-page .lead-otp-verify:hover,.lead-full-page .lead-income-consent:hover,.lead-full-page .lead-table-add:hover{background:#def0eb}
.lead-full-page .lead-address-content,.lead-full-page .lead-credit-content,.lead-full-page .lead-income-content{gap:16px}
.lead-full-page .lead-table-section{gap:14px;padding:16px;border:1px solid #e5eeeb;border-radius:10px;background:#fff;box-shadow:0 3px 12px rgba(31,72,65,.035)}
.lead-full-page .lead-table-heading h4{color:#244b46;font-size:13px;font-weight:700}
.lead-full-page .lead-address-rows{display:grid;gap:12px}
.lead-full-page .lead-address-row{gap:14px;padding:16px;border:1px solid #e5eeeb;border-radius:8px;background:#f8fbfa}
.lead-full-page .lead-data-table{border-color:#e2ebe8;border-radius:7px}
.lead-full-page .lead-data-table th,.lead-full-page .lead-data-table td{border-color:#e7eeec;color:#334f4a}
.lead-full-page .lead-data-table th{background:#f2f7f5}
.lead-full-page .lead-data-table td input{border-color:#899793;background:#f8faf9}
.lead-full-page .lead-data-table td button{border-color:#dce8e4;border-radius:6px;background:#f5f9f7;color:#315b53}
.lead-full-page .lead-income-actions{grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.lead-full-page .lead-income-actions button{min-height:40px;border:1px solid #e0eae7;border-radius:7px;background:#f6faf8;color:#3e5b55;font-size:11px}
.lead-full-page .lead-referral-grid{gap:18px 20px}
.lead-full-page .lead-modal-footer{justify-content:center;gap:12px;margin-top:22px;padding-top:18px;border-top:1px solid #edf2f0}
.lead-full-page .loan-form-actions .loan-back-button,.lead-full-page .loan-form-actions .loan-continue-button{height:40px;min-width:144px;border-radius:7px;font-size:12px}
.lead-full-page .loan-form-actions .loan-continue-button{border-color:#128b7f;background:#128b7f;box-shadow:0 5px 12px rgba(18,139,127,.2)}
.lead-full-page .loan-form-actions .loan-back-button{border-color:#dce7e3;background:#fff;color:#47615c}
@media(max-width:760px){.lead-full-page{padding:18px 24px 28px}.lead-full-page .lead-step-panel{padding:20px}.lead-full-page .loan-stepper{justify-content:flex-start}.lead-full-page .loan-step{flex:0 0 auto;min-width:132px}.lead-full-page .lead-income-actions{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:560px){.lead-full-page{padding:14px 18px 24px}.lead-full-page .lead-step-panel{padding:18px 14px}.lead-full-page .lead-personal-grid,.lead-full-page .lead-income-grid,.lead-full-page .lead-referral-grid,.lead-full-page .lead-address-row{gap:14px}.lead-full-page .lead-step-panel>div[style*="grid-template-columns: repeat(2"]{grid-template-columns:1fr!important}.lead-full-page .lead-address-row{grid-template-columns:1fr;padding:12px}.lead-full-page .lead-income-actions{grid-template-columns:1fr}.lead-full-page .lead-table-section{padding:12px}.lead-full-page .lead-modal-footer{justify-content:stretch}.lead-full-page .loan-form-actions .loan-back-button,.lead-full-page .loan-form-actions .loan-continue-button{flex:1;min-width:0}}
.lead-full-page .lead-step-panel{--lead-icon-user:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23717d79' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='12' cy='8' r='3'/%3E%3Cpath d='M5 20a7 7 0 0 1 14 0'/%3E%3C/svg%3E");--lead-icon-phone:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23717d79' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='7' y='2' width='10' height='20' rx='2'/%3E%3Cpath d='M11 18h2'/%3E%3C/svg%3E");--lead-icon-mail:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23717d79' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3' y='5' width='18' height='14' rx='2'/%3E%3Cpath d='m3 7 9 6 9-6'/%3E%3C/svg%3E\");--lead-icon-home:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23717d79' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m3 10 9-7 9 7'/%3E%3Cpath d='M5 9v12h14V9M9 21v-7h6v7'/%3E%3C/svg%3E");--lead-icon-card:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23717d79' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3' y='5' width='18' height='14' rx='2'/%3E%3Ccircle cx='8' cy='11' r='2'/%3E%3Cpath d='M5 16c.8-2 5.2-2 6 0M14 10h4M14 14h4'/%3E%3C/svg%3E");--lead-icon-calendar:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23717d79' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3' y='5' width='18' height='16' rx='2'/%3E%3Cpath d='M16 3v4M8 3v4M3 10h18'/%3E%3C/svg%3E");--lead-icon-tag:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23717d79' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M20 13 11 22l-9-9V2h11z'/%3E%3Ccircle cx='7' cy='7' r='1'/%3E%3C/svg%3E");--lead-icon-money:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23717d79' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3' y='6' width='18' height='14' rx='2'/%3E%3Cpath d='M7 6V4h10v2M12 10v6M14 11.5c0-.8-.8-1.5-2-1.5s-2 .7-2 1.5.8 1.5 2 1.5 2 .7 2 1.5-.8 1.5-2 1.5-2-.7-2-1.5'/%3E%3C/svg%3E");--lead-icon-work:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23717d79' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3' y='7' width='18' height='14' rx='2'/%3E%3Cpath d='M8 7V4h8v3M3 12h18M10 12v2h4v-2'/%3E%3C/svg%3E");--lead-icon-lock:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23717d79' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='4' y='10' width='16' height='11' rx='2'/%3E%3Cpath d='M8 10V7a4 4 0 0 1 8 0v3M12 14v3'/%3E%3C/svg%3E");--lead-icon-document:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23717d79' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 3h9l4 4v14H6z'/%3E%3Cpath d='M14 3v5h5M9 13h7M9 17h7'/%3E%3C/svg%3E");--lead-icon-share:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23717d79' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='18' cy='5' r='3'/%3E%3Ccircle cx='6' cy='12' r='3'/%3E%3Ccircle cx='18' cy='19' r='3'/%3E%3Cpath d='m9 11 6-5M9 13l6 5'/%3E%3C/svg%3E")}
.lead-full-page .lead-step-panel input:not([type=hidden]),.lead-full-page .lead-step-panel select,.lead-full-page .lead-personal-demographics .lead-calendar-picker .lead-date-picker-trigger{padding-left:34px!important;background-repeat:no-repeat;background-position:11px center;background-size:14px 14px}
.lead-full-page .lead-step-panel input[name="namePrefix"],.lead-full-page .lead-step-panel input[name="firstName"],.lead-full-page .lead-step-panel input[name="middleName"],.lead-full-page .lead-step-panel input[name="lastName"],.lead-full-page .lead-step-panel input[name="occupation"],.lead-full-page .lead-step-panel input[name="partnerName"],.lead-full-page .lead-step-panel input[name="employeeName"],.lead-full-page .lead-step-panel input[aria-label*="type"],.lead-full-page .lead-step-panel input[aria-label*="city"],.lead-full-page .lead-step-panel input[aria-label*="landmark"]{background-image:var(--lead-icon-user)!important}
.lead-full-page .lead-step-panel input[name="mobileNumber"]{background-image:var(--lead-icon-phone)!important}
.lead-full-page .lead-step-panel input[name="email"],.lead-full-page .lead-step-panel input[name="empEmailId"]{background-image:var(--lead-icon-mail)!important}
.lead-full-page .lead-step-panel input[name="branch"],.lead-full-page .lead-step-panel input[name="flatBuildingName"],.lead-full-page .lead-step-panel input[name="streetRoad"],.lead-full-page .lead-step-panel input[name="employeeId"],.lead-full-page .lead-step-panel input[name="partnerId"],.lead-full-page .lead-step-panel input[aria-label*="building"],.lead-full-page .lead-step-panel input[aria-label*="street"],.lead-full-page .lead-step-panel input[aria-label*="state"]{background-image:var(--lead-icon-home)!important}
.lead-full-page .lead-step-panel input[name="panCard"],.lead-full-page .lead-step-panel input[name="aadhaarCard"],.lead-full-page .lead-step-panel input[name="passportNo"]{background-image:var(--lead-icon-card)!important}
.lead-full-page .lead-step-panel input[name="tenure"],.lead-full-page .lead-step-panel input[name="yearsOfService"]{background-image:var(--lead-icon-calendar)!important}
.lead-full-page .lead-step-panel input[name="otpNumber"],.lead-full-page .lead-step-panel input[name="panOtpNumber"]{background-image:none!important;padding-left:12px!important}
.lead-full-page .lead-step-panel input[name="loanProductType"],.lead-full-page .lead-step-panel input[name="employerType"],.lead-full-page .lead-step-panel input[name="employerName"],.lead-full-page .lead-step-panel input[name="designation"]{background-image:var(--lead-icon-work)!important}
.lead-full-page .lead-step-panel input[name="loanAmount"],.lead-full-page .lead-step-panel input[name="collateral"],.lead-full-page .lead-step-panel input[name="annualIncome"],.lead-full-page .lead-step-panel input[name="takeHomePay"],.lead-full-page .lead-step-panel input[name="monthlyEmi"],.lead-full-page .lead-step-panel input[name="totalInterest"],.lead-full-page .lead-step-panel input[name="securityAmount"],.lead-full-page .lead-step-panel input[name="incomeSource"]{background-image:var(--lead-icon-money)!important}
.lead-full-page .lead-step-panel input[name="instalments"],.lead-full-page .lead-step-panel input[name="interestRate"],.lead-full-page .lead-step-panel input[name="otherLoanPurpose"]{background-image:var(--lead-icon-document)!important}
.lead-full-page .lead-step-panel select[name="namePrefix"],.lead-full-page .lead-step-panel select[name="gender"],.lead-full-page .lead-step-panel select[name="maritalStatus"],.lead-full-page .lead-step-panel select[name="residentialStatus"],.lead-full-page .lead-step-panel select[aria-label*="type"]{background-image:var(--lead-icon-user)!important}
.lead-full-page .lead-step-panel select[name="loanPurpose"],.lead-full-page .lead-step-panel select[name="tenureUnit"]{background-image:var(--lead-icon-tag)!important}
.lead-full-page .lead-step-panel select[name="employmentType"]{background-image:var(--lead-icon-work)!important}
.lead-full-page .lead-step-panel select[name="acquisitionChannel"]{background-image:var(--lead-icon-share)!important}
.lead-full-page .lead-step-panel input[aria-label*="account"],.lead-full-page .lead-step-panel input[aria-label*="loan type"],.lead-full-page .lead-step-panel input[aria-label*="limit"],.lead-full-page .lead-step-panel input[aria-label*="EMI"],.lead-full-page .lead-step-panel input[aria-label*="outstanding"],.lead-full-page .lead-step-panel input[aria-label*="DPD"],.lead-full-page .lead-step-panel input[aria-label*="status"],.lead-full-page .lead-step-panel input[aria-label*="bank name"]{padding-left:27px!important;background-image:var(--lead-icon-document)!important;background-position:7px center;background-size:12px 12px}
.lead-full-page .lead-step-panel input[aria-label*="flat or building"],.lead-full-page .lead-step-panel input[aria-label*="street or road"]{background-image:var(--lead-icon-home)!important}
.lead-full-page .lead-step-panel select[aria-label*="type"]{background-image:var(--lead-icon-home)!important}
.lead-full-page .lead-step-panel input[aria-label*="PIN code"]{background-image:var(--lead-icon-card)!important}
.lead-full-page .lead-personal-demographics .lead-calendar-picker .lead-date-picker-trigger{background-image:none!important}
.lead-full-page .lead-step-panel input[name="age"]{background-image:none!important;padding-left:12px!important}
.lead-full-page .lead-step-panel .lead-otp-field .lead-field input{border-color:#899793;background-color:#fff!important}
.lead-full-page .lead-step-panel input[name="instalments"],.lead-full-page .lead-step-panel input[name="monthlyEmi"],.lead-full-page .lead-step-panel input[name="totalInterest"],.lead-full-page .lead-step-panel input[name="securityAmount"],.lead-full-page .lead-step-panel input[name="occupation"],.lead-full-page .lead-step-panel input[name="employerType"],.lead-full-page .lead-step-panel input[name="designation"]{background-image:none!important;padding-left:12px!important}
.lead-full-page .lead-step-panel select[name="acquisitionChannel"]{background-image:none!important;padding-left:12px!important}
.lead-full-page .lead-step-panel select[name="occupation"],.lead-full-page .lead-step-panel select[name="employerType"]{background-image:none!important;padding-left:12px!important}
.lead-full-page .lead-address-row .lead-address-street{grid-column:auto;width:100%}
.lead-full-page .lead-step-panel select[name="loanProductType"]{background-image:var(--lead-icon-work)!important}
.lead-full-page .lead-referral-grid{grid-template-columns:repeat(4,minmax(0,1fr));align-items:end;gap:18px 20px}
.lead-full-page .lead-referral-channel{grid-column:1;grid-row:1;min-width:0}
.lead-full-page .lead-referral-date{grid-column:2 / span 3;grid-row:1;min-width:0;max-width:280px}
.lead-full-page .lead-referral-partner-id{grid-column:1;grid-row:2;min-width:0}
.lead-full-page .lead-referral-partner-name{grid-column:2;grid-row:2;min-width:0}
.lead-full-page .lead-referral-employee-id{grid-column:3;grid-row:2;min-width:0}
.lead-full-page .lead-referral-employee-name{grid-column:4;grid-row:2;min-width:0}
.lead-full-page .lead-referral-grid .lead-field input,.lead-full-page .lead-referral-grid .lead-field select,.lead-full-page .lead-referral-date .lead-date-picker-trigger{background-color:#fff!important}
.lead-full-page .lead-referral-date .lead-calendar-picker,.lead-full-page .lead-referral-date .lead-date-picker-trigger{width:100%}
@media(max-width:760px){.lead-full-page .lead-referral-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.lead-full-page .lead-referral-channel,.lead-full-page .lead-referral-partner-id,.lead-full-page .lead-referral-partner-name,.lead-full-page .lead-referral-employee-id,.lead-full-page .lead-referral-employee-name{grid-column:span 1;grid-row:auto}.lead-full-page .lead-referral-date{grid-column:span 2;grid-row:auto}}
@media(max-width:560px){.lead-full-page .lead-referral-grid{grid-template-columns:1fr}.lead-full-page .lead-referral-channel,.lead-full-page .lead-referral-partner-id,.lead-full-page .lead-referral-partner-name,.lead-full-page .lead-referral-employee-id,.lead-full-page .lead-referral-employee-name,.lead-full-page .lead-referral-date{grid-column:1;grid-row:auto}}
.lead-full-page .lead-personal-name-row{grid-column:1/-1;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:end;gap:16px;width:100%;max-width:960px}
.lead-full-page .lead-name-first-group{display:grid;grid-template-columns:52px minmax(0,1fr);align-items:end;gap:12px;min-width:0}
.lead-full-page .lead-personal-grid>.lead-personal-actions{grid-column:1/-1;grid-row:auto;justify-content:flex-start;width:100%;max-width:960px;margin-top:-10px}
.lead-full-page .lead-personal-actions button{min-height:34px!important;padding:0 12px!important;white-space:nowrap;font-size:10px}
.lead-full-page .lead-prefix-field select{padding-left:27px!important;padding-right:8px!important}
.lead-full-page .lead-personal-grid{box-sizing:border-box;width:100%;max-width:960px;margin:0 auto}
.lead-full-page .lead-personal-name-row,.lead-full-page .lead-personal-actions,.lead-full-page .lead-personal-demographics,.lead-full-page .lead-pan-identity-row,.lead-full-page .lead-personal-identity-row,.lead-full-page .lead-personal-contact-row,.lead-full-page .lead-personal-status-row,.lead-full-page .lead-personal-passport-row{max-width:960px}
.lead-full-page .lead-personal-demographics{grid-column:1/-1;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;width:100%}
.lead-full-page .lead-personal-contact-row,.lead-full-page .lead-personal-status-row,.lead-full-page .lead-personal-passport-row{grid-column:1/-1;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:end;gap:16px;width:100%}
.lead-full-page .lead-personal-contact-row,.lead-full-page .lead-personal-status-row,.lead-full-page .lead-personal-passport-row{max-width:960px}
.lead-full-page .lead-personal-contact-row .lead-field,.lead-full-page .lead-personal-status-row .lead-field,.lead-full-page .lead-personal-passport-row .lead-field,.lead-full-page .lead-pan-identity-row > .lead-field,.lead-full-page .lead-personal-identity-row > .lead-field{max-width:320px}
.lead-full-page .lead-pan-identity-row,.lead-full-page .lead-personal-identity-row{grid-column:1/-1;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:end;gap:16px;width:100%;max-width:960px}
.lead-full-page .lead-otp-combo{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:8px;min-width:0}
.lead-full-page .lead-identity-validation{grid-column:2;justify-self:start}
.lead-full-page .lead-otp-combo{grid-column:3}
.lead-full-page .lead-otp-combo .lead-field{min-width:0}
.lead-full-page .loan-birth-calendar .react-calendar__navigation{border:1px solid #d6e2de;background:#fff!important}
.lead-full-page .loan-birth-calendar .react-calendar__navigation button{background:#fff!important;color:#23474c!important}
.lead-full-page .loan-birth-calendar .react-calendar__navigation button:enabled:hover,.lead-full-page .loan-birth-calendar .react-calendar__navigation button:enabled:focus{background:#e5f3ef!important;color:#0c5d5d!important}
.lead-full-page .loan-birth-calendar .react-calendar__navigation button:disabled{color:#687873!important;opacity:1}
.lead-full-page .loan-birth-calendar .react-calendar__tile{color:#2c4751!important}
.lead-full-page .loan-birth-calendar .react-calendar__tile:enabled:hover,.lead-full-page .loan-birth-calendar .react-calendar__tile:enabled:focus{background:#e5f3ef!important;color:#0c5d5d!important}
.lead-full-page .loan-birth-calendar .react-calendar__tile--active,.lead-full-page .loan-birth-calendar .react-calendar__tile--active:enabled:hover,.lead-full-page .loan-birth-calendar .react-calendar__tile--active:enabled:focus{background:#177e7a!important;color:#fff!important}
.lead-full-page .loan-birth-calendar .react-calendar__tile:disabled{color:#687873!important}
@media(max-width:900px){.lead-full-page .lead-personal-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.lead-full-page .lead-personal-demographics{grid-column:1/-1;grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:760px){.lead-full-page .lead-otp-combo{grid-template-columns:minmax(0,1fr)}.lead-full-page .lead-otp-combo .lead-otp-verify{width:100%}}
@media(max-width:760px){.lead-full-page .lead-personal-name-row{grid-template-columns:repeat(3,minmax(0,1fr));max-width:none}.lead-full-page .lead-personal-grid>.lead-personal-actions{max-width:none;margin-top:-8px}}
@media(max-width:560px){.lead-full-page .lead-personal-grid{grid-template-columns:1fr}.lead-full-page .lead-personal-name-row{grid-template-columns:1fr;max-width:none}.lead-full-page .lead-name-first-group{grid-template-columns:52px minmax(0,1fr)}.lead-full-page .lead-personal-grid>.lead-personal-actions{max-width:none;margin-top:-8px;justify-content:stretch}.lead-full-page .lead-personal-demographics{grid-template-columns:1fr!important;gap:16px;width:100%}.lead-full-page .lead-personal-contact-row,.lead-full-page .lead-personal-status-row,.lead-full-page .lead-personal-passport-row,.lead-full-page .lead-personal-identity-row,.lead-full-page .lead-pan-identity-row{grid-template-columns:1fr!important}.lead-full-page .lead-identity-validation,.lead-full-page .lead-otp-combo{grid-column:1}}
.lead-full-page .lead-step-panel input[aria-label*="landmark"],.lead-full-page .lead-step-panel input[aria-label*="city"],.lead-full-page .lead-step-panel input[aria-label*="state"]{padding-left:34px!important;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23717d79' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z'/%3E%3Ccircle cx='12' cy='10' r='2.5'/%3E%3C/svg%3E")!important;background-position:11px center!important;background-size:14px 14px!important}
.lead-full-page .lead-step-panel select[aria-label*="type"]{background-image:var(--lead-icon-tag)!important}
.lead-full-page .lead-step-panel input[aria-label*="street or road"]{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23717d79' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 3 3 21M19 3l2 18M12 3v3m0 4v3m0 4v4'/%3E%3C/svg%3E")!important;background-position:11px center!important;background-size:14px 14px!important}
.lead-full-page .lead-step-panel input[name="partnerId"],.lead-full-page .lead-step-panel input[name="employeeId"]{padding-left:34px!important;background-image:var(--lead-icon-card)!important;background-position:11px center!important;background-size:14px 14px!important}
.lead-full-page .lead-step-panel input[name="interestRate"]{padding-left:34px!important;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23717d79' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m19 5-14 14'/%3E%3Ccircle cx='7.5' cy='7.5' r='2.5'/%3E%3Ccircle cx='16.5' cy='16.5' r='2.5'/%3E%3C/svg%3E")!important;background-position:11px center!important;background-size:14px 14px!important}
`;

const newLeadCreationStyles = `
.lead-full-page.lead-create-page{box-sizing:border-box;min-height:0;height:100%;margin-top:0;padding:8px clamp(14px,2vw,28px);align-items:stretch;background:#f8fbfa}
.los-main-content:has(.lead-full-page.lead-create-page){overflow:hidden}
.los-page-wrap:has(.lead-full-page.lead-create-page){max-width:none;min-height:0;flex:1;padding:0;background:#f8fbfa;overflow:hidden}
.lead-full-page.lead-create-page>.loan-onboarding-heading,.lead-full-page.lead-create-page .lead-page-content{width:100%;max-width:1440px;margin-left:auto;margin-right:auto}
.lead-full-page.lead-create-page>.loan-onboarding-heading{margin-top:0!important;margin-bottom:8px!important}
.lead-full-page.lead-create-page>.loan-onboarding-heading h1{color:#173b48!important;font-size:22px!important;letter-spacing:-.03em}
.lead-full-page.lead-create-page>.loan-onboarding-heading .loan-back-button{min-height:38px!important;border:1px solid #c5d6d2!important;border-radius:8px!important;background:#fff!important;color:#234a4d!important;box-shadow:0 2px 6px rgba(34,66,82,.08)}
.lead-full-page.lead-create-page>.loan-onboarding-heading .lead-back-icon{display:grid;width:38px!important;min-width:38px!important;height:38px!important;min-height:38px!important;place-items:center;padding:0!important}
.lead-full-page.lead-create-page .lead-page-content,.lead-full-page.lead-create-page .lead-form{width:100%;max-width:none}
.lead-full-page.lead-create-page .loan-application-card.lead-onboarding-card{display:flex;min-height:0;flex-direction:column;gap:8px;padding:0;border:0;background:transparent;box-shadow:none}
.lead-full-page.lead-create-page .loan-stepper{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;overflow:visible;margin:0 0 6px;padding:0;border:0;border-radius:0;background:transparent;box-shadow:none;scrollbar-width:none}
.lead-full-page.lead-create-page .loan-step{display:flex;min-width:0;min-height:34px;flex:initial;align-items:center;justify-content:center;padding:5px 3px;border:0;border-bottom:2px solid transparent;border-radius:0;background:transparent;color:#52666a;font-size:12px;font-weight:650;opacity:1}
.lead-full-page.lead-create-page .loan-step:disabled{opacity:.55}
.lead-full-page.lead-create-page .loan-step.active{border-bottom-color:#128b7f;background:transparent;color:#08776e;box-shadow:none}
.lead-full-page.lead-create-page .loan-step.done{color:#267055}
.lead-full-page.lead-create-page .loan-step-bubble{display:none}
.lead-full-page.lead-create-page .loan-step-text{display:inline;font-size:12px;line-height:1.2;text-align:center;white-space:nowrap}
.lead-full-page.lead-create-page .lead-step-panel{min-width:0;padding:14px clamp(16px,2vw,24px);border:1px solid #e6edeb;border-radius:12px;background:#fbfcfd;box-shadow:0 6px 20px rgba(29,59,72,.035)}
.lead-full-page.lead-create-page .lead-step-panel>h2{display:flex;align-items:center;gap:12px;margin:0 0 12px;padding:0 0 9px;border-bottom:1px solid #e4edf1;color:#173b48;font-size:16px;font-weight:750}
.lead-full-page.lead-create-page .lead-field{min-width:0;gap:4px;color:#425b68;font-size:10px;font-weight:650}
.lead-full-page.lead-create-page .lead-field span em{color:#d14b52}
.lead-full-page.lead-create-page .lead-step-panel input,.lead-full-page.lead-create-page .lead-step-panel select,.lead-full-page.lead-create-page .lead-step-panel .lead-calendar-picker .lead-date-picker-trigger{box-sizing:border-box;width:100%;min-width:0;height:36px;min-height:36px;padding:0 10px!important;border:1px solid #ccd9e1;border-radius:6px;background-color:#fff!important;background-image:none!important;color:#203b49;font-size:12px;font-weight:450;box-shadow:none;transition:border-color .15s,box-shadow .15s}
.lead-full-page.lead-create-page .lead-step-panel input:focus,.lead-full-page.lead-create-page .lead-step-panel select:focus,.lead-full-page.lead-create-page .lead-step-panel .lead-calendar-picker .lead-date-picker-trigger:focus-visible{border-color:#168b82;outline:none;box-shadow:0 0 0 3px rgba(22,139,130,.13)}
.lead-full-page.lead-create-page .lead-step-panel input:disabled,.lead-full-page.lead-create-page .lead-step-panel select:disabled{background:#f1f5f7!important;color:#7a8b94;cursor:not-allowed}
.lead-full-page.lead-create-page .lead-step-panel input[readonly],.lead-full-page.lead-create-page .lead-computed-field{background:#f4f7f9!important;color:#637681}
.lead-full-page.lead-create-page .lead-personal-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));align-items:start;gap:10px 16px;width:100%;max-width:none;margin:0}
.lead-full-page.lead-create-page .lead-personal-name-row,.lead-full-page.lead-create-page .lead-name-first-group,.lead-full-page.lead-create-page .lead-personal-demographics,.lead-full-page.lead-create-page .lead-personal-contact-row,.lead-full-page.lead-create-page .lead-personal-status-row,.lead-full-page.lead-create-page .lead-personal-passport-row{display:contents}
.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-actions{grid-column:1/-1;grid-row:auto;justify-content:flex-start;max-width:none;margin:0}
.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-actions button,.lead-full-page.lead-create-page .lead-verify-button,.lead-full-page.lead-create-page .lead-otp-verify,.lead-full-page.lead-create-page .lead-table-add{min-height:32px;border:1px solid #c6e1dc;border-radius:6px;background:#edf8f5;color:#12796f;font-size:10px;font-weight:700}
.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-actions button:hover,.lead-full-page.lead-create-page .lead-verify-button:hover,.lead-full-page.lead-create-page .lead-otp-verify:hover,.lead-full-page.lead-create-page .lead-table-add:hover{background:#e1f2ed}
.lead-full-page.lead-create-page .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-identity-row{grid-column:1/-1;grid-template-columns:minmax(0,1fr) auto minmax(190px,220px);align-items:end;gap:8px 16px;width:100%;max-width:820px;margin-bottom:6px}
.lead-full-page.lead-create-page .lead-identity-validation{grid-column:auto;align-self:end}
.lead-full-page.lead-create-page .lead-otp-combo{grid-column:auto;grid-template-columns:minmax(0,1fr) auto;gap:8px}
.lead-full-page.lead-create-page .lead-personal-contact-row,.lead-full-page.lead-create-page .lead-personal-status-row,.lead-full-page.lead-create-page .lead-personal-passport-row{max-width:none}
.lead-full-page.lead-create-page .lead-step-panel>.lead-address-content,.lead-full-page.lead-create-page .lead-step-panel>.lead-income-content{display:grid;gap:16px}
.lead-full-page.lead-create-page .lead-address-row{grid-template-columns:repeat(4,minmax(0,1fr));align-items:end;gap:14px;padding:16px;border:1px solid #e1eaef;border-radius:10px;background:#f9fbfc}
.lead-full-page.lead-create-page .lead-address-row .lead-address-street{grid-column:span 2}
.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns: repeat(2"]{grid-template-columns:repeat(4,minmax(0,1fr))!important;align-items:end;gap:16px!important}
.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns: 1fr 120px"]{grid-template-columns:minmax(0,1fr) 120px!important}
.lead-full-page.lead-create-page .lead-income-grid,.lead-full-page.lead-create-page .lead-referral-grid{grid-template-columns:repeat(4,minmax(0,1fr));align-items:end;gap:10px 16px}
.lead-full-page.lead-create-page .lead-income-actions{grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.lead-full-page.lead-create-page .lead-income-actions button{min-height:40px;border:1px solid #e0e9ed;border-radius:7px;background:#f7fafb;color:#49616d;font-size:11px}
.lead-full-page.lead-create-page .lead-table-section{min-width:0;gap:8px;padding:10px;border:1px solid #e1eaef;border-radius:8px;background:#fff}
.lead-full-page.lead-create-page .lead-table-heading h4{color:#244b56;font-size:13px;font-weight:750}
.lead-full-page.lead-create-page .lead-data-table-wrap{max-width:100%;overflow:visible}
.lead-full-page.lead-create-page .lead-data-table{width:100%;min-width:0;table-layout:fixed;border-color:#e0e8ec}
.lead-full-page.lead-create-page .lead-data-table th,.lead-full-page.lead-create-page .lead-data-table td{padding:8px 6px;border-color:#e5ecef;color:#36515d;font-size:10px;overflow-wrap:anywhere}
.lead-full-page.lead-create-page .lead-data-table th{background:#f3f7f9}
.lead-full-page.lead-create-page .lead-data-table td input{box-sizing:border-box;width:100%;min-width:0;height:34px;min-height:34px;padding:0 6px!important;border:1px solid #d5e0e6;border-radius:5px;background:#fff!important;font-size:11px}
.lead-full-page.lead-create-page .lead-data-table td button{max-width:100%;min-height:30px;padding:0 6px;border-color:#dbe6ea;border-radius:6px;font-size:10px}
.lead-full-page.lead-create-page .lead-modal-footer{justify-content:center;align-items:center;margin-top:0;padding-top:8px;border-top:1px solid #dfe8ed}
.lead-full-page.lead-create-page .loan-form-actions .loan-back-button,.lead-full-page.lead-create-page .loan-form-actions .loan-continue-button{height:36px;min-width:136px;padding:0 16px;border-radius:7px;font-size:12px}
.lead-full-page.lead-create-page .loan-form-actions .loan-continue-button{border:1px solid #087c73;background:#087c73;color:#fff;font-weight:750;box-shadow:0 4px 10px rgba(8,124,115,.16)}
.lead-full-page.lead-create-page .loan-form-actions .loan-continue-button:hover{background:#066d66}
.lead-full-page.lead-create-page .loan-form-actions .loan-continue-button:disabled{opacity:.65;cursor:wait}
@media(max-width:900px){.lead-full-page.lead-create-page .lead-personal-grid,.lead-full-page.lead-create-page .lead-income-grid,.lead-full-page.lead-create-page .lead-referral-grid,.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns: repeat(2"]{grid-template-columns:repeat(2,minmax(0,1fr))!important}.lead-full-page.lead-create-page .lead-address-row{grid-template-columns:repeat(2,minmax(0,1fr))}.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-actions{grid-column:1/-1}.lead-full-page.lead-create-page .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-identity-row{grid-template-columns:minmax(0,1fr) auto minmax(190px,220px)}.lead-full-page.lead-create-page .loan-step{padding-right:3px;padding-left:3px}.lead-full-page.lead-create-page .loan-step-text{font-size:10px}}
@media(max-width:760px){.lead-full-page.lead-create-page{padding:18px 20px 28px}.lead-full-page.lead-create-page .lead-step-panel{padding:20px}.lead-full-page.lead-create-page .loan-stepper{grid-template-columns:repeat(5,minmax(0,1fr));overflow:visible;justify-content:initial}.lead-full-page.lead-create-page .loan-step{min-width:0;flex:initial;gap:4px;padding:6px 2px}.lead-full-page.lead-create-page .lead-data-table-wrap{overflow:visible}.lead-full-page.lead-create-page .lead-income-table{display:block;width:100%;min-width:0;table-layout:auto}.lead-full-page.lead-create-page .lead-income-table thead{display:none}.lead-full-page.lead-create-page .lead-income-table tbody{display:grid;gap:12px}.lead-full-page.lead-create-page .lead-income-table tbody tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:12px;border:1px solid #e1eaef;border-radius:9px;background:#fff}.lead-full-page.lead-create-page .lead-income-table tbody td{display:flex;min-width:0;flex-direction:column;gap:5px;padding:0;border:0}.lead-full-page.lead-create-page .lead-income-table tbody td::before{content:attr(data-label);color:#516a76;font-size:10px;font-weight:700}.lead-full-page.lead-create-page .lead-income-table tbody td:first-child{grid-column:1/-1}.lead-full-page.lead-create-page .lead-income-table tbody td:last-child{grid-column:1/-1;flex-direction:row;align-items:center;justify-content:flex-end}.lead-full-page.lead-create-page .lead-income-table tbody td:last-child::before{margin-right:auto}.lead-full-page.lead-create-page .lead-income-table tbody td input{width:100%;min-width:0}.lead-full-page.lead-create-page .lead-income-table tbody td button{max-width:100%}}
@media(max-height:820px){.lead-full-page.lead-create-page{padding-top:6px;padding-bottom:6px}.lead-full-page.lead-create-page>.loan-onboarding-heading{margin-bottom:5px!important}.lead-full-page.lead-create-page>.loan-onboarding-heading h1{font-size:19px!important}.lead-full-page.lead-create-page .loan-application-card.lead-onboarding-card{gap:5px}.lead-full-page.lead-create-page .loan-stepper{padding:3px;gap:3px}.lead-full-page.lead-create-page .loan-step{min-height:36px;padding:2px}.lead-full-page.lead-create-page .loan-step-bubble{flex-basis:17px;width:17px;height:17px}.lead-full-page.lead-create-page .loan-step-text{font-size:9px}.lead-full-page.lead-create-page .lead-step-panel{padding-top:9px;padding-bottom:9px}.lead-full-page.lead-create-page .lead-step-panel>h2{margin-bottom:8px;padding-bottom:6px;font-size:15px}.lead-full-page.lead-create-page .lead-personal-grid,.lead-full-page.lead-create-page .lead-income-grid,.lead-full-page.lead-create-page .lead-referral-grid{gap:7px 12px}.lead-full-page.lead-create-page .lead-step-panel input,.lead-full-page.lead-create-page .lead-step-panel select,.lead-full-page.lead-create-page .lead-personal-demographics .lead-calendar-picker .lead-date-picker-trigger{height:32px;min-height:32px}.lead-full-page.lead-create-page .lead-table-section{gap:5px;padding:7px}.lead-full-page.lead-create-page .lead-data-table th,.lead-full-page.lead-create-page .lead-data-table td{padding:5px 4px}.lead-full-page.lead-create-page .lead-modal-footer{padding-top:5px}.lead-full-page.lead-create-page .loan-form-actions .loan-back-button,.lead-full-page.lead-create-page .loan-form-actions .loan-continue-button{height:32px;min-width:120px}}
@media(max-height:700px),(max-width:760px){.los-main-content:has(.lead-full-page.lead-create-page){overflow-y:auto}.los-page-wrap:has(.lead-full-page.lead-create-page){flex:none;overflow:visible}.lead-full-page.lead-create-page{height:auto;min-height:0}}
@media(max-width:560px){.lead-full-page.lead-create-page{padding:8px 14px 10px}.lead-full-page.lead-create-page>.loan-onboarding-heading h1{font-size:19px!important}.lead-full-page.lead-create-page .lead-step-panel{padding:12px 14px}.lead-full-page.lead-create-page .loan-stepper{grid-template-columns:repeat(5,minmax(0,1fr));gap:2px;padding:3px}.lead-full-page.lead-create-page .loan-step{min-height:46px;padding:4px 1px}.lead-full-page.lead-create-page .loan-step-bubble{flex-basis:16px;width:16px;height:16px}.lead-full-page.lead-create-page .loan-step-bubble svg{width:10px;height:10px}.lead-full-page.lead-create-page .loan-step-text{font-size:8px;overflow-wrap:anywhere}.lead-full-page.lead-create-page .lead-personal-grid,.lead-full-page.lead-create-page .lead-income-grid,.lead-full-page.lead-create-page .lead-referral-grid,.lead-full-page.lead-create-page .lead-address-row,.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns: repeat(2"]{grid-template-columns:1fr!important}.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns: 1fr 120px"]{grid-template-columns:minmax(0,1fr)!important}.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-actions{grid-column:1;flex-wrap:wrap}.lead-full-page.lead-create-page .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-identity-row{grid-template-columns:minmax(0,1fr)!important}.lead-full-page.lead-create-page .lead-identity-validation,.lead-full-page.lead-create-page .lead-otp-combo{grid-column:1}.lead-full-page.lead-create-page .lead-otp-combo{grid-template-columns:minmax(0,1fr) auto}.lead-full-page.lead-create-page .lead-address-row .lead-address-street{grid-column:1}.lead-full-page.lead-create-page .lead-modal-footer{justify-content:stretch}.lead-full-page.lead-create-page .loan-form-actions .loan-continue-button{width:100%;min-width:0}}
.lead-full-page.lead-create-page .loan-step{min-height:34px;padding:4px 2px}
.lead-full-page.lead-create-page .lead-prefix-field,.lead-full-page.lead-create-page .lead-pan-identity-row>.lead-field,.lead-full-page.lead-create-page .lead-personal-identity-row>.lead-field,.lead-full-page.lead-create-page .lead-otp-combo .lead-field{box-sizing:border-box;width:100%;min-width:0;max-width:none}
.lead-full-page.lead-create-page .lead-otp-combo{box-sizing:border-box;width:100%;min-width:0;max-width:220px}
.lead-full-page.lead-create-page .lead-prefix-field select{box-sizing:border-box;width:100%;min-width:0;padding:0 12px!important}
.lead-full-page.lead-create-page .lead-step-panel .lead-prefix-field select,.lead-full-page.lead-create-page .lead-step-panel input[name="panCard"],.lead-full-page.lead-create-page .lead-step-panel input[name="aadhaarCard"],.lead-full-page.lead-create-page .lead-step-panel input[name="panOtpNumber"],.lead-full-page.lead-create-page .lead-step-panel input[name="otpNumber"],.lead-full-page.lead-create-page .lead-step-panel .lead-calendar-picker .lead-date-picker-trigger{height:42px;min-height:42px}
.lead-full-page.lead-create-page{padding:4px clamp(8px,1.2vw,16px)}
.lead-full-page.lead-create-page>.loan-onboarding-heading{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;clip-path:inset(50%)}
.lead-full-page.lead-create-page .loan-application-card.lead-onboarding-card{gap:4px}
.lead-full-page.lead-create-page .loan-stepper.lead-section-tabs{position:sticky;top:0;z-index:20;display:grid;grid-template-columns:repeat(5,minmax(0,1fr)) 36px;gap:0;overflow:visible;margin:0;padding:0;border:0;border-bottom:1px solid #c7d9e3;border-radius:0;background:#f3f7fa;box-shadow:none;scrollbar-width:none}
.lead-full-page.lead-create-page .lead-section-tabs .loan-step{min-width:0;min-height:36px;justify-content:center;padding:6px 8px;border:1px solid #c7d9e3;border-bottom:0;border-radius:5px 5px 0 0;background:#f3f7fa;color:#385463;font-size:11px;line-height:1.2;white-space:normal}
.lead-full-page.lead-create-page .lead-section-tabs .loan-step.active{position:relative;z-index:1;border-color:#9bbbd0;background:#e3eff6;color:#164e70;box-shadow:none}
.lead-full-page.lead-create-page .lead-section-tabs .loan-step.done{color:#267055}
.lead-full-page.lead-create-page .lead-section-tabs .loan-step:disabled{cursor:not-allowed;opacity:.62}
.lead-full-page.lead-create-page .lead-section-tabs .loan-step:focus-visible{outline:2px solid #168b82;outline-offset:-2px}
.lead-full-page.lead-create-page .lead-section-back{display:grid;width:32px;min-width:32px;height:32px;min-height:32px;place-items:center;justify-self:end;align-self:center;padding:0;border:1px solid #c7d9e3;border-radius:5px;background:#315f7b;color:#fff}
.lead-full-page.lead-create-page .lead-step-panel{padding:8px 10px;border-radius:0 0 8px 8px;box-shadow:none}
.lead-full-page.lead-create-page .lead-modal-footer{position:sticky;bottom:0;z-index:10;min-height:44px;background:#f3f7fb}
.lead-full-page.lead-create-page .lead-step-panel>h2{display:none}
.lead-full-page.lead-create-page .lead-field{display:grid;grid-template-columns:minmax(90px,130px) minmax(0,1fr);align-items:center;gap:6px;line-height:1.2}
.lead-full-page.lead-create-page .lead-field>span{min-width:0}
.lead-full-page.lead-create-page .lead-personal-grid>.lead-field{grid-column:span 1}
.lead-full-page.lead-create-page .lead-personal-grid>.lead-identity-field,.lead-full-page.lead-create-page .lead-personal-grid>.lead-otp-field{grid-column:span 2}
.lead-full-page.lead-create-page .lead-personal-grid,.lead-full-page.lead-create-page .lead-income-grid,.lead-full-page.lead-create-page .lead-referral-grid{gap:7px 10px}
.lead-full-page.lead-create-page .lead-address-content,.lead-full-page.lead-create-page .lead-income-content{gap:8px}
.lead-full-page.lead-create-page .lead-address-row{gap:7px 10px;padding:8px}
.lead-full-page.lead-create-page .lead-table-section{gap:5px;padding:6px}
.lead-full-page.lead-create-page .lead-data-table th,.lead-full-page.lead-create-page .lead-data-table td{padding:5px 4px}
.lead-full-page.lead-create-page .lead-data-table td input{height:30px;min-height:30px}
.lead-full-page.lead-create-page .lead-step-panel input,.lead-full-page.lead-create-page .lead-step-panel select,.lead-full-page.lead-create-page .lead-personal-demographics .lead-calendar-picker .lead-date-picker-trigger{height:34px;min-height:34px}
.lead-full-page.lead-create-page .lead-step-panel .lead-prefix-field select,.lead-full-page.lead-create-page .lead-step-panel input[name="panCard"],.lead-full-page.lead-create-page .lead-step-panel input[name="aadhaarCard"],.lead-full-page.lead-create-page .lead-step-panel input[name="panOtpNumber"],.lead-full-page.lead-create-page .lead-step-panel input[name="otpNumber"]{height:34px;min-height:34px}
.lead-full-page.lead-create-page .lead-step-panel .lead-field>button{width:100%;min-width:0;height:34px;min-height:34px}
.los-main-content:has(.lead-full-page.lead-create-page){scrollbar-width:none}
.los-main-content:has(.lead-full-page.lead-create-page)::-webkit-scrollbar{display:none}
@media(max-width:900px){.lead-full-page.lead-create-page .lead-field{grid-template-columns:minmax(78px,108px) minmax(0,1fr)}}
@media(max-width:560px){.lead-full-page.lead-create-page{padding:4px 6px}.lead-full-page.lead-create-page .loan-stepper.lead-section-tabs{grid-template-columns:repeat(5,minmax(0,1fr)) 34px}.lead-full-page.lead-create-page .lead-section-tabs .loan-step{min-height:40px;padding:4px 2px;font-size:8px;overflow-wrap:anywhere}.lead-full-page.lead-create-page .lead-section-back{width:30px;min-width:30px;height:30px;min-height:30px}.lead-full-page.lead-create-page .lead-field,.lead-full-page.lead-create-page .lead-step-panel .lead-field[style*="flex-direction: column"]{grid-template-columns:1fr;gap:4px}.lead-full-page.lead-create-page .lead-personal-grid>.lead-identity-field,.lead-full-page.lead-create-page .lead-personal-grid>.lead-otp-field{grid-column:1/-1}.lead-full-page.lead-create-page .lead-step-panel{padding:8px}.lead-full-page.lead-create-page .lead-personal-grid,.lead-full-page.lead-create-page .lead-income-grid,.lead-full-page.lead-create-page .lead-referral-grid{gap:7px}.lead-full-page.lead-create-page .lead-address-row,.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns: 1fr 120px"]{grid-template-columns:1fr!important;gap:7px;padding:7px}}
.lead-full-page.lead-create-page .lead-page-content{display:flex;flex:1;min-height:0}
.lead-full-page.lead-create-page .lead-form{display:flex;flex:1;min-height:0;flex-direction:column}
.lead-full-page.lead-create-page .loan-application-card.lead-onboarding-card{flex:1;min-height:0}
.lead-full-page.lead-create-page .lead-step-panel{display:flex;flex:1;min-height:0;flex-direction:column}
.lead-full-page.lead-create-page .lead-step-panel>.lead-personal-grid,.lead-full-page.lead-create-page .lead-step-panel>.lead-address-content,.lead-full-page.lead-create-page .lead-step-panel>.lead-income-content,.lead-full-page.lead-create-page .lead-step-panel>.lead-referral-grid,.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns"]{flex:1;align-content:space-between}
.lead-full-page.lead-create-page .lead-step-panel .lead-field[style*="flex-direction: column"]{display:grid!important;grid-template-columns:minmax(90px,130px) minmax(0,1fr);align-items:center;gap:6px!important}
.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns: 1fr 120px"]{grid-template-columns:repeat(2,minmax(0,1fr))!important}
.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns: repeat(2"]{gap:8px 12px!important}
.lead-full-page.lead-create-page .lead-personal-grid{row-gap:clamp(10px,2vh,18px)}
.lead-full-page.lead-create-page .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-identity-row{grid-template-columns:minmax(0,1.3fr) auto minmax(300px,.9fr);align-items:center;gap:10px 14px;width:100%;max-width:none;margin:0}
.lead-full-page.lead-create-page .lead-pan-identity-row>.lead-field,.lead-full-page.lead-create-page .lead-personal-identity-row>.lead-field{max-width:none}
.lead-full-page.lead-create-page .lead-identity-validation{min-width:100px;min-height:36px}
.lead-full-page.lead-create-page .lead-otp-combo{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:8px;width:100%;max-width:none}
.lead-full-page.lead-create-page .lead-otp-combo .lead-field{grid-template-columns:minmax(82px,100px) minmax(0,1fr);gap:6px}
.lead-full-page.lead-create-page .lead-otp-combo .lead-otp-verify{min-width:84px;min-height:36px}
.lead-full-page.lead-create-page .lead-step-panel input,.lead-full-page.lead-create-page .lead-step-panel select,.lead-full-page.lead-create-page .lead-personal-demographics .lead-calendar-picker .lead-date-picker-trigger,.lead-full-page.lead-create-page .lead-step-panel .lead-field>button,.lead-full-page.lead-create-page .lead-step-panel .lead-prefix-field select,.lead-full-page.lead-create-page .lead-step-panel input[name="panCard"],.lead-full-page.lead-create-page .lead-step-panel input[name="aadhaarCard"],.lead-full-page.lead-create-page .lead-step-panel input[name="panOtpNumber"],.lead-full-page.lead-create-page .lead-step-panel input[name="otpNumber"]{height:36px;min-height:36px}
.lead-full-page.lead-create-page .lead-modal-footer{margin-top:auto;justify-content:center;padding-top:10px}
.lead-full-page.lead-create-page .loan-form-actions .loan-back-button,.lead-full-page.lead-create-page .loan-form-actions .loan-continue-button{height:38px;min-width:136px}
@media(max-width:760px){.lead-full-page.lead-create-page .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-identity-row{grid-template-columns:minmax(0,1fr) auto}.lead-full-page.lead-create-page .lead-identity-validation{grid-column:2}.lead-full-page.lead-create-page .lead-otp-combo{grid-column:1/-1}}
@media(max-width:560px){.lead-full-page.lead-create-page .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-identity-row{grid-template-columns:1fr}.lead-full-page.lead-create-page .lead-identity-validation{grid-column:1}.lead-full-page.lead-create-page .lead-otp-combo{grid-column:1;grid-template-columns:minmax(0,1fr) auto}.lead-full-page.lead-create-page .lead-otp-combo .lead-field{grid-template-columns:minmax(80px,100px) minmax(0,1fr)}.lead-full-page.lead-create-page .lead-step-panel>.lead-personal-grid,.lead-full-page.lead-create-page .lead-step-panel>.lead-address-content,.lead-full-page.lead-create-page .lead-step-panel>.lead-income-content,.lead-full-page.lead-create-page .lead-step-panel>.lead-referral-grid{flex:none}}
.los-page-wrap:has(.lead-full-page.lead-create-page){height:100%;min-height:0;max-width:none;padding:0}
.lead-full-page.lead-create-page{height:100%;min-height:0;align-items:stretch;padding:10px 16px;background:#f1f7f5}
.lead-full-page.lead-create-page .lead-page-content{width:100%;max-width:none;flex:1;min-height:0;margin:0}
.lead-full-page.lead-create-page .lead-form{width:100%;flex:1;min-height:0}
.lead-full-page.lead-create-page .loan-application-card.lead-onboarding-card{flex:1;min-height:0;gap:0;padding:0;border:1px solid #d5e2de;border-radius:10px;background:#fff;box-shadow:0 2px 10px rgba(28,66,55,.06)}
.lead-full-page.lead-create-page .loan-stepper.lead-section-tabs{position:sticky;top:0;z-index:20;display:flex;box-sizing:border-box;width:100%;max-width:100%;align-items:stretch;gap:0;overflow:visible;margin:4px 0 0;padding:0 6px;border:0;border-bottom:1px solid #cbded9;border-radius:0;background:#f4f8f6;box-shadow:none}
.lead-full-page.lead-create-page .lead-section-tabs .loan-step{flex:0 0 auto;width:auto;min-width:0;min-height:40px;padding:7px 12px;border:1px solid #cbded9;border-bottom:0;border-radius:5px 5px 0 0;background:#f4f8f6;color:#49615d;font-size:12px;font-weight:650}
.lead-full-page.lead-create-page .lead-section-tabs .loan-step.active{border-color:#117d73;background:#117d73;color:#fff}
.lead-full-page.lead-create-page .lead-section-back{width:34px;height:34px;min-height:34px;margin-left:auto;justify-self:auto;background:#117d73}
.lead-full-page.lead-create-page .lead-step-panel{flex:1;min-height:0;overflow-y:auto;padding:8px 12px;border:0;border-radius:0 0 9px 9px;background:#fff;box-shadow:none;scrollbar-width:thin;scrollbar-color:#b9d8d1 transparent}
.lead-full-page.lead-create-page .lead-step-panel::-webkit-scrollbar{width:8px}
.lead-full-page.lead-create-page .lead-step-panel::-webkit-scrollbar-thumb{border:2px solid #fff;border-radius:8px;background:#b9d8d1}
.lead-full-page.lead-create-page .lead-field{grid-template-columns:clamp(100px,28%,130px) minmax(0,1fr);gap:4px;color:#294642;font-size:12px;font-weight:600;line-height:1.25}
.lead-full-page.lead-create-page .lead-step-panel input,.lead-full-page.lead-create-page .lead-step-panel select,.lead-full-page.lead-create-page .lead-personal-demographics .lead-calendar-picker .lead-date-picker-trigger,.lead-full-page.lead-create-page .lead-step-panel .lead-field>button,.lead-full-page.lead-create-page .lead-step-panel .lead-verify-button,.lead-full-page.lead-create-page .lead-step-panel .lead-otp-verify{box-sizing:border-box;height:40px!important;min-height:40px!important;border:1px solid #d4e0dc;border-radius:6px;background-color:#f8fbfa;color:#233c3a;font-size:12px}
.lead-full-page.lead-create-page .lead-step-panel .lead-field>input,.lead-full-page.lead-create-page .lead-step-panel .lead-field>select,.lead-full-page.lead-create-page .lead-step-panel .lead-field>.lead-calendar-picker .lead-date-picker-trigger{max-width:280px!important}
.lead-full-page.lead-create-page .lead-pan-identity-row .lead-field>input,.lead-full-page.lead-create-page .lead-personal-identity-row .lead-field>input,.lead-full-page.lead-create-page .lead-otp-combo .lead-field>input{max-width:none!important}
.lead-full-page.lead-create-page .lead-step-panel input:not([type="hidden"]){background-image:none!important;padding-left:10px!important}
.lead-full-page.lead-create-page .lead-step-panel select{padding-left:10px!important}
.lead-full-page.lead-create-page .lead-step-panel input:disabled,.lead-full-page.lead-create-page .lead-step-panel select:disabled{background-color:#eff4f2!important;color:#788b85}
.lead-full-page.lead-create-page .lead-step-panel input[readonly]{background-color:#eff4f2!important}
.lead-full-page.lead-create-page .lead-step-panel input:focus,.lead-full-page.lead-create-page .lead-step-panel select:focus,.lead-full-page.lead-create-page .lead-personal-demographics .lead-calendar-picker .lead-date-picker-trigger:focus-visible{border-color:#16877b;box-shadow:0 0 0 2px rgba(22,135,123,.12)}
.lead-full-page.lead-create-page .lead-personal-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));align-content:start;align-items:center;gap:10px 12px}
.lead-full-page.lead-create-page .lead-personal-name-row,.lead-full-page.lead-create-page .lead-name-first-group,.lead-full-page.lead-create-page .lead-personal-demographics,.lead-full-page.lead-create-page .lead-personal-contact-row,.lead-full-page.lead-create-page .lead-personal-status-row,.lead-full-page.lead-create-page .lead-personal-passport-row{display:contents!important}
.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-actions{grid-column:1/-1;justify-content:flex-start;gap:8px;margin:0}
.lead-full-page.lead-create-page .lead-personal-actions button{height:40px!important;min-height:40px!important;border-color:#b9d8d1;border-radius:6px;background:#eef7f4;color:#14766c;font-size:12px}
.lead-full-page.lead-create-page .lead-personal-demographics .lead-field input{width:100%!important;max-width:none!important}
.lead-full-page.lead-create-page .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-identity-row{grid-column:1/-1;grid-template-columns:minmax(0,1.4fr) auto minmax(0,1.1fr);align-items:center;gap:10px 12px;width:100%;max-width:none;margin:0}
.lead-full-page.lead-create-page .lead-pan-identity-row>.lead-field,.lead-full-page.lead-create-page .lead-personal-identity-row>.lead-field{max-width:none}
.lead-full-page.lead-create-page .lead-identity-validation{min-width:116px;min-height:40px}
.lead-full-page.lead-create-page .lead-otp-combo{grid-template-columns:minmax(0,1fr) auto;gap:8px;width:100%;max-width:none}
.lead-full-page.lead-create-page .lead-otp-combo .lead-field{grid-template-columns:minmax(76px,90px) minmax(0,1fr);gap:6px}
.lead-full-page.lead-create-page .lead-otp-combo .lead-otp-verify{min-width:96px;min-height:40px}
.lead-full-page.lead-create-page .lead-inline-hint,.lead-full-page.lead-create-page .lead-otp-message{font-size:11px}
.lead-full-page.lead-create-page .lead-income-grid,.lead-full-page.lead-create-page .lead-referral-grid{grid-template-columns:repeat(4,minmax(0,1fr));align-items:center;gap:10px 12px}
.lead-full-page.lead-create-page .lead-address-row{grid-template-columns:repeat(4,minmax(0,1fr));align-items:center;gap:10px 12px;padding:12px}
.lead-full-page.lead-create-page .lead-address-row .lead-address-street{grid-column:span 2}
.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns: repeat(2"]{grid-template-columns:repeat(4,minmax(0,1fr))!important;align-items:center;gap:10px 12px!important}
.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns: 1fr 120px"]{grid-template-columns:minmax(0,1fr) 120px!important}
.lead-full-page.lead-create-page .lead-modal-footer{position:sticky;bottom:0;z-index:10;box-sizing:border-box;width:100%;min-height:34px;justify-content:flex-end;align-items:center;margin-top:auto;padding:2px 0;border:0;border-radius:0;background:transparent}
.lead-full-page.lead-create-page .loan-form-actions .loan-back-button,.lead-full-page.lead-create-page .loan-form-actions .loan-continue-button{box-sizing:border-box;flex:0 0 auto!important;width:auto!important;height:34px!important;min-height:34px!important;min-width:0!important;padding:0 12px!important;border-radius:5px;font-size:12px}
.lead-full-page.lead-create-page .loan-form-actions .loan-continue-button{border-color:#117d73;background:#117d73;box-shadow:none}
.lead-full-page.lead-create-page .loan-form-actions .loan-continue-button:hover{background:#0f695f}
@media(max-width:1100px){.lead-full-page.lead-create-page .loan-stepper.lead-section-tabs{display:flex;justify-content:flex-start;overflow-x:auto;scrollbar-width:none}.lead-full-page.lead-create-page .lead-section-tabs .loan-step{min-width:max-content;flex:0 0 auto}.lead-full-page.lead-create-page .lead-field{grid-template-columns:minmax(80px,100px) minmax(0,1fr)}.lead-full-page.lead-create-page .lead-personal-grid,.lead-full-page.lead-create-page .lead-income-grid,.lead-full-page.lead-create-page .lead-referral-grid,.lead-full-page.lead-create-page .lead-address-row,.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns: repeat(2"]{grid-template-columns:repeat(2,minmax(0,1fr))!important}.lead-full-page.lead-create-page .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-identity-row{grid-template-columns:minmax(0,1fr) auto}.lead-full-page.lead-create-page .lead-otp-combo{grid-column:1/-1}}
@media(max-width:600px){.lead-full-page.lead-create-page{padding:8px}.lead-full-page.lead-create-page .lead-step-panel{padding:10px}.lead-full-page.lead-create-page .loan-stepper.lead-section-tabs{display:flex;width:100%;max-width:100%;overflow-x:auto;scrollbar-width:none}.lead-full-page.lead-create-page .lead-section-tabs .loan-step{flex:0 0 118px;min-height:42px;padding:5px 3px;font-size:10px}.lead-full-page.lead-create-page .lead-section-back{flex:0 0 34px;margin-left:auto}.lead-full-page.lead-create-page .lead-personal-grid,.lead-full-page.lead-create-page .lead-income-grid,.lead-full-page.lead-create-page .lead-referral-grid,.lead-full-page.lead-create-page .lead-address-row,.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns: repeat(2"]{grid-template-columns:1fr!important}.lead-full-page.lead-create-page .lead-field{grid-template-columns:minmax(88px,38%) minmax(0,1fr)}.lead-full-page.lead-create-page .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-identity-row{grid-template-columns:1fr}.lead-full-page.lead-create-page .lead-identity-validation,.lead-full-page.lead-create-page .lead-otp-combo{grid-column:1}.lead-full-page.lead-create-page .lead-otp-combo{grid-template-columns:minmax(0,1fr) auto}.lead-full-page.lead-create-page .lead-address-row .lead-address-street{grid-column:1}.lead-full-page.lead-create-page .lead-modal-footer{justify-content:flex-end}.lead-full-page.lead-create-page .loan-form-actions .loan-back-button,.lead-full-page.lead-create-page .loan-form-actions .loan-continue-button{flex:0 0 auto!important;width:auto!important;min-width:0!important}}
.lead-full-page.lead-create-page .lead-step-panel>.lead-address-content,.lead-full-page.lead-create-page .lead-step-panel>.lead-income-content,.lead-full-page.lead-create-page .lead-step-panel>.lead-referral-grid,.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns"]{align-content:start!important}
.lead-full-page.lead-create-page .lead-step-panel>.lead-address-content,.lead-full-page.lead-create-page .lead-step-panel>.lead-income-content{gap:12px}
.lead-full-page.lead-create-page .lead-step-panel .lead-field[style*="flex-direction: column"]{grid-template-columns:clamp(100px,28%,130px) minmax(0,1fr)!important;gap:4px!important}
.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns: 1fr 120px"]{grid-template-columns:minmax(0,1fr) minmax(110px,.6fr)!important}
.lead-full-page.lead-create-page .lead-address-rows{gap:10px}
.lead-full-page.lead-create-page .lead-address-row{align-content:start;gap:10px 12px;padding:12px;border-color:#d5e2de;border-radius:7px;background:#fbfdfc}
.lead-full-page.lead-create-page .lead-referral-grid{align-content:start;gap:12px}
.lead-full-page.lead-create-page .lead-income-content{align-content:start;gap:12px}
@media(max-width:600px){.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns: 1fr 120px"]{grid-template-columns:1fr!important}.lead-full-page.lead-create-page .lead-address-row .lead-address-street{grid-column:1}}
.lead-full-page.lead-create-page .lead-step-panel .lead-field>input,.lead-full-page.lead-create-page .lead-step-panel .lead-field>select,.lead-full-page.lead-create-page .lead-step-panel .lead-field>.lead-calendar-picker .lead-date-picker-trigger{justify-self:end}
.lead-full-page.lead-create-page .lead-personal-demographics .lead-field input{width:100%!important;max-width:280px!important;justify-self:end}
.lead-full-page.lead-create-page .lead-pan-identity-row .lead-field>input,.lead-full-page.lead-create-page .lead-personal-identity-row .lead-field>input{max-width:280px!important}
.lead-full-page.lead-create-page .lead-otp-combo .lead-field>input{max-width:180px!important}
@media(min-width:1101px){.lead-full-page.lead-create-page .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-identity-row{grid-template-columns:minmax(320px,420px) 116px minmax(360px,420px);justify-content:start;align-content:start}.lead-full-page.lead-create-page .lead-pan-identity-row>.lead-field,.lead-full-page.lead-create-page .lead-personal-identity-row>.lead-field{grid-template-columns:130px minmax(0,1fr)}}
.lead-full-page.lead-create-page{padding:16px clamp(16px,2vw,32px);background:#f3f7fa}
.lead-full-page.lead-create-page>.lead-flow-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;width:100%;max-width:1440px;margin:0 auto 12px}
.lead-full-page.lead-create-page .lead-flow-heading h1{margin:0;color:#1d405f;font-size:22px;font-weight:700;letter-spacing:-.02em;line-height:1.25}
.lead-full-page.lead-create-page .lead-flow-heading p{margin:4px 0 0;color:#697c8c;font-size:12px;line-height:1.4}
.lead-full-page.lead-create-page .lead-page-content,.lead-full-page.lead-create-page .lead-form{min-height:0}
.lead-full-page.lead-create-page .loan-application-card.lead-onboarding-card{overflow:hidden;border:1px solid #cbd9e3;border-radius:8px;background:#fff;box-shadow:0 3px 12px rgba(27,63,89,.06)}
.lead-full-page.lead-create-page .loan-stepper.lead-section-tabs{flex:0 0 auto;align-items:stretch;gap:0;padding:0 10px;border-bottom:1px solid #bdcedb;background:#f2f7fa}
.lead-full-page.lead-create-page .lead-section-tabs .loan-step{flex:1 1 auto;min-width:112px;min-height:42px;padding:8px 14px;border:1px solid #c7d7e2;border-bottom:0;border-radius:5px 5px 0 0;background:#f2f7fa;color:#38566d;font-size:12px;font-weight:600}
.lead-full-page.lead-create-page .lead-section-tabs .loan-step.active{border-color:#95b6cd;background:#dceaf3;color:#1d4b6a}
.lead-full-page.lead-create-page .lead-section-tabs .loan-step.done{background:#f4f8fa;color:#36715e}
.lead-full-page.lead-create-page .lead-section-back{flex:0 0 34px;margin-left:auto;border-color:#176f75;background:#176f75;color:#fff}
.lead-full-page.lead-create-page .lead-section-back:hover{background:#125c63}
.lead-full-page.lead-create-page .lead-step-panel{flex:1;overflow:auto;padding:20px clamp(18px,2vw,30px);border:0;border-radius:0;background:#edf4f8;box-shadow:none}
.lead-full-page.lead-create-page .lead-step-panel>.lead-personal-grid,.lead-full-page.lead-create-page .lead-step-panel>.lead-address-content,.lead-full-page.lead-create-page .lead-step-panel>.lead-income-content,.lead-full-page.lead-create-page .lead-step-panel>.lead-referral-grid,.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns"]{align-content:start!important}
.lead-full-page.lead-create-page .lead-field{grid-template-columns:minmax(108px,132px) minmax(0,1fr);gap:10px;color:#294b63;font-size:11px;font-weight:600}
.lead-full-page.lead-create-page .lead-personal-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px 22px}
.lead-full-page.lead-create-page .lead-personal-grid>.lead-field{grid-column:auto}
.lead-full-page.lead-create-page .lead-personal-demographics{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px 22px}
.lead-full-page.lead-create-page .lead-personal-contact-row,.lead-full-page.lead-create-page .lead-personal-status-row,.lead-full-page.lead-create-page .lead-personal-passport-row{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px 22px}
.lead-full-page.lead-create-page .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-identity-row{grid-template-columns:minmax(250px,1fr) auto minmax(280px,1fr);gap:12px 18px}
.lead-full-page.lead-create-page .lead-identity-validation{min-width:112px}
.lead-full-page.lead-create-page .lead-income-grid,.lead-full-page.lead-create-page .lead-referral-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px 22px}
.lead-full-page.lead-create-page .lead-referral-channel,.lead-full-page.lead-create-page .lead-referral-date,.lead-full-page.lead-create-page .lead-referral-partner-id,.lead-full-page.lead-create-page .lead-referral-partner-name,.lead-full-page.lead-create-page .lead-referral-employee-id,.lead-full-page.lead-create-page .lead-referral-employee-name{grid-column:auto;grid-row:auto;max-width:none}
.lead-full-page.lead-create-page .lead-address-row{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px 22px;padding:16px;background:#fff}
.lead-full-page.lead-create-page .lead-address-row .lead-address-street{grid-column:auto}
.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns: repeat(2"]{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:14px 22px!important}
.lead-full-page.lead-create-page .lead-modal-footer{position:static;flex:0 0 auto;justify-content:space-between;margin-top:16px;padding-top:14px;border-top:1px solid #d6e1e8;background:transparent}
.lead-full-page.lead-create-page .lead-modal-footer.first-step{justify-content:flex-end}
.lead-full-page.lead-create-page .loan-form-actions .loan-back-button,.lead-full-page.lead-create-page .loan-form-actions .loan-continue-button{height:40px;min-height:40px;min-width:118px;border-radius:6px;font-size:12px}
.lead-full-page.lead-create-page .loan-form-actions .loan-back-button{border-color:#c4d3dd;background:#fff;color:#34566d}
.lead-full-page.lead-create-page .loan-form-actions .loan-continue-button{border-color:#176f75;background:#176f75;color:#fff;box-shadow:0 2px 6px rgba(23,111,117,.16)}
.lead-full-page.lead-create-page .loan-form-actions .loan-continue-button:hover{background:#125c63}
@media(max-height:820px){.lead-full-page.lead-create-page{padding-top:12px;padding-bottom:12px}.lead-full-page.lead-create-page .lead-step-panel{padding-top:16px;padding-bottom:16px}.lead-full-page.lead-create-page .lead-step-panel input,.lead-full-page.lead-create-page .lead-step-panel select,.lead-full-page.lead-create-page .lead-personal-demographics .lead-calendar-picker .lead-date-picker-trigger{height:36px;min-height:36px}.lead-full-page.lead-create-page .lead-field{font-size:11px}.lead-full-page.lead-create-page .lead-modal-footer{padding-top:12px}}
@media(max-width:900px){.lead-full-page.lead-create-page .lead-field{grid-template-columns:minmax(92px,120px) minmax(0,1fr)}.lead-full-page.lead-create-page .lead-personal-grid,.lead-full-page.lead-create-page .lead-income-grid,.lead-full-page.lead-create-page .lead-referral-grid,.lead-full-page.lead-create-page .lead-address-row,.lead-full-page.lead-create-page .lead-personal-contact-row,.lead-full-page.lead-create-page .lead-personal-status-row,.lead-full-page.lead-create-page .lead-personal-passport-row{grid-template-columns:repeat(2,minmax(0,1fr))}.lead-full-page.lead-create-page .lead-personal-demographics{grid-template-columns:repeat(2,minmax(0,1fr))}.lead-full-page.lead-create-page .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-identity-row{grid-template-columns:minmax(0,1fr) auto}.lead-full-page.lead-create-page .lead-otp-combo{grid-column:1/-1}}
@media(max-width:760px){.lead-full-page.lead-create-page{padding:12px 16px 20px}.lead-full-page.lead-create-page .loan-stepper.lead-section-tabs{justify-content:flex-start;overflow-x:auto}.lead-full-page.lead-create-page .lead-section-tabs .loan-step{flex:0 0 auto;min-width:132px}.lead-full-page.lead-create-page .lead-step-panel{flex:none;min-height:auto;overflow:visible;padding:16px}.lead-full-page.lead-create-page .lead-personal-grid,.lead-full-page.lead-create-page .lead-income-grid,.lead-full-page.lead-create-page .lead-referral-grid,.lead-full-page.lead-create-page .lead-address-row,.lead-full-page.lead-create-page .lead-personal-contact-row,.lead-full-page.lead-create-page .lead-personal-status-row,.lead-full-page.lead-create-page .lead-personal-passport-row{grid-template-columns:1fr}.lead-full-page.lead-create-page .lead-personal-demographics{grid-template-columns:repeat(2,minmax(0,1fr))}.lead-full-page.lead-create-page .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-identity-row{grid-template-columns:1fr}.lead-full-page.lead-create-page .lead-identity-validation,.lead-full-page.lead-create-page .lead-otp-combo{grid-column:1}.lead-full-page.lead-create-page .lead-otp-combo{grid-template-columns:minmax(0,1fr) auto}}
@media(max-width:560px){.lead-full-page.lead-create-page{padding:10px}.lead-full-page.lead-create-page>.lead-flow-heading{margin-bottom:10px}.lead-full-page.lead-create-page .lead-flow-heading h1{font-size:19px}.lead-full-page.lead-create-page .lead-flow-heading p{font-size:11px}.lead-full-page.lead-create-page .lead-step-panel{padding:12px}.lead-full-page.lead-create-page .lead-field{grid-template-columns:minmax(88px,38%) minmax(0,1fr);gap:8px}.lead-full-page.lead-create-page .lead-personal-demographics{grid-template-columns:1fr}.lead-full-page.lead-create-page .lead-modal-footer{justify-content:flex-end}.lead-full-page.lead-create-page .loan-form-actions .loan-back-button,.lead-full-page.lead-create-page .loan-form-actions .loan-continue-button{min-width:100px}}
.lead-full-page.lead-create-page{height:auto;min-height:100%;padding:8px clamp(10px,1.4vw,18px);overflow:visible}
.lead-full-page.lead-create-page>.lead-flow-heading{margin-bottom:5px}
.lead-full-page.lead-create-page .lead-page-content,.lead-full-page.lead-create-page .lead-form{flex:0 0 auto;min-height:0}
.lead-full-page.lead-create-page .loan-application-card.lead-onboarding-card{flex:0 0 auto;min-height:0}
.los-main-content:has(.lead-full-page.lead-create-page){overflow-x:hidden;overflow-y:auto;scrollbar-width:none}
.los-main-content:has(.lead-full-page.lead-create-page)::-webkit-scrollbar{display:none}
.los-page-wrap:has(.lead-full-page.lead-create-page){height:auto;min-height:0;flex:0 0 auto;overflow:visible}
.lead-full-page.lead-create-page .loan-stepper.lead-section-tabs{position:static;min-height:0;margin:0;padding:0 4px;scrollbar-width:none}
.lead-full-page.lead-create-page .lead-section-tabs .loan-step{min-height:38px;padding:5px 8px}
.lead-full-page.lead-create-page .lead-section-back{margin-right:2px}
.lead-full-page.lead-create-page .lead-step-panel{flex:0 0 auto;min-height:0;overflow:visible;padding:10px 12px}
.lead-full-page.lead-create-page .lead-personal-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:8px 12px}
.lead-full-page.lead-create-page .lead-personal-grid>.lead-prefix-field{grid-template-columns:1fr;align-content:start}
.lead-full-page.lead-create-page .lead-personal-grid>.lead-prefix-field select{width:36%!important;min-width:84px;justify-self:start}
.lead-full-page.lead-create-page .lead-personal-grid>.lead-field{grid-column:auto}
.lead-full-page.lead-create-page .lead-personal-demographics{grid-template-columns:repeat(4,minmax(0,1fr));gap:8px 12px}
.lead-full-page.lead-create-page .lead-personal-contact-row,.lead-full-page.lead-create-page .lead-personal-status-row,.lead-full-page.lead-create-page .lead-personal-passport-row{grid-template-columns:repeat(4,minmax(0,1fr));gap:8px 12px}
.lead-full-page.lead-create-page .lead-income-grid,.lead-full-page.lead-create-page .lead-referral-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:8px 12px}
.lead-full-page.lead-create-page .lead-address-row{grid-template-columns:repeat(4,minmax(0,1fr));gap:8px 12px;padding:10px}
.lead-full-page.lead-create-page .lead-address-row .lead-address-street{grid-column:auto}
.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns: repeat(2"]{grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:8px 12px!important}
.lead-full-page.lead-create-page .lead-field{grid-template-columns:minmax(82px,108px) minmax(0,1fr);gap:7px}
.lead-full-page.lead-create-page .lead-step-panel .lead-field>input,.lead-full-page.lead-create-page .lead-step-panel .lead-field>select,.lead-full-page.lead-create-page .lead-step-panel .lead-field>.lead-calendar-picker .lead-date-picker-trigger{justify-self:stretch;width:100%;max-width:none!important}
.lead-full-page.lead-create-page .lead-step-panel input,.lead-full-page.lead-create-page .lead-step-panel select,.lead-full-page.lead-create-page .lead-step-panel .lead-calendar-picker .lead-date-picker-trigger{height:34px;min-height:34px;padding:0 8px!important}
.lead-full-page.lead-create-page .lead-table-section{gap:6px;padding:8px}
.lead-full-page.lead-create-page .lead-modal-footer{position:static;min-height:0;margin-top:8px;padding:8px 0 0}
@media(max-width:1000px){.lead-full-page.lead-create-page .lead-personal-grid,.lead-full-page.lead-create-page .lead-personal-demographics,.lead-full-page.lead-create-page .lead-personal-contact-row,.lead-full-page.lead-create-page .lead-personal-status-row,.lead-full-page.lead-create-page .lead-personal-passport-row,.lead-full-page.lead-create-page .lead-income-grid,.lead-full-page.lead-create-page .lead-referral-grid,.lead-full-page.lead-create-page .lead-address-row,.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns: repeat(2"]{grid-template-columns:repeat(2,minmax(0,1fr))!important}.lead-full-page.lead-create-page .lead-personal-grid>.lead-prefix-field{grid-template-columns:minmax(82px,108px) minmax(0,1fr)}.lead-full-page.lead-create-page .lead-personal-grid>.lead-prefix-field select{width:100%!important}}
@media(max-width:760px){.lead-full-page.lead-create-page .lead-personal-grid,.lead-full-page.lead-create-page .lead-personal-demographics,.lead-full-page.lead-create-page .lead-personal-contact-row,.lead-full-page.lead-create-page .lead-personal-status-row,.lead-full-page.lead-create-page .lead-personal-passport-row,.lead-full-page.lead-create-page .lead-income-grid,.lead-full-page.lead-create-page .lead-referral-grid,.lead-full-page.lead-create-page .lead-address-row,.lead-full-page.lead-create-page .lead-step-panel>div[style*="grid-template-columns: repeat(2"]{grid-template-columns:1fr!important}.lead-full-page.lead-create-page .lead-personal-grid>.lead-prefix-field{grid-template-columns:minmax(82px,108px) minmax(0,1fr)}.lead-full-page.lead-create-page .lead-personal-grid>.lead-prefix-field select{width:100%!important}.lead-full-page.lead-create-page .lead-field{grid-template-columns:minmax(88px,38%) minmax(0,1fr)}}
.lead-full-page.lead-create-page .loan-application-card.lead-onboarding-card{border-radius:16px}
.lead-full-page.lead-create-page .loan-stepper.lead-section-tabs{align-items:stretch;padding:8px 18px 0;border:1px solid #dce5eb;border-bottom:1px solid #b8cbd8;border-radius:15px 15px 0 0;background:#f7f9fb}
.lead-full-page.lead-create-page .lead-section-tabs .loan-step{flex:0 0 auto;width:auto;min-width:0;height:40px;min-height:40px;margin:0;padding:0 14px;border:1px solid #b9ccda;border-bottom:0;border-radius:5px 5px 0 0;background:#fff;color:#34566d;font-size:13px;font-weight:500;white-space:nowrap}
.lead-full-page.lead-create-page .lead-section-tabs .loan-step.active{border-color:#98b8cf;background:#deebf4;color:#164d70;font-weight:700}
.lead-full-page.lead-create-page .lead-section-tabs .loan-step.done{background:#f6fafc;color:#39735f}
.lead-full-page.lead-create-page .lead-section-back{align-self:center;width:36px;min-width:36px;height:36px;min-height:36px;margin-left:auto;border:0;border-radius:5px;background:#315f7b;color:#fff}
.lead-full-page.lead-create-page .lead-section-back:hover{background:#244d66}
.lead-full-page.lead-create-page .lead-step-panel{padding:16px clamp(14px,1.6vw,22px);border-radius:0 0 15px 15px;background:#f2f7fa}
.lead-full-page.lead-create-page .lead-personal-grid,.lead-full-page.lead-create-page .lead-personal-demographics,.lead-full-page.lead-create-page .lead-personal-contact-row,.lead-full-page.lead-create-page .lead-personal-status-row,.lead-full-page.lead-create-page .lead-personal-passport-row,.lead-full-page.lead-create-page .lead-income-grid,.lead-full-page.lead-create-page .lead-referral-grid{gap:12px 16px}
.lead-full-page.lead-create-page .lead-address-row{gap:12px 16px;padding:12px}
.lead-full-page.lead-create-page .lead-field{grid-template-columns:minmax(76px,90px) minmax(0,1fr);gap:8px}
.lead-full-page.lead-create-page .lead-field>span{line-height:1.3}
.lead-full-page.lead-create-page .lead-step-panel input,.lead-full-page.lead-create-page .lead-step-panel select,.lead-full-page.lead-create-page .lead-step-panel .lead-calendar-picker .lead-date-picker-trigger{height:36px;min-height:36px}
@media(max-width:1000px){.lead-full-page.lead-create-page .lead-section-tabs .loan-step{height:40px;min-height:40px;padding:0 12px}.lead-full-page.lead-create-page .lead-step-panel{padding:14px}}
@media(max-width:760px){.lead-full-page.lead-create-page .loan-stepper.lead-section-tabs{padding:6px 8px 0;border-radius:12px 12px 0 0}.lead-full-page.lead-create-page .lead-section-tabs .loan-step{height:38px;min-height:38px;padding:0 12px;font-size:12px}.lead-full-page.lead-create-page .lead-step-panel{padding:12px}.lead-full-page.lead-create-page .lead-field{grid-template-columns:minmax(88px,38%) minmax(0,1fr)}}
.lead-full-page.lead-create-page .lead-personal-grid{grid-template-columns:minmax(0,1fr);gap:14px;max-width:1200px;margin-left:0;margin-right:auto}
.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-name-row,.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-actions,.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-demographics,.lead-full-page.lead-create-page .lead-personal-grid>.lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-identity-row{grid-column:1/-1;min-width:0;width:100%;max-width:none}
.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-followup-grid{display:grid!important;grid-column:1/-1;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-areas:"mobile email ." "residential gender marital" "passport expiry income";align-items:start;gap:12px 16px;width:100%;max-width:1320px;margin-left:0;margin-right:auto}
.lead-full-page.lead-create-page .lead-mobile-field{grid-area:mobile}
.lead-full-page.lead-create-page .lead-email-field{grid-area:email}
.lead-full-page.lead-create-page .lead-contact-residential{grid-area:residential}
.lead-full-page.lead-create-page .lead-contact-gender{grid-area:gender}
.lead-full-page.lead-create-page .lead-contact-marital{grid-area:marital}
.lead-full-page.lead-create-page .lead-contact-passport{grid-area:passport}
.lead-full-page.lead-create-page .lead-contact-passport-expiry{grid-area:expiry}
.lead-full-page.lead-create-page .lead-contact-income{grid-area:income}
.lead-full-page.lead-create-page .lead-personal-name-row{display:grid!important;grid-template-columns:minmax(72px,.5fr) repeat(3,minmax(0,1fr));align-items:end;gap:12px}
.lead-full-page.lead-create-page .lead-name-first-group{display:contents}
.lead-full-page.lead-create-page .lead-personal-name-row .lead-prefix-field select{width:100%!important;min-width:0}
.lead-full-page.lead-create-page .lead-personal-demographics{display:grid!important;grid-template-columns:minmax(0,1.15fr) minmax(72px,.52fr) minmax(0,.95fr) minmax(0,1.3fr);gap:12px}
.lead-full-page.lead-create-page .lead-personal-demographics .lead-branch-field{min-width:0}
.lead-full-page.lead-create-page .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-identity-row{display:grid;grid-template-columns:minmax(180px,1.1fr) auto minmax(0,1fr);align-items:end;gap:12px 16px}
.lead-full-page.lead-create-page .lead-personal-grid .lead-field{display:grid!important;grid-template-columns:minmax(100px,130px) minmax(0,1fr)!important;align-items:center;column-gap:10px;min-width:0}
.lead-full-page.lead-create-page .lead-personal-grid .lead-field>.lead-inline-hint{grid-column:1/-1}
.lead-full-page.lead-create-page .lead-pan-identity-row>.lead-field input,.lead-full-page.lead-create-page .lead-personal-identity-row>.lead-field input{max-width:280px!important}
.lead-full-page.lead-create-page .lead-otp-combo{display:grid;grid-template-columns:minmax(90px,1fr) auto;align-items:end;gap:10px;justify-self:start;width:100%;max-width:280px!important;min-width:0}
.lead-full-page.lead-create-page .lead-otp-combo .lead-field input{max-width:140px!important}
.lead-full-page.lead-create-page .lead-identity-validation{align-self:end}
.lead-full-page.lead-create-page .lead-pan-identity-row>.lead-inline-hint,.lead-full-page.lead-create-page .lead-pan-identity-row>.lead-otp-message,.lead-full-page.lead-create-page .lead-personal-identity-row>.lead-inline-hint,.lead-full-page.lead-create-page .lead-personal-identity-row>.lead-otp-message{grid-column:1/-1}
.lead-full-page.lead-create-page .lead-tenure-row{display:grid;grid-column:span 2;grid-template-columns:minmax(0,1.35fr) minmax(120px,.8fr);align-items:start;gap:12px 16px;min-width:0}
@media(max-width:1000px){.lead-full-page.lead-create-page .lead-personal-name-row{grid-template-columns:minmax(0,.85fr) minmax(0,1.15fr)}}
@media(max-width:760px){.lead-full-page.lead-create-page .lead-personal-grid .lead-field{grid-template-columns:minmax(88px,105px) minmax(0,1fr)!important}.lead-full-page.lead-create-page .lead-personal-name-row{grid-template-columns:repeat(2,minmax(0,1fr))}.lead-full-page.lead-create-page .lead-personal-demographics{grid-template-columns:minmax(0,1fr) minmax(72px,.65fr)}.lead-full-page.lead-create-page .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-identity-row{grid-template-columns:minmax(0,1fr) auto}.lead-full-page.lead-create-page .lead-otp-combo{grid-column:1/-1}.lead-full-page.lead-create-page .lead-personal-followup-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.lead-full-page.lead-create-page .lead-tenure-row{grid-column:span 1;grid-template-columns:minmax(0,1fr) minmax(100px,.7fr)}}
@media(max-width:560px){.lead-full-page.lead-create-page .lead-personal-grid .lead-field{grid-template-columns:minmax(88px,100px) minmax(0,1fr)!important}.lead-full-page.lead-create-page .lead-personal-name-row,.lead-full-page.lead-create-page .lead-personal-demographics{grid-template-columns:1fr}.lead-full-page.lead-create-page .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-identity-row{grid-template-columns:minmax(0,1fr)}.lead-full-page.lead-create-page .lead-identity-validation,.lead-full-page.lead-create-page .lead-otp-combo{grid-column:1}.lead-full-page.lead-create-page .lead-personal-followup-grid{grid-template-columns:1fr;grid-template-areas:"mobile" "email" "residential" "gender" "marital" "passport" "expiry" "income"}.lead-full-page.lead-create-page .lead-tenure-row{grid-template-columns:minmax(0,1fr) minmax(90px,.7fr)}}
.lead-full-page.lead-create-page .lead-personal-name-row .lead-prefix-field{grid-template-columns:minmax(0,86px) minmax(0,1fr)!important}
.lead-full-page.lead-create-page .lead-personal-name-row .lead-prefix-field select{max-width:96px!important}
.lead-full-page.lead-create-page .lead-personal-demographics .lead-age-field{grid-template-columns:minmax(0,86px) minmax(0,84px)!important}
.lead-full-page.lead-create-page .lead-personal-demographics .lead-age-field input{max-width:84px!important}
.lead-full-page.lead-create-page .lead-personal-actions button{height:34px!important;min-height:34px!important;padding:0 12px!important;font-size:11px!important}
.lead-full-page.lead-create-page .lead-otp-combo .lead-field{grid-template-columns:minmax(68px,76px) minmax(0,88px)!important;column-gap:6px}
.lead-full-page.lead-create-page .lead-otp-combo .lead-field input{max-width:88px!important}
.lead-full-page.lead-create-page .lead-personal-followup-grid .lead-mobile-field input{max-width:260px!important}
.lead-full-page.lead-create-page .lead-personal-followup-grid .lead-email-field input{max-width:360px!important}
.lead-full-page.lead-create-page .lead-personal-grid{max-width:1400px}
.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-name-row,.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-actions,.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-demographics,.lead-full-page.lead-create-page .lead-personal-grid>.lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-identity-row,.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-followup-grid{box-sizing:border-box;width:100%;max-width:1400px!important;margin-left:0!important;margin-right:auto!important}
.lead-full-page.lead-create-page .lead-personal-name-row{grid-template-columns:repeat(4,minmax(0,1fr));gap:8px 10px}
.lead-full-page.lead-create-page .lead-personal-demographics{grid-template-columns:repeat(4,minmax(0,1fr));gap:8px 10px}
.lead-full-page.lead-create-page .lead-personal-name-row .lead-field,.lead-full-page.lead-create-page .lead-personal-demographics .lead-field{grid-template-columns:minmax(0,86px) minmax(0,1fr)!important;column-gap:4px}
.lead-full-page.lead-create-page .lead-personal-followup-grid{grid-template-columns:repeat(4,minmax(0,1fr));grid-template-areas:"mobile email . ." "residential gender marital ." "passport expiry income ."}
.lead-full-page.lead-create-page .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-identity-row{grid-template-columns:repeat(4,minmax(0,1fr));align-items:end}
.lead-full-page.lead-create-page .lead-pan-identity-row>.lead-field,.lead-full-page.lead-create-page .lead-personal-identity-row>.lead-field{grid-column:span 2}
.lead-full-page.lead-create-page .lead-identity-validation{grid-column:3;justify-self:start}
.lead-full-page.lead-create-page .lead-pan-identity-row .lead-otp-combo,.lead-full-page.lead-create-page .lead-personal-identity-row .lead-otp-combo{grid-column:4;max-width:260px!important}
@media(max-width:1000px){.lead-full-page.lead-create-page .lead-personal-name-row{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:760px){.lead-full-page.lead-create-page .lead-personal-name-row,.lead-full-page.lead-create-page .lead-personal-demographics{grid-template-columns:repeat(2,minmax(0,1fr))}.lead-full-page.lead-create-page .lead-personal-followup-grid{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-areas:"mobile email" "residential gender" "passport expiry" "marital income"}.lead-full-page.lead-create-page .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-identity-row{grid-template-columns:repeat(2,minmax(0,1fr))}.lead-full-page.lead-create-page .lead-pan-identity-row>.lead-field,.lead-full-page.lead-create-page .lead-personal-identity-row>.lead-field{grid-column:1}.lead-full-page.lead-create-page .lead-identity-validation{grid-column:2}.lead-full-page.lead-create-page .lead-pan-identity-row .lead-otp-combo,.lead-full-page.lead-create-page .lead-personal-identity-row .lead-otp-combo{grid-column:1/-1}}
@media(max-width:560px){.lead-full-page.lead-create-page .lead-personal-name-row,.lead-full-page.lead-create-page .lead-personal-demographics{grid-template-columns:1fr}.lead-full-page.lead-create-page .lead-personal-followup-grid{grid-template-columns:1fr;grid-template-areas:"mobile" "email" "residential" "gender" "marital" "passport" "expiry" "income"}.lead-full-page.lead-create-page .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-personal-identity-row{grid-template-columns:1fr}.lead-full-page.lead-create-page .lead-pan-identity-row>.lead-field,.lead-full-page.lead-create-page .lead-personal-identity-row>.lead-field{grid-column:1}.lead-full-page.lead-create-page .lead-identity-validation,.lead-full-page.lead-create-page .lead-pan-identity-row .lead-otp-combo,.lead-full-page.lead-create-page .lead-personal-identity-row .lead-otp-combo{grid-column:1}}
.lead-full-page.lead-create-page .lead-personal-name-row{grid-template-columns:190px repeat(3,minmax(0,1fr))}
@media(max-width:760px){.lead-full-page.lead-create-page .lead-personal-name-row{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:560px){.lead-full-page.lead-create-page .lead-personal-name-row{grid-template-columns:1fr}}
.lead-full-page.lead-create-page{background:#edf5fa;color:#244e6c}
.los-main-content:has(.lead-full-page.lead-create-page),.los-page-wrap:has(.lead-full-page.lead-create-page){background:#edf5fa}
.lead-full-page.lead-create-page>.loan-onboarding-heading h1{color:#244e6c!important;font-family:inherit}
.lead-full-page.lead-create-page .loan-stepper{border-bottom:1px solid #b5c8d6;background:#f2f7fa}
.lead-full-page.lead-create-page .loan-step{color:#526b7a}
.lead-full-page.lead-create-page .loan-step.active{border-bottom-color:#315f80;background:#eaf4f8;color:#244e6c}
.lead-full-page.lead-create-page .loan-step.done{color:#315f80}
.lead-full-page.lead-create-page .lead-step-panel{border:1px solid #b5c8d6;border-radius:4px;background:#eaf4f8;box-shadow:none}
.lead-full-page.lead-create-page .lead-step-panel>h2{border-bottom-color:#b5c8d6;color:#244e6c;font-family:inherit;font-size:14px}
.lead-full-page.lead-create-page .lead-field{color:#244e6c;font-family:inherit;font-size:11px;font-weight:600}
.lead-full-page.lead-create-page .lead-step-panel .lead-field>input,.lead-full-page.lead-create-page .lead-step-panel .lead-field>select,.lead-full-page.lead-create-page .lead-step-panel .lead-field>.lead-calendar-picker .lead-date-picker-trigger{box-sizing:border-box;width:100%!important;min-width:0;height:32px!important;min-height:32px!important;justify-self:stretch!important;padding:0 8px!important;border:1px solid #b5c8d6!important;border-radius:3px!important;background-color:#f7fbff!important;background-image:none!important;color:#244e6c!important;font-family:inherit;font-size:11px!important;box-shadow:none}
.lead-full-page.lead-create-page .lead-step-panel .lead-field>input:focus,.lead-full-page.lead-create-page .lead-step-panel .lead-field>select:focus,.lead-full-page.lead-create-page .lead-step-panel .lead-field>.lead-calendar-picker .lead-date-picker-trigger:focus-visible{border-color:#315f80!important;outline:none;box-shadow:0 0 0 2px rgba(49,95,128,.14)}
.lead-full-page.lead-create-page .lead-step-panel input:disabled,.lead-full-page.lead-create-page .lead-step-panel select:disabled,.lead-full-page.lead-create-page .lead-step-panel input[readonly]{background:#eaf4f8!important;color:#526b7a!important}
.lead-full-page.lead-create-page .lead-address-row,.lead-full-page.lead-create-page .lead-table-section,.lead-full-page.lead-create-page .lead-income-table tbody tr{border-color:#b5c8d6;border-radius:4px;background:#f7fbff}
.lead-full-page.lead-create-page .lead-table-heading h4{color:#244e6c;font-family:inherit;font-size:12px}
.lead-full-page.lead-create-page .lead-data-table{border-color:#b5c8d6}
.lead-full-page.lead-create-page .lead-data-table th,.lead-full-page.lead-create-page .lead-data-table td{border-color:#b5c8d6;color:#244e6c;font-family:inherit}
.lead-full-page.lead-create-page .lead-data-table th{background:#eaf4f8}
.lead-full-page.lead-create-page .lead-data-table td input{height:32px;min-height:32px;border-color:#b5c8d6;border-radius:3px;background:#f7fbff!important;color:#244e6c;font-family:inherit;font-size:11px}
.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-actions button,.lead-full-page.lead-create-page .lead-verify-button,.lead-full-page.lead-create-page .lead-otp-verify,.lead-full-page.lead-create-page .lead-table-add,.lead-full-page.lead-create-page .lead-data-table td button,.lead-full-page.lead-create-page .loan-form-actions .loan-back-button{height:32px!important;min-height:32px!important;border:1px solid #b5c8d6!important;border-radius:3px!important;background:#f7fbff!important;color:#244e6c!important;font-family:inherit;font-size:11px;font-weight:600}
.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-actions button:hover,.lead-full-page.lead-create-page .lead-verify-button:hover,.lead-full-page.lead-create-page .lead-otp-verify:hover,.lead-full-page.lead-create-page .lead-table-add:hover,.lead-full-page.lead-create-page .lead-data-table td button:hover,.lead-full-page.lead-create-page .loan-form-actions .loan-back-button:hover{background:#eaf4f8!important}
.lead-full-page.lead-create-page .loan-form-actions .loan-continue-button{border:1px solid #315f80!important;border-radius:3px!important;background:#315f80!important;color:#fff!important;font-family:inherit;font-size:11px;font-weight:600;box-shadow:none}
.lead-full-page.lead-create-page .loan-form-actions .loan-continue-button:hover{background:#244e6c!important}
.lead-full-page.lead-create-page .lead-modal-footer{border-top-color:#b5c8d6}
.lead-full-page.lead-create-page .lead-referral-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px 16px}
.lead-full-page.lead-create-page .lead-referral-grid .lead-referral-partner-name,.lead-full-page.lead-create-page .lead-referral-grid .lead-referral-employee-name{width:100%;max-width:none}
.lead-full-page.lead-create-page .lead-referral-grid .lead-referral-partner-name input,.lead-full-page.lead-create-page .lead-referral-grid .lead-referral-employee-name input{box-sizing:border-box;width:100%!important;max-width:none!important;justify-self:stretch!important}
.lead-full-page.lead-create-page{font-family:"DM Sans","Segoe UI",Arial,sans-serif;color:#263b49;background:#f4f7fa}
.lead-full-page.lead-create-page .loan-application-card.lead-onboarding-card{border:1px solid #b5c8d6;border-radius:4px;background:#fff;box-shadow:none}
.lead-full-page.lead-create-page .loan-stepper.lead-section-tabs{align-items:flex-end;gap:2px;margin-bottom:0;padding:0 8px;border-bottom:1px solid #b5c8d6;background:transparent}
.lead-full-page.lead-create-page .lead-section-tabs .loan-step{height:auto;min-height:32px;padding:5px 10px;border:1px solid #b5c8d6;border-bottom:0;border-radius:3px 3px 0 0;background:#f7fbff;color:#31566f;font-family:inherit;font-size:11px;font-weight:600;white-space:nowrap}
.lead-full-page.lead-create-page .lead-section-tabs .loan-step.active{border-color:#8eafc4;background:#eaf4f8;color:#244e6c;box-shadow:inset 0 -2px #315f80}
.lead-full-page.lead-create-page .lead-section-tabs .loan-step.done{color:#2c705e}
.lead-full-page.lead-create-page .lead-section-tabs .loan-step:disabled{opacity:.72}
.lead-full-page.lead-create-page .lead-section-back{order:-1;align-self:center;margin-left:0!important;border:1px solid #315f80;border-radius:3px;background:#315f80;color:#fff}
.lead-full-page.lead-create-page .lead-section-back:hover{background:#244e6c}
.lead-full-page.lead-create-page .lead-step-panel{padding:14px 16px;border:1px solid #b5c8d6;border-top:0;border-radius:0 0 4px 4px;background:#f2f7fa;box-shadow:none}
.lead-full-page.lead-create-page .lead-step-panel>h2{margin-bottom:12px;padding-bottom:8px;border-bottom-color:#cddde7;color:#244e6c;font-family:inherit;font-size:15px;font-weight:700}
.lead-full-page.lead-create-page .lead-step-panel .lead-field{grid-template-columns:minmax(112px,130px) minmax(0,1fr);column-gap:4px;row-gap:7px;color:#31566f;font-family:inherit;font-size:12px;font-weight:600;line-height:1.35}
.lead-full-page.lead-create-page .lead-step-panel .lead-field>span{justify-self:start;text-align:left}
.lead-full-page.lead-create-page .lead-step-panel .lead-personal-grid .lead-prefix-field{grid-template-columns:max-content 112px!important;column-gap:4px;align-items:center}
.lead-full-page.lead-create-page .lead-step-panel .lead-personal-grid .lead-prefix-field select{width:112px!important;max-width:112px!important;justify-self:start!important}
.lead-full-page.lead-create-page .lead-step-panel .lead-field[style*="flex-direction: column"]{display:grid!important}
.lead-full-page.lead-create-page .lead-step-panel .lead-field>input,.lead-full-page.lead-create-page .lead-step-panel .lead-field>select,.lead-full-page.lead-create-page .lead-step-panel .lead-field>.lead-calendar-picker .lead-date-picker-trigger{width:100%!important;max-width:none!important;height:40px!important;min-height:40px!important;padding:0 10px!important;border:1px solid #b5c8d6!important;border-radius:4px!important;background-color:#f7fbff!important;color:#244e6c!important;font-family:inherit;font-size:12px!important;font-weight:400;box-shadow:none}
.lead-full-page.lead-create-page .lead-step-panel .lead-field>input:focus,.lead-full-page.lead-create-page .lead-step-panel .lead-field>select:focus,.lead-full-page.lead-create-page .lead-step-panel .lead-field>.lead-calendar-picker .lead-date-picker-trigger:focus-visible{border-color:#517e9d!important;outline:none;box-shadow:0 0 0 3px rgba(49,95,128,.12)}
.lead-full-page.lead-create-page .lead-step-panel .lead-field>input[readonly],.lead-full-page.lead-create-page .lead-step-panel .lead-field>input:disabled,.lead-full-page.lead-create-page .lead-step-panel .lead-field>select:disabled{background-color:#f1f5f7!important;color:#667987!important}
.lead-full-page.lead-create-page .lead-step-panel .lead-field>input[aria-invalid=true]{border-color:#bd4848!important;background-color:#fffafa!important}
.lead-full-page.lead-create-page .lead-step-panel .lead-otp-combo{grid-template-columns:minmax(120px,1fr) auto;gap:10px}
.lead-full-page.lead-create-page .lead-step-panel .lead-otp-combo .lead-field{display:flex;flex-direction:column;gap:6px}
.lead-full-page.lead-create-page .lead-step-panel .lead-otp-combo .lead-field input{width:120px!important;max-width:120px!important;text-align:center;font-variant-numeric:tabular-nums;letter-spacing:.12em}
.lead-full-page.lead-create-page .lead-step-panel .lead-pan-identity-row>.lead-field>input[name="panCard"],.lead-full-page.lead-create-page .lead-step-panel .lead-personal-identity-row>.lead-field>input[name="aadhaarCard"]{width:100%!important;max-width:260px!important;justify-self:start!important}
.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-actions button,.lead-full-page.lead-create-page .lead-verify-button,.lead-full-page.lead-create-page .lead-otp-verify,.lead-full-page.lead-create-page .lead-table-add,.lead-full-page.lead-create-page .lead-data-table td button,.lead-full-page.lead-create-page .loan-form-actions .lead-section-back,.lead-full-page.lead-create-page .loan-form-actions .loan-back-button{height:32px;min-height:32px;border:1px solid #b5c8d6;border-radius:3px;background:#f7fbff;color:#244e6c;font-family:inherit;font-size:11px;font-weight:600}
.lead-full-page.lead-create-page .lead-personal-grid>.lead-personal-actions button:hover,.lead-full-page.lead-create-page .lead-verify-button:hover,.lead-full-page.lead-create-page .lead-otp-verify:hover,.lead-full-page.lead-create-page .lead-table-add:hover,.lead-full-page.lead-create-page .lead-data-table td button:hover,.lead-full-page.lead-create-page .loan-form-actions .loan-back-button:hover{background:#eaf2f7}
.lead-full-page.lead-create-page .loan-form-actions .loan-continue-button{height:36px!important;min-height:36px!important;border:1px solid #315f80!important;border-radius:3px!important;background:#315f80!important;color:#fff!important;font-family:inherit;font-size:12px;font-weight:650;box-shadow:none}
.lead-full-page.lead-create-page .loan-form-actions .loan-continue-button:hover{background:#244e6c}
.lead-full-page.lead-create-page .loan-form-actions .loan-back-button{height:36px!important;min-height:36px!important;min-width:104px}
.lead-full-page.lead-create-page .lead-modal-footer{justify-content:flex-end!important;min-height:54px;margin-top:12px;padding:8px 12px;border:1px solid #b5c8d6;border-top:1px solid #b5c8d6;background:#f2f7fa}
.lead-full-page.lead-create-page .lead-data-table td input{height:36px;min-height:36px;padding:0 8px;border-color:#b5c8d6;border-radius:4px;background:#f7fbff!important;color:#244e6c;font-family:inherit;font-size:12px}
@media(max-width:760px){.lead-full-page.lead-create-page .lead-step-panel{padding:14px}.lead-full-page.lead-create-page .lead-step-panel .lead-field{grid-template-columns:minmax(100px,115px) minmax(0,1fr)!important}.lead-full-page.lead-create-page .loan-stepper.lead-section-tabs{gap:4px}.lead-full-page.lead-create-page .lead-section-tabs .loan-step{min-height:32px;padding:5px 10px}}
@media(max-width:560px){.lead-full-page.lead-create-page .lead-step-panel{padding:12px 10px}.lead-full-page.lead-create-page .lead-step-panel .lead-field{grid-template-columns:1fr!important}.lead-full-page.lead-create-page .lead-step-panel .lead-field>span{justify-self:start;text-align:left}.lead-full-page.lead-create-page .lead-section-tabs .loan-step{min-height:34px;padding:5px 9px}.lead-full-page.lead-create-page .lead-step-panel .lead-otp-combo{grid-template-columns:minmax(120px,1fr) auto}.lead-full-page.lead-create-page .lead-modal-footer{justify-content:flex-end!important}}
.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-personal-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;width:100%;max-width:none}
.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-personal-name-row{display:grid!important;grid-template-columns:190px repeat(3,minmax(0,1fr));align-items:end;gap:12px}
.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-personal-demographics{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr));align-items:end;gap:12px}
.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-personal-identity-row{display:grid;grid-template-columns:minmax(0,1fr) 140px minmax(0,1fr);align-items:end;gap:12px;max-width:none}
.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-pan-identity-row>.lead-field,.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-personal-identity-row>.lead-field{grid-column:1!important;max-width:none}
.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-identity-validation{grid-column:2!important;justify-self:start;align-self:end}
.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-otp-combo{grid-column:3!important;justify-self:start;align-self:end;width:100%;max-width:290px!important;grid-template-columns:minmax(0,1fr) auto;gap:8px}
.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-otp-combo .lead-field{grid-template-columns:minmax(68px,76px) minmax(0,120px)!important;column-gap:5px}
.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-otp-combo .lead-field input{width:120px!important;max-width:120px!important}
.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-personal-followup-grid{grid-template-columns:repeat(3,minmax(0,1fr));grid-template-areas:"mobile email ." "residential gender marital" "passport expiry income";gap:12px 16px;max-width:none}
@media(max-width:1000px){.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-personal-name-row,.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-personal-demographics{grid-template-columns:repeat(2,minmax(0,1fr))}.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-personal-identity-row{grid-template-columns:minmax(0,1fr) 140px}.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-otp-combo{grid-column:1/-1!important;max-width:360px!important}.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-personal-followup-grid{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-areas:"mobile email" "residential gender" "marital passport" "expiry income"}}
@media(max-width:560px){.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-personal-name-row,.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-personal-demographics,.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-personal-followup-grid{grid-template-columns:1fr}.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-pan-identity-row,.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-personal-identity-row{grid-template-columns:1fr}.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-identity-validation,.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-otp-combo{grid-column:1!important}.lead-full-page.lead-create-page .lead-step-panel[data-lead-step="0"] .lead-otp-combo{max-width:100%!important}}
`;

export default function NewLead({ open, onClose, onCreate, onUpdate, initialData = null }) {
  const [form, setForm] = useState(initialForm);
  const [activeStep, setActiveStep] = useState(0);
  const [otpMessage, setOtpMessage] = useState('');
  const [panOtpMessage, setPanOtpMessage] = useState('');
  const [aadhaarMessage, setAadhaarMessage] = useState('');
  const [aadhaarValidated, setAadhaarValidated] = useState(false);
  const [panValidated, setPanValidated] = useState(false);
  const [panValidationMessage, setPanValidationMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState('');
  const [downPaymentMessage, setDownPaymentMessage] = useState('');
  const [creditFacilityErrors, setCreditFacilityErrors] = useState({});
  const [touchedFields, setTouchedFields] = useState({});
  const [showValidationErrors, setShowValidationErrors] = useState(false);
  const [inputFeedback, setInputFeedback] = useState({});
  const [lookups, setLookups] = useState([]);
  const [isLoadingLookups, setIsLoadingLookups] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [branchLookupError, setBranchLookupError] = useState('');
  const [loanProducts, setLoanProducts] = useState([]);
  const [isLoadingLoanProducts, setIsLoadingLoanProducts] = useState(false);
  const [loanProductError, setLoanProductError] = useState('');

  useEffect(() => {
    if (!open) return undefined;

    setForm(getLeadFormValues(initialData));
    setActiveStep(0);
    setOtpMessage('');
    setPanOtpMessage('');
    setAadhaarMessage('');
    setAadhaarValidated(false);
    setPanValidated(false);
    setPanValidationMessage('');
    setSubmissionError('');
    setDownPaymentMessage('');
    setCreditFacilityErrors({});
    setTouchedFields({});
    setShowValidationErrors(false);
    setInputFeedback({});
    setIsSubmitting(false);
    setBranchLookupError('');
    return undefined;
  }, [open, initialData]);

  useEffect(() => {
    if (!open) return undefined;

    let isCurrent = true;
    setBranchLookupError('');
    getUserProfile()
      .then((profile) => {
        if (!isCurrent) return;

        const branchName = getLoginBranchName(profile);
        if (!branchName) {
          setBranchLookupError('The user profile did not return a login branch. Enter the branch manually.');
          return;
        }

        setForm((current) => String(current.branch ?? '').trim()
          ? current
          : { ...current, branch: branchName });
      })
      .catch((error) => {
        if (isCurrent) {
          const message = error instanceof Error ? error.message : 'Unable to load your login branch.';
          setBranchLookupError(`Unable to load your login branch: ${message} Enter it manually.`);
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [open, initialData]);

  useEffect(() => {
    if (!open) return undefined;

    let isCurrent = true;
    setIsLoadingLookups(true);
    setLookupError('');
    getRetailLookups({ refresh: true })
      .then((result) => {
        if (isCurrent) setLookups(result);
      })
      .catch((error) => {
        if (isCurrent) {
          setLookupError(error instanceof Error ? error.message : 'Unable to load lookup values.');
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoadingLookups(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;

    const controller = new AbortController();
    let isCurrent = true;
    setIsLoadingLoanProducts(true);
    setLoanProducts([]);
    setLoanProductError('');

    const loadActiveProducts = async () => {
      const items = [];
      const pageSize = 100;
      const firstPage = await getProductManagementProducts({
        page: 0,
        size: pageSize,
        signal: controller.signal,
      });
      items.push(...firstPage.items);

      for (let page = 1; page < firstPage.totalPages; page += 1) {
        const result = await getProductManagementProducts({
          page,
          size: pageSize,
          signal: controller.signal,
        });
        items.push(...result.items);
      }

      const isEnabled = (value) => ![false, 0].includes(value)
        && !['false', '0', 'no', 'n', 'inactive'].includes(String(value ?? '').trim().toLowerCase());
      const activeProducts = items
        .filter((product) => isEnabled(product.isActive ?? product.is_active ?? product.active)
          && String(product.status || 'ACTIVE').toUpperCase() === 'ACTIVE')
        .map((product, index) => {
          const numberFrom = (...keys) => {
            for (const key of keys) {
              const raw = product[key];
              if (raw !== undefined && raw !== null && raw !== '') {
                const parsed = Number(raw);
                if (Number.isFinite(parsed)) return parsed;
              }
            }
            return null;
          };
          return {
            id: product.id ?? product.productCode ?? `loan-product-${index}`,
            code: String(product.productCode ?? '').trim(),
            name: String(product.productName ?? '').trim(),
            minInterestRate: numberFrom(
              'minInterestRate', 'minimumInterestRate', 'interestRateMin', 'minRate',
              'min_interest_rate', 'minimum_interest_rate', 'interest_rate_min'
            ),
            maxInterestRate: numberFrom(
              'maxInterestRate', 'maximumInterestRate', 'interestRateMax', 'maxRate',
              'max_interest_rate', 'maximum_interest_rate', 'interest_rate_max'
            ),
          };
        })
        .filter((product) => product.code && product.name);

      if (isCurrent) setLoanProducts(activeProducts);
    };

    loadActiveProducts()
      .catch((error) => {
        if (isCurrent && !controller.signal.aborted) {
          setLoanProductError(error instanceof Error ? error.message : 'Unable to load active loan products.');
        }
      })
      .finally(() => {
        if (isCurrent && !controller.signal.aborted) setIsLoadingLoanProducts(false);
      });

    return () => {
      isCurrent = false;
      controller.abort();
    };
  }, [open]);

  if (!open) return null;

  const computedAge = form.dateOfBirth ? getAgeFromDob(form.dateOfBirth) : '';
  const computedCustomerType = form.dateOfBirth ? getCustomerTypeFromAge(computedAge) : '';
  const tenureUnit = normalizeLookupValue(form.tenureUnit);
  const tenureMultiplier = /year/.test(tenureUnit) ? 12 : /quarter/.test(tenureUnit) ? 3 : 1;
  const tenureMonths = Number(form.tenure) * tenureMultiplier;
  const employmentType = normalizeLookupValue(form.employmentType);
  const isSelfEmployed = employmentType.includes('selfemployed');
  const isSalariedOrEmployee = employmentType.includes('salaried') || employmentType.includes('employee');
  const isOtherLoanPurpose = normalizeLookupValue(form.loanPurpose) === 'other';
  const computedInstalments = Number.isFinite(tenureMonths) && tenureMonths > 0 ? String(tenureMonths) : '';
  const principal = Number(form.loanAmount) - Number(form.collateral || 0);
  const annualInterestRate = form.interestRate === '' ? null : Number(form.interestRate);
  const monthlyRate = Number.isFinite(annualInterestRate) && annualInterestRate >= 0 ? annualInterestRate / 1200 : null;
  const calculatedEmi = principal > 0 && tenureMonths > 0 && monthlyRate !== null
    ? monthlyRate === 0
      ? principal / tenureMonths
      : (principal * monthlyRate) / (1 - ((1 + monthlyRate) ** -tenureMonths))
    : null;
  const computedMonthlyEmi = Number.isFinite(calculatedEmi) ? String(Math.round(calculatedEmi)) : '';
  const calculatedTotalInterest = calculatedEmi === null ? null : Math.max(0, (calculatedEmi * tenureMonths) - principal);
  const computedTotalInterest = Number.isFinite(calculatedTotalInterest) ? String(Math.round(calculatedTotalInterest)) : '';
  const computedTotalAmount = principal > 0 && computedTotalInterest !== ''
    ? String(Math.round(principal + Number(computedTotalInterest)))
    : '';
  const todayInputDate = getTodayInputDate();
  const getLookupType = (field) => {
    const names = lookupNamesByField[field] || [];
    return lookups.find((lookup) => names.some((name) => normalizeLookupValue(lookup.name) === normalizeLookupValue(name)));
  };
  const getLookupValues = (field, currentValue, normalize = false) => {
    const lookup = getLookupType(field);
    const options = (lookup?.subLookups || [])
      .slice()
      .sort((left, right) => (left.displayOrder ?? 0) - (right.displayOrder ?? 0))
      .map((option, index) => ({
        id: option.id ?? option.code ?? `${lookup.code}-${index}`,
        code: option.code ?? '',
        name: option.name ?? option.description ?? option.code ?? '',
      }))
      .filter((option) => option.name);
    const matchesCurrentValue = (option) => normalize
      ? normalizeLookupValue(option.name) === normalizeLookupValue(currentValue)
      : option.name === currentValue;
    if (!currentValue || options.some(matchesCurrentValue)) return options;
    return [{ id: `current-${field}-${currentValue}`, name: currentValue }, ...options];
  };
  const loanProductTypeOptions = (() => {
    const current = String(form.loanProductType ?? '').trim();
    return !current || loanProducts.some((option) => option.code === current)
      ? loanProducts
      : [{ id: `current-loanProductType-${current}`, code: current, name: current }, ...loanProducts];
  })();
  const getSelectPlaceholder = (field) => {
    const lookup = getLookupType(field);
    const labels = {
      namePrefix: 'Title',
      residentialStatus: 'Residential Status',
      gender: 'Gender',
      maritalStatus: 'Marital Status',
      addressType: 'Address Type',
      loanProductType: 'Loan Product Type',
      loanPurpose: 'Loan Purpose',
      tenureUnit: 'Tenure Unit',
      occupation: 'Occupation',
      employerType: 'Employer Type',
      employmentType: 'Employment Type',
      acquisitionChannel: 'Acquisition Channel',
    };
    return (
      <option value="" data-lookup-code={lookup?.code}>
        {`Select ${lookup?.code || lookup?.name || labels[field] || ''}`.trim()}
      </option>
    );
  };
  const aadhaarInputInvalid = Boolean(aadhaarMessage && /required|remaining|invalid|enter a valid/i.test(aadhaarMessage));
  const downPaymentExceedsLoan = form.loanAmount !== ''
    && Number(form.loanAmount) > 0
    && form.collateral !== ''
    && Number(form.collateral) >= Number(form.loanAmount);
  const downPaymentError = downPaymentMessage || (downPaymentExceedsLoan ? 'Down payment below the loan amount.' : '');
  const selectedLoanProduct = loanProducts.find((option) =>
    option.code === form.loanProductType
    || normalizeLookupValue(option.name) === normalizeLookupValue(form.loanProductType));
  const configuredMinInterestRate = selectedLoanProduct?.minInterestRate;
  const configuredMaxInterestRate = selectedLoanProduct?.maxInterestRate;

  const getFieldValidationMessage = (name, value) => {
    const text = String(value ?? '');
    if (name === 'branch' && !text.trim()) return 'Branch is required.';
    if (name === 'dateOfBirth' && !text) return 'Date of Birth is required.';
    if (name === 'dateOfBirth' && text && getAgeFromDob(text) < 18) {
      return 'Applicant must be at least 18 years old.';
    }
    if (['firstName', 'lastName'].includes(name) && !text.trim()) return 'This field is required.';
    if (name === 'mobileNumber' && !/^[6-9]\d{9}$/.test(text)) {
      return 'Enter a 10-digit mobile number starting with 6, 7, 8, or 9.';
    }
    if (name === 'email' && !text.trim()) return 'Email address is required.';
    if (['email', 'empEmailId'].includes(name) && text && !new RegExp(`^(?:${EMAIL_PATTERN})$`).test(text)) {
      return 'Enter a valid email address with a complete domain.';
    }
    if (name === 'loanAmount' && text && (!/^\d{1,12}$/.test(text) || Number(text) <= 0)) {
      return 'Enter a positive loan amount of up to 12 digits.';
    }
    if (name === 'interestRate' && text) {
      if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(text)) {
        return 'Enter a valid interest rate with up to 2 decimal places.';
      }
      const rate = Number(text);
      if (Number.isFinite(configuredMinInterestRate) && rate < configuredMinInterestRate) {
        return `Interest Rate must be at least ${configuredMinInterestRate}% for the selected product.`;
      }
      if (Number.isFinite(configuredMaxInterestRate) && rate > configuredMaxInterestRate) {
        return `Interest Rate must not exceed ${configuredMaxInterestRate}% for the selected product.`;
      }
      if (!Number.isFinite(configuredMinInterestRate) && !Number.isFinite(configuredMaxInterestRate) && (rate < 0 || rate > 100)) {
        return 'Enter an interest rate from 0 to 100 with up to 2 decimal places.';
      }
    }
    if (name === 'partnerId' && text && !/^[A-Za-z0-9]+$/.test(text)) {
      return 'Sourcing Agent / Partner ID must contain letters and numbers only.';
    }
    if (name === 'partnerName' && text && !/^[\p{L} ]+$/u.test(text)) {
      return 'Agent / Partner Name must contain letters and spaces only.';
    }
    if (name === 'partnerName' && text && text.length > 60) {
      return 'Agent / Partner Name must not exceed 60 characters.';
    }
    if (name === 'employeeId' && text) {
      if (text.length < 3 || text.length > 20) return 'Emp ID must be between 3 and 20 characters.';
      if (!/^[A-Za-z0-9_-]+$/.test(text)) return 'Emp ID can only contain letters, numbers, hyphens, and underscores.';
    }
    if (name === 'employeeName' && text && !/^[\p{L} ]+$/u.test(text)) {
      return 'Emp Name must contain letters and spaces only.';
    }
    if (name === 'employeeName' && text && text.length > 60) {
      return 'Emp Name must not exceed 60 characters.';
    }
    if (name === 'otherLoanPurpose' && isOtherLoanPurpose && !text.trim()) {
      return 'Enter the specific purpose of the loan.';
    }
    if (name === 'yearsOfService' && text && (!/^\d+(?:\.\d)?$/.test(text) || Number(text) < 0)) {
      return 'Enter a valid non-negative number of years.';
    }
    if (name === 'annualIncome' && text && (!/^\d+(?:\.\d{1,2})?$/.test(text) || Number(text) <= 0)) {
      return 'Enter a positive gross monthly income.';
    }
    if (name === 'takeHomePay' && text && (!/^\d+(?:\.\d{1,2})?$/.test(text) || Number(text) < 0)) {
      return 'Enter a valid non-negative net income.';
    }
    return '';
  };
  const shouldShowFieldError = (name) => showValidationErrors || Boolean(touchedFields[name]);
  const getVisibleFieldError = (name, value) => (
    shouldShowFieldError(name) ? getFieldValidationMessage(name, value) : ''
  );
  const getVisibleAddressError = (index, field, value, label) => (
    shouldShowFieldError(`addressDetails.${index}.${field}`)
      ? getAddressFieldError(field, value, label)
      : ''
  );
  const updateAddressField = (index, field, value) => {
    let normalizedValue;
    if (field === 'pinCode') {
      normalizedValue = value.replace(/\D/g, '').slice(0, 6);
    } else {
      const allowedPattern = ['city', 'state', 'addressType'].includes(field)
        ? /[^\p{L}\p{M} .'-]/gu
        : /[^\p{L}\p{M}0-9 .,'#/-]/gu;
      const maxLength = field === 'streetRoad' ? 150 : 100;
      normalizedValue = value.replace(allowedPattern, '').replace(/ {2,}/g, ' ').replace(/^ +/, '').slice(0, maxLength);
    }

    const feedbackKey = `addressDetails.${index}.${field}`;
    setInputFeedback((current) => ({
      ...current,
      [feedbackKey]: normalizedValue !== value ? 'Remove unsupported characters from this field.' : '',
    }));
    updateRow('addressDetails', index, field, normalizedValue);
  };

  const updateRow = (collection, index, field, value) => {
    let normalizedValue = value;
    if (field === 'bankName') {
      normalizedValue = value.replace(/[^\p{L} ]/gu, '').replace(/ {2,}/g, ' ').replace(/^ +/, '').slice(0, 100);
    }
    if (field === 'accountNumber') {
      normalizedValue = value.replace(/\D/g, '').slice(0, 18);
    }
    setForm((current) => ({
      ...current,
      [collection]: current[collection].map((row, rowIndex) => (
        rowIndex === index ? { ...row, [field]: normalizedValue } : row
      )),
    }));
    setTouchedFields((current) => ({ ...current, [`${collection}.${index}.${field}`]: true }));
    if (creditFacilityFields[collection]) {
      const nextRow = { ...form[collection][index], [field]: normalizedValue };
      const rowError = getBankNameError(nextRow.bankName)
        || getCreditAccountError(nextRow.accountNumber);
      setCreditFacilityErrors((current) => ({
        ...current,
        [collection]: rowError
          ? `Facility ${index + 1}: ${rowError}`
          : '',
      }));
    }
  };
    const removeRow = (collection, index) => {
    setForm((current) => ({
      ...current,
      [collection]: current[collection].filter((_, rowIndex) => rowIndex !== index),
    }));
    if (creditFacilityFields[collection]) {
      setCreditFacilityErrors((current) => ({ ...current, [collection]: '' }));
    }
  };
  const addCreditFacility = (collection) => {
    const facilities = form[collection];
    const invalidIndex = facilities.findIndex((facility) => getCreditFacilityError(collection, facility));
    if (invalidIndex >= 0) {
      setCreditFacilityErrors((current) => ({
        ...current,
        [collection]: `Facility ${invalidIndex + 1}: ${getCreditFacilityError(collection, facilities[invalidIndex])}`,
      }));
      return;
    }

    setCreditFacilityErrors((current) => ({ ...current, [collection]: '' }));
    setForm((current) => ({
      ...current,
      [collection]: [...current[collection], createCreditFacilityRow()],
    }));
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    const nameFields = ['firstName', 'middleName', 'lastName', 'designation', 'employerName'];
    const sanitizedText = nameFields.includes(name)
      ? value.replace(/[^\p{L}\p{M} ]/gu, '').replace(/ {2,}/g, ' ').replace(/^ +/, '').slice(0, 100)
      : value;
    const normalizedValue = name === 'aadhaarCard' || name === 'otpNumber' || name === 'panOtpNumber'
      ? value.replace(/\D/g, '').slice(0, name === 'aadhaarCard' ? 12 : 6)
      : name === 'mobileNumber' ? value.replace(/\D/g, '').replace(/^[0-5]+/, '').slice(0, 10)
      : ['firstName', 'middleName', 'lastName', 'designation'].includes(name) ? sanitizedText.slice(0, 50)
      : name === 'employerName' ? sanitizedText
      : name === 'loanAmount' ? value.includes('-') ? '' : value.replace(/\D/g, '').slice(0, 12)
      : name === 'partnerId' ? value.replace(/[^A-Za-z0-9]/g, '').slice(0, 40)
      : name === 'partnerName' ? value.replace(/[^\p{L} ]/gu, '').replace(/ {2,}/g, ' ').replace(/^ +/, '').slice(0, 60)
      : name === 'employeeId' ? value.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20)
      : name === 'employeeName' ? value.replace(/[^\p{L} ]/gu, '').replace(/ {2,}/g, ' ').replace(/^ +/, '').slice(0, 60)
      : ['interestRate', 'yearsOfService', 'annualIncome', 'takeHomePay'].includes(name) ? (() => {
        if (value.includes('-')) return '';
        const numeric = value.replace(/[^\d.]/g, '');
        const [whole, ...fraction] = numeric.split('.');
        const decimalPlaces = name === 'yearsOfService' ? 1 : 2;
        return `${whole}${fraction.length ? `.${fraction.join('').slice(0, decimalPlaces)}` : ''}`;
      })()
      : name === 'panCard' ? normalizePan(value)
      : name === 'passportNo' ? value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) : value;

    if (name === 'collateral') {
      if (value !== '' && form.loanAmount !== '' && Number(form.loanAmount) > 0 && Number(value) >= Number(form.loanAmount)) {
        setDownPaymentMessage('Down payment below the loan amount.');
        return;
      }
      setDownPaymentMessage('');
    }

    if (name === 'loanAmount') {
      const downPayment = Number(form.collateral);
      setDownPaymentMessage(value !== ''
        && Number(value) > 0
        && form.collateral !== ''
        && downPayment >= Number(value)
        ? 'Down payment below the loan amount.'
        : '');
    }

    setForm((current) => ({
      ...current,
      [name]: normalizedValue,
      ...(name === 'emiBounce' && normalizedValue !== 'Yes' ? { noOfBounce: '' } : {}),
      ...(name === 'acquisitionChannel' && !['bankgenerated', 'branch'].includes(normalizeLookupValue(normalizedValue))
        ? { referralDate: '', partnerId: '', partnerName: '', employeeId: '', employeeName: '' }
        : {}),
      ...(name === 'employmentType' && normalizeLookupValue(value).includes('selfemployed') ? { designation: '' } : {}),
      ...(name === 'loanPurpose' && normalizeLookupValue(normalizedValue) !== 'other' ? { otherLoanPurpose: '' } : {}),
      ...(name === 'namePrefix' && titleGender(normalizedValue) ? { gender: titleGender(normalizedValue) } : {}),
      ...(name === 'gender' && titleGender(form.namePrefix) && titleGender(form.namePrefix) !== normalizedValue
        ? { namePrefix: normalizedValue === 'Male' ? 'Mr.' : normalizedValue === 'Female' ? 'Ms.' : 'Other' }
        : {}),
      ...(name === 'aadhaarCard' ? { otpSent: false, otpNumber: '' } : {}),
      ...(name === 'panCard' ? { panOtpNumber: '' } : {}),
    }));
    setTouchedFields((current) => ({ ...current, [name]: true }));
    if (typeof event.target.setCustomValidity === 'function') {
      event.target.setCustomValidity(getFieldValidationMessage(name, normalizedValue));
    }
    if (name === 'aadhaarCard') {
      setAadhaarValidated(false);
      setOtpMessage('');
      setAadhaarMessage(!normalizedValue
        ? 'Aadhaar number is required.'
        : normalizedValue.length < 12
          ? `Enter all 12 digits. ${12 - normalizedValue.length} remaining.`
          : '12-digit Aadhaar number format is valid.');
    }
    if (name === 'panCard') {
      setPanValidated(false);
      setPanValidationMessage('');
      setPanOtpMessage('');
    }
    setSubmissionError('');
  };

  const resetAndClose = (force = false) => {
    if (isSubmitting && !force) return;
    setForm(initialForm);
    setActiveStep(0);
    setOtpMessage('');
    setPanOtpMessage('');
    setAadhaarMessage('');
    setAadhaarValidated(false);
    setPanValidated(false);
    setPanValidationMessage('');
    setSubmissionError('');
    setDownPaymentMessage('');
    setIsSubmitting(false);
    onClose();
  };

  const validateStep = (
    step = activeStep,
    activePanel = document.querySelector(`.lead-full-page [data-lead-step="${step}"]`),
  ) => {
    setShowValidationErrors(true);
    if (!activePanel) {
      setSubmissionError('Unable to validate this step. Please try again.');
      return false;
    }

    if (step === 1) {
      if (!form.addressDetails.length) return false;
      const invalidAddressIndex = form.addressDetails.findIndex((address) => getAddressError(address));
      if (invalidAddressIndex >= 0) {
        const invalidAddress = form.addressDetails[invalidAddressIndex];
        focusInvalidAddressField(invalidAddressIndex, invalidAddress);
        return false;
      }
    }

    if (step === 2) {
      const collateralField = activePanel.querySelector('input[name="collateral"]');
      const amount = Number(form.loanAmount);
      const downPayment = Number(form.collateral || 0);
      const invalidDownPayment = amount > 0 && downPayment >= amount;

      if (invalidDownPayment) {
        setDownPaymentMessage('Down payment below the loan amount.');
        collateralField?.focus();
        return false;
      }
    }

    if (step === 3) {
      const invalidCollection = ['existingBankCreditFacilities', 'otherBankCreditFacilities'].find((collection) =>
        form[collection].some((facility) =>
          Object.values(facility).some((fieldValue) => String(fieldValue ?? '').trim())
          && getCreditFacilityError(collection, facility)));
      if (invalidCollection) {
        const facilityIndex = form[invalidCollection].findIndex((facility) =>
          Object.values(facility).some((fieldValue) => String(fieldValue ?? '').trim())
          && getCreditFacilityError(invalidCollection, facility));
        setCreditFacilityErrors((current) => ({
          ...current,
          [invalidCollection]: `Facility ${facilityIndex + 1}: ${getCreditFacilityError(invalidCollection, form[invalidCollection][facilityIndex])}`,
        }));
        return false;
      }
    }

    if (step === 0) {
      const aadhaarField = activePanel.querySelector('input[name="aadhaarCard"]');
      const aadhaar = form.aadhaarCard;
      /* Previous hardcoded checksum validation:
      const invalidAadhaar = !/^[0-9]{12}$/.test(aadhaar) || !hasValidAadhaarChecksum(aadhaar);
      */
      const invalidAadhaar = !isBasicAadhaarNumber(aadhaar);
      aadhaarField?.setCustomValidity(invalidAadhaar ? 'Enter a valid 12-digit Aadhaar number.' : '');
      if (invalidAadhaar) {
        setAadhaarMessage(!aadhaar ? 'Aadhaar number is required.' : 'Enter a valid 12-digit Aadhaar number.');
      }
    }

    const fields = Array.from(activePanel.querySelectorAll('input:not([type="hidden"]), select'));
    fields.forEach((field) => {
      if (field.name !== 'aadhaarCard') {
        field.setCustomValidity(getFieldValidationMessage(field.name, field.value));
      }
    });
    const invalidField = fields.find((field) => field.willValidate && !field.checkValidity());

    if (invalidField) {
      invalidField.focus();
      invalidField.reportValidity();
      return false;
    }

    if (step === 0 && !form.dateOfBirth) {
      activePanel.querySelector('[data-date-picker-trigger="dateOfBirth"]')?.focus();
      return false;
    }
    if (step === 0 && form.dateOfBirth && getAgeFromDob(form.dateOfBirth) < 18) {
      activePanel.querySelector('[data-date-picker-trigger="dateOfBirth"]')?.focus();
      return false;
    }

    return true;
  };

  const handleNext = () => {
    if (validateStep()) {
      setShowValidationErrors(false);
      setTouchedFields({});
      setActiveStep((current) => current + 1);
    }
  };

  const handleValidateAadhaar = () => {
    /* Previous hardcoded checksum validation:
    if (!/^[0-9]{12}$/.test(form.aadhaarCard) || !hasValidAadhaarChecksum(form.aadhaarCard)) {
      setAadhaarValidated(false);
      setAadhaarMessage('Enter a valid 12-digit Aadhaar number.');
      setOtpMessage('Enter and validate a valid 12-digit Aadhaar number first.');
      return;
    }
    */
    if (!isBasicAadhaarNumber(form.aadhaarCard)) {
      setAadhaarValidated(false);
      setAadhaarMessage('Enter a valid 12-digit Aadhaar number.');
      setOtpMessage('Enter and validate a valid 12-digit Aadhaar number first.');
      return;
    }

    setAadhaarValidated(true);
    setAadhaarMessage('Aadhaar number format is valid.');
    setOtpMessage('');
  };

  const handleVerifyOtp = () => {
    if (!aadhaarValidated) {
      setOtpMessage('Validate the Aadhaar number before entering the OTP.');
      return;
    }

    if (!/^[0-9]{6}$/.test(form.otpNumber)) {
      setOtpMessage('Enter the 6-digit OTP to check its format.');
      return;
    }

    setOtpMessage('OTP format is valid.');
  };

  const handleValidatePan = () => {
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(form.panCard)) {
      setPanValidated(false);
      setPanValidationMessage('Enter PAN in the format ABCDE1234F.');
      return;
    }

    setPanValidated(true);
    setPanValidationMessage('PAN number format is valid.');
  };

  const handleVerifyPanOtp = () => {
    if (!panValidated) {
      setPanOtpMessage('Validate the PAN number before entering the OTP.');
      return;
    }

    if (!/^[0-9]{6}$/.test(form.panOtpNumber)) {
      setPanOtpMessage('Enter the 6-digit OTP to check its format.');
      return;
    }

    setPanOtpMessage('OTP format is valid.');
  };

  const formatCurrency = (value) => new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value);

  const renderPersonalDetails = () => (
    <div className="lead-personal-grid">
      <div className="lead-personal-name-row">
        <div className="lead-name-first-group">
          <label className="lead-field lead-prefix-field">
            <span>Title <em>*</em></span>
            <select name="namePrefix" value={form.namePrefix} onChange={handleChange} required>
              {getSelectPlaceholder('namePrefix')}
              {getLookupValues('namePrefix', form.namePrefix).map((option) => <option key={option.id} value={option.name}>{option.name}</option>)}
            </select>
          </label>
          <label className="lead-field">
            <span>First Name <em>*</em></span>
            <input name="firstName" value={form.firstName} onChange={handleChange} onBlur={() => setTouchedFields((current) => ({ ...current, firstName: true }))} required minLength={3} maxLength={50} autoComplete="given-name" aria-invalid={Boolean(getVisibleFieldError('firstName', form.firstName))} style={{ backgroundColor: '#f5faf8' }} />
          </label>
        </div>
        <label className="lead-field">
          <span>Middle Name</span>
          <input name="middleName" value={form.middleName} onChange={handleChange} minLength={3} maxLength={50} autoComplete="additional-name" aria-invalid={Boolean(getVisibleFieldError('middleName', form.middleName))} style={{ backgroundColor: '#f5faf8' }} />
        </label>
        <label className="lead-field">
          <span>Last Name <em>*</em></span>
          <input name="lastName" value={form.lastName} onChange={handleChange} onBlur={() => setTouchedFields((current) => ({ ...current, lastName: true }))} required minLength={3} maxLength={50} autoComplete="family-name" aria-invalid={Boolean(getVisibleFieldError('lastName', form.lastName))} style={{ backgroundColor: '#f5faf8' }} />
        </label>
      </div>
      <div className="lead-personal-actions">
        <button type="button" style={{ minWidth: '140px', minHeight: '34px', border: '1px solid #bfd4e8', background: '#edf3fb', color: '#20476d', borderRadius: '6px', fontWeight: 600, padding: '0 12px', fontSize: '12px' }}>
          De-Duplicate Check
        </button>
        <button type="button" style={{ minWidth: '130px', minHeight: '34px', border: '1px solid #bfd4e8', background: '#edf3fb', color: '#20476d', borderRadius: '6px', fontWeight: 600, padding: '0 12px', fontSize: '12px' }}>
          Blacklist Check
        </button>
      </div>

      <div className="lead-personal-demographics">
        <label className="lead-field" onClick={() => setTouchedFields((current) => ({ ...current, dateOfBirth: true }))}>
          <span>Date of Birth <em>*</em></span>
          <LeadDatePicker
            id="lead-date-of-birth"
            name="dateOfBirth"
            label="Date of Birth"
            value={form.dateOfBirth}
            onChange={(value) => {
              handleChange({ target: { name: 'dateOfBirth', value } });
              setSubmissionError('');
            }}
            max={todayInputDate}
            required
            popupPlacement="auto"
            triggerStyle={{ backgroundColor: '#fff', backgroundImage: 'none', borderColor: '#899793', color: '#233c3a', width: '100%', maxWidth: '100%' }}
          />
          {getVisibleFieldError('dateOfBirth', form.dateOfBirth) ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getVisibleFieldError('dateOfBirth', form.dateOfBirth)}</p> : null}
        </label>
        <label className="lead-field lead-age-field">
          <span>Age</span>
          <input name="age" value={computedAge} readOnly className="lead-computed-field" style={{ borderColor: '#899793', background: '#fff', color: '#233c3a', backgroundImage: 'none', paddingLeft: '12px' }} />
        </label>
        <label className="lead-field">
          <span>Customer Type</span>
          <input name="customerType" value={computedCustomerType} readOnly className="lead-computed-field" style={{ borderColor: '#899793', background: '#fff', color: '#233c3a', backgroundImage: 'none', paddingLeft: '12px' }} />
        </label>
        <label className="lead-field lead-branch-field">
          <span>Branch <em>*</em></span>
          <input name="branch" value={form.branch} onChange={handleChange} required aria-invalid={Boolean(getVisibleFieldError('branch', form.branch))} />
          {getVisibleFieldError('branch', form.branch) ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getVisibleFieldError('branch', form.branch)}</p> : null}
        </label>
      </div>

      <div className="lead-pan-identity-row">
        <label className="lead-field">
          <span>PAN Card <em>*</em></span>
          <input name="panCard" value={form.panCard} onChange={handleChange} autoComplete="off" maxLength={10} pattern="[A-Z]{5}[0-9]{4}[A-Z]" required title="Enter PAN in the format ABCDE1234F." aria-invalid={Boolean(panValidationMessage && !panValidated)} />
        </label>
        <button type="button" onClick={handleValidatePan} className="lead-verify-button lead-identity-validation" style={{ whiteSpace: 'nowrap' }}>Validate PAN</button>
        <div className="lead-otp-combo">
          <label className="lead-field">
            <span>OTP Number</span>
            <input name="panOtpNumber" value={form.panOtpNumber} onChange={handleChange} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} title="Enter the 6-digit PAN OTP." disabled={!panValidated} />
          </label>
          <button type="button" className="lead-otp-verify" onClick={handleVerifyPanOtp} disabled={!panValidated} style={{ whiteSpace: 'nowrap' }}>Verify OTP</button>
        </div>
        {panValidationMessage ? <p className={`lead-inline-hint${panValidated ? '' : ' lead-inline-hint-error'}`} role="status" style={{ gridColumn: '1 / -1' }}>{panValidationMessage}</p> : null}
        {panOtpMessage ? <p className="lead-otp-message" role="status" style={{ gridColumn: '1 / -1' }}>{panOtpMessage}</p> : null}
      </div>

      <div className="lead-personal-identity-row">
        <label className="lead-field">
          <span>Aadhaar Number <em>*</em></span>
          <input name="aadhaarCard" value={form.aadhaarCard} onChange={handleChange} inputMode="numeric" autoComplete="off" pattern="[0-9]{12}" maxLength={12} required aria-invalid={aadhaarInputInvalid} aria-describedby={showValidationErrors && aadhaarInputInvalid ? 'lead-aadhaar-hint' : undefined} title="Enter a valid 12-digit Aadhaar number without spaces." />
        </label>
        <button type="button" onClick={handleValidateAadhaar} className="lead-verify-button lead-identity-validation" style={{ whiteSpace: 'nowrap' }}>Validate Aadhaar</button>
        <div className="lead-otp-combo">
          <label className="lead-field">
            <span>OTP Number</span>
            <input name="otpNumber" value={form.otpNumber} onChange={handleChange} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} title="Enter the 6-digit OTP." disabled={!aadhaarValidated} />
          </label>
          <button type="button" className="lead-otp-verify" onClick={handleVerifyOtp} disabled={!aadhaarValidated} style={{ whiteSpace: 'nowrap' }}>Verify OTP</button>
        </div>
        {showValidationErrors && aadhaarInputInvalid ? <p id="lead-aadhaar-hint" role="alert" className="lead-inline-hint lead-inline-hint-error" style={{ gridColumn: '1 / -1' }}>{aadhaarMessage}</p> : null}
        {otpMessage ? <p className="lead-otp-message" role="status" style={{ gridColumn: '1 / -1' }}>{otpMessage}</p> : null}
      </div>

      <div className="lead-personal-followup-grid">
        <label className="lead-field lead-mobile-field">
          <span>Mobile Number <em>*</em></span>
          <input name="mobileNumber" type="tel" value={form.mobileNumber} onChange={handleChange} inputMode="numeric" autoComplete="tel-national" pattern="[6-9][0-9]{9}" maxLength={10} required title="Enter a 10-digit mobile number starting with 6, 7, 8, or 9." aria-invalid={Boolean(getVisibleFieldError('mobileNumber', form.mobileNumber))} />
          {getVisibleFieldError('mobileNumber', form.mobileNumber) ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getVisibleFieldError('mobileNumber', form.mobileNumber)}</p> : null}
        </label>
        <label className="lead-field lead-email-field">
          <span>Email ID <em>*</em></span>
          <input name="email" type="email" value={form.email} onChange={handleChange} maxLength={254} pattern={EMAIL_PATTERN} autoComplete="email" required title="Enter a valid email address with a complete domain." aria-invalid={Boolean(getVisibleFieldError('email', form.email))} />
          {getVisibleFieldError('email', form.email) ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getVisibleFieldError('email', form.email)}</p> : null}
        </label>
        <label className="lead-field lead-contact-residential">
          <span>Residential Status</span>
          <select name="residentialStatus" value={form.residentialStatus} onChange={handleChange}>
            {getSelectPlaceholder('residentialStatus')}
            {getLookupValues('residentialStatus', form.residentialStatus).map((option) => <option key={option.id} value={option.name}>{option.name}</option>)}
          </select>
        </label>

        <label className="lead-field lead-contact-gender">
          <span>Gender <em>*</em></span>
          <select name="gender" value={form.gender} onChange={handleChange} required>
            {getSelectPlaceholder('gender')}
            {getLookupValues('gender', form.gender).map((option) => <option key={option.id} value={option.name}>{option.name}</option>)}
          </select>
        </label>

        <label className="lead-field lead-contact-marital">
          <span>Marital Status <em>*</em></span>
          <select name="maritalStatus" value={form.maritalStatus} onChange={handleChange} required>
            {getSelectPlaceholder('maritalStatus')}
            {getLookupValues('maritalStatus', form.maritalStatus).map((option) => <option key={option.id} value={option.name}>{option.name}</option>)}
          </select>
        </label>

        <label className="lead-field lead-contact-passport">
          <span>Passport No.</span>
          <input name="passportNo" value={form.passportNo} onChange={handleChange} pattern="[A-Z][0-9]{7}" maxLength={8} title="Enter an Indian passport number in the format A1234567." />
        </label>

        <label className="lead-field lead-contact-passport-expiry">
          <span>Passport Expiry Date</span>
          <LeadDatePicker
            id="lead-passport-expiry-date"
            name="passportExpiryDate"
            label="Passport Expiry Date"
            value={form.passportExpiryDate}
            onChange={(value) => handleChange({ target: { name: 'passportExpiryDate', value } })}
            min={todayInputDate}
            popupPlacement="auto"
          />
        </label>

        <label className="lead-field lead-contact-income">
          <span>Income Source</span>
          <input name="incomeSource" value={form.incomeSource} onChange={handleChange} />
        </label>
      </div>

    </div>
  );

 

  const renderAddressDetails = () => (
    <div className="lead-address-content">
      <datalist id="lead-indian-state-options">
        {INDIAN_STATE_NAMES.map((stateName) => <option key={stateName} value={stateName} />)}
      </datalist>
      <div className="lead-table-section">
        {showValidationErrors && !form.addressDetails.length ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">Add at least one complete address before continuing.</p> : null}
        <div className="lead-address-rows">
          {form.addressDetails.map((address, index) => (
            <div className="lead-address-row" key={index}>
              <label className="lead-field">
                <span>Address Type <em>*</em></span>
                <select aria-label={`Address ${index + 1} type`} value={address.addressType} onChange={(event) => updateAddressField(index, 'addressType', event.target.value)} onBlur={() => setTouchedFields((current) => ({ ...current, [`addressDetails.${index}.addressType`]: true }))} required aria-invalid={Boolean(getVisibleAddressError(index, 'addressType', address.addressType, 'Address Type'))}>
                  {getSelectPlaceholder('addressType')}
                  {getLookupValues('addressType', address.addressType).map((option) => <option key={option.id} value={option.name}>{option.name}</option>)}
                </select>
                {getVisibleAddressError(index, 'addressType', address.addressType, 'Address Type') || inputFeedback[`addressDetails.${index}.addressType`] ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getVisibleAddressError(index, 'addressType', address.addressType, 'Address Type') || inputFeedback[`addressDetails.${index}.addressType`]}</p> : null}
              </label>
              <label className="lead-field lead-address-street">
                <span>Street / Road <em>*</em></span>
                <input aria-label={`Address ${index + 1} street or road`} value={address.streetRoad} onChange={(event) => updateAddressField(index, 'streetRoad', event.target.value)} onBlur={() => setTouchedFields((current) => ({ ...current, [`addressDetails.${index}.streetRoad`]: true }))} maxLength={150} required aria-invalid={Boolean(getVisibleAddressError(index, 'streetRoad', address.streetRoad, 'Street / Road'))} />
                {getVisibleAddressError(index, 'streetRoad', address.streetRoad, 'Street / Road') || inputFeedback[`addressDetails.${index}.streetRoad`] ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getVisibleAddressError(index, 'streetRoad', address.streetRoad, 'Street / Road') || inputFeedback[`addressDetails.${index}.streetRoad`]}</p> : null}
              </label>
              <label className="lead-field">
                <span>Flat / Building <em>*</em></span>
                <input aria-label={`Address ${index + 1} flat or building`} value={address.flatBuildingName} onChange={(event) => updateAddressField(index, 'flatBuildingName', event.target.value)} onBlur={() => setTouchedFields((current) => ({ ...current, [`addressDetails.${index}.flatBuildingName`]: true }))} maxLength={100} required aria-invalid={Boolean(getVisibleAddressError(index, 'flatBuildingName', address.flatBuildingName, 'Flat / Building'))} />
                {getVisibleAddressError(index, 'flatBuildingName', address.flatBuildingName, 'Flat / Building') || inputFeedback[`addressDetails.${index}.flatBuildingName`] ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getVisibleAddressError(index, 'flatBuildingName', address.flatBuildingName, 'Flat / Building') || inputFeedback[`addressDetails.${index}.flatBuildingName`]}</p> : null}
              </label>
              <label className="lead-field">
                <span>Landmark <em>*</em></span>
                <input aria-label={`Address ${index + 1} landmark`} value={address.landmark} onChange={(event) => updateAddressField(index, 'landmark', event.target.value)} onBlur={() => setTouchedFields((current) => ({ ...current, [`addressDetails.${index}.landmark`]: true }))} maxLength={100} required aria-invalid={Boolean(getVisibleAddressError(index, 'landmark', address.landmark, 'Landmark'))} />
                {getVisibleAddressError(index, 'landmark', address.landmark, 'Landmark') || inputFeedback[`addressDetails.${index}.landmark`] ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getVisibleAddressError(index, 'landmark', address.landmark, 'Landmark') || inputFeedback[`addressDetails.${index}.landmark`]}</p> : null}
              </label>
              <label className="lead-field">
                <span>City <em>*</em></span>
                <input aria-label={`Address ${index + 1} city`} value={address.city} onChange={(event) => updateAddressField(index, 'city', event.target.value)} onBlur={() => setTouchedFields((current) => ({ ...current, [`addressDetails.${index}.city`]: true }))} maxLength={100} required aria-invalid={Boolean(getVisibleAddressError(index, 'city', address.city, 'City'))} />
                {getVisibleAddressError(index, 'city', address.city, 'City') || inputFeedback[`addressDetails.${index}.city`] ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getVisibleAddressError(index, 'city', address.city, 'City') || inputFeedback[`addressDetails.${index}.city`]}</p> : null}
              </label>
              <label className="lead-field">
                <span>State <em>*</em></span>
                <input aria-label={`Address ${index + 1} state`} list="lead-indian-state-options" autoComplete="address-level1" value={address.state} onChange={(event) => updateAddressField(index, 'state', event.target.value)} onBlur={() => setTouchedFields((current) => ({ ...current, [`addressDetails.${index}.state`]: true }))} maxLength={100} required aria-invalid={Boolean(getVisibleAddressError(index, 'state', address.state, 'State'))} />
                {getVisibleAddressError(index, 'state', address.state, 'State') || inputFeedback[`addressDetails.${index}.state`] ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getVisibleAddressError(index, 'state', address.state, 'State') || inputFeedback[`addressDetails.${index}.state`]}</p> : null}
              </label>
              <label className="lead-field">
                <span>PIN Code <em>*</em></span>
                <input aria-label={`Address ${index + 1} PIN code`} type="text" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} title="Enter a valid 6-digit PIN code." value={address.pinCode} onChange={(event) => updateAddressField(index, 'pinCode', event.target.value)} onBlur={() => setTouchedFields((current) => ({ ...current, [`addressDetails.${index}.pinCode`]: true }))} required aria-invalid={Boolean(getVisibleAddressError(index, 'pinCode', address.pinCode, 'PIN Code'))} />
                {getVisibleAddressError(index, 'pinCode', address.pinCode, 'PIN Code') || inputFeedback[`addressDetails.${index}.pinCode`] ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getVisibleAddressError(index, 'pinCode', address.pinCode, 'PIN Code') || inputFeedback[`addressDetails.${index}.pinCode`]}</p> : null}
              </label>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const renderLoanDetails = () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '18px 20px' }}>
      <label className="lead-field" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <span>Loan Product Type <em>*</em></span>
        <select name="loanProductType" value={form.loanProductType} onChange={handleChange} required={!initialData || Boolean(initialData.loanProductType || initialData.product)} disabled={isLoadingLoanProducts}>
          {getSelectPlaceholder('loanProductType')}
          {loanProductTypeOptions.map((option) => <option key={option.id} value={option.code}>{option.name}</option>)}
        </select>
        {loanProductError ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">Unable to load Product Management loan products: {loanProductError}</p> : null}
        {!isLoadingLoanProducts && !loanProductError && !loanProducts.length ? <p className="lead-inline-hint" role="status">No active loan products are available in Product Management.</p> : null}
      </label>

      <label className="lead-field" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <span>Loan Amount <em>*</em></span>
        <input name="loanAmount" type="text" inputMode="numeric" pattern="[0-9]{1,12}" maxLength={12} value={form.loanAmount} onChange={handleChange} required={!initialData || Boolean(initialData.loanAmount || initialData.amount)} aria-invalid={Boolean(form.loanAmount && getFieldValidationMessage('loanAmount', form.loanAmount))} title="Enter a positive loan amount of up to 12 digits." style={{ minHeight: '36px' }} />
        {form.loanAmount && getFieldValidationMessage('loanAmount', form.loanAmount) ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getFieldValidationMessage('loanAmount', form.loanAmount)}</p> : null}
      </label>

      <label className="lead-field" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <span>Purpose of Loan</span>
        <select name="loanPurpose" value={form.loanPurpose} onChange={handleChange} required={!initialData || Boolean(initialData.loanPurpose || initialData.purposeOfLoan)} style={{ minHeight: '36px' }}>
          {getSelectPlaceholder('loanPurpose')}
          {getLookupValues('loanPurpose', form.loanPurpose).map((option) => <option key={option.id} value={option.name}>{option.name}</option>)}
        </select>
      </label>
      {isOtherLoanPurpose ? (
        <label className="lead-field" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <span>Specify Purpose of Loan <em>*</em></span>
          <input name="otherLoanPurpose" value={form.otherLoanPurpose} onChange={handleChange} maxLength={100} required title="Enter the specific purpose of the loan." aria-invalid={Boolean(getFieldValidationMessage('otherLoanPurpose', form.otherLoanPurpose))} />
          {getFieldValidationMessage('otherLoanPurpose', form.otherLoanPurpose) ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getFieldValidationMessage('otherLoanPurpose', form.otherLoanPurpose)}</p> : null}
        </label>
      ) : null}

      <label className="lead-field" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <span>Down Payment <em>*</em></span>
        <input
          name="collateral"
          type="number"
          min="0"
          value={form.collateral}
          onChange={handleChange}
          required={!initialData || Boolean(initialData.collateral || initialData.downPaymentCollateral)}
          aria-invalid={Boolean(downPaymentError)}
          aria-describedby={downPaymentError ? 'lead-down-payment-error' : undefined}
          style={{ minHeight: '36px' }}
        />
        {downPaymentError ? <p id="lead-down-payment-error" role="alert" className="lead-inline-hint lead-inline-hint-error">{downPaymentError}</p> : null}
      </label>

      <div className="lead-tenure-row">
        <label className="lead-field" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <span>Tenure</span>
          <input name="tenure" type="number" min="1" value={form.tenure} onChange={handleChange} required={!initialData || Boolean(initialData.tenure)} style={{ minHeight: '36px' }} />
        </label>
        <label className="lead-field" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <span>Unit</span>
          <select name="tenureUnit" value={form.tenureUnit} onChange={handleChange} style={{ minHeight: '36px' }} required>
            {getSelectPlaceholder('tenureUnit')}
            {getLookupValues('tenureUnit', form.tenureUnit, true).map((option) => <option key={option.id} value={normalizeLookupValue(option.name)}>{option.name}</option>)}
          </select>
        </label>
      </div>

      <label className="lead-field" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <span>No. of Instalments</span>
        <input name="instalments" value={computedInstalments} readOnly style={{ minHeight: '36px', background: '#f6f8fa' }} />
      </label>

      <label className="lead-field" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <span>Interest Rate (% p.a.) <em>*</em></span>
        <input name="interestRate" type="text" inputMode="decimal" pattern="([0-9]+([.][0-9]{1,2})?|[.][0-9]{1,2})" minLength={1} maxLength={6} value={form.interestRate} onChange={handleChange} required={!initialData || Boolean(initialData.interestRate)} aria-invalid={Boolean(form.interestRate && getFieldValidationMessage('interestRate', form.interestRate))} title="Enter an interest rate from 0 to 100 with up to 2 decimal places." style={{ minHeight: '36px' }} />
        {form.interestRate && getFieldValidationMessage('interestRate', form.interestRate) ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getFieldValidationMessage('interestRate', form.interestRate)}</p> : null}
      </label>

      <label className="lead-field" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <span>Monthly EMI</span>
        <input name="monthlyEmi" value={computedMonthlyEmi ? formatCurrency(Number(computedMonthlyEmi)) : ''} readOnly style={{ minHeight: '36px', background: '#f6f8fa' }} />
      </label>
      <label className="lead-field" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <span>Total Interest</span>
        <input name="totalInterest" value={computedTotalInterest ? formatCurrency(Number(computedTotalInterest)) : ''} readOnly style={{ minHeight: '36px', background: '#f6f8fa' }} />
      </label>

      <label className="lead-field" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <span>Total Amount</span>
        <input name="securityAmount" value={computedTotalAmount ? formatCurrency(Number(computedTotalAmount)) : ''} readOnly style={{ minHeight: '36px', background: '#f6f8fa' }} />
      </label>
      <label className="lead-field" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <span>EMI Bounce</span>
        <select name="emiBounce" value={form.emiBounce} onChange={handleChange} style={{ minHeight: '36px' }}>
          <option value="">Select</option>
          <option value="Yes">Yes</option>
          <option value="No">No</option>
        </select>
      </label>
      {form.emiBounce === 'Yes' ? (
        <label className="lead-field" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <span>No. of Bounce <em>*</em></span>
          <input name="noOfBounce" type="number" min="1" step="1" inputMode="numeric" value={form.noOfBounce} onChange={handleChange} required style={{ minHeight: '36px' }} />
        </label>
      ) : null}
    </div>
  );

  const renderIncomeProfile = () => (
    <div className="lead-income-content">
      <div className="lead-income-grid">
        <label className="lead-field">
          <span>Occupation</span>
          <select name="occupation" value={form.occupation} onChange={handleChange} aria-invalid={Boolean(getVisibleFieldError('occupation', form.occupation))}>
            {getSelectPlaceholder('occupation')}
            {getLookupValues('occupation', form.occupation).map((option) => <option key={option.id} value={option.name}>{option.name}</option>)}
          </select>
          {getVisibleFieldError('occupation', form.occupation) ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getVisibleFieldError('occupation', form.occupation)}</p> : null}
        </label>

        <label className="lead-field">
          <span>Employment Type <em>*</em></span>
          <select name="employmentType" value={form.employmentType} onChange={handleChange}>
            {getSelectPlaceholder('employmentType')}
            {getLookupValues('employmentType', form.employmentType).map((option) => <option key={option.id} value={option.name}>{option.name}</option>)}
          </select>
        </label>

        <label className="lead-field">
          <span>Employer Type</span>
          <select name="employerType" value={form.employerType} onChange={handleChange} aria-invalid={Boolean(getVisibleFieldError('employerType', form.employerType))}>
            {getSelectPlaceholder('employerType')}
            {getLookupValues('employerType', form.employerType).map((option) => <option key={option.id} value={option.name}>{option.name}</option>)}
          </select>
          {getVisibleFieldError('employerType', form.employerType) ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getVisibleFieldError('employerType', form.employerType)}</p> : null}
        </label>

        <label className="lead-field">
          <span>No. of Years of Service</span>
          <input name="yearsOfService" type="number" min="0" step="0.1" value={form.yearsOfService} onChange={handleChange} />
        </label>

        <label className="lead-field">
          <span>Designation</span>
          <input name="designation" value={form.designation} onChange={handleChange} disabled={isSelfEmployed} minLength={3} maxLength={50} aria-invalid={Boolean(form.designation && getFieldValidationMessage('designation', form.designation))} />
        </label>

        <label className="lead-field">
          <span>Employer Name</span>
          <input name="employerName" value={form.employerName} onChange={handleChange} minLength={3} maxLength={100} disabled={isSalariedOrEmployee} />
        </label>

        <label className="lead-field">
          <span>Emp Email ID</span>
          <input name="empEmailId" type="email" value={form.empEmailId} onChange={handleChange} maxLength={254} pattern={EMAIL_PATTERN} title="Enter a valid email address with a complete domain." aria-invalid={Boolean(form.empEmailId && getFieldValidationMessage('empEmailId', form.empEmailId))} />
          {form.empEmailId && getFieldValidationMessage('empEmailId', form.empEmailId) ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getFieldValidationMessage('empEmailId', form.empEmailId)}</p> : null}
        </label>

        <label className="lead-field">
          <span>Gross Monthly Income <em>*</em></span>
          <input name="annualIncome" type="number" min="1" step="0.01" value={form.annualIncome} onChange={handleChange} required={!initialData || Boolean(initialData.annualIncome)} aria-invalid={Boolean(form.annualIncome && getFieldValidationMessage('annualIncome', form.annualIncome))} />
          {form.annualIncome && getFieldValidationMessage('annualIncome', form.annualIncome) ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getFieldValidationMessage('annualIncome', form.annualIncome)}</p> : null}
        </label>

        <label className="lead-field">
          <span>Net Income</span>
          <input name="takeHomePay" type="number" min="0" step="0.01" value={form.takeHomePay} onChange={handleChange} aria-invalid={Boolean(form.takeHomePay && getFieldValidationMessage('takeHomePay', form.takeHomePay))} />
          {form.takeHomePay && getFieldValidationMessage('takeHomePay', form.takeHomePay) ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getFieldValidationMessage('takeHomePay', form.takeHomePay)}</p> : null}
        </label>

      </div>

      {[
        ['existingBankCreditFacilities', 'Current Credit Facility with existing Bank'],
        ['otherBankCreditFacilities', 'Current Credit Facility with other Banks'],
      ].map(([collection, title]) => (
        <div className="lead-table-section" key={collection}>
          <div className="lead-table-heading">
            <h4>{title}</h4>
            <button type="button" className="lead-table-add" onClick={() => addCreditFacility(collection)}>
              <Plus size={14} /> Add facility
            </button>
          </div>
          {creditFacilityErrors[collection] ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{creditFacilityErrors[collection]}</p> : null}
          <div className="lead-data-table-wrap lead-income-table-wrap">
            <table className="lead-data-table lead-income-table">
              <thead>
                {collection === 'existingBankCreditFacilities' ? (
                  <tr>
                    <th scope="col">Sr</th>
                    <th scope="col">Account Number</th>
                    <th scope="col">Loan Type</th>
                    <th scope="col">Limit</th>
                    <th scope="col">EMI</th>
                    <th scope="col">Outstanding</th>
                    <th scope="col">DPD</th>
                    <th scope="col">A/c Status</th>
                    <th scope="col">Action</th>
                  </tr>
                ) : (
                  <tr>
                    <th scope="col">Sr</th>
                    <th scope="col">Bank Name</th>
                    <th scope="col">A/c No</th>
                    <th scope="col">Loan Type</th>
                    <th scope="col">Limit</th>
                    <th scope="col">EMI</th>
                    <th scope="col">Outstanding</th>
                    <th scope="col">Stmt Request</th>
                    <th scope="col">Action</th>
                  </tr>
                )}
              </thead>
              <tbody>
                {form[collection].map((facility, index) => (
                  <tr key={index}>
                    <td data-label="Facility">{index + 1}</td>
                    {collection === 'existingBankCreditFacilities' ? (
                      <>
                        <td data-label="Account Number"><input aria-label={`${title} ${index + 1} account number`} value={facility.accountNumber} inputMode="numeric" pattern="[0-9]{9,18}" maxLength={18} onChange={(event) => updateRow(collection, index, 'accountNumber', event.target.value)} title="Enter 9 to 18 numeric digits." /></td>
                        <td data-label="Loan Type"><input aria-label={`${title} ${index + 1} loan type`} value={facility.loanType} maxLength={50} onChange={(event) => updateRow(collection, index, 'loanType', event.target.value)} /></td>
                        <td data-label="Limit"><input aria-label={`${title} ${index + 1} limit`} type="number" min="0" step="0.01" value={facility.limit} onChange={(event) => updateRow(collection, index, 'limit', event.target.value)} /></td>
                        <td data-label="EMI"><input aria-label={`${title} ${index + 1} EMI`} type="number" min="0" step="0.01" value={facility.emi} onChange={(event) => updateRow(collection, index, 'emi', event.target.value)} /></td>
                        <td data-label="Outstanding"><input aria-label={`${title} ${index + 1} outstanding`} type="number" min="0" step="0.01" value={facility.outstanding} onChange={(event) => updateRow(collection, index, 'outstanding', event.target.value)} /></td>
                        <td data-label="DPD"><input aria-label={`${title} ${index + 1} DPD`} type="number" min="0" step="1" value={facility.dpd} onChange={(event) => updateRow(collection, index, 'dpd', event.target.value)} /></td>
                        <td data-label="A/c Status"><input aria-label={`${title} ${index + 1} account status`} value={facility.accountStatus} maxLength={50} onChange={(event) => updateRow(collection, index, 'accountStatus', event.target.value)} /></td>
                      </>
                    ) : (
                      <>
                        <td data-label="Bank Name"><input aria-label={`${title} ${index + 1} bank name`} value={facility.bankName} maxLength={100} onChange={(event) => updateRow(collection, index, 'bankName', event.target.value)} title="Enter letters and spaces only." /></td>
                        <td data-label="Account Number"><input aria-label={`${title} ${index + 1} account number`} value={facility.accountNumber} inputMode="numeric" pattern="[0-9]{9,18}" maxLength={18} onChange={(event) => updateRow(collection, index, 'accountNumber', event.target.value)} title="Enter 9 to 18 numeric digits." /></td>
                        <td data-label="Loan Type"><input aria-label={`${title} ${index + 1} loan type`} value={facility.loanType} maxLength={50} onChange={(event) => updateRow(collection, index, 'loanType', event.target.value)} /></td>
                        <td data-label="Limit"><input aria-label={`${title} ${index + 1} limit`} type="number" min="0" step="0.01" value={facility.limit} onChange={(event) => updateRow(collection, index, 'limit', event.target.value)} /></td>
                        <td data-label="EMI"><input aria-label={`${title} ${index + 1} EMI`} type="number" min="0" step="0.01" value={facility.emi} onChange={(event) => updateRow(collection, index, 'emi', event.target.value)} /></td>
                        <td data-label="Outstanding"><input aria-label={`${title} ${index + 1} outstanding`} type="number" min="0" step="0.01" value={facility.outstanding} onChange={(event) => updateRow(collection, index, 'outstanding', event.target.value)} /></td>
                        <td data-label="Statement Request">
                          <button
                            type="button"
                            onClick={() => updateRow(collection, index, 'statementRequested', !facility.statementRequested)}
                          >
                            {facility.statementRequested ? 'Cancel request' : 'Request'}
                          </button>
                        </td>
                      </>
                    )}
                    <td data-label="Action">
                      <button type="button" onClick={() => removeRow(collection, index)} aria-label={`Delete ${title} ${index + 1}`}>
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

    </div>
  );

  const renderReferralDetails = () => {
    const acquisitionChannel = normalizeLookupValue(form.acquisitionChannel);
    const referralEnabled = Boolean(acquisitionChannel);

    return (
      <div className="lead-referral-grid">
        <label className="lead-field lead-referral-channel">
          <span>Lead Acquisition Channel <em>*</em></span>
          <select
            name="acquisitionChannel"
            value={form.acquisitionChannel}
            onChange={handleChange}
            required={!initialData || Boolean(initialData.acquisitionChannel || initialData.leadAcquisitionChannel)}
          >
            {getSelectPlaceholder('acquisitionChannel')}
            {getLookupValues('acquisitionChannel', form.acquisitionChannel).map((option) => (
              <option key={option.id} value={option.name}>{option.name}</option>
            ))}
          </select>
        </label>

        <label className="lead-field lead-referral-date">
          <span>Date</span>
          <LeadDatePicker
            id="lead-referral-date"
            name="referralDate"
            label="Referral Date"
            value={form.referralDate}
            onChange={(value) => handleChange({ target: { name: 'referralDate', value } })}
            disabled={!referralEnabled}
            popupPlacement="auto"
          />
        </label>

        <label className="lead-field lead-referral-partner-id">
          <span>Sourcing Agent / Partner ID</span>
          <input name="partnerId" value={form.partnerId} onChange={handleChange} disabled={!referralEnabled} maxLength={40} pattern="[A-Za-z0-9]+" title="Enter letters and numbers only." aria-invalid={Boolean(getVisibleFieldError('partnerId', form.partnerId))} />
          {getVisibleFieldError('partnerId', form.partnerId) ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getVisibleFieldError('partnerId', form.partnerId)}</p> : null}
        </label>

        <label className="lead-field lead-referral-partner-name">
          <span>Agent / Partner Name</span>
          <input name="partnerName" value={form.partnerName} onChange={handleChange} disabled={!referralEnabled} maxLength={60} title="Enter letters and spaces only. Maximum 60 characters." aria-invalid={Boolean(getVisibleFieldError('partnerName', form.partnerName))} />
          {getVisibleFieldError('partnerName', form.partnerName) ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getVisibleFieldError('partnerName', form.partnerName)}</p> : null}
        </label>

        <label className="lead-field lead-referral-employee-id">
          <span>Emp ID</span>
          <input name="employeeId" value={form.employeeId} onChange={handleChange} disabled={!referralEnabled} maxLength={20} pattern="[A-Za-z0-9_-]{3,20}" title="Enter 3 to 20 letters, numbers, hyphens, or underscores." aria-invalid={Boolean(getVisibleFieldError('employeeId', form.employeeId))} />
          {getVisibleFieldError('employeeId', form.employeeId) ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getVisibleFieldError('employeeId', form.employeeId)}</p> : null}
        </label>

        <label className="lead-field lead-referral-employee-name">
          <span>Emp Name</span>
          <input name="employeeName" value={form.employeeName} onChange={handleChange} disabled={!referralEnabled} maxLength={60} title="Enter letters and spaces only. Maximum 60 characters." aria-invalid={Boolean(getVisibleFieldError('employeeName', form.employeeName))} />
          {getVisibleFieldError('employeeName', form.employeeName) ? <p className="lead-inline-hint lead-inline-hint-error" role="alert">{getVisibleFieldError('employeeName', form.employeeName)}</p> : null}
        </label>
      </div>
    );
  };

  const renderFooter = () => (
    <div className={`loan-form-actions lead-modal-footer${activeStep === 0 ? ' first-step' : ''}`}>
      {activeStep > 0 && (
        <button type="button" className="loan-back-button" onClick={() => setActiveStep((current) => current - 1)}>
          <ChevronLeft size={16} /> Previous
        </button>
      )}

      {activeStep < steps.length - 1 ? (
        <button type="button" className="loan-continue-button" onClick={handleNext}>
          Next <ChevronRight size={16} />
        </button>
      ) : (
        <button type="button" className="loan-continue-button" onClick={handleSubmit} disabled={isSubmitting}>
          {isSubmitting ? 'Submitting...' : initialData ? 'Save Changes' : 'Save and Submit'}
        </button>
      )}
    </div>
  );

  const renderStepPanel = (stepIndex) => (
    <section
      key={stepIndex}
      className="lead-step-panel loan-form-section"
      aria-label={steps[stepIndex].title}
      data-lead-step={stepIndex}
    >
      {stepIndex === 0 && renderPersonalDetails()}
      {stepIndex === 1 && renderAddressDetails()}
      {stepIndex === 2 && renderLoanDetails()}
      {stepIndex === 3 && renderIncomeProfile()}
      {stepIndex === 4 && renderReferralDetails()}
      {renderFooter()}
    </section>
  );

  useEffect(() => {
    const current = String(form.loanProductType ?? '').trim();
    if (!current) return;
    const match = loanProducts.find((option) => option.code === current
      || normalizeLookupValue(option.name) === normalizeLookupValue(current));
    if (match?.code && match.code !== current) {
      setForm((previous) => ({ ...previous, loanProductType: match.code }));
    }
  }, [loanProducts, form.loanProductType]);

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setSubmissionError('');

    if (!validateStep()) return;
    if (form.dateOfBirth && getAgeFromDob(form.dateOfBirth) < 18) {
      setSubmissionError('Applicant must be at least 18 years old.');
      return;
    }
    const invalidFacilityCollection = ['existingBankCreditFacilities', 'otherBankCreditFacilities'].find((collection) =>
      form[collection].some((facility) =>
        Object.values(facility).some((fieldValue) => String(fieldValue ?? '').trim())
        && getCreditFacilityError(collection, facility)));
    if (invalidFacilityCollection) {
      const invalidFacilityIndex = form[invalidFacilityCollection].findIndex((facility) =>
        Object.values(facility).some((fieldValue) => String(fieldValue ?? '').trim())
        && getCreditFacilityError(invalidFacilityCollection, facility));
      setSubmissionError(`Facility ${invalidFacilityIndex + 1}: ${getCreditFacilityError(invalidFacilityCollection, form[invalidFacilityCollection][invalidFacilityIndex])}`);
      return;
    }
    const referralInvalidField = ['partnerId', 'partnerName', 'employeeId', 'employeeName']
      .find((name) => getFieldValidationMessage(name, form[name]));
    if (referralInvalidField) {
      setSubmissionError(getFieldValidationMessage(referralInvalidField, form[referralInvalidField]));
      return;
    }

    const customerName = [form.namePrefix, form.firstName, form.middleName, form.lastName].filter(Boolean).join(' ').trim();
    const statusLookupOptions = getStatusLookupOptions(lookups);
    const statusValue = initialData ? form.status : 'Entered';
    const statusCode = resolveStatusCode(statusValue, statusLookupOptions);
    const leadData = {
      ...form,
      noOfBounce: form.emiBounce === 'Yes' ? Number(form.noOfBounce) : form.noOfBounce,
      annualIncome: monthlyToAnnualIncome(form.annualIncome),
      customerName,
      name: customerName,
      age: computedAge,
      customerType: computedCustomerType,
      instalments: computedInstalments,
      monthlyEmi: computedMonthlyEmi,
      totalInterest: computedTotalInterest,
      securityAmount: computedTotalAmount,
      status: statusCode,
    };
    delete leadData.otpNumber;
    delete leadData.panOtpNumber;
    delete leadData.otpSent;

    setIsSubmitting(true);
    try {
      if (initialData) await onUpdate(leadData);
      else await onCreate(leadData);
      resetAndClose(true);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to save the lead.';
      setSubmissionError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="loan-application-shell lead-full-page lead-create-page">
      <style>{newLeadInlineStyles}</style>
      <style>{newLeadCreationStyles}</style>
      <header className="lead-flow-heading">
        <div>
          <h1>{initialData ? 'Edit Lead' : 'New Lead'}</h1>
          <p>Enter customer, loan, income, and referral information.</p>
        </div>
      </header>
      <div className="lead-page-content">
        <form className="lead-form" onSubmit={(event) => event.preventDefault()}>
          {isLoadingLookups ? <p role="status">Loading dropdown values...</p> : null}
          {lookupError ? <p className="lead-submit-error" role="alert">{lookupError}</p> : null}
          {submissionError ? <p className="lead-submit-error" role="alert">{submissionError}</p> : null}
          <div className="loan-application-card lead-onboarding-card">
            <nav className="loan-stepper lead-section-tabs" aria-label="Lead form sections">
              {steps.map((step, index) => (
                <button
                  type="button"
                  key={step.title}
                  className={`loan-step${index === activeStep ? ' active' : index < activeStep ? ' done' : ''}`}
                  aria-current={index === activeStep ? 'step' : undefined}
                  onClick={() => setActiveStep(index)}
                  disabled={index > activeStep || isSubmitting}
                >
                  <span className="loan-step-text">{step.title}</span>
                </button>
              ))}
              <button
                type="button"
                className="loan-back-button lead-section-back"
                onClick={() => resetAndClose()}
                disabled={isSubmitting}
                aria-label="Go back to lead management"
                title="Go back"
              >
                <ArrowLeft size={16} aria-hidden="true" />
              </button>
            </nav>
            {renderStepPanel(activeStep)}
          </div>
        </form>
      </div>
    </main>
  );
}
