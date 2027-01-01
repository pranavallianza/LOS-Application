export const DEPOSIT_LOAN_VALIDATION_LIMITS = Object.freeze({
  maxNameLength: 60,
  maxIdLength: 30,
  maxFdAdvancePercent: 90,
  maxTotalInterestRatePercent: 100,
  maxUploadSizeBytes: 5 * 1024 * 1024,
});

export const DEPOSIT_LOAN_UPLOAD_ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';

const FIELD_PATH_BY_ID = {
  'acc-customer-no': 'accountInfo.customerNo',
  'acc-account-no': 'accountInfo.accountNo',
  'acc-product-code': 'accountInfo.productCode',
  'acc-product-name': 'accountInfo.productName',
  'acc-name-type': 'accountInfo.accountNameType',
  'acc-first-name': 'accountInfo.firstName',
  'acc-middle-name': 'accountInfo.middleName',
  'acc-last-name': 'accountInfo.lastName',
  'acc-alias-type': 'accountInfo.aliasType',
  'acc-alias-name': 'accountInfo.aliasName',
  'acc-customer-type': 'accountInfo.customerType',
  'acc-mode-of-op': 'accountInfo.modeOfOperation',
  'acc-freeze-type': 'accountInfo.freezeType',
  'acc-freeze-reason': 'accountInfo.freezeReason',
  'acc-collect-charges': 'accountInfo.collectCharges',
  'acc-allow-sweep': 'accountInfo.allowSweep',
  'acc-base-ccy': 'accountInfo.baseCurrency',
  'acc-rm-code': 'accountInfo.relationshipManagerCode',
  'acc-rm-name': 'accountInfo.relationshipManagerName',
  'acc-branch': 'accountInfo.branch',
  'acc-opening-date': 'accountInfo.accountOpeningDate',
  'acc-account-type': 'accountInfo.accountType',
  'acc-account-status': 'accountInfo.accountStatus',
  'acc-pan-no': 'accountInfo.panNo',
  'acc-statement-freq': 'accountInfo.statementFrequency',
  'acc-next-print-date': 'accountInfo.nextPrintingDate',
  'acc-last-txn-date': 'accountInfo.lastTransactionDate',
  'acc-hni-indicator': 'accountInfo.hniIndicator',
  'nom-customer-no': 'nomination.customerNo',
  'nom-name': 'nomination.name',
  'nom-effective-date': 'nomination.effectiveDate',
  'sec-security-id': 'securityDetails.securityId',
  'sec-account-id': 'securityDetails.accountId',
  'sec-effective-date': 'securityDetails.effectiveDate',
  'lim-name': 'limit.name',
  'lim-sanctioned-limit': 'limit.sanctionedLimit',
  'lim-cibil-score': 'limit.cibilScore',
  'lim-effective-date': 'limit.effectiveDate',
  'lim-sanctioned-date': 'limit.sanctionedDate',
  'lim-sanctioning-auth': 'limit.sanctioningAuthority',
  'lim-interest-rate': 'limit.interestRatePercent',
  'lim-offset-rate': 'limit.offsetRatePercent',
  'lim-total-interest': 'limit.totalInterestRatePercent',
  'lim-emi-date-fixed': 'limit.emiDateFixed',
  'lim-bullet-payment': 'limit.bulletPayment',
  'lim-emi-applicable': 'limit.emiApplicable',
  'lim-instalment-amt': 'limit.instalmentAmount',
  'lim-tenure': 'limit.tenureMonths',
  'lim-moratorium': 'limit.moratoriumApplicable',
  'lim-moratorium-period': 'limit.moratoriumPeriodMonths',
  'lim-moratorium-from': 'limit.moratoriumFromMonth',
  'lim-moratorium-to': 'limit.moratoriumToMonth',
  'lim-moratorium-principal': 'limit.moratoriumPrincipal',
  'lim-moratorium-interest': 'limit.moratoriumInterest',
  'lim-inst-start': 'limit.instalmentStartDate',
  'lim-inst-end': 'limit.instalmentEndDate',
  'lim-expiry-date': 'limit.expiryDate',
  'lim-asset-class': 'limit.assetClassification',
  'lim-rescheduled': 'limit.rescheduled',
  'rep-loan-amount': 'repayment.loanAmount',
  'rep-effective-date': 'repayment.effectiveDate',
  'bas-name': 'basicDetails.name',
  'bas-sanctioned-limit': 'basicDetails.sanctionedLimit',
  'bas-effective-date': 'basicDetails.effectiveDate',
  'bas-term-code': 'basicDetails.termCode',
  'bas-borrower-cat': 'basicDetails.borrowerCategory',
  'bas-weaker-section': 'basicDetails.weakerSection',
  'bas-weaker-cat': 'basicDetails.weakerCategory',
  'bas-women-cat': 'basicDetails.womenCategory',
  'bas-priority-sector': 'basicDetails.prioritySector',
  'bas-priority-cat': 'basicDetails.priorityCategory',
  'bas-priority-sub': 'basicDetails.prioritySubCategory',
  'bas-purpose-code': 'basicDetails.purposeCode',
  'bas-purpose-sub': 'basicDetails.purposeSubCode',
  'bas-type-advance': 'basicDetails.typeOfAdvance',
  'bas-nature-advance': 'basicDetails.natureOfAdvance',
  'bas-industry-type': 'basicDetails.industryType',
  'bas-npa-freq': 'basicDetails.npaFrequency',
  'bas-industry-sub': 'basicDetails.industrySubType',
  'bas-secured': 'basicDetails.secured',
  'dis-link-account': 'disbursementDetails.linkAccountId',
  'dis-sanction-amount': 'disbursementDetails.sanctionAmount',
  'dis-effective-date': 'disbursementDetails.effectiveDate',
  'dis-mode': 'disbursementDetails.disbursementMode',
};

