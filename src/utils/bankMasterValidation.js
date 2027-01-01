import { isValidEmail } from './validation.js';

export const normalizeBankName = (value) => String(value ?? '').trim().toUpperCase();

export const BANK_NAME_PATTERN = /^[A-Z0-9]+(?: [A-Z0-9]+)*$/;
export const BANK_CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{1,19}$/i;
export const BANK_TYPE_PATTERN = /^[A-Za-z0-9]+(?:[ /-][A-Za-z0-9]+)*$/;
export const LICENSE_NUMBER_PATTERN = /^[A-Z0-9/-]{3,30}$/i;
export const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/i;
export const GST_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/i;
export const POSITIVE_INTEGER_PATTERN = /^[1-9]\d*$/;
export const ADDRESS_TYPE_PATTERN = /^[A-Za-z0-9]+(?:[ /'-][A-Za-z0-9]+)*$/;
export const ADDRESS_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 .,'&#()/:+-]*$/;
export const LANDMARK_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 .,'&()/-]*$/;
export const LOCATION_NAME_PATTERN = /^[A-Za-z]+(?:[ -][A-Za-z]+)*$/;
export const PINCODE_PATTERN = /^[1-9][0-9]{5}$/;
export const CONTACT_NUMBER_PATTERN = /^\d{10}$/;
export const LOOKUP_LABEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 .,&()/-]*$/;
export const MICR_PATTERN = /^\d{9}$/;
export const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;

const MIN_BRANCH_COUNT = 1;
const MAX_BRANCH_COUNT = 100000;
const MIN_DEFAULT_ACCOUNT_LENGTH = 9;
const MAX_DEFAULT_ACCOUNT_LENGTH = 18;

const BANK_ACCOUNT_LENGTH_RULES = [
  { pattern: /\b(?:STATE BANK OF INDIA|SBI)\b/i, label: 'State Bank of India', min: 11, max: 11 },
  { pattern: /\bUNION BANK\b/i, label: 'Union Bank of India', min: 15, max: 15 },
  { pattern: /\bCENTRAL BANK\b/i, label: 'Central Bank of India', min: 10, max: 10 },
  { pattern: /\b(?:BANK OF INDIA|BOI)\b/i, label: 'Bank of India', min: 15, max: 15 },
  { pattern: /\b(?:BANK OF BARODA|BOB)\b/i, label: 'Bank of Baroda', min: 14, max: 14 },
  { pattern: /\b(?:PUNJAB NATIONAL BANK|PNB)\b/i, label: 'Punjab National Bank', min: 16, max: 16 },
  { pattern: /\bHDFC\b/i, label: 'HDFC Bank', min: 14, max: 14 },
  { pattern: /\bICICI\b/i, label: 'ICICI Bank', min: 12, max: 12 },
  { pattern: /\bAXIS\b/i, label: 'Axis Bank', min: 15, max: 15 },
  { pattern: /\bCANARA\b/i, label: 'Canara Bank', min: 13, max: 13 },
  { pattern: /\bKOTAK\b/i, label: 'Kotak Mahindra Bank', min: 10, max: 14, lengths: [10, 14] },
  { pattern: /\bINDUSIND\b/i, label: 'IndusInd Bank', min: 12, max: 12 },
  { pattern: /\bYES BANK\b/i, label: 'Yes Bank', min: 15, max: 15 },
  { pattern: /\bIDBI\b/i, label: 'IDBI Bank', min: 16, max: 16 },
  { pattern: /\bFEDERAL\b/i, label: 'Federal Bank', min: 14, max: 14 },
  { pattern: /\bINDIAN BANK\b/i, label: 'Indian Bank', min: 9, max: 11 }
];

const NON_NEGATIVE_AMOUNT_FIELDS = new Set(['singlePartyLimit', 'groupExposureLimit', 'penaltyCharge']);
const PERCENTAGE_FIELDS = new Set(['sanctionMargin', 'penaltyRate']);

export function getAccountNumberRule(bankName, accountType) {
  const normalizedBank = normalizeBankName(bankName);
  if (normalizedBank) {
    const matchedBank = BANK_ACCOUNT_LENGTH_RULES.find((rule) => rule.pattern.test(normalizedBank));
    if (matchedBank) return { ...matchedBank, source: 'bank' };
  }

  const trimmedType = String(accountType ?? '').trim();
  return {
    label: trimmedType ? `${trimmedType} accounts` : '',
    min: MIN_DEFAULT_ACCOUNT_LENGTH,
    max: MAX_DEFAULT_ACCOUNT_LENGTH,
    source: trimmedType ? 'accountType' : 'default'
  };
}

function getAccountLengthError(accountNumber, rule) {
  const length = accountNumber.length;
  const target = rule.label ? ` for ${rule.label}` : '';

  if (Array.isArray(rule.lengths) && rule.lengths.length > 0) {
    if (!rule.lengths.includes(length)) {
      const allowed = rule.lengths.join(' or ');
      return `Account number${target} must contain ${allowed} digits.`;
    }
    return '';
  }

  if (rule.min === rule.max && length !== rule.min) {
    return `Account number${target} must contain exactly ${rule.min} digits.`;
  }
  if (length < rule.min || length > rule.max) {
    return `Account number${target} must contain ${rule.min}–${rule.max} digits.`;
  }
  return '';
}

function validateBankNameValue(rawValue, label = 'Bank name') {
  const value = normalizeBankName(rawValue);
  if (!value) return `${label} is required.`;
  if (value.length < 2) return `${label} must be at least 2 characters.`;
  if (value.length > 120) return `${label} cannot exceed 120 characters.`;
  if (!BANK_NAME_PATTERN.test(value)) return 'Use letters, numbers, and single spaces only.';
  if (!/[A-Z]/.test(value)) return `${label} must contain at least one letter.`;
  return '';
}

export function sanitizeBankMasterField(field, rawValue) {
  const value = String(rawValue ?? '');

  if (field === 'bankCode') {
    const upper = value.toUpperCase();
    const cleaned = upper.replace(/[^A-Z0-9-]/g, '').slice(0, 20);
    return { value: cleaned, error: cleaned !== upper ? 'Use letters, numbers, and hyphens only.' : '' };
  }
  if (field === 'bankName') {
    const upper = value.toUpperCase();
    const cleaned = upper.replace(/[^A-Z0-9 ]/g, '').slice(0, 120);
    return { value: cleaned, error: cleaned !== upper ? 'Use letters, numbers, and spaces only.' : '' };
  }
  if (field === 'bankType') {
    const cleaned = value.replace(/[^A-Za-z0-9 /-]/g, '').slice(0, 80);
    return { value: cleaned, error: cleaned !== value ? 'Use letters, numbers, spaces, /, or hyphens only.' : '' };
  }
  if (field === 'licenseNumber') {
    const cleaned = value.replace(/[^A-Za-z0-9/-]/g, '').slice(0, 30);
    return { value: cleaned, error: cleaned !== value ? 'Use letters, numbers, /, or hyphens only.' : '' };
  }
  if (field === 'pan' || field === 'gstNumber') {
    const upper = value.toUpperCase();
    const maxLen = field === 'pan' ? 10 : 15;
    const cleaned = upper.replace(/[^A-Z0-9]/g, '').slice(0, maxLen);
    return { value: cleaned, error: cleaned !== upper ? 'Use letters and numbers only.' : '' };
  }
  if (field === 'branchCount') {
    const cleaned = value.replace(/\D/g, '').slice(0, 6);
    if (cleaned !== value) {
      return { value: cleaned, error: 'Enter positive whole numbers only (no negatives, decimals, or special characters).' };
    }
    return { value: cleaned, error: '' };
  }
  if (field === 'pincode') {
    const cleaned = value.replace(/\D/g, '').slice(0, 6);
    return { value: cleaned, error: cleaned !== value ? 'PIN code must contain digits only.' : '' };
  }
  if (field === 'contactNumber') {
    const cleaned = value.replace(/\D/g, '').slice(0, 10);
    return { value: cleaned, error: cleaned !== value ? 'Contact number must contain digits only.' : '' };
  }
  if (field === 'city' || field === 'state') {
    const cleaned = value.replace(/[^A-Za-z -]/g, '').slice(0, 100);
    return { value: cleaned, error: cleaned !== value ? 'Use letters, spaces, and hyphens only.' : '' };
  }
  if (field === 'addressType') {
    const cleaned = value.replace(/[^A-Za-z0-9 /'-]/g, '').slice(0, 50);
    return { value: cleaned, error: cleaned !== value ? 'Special characters are not allowed.' : '' };
  }
  if (field === 'address' || field === 'addressLine2') {
    const cleaned = value.replace(/[^A-Za-z0-9 .,'&#()/:+-]/g, '').slice(0, 200);
    return { value: cleaned, error: cleaned !== value ? 'Contains invalid special characters.' : '' };
  }
  if (field === 'landmark') {
    const cleaned = value.replace(/[^A-Za-z0-9 .,'&()/-]/g, '').slice(0, 120);
    return { value: cleaned, error: cleaned !== value ? 'Contains invalid special characters.' : '' };
  }
  if (field === 'emailId') {
    return { value: value.slice(0, 120), error: '' };
  }
  if (NON_NEGATIVE_AMOUNT_FIELDS.has(field) || PERCENTAGE_FIELDS.has(field)) {
    const cleaned = value.replace(/[^\d.]/g, '');
    return { value: cleaned, error: cleaned !== value ? 'Enter a valid non-negative number only.' : '' };
  }

  return { value, error: '' };
}

export function sanitizeBankAccountField(field, rawValue, context = {}) {
  const value = String(rawValue ?? '');

  if (field === 'bankName') {
    const upper = value.toUpperCase();
    const cleaned = upper.replace(/[^A-Z0-9 ]/g, '').slice(0, 120);
    return { value: cleaned, error: cleaned !== upper ? 'Use letters, numbers, and spaces only.' : '' };
  }
  if (field === 'accountNumber') {
    const rule = getAccountNumberRule(context.bankName, context.accountType);
    const cleaned = value.replace(/\D/g, '').slice(0, rule.max);
    if (/[^0-9]/.test(value)) {
      return { value: cleaned, error: 'Account number must contain numeric digits only.' };
    }
    return { value: cleaned, error: '' };
  }
  if (field === 'micrCode') {
    const cleaned = value.replace(/\D/g, '').slice(0, 9);
    return { value: cleaned, error: /[^0-9]/.test(value) ? 'MICR code must contain numeric digits only.' : '' };
  }
  if (field === 'ifscCode') {
    const upper = value.toUpperCase();
    const cleaned = upper.replace(/[^A-Z0-9]/g, '').slice(0, 11);
    return { value: cleaned, error: /[^A-Z0-9]/.test(upper) ? 'IFSC code must contain letters and numbers only.' : '' };
  }

  return { value, error: '' };
}

export function validateBankAccount(account = {}, prefix = 'account-draft-') {
  const errors = {};
  const add = (field, message) => { errors[`${prefix}${field}`] = message; };

  const particulars = String(account.particulars ?? '').trim();
  const bankNameRaw = String(account.bankName ?? '');
  const accountType = String(account.accountType ?? '').trim();
  const accountNumber = String(account.accountNumber ?? '').trim();
  const micrCode = String(account.micrCode ?? '').trim();
  const ifscCode = String(account.ifscCode ?? '').trim().toUpperCase();

  if (!particulars) {
    add('particulars', 'Particulars is required.');
  } else if (particulars.length > 120 || !LOOKUP_LABEL_PATTERN.test(particulars)) {
    add('particulars', 'Select a valid Particulars value.');
  }

  const bankNameError = validateBankNameValue(bankNameRaw, 'Bank name');
  if (bankNameError) add('bankName', bankNameError);

  if (!accountType) {
    add('accountType', 'Account type is required.');
  } else if (accountType.length > 80 || !LOOKUP_LABEL_PATTERN.test(accountType)) {
    add('accountType', 'Select a valid Account type.');
  }

  if (!accountNumber) {
    add('accountNumber', 'Account number is required.');
  } else if (!/^\d+$/.test(accountNumber)) {
    add('accountNumber', 'Account number must contain numeric digits only.');
  } else if (/^0+$/.test(accountNumber)) {
    add('accountNumber', 'Enter a valid account number.');
  } else {
    const rule = getAccountNumberRule(bankNameRaw, accountType);
    const lengthError = getAccountLengthError(accountNumber, rule);
    if (lengthError) add('accountNumber', lengthError);
  }

  if (!micrCode) {
    add('micrCode', 'MICR code is required.');
  } else if (!/^\d+$/.test(micrCode)) {
    add('micrCode', 'MICR code must contain numeric digits only.');
  } else if (!MICR_PATTERN.test(micrCode)) {
    add('micrCode', 'MICR code must contain exactly 9 digits.');
  } else if (/^0+$/.test(micrCode)) {
    add('micrCode', 'Enter a valid 9-digit MICR code.');
  }

  if (!ifscCode) {
    add('ifscCode', 'IFSC code is required.');
  } else if (!/^[A-Z0-9]+$/.test(ifscCode)) {
    add('ifscCode', 'IFSC code must contain letters and numbers only.');
  } else if (ifscCode.length !== 11) {
    add('ifscCode', 'IFSC code must contain exactly 11 characters (e.g., SBIN0001234).');
  } else if (!IFSC_PATTERN.test(ifscCode)) {
    add('ifscCode', 'Enter a valid 11-character IFSC code (4 letters, 0, then 6 letters/digits).');
  }

  return errors;
}

export function validatePositiveInteger(rawValue, label, min = MIN_BRANCH_COUNT, max = MAX_BRANCH_COUNT) {
  const value = String(rawValue ?? '').trim();
  if (!value) return `${label} is required.`;
  if (!/^\d+$/.test(value)) {
    return `${label} must be a positive whole number (no negatives, decimals, or special characters).`;
  }
  if (!POSITIVE_INTEGER_PATTERN.test(value)) {
    return `${label} must be a positive whole number between ${min.toLocaleString('en-US')} and ${max.toLocaleString('en-US')}.`;
  }
  const numericValue = Number(value);
  if (!Number.isSafeInteger(numericValue) || numericValue < min || numericValue > max) {
    return `Enter a whole number between ${min.toLocaleString('en-US')} and ${max.toLocaleString('en-US')}.`;
  }
  return '';
}

export function validateBankMasterStep(stepIndex, values = {}) {
  const errors = {};
  const add = (field, message) => { errors[field] = message; };
  const required = (field, label, minLength = 1) => {
    const value = String(values[field] ?? '').trim();
    if (value.length < minLength) {
      add(field, minLength === 1 ? `${label} is required.` : `${label} must be at least ${minLength} characters.`);
    }
  };
  const validAmount = (field, label, max = Number.MAX_SAFE_INTEGER) => {
    const value = String(values[field] ?? '').trim();
    if (value && (!AMOUNT_PATTERN.test(value) || Number(value) > max)) {
      add(field, `${label} must be a non-negative amount${max < Number.MAX_SAFE_INTEGER ? ` not over ${max}` : ''}.`);
    }
  };

  if (stepIndex === 0) {
    const bankCode = String(values.bankCode ?? '').trim();
    required('bankCode', 'Bank code', 2);
    if (bankCode && !BANK_CODE_PATTERN.test(bankCode)) {
      add('bankCode', 'Use 2–20 letters, numbers, or hyphens.');
    }

    const bankNameError = validateBankNameValue(values.bankName, 'Bank name');
    if (bankNameError) add('bankName', bankNameError);

    const bankType = String(values.bankType ?? '').trim();
    required('bankType', 'Bank type', 2);
    if (bankType && bankType.length >= 2 && (bankType.length > 80 || !BANK_TYPE_PATTERN.test(bankType))) {
      add('bankType', 'Use letters, numbers, spaces, /, or hyphens only.');
    }

    const branchCountError = validatePositiveInteger(values.branchCount, 'No. of branches', MIN_BRANCH_COUNT, MAX_BRANCH_COUNT);
    if (branchCountError) add('branchCount', branchCountError);

    const licenseNumber = String(values.licenseNumber ?? '').trim();
    if (licenseNumber && !LICENSE_NUMBER_PATTERN.test(licenseNumber)) {
      add('licenseNumber', 'Use 3–30 letters, numbers, /, or hyphens.');
    }

    const pan = String(values.pan ?? '').trim();
    if (pan && !PAN_PATTERN.test(pan)) add('pan', 'Enter a valid 10-character PAN.');

    const gstNumber = String(values.gstNumber ?? '').trim();
    if (gstNumber && !GST_PATTERN.test(gstNumber)) {
      add('gstNumber', 'Enter a valid 15-character GSTIN.');
    }
  }

  if (stepIndex === 1) {
    const addressType = String(values.addressType ?? '').trim();
    if (addressType && (addressType.length > 50 || !ADDRESS_TYPE_PATTERN.test(addressType))) {
      add('addressType', 'Use letters, numbers, spaces, /, apostrophes, or hyphens only.');
    }

    const address = String(values.address ?? '').trim();
    if (address && (address.length > 200 || !ADDRESS_PATTERN.test(address))) {
      add('address', 'Address contains invalid special characters.');
    }

    const addressLine2 = String(values.addressLine2 ?? '').trim();
    if (addressLine2 && (addressLine2.length > 200 || !ADDRESS_PATTERN.test(addressLine2))) {
      add('addressLine2', 'Address2 contains invalid special characters.');
    }

    const landmark = String(values.landmark ?? '').trim();
    if (landmark && (landmark.length > 120 || !LANDMARK_PATTERN.test(landmark))) {
      add('landmark', 'Landmark contains invalid special characters.');
    }

    const city = String(values.city ?? '').trim();
    if (city && (city.length > 100 || !LOCATION_NAME_PATTERN.test(city))) {
      add('city', 'Use letters, spaces, and hyphens only.');
    }

    const state = String(values.state ?? '').trim();
    if (state && (state.length > 100 || !LOCATION_NAME_PATTERN.test(state))) {
      add('state', 'Use letters, spaces, and hyphens only.');
    }

    const pincode = String(values.pincode ?? '').trim();
    if (pincode && !/^\d{6}$/.test(pincode)) {
      add('pincode', 'PIN code must contain 6 digits.');
    } else if (pincode && !PINCODE_PATTERN.test(pincode)) {
      add('pincode', 'Enter a valid 6-digit Indian PIN code.');
    }

    const contactNumber = String(values.contactNumber ?? '').trim();
    if (contactNumber && !CONTACT_NUMBER_PATTERN.test(contactNumber)) {
      add('contactNumber', 'Contact number must contain 10 digits.');
    }

    const emailId = String(values.emailId ?? '').trim();
    if (emailId && (emailId.length > 120 || !isValidEmail(emailId))) {
      add('emailId', 'Enter a valid email address.');
    }
  }

  if (stepIndex === 2) {
    const accounts = Array.isArray(values.accounts) ? values.accounts : [];
    if (accounts.length === 0) add('accounts', 'Add at least one bank account before continuing.');
    accounts.forEach((account, index) => {
      Object.assign(errors, validateBankAccount(account, `account-${index}-`));
    });
  }

  if (stepIndex === 3) {
    const approvalAuthority = String(values.approvalAuthority ?? '').trim();
    if (approvalAuthority && (approvalAuthority.length > 120 || !LOOKUP_LABEL_PATTERN.test(approvalAuthority))) {
      add('approvalAuthority', 'Select a valid Loan Approval Authority.');
    }
    validAmount('singlePartyLimit', 'Single party limit');
    validAmount('groupExposureLimit', 'Group exposure limit');
    validAmount('penaltyCharge', 'Penalty charge');
    for (const field of ['sanctionMargin', 'penaltyRate']) {
      const value = String(values[field] ?? '').trim();
      if (value && (!AMOUNT_PATTERN.test(value) || Number(value) > 100)) {
        add(field, `${field === 'sanctionMargin' ? 'Sanction margin' : 'Penalty rate'} must be between 0 and 100.`);
      }
    }
  }

  return errors;
}

export function validateAccountDetailsNavigation({ form, accountDraft = {}, accountEntryOpen = false, editingAccountIndex = null }) {
  const hasDraftInput = Object.values(accountDraft).some((value) => String(value ?? '').trim());
  const isDraftActive = accountEntryOpen || editingAccountIndex !== null || hasDraftInput;

  if (isDraftActive) {
    const draftErrors = validateBankAccount(accountDraft, 'account-draft-');
    const hasDraftErrors = Object.keys(draftErrors).length > 0;
    const message = hasDraftErrors
      ? 'Please complete all mandatory bank account fields with valid values, or cancel before continuing.'
      : editingAccountIndex !== null
        ? 'Update this account, or cancel the edit before continuing.'
        : 'Add this account, or cancel the entry before continuing.';
    return {
      valid: false,
      errors: { ...draftErrors, accountDraft: message },
      focusField: Object.keys(draftErrors)[0] || '',
      editIndex: null
    };
  }

  const stepErrors = validateBankMasterStep(2, form);
  const firstInvalidField = Object.keys(stepErrors)[0];
  if (!firstInvalidField) {
    return { valid: true, errors: {}, focusField: '', editIndex: null };
  }

  const invalidAccount = firstInvalidField.match(/^account-(\d+)-(.+)$/);
  if (invalidAccount) {
    const editIndex = Number(invalidAccount[1]);
    return {
      valid: false,
      errors: stepErrors,
      focusField: `account-draft-${invalidAccount[2]}`,
      editIndex
    };
  }

  return {
    valid: false,
    errors: stepErrors,
    focusField: firstInvalidField,
    editIndex: null
  };
}