const TAB_BY_SECTION = {
  accountInfo: 'Account Info',
  nomination: 'Nomination',
  securityDetails: 'Security Details',
  limit: 'Limit',
  repayment: 'Repayment',
  basicDetails: 'Basic Details',
  disbursementDetails: 'Disbursement Details',
};

const REQUIRED_FIELDS = [
  ['accountInfo.customerNo', 'Customer No'],
  ['accountInfo.productCode', 'Product Code'],
  ['accountInfo.branch', 'Branch'],
  ['accountInfo.accountOpeningDate', 'A/c Opening Date'],
  ['accountInfo.firstName', 'First Name'],
  ['accountInfo.modeOfOperation', 'Mode of Operation'],
  ['accountInfo.panNo', 'PAN No'],
  ['accountInfo.baseCurrency', 'Base CCY'],
  ['limit.sanctionedLimit', 'Sanctioned Limit'],
  ['limit.interestRatePercent', 'Interest Rate %'],
  ['limit.tenureMonths', 'Tenure'],
  ['limit.expiryDate', 'Expiry Date'],
  ['disbursementDetails.sanctionAmount', 'Sanction Amount'],
  ['disbursementDetails.disbursementMode', 'Disbursement Mode'],
];

const NAME_KEYS = new Set([
  'firstName',
  'middleName',
  'lastName',
  'aliasName',
  'schemeName',
  'relationshipManagerName',
  'name',
  'guardianName',
  'fullName',
  'sanctioningAuthority',
]);

const ID_CODE_KEYS = new Set([
  'customerNo',
  'accountNo',
  'productCode',
  'schemeCode',
  'relationshipManagerCode',
  'securityId',
  'accountId',
  'purposeCode',
  'purposeSubCode',
  'linkAccountId',
]);

const AMOUNT_KEYS = new Set([
  'sanctionedLimit',
  'instalmentAmount',
  'depositAmount',
  'maturityValue',
  'sanctionedAmount',
  'loanAmount',
  'sanctionAmount',
]);

const PERCENTAGE_KEYS = new Set([
  'interestRatePercent',
  'offsetRatePercent',
  'totalInterestRatePercent',
  'sharePercentage',
  'interestRate',
  'margin',
  'rateOfInterest',
]);

const INTEGER_KEYS = new Set([
  'tenureMonths',
  'moratoriumPeriodMonths',
  'moratoriumToMonth',
  'numberOfInstalments',
]);

const DATE_KEYS = new Set([
  'accountOpeningDate',
  'dateOfBirth',
  'depositDate',
  'sanctionedDate',
  'maturityDate',
  'effectiveDate',
  'nextPrintingDate',
  'lastTransactionDate',
  'instalmentStartDate',
  'instalmentEndDate',
  'expiryDate',
]);

const NAME_PATTERN = /^[\p{L} .'-]+$/u;
const ID_CODE_PATTERN = /^[A-Za-z0-9/-]+$/;
const AMOUNT_PATTERN = /^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/;
const SIGNED_PERCENTAGE_PATTERN = /^-?(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/;
const PERCENTAGE_PATTERN = /^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/;
const INTEGER_PATTERN = /^\d+$/;
const PAN_PATTERN = /^[A-Z]{5}\d{4}[A-Z]$/;
const MOBILE_PATTERN = /^[6-9]\d{9}$/;

function isBlank(value) {
  return value == null || String(value).trim() === '';
}

function pathKey(path) {
  const segments = String(path).split('.');
  return segments[segments.length - 1];
}

function valueAsNumber(value) {
  if (isBlank(value) || !Number.isFinite(Number(value))) return null;
  return Number(value);
}

function isPartialNumber(value, signed = false) {
  const pattern = signed
    ? /^-?(?:\d+\.?\d*|\.\d*)?$/
    : /^(?:\d+\.?\d*|\.\d*)?$/;
  return pattern.test(String(value));
}

function isIncompleteNumber(value) {
  const text = String(value);
  return ['-', '.', '-.'].includes(text) || text.endsWith('.');
}

function getTodayISO() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ''))) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isYes(value) {
  return ['yes', 'y', 'true', '1'].includes(String(value ?? '').trim().toLowerCase());
}

function isEmptyRow(row) {
  return Object.values(row ?? {}).every(isBlank);
}

function getRowPath(section, index, key) {
  const collection = section === 'nomination'
    ? 'nominees'
    : section === 'securityDetails'
      ? 'securities'
      : 'repayments';
  return `${section}.${collection}.${index}.${key}`;
}

function getAge(dateOfBirth) {
  if (!isValidDate(dateOfBirth)) return null;
  const birth = new Date(`${dateOfBirth}T00:00:00`);
  const today = new Date(`${getTodayISO()}T00:00:00`);
  let age = today.getFullYear() - birth.getFullYear();
  const beforeBirthday = today.getMonth() < birth.getMonth()
    || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate());
  if (beforeBirthday) age -= 1;
  return age;
}

export function isMinorDate(dateOfBirth) {
  const age = getAge(dateOfBirth);
  return age !== null && age < 18;
}

export function getValidationPath(id) {
  if (FIELD_PATH_BY_ID[id]) return FIELD_PATH_BY_ID[id];
  if (String(id).endsWith('-branch')) return 'accountInfo.branch';
  if (String(id).endsWith('-effective-date')) {
    const sectionByPrefix = {
      nom: 'nomination',
      sec: 'securityDetails',
      lim: 'limit',
      rep: 'repayment',
      bas: 'basicDetails',
      dis: 'disbursementDetails',
    };
    const prefix = String(id).split('-')[0];
    if (sectionByPrefix[prefix]) return `${sectionByPrefix[prefix]}.effectiveDate`;
  }
  return id;
}

export function getFieldLabel(path) {
  const key = pathKey(path);
  const labels = {
    accountInfo: 'Account Info',
    customerNo: 'Customer No',
    productCode: 'Product Code',
    branch: 'Branch',
    accountOpeningDate: 'A/c Opening Date',
    firstName: 'First Name',
    modeOfOperation: 'Mode of Operation',
    panNo: 'PAN No',
    baseCurrency: 'Base CCY',
    fullName: 'Full Name',
    dateOfBirth: 'Date of Birth',
    guardianName: 'Guardian Name',
    sharePercentage: '% of Share',
    securityType: 'Security Type',
    accountNo: 'Account No',
    depositDate: 'Deposit Date',
    depositAmount: 'Deposit Amount',
    maturityDate: 'Maturity Date',
    margin: 'Margin',
    sanctionedAmount: 'Sanctioned Amount',
    sanctionedLimit: 'Sanctioned Limit',
    cibilScore: 'CIBIL Score',
    interestRatePercent: 'Interest Rate %',
    offsetRatePercent: 'Offset Rate %',
    totalInterestRatePercent: 'Total Interest Rate %',
    expiryDate: 'Expiry Date',
    tenureMonths: 'Tenure',
    moratoriumPeriodMonths: 'Moratorium Period',
    moratoriumFromMonth: 'Moratorium From Month',
    instalmentStartDate: 'Instalment Start Date',
    instalmentEndDate: 'Instalment End Date',
    loanAmount: 'Loan Amount',
    numberOfInstalments: 'No. of Instalments',
    sanctionAmount: 'Sanction Amount',
    disbursementMode: 'Disbursement Mode',
    weakerCategory: 'Weaker Category',
    priorityCategory: 'Priority Category',
    upload: 'Upload',
  };
  if (labels[key]) return labels[key];
  return key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase());
}

export function getFieldValueError(path, value, { allowPartial = false } = {}) {
  if (isBlank(value)) return '';
  const key = pathKey(path);
  const text = String(value);

  if (DATE_KEYS.has(key) && !isValidDate(text)) return 'Enter a valid date.';

  if (NAME_KEYS.has(key)) {
    if (text.length > DEPOSIT_LOAN_VALIDATION_LIMITS.maxNameLength || !NAME_PATTERN.test(text)) {
      return `Use letters, spaces, periods, apostrophes, or hyphens only (max ${DEPOSIT_LOAN_VALIDATION_LIMITS.maxNameLength} characters).`;
    }
  }

  if (ID_CODE_KEYS.has(key)) {
    if (text.length > DEPOSIT_LOAN_VALIDATION_LIMITS.maxIdLength || !ID_CODE_PATTERN.test(text)) {
      return `Use letters, numbers, /, or - only (max ${DEPOSIT_LOAN_VALIDATION_LIMITS.maxIdLength} characters).`;
    }
  }

  if (key === 'panNo') {
    const partialPan = /^[A-Z]{0,5}\d{0,4}[A-Z]?$/.test(text);
    if (allowPartial ? !partialPan : !PAN_PATTERN.test(text)) {
      return 'Enter a PAN in ABCDE1234F format.';
    }
  }

  if (AMOUNT_KEYS.has(key)) {
    if (allowPartial && isPartialNumber(text) && isIncompleteNumber(text)) return '';
    if (!AMOUNT_PATTERN.test(text)) return 'Enter an amount with up to 2 decimal places.';
    if (Number(text) <= 0) return 'Amount must be greater than 0.';
  }

  if (PERCENTAGE_KEYS.has(key)) {
    const signed = key === 'offsetRatePercent';
    if (allowPartial && isPartialNumber(text, signed) && isIncompleteNumber(text)) return '';
    const pattern = signed ? SIGNED_PERCENTAGE_PATTERN : PERCENTAGE_PATTERN;
    if (!pattern.test(text)) return 'Enter a percentage with up to 2 decimal places.';
    const number = Number(text);
    const minimum = signed ? -100 : 0;
    const maximum = key === 'totalInterestRatePercent'
      ? DEPOSIT_LOAN_VALIDATION_LIMITS.maxTotalInterestRatePercent
      : 100;
    if (number < minimum || number > maximum) {
      return `Enter a percentage from ${minimum} to ${maximum}.`;
    }
  }

  if (INTEGER_KEYS.has(key)) {
    if (allowPartial && /^\d*$/.test(text)) return '';
    if (!INTEGER_PATTERN.test(text)) return 'Enter a whole number.';
  }

  if (key === 'cibilScore') {
    if (allowPartial && /^\d{0,2}$/.test(text)) return '';
    if (!/^\d{3}$/.test(text) || Number(text) < 300 || Number(text) > 900) {
      return 'Enter a CIBIL score from 300 to 900.';
    }
  }

  if (key === 'mobile') {
    const partialMobile = /^[6-9]\d{0,9}$/.test(text);
    if (allowPartial ? !partialMobile : !MOBILE_PATTERN.test(text)) {
      return 'Enter a 10-digit mobile number starting with 6, 7, 8, or 9.';
    }
  }

  if (key === 'upload' && getUploadValidationError({ name: text, size: 0, type: '' })) {
    return getUploadValidationError({ name: text, size: 0, type: '' });
  }

  if (['accountOpeningDate', 'dateOfBirth', 'depositDate', 'sanctionedDate'].includes(key)
    && isValidDate(text) && text > getTodayISO()) {
    return 'Date cannot be in the future.';
  }

  if (key === 'maturityDate' && isValidDate(text) && text <= getTodayISO()) {
    return 'Maturity Date must be after today.';
  }

  return '';
}

export function getUploadValidationError(file) {
  if (!file) return '';
  const extension = String(file.name ?? '').split('.').pop().toLowerCase();
  const acceptedExtensions = new Set(['pdf', 'jpg', 'jpeg', 'png']);
  const acceptedTypes = new Set(['application/pdf', 'image/jpeg', 'image/png']);
  if (!acceptedExtensions.has(extension) || (file.type && !acceptedTypes.has(file.type))) {
    return 'Upload a PDF, JPG, or PNG file.';
  }
  if (file.size > DEPOSIT_LOAN_VALIDATION_LIMITS.maxUploadSizeBytes) {
    return 'File size must not exceed 5 MB.';
  }
  return '';
}

export function calculateTotalInterestRate(interestRate, offsetRate) {
  const interest = valueAsNumber(interestRate);
  const offset = valueAsNumber(offsetRate);
  if (interest === null && offset === null) return '0';
  if ((interestRate && !AMOUNT_PATTERN.test(String(interestRate)))
    || (offsetRate && !SIGNED_PERCENTAGE_PATTERN.test(String(offsetRate)))) {
    return null;
  }
  const total = (interest ?? 0) + (offset ?? 0);
  return String(Number(total.toFixed(2)));
}

export function validateDepositLoanForm(form, { allowPartial = false } = {}) {
  const errors = {};
  const addError = (path, message) => {
    if (!errors[path]) errors[path] = message;
  };
  const validateValue = (path, value) => {
    const error = getFieldValueError(path, value, { allowPartial });
    if (error) addError(path, error);
  };

  if (!allowPartial) {
    for (const [path, label] of REQUIRED_FIELDS) {
      if (isBlank(path.split('.').reduce((value, key) => value?.[key], form))) {
        addError(path, `${label} is required.`);
      }
    }
  }

  for (const section of ['accountInfo', 'nomination', 'securityDetails', 'limit', 'repayment', 'basicDetails', 'disbursementDetails']) {
    const values = form[section] ?? {};
    for (const [key, value] of Object.entries(values)) {
      if (Array.isArray(value)) continue;
      validateValue(`${section}.${key}`, value);
    }
  }

  if (!isBlank(form.accountInfo?.panNo) && !PAN_PATTERN.test(String(form.accountInfo.panNo))) {
    const partialPan = allowPartial && /^[A-Z]{0,5}\d{0,4}[A-Z]?$/.test(String(form.accountInfo.panNo));
    if (!partialPan) addError('accountInfo.panNo', 'Enter a PAN in ABCDE1234F format.');
  }

  const nominees = (form.nomination?.nominees ?? [])
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => !isEmptyRow(row));
  let nomineeShares = 0;
  nominees.forEach(({ row, index }) => {
    for (const [key, value] of Object.entries(row)) {
      const path = getRowPath('nomination', index, key);
      validateValue(path, value);
    }
    if (!allowPartial && isBlank(row.sharePercentage)) {
      addError(getRowPath('nomination', index, 'sharePercentage'), 'Share is required when nominee details are entered.');
    } else {
      nomineeShares += valueAsNumber(row.sharePercentage) ?? 0;
    }

    if (!isBlank(row.dateOfBirth)) {
      if (!isValidDate(row.dateOfBirth)) {
        addError(getRowPath('nomination', index, 'dateOfBirth'), 'Enter a valid date.');
      } else {
        const age = getAge(row.dateOfBirth);
        if (age !== null && age < 18 && isBlank(row.guardianName)) {
          addError(getRowPath('nomination', index, 'guardianName'), 'Guardian Name is required for a nominee under 18.');
        }
      }
    }
  });
  if (!allowPartial && nominees.length && Math.abs(nomineeShares - 100) > 0.001) {
    addError(
      getRowPath('nomination', nominees[0].index, 'sharePercentage'),
      'Nominee shares must total 100%.',
    );
  }

  const securities = (form.securityDetails?.securities ?? [])
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => !isEmptyRow(row));
  if (!allowPartial && securities.length === 0) {
    addError('securityDetails.securities.0.securityType', 'Add at least one FD.');
  }
  const minimumSecurityFields = [
    ['securityType', 'Security Type'],
    ['accountNo', 'Account No'],
    ['depositDate', 'Deposit Date'],
    ['depositAmount', 'Deposit Amount'],
    ['maturityDate', 'Maturity Date'],
    ['margin', 'Margin'],
    ['sanctionedAmount', 'Sanctioned Amount'],
  ];
  const seenAccounts = new Map();
  let eligibleFdTotal = 0;
  let canCompareSanctionedLimit = securities.length > 0;
  securities.forEach(({ row, index }) => {
    for (const [key, value] of Object.entries(row)) {
      const path = getRowPath('securityDetails', index, key);
      validateValue(path, value);
    }

    if (!allowPartial) {
      for (const [key, label] of minimumSecurityFields) {
        if (isBlank(row[key])) {
          addError(getRowPath('securityDetails', index, key), `${label} is required for an FD.`);
        }
      }
    }

    if (!isBlank(row.accountNo)) {
      const normalizedAccount = String(row.accountNo).trim().toUpperCase();
      if (seenAccounts.has(normalizedAccount)) {
        addError(getRowPath('securityDetails', index, 'accountNo'), 'FD account numbers must be unique.');
      } else {
        seenAccounts.set(normalizedAccount, index);
      }
    }

    if (!isBlank(row.depositDate) && isValidDate(row.depositDate) && row.depositDate > getTodayISO()) {
      addError(getRowPath('securityDetails', index, 'depositDate'), 'Deposit Date cannot be in the future.');
    }
    if (!isBlank(row.maturityDate)) {
      if (!isValidDate(row.maturityDate)) {
        addError(getRowPath('securityDetails', index, 'maturityDate'), 'Enter a valid date.');
      } else {
        if (row.maturityDate <= getTodayISO()) {
          addError(getRowPath('securityDetails', index, 'maturityDate'), 'Maturity Date must be after today.');
        }
        if (isValidDate(row.depositDate) && row.maturityDate <= row.depositDate) {
          addError(getRowPath('securityDetails', index, 'maturityDate'), 'Maturity Date must be after Deposit Date.');
        }
      }
    }

    const depositAmount = valueAsNumber(row.depositAmount);
    const margin = valueAsNumber(row.margin);
    const sanctionedAmount = valueAsNumber(row.sanctionedAmount);
    const hasValidEligibilityInputs = !isBlank(row.securityType)
      && depositAmount !== null
      && depositAmount > 0
      && margin !== null
      && margin >= 0
      && margin <= 100;
    if (!hasValidEligibilityInputs) canCompareSanctionedLimit = false;

    if (hasValidEligibilityInputs) {
      const eligibleAmount = depositAmount
        * Math.min(100 - margin, DEPOSIT_LOAN_VALIDATION_LIMITS.maxFdAdvancePercent) / 100;
      eligibleFdTotal += eligibleAmount;
      if (!allowPartial && sanctionedAmount !== null && sanctionedAmount > eligibleAmount + 0.001) {
        addError(
          getRowPath('securityDetails', index, 'sanctionedAmount'),
          'Sanctioned Amount exceeds the eligible amount for this FD.',
        );
      }
    }
  });

  const sanctionedLimit = valueAsNumber(form.limit?.sanctionedLimit);
  if (!allowPartial
    && canCompareSanctionedLimit
    && sanctionedLimit !== null
    && sanctionedLimit > eligibleFdTotal + 0.001) {
    addError('limit.sanctionedLimit', 'Sanctioned Limit exceeds the total eligible FD amount.');
  }

  const earliestMaturity = securities
    .map(({ row }) => row.maturityDate)
    .filter(isValidDate)
    .sort()[0];
  const expiryDate = form.limit?.expiryDate;
  const effectiveDate = form.limit?.effectiveDate;
  if (!isBlank(expiryDate) && isValidDate(expiryDate)) {
    if (!isBlank(effectiveDate) && isValidDate(effectiveDate) && expiryDate <= effectiveDate) {
      addError('limit.expiryDate', 'Expiry Date must be after Effective Date.');
    }
    if (earliestMaturity && expiryDate > earliestMaturity) {
      addError('limit.expiryDate', 'Expiry Date must not be after the earliest FD Maturity Date.');
    }
  } else if (!isBlank(expiryDate)) {
    addError('limit.expiryDate', 'Enter a valid date.');
  }

  const interestRate = valueAsNumber(form.limit?.interestRatePercent);
  const offsetRate = valueAsNumber(form.limit?.offsetRatePercent);
  const totalRate = valueAsNumber(form.limit?.totalInterestRatePercent);
  if (interestRate !== null && offsetRate !== null && totalRate !== null
    && Math.abs(interestRate + offsetRate - totalRate) > 0.001) {
    addError('limit.totalInterestRatePercent', 'Total Interest Rate must equal Interest Rate plus Offset Rate.');
  }

  if (isYes(form.limit?.emiApplicable) && isYes(form.limit?.bulletPayment)) {
    addError('limit.bulletPayment', 'EMI and Bullet Payment cannot both be Yes.');
  }
  if (isYes(form.limit?.moratoriumApplicable)) {
    if (isBlank(form.limit?.moratoriumPeriodMonths)) {
      addError('limit.moratoriumPeriodMonths', 'Moratorium Period is required when Moratorium is Yes.');
    }
    if (isBlank(form.limit?.moratoriumFromMonth)) {
      addError('limit.moratoriumFromMonth', 'Moratorium From Month is required when Moratorium is Yes.');
    }
    const period = valueAsNumber(form.limit?.moratoriumPeriodMonths);
    const tenure = valueAsNumber(form.limit?.tenureMonths);
    if (period !== null && tenure !== null && period >= tenure) {
      addError('limit.moratoriumPeriodMonths', 'Moratorium Period must be less than Tenure.');
    }
  }
  if (!isBlank(form.accountInfo?.freezeType) && isBlank(form.accountInfo?.freezeReason)) {
    addError('accountInfo.freezeReason', 'Freeze Reason is required when Freeze Type is selected.');
  }
  if (isYes(form.basicDetails?.weakerSection) && isBlank(form.basicDetails?.weakerCategory)) {
    addError('basicDetails.weakerCategory', 'Weaker Category is required when Weaker Section is Yes.');
  }
  if (isYes(form.basicDetails?.prioritySector) && isBlank(form.basicDetails?.priorityCategory)) {
    addError('basicDetails.priorityCategory', 'Priority Category is required when Priority Sector is Yes.');
  }

  const loanAmounts = [
    ['repayment.loanAmount', form.repayment?.loanAmount],
    ...((form.repayment?.repayments ?? []).map((row, index) => [
      getRowPath('repayment', index, 'loanAmount'),
      row.loanAmount,
    ])),
    ['basicDetails.sanctionedLimit', form.basicDetails?.sanctionedLimit],
    ['disbursementDetails.sanctionAmount', form.disbursementDetails?.sanctionAmount],
  ];
  loanAmounts.forEach(([path, value]) => {
    const amount = valueAsNumber(value);
    if (amount !== null && sanctionedLimit !== null && amount > sanctionedLimit + 0.001) {
      addError(path, 'Amount must not exceed the Limit Sanctioned Amount.');
    }
  });

  const instalmentStart = form.limit?.instalmentStartDate;
  const instalmentEnd = form.limit?.instalmentEndDate;
  if (isValidDate(instalmentStart) && isValidDate(instalmentEnd) && instalmentEnd <= instalmentStart) {
    addError('limit.instalmentEndDate', 'Instalment End Date must be after Instalment Start Date.');
  }

  (form.repayment?.repayments ?? []).forEach((row, index) => {
    for (const [key, value] of Object.entries(row)) {
      validateValue(getRowPath('repayment', index, key), value);
    }
  });

  const errorsByTab = Object.fromEntries(Object.values(TAB_BY_SECTION).map((tab) => [tab, []]));
  for (const [path, message] of Object.entries(errors)) {
    const section = path.split('.')[0];
    const tab = TAB_BY_SECTION[section] || 'Account Info';
    errorsByTab[tab].push({ path, label: getFieldLabel(path), message });
  }

  return { errors, errorsByTab };
}
