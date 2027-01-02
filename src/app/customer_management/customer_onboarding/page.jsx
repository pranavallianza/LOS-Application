
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from '../../../lib/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Download,
  Eye,
  FileText,
  Home,
  Landmark,
  Plus,
  Search,
  Trash2,
  UploadCloud,
  Users,
  Wallet,
  X
} from 'lucide-react';
import AppShell from '../../../components/AppShell';
import LeadDatePicker from '../../../components/LeadDatePicker';
import {
  getRetailCustomerOnboardingLead,
  getRetailCustomerOnboardingLeads,
} from '../../../services/retail_customer_onboarding';
import { getBankBranches } from '../../../services/bank_branch';
import {
  createIndividualCustomer,
  deleteIndividualCustomerDocument,
  getIndividualCustomer,
  getIndividualCustomerDocumentFile,
  getIndividualCustomerDocuments,
  replaceIndividualCustomerDocument,
  submitIndividualCustomer,
  updateIndividualCustomer,
  uploadIndividualCustomerDocument,
} from '../../../services/individual_customer_onboarding.js';
import { getLookupTypes } from '../../../services/lookups.js';
import {
  createCustomerRecord,
  normalizeCustomerType,
  readCustomerRecords,
  writeCustomerRecords,
} from '../../../services/customerStorage';
import './customer-onboarding-cbs.css';

function getCustomerResponseData(result) {
  const data = result?.data && !Array.isArray(result.data) ? result.data : result;
  return data?.customer ?? data;
}

function getCustomerCode(customer) {
  return customer?.customerCode
    ?? customer?.customer_code
    ?? customer?.code
    ?? customer?.id
    ?? '';
}

// The customer API returns saved lookup fields as { code, name }, but the form's dropdowns
// hold the display name. Only objects with exactly these keys are converted, so file
// objects (which also have a "name") are left alone.
function toLookupFormValue(value) {
  if (
    value
    && typeof value === 'object'
    && !Array.isArray(value)
    && 'code' in value
    && Object.keys(value).every((key) => key === 'code' || key === 'name')
  ) {
    return value.name ?? value.code ?? '';
  }
  return value;
}

function flattenLookupValues(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return record;
  return Object.fromEntries(
    Object.entries(record).map(([key, value]) => [key, toLookupFormValue(value)]),
  );
}

// Saved PAN / Aadhaar / CKYC / account numbers come back masked (e.g. "ABCDE****F").
// The backend keeps the stored value when a masked one is sent back on update,
// so masked values skip the format checks (same rule as CustomerCryptoService.isMasked).
function isMaskedValue(value) {
  return String(value ?? '').includes('*');
}

function flattenLookupList(list) {
  return Array.isArray(list) ? list.map(flattenLookupValues) : list;
}

function getCustomerFormData(customer) {
  const savedForm = customer.onboardingForm && typeof customer.onboardingForm === 'object'
    ? customer.onboardingForm
    : customer.formData && typeof customer.formData === 'object'
      ? customer.formData
      : customer;
  const personal = flattenLookupValues(savedForm.personal || {});
  const identity = savedForm.identity || {};
  const family = flattenLookupValues(savedForm.family || {});
  const address = flattenLookupValues(savedForm.address || {});
  const employment = flattenLookupValues(savedForm.employment || {});
  const income = flattenLookupValues(savedForm.income || {});
  const bank = flattenLookupValues(savedForm.bank || {});

  return {
    ...savedForm,
    branchId: String(savedForm.branchId ?? ''),
    branch: savedForm.branchName ?? savedForm.branch ?? '',
    leadId: personal.leadId ?? savedForm.leadId ?? '',
    title: personal.title ?? savedForm.title ?? '',
    fullName: personal.firstName ?? savedForm.fullName ?? '',
    middleName: personal.middleName ?? savedForm.middleName ?? '',
    lastName: personal.lastName ?? savedForm.lastName ?? '',
    dob: personal.dob ?? savedForm.dob ?? '',
    gender: personal.gender ?? savedForm.gender ?? '',
    maritalStatus: personal.maritalStatus ?? savedForm.maritalStatus ?? '',
    customerType: personal.customerType ?? savedForm.customerType ?? '',
    membershipNumber: personal.membershipNumber ?? savedForm.membershipNumber ?? '',
    kycStatus: personal.kycStatus ?? savedForm.kycStatus ?? '',
    occupation: personal.occupation ?? savedForm.occupation ?? '',
    mobileNo: personal.mobile ?? savedForm.mobileNo ?? '',
    alternateContact: personal.alternateContact ?? savedForm.alternateContact ?? '',
    email: personal.email ?? savedForm.email ?? '',
    panCard: identity.panNumber ?? savedForm.panCard ?? '',
    aadhaarNumber: identity.aadhaarNumber ?? savedForm.aadhaarNumber ?? '',
    kycRegn: identity.ckycNumber ?? savedForm.kycRegn ?? '',
    fatherTitle: family.fatherTitle ?? savedForm.fatherTitle ?? '',
    fatherFirstName: family.fatherFirstName ?? savedForm.fatherFirstName ?? '',
    fatherMiddleName: family.fatherMiddleName ?? savedForm.fatherMiddleName ?? '',
    fatherLastName: family.fatherLastName ?? savedForm.fatherLastName ?? '',
    motherTitle: family.motherTitle ?? savedForm.motherTitle ?? '',
    motherFirstName: family.motherFirstName ?? savedForm.motherFirstName ?? '',
    motherMiddleName: family.motherMiddleName ?? savedForm.motherMiddleName ?? '',
    motherLastName: family.motherLastName ?? savedForm.motherLastName ?? '',
    spouseTitle: family.spouseTitle ?? savedForm.spouseTitle ?? '',
    spouseFirstName: family.spouseFirstName ?? savedForm.spouseFirstName ?? '',
    spouseMiddleName: family.spouseMiddleName ?? savedForm.spouseMiddleName ?? '',
    spouseLastName: family.spouseLastName ?? savedForm.spouseLastName ?? '',
    residentialStatus: address.residentialStatus ?? savedForm.residentialStatus ?? '',
    residentialType: address.residentialType ?? savedForm.residentialType ?? '',
    flatBuildingName: address.flatBuildingName ?? savedForm.flatBuildingName ?? '',
    streetRoad: address.streetRoad ?? savedForm.streetRoad ?? '',
    landMark: address.landmark ?? savedForm.landMark ?? '',
    city: address.city ?? savedForm.city ?? '',
    state: address.state ?? savedForm.state ?? '',
    pinCode: address.pincode ?? address.pinCode ?? savedForm.pinCode ?? '',
    employmentType: employment.employmentType ?? savedForm.employmentType ?? '',
    employerType: employment.employerType ?? savedForm.employerType ?? '',
    loanCategory: employment.loanCategory ?? savedForm.loanCategory ?? 'Retail',
    designation: employment.designation ?? savedForm.designation ?? '',
    employerName: employment.employerName ?? savedForm.employerName ?? '',
    dateOfJoining: employment.dateOfJoining ?? savedForm.dateOfJoining ?? '',
    qualification: employment.qualification ?? savedForm.qualification ?? '',
    empEmailId: employment.empEmailId ?? savedForm.empEmailId ?? '',
    listedStatus: employment.listedStatus ?? savedForm.listedStatus ?? '',
    yearsOfService: employment.yearsOfService ?? savedForm.yearsOfService ?? '',
    location: employment.location ?? savedForm.location ?? '',
    dateOfRetirement: employment.dateOfRetirement ?? savedForm.dateOfRetirement ?? '',
    appointmentLetter: employment.appointmentLetter ?? savedForm.appointmentLetter ?? null,
    annualIncome: income.annualIncome ?? savedForm.annualIncome ?? '',
    otherSourceIncome: income.otherSourceIncome ?? savedForm.otherSourceIncome ?? '',
    totalGrossIncome: income.totalGrossIncome ?? savedForm.totalGrossIncome ?? '',
    totalNetIncome: income.totalNetIncome ?? savedForm.totalNetIncome ?? '',
    incomeTax: income.incomeTax ?? savedForm.incomeTax ?? '',
    incomeTaxFilerStatus: income.incomeTaxFilerStatus ?? savedForm.incomeTaxFilerStatus ?? '',
    riskCategory: income.riskCategory ?? savedForm.riskCategory ?? '',
    salaryCertificate: income.salaryCertificate ?? savedForm.salaryCertificate ?? null,
    formNo16: income.formNo16 ?? savedForm.formNo16 ?? null,
    bankName: bank.bankName ?? savedForm.bankName ?? '',
    bankAccountNo: bank.accountNumber ?? savedForm.bankAccountNo ?? '',
    bankAccountType: bank.accountType ?? savedForm.bankAccountType ?? '',
    bankAccountStatus: bank.accountStatus ?? savedForm.bankAccountStatus ?? '',
    previousEmployment: flattenLookupList(savedForm.previousEmployment ?? employment.previousEmployment),
    taxReturns: flattenLookupList(savedForm.taxReturns ?? income.taxReturns),
    loanHistory: flattenLookupList(savedForm.loanHistory),
    references: flattenLookupList(savedForm.references),
    documents: savedForm.documents,
  };
}

const wizardSteps = [
  { id: 'personal', label: 'Personal Details', icon: UserIcon },
  { id: 'address', label: 'Address Details', icon: Home },
  { id: 'employment', label: 'Employment info', icon: Briefcase },
  { id: 'income', label: 'Income Details', icon: Wallet },
  { id: 'loan', label: 'Loan History', icon: Landmark },
  { id: 'references', label: 'Reference', icon: Users },
  { id: 'documents', label: 'Documents', icon: FileText }
];

const LOOKUP_NAME_ALIASES = {
  title: ['title', 'salutation'],
  kycstatus: ['kycstatus', 'status'],
  residentialstatus: ['residentialstatus'],
  residentialtype: ['residentialtype'],
  employmenttype: ['employmenttype'],
  employertype: ['employertype'],
  listedstatus: ['listedstatus', 'listingstatus'],
  riskcategory: ['riskcategory'],
  incometaxfilerstatus: ['incometaxfilerstatus', 'taxfilerstatus'],
  documentname: ['documentname', 'documenttype'],
};

const CUSTOMER_LOOKUP_FIELDS = [
  ['title', 'Title'],
  ['gender', 'Gender'],
  ['maritalStatus', 'Marital Status'],
  ['customerType', 'Customer Type'],
  ['kycStatus', 'KYC Status'],
  ['fatherTitle', 'Title'],
  ['motherTitle', 'Title'],
  ['spouseTitle', 'Title'],
  ['residentialStatus', 'Residential Status'],
  ['residentialType', 'Residential Type'],
  ['state', 'State'],
  ['employmentType', 'Employment Type'],
  ['employerType', 'Employer Type'],
  ['listedStatus', 'Listed Status'],
  ['riskCategory', 'Risk Category'],
  ['incomeTaxFilerStatus', 'Income Tax Filer Status'],
  ['bankAccountType', 'Bank Account Type'],
  ['bankAccountStatus', 'Bank Account Status'],
];

const CUSTOMER_LOOKUP_FIELDS_SENT_AS_NAMES = new Set(['customerType', 'kycStatus']);

function findLookupType(lookupTypes, label) {
  const lookupName = String(label).replace(/\s*\*$/, '').replace(/[^a-z0-9]/gi, '').toLowerCase();
  const acceptedNames = LOOKUP_NAME_ALIASES[lookupName] || [lookupName];
  return lookupTypes.find((item) =>
    acceptedNames.includes(String(item.name || '').replace(/[^a-z0-9]/gi, '').toLowerCase()),
  );
}

function getLookupOptions(lookupTypes, label) {
  return findLookupType(lookupTypes, label)?.subLookups
    ?.filter((option) => option.status !== 'Inactive')
    .map((option) => option.name)
    .filter(Boolean) || [];
}

function getLookupPlaceholder(lookupTypes, label) {
  const lookupCode = findLookupType(lookupTypes, label)?.code;
  return lookupCode ? `Select ${lookupCode}` : 'Select';
}

function getLookupValueCode(lookupTypes, label, value) {
  if (value === undefined || value === null || String(value).trim() === '') return value;

  const lookupType = findLookupType(lookupTypes, label);
  const selectedValue = String(value).trim();
  const option = lookupType?.subLookups?.find((item) =>
    String(item.name || '').trim().toLowerCase() === selectedValue.toLowerCase()
    || String(item.code || '').trim() === selectedValue,
  );

  if (!option?.code) {
    throw new Error(`Could not find a sublookup code for "${selectedValue}" in ${label}.`);
  }
  if (option.status === 'Inactive') {
    throw new Error(`The selected ${label} value "${selectedValue}" is inactive.`);
  }

  return option.code;
}

function getLookupValueName(lookupTypes, label, value) {
  if (value === undefined || value === null || String(value).trim() === '') return value;

  const selectedValue = String(value).trim();
  const option = findLookupType(lookupTypes, label)?.subLookups?.find(
    (item) => String(item.code || '').trim() === selectedValue,
  );
  return option?.name || value;
}

function mapCustomerLookupValues(customer, lookupTypes) {
  const mappedCustomer = { ...customer };
  const customerType = String(customer.customerType || '').trim().toLowerCase();
  const customerTypeLookupValue = [
    'normal',
    'adult',
    'minor',
    'senior',
    'senior citizen',
  ].includes(customerType)
    ? 'Individual'
    : customer.customerType;

  for (const [field, lookupLabel] of CUSTOMER_LOOKUP_FIELDS) {
    const value = field === 'customerType' ? customerTypeLookupValue : customer[field];
    const code = getLookupValueCode(lookupTypes, lookupLabel, value);
    mappedCustomer[field] = CUSTOMER_LOOKUP_FIELDS_SENT_AS_NAMES.has(field)
      ? getLookupValueName(lookupTypes, lookupLabel, code)
      : code;
  }

  mappedCustomer.previousEmployment = customer.previousEmployment?.map((record) => ({
    ...record,
    employmentType: getLookupValueCode(
      lookupTypes,
      'Employment Type',
      record.employmentType,
    ),
  }));
  mappedCustomer.references = customer.references?.map((record) => ({
    ...record,
    relation: getLookupValueCode(lookupTypes, 'Relation', record.relation),
  }));

  return mappedCustomer;
}

function mapCustomerLookupCodesToLabels(customer, lookupTypes) {
  let changed = false;
  const mappedCustomer = { ...customer };

  for (const [field, lookupLabel] of CUSTOMER_LOOKUP_FIELDS) {
    const name = getLookupValueName(lookupTypes, lookupLabel, customer[field]);
    if (name !== customer[field]) {
      mappedCustomer[field] = name;
      changed = true;
    }
  }

  if (Array.isArray(customer.previousEmployment)) {
    const previousEmployment = customer.previousEmployment.map((record) => {
      const employmentType = getLookupValueName(
        lookupTypes,
        'Employment Type',
        record.employmentType,
      );
      if (employmentType === record.employmentType) return record;
      changed = true;
      return { ...record, employmentType };
    });
    if (changed) mappedCustomer.previousEmployment = previousEmployment;
  }

  if (Array.isArray(customer.references)) {
    const references = customer.references.map((record) => {
      const relation = getLookupValueName(lookupTypes, 'Relation', record.relation);
      if (relation === record.relation) return record;
      changed = true;
      return { ...record, relation };
    });
    if (changed) mappedCustomer.references = references;
  }

  return changed ? mappedCustomer : customer;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_REGEX = /^[6-9]\d{9}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const AADHAAR_REGEX = /^\d{12}$/;
const PIN_REGEX = /^\d{6}$/;
const CKYC_REGEX = /^\d{14}$/;
const NAME_MAX_LENGTH = 50;
const NAME_REGEX = /^[A-Za-z][A-Za-z .'-]*$/;
const LETTERS_AND_COMMON_PUNCTUATION_REGEX = /^[A-Za-z][A-Za-z .'&-]*$/;
const LEAD_ID_REGEX = /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ACCEPTED_FILE_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png'];
const PERSON_NAME_FIELDS = new Set([
  'fullName',
  'middleName',
  'lastName',
  'fatherFirstName',
  'fatherMiddleName',
  'fatherLastName',
  'motherFirstName',
  'motherMiddleName',
  'motherLastName',
  'spouseFirstName',
  'spouseMiddleName',
  'spouseLastName',
  'referenceName'
]);
const NAME_ERROR_FIELDS = new Set([
  ...PERSON_NAME_FIELDS,
  'employerName',
  'bankName',
  'designation'
]);
const INVALID_NAME_MESSAGE = 'Enter correct name';
const INVALID_BANK_ACCOUNT_NUMBER_MESSAGE =
  'enter a valid bank account number 9 to 18 digits.';
const INVALID_REPEATED_ACCOUNT_NUMBER_MESSAGE = 'Enter a valid account number';
const INVALID_LOAN_TYPE_MESSAGE = 'Type of loan can contain letters and spaces only.';
const LETTERS_ONLY_FIELDS = new Set([
  ...PERSON_NAME_FIELDS,
  'branch',
  'bankName',
  'city',
  'designation',
  'employerName',
  'qualification',
  'relation',
  'location'
]);
const DIGIT_FIELDS = new Set([
  'mobileNo',
  'alternateContact',
  'aadhaarNumber',
  'pinCode',
  'bankAccountNo',
  'accountNumber',
  'kycRegn',
  'contactNo'
]);
const MONEY_FIELDS = new Set([
  'annualIncome',
  'otherSourceIncome',
  'totalGrossIncome',
  'totalNetIncome',
  'incomeTax',
  'grossIncome',
  'tdsPaid',
  'totalOutstanding',
  'emi'
]);

const sanitizeInput = (key, value) => {
  if (typeof value !== 'string') return value;

  if (key === 'leadId') {
    return value.replace(/[^A-Za-z0-9-]/g, '').slice(0, 50);
  }

  if (key === 'city') {
    return value.replace(/[^A-Za-z ]/g, '').slice(0, 61);
  }

  if (key === 'loanType') {
    return value.replace(/[^A-Za-z ]/g, '').slice(0, NAME_MAX_LENGTH);
  }

  if (key === 'branch') {
    return value.replace(/[^A-Za-z ]/g, '').slice(0, NAME_MAX_LENGTH);
  }

  if (PERSON_NAME_FIELDS.has(key)) {
    return value.replace(/[^A-Za-z .'-]/g, '').slice(0, NAME_MAX_LENGTH);
  }

  if (LETTERS_ONLY_FIELDS.has(key)) {
    return value.replace(/[^A-Za-z .'&-]/g, '').slice(0, NAME_MAX_LENGTH);
  }

  if (DIGIT_FIELDS.has(key)) {
    if (key === 'mobileNo' || key === 'alternateContact') {
      const digits = value.replace(/\D/g, '');
      if (digits && !/^[6-9]$/.test(digits[0])) return '';
      return digits.slice(0, 10);
    }

    const limit = key === 'mobileNo' || key === 'alternateContact'
      ? 10
      : key === 'aadhaarNumber'
        ? 12
        : key === 'pinCode'
          ? 6
          : key === 'kycRegn'
            ? 14
            : key === 'bankAccountNo'
              ? 18
              : undefined;
    const digits = value.replace(/\D/g, '');
    return limit ? digits.slice(0, limit) : digits;
  }

  if (MONEY_FIELDS.has(key)) {
    if (value.includes('-')) return '';
    const normalized = value.replace(/[^\d.]/g, '');
    const decimalIndex = normalized.indexOf('.');
    const sanitized = decimalIndex === -1
      ? normalized
      : `${normalized.slice(0, decimalIndex + 1)}${normalized
        .slice(decimalIndex + 1)
        .replace(/\./g, '')}`;

    if (!sanitized) return '';

    const [wholePart, decimalPart] = sanitized.split('.');
    const trimmedWholePart = wholePart.replace(/^0+(?=\d)/, '');
    const withoutLeadingZero = decimalPart === undefined
      ? trimmedWholePart
      : `${trimmedWholePart}.${decimalPart}`;

    return withoutLeadingZero.slice(0, 12);
  }

  return value;
};

const createPreviousEmployment = () => ({
  employmentType: '',
  employerName: '',
  designation: '',
  location: '',
  dateOfJoining: '',
  dateOfRelieving: ''
});

const createReference = () => ({
  referenceName: '',
  relation: '',
  location: '',
  contactNo: '',
  email: ''
});

const createLoanHistoryRow = () => ({
  bankName: '',
  accountNumber: '',
  loanType: '',
  totalOutstanding: '',
  emi: '',
  expiryDate: ''
});

const isPreviousEmploymentRowComplete = (record = {}) =>
  ['employmentType', 'employerName', 'designation', 'location', 'dateOfJoining', 'dateOfRelieving']
    .every((field) => String(record[field] ?? '').trim() !== '');

const createDocument = (name, required = false) => ({
  name,
  required,
  file: null,
  expiryDate: '',
  remarks: ''
});

const createDocuments = () => [createDocument('')];

// A document already stored by the backend. "file" holds only its metadata (not a Blob);
// "savedState" is what the backend has, so edits to name/expiry/remarks can be detected.
const toSavedDocumentRow = (document) => {
  const name = document.documentType && typeof document.documentType === 'object'
    ? document.documentType.name ?? document.documentType.code ?? ''
    : document.documentType ?? '';
  const expiryDate = document.expiryDate ?? '';
  const remarks = document.remarks ?? '';
  return {
    documentId: document.id,
    name,
    required: false,
    file: {
      name: document.originalFileName || 'document',
      type: document.contentType || '',
      size: document.fileSizeBytes ?? 0,
    },
    expiryDate,
    remarks,
    savedState: { name, expiryDate, remarks },
  };
};

const hasNewDocumentFile = (row) => typeof Blob !== 'undefined' && row.file instanceof Blob;

const isSavedDocumentChanged = (row) => Boolean(row.documentId) && (
  hasNewDocumentFile(row)
  || row.name !== row.savedState?.name
  || (row.expiryDate || '') !== (row.savedState?.expiryDate || '')
  || (row.remarks || '') !== (row.savedState?.remarks || '')
);

const createTaxReturns = () => {
  const now = new Date();
  const currentFinancialYear =
    now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;

  return [0, 1, 2].map((offset) => ({
    financialYear: `${currentFinancialYear - offset}-${String(
      currentFinancialYear - offset + 1
    ).slice(-2)}`,
    grossIncome: '',
    tdsPaid: ''
  }));
};

const createInitialForm = () => ({
  leadId: '',
  panCard: '',
  branch: '',
  branchId: '',
  title: '',
  fullName: '',
  middleName: '',
  lastName: '',
  dob: '',
  age: '',
  fatherTitle: '',
  fatherFirstName: '',
  fatherMiddleName: '',
  fatherLastName: '',
  fatherName: '',
  motherTitle: '',
  motherFirstName: '',
  motherMiddleName: '',
  motherLastName: '',
  motherName: '',
  spouseTitle: '',
  spouseFirstName: '',
  spouseMiddleName: '',
  spouseLastName: '',
  email: '',
  customerType: '',
  membershipNumber: '',
  kycStatus: '',
  aadhaarNumber: '',
  gender: '',
  kycRegn: '',
  maritalStatus: '',
  mobileNo: '',
  occupation: '',
  alternateContact: '',
  residentialStatus: '',
  residentialType: '',
  flatBuildingName: '',
  streetRoad: '',
  landMark: '',
  city: '',
  state: '',
  pinCode: '',
  employmentType: '',
  employerType: '',
  loanCategory: 'Retail',
  designation: '',
  employerName: '',
  dateOfJoining: '',
  qualification: '',
  empEmailId: '',
  listedStatus: '',
  yearsOfService: '',
  location: '',
  dateOfRetirement: '',
  appointmentLetter: null,
  previousEmployment: [createPreviousEmployment()],
  annualIncome: '',
  otherSourceIncome: '',
  totalGrossIncome: '',
  totalNetIncome: '',
  incomeTax: '',
  incomeTaxFilerStatus: '',
  bankName: '',
  bankAccountNo: '',
  bankAccountType: '',
  bankAccountStatus: '',
  riskCategory: '',
  salaryCertificate: null,
  formNo16: null,
  taxReturns: createTaxReturns(),
  documents: createDocuments(),
  loanHistory: [createLoanHistoryRow()],
  references: [createReference(), createReference()]
});

const mapLeadToCustomerForm = (lead) => {
  const address = Array.isArray(lead.addressDetails)
    ? lead.addressDetails.find((item) => String(item.addressType || '').toLowerCase() === 'current') || lead.addressDetails[0]
    : lead;
  const titleValue = String(lead.namePrefix || lead.title || '').replace(/\.$/, '').trim();
  const title = ['Mr', 'Ms', 'Mrs'].find((option) => option.toLowerCase() === titleValue.toLowerCase()) || '';

  return {
    leadId: String(lead.leadId || lead.id || ''),
    title,
    fullName: String(lead.firstName || ''),
    middleName: String(lead.middleName || ''),
    lastName: String(lead.lastName || ''),
    dob: lead.dateOfBirth || lead.dob || '',
    age: lead.age == null ? getAge(lead.dateOfBirth || lead.dob) : String(lead.age),
    panCard: String(lead.panCard || ''),
    branch: String(lead.branch || ''),
    email: String(lead.email || ''),
    customerType: String(lead.customerType || ''),
    membershipNumber: String(lead.membershipNumber || ''),
    aadhaarNumber: String(lead.aadhaarCard || lead.aadhaarNumber || ''),
    gender: String(lead.gender || ''),
    maritalStatus: String(lead.maritalStatus || ''),
    mobileNo: String(lead.mobileNumber || lead.mobile || ''),
    occupation: String(lead.occupation || ''),
    residentialStatus: String(lead.residentialStatus || ''),
    residentialType: String(address?.residentialType || lead.residentialType || ''),
    flatBuildingName: String(address?.flatBuildingName || ''),
    streetRoad: String(address?.streetRoad || ''),
    landMark: String(address?.landmark || address?.landMark || ''),
    city: String(address?.city || ''),
    state: String(address?.state || lead.state || ''),
    pinCode: String(address?.pinCode || ''),
    employmentType: String(lead.employmentType || ''),
    employerType: String(lead.employerType || ''),
    designation: String(lead.designation || ''),
    employerName: String(lead.employerName || ''),
    empEmailId: String(lead.empEmailId || ''),
    location: String(lead.location || ''),
    yearsOfService: String(lead.yearsOfService || ''),
    annualIncome: String(lead.annualIncome || ''),
    bankName: String(lead.bankName || ''),
    bankAccountNo: String(lead.primaryBankAccount || lead.bankAccountNo || ''),
  };
};

const normalizePan = (value) => {
  const characters = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  let pan = '';

  for (const character of characters) {
    const position = pan.length;
    const valid =
      position < 5
        ? /[A-Z]/.test(character)
        : position < 9
          ? /\d/.test(character)
          : /[A-Z]/.test(character);

    if (valid) pan += character;
    if (pan.length === 10) break;
  }

  return pan;
};

const getAge = (dateOfBirth) => {
  if (!dateOfBirth) return '';

  const [year, month, day] = dateOfBirth.split('-').map(Number);
  const date = new Date(year, month - 1, day);

  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return '';
  }

  const today = new Date();
  let age = today.getFullYear() - year;

  if (
    today.getMonth() < month - 1 ||
    (today.getMonth() === month - 1 && today.getDate() < day)
  ) {
    age -= 1;
  }

  return String(age);
};

const isValidDate = (value) => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);

  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
};

const isFutureDate = (value) =>
  isValidDate(value) && value > getTodayInputDate();

const getTodayInputDate = () => {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
};

const splitName = (name) => {
  const [firstName = '', ...remainingNames] = String(name || '').trim().split(/\s+/);
  const lastName = remainingNames.length ? remainingNames.pop() : '';

  return {
    firstName,
    middleName: remainingNames.join(' '),
    lastName
  };
};

const getDobMinimumDate = () => {
  const minimumDate = new Date();
  minimumDate.setFullYear(minimumDate.getFullYear() - 80);
  return `${minimumDate.getFullYear()}-${String(minimumDate.getMonth() + 1).padStart(2, '0')}-${String(minimumDate.getDate()).padStart(2, '0')}`;
};

const isNonNegativeNumber = (value) =>
  value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0;

const isSpouseFieldVisible = (values) =>
  String(values.maritalStatus ?? '').trim().toLowerCase() === 'married'
  && String(values.title ?? '').trim().replace(/\.$/, '').toLowerCase() === 'mr';

const getFileError = (file) => {
  if (!file) return '';

  const extension = file.name.split('.').pop()?.toLowerCase();

  if (!ACCEPTED_FILE_EXTENSIONS.includes(extension)) {
    return 'Upload a PDF, JPG, JPEG, or PNG file.';
  }

  if (file.size > MAX_FILE_SIZE) {
    return 'File size must be 5 MB or less.';
  }

  return '';
};

const validateStep = (stepIndex, values, lookupTypes = []) => {
  const errors = {};

  const required = (key, value, message) => {
    if (!String(value ?? '').trim()) errors[key] = message;
  };

  const validateMoney = (
    key,
    value,
    label,
    { requiredValue = false, positive = false } = {}
  ) => {
    if (!String(value ?? '').trim()) {
      if (requiredValue) errors[key] = `${label} is required.`;
      return;
    }

    if (
      !isNonNegativeNumber(value) ||
      (positive && Number(value) <= 0)
    ) {
      errors[key] = `${label} must be a valid ${positive ? 'positive' : 'non-negative'
        } amount.`;
    }
  };

  if (stepIndex === 0) {
    required('leadId', values.leadId, 'Lead ID is required.');
    if (values.leadId) {
      if (values.leadId.length > 50 || !LEAD_ID_REGEX.test(values.leadId)) {
        errors.leadId = 'Lead ID must be 1 to 50 letters or numbers, with hyphens between segments.';
      }
    }
    required('title', values.title, 'Title is required.');
    required('fullName', values.fullName, 'First name is required.');
    required('lastName', values.lastName, 'Last name is required.');
    required('kycStatus', values.kycStatus, 'KYC Status is required.');
    [
      ['fullName', values.fullName, 'First name'],
      ['middleName', values.middleName, 'Middle name'],
      ['lastName', values.lastName, 'Last name'],
      ['fatherFirstName', values.fatherFirstName, "Father's / husband's first name"],
      ['fatherMiddleName', values.fatherMiddleName, "Father's / husband's middle name"],
      ['fatherLastName', values.fatherLastName, "Father's / husband's last name"],
      ['motherFirstName', values.motherFirstName, "Mother's first name"],
      ['motherMiddleName', values.motherMiddleName, "Mother's middle name"],
      ['motherLastName', values.motherLastName, "Mother's last name"],
      ...(isSpouseFieldVisible(values) ? [
        ['spouseFirstName', values.spouseFirstName, "Spouse's first name"],
        ['spouseMiddleName', values.spouseMiddleName, "Spouse's middle name"],
        ['spouseLastName', values.spouseLastName, "Spouse's last name"]
      ] : [])
    ].forEach(([key, value, label]) => {
      if (value) {
        const trimmed = value.trim();
        if (trimmed.length < 3 || !NAME_REGEX.test(trimmed) || trimmed.length > NAME_MAX_LENGTH) {
          errors[key] = INVALID_NAME_MESSAGE;
        }
      }
    });
    if (
      values.occupation &&
      (!/^[A-Za-z ]+$/.test(values.occupation.trim()) || values.occupation.trim().length > NAME_MAX_LENGTH)
    ) {
      errors.occupation = 'Occupation must contain letters and spaces only, up to 50 characters.';
    }
    required('dob', values.dob, 'Date of birth is required.');
    required('maritalStatus', values.maritalStatus, 'Marital status is required.');

    if (values.dob && !isValidDate(values.dob)) {
      errors.dob = 'Enter a valid date of birth.';
    } else if (isFutureDate(values.dob)) {
      errors.dob = 'Date of birth cannot be in the future.';
    } else if (values.dob && Number(getAge(values.dob)) > 80) {
      errors.dob = 'Applicant cannot be more than 80 years old.';
    }

    required('fatherTitle', values.fatherTitle, "Father's / husband's title is required.");
    required('fatherFirstName', values.fatherFirstName, "Father's / husband's first name is required.");
    required('fatherLastName', values.fatherLastName, "Father's / husband's last name is required.");
    required('motherTitle', values.motherTitle, "Mother's title is required.");
    required('motherFirstName', values.motherFirstName, "Mother's first name is required.");
    required('motherLastName', values.motherLastName, "Mother's last name is required.");

    ['fatherTitle', 'motherTitle', ...(isSpouseFieldVisible(values) ? ['spouseTitle'] : [])].forEach((key) => {
      if (
        values[key]
        && lookupTypes.length
        && !getLookupOptions(lookupTypes, 'Title').includes(values[key])
      ) {
        errors[key] = 'Select a valid title.';
      }
    });
    if (
      values.title
      && lookupTypes.length
      && !getLookupOptions(lookupTypes, 'Title').includes(values.title)
    ) {
      errors.title = 'Select a valid title.';
    }

    // Spouse details are required only when the married customer's title is Mr.
    if (isSpouseFieldVisible(values)) {
      required('spouseTitle', values.spouseTitle, "Spouse's title is required.");
      required('spouseFirstName', values.spouseFirstName, "Spouse's first name is required.");
      required('spouseLastName', values.spouseLastName, "Spouse's last name is required.");
    }
    required('mobileNo', values.mobileNo, 'Mobile number is required.');

    if (values.mobileNo && !MOBILE_REGEX.test(values.mobileNo)) {
      errors.mobileNo = 'Enter a valid Indian 10-digit mobile number.';
    }

    required('email', values.email, 'Email address is required.');

    if (values.email && !EMAIL_REGEX.test(values.email)) {
      errors.email = 'Enter a valid email address.';
    }

    required('panCard', values.panCard, 'PAN number is required.');

    if (values.panCard && !isMaskedValue(values.panCard) && !PAN_REGEX.test(values.panCard)) {
      errors.panCard =
        'Enter a valid PAN number';
    }

    required('aadhaarNumber', values.aadhaarNumber, 'Aadhaar number is required.');
    if (values.aadhaarNumber && !isMaskedValue(values.aadhaarNumber) && !AADHAAR_REGEX.test(values.aadhaarNumber)) {
      errors.aadhaarNumber = 'Aadhaar number must contain 12 digits.';
    }

    required('kycRegn', values.kycRegn, 'CKYC registration number is required.');
    if (values.kycRegn && !isMaskedValue(values.kycRegn) && !CKYC_REGEX.test(values.kycRegn)) {
      errors.kycRegn = 'CKYC registration number must contain 14 digits.';
    }

    if (
      values.alternateContact &&
      !MOBILE_REGEX.test(values.alternateContact)
    ) {
      errors.alternateContact =
        'Enter a valid Indian 10-digit contact number.';
    }
  }

  if (stepIndex === 1) {
    required(
      'residentialType',
      values.residentialType,
      'Select a residential type.'
    );
    required('residentialStatus', values.residentialStatus, 'Select a residential status.');
    required('flatBuildingName', values.flatBuildingName, 'Flat / building name is required.');
    required('streetRoad', values.streetRoad, 'Street / road is required.');
    required('city', values.city, 'City is required.');
    required('state', values.state, 'State is required.');
    required('pinCode', values.pinCode, 'PIN code is required.');

    ['flatBuildingName', 'streetRoad', 'landMark', 'city'].forEach((field) => {
      const fieldValue = String(values[field] || '').trim();
      if (fieldValue && fieldValue.length < 3) {
        errors[field] = 'Enter at least 3 characters.';
      }
    });

    if (values.pinCode && !PIN_REGEX.test(values.pinCode)) {
      errors.pinCode = 'PIN code must contain 6 digits.';
    }
    if (values.city && String(values.city).trim().length >= 3 && !/^[A-Za-z ]+$/.test(values.city)) {
      errors.city = 'City can contain letters and spaces only.';
    }
    ['flatBuildingName', 'streetRoad', 'landMark'].forEach((field) => {
      if (values[field] && String(values[field]).trim().length >= 3 && !/^[A-Za-z0-9 .,'#/-]+$/.test(values[field])) {
        errors[field] = 'Use letters, numbers, spaces, and common address punctuation only.';
      }
    });
    ['streetRoad', 'landMark'].forEach((field) => {
      const fieldValue = String(values[field] || '').trim();
      if (fieldValue.length >= 3 && (fieldValue.match(/[A-Za-z]/g) || []).length < 2) {
        errors[field] = 'Enter at least 2 letters.';
      }
    });
    ['flatBuildingName', 'streetRoad', 'landMark', 'city'].forEach((field) => {
      if (String(values[field] || '').length > 60) {
        errors[field] = 'Only 60 characters are allowed.';
      }
    });
  }

  if (stepIndex === 2) {
    required(
      'employmentType',
      values.employmentType,
      'Select an employment type.'
    );
    const selfEmployed = values.employmentType === 'Self Employed';
    required('designation', values.designation, `${selfEmployed ? 'Nature of business / profession' : 'Designation'} is required.`);
    required('employerName', values.employerName, `${selfEmployed ? 'Business / trade name' : 'Employer name'} is required.`);
    required(
      'dateOfJoining',
      values.dateOfJoining,
      `${selfEmployed ? 'Business start date' : 'Date of joining'} is required.`
    );

    if (values.dateOfJoining && !isValidDate(values.dateOfJoining)) {
      errors.dateOfJoining = 'Enter a valid date of joining.';
    } else if (isFutureDate(values.dateOfJoining)) {
      errors.dateOfJoining = 'Date of joining cannot be in the future.';
    }

    required('qualification', values.qualification, 'Qualification is required.');
    if (selfEmployed) {
      required('location', values.location, 'Business location is required.');
    }
    [
      ['designation', values.designation, selfEmployed ? 'Nature of business / profession' : 'Designation'],
      ['employerName', values.employerName, selfEmployed ? 'Business / trade name' : 'Employer name'],
      ['qualification', values.qualification, 'Qualification'],
      ['location', values.location, selfEmployed ? 'Business location' : 'Employer location']
    ].forEach(([key, value, label]) => {
      if (value && (!LETTERS_AND_COMMON_PUNCTUATION_REGEX.test(value.trim()) || value.trim().length < 3 || value.length > NAME_MAX_LENGTH)) {
        errors[key] = NAME_ERROR_FIELDS.has(key)
          ? INVALID_NAME_MESSAGE
          : `${label} must be 3 to 50 characters and contain letters only.`;
      }
    });

    if (values.empEmailId && !EMAIL_REGEX.test(values.empEmailId)) {
      errors.empEmailId = 'Enter a valid employee email address.';
    }

    if (!selfEmployed && values.dateOfRetirement) {
      if (!isValidDate(values.dateOfRetirement)) {
        errors.dateOfRetirement = 'Enter a valid retirement date.';
      } else if (
        values.dateOfJoining &&
        isValidDate(values.dateOfJoining) &&
        values.dateOfRetirement <= values.dateOfJoining
      ) {
        errors.dateOfRetirement =
          'Retirement date must be after the date of joining.';
      } else if (!isFutureDate(values.dateOfRetirement)) {
        errors.dateOfRetirement = 'Retirement date must be in the future.';
      }
    }

    values.previousEmployment.forEach((record, index) => {
      const prefix = `previousEmployment.${index}.`;
      const hasValues = Object.values(record).some((value) =>
        String(value ?? '').trim()
      );

      if (!hasValues) return;

      if (record.employerName && !/^[A-Za-z0-9 .,'&()/-]+$/.test(record.employerName)) {
        errors[`${prefix}employerName`] = INVALID_NAME_MESSAGE;
      }
      if (record.designation && !/^[A-Za-z0-9 .,'&()/-]+$/.test(record.designation)) {
        errors[`${prefix}designation`] = INVALID_NAME_MESSAGE;
      }
      if (record.location && !/^[A-Za-z0-9 .,'#/-]+$/.test(record.location)) {
        errors[`${prefix}location`] = 'Location contains unsupported characters.';
      }

      required(
        `${prefix}employmentType`,
        record.employmentType,
        'Employment type is required.'
      );
      required(
        `${prefix}employerName`,
        record.employerName,
        'Employer name is required.'
      );
      required(
        `${prefix}designation`,
        record.designation,
        'Designation is required.'
      );
      required(`${prefix}location`, record.location, 'Location is required.');
      required(
        `${prefix}dateOfJoining`,
        record.dateOfJoining,
        'Date of joining is required.'
      );
      required(
        `${prefix}dateOfRelieving`,
        record.dateOfRelieving,
        'Date of relieving is required.'
      );

      if (record.dateOfJoining && !isValidDate(record.dateOfJoining)) {
        errors[`${prefix}dateOfJoining`] = 'Enter a valid joining date.';
      }

      if (record.dateOfRelieving && !isValidDate(record.dateOfRelieving)) {
        errors[`${prefix}dateOfRelieving`] = 'Enter a valid relieving date.';
      }

      if (
        isValidDate(record.dateOfJoining) &&
        isValidDate(record.dateOfRelieving) &&
        record.dateOfRelieving < record.dateOfJoining
      ) {
        errors[`${prefix}dateOfRelieving`] =
          'Relieving date cannot be before joining date.';
      }
    });
  }

  if (stepIndex === 3) {
    validateMoney('annualIncome', values.annualIncome, 'Annual income', {
      requiredValue: true,
      positive: true
    });
    if (values.annualIncome) {
      const annualIncomeValue = String(values.annualIncome).trim();
      if (!/^[1-9]\d{0,11}$/.test(annualIncomeValue)) {
        errors.annualIncome = 'Annual income must be 1 to 12 digits and cannot start with 0.';
      }
    }

    required(
      'incomeTaxFilerStatus',
      values.incomeTaxFilerStatus,
      'Select an income tax filer status.'
    );
    required('bankName', values.bankName, 'Bank name is required.');
    required('bankAccountType', values.bankAccountType, 'Account type is required.');
    if (values.bankName && (!LETTERS_AND_COMMON_PUNCTUATION_REGEX.test(values.bankName.trim()) || values.bankName.trim().length < 3 || values.bankName.length > NAME_MAX_LENGTH)) {
      errors.bankName = INVALID_NAME_MESSAGE;
    }
    required(
      'bankAccountNo',
      values.bankAccountNo,
      'Bank account number is required.'
    );
    if (values.bankAccountNo && !isMaskedValue(values.bankAccountNo) && !/^\d{9,18}$/.test(values.bankAccountNo)) {
      errors.bankAccountNo = 'Bank account number must contain 9 to 18 digits.';
    }
    required('riskCategory', values.riskCategory, 'Select a risk category.');

    if (values.incomeTaxFilerStatus === 'Filer') {
      values.taxReturns.forEach((row, index) => {
        if (!row.grossIncome && !row.tdsPaid) return;

        if (row.grossIncome) {
          const grossIncomeValue = String(row.grossIncome).trim();
          if (!/^[1-9]\d{0,11}$/.test(grossIncomeValue)) {
            errors[`taxReturns.${index}.grossIncome`] = 'Gross Income cannot start with 0.';
          }
        }

        validateMoney(
          `taxReturns.${index}.grossIncome`,
          row.grossIncome,
          'Gross income',
          { requiredValue: true, positive: true }
        );
        validateMoney(
          `taxReturns.${index}.tdsPaid`,
          row.tdsPaid,
          'TDS paid',
          { requiredValue: true, positive: true }
        );
      });
    }
  }

  if (stepIndex === 6) {
    values.documents.forEach((document, index) => {
      if (document.required && !document.file) {
        errors[`documents.${index}.file`] = `${document.name || 'This document'} is required.`;
      }
      if (document.name && !/^[A-Za-z0-9 .,'&()/-]+$/.test(document.name)) {
        errors[`documents.${index}.name`] = 'Document name contains unsupported characters.';
      }
      if (document.remarks && !/^[A-Za-z0-9 .,'&#()/-]+$/.test(document.remarks)) {
        errors[`documents.${index}.remarks`] = 'Remarks contain unsupported characters.';
      }
      if (String(document.remarks || '').length > 30) {
        errors[`documents.${index}.remarks`] = 'Remarks can contain up to 30 characters.';
      }

      if (hasNewDocumentFile(document)) {
        const fileError = getFileError(document.file);
        if (fileError) errors[`documents.${index}.file`] = fileError;
      }

      if (document.expiryDate && !isValidDate(document.expiryDate)) {
        errors[`documents.${index}.expiryDate`] =
          'Enter a valid expiry date.';
      } else if (document.expiryDate && document.expiryDate < new Date().toISOString().slice(0, 10)) {
        errors[`documents.${index}.expiryDate`] = 'Document expiry date cannot be in the past.';
      }
    });
  }

  if (stepIndex === 4) {
    values.loanHistory.forEach((loan, index) => {
      const prefix = `loanHistory.${index}.`;
      const hasValues = Object.entries(loan).some(([key, value]) =>
        !['id', 'source'].includes(key) && String(value ?? '').trim()
      );

      if (!hasValues) return;

      if (loan.bankName && !/^[A-Za-z0-9 .,'&()/-]+$/.test(loan.bankName)) {
        errors[`${prefix}bankName`] = INVALID_NAME_MESSAGE;
      }
      if (loan.bankName && loan.bankName.trim().length < 3) {
        errors[`${prefix}bankName`] = 'Bank name must be at least 3 characters.';
      }
      if (loan.loanType && !/^[A-Za-z ]+$/.test(String(loan.loanType))) {
        errors[`${prefix}loanType`] = INVALID_LOAN_TYPE_MESSAGE;
      }

      if (loan.accountNumber) {
        const accountNumber = String(loan.accountNumber);
        if (!/^\d{9,18}$/.test(accountNumber)) {
          errors[`${prefix}accountNumber`] = INVALID_BANK_ACCOUNT_NUMBER_MESSAGE;
        } else if (/^(\d)\1+$/.test(accountNumber)) {
          errors[`${prefix}accountNumber`] = INVALID_REPEATED_ACCOUNT_NUMBER_MESSAGE;
        }
      }

      if (loan.source !== 'application') {
        required(`${prefix}bankName`, loan.bankName, 'Bank name is required.');
        required(
          `${prefix}accountNumber`,
          loan.accountNumber,
          'Account number is required.'
        );
        required(
          `${prefix}loanType`,
          loan.loanType,
          'Type of loan is required.'
        );
        validateMoney(
          `${prefix}totalOutstanding`,
          loan.totalOutstanding,
          'Total outstanding',
          { requiredValue: true }
        );
        validateMoney(`${prefix}emi`, loan.emi, 'EMI', {
          requiredValue: true
        });
        required(
          `${prefix}expiryDate`,
          loan.expiryDate,
          'Expiry date is required.'
        );
      }

      if (loan.expiryDate && !isValidDate(loan.expiryDate)) {
        errors[`${prefix}expiryDate`] = 'Enter a valid expiry date.';
      }
    });
  }

  if (stepIndex === 5) {
    values.references.forEach((reference, index) => {
      const prefix = `references.${index}.`;
      required(`${prefix}referenceName`, reference.referenceName, 'Reference name is required.');
      required(`${prefix}relation`, reference.relation, 'Relation is required.');
      required(`${prefix}location`, reference.location, 'Location is required.');
      required(`${prefix}contactNo`, reference.contactNo, 'Contact number is required.');
      required(`${prefix}email`, reference.email, 'Email address is required.');

      if (reference.referenceName && !NAME_REGEX.test(reference.referenceName.trim())) {
        errors[`${prefix}referenceName`] = INVALID_NAME_MESSAGE;
      }
      if (reference.relation && !LETTERS_AND_COMMON_PUNCTUATION_REGEX.test(reference.relation.trim())) {
        errors[`${prefix}relation`] = 'Enter a valid relation.';
      }
      if (reference.contactNo && !/^\d{10}$/.test(reference.contactNo)) {
        errors[`${prefix}contactNo`] = 'Contact No. must be 10 digits.';
      }
      if (reference.email && !EMAIL_REGEX.test(reference.email)) {
        errors[`${prefix}email`] = 'Enter a valid email address.';
      }
    });
  }

  return errors;
};

function UserIcon(props) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      {...props}
    >
      <path d="M16 19v-1a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v1" />
      <circle cx="10" cy="7" r="4" />
      <path d="M20 19v-1a4 4 0 0 0-3-3.87" />
      <path d="M16 4.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  inputMode,
  maxLength,
  error,
  min,
  max,
  step,
  readOnly,
  disabled,
  children,
  datePickerName,
  className = ''
}) {
  const [isEdited, setIsEdited] = useState(false);
  const isRequired = /\s\*$/.test(label);
  const displayLabel = isRequired ? label.replace(/\s\*$/, '') : label;
  const id = `field-${displayLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;

  return (
    <label
      className={`loan-field ${className}`}
      data-filled={value !== undefined && value !== null && value !== '' ? 'true' : undefined}
      data-edited={isEdited ? 'true' : undefined}
      htmlFor={id}
      onChangeCapture={() => setIsEdited(true)}
    >
      <span>{displayLabel}{isRequired && <em className="customer-required-mark">*</em>}</span>

      {children || (type === 'date' ? (
        <LeadDatePicker
          id={id}
          name={datePickerName || id}
          label={displayLabel}
          value={value}
          onChange={(nextValue) => {
            setIsEdited(true);
            onChange(nextValue);
          }}
          min={min}
          max={max}
          calendarStartDate={value || max || min}
          className="customer-onboarding-date-picker"
          invalid={Boolean(error)}
          emptyLabel=""
        />
      ) : (
        <input
          id={id}
          type={type}
          value={value ?? ''}
          onChange={(event) => onChange(event.target.value)}
          inputMode={inputMode || undefined}
          maxLength={maxLength}
          min={min}
          max={max}
          step={step}
          readOnly={readOnly}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-required={isRequired || undefined}
        />
      ))}

      <FieldError message={error} />
    </label>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
  placeholder = 'Select',
  error,
  className = '',
  disabled = false
}) {
  const [isEdited, setIsEdited] = useState(false);
  const isRequired = /\s\*$/.test(label);
  const displayLabel = isRequired ? label.replace(/\s\*$/, '') : label;

  return (
    <label
      className={`loan-field ${className}`}
      data-filled={value !== undefined && value !== null && value !== '' ? 'true' : undefined}
      data-edited={isEdited ? 'true' : undefined}
      onChangeCapture={() => setIsEdited(true)}
    >
      <span>{displayLabel}{isRequired && <em className="customer-required-mark">*</em>}</span>

      <select
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        aria-label={displayLabel}
        aria-invalid={Boolean(error)}
        aria-required={isRequired || undefined}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => {
          const optionValue = typeof option === 'object' ? option.value : option;
          const optionLabel = typeof option === 'object' ? option.label : option;
          return (
            <option key={optionValue} value={optionValue}>
              {optionLabel}
            </option>
          );
        })}
      </select>

      <FieldError message={error} />
    </label>
  );
}

function FieldError({ message }) {
  return message ? (
    <span className="field-error" role="alert">
      {message}
    </span>
  ) : null;
}

function TableInput({
  value,
  onChange,
  type = 'text',
  min,
  step,
  error,
  label,
  datePickerName,
  datePickerClassName = '',
  maxLength,
  inputMode,
  overlayError = false
}) {
  const [isEdited, setIsEdited] = useState(false);
  const filled = value !== undefined && value !== null && value !== '';

  return (
    <>
      {type === 'date' ? (
        <LeadDatePicker
          id={`field-${datePickerName || label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
          name={datePickerName || label}
          label={label}
          value={value}
          onChange={(nextValue) => {
            setIsEdited(true);
            onChange(nextValue);
          }}
          min={min}
          calendarStartDate={value || min}
          className={`customer-onboarding-date-picker ${datePickerClassName} ${filled ? 'customer-edit-filled' : ''} ${isEdited ? 'customer-edit-dirty' : ''}`.trim()}
          invalid={Boolean(error)}
          emptyLabel=""
        />
      ) : (
        <input
          type={type}
          value={value ?? ''}
          onChange={(event) => onChange(event.target.value)}
          data-filled={filled ? 'true' : undefined}
          data-edited={isEdited ? 'true' : undefined}
          onChangeCapture={() => setIsEdited(true)}
          min={min}
          step={step}
          maxLength={maxLength}
          inputMode={inputMode}
          aria-label={label}
          aria-invalid={Boolean(error)}
        />
      )}
      {overlayError ? (
        <div className="loan-table-error-overlay">
          <FieldError message={error} />
        </div>
      ) : (
        <FieldError message={error} />
      )}
    </>
  );
}

function FileUpload({ label, file, onChange, error }) {
  return (
    <div className="loan-upload-row">
      <span className="loan-file-label">{label}</span>

      <label className="loan-file-input">
        <UploadCloud size={15} />
        <input
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          onChange={(event) => {
            onChange(event.target.files?.[0] || null);
            event.target.value = '';
          }}
        />
        <span>{file?.name || 'Upload'}</span>
      </label>

      <FieldError message={error} />
    </div>
  );
}

export default function LoanApplicationPage() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState(0);
  const [form, setForm] = useState(createInitialForm);
  const [validationErrors, setValidationErrors] = useState({});
  const [submissionSuccess, setSubmissionSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isViewMode, setIsViewMode] = useState(false);
  const [customerId, setCustomerId] = useState('');
  // New customers start as DRAFT on the API; only drafts are submitted on "Save and Finish".
  const [onboardingStatus, setOnboardingStatus] = useState('DRAFT');
  const [isInitialized, setIsInitialized] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [documentPreview, setDocumentPreview] = useState(null);
  const [leadPickerOpen, setLeadPickerOpen] = useState(false);
  const [leadSearch, setLeadSearch] = useState('');
  const [availableLeads, setAvailableLeads] = useState([]);
  const [leadPickerLoading, setLeadPickerLoading] = useState(false);
  const [leadPickerError, setLeadPickerError] = useState('');
  const [selectingLeadId, setSelectingLeadId] = useState('');
  const [leadPrefilled, setLeadPrefilled] = useState(false);
  const [leadTitleDisplay, setLeadTitleDisplay] = useState('');
  const [lookupTypes, setLookupTypes] = useState([]);
  const [lookupError, setLookupError] = useState('');
  const [bankBranches, setBankBranches] = useState([]);
  const [branchLoadError, setBranchLoadError] = useState('');
  const [branchesLoading, setBranchesLoading] = useState(true);
  const [customerDocumentsLoading, setCustomerDocumentsLoading] = useState(false);
  const [customerDocumentsError, setCustomerDocumentsError] = useState('');
  const [documentsLoadedCustomerId, setDocumentsLoadedCustomerId] = useState('');
  const [removedDocumentIds, setRemovedDocumentIds] = useState([]);
  const [openingDocumentIndex, setOpeningDocumentIndex] = useState(null);

  useEffect(() => {
    document.querySelector('.los-main-content')?.scrollTo({
      top: 0,
      left: 0,
      behavior: 'auto',
    });
  }, [currentStep]);

  const openLeadPicker = async () => {
    setLeadSearch('');
    setLeadPickerError('');
    setLeadPickerOpen(true);
    setLeadPickerLoading(true);
    try {
      setAvailableLeads(await getRetailCustomerOnboardingLeads());
    } catch (error) {
      setAvailableLeads([]);
      setLeadPickerError(error instanceof Error ? error.message : 'Unable to load leads.');
    } finally {
      setLeadPickerLoading(false);
    }
  };

  const matchingLeads = availableLeads.filter((lead) => {
    const rawStatus = lead.status
      || lead.leadStatus
      || lead.lead_status
      || lead.statusName
      || lead.status_name
      || lead.leadStatusName
      || lead.lead_status_name
      || lead.statusKey;
    const statusValue = rawStatus && typeof rawStatus === 'object'
      ? rawStatus.name || rawStatus.description || rawStatus.label || ''
      : rawStatus;
    const status = String(statusValue || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (status !== 'customerapprovalpending') return false;

    const query = leadSearch.trim().toLowerCase();
    const leadId = String(lead.leadId || lead.id || '');
    const firstName = [lead.firstName, lead.middleName, lead.lastName].filter(Boolean).join(' ');
    const mobile = String(lead.mobileNumber || lead.mobile || '');
    return !query || `${leadId} ${firstName} ${mobile}`.toLowerCase().includes(query);
  });

  const selectLead = async (lead) => {
    const leadId = String(lead.leadId || lead.id || '');
    setSelectingLeadId(leadId);
    setLeadPickerError('');
    try {
      const fullLead = await getRetailCustomerOnboardingLead(leadId);
      setForm({
        ...createInitialForm(),
        ...mapLeadToCustomerForm(fullLead),
      });
      setLeadTitleDisplay(String(fullLead.namePrefix || fullLead.title || '').trim());
      setLeadPrefilled(true);
      setValidationErrors({});
      setSaveError('');
      setLeadPickerOpen(false);
    } catch (error) {
      setLeadPickerError(error instanceof Error ? error.message : 'Unable to load the selected lead.');
    } finally {
      setSelectingLeadId('');
    }
  };

  const clearLeadForm = () => {
    setForm(createInitialForm());
    setLeadPrefilled(false);
    setLeadTitleDisplay('');
    setDocumentsLoadedCustomerId('');
    setCustomerDocumentsError('');
    setValidationErrors({});
    setSaveError('');
    setSubmissionSuccess(false);
    setCurrentStep(0);
  };

  useEffect(() => {
    const controller = new AbortController();
    getLookupTypes(controller.signal)
      .then(setLookupTypes)
      .catch(() => {
        if (!controller.signal.aborted) {
          setLookupError('Dropdown options could not be loaded. Check your connection and try again.');
        }
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!lookupTypes.length) return;
    setForm((previous) => mapCustomerLookupCodesToLabels(previous, lookupTypes));
  }, [form, lookupTypes]);

  useEffect(() => {
    const controller = new AbortController();
    setBranchesLoading(true);
    getBankBranches(controller.signal)
      .then(setBankBranches)
      .catch((error) => {
        if (!controller.signal.aborted) {
          setBranchLoadError(error instanceof Error ? error.message : 'Unable to load branches.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setBranchesLoading(false);
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!bankBranches.length) return;
    const selectedBranch = form.branchId
      ? bankBranches.find((branch) => String(branch.id) === String(form.branchId))
      : bankBranches.find((branch) =>
        String(branch.branchName || '').toLowerCase() === String(form.branch || '').toLowerCase(),
      );
    // A lead carries only the branch name, so also fill branchId when the name already matches.
    if (selectedBranch?.branchName && (
      selectedBranch.branchName !== form.branch || String(selectedBranch.id) !== String(form.branchId)
    )) {
      setForm((previous) => previous.branchId === form.branchId
        ? { ...previous, branchId: String(selectedBranch.id), branch: selectedBranch.branchName }
        : previous);
    }
  }, [bankBranches, form.branchId, form.branch]);

  // Saved documents come from the documents API (not the customer record), keyed by customer code.
  useEffect(() => {
    const customerCode = String(customerId || '').trim();
    if (currentStep !== 6 || !customerCode || documentsLoadedCustomerId === customerCode) return undefined;

    let active = true;
    setCustomerDocumentsLoading(true);
    setCustomerDocumentsError('');

    getIndividualCustomerDocuments(customerCode)
      .then((documents) => {
        if (!active) return;
        setForm((previous) => {
          // Keep rows the user already started in this session (a chosen file or a picked name).
          const pendingRows = previous.documents.filter(
            (row) => !row.documentId && (hasNewDocumentFile(row) || row.name),
          );
          const rows = [...documents.map(toSavedDocumentRow), ...pendingRows];
          return { ...previous, documents: rows.length ? rows : createDocuments() };
        });
        setRemovedDocumentIds([]);
        setDocumentsLoadedCustomerId(customerCode);
      })
      .catch((error) => {
        if (active) {
          setCustomerDocumentsError(
            error instanceof Error ? `Saved documents could not be loaded: ${error.message}` : 'Saved documents could not be loaded.',
          );
        }
      })
      .finally(() => {
        if (active) setCustomerDocumentsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [currentStep, customerId, documentsLoadedCustomerId]);

  useEffect(() => {
    if (!submissionSuccess) return undefined;
    const redirectTimer = window.setTimeout(() => {
      router.push('/customer_management');
    }, 3000);
    return () => window.clearTimeout(redirectTimer);
  }, [submissionSuccess, router]);

  useEffect(() => {
    if (!documentPreview) return undefined;
    return () => URL.revokeObjectURL(documentPreview.url);
  }, [documentPreview]);

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const requestedCustomerId = searchParams.get('edit');
    const requestedViewMode = searchParams.get('view') === '1';
    setIsViewMode(requestedViewMode);
    if (!requestedCustomerId) {
      const requestedLeadId = searchParams.get('leadId');
      if (requestedLeadId) {
        let active = true;
        const loadLead = async () => {
          try {
            const lead = await getRetailCustomerOnboardingLead(requestedLeadId);
            if (!lead || typeof lead !== 'object') {
              throw new Error('The lead service returned an invalid lead record.');
            }
            if (!active) return;
            setForm((previous) => ({ ...previous, ...mapLeadToCustomerForm(lead) }));
            setLeadTitleDisplay(String(lead.namePrefix || lead.title || '').trim());
            setLeadPrefilled(true);
          } catch (error) {
            if (active) {
              setLoadError(
                error instanceof Error
                  ? `Lead details could not be loaded: ${error.message}`
                  : 'Lead details could not be loaded.'
              );
            }
          } finally {
            if (active) setIsInitialized(true);
          }
        };

        loadLead();
        return () => {
          active = false;
        };
      }

      setIsInitialized(true);
      return undefined;
    }

    setIsEditMode(true);
    setCustomerId(requestedCustomerId);
    const controller = new AbortController();
    let active = true;

    const loadCustomer = async () => {
      try {
        const response = await getIndividualCustomer(requestedCustomerId, controller.signal);
        const customer = getCustomerResponseData(response);
        if (!customer || typeof customer !== 'object') {
          throw new Error('The customer service returned an invalid customer record.');
        }

        const savedForm = getCustomerFormData(customer);
        const savedFatherName = splitName(savedForm.fatherName);
        const savedMotherName = splitName(savedForm.motherName);
        const [firstName, ...lastNameParts] = String(
          customer.name || customer.customerName || '',
        ).trim().split(/\s+/);
        const digitsOnlyPhone = String(customer.phone || customer.mobileNo || '').replace(/\D/g, '');
        const loadedLoanHistory = Array.isArray(savedForm.loanHistory) ? savedForm.loanHistory : [];
        const customerCode = getCustomerCode(customer) || requestedCustomerId;

        setCustomerId(String(customerCode));
        setOnboardingStatus(String(customer.onboardingStatus || 'DRAFT').toUpperCase());
        setForm({
          ...createInitialForm(),
          ...savedForm,
          fatherFirstName: savedForm.fatherFirstName || savedFatherName.firstName,
          fatherMiddleName: savedForm.fatherMiddleName ?? savedFatherName.middleName,
          fatherLastName: savedForm.fatherLastName || savedFatherName.lastName,
          motherFirstName: savedForm.motherFirstName || savedMotherName.firstName,
          motherMiddleName: savedForm.motherMiddleName ?? savedMotherName.middleName,
          motherLastName: savedForm.motherLastName || savedMotherName.lastName,
          fullName: savedForm.fullName || firstName || '',
          lastName: savedForm.lastName || lastNameParts.join(' '),
          customerType: normalizeCustomerType(
            savedForm.customerType || customer.type,
            savedForm.age || getAge(savedForm.dob)
          ),
          kycStatus: savedForm.kycStatus || customer.kyc || '',
          mobileNo: savedForm.mobileNo || (MOBILE_REGEX.test(digitsOnlyPhone) ? digitsOnlyPhone : ''),
          email: savedForm.email || customer.email || '',
          documents: createDocuments(),
          taxReturns: Array.isArray(savedForm.taxReturns) && savedForm.taxReturns.length > 0
            ? savedForm.taxReturns
            : createTaxReturns(),
          previousEmployment: Array.isArray(savedForm.previousEmployment) && savedForm.previousEmployment.length
            ? savedForm.previousEmployment
            : [createPreviousEmployment()],
          loanHistory: loadedLoanHistory.length ? loadedLoanHistory : [createLoanHistoryRow()],
          references: Array.isArray(savedForm.references) && savedForm.references.length >= 2
            ? savedForm.references.slice(0, 2)
            : [createReference(), createReference()],
        });
      } catch (error) {
        if (active && !controller.signal.aborted) {
          setLoadError(error instanceof Error ? `Customer details could not be loaded: ${error.message}` : 'Customer details could not be loaded.');
        }
      } finally {
        if (active) setIsInitialized(true);
      }
    };

    loadCustomer();
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const updateField = (field, value) => {
    const sanitizedValue = sanitizeInput(field, value);
    const mappedGender = field === 'title'
      ? value === 'Mr'
        ? 'Male'
        : value === 'Ms'
          ? 'Female'
          : form.gender
      : form.gender;
    const selectedBranch = field === 'branchId'
      ? bankBranches.find((branch) => String(branch.id) === String(value))
      : null;
    const branchUpdate = field === 'branchId'
      ? { branch: selectedBranch?.branchName || '' }
      : {};
    const employmentReset = field === 'employmentType' && value !== form.employmentType
      ? {
        designation: '', employerName: '', dateOfJoining: '', qualification: '',
        employerType: '', empEmailId: '', listedStatus: '', yearsOfService: '',
        location: '', dateOfRetirement: '', appointmentLetter: null,
        previousEmployment: []
      }
      : {};
    const nextForm = {
      ...form,
      [field]: sanitizedValue,
      ...branchUpdate,
      ...(field === 'title' ? { gender: mappedGender } : {}),
      ...employmentReset,
      ...(field === 'dob' ? { age: getAge(sanitizedValue) } : {})
    };

    setForm((previous) => ({
      ...previous,
      [field]: sanitizedValue,
      ...branchUpdate,
      ...(field === 'title' ? { gender: mappedGender } : {}),
      ...employmentReset,
      ...(field === 'dob' ? { age: getAge(sanitizedValue) } : {})
    }));

    const stepErrors = validateStep(currentStep, nextForm, lookupTypes);
    let liveError = stepErrors[field];
    if (sanitizedValue !== value) {
      if (field === 'leadId') {
        liveError = 'Lead ID can contain letters, numbers, and hyphens only.';
      } else if (LETTERS_ONLY_FIELDS.has(field)) {
        liveError = NAME_ERROR_FIELDS.has(field)
          ? INVALID_NAME_MESSAGE
          : 'Use letters and spaces only.';
      } else if (field === 'alternateContact') {
        liveError = 'Alternate contact number must start with 6, 7, 8, or 9.';
      } else if (field === 'annualIncome' && /^0\d/.test(String(value))) {
        liveError = 'Annual income must be 1 to 12 digits and cannot start with 0.';
      } else if (MONEY_FIELDS.has(field)) {
        liveError = 'Enter a non-negative amount using digits and at most one decimal point.';
      } else if (field === 'mobileNo') {
        liveError = 'Mobile number must start with 6, 7, 8, or 9.';
      } else {
        liveError = 'Use digits only.';
      }
    }

    setValidationErrors((previous) => {
      const errors = { ...(previous[currentStep] || {}) };
      if (liveError) errors[field] = liveError;
      else delete errors[field];
      if (field === 'title' && mappedGender) delete errors.gender;
      if (!isSpouseFieldVisible(nextForm)) {
        delete errors.spouseTitle;
        delete errors.spouseFirstName;
        delete errors.spouseLastName;
      }
      return { ...previous, [currentStep]: errors };
    });
    setSaveError('');
    setSubmissionSuccess(false);
  };

  const updateArrayItem = (collection, index, field, value) => {
    const sanitizedValue = sanitizeInput(field, value);
    const nextForm = {
      ...form,
      [collection]: form[collection].map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, [field]: sanitizedValue }
          : item
      )
    };

    setForm(nextForm);

    const errorKey = `${collection}.${index}.${field}`;
    const stepErrors = validateStep(currentStep, nextForm, lookupTypes);
    let liveError = stepErrors[errorKey];
    if (sanitizedValue !== value) {
      liveError = field === 'accountNumber'
        ? INVALID_BANK_ACCOUNT_NUMBER_MESSAGE
        : field === 'loanType'
          ? INVALID_LOAN_TYPE_MESSAGE
        : LETTERS_ONLY_FIELDS.has(field)
        ? NAME_ERROR_FIELDS.has(field)
          ? INVALID_NAME_MESSAGE
          : 'Use letters and spaces only.'
        : field === 'grossIncome' && /^0\d/.test(String(value))
          ? 'Gross Income cannot start with 0.'
          : MONEY_FIELDS.has(field)
            ? 'Enter a non-negative amount using digits and at most one decimal point.'
            : 'Use digits only.';
    }

    setValidationErrors((previous) => {
      const errors = { ...(previous[currentStep] || {}) };
      if (liveError) errors[errorKey] = liveError;
      else delete errors[errorKey];
      return { ...previous, [currentStep]: errors };
    });
    setSaveError('');
    setSubmissionSuccess(false);
  };

  const updateFile = (field, file) => {
    if (file) {
      const fileError = getFileError(file);

      if (fileError) {
        setValidationErrors((previous) => ({
          ...previous,
          [currentStep]: {
            ...(previous[currentStep] || {}),
            [field]: fileError
          }
        }));
        return;
      }
    }

    updateField(field, file);
  };

  const updateDocumentFile = (index, file) => {
    if (file) {
      const fileError = getFileError(file);

      if (fileError) {
        setValidationErrors((previous) => ({
          ...previous,
          [currentStep]: {
            ...(previous[currentStep] || {}),
            [`documents.${index}.file`]: fileError
          }
        }));
        return;
      }
    }

    updateArrayItem('documents', index, 'file', file);
  };

  const isLastStep = currentStep === wizardSteps.length - 1;
  const currentStepErrors = validationErrors[currentStep] || {};
  const previousEmploymentAddAllowed = form.previousEmployment.length === 0
    || isPreviousEmploymentRowComplete(form.previousEmployment[form.previousEmployment.length - 1]);

  const validateCurrentStep = () => {
    const errors = validateStep(currentStep, form, lookupTypes);

    setValidationErrors((previous) => ({
      ...previous,
      [currentStep]: errors
    }));

    return Object.keys(errors).length === 0;
  };

  const navigateToStep = (targetStep) => {
    setSaveError('');

    const firstStepToValidate = targetStep < currentStep ? targetStep : currentStep;
    for (let stepIndex = firstStepToValidate; stepIndex <= targetStep; stepIndex += 1) {
      const errors = validateStep(stepIndex, form, lookupTypes);
      setValidationErrors((previous) => ({
        ...previous,
        [stepIndex]: errors
      }));

      if (Object.keys(errors).length > 0) {
        setCurrentStep(stepIndex);
        return;
      }
    }

    setCurrentStep(targetStep);
  };

  const goNext = async () => {
    if (!validateCurrentStep()) {
      return;
    }

    if (isLastStep) {
      const allErrors = wizardSteps.map((_, index) =>
        validateStep(index, form, lookupTypes)
      );
      const firstInvalidStep = allErrors.findIndex(
        (errors) => Object.keys(errors).length > 0
      );

      if (firstInvalidStep !== -1) {
        setSaveError('Please correct the highlighted fields before submitting.');
        setValidationErrors((previous) => ({
          ...previous,
          [firstInvalidStep]: allErrors[firstInvalidStep]
        }));
        setCurrentStep(firstInvalidStep);
        return;
      }
    }

    const formToSave = {
      ...form,
      fatherName: [form.fatherFirstName, form.fatherMiddleName, form.fatherLastName]
        .map((part) => String(part || '').trim())
        .filter(Boolean)
        .join(' '),
      motherName: [form.motherFirstName, form.motherMiddleName, form.motherLastName]
        .map((part) => String(part || '').trim())
        .filter(Boolean)
        .join(' ')
    };

    setIsSaving(true);
    setSaveError('');
    try {
      const apiFormToSave = mapCustomerLookupValues(formToSave, lookupTypes);
      let savedCustomerCode = customerId;
      if (savedCustomerCode) {
        await updateIndividualCustomer(savedCustomerCode, apiFormToSave, currentStep);
      } else {
        const response = await createIndividualCustomer(apiFormToSave, currentStep);
        const savedCustomer = getCustomerResponseData(response);
        savedCustomerCode = String(getCustomerCode(savedCustomer) || '');
        if (!savedCustomerCode) {
          throw new Error('The customer service did not return a customer code after saving.');
        }
        setCustomerId(savedCustomerCode);
      }

      if (isLastStep) {
        // Documents are not part of the JSON save: they go through the documents API one by one.
        // Each success is written back into the form at once, so a retry after a failure does not repeat it.
        for (const documentId of removedDocumentIds) {
          try {
            await deleteIndividualCustomerDocument(savedCustomerCode, documentId);
          } catch (error) {
            throw new Error(`A removed document could not be deleted. ${error instanceof Error ? error.message : ''}`.trim());
          }
          setRemovedDocumentIds((previous) => previous.filter((id) => id !== documentId));
        }

        for (const row of form.documents) {
          const isNew = !row.documentId && hasNewDocumentFile(row);
          if (!isNew && !isSavedDocumentChanged(row)) continue;
          const label = row.name || row.file?.name || 'document';
          const details = {
            documentTypeCode: row.name ? getLookupValueCode(lookupTypes, 'Document Name', row.name) : '',
            expiryDate: row.expiryDate,
            remarks: row.remarks ?? '',
          };
          let saved;
          try {
            if (isNew) {
              saved = await uploadIndividualCustomerDocument(savedCustomerCode, { ...details, file: row.file });
            } else {
              // The backend only changes a saved document by replacing its file, so re-send
              // the stored file when only the name, expiry date or remarks changed.
              const file = hasNewDocumentFile(row)
                ? row.file
                : await getIndividualCustomerDocumentFile(savedCustomerCode, row.documentId, row.file?.name);
              saved = await replaceIndividualCustomerDocument(savedCustomerCode, row.documentId, { ...details, file });
            }
          } catch (error) {
            throw new Error(`Document "${label}" could not be saved. ${error instanceof Error ? error.message : ''}`.trim());
          }

          const savedDocument = saved?.data ?? saved;
          const replacedIds = new Set((savedDocument?.replacedDocumentIds || []).map(String));
          setForm((previous) => ({
            ...previous,
            documents: previous.documents
              .map((item) => (item === row ? toSavedDocumentRow(savedDocument) : item))
              // The backend may retire other files of the same type; drop rows that no longer exist.
              .filter((item) => !item.documentId || !replacedIds.has(String(item.documentId))
                || String(item.documentId) === String(savedDocument?.id)),
          }));
        }

        if (onboardingStatus === 'DRAFT') {
          await submitIndividualCustomer(savedCustomerCode);
          setOnboardingStatus('COMPLETED');
        }
      }

      let cacheWarning = '';
      try {
        const records = readCustomerRecords();
        const existingCustomer = records.find(
          (record) => String(record.id) === String(savedCustomerCode),
        );
        const updatedCustomer = createCustomerRecord(formToSave, {
          ...(existingCustomer || {}),
          id: String(savedCustomerCode),
        });
        writeCustomerRecords([
          ...records.filter((record) => String(record.id) !== String(savedCustomerCode)),
          updatedCustomer,
        ]);
      } catch (error) {
        cacheWarning = error instanceof Error
          ? `Customer was saved to the API, but the local profile cache could not be updated: ${error.message}`
          : 'Customer was saved to the API, but the local profile cache could not be updated.';
      }

      setSaveError(cacheWarning);
      if (isLastStep) {
        setSubmissionSuccess(true);
        if (!isEditMode) setIsEditMode(true);
      } else {
        setCurrentStep((previous) => previous + 1);
      }
    } catch (error) {
      const apiValidationErrors = error instanceof Error && error.validationErrors
        ? error.validationErrors
        : {};
      const currentStepApiErrors = Object.fromEntries(
        Object.entries(apiValidationErrors)
          .map(([field, message]) => [field.split('.').pop(), message])
      );
      if (Object.keys(currentStepApiErrors).length > 0) {
        setValidationErrors((previous) => ({
          ...previous,
          [currentStep]: {
            ...(previous[currentStep] || {}),
            ...currentStepApiErrors,
          },
        }));
      }
      setSaveError(error instanceof Error
        ? `Customer step could not be saved. ${error.message}`
        : 'Customer step could not be saved.');
      setSubmissionSuccess(false);
    } finally {
      setIsSaving(false);
    }
  };

  const goBack = () => {
    if (currentStep > 0) {
      setCurrentStep((previous) => previous - 1);
    }
  };

  // A newly chosen file is used as is; a saved document is fetched from the backend.
  const getDocumentRowFile = async (row, index) => {
    if (hasNewDocumentFile(row)) return row.file;
    if (!row.documentId || !customerId) return null;
    setOpeningDocumentIndex(index);
    try {
      return await getIndividualCustomerDocumentFile(customerId, row.documentId, row.file?.name);
    } catch (error) {
      setCustomerDocumentsError(error instanceof Error ? error.message : 'The document could not be opened.');
      return null;
    } finally {
      setOpeningDocumentIndex(null);
    }
  };

  const openDocument = async (row, index) => {
    const file = await getDocumentRowFile(row, index);
    if (!file) return;

    const fileUrl = URL.createObjectURL(file);
    setDocumentPreview({ file, url: fileUrl });
  };

  const downloadDocument = async (row, index) => {
    const file = await getDocumentRowFile(row, index);
    if (!file) return;

    const fileUrl = URL.createObjectURL(file);
    const link = document.createElement('a');

    link.href = fileUrl;
    link.download = file.name;

    document.body.appendChild(link);
    link.click();
    link.remove();

    window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
  };

  const removeDocument = (index) => {
    // Saved documents are deleted from the backend on Save and Finish.
    const savedDocumentId = form.documents[index]?.documentId;
    if (savedDocumentId) {
      setRemovedDocumentIds((previous) => [...previous, savedDocumentId]);
    }
    setForm((previous) => ({
      ...previous,
      documents: previous.documents.filter(
        (_, itemIndex) => itemIndex !== index
      )
    }));

    setValidationErrors((previous) => ({
      ...previous,
      [currentStep]: Object.fromEntries(
        Object.entries(previous[currentStep] || {}).filter(
          ([key]) => !key.startsWith('documents.')
        )
      )
    }));
  };

  const removeArrayItem = (collection, index) => {
    setForm((previous) => ({
      ...previous,
      [collection]: previous[collection].filter(
        (_, itemIndex) => itemIndex !== index
      )
    }));

    setValidationErrors((previous) => ({
      ...previous,
      [currentStep]: Object.fromEntries(
        Object.entries(previous[currentStep] || {}).filter(
          ([key]) => !key.startsWith(`${collection}.`)
        )
      )
    }));
  };

  // Rendered by both the loading screen and the main form, so View works on every step.
  const documentPreviewLayer = (
    <>
      <style>{`
          .document-saved-note{display:block;margin-top:4px;color:#08644f;font-size:11px}
          .customer-document-preview-backdrop{position:fixed;inset:0;z-index:1000;display:grid;place-items:center;padding:20px;background:rgba(16,35,39,.62)}
          .customer-document-preview{display:flex;width:min(900px,100%);height:min(760px,90vh);flex-direction:column;overflow:hidden;border-radius:12px;background:#fff;box-shadow:0 20px 60px #10232755}
          .customer-document-preview-header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-bottom:1px solid #e3ebeb}
          .customer-document-preview-header h2{margin:0;color:#23474c;font-size:15px;overflow-wrap:anywhere}
          .customer-document-preview-content{display:grid;flex:1;min-height:0;place-items:center;overflow:auto;padding:16px;background:#f5f8f8}
          .customer-document-preview-content img{display:block;max-width:100%;max-height:100%;object-fit:contain}
          .customer-document-preview-content iframe{width:100%;height:100%;border:0;background:#fff}
          .customer-document-preview-footer{display:flex;justify-content:flex-end;padding:10px 16px;border-top:1px solid #e3ebeb}
      `}</style>
      {documentPreview && (
        <div
          className="customer-document-preview-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDocumentPreview(null);
          }}
        >
          <section className="customer-document-preview" role="dialog" aria-modal="true" aria-label={`Preview ${documentPreview.file.name}`}>
            <header className="customer-document-preview-header">
              <h2>{documentPreview.file.name}</h2>
              <button className="icon-button" type="button" onClick={() => setDocumentPreview(null)} aria-label="Close document preview">
                <X size={18} />
              </button>
            </header>
            <div className="customer-document-preview-content">
              {documentPreview.file.type.startsWith('image/') ? (
                <img src={documentPreview.url} alt={documentPreview.file.name} />
              ) : documentPreview.file.type === 'application/pdf' || documentPreview.file.name.toLowerCase().endsWith('.pdf') ? (
                <iframe src={documentPreview.url} title={`Preview ${documentPreview.file.name}`} />
              ) : (
                <p>Preview is not available for this file type. Use Download to view the document.</p>
              )}
            </div>
            <footer className="customer-document-preview-footer">
              <button type="button" className="secondary-button" onClick={() => setDocumentPreview(null)}>Back to documents</button>
            </footer>
          </section>
        </div>
      )}
    </>
  );

  if (!isInitialized || loadError) {
    return (
      <AppShell title={isViewMode ? 'View Individual Customer' : isEditMode ? 'Edit Individual Customer' : 'Individual Customer Onboarding'}>
        <div className="loan-application-shell">
          <Link href="/customer_management" className="loan-back-button" style={{ textDecoration: 'none' }}>
            <ArrowLeft size={16} />
            Back
          </Link>
          <div className="loan-application-card customer-onboarding-state">
            {loadError ? (
              <>
                <h2>Unable to load customer</h2>
                <p role="alert">{loadError}</p>
              </>
            ) : <p>Loading customer details...</p>}
          </div>
        </div>
        <style>{`
          .customer-required-mark{color:#c62828;font-style:normal;font-weight:700}
          .customer-onboarding-notice{position:fixed;top:18px;right:18px;z-index:1100;display:grid;gap:4px;width:min(420px,calc(100vw - 36px));padding:14px 16px;border:1px solid;border-radius:10px;box-shadow:0 12px 30px #173f4926;font-size:13px}
          .customer-onboarding-notice-success{border-color:#c9e6d6;background:#f1fbf5;color:#25613d}
          .customer-onboarding-notice-error{border-color:#efcaca;background:#fff5f5;color:#8f2d2d}
          .customer-onboarding-notice span{font-size:12px}
        `}</style>
        {documentPreviewLayer}
      </AppShell>
    );
  }

  const hasSavedTaxReturnAmounts = isEditMode && form.taxReturns.some((row) =>
    String(row.grossIncome ?? '').trim() !== '' || String(row.tdsPaid ?? '').trim() !== ''
  );
  const isIncomeTaxFiler = String(form.incomeTaxFilerStatus ?? '').trim().toLowerCase() === 'filer';

  return (
    <AppShell title={isEditMode ? 'Edit Individual Customer' : 'Individual Customer Onboarding'}>
      <style>{`
        .customer-required-mark{color:#c62828!important;font-style:normal;font-weight:700}
        .lead-calendar-picker.customer-onboarding-date-picker .lead-date-picker-trigger{height:40px;min-height:40px;padding:0 10px;border:1px solid #d7e2e5;border-radius:8px;background:#f7fafb;color:#1b3541;font-family:"DM Sans",sans-serif;font-size:12.5px;font-weight:400;transition:border-color .15s ease,box-shadow .15s ease}
        .lead-calendar-picker.customer-onboarding-date-picker .lead-date-picker-trigger:focus{outline:none;border-color:var(--teal);box-shadow:0 0 0 3px rgba(23,126,122,.1)}
        .lead-calendar-picker.customer-onboarding-date-picker .lead-date-picker-trigger .dob-picker-placeholder{color:#8b9ca3}
        .customer-onboarding-notice{position:fixed;top:18px;right:18px;z-index:1100;display:grid;gap:4px;width:min(420px,calc(100vw - 36px));padding:14px 16px;border:1px solid;border-radius:10px;box-shadow:0 12px 30px #173f4926;font-size:13px}
        .customer-onboarding-notice-success{border-color:#c9e6d6;background:#f1fbf5;color:#25613d}
        .customer-onboarding-notice-error{border-color:#efcaca;background:#fff5f5;color:#8f2d2d}
        .customer-onboarding-notice span{font-size:12px}
        .customer-onboarding-save-error{position:static;top:auto;right:auto;z-index:auto;width:min(420px,100%);margin:12px 0 0 auto;box-shadow:none}
        .customer-lead-id-control{position:relative;display:grid;grid-template-columns:minmax(0,1fr) 40px;gap:8px;align-items:center}
        .customer-onboarding-shell .loan-field .customer-lead-id-control input{box-sizing:border-box;flex:1;min-width:0;height:38px!important;min-height:38px!important;padding:0 38px 0 10px;border:1px solid #c6dacf;border-radius:8px;background:#fff;color:#263f42;font:inherit}
        .customer-onboarding-shell .loan-field .customer-lead-id-control input.customer-lead-id-picker-input{cursor:pointer}
        .customer-onboarding-shell .loan-field .customer-lead-search-button{display:grid!important;box-sizing:border-box;width:40px!important;height:38px!important;min-height:38px!important;flex:none;place-items:center;padding:0!important;border:1px solid #08644f;border-radius:8px;background:#08644f;color:#fff;cursor:pointer}
        .customer-onboarding-shell .loan-field .customer-lead-search-button:hover{background:#075a47;border-color:#075a47}
        .customer-onboarding-shell .loan-field .customer-lead-clear-button{position:absolute;top:50%;right:50px;z-index:1;display:grid!important;box-sizing:border-box;width:24px!important;height:24px!important;min-height:24px!important;transform:translateY(-50%);place-items:center;padding:0!important;border:0;border-radius:5px;background:transparent;color:#637a73;cursor:pointer}
        .customer-lead-clear-button:hover{border-color:#e1b9b9!important;background:#fff6f6!important;color:#a34242!important}
        .customer-lead-picker-backdrop{position:fixed;inset:0;z-index:1200;display:grid;place-items:center;padding:20px;background:rgba(16,35,39,.62)}
        .customer-lead-picker{width:min(760px,100%);max-height:80vh;overflow:hidden;border:1px solid #dce7e7;border-radius:10px;background:#fff;box-shadow:0 20px 60px #10232755}
        .customer-lead-picker-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 20px;border-bottom:1px solid #e3ebeb;background:#f8fbfa}
        .customer-lead-picker-head h2{margin:0;color:#23474c;font-size:20px}
        .customer-lead-picker-head p{margin:4px 0 0;color:#73888a;font-size:13px}
        .customer-lead-picker-body{padding:16px 20px 20px}
        .customer-lead-picker-search{display:flex;align-items:center;gap:10px;height:44px;margin-bottom:12px;padding:0 12px;border:1px solid #bfd0d1;border-radius:7px;color:#718589}
        .customer-lead-picker-search input{width:100%;border:0;outline:0;color:#263f42;font:inherit;font-size:14px}
        .customer-lead-picker-results{max-height:min(45vh,300px);overflow:auto;border:1px solid #dce6e6;border-radius:7px}
        .customer-lead-picker-table{width:100%;border-collapse:collapse;text-align:left;color:#40585c}
        .customer-lead-picker-table th{padding:11px 12px;background:#f4f8f7;color:#657b7e;font-size:11px;letter-spacing:.06em;text-transform:uppercase}
        .customer-lead-picker-table td{padding:11px 12px;border-top:1px solid #e7eded;font-size:13px}
        .customer-lead-picker-table tr:hover td{background:#f8fbfa}
        .customer-lead-picker-id{font-weight:700;color:#23474c}
        .customer-lead-picker-select{padding:6px 12px;border:1px solid #c8d9d7;border-radius:6px;background:#fff;color:#117a70;font:inherit;font-weight:700;cursor:pointer}
        .customer-lead-picker-empty{padding:20px!important;text-align:center;color:#788b8d}
        .customer-onboarding-shell.customer-lead-prefilled .loan-field[data-filled="true"] input,
        .customer-onboarding-shell.customer-lead-prefilled .loan-field[data-filled="true"] select,
        .customer-onboarding-shell.customer-lead-prefilled .loan-field[data-filled="true"] textarea{background-color:#eef8f1!important;border-color:#a9d2b8!important;box-shadow:none!important}
        .customer-onboarding-shell.customer-lead-prefilled .loan-field[data-filled="true"] input:focus,
        .customer-onboarding-shell.customer-lead-prefilled .loan-field[data-filled="true"] select:focus,
        .customer-onboarding-shell.customer-lead-prefilled .loan-field[data-filled="true"] textarea:focus{background-color:#e8f5ec!important;border-color:#368262!important}
        .customer-onboarding-shell.customer-edit-mode .loan-field[data-filled="true"]:not([data-edited="true"]) input,
        .customer-onboarding-shell.customer-edit-mode .loan-field[data-filled="true"]:not([data-edited="true"]) select,
        .customer-onboarding-shell.customer-edit-mode .loan-field[data-filled="true"]:not([data-edited="true"]) textarea,
        .customer-onboarding-shell.customer-edit-mode input[data-filled="true"]:not([data-edited="true"]),
        .customer-onboarding-shell.customer-edit-mode select[data-filled="true"]:not([data-edited="true"]),
        .customer-onboarding-shell.customer-edit-mode textarea[data-filled="true"]:not([data-edited="true"]),
        .customer-onboarding-shell.customer-edit-mode .loan-field[data-filled="true"]:not([data-edited="true"]) .lead-date-picker-trigger,
        .customer-onboarding-shell.customer-edit-mode .customer-onboarding-date-picker.customer-edit-filled:not(.customer-edit-dirty) .lead-date-picker-trigger{background-color:#E7F5EC!important;border-color:#a9d2b8!important;box-shadow:none!important}
        .customer-onboarding-shell.customer-edit-mode .loan-field[data-edited="true"] input,
        .customer-onboarding-shell.customer-edit-mode .loan-field[data-edited="true"] select,
        .customer-onboarding-shell.customer-edit-mode .loan-field[data-edited="true"] textarea,
        .customer-onboarding-shell.customer-edit-mode input[data-edited="true"],
        .customer-onboarding-shell.customer-edit-mode select[data-edited="true"],
        .customer-onboarding-shell.customer-edit-mode textarea[data-edited="true"],
        .customer-onboarding-shell.customer-edit-mode .loan-field[data-edited="true"] .lead-date-picker-trigger,
        .customer-onboarding-shell.customer-edit-mode .customer-onboarding-date-picker.customer-edit-dirty .lead-date-picker-trigger{background-color:#fff!important;border-color:#c6dacf!important;box-shadow:none!important}
        .customer-onboarding-shell.customer-edit-mode input:disabled{cursor:not-allowed;opacity:1;color:#263f42}
        @media(max-width:640px){.customer-lead-picker-head,.customer-lead-picker-body{padding:14px}.customer-lead-picker-head h2{font-size:18px}.customer-lead-picker-table th,.customer-lead-picker-table td{padding:9px 7px;font-size:11px}}
        /* Keep onboarding on the same pale blue banking canvas as Deposit Loan. */
        .los-page-wrap:has(.customer-onboarding-shell){width:100%;max-width:none;padding:12px 12px 24px;background:#edf5f9}
        .customer-onboarding-shell{max-width:none!important;padding:10px 8px 22px!important;color:#183b5d}
        .customer-onboarding-shell .loan-onboarding-heading{margin:0 0 12px!important;gap:12px}
        .customer-onboarding-shell .loan-onboarding-heading h1{margin:0!important;color:#183c60!important;font:700 20px "DM Sans",sans-serif!important;letter-spacing:0}
        .customer-onboarding-shell .loan-back-button{border-radius:3px!important;background:#346c96!important;border-color:#346c96!important;box-shadow:none!important}
        .customer-onboarding-shell .loan-application-card{padding:16px 20px!important;border:1px solid #a9bfd0!important;border-radius:3px!important;background:#edf5f9!important;box-shadow:none!important}
        .customer-onboarding-shell .customer-onboarding-stepper{border-color:#a9bfd0!important;border-radius:3px 3px 0 0!important;background:#f8fafc!important}
        .customer-onboarding-shell .customer-onboarding-step{border-right:1px solid #c6d5e0!important;border-radius:0!important;color:#183b5d!important}
        .customer-onboarding-shell .customer-onboarding-step.active{background:#d7e8f5!important;color:#183b5d!important;box-shadow:inset 0 -3px #346c96!important}
        .customer-onboarding-shell .loan-form-section{border-color:#a9bfd0!important;border-radius:0 0 3px 3px!important;background:#edf5f9!important}
        .customer-onboarding-shell .loan-field input,.customer-onboarding-shell .loan-field select,.customer-onboarding-shell .loan-field textarea,.customer-onboarding-shell .customer-lead-id-control input{border-color:#a9bfd0!important;border-radius:3px!important;background:#f7fafc!important;color:#183b5d!important}
        .customer-onboarding-shell .loan-form-actions button{border-radius:3px!important}
        .customer-onboarding-shell.customer-view-mode .loan-form-section{pointer-events:none}
        .customer-onboarding-shell.customer-view-mode .loan-form-section input,
        .customer-onboarding-shell.customer-view-mode .loan-form-section select,
        .customer-onboarding-shell.customer-view-mode .loan-form-section textarea,
        .customer-onboarding-shell.customer-view-mode .loan-form-section button,
        .customer-onboarding-shell.customer-view-mode .loan-form-section a{cursor:default}
        .customer-onboarding-shell.customer-view-mode .loan-form-actions{display:none}
        @media(max-width:700px){.customer-onboarding-shell .loan-application-card{padding:12px!important}.customer-onboarding-shell .loan-onboarding-heading{align-items:flex-start!important;flex-wrap:wrap}}
      `}</style>
      <div
        className={`loan-application-shell customer-onboarding-shell ${leadPrefilled ? 'customer-lead-prefilled' : ''} ${isEditMode ? 'customer-edit-mode' : ''} ${isViewMode ? 'customer-view-mode' : ''}`}
        onChangeCapture={(event) => {
          event.target.dataset.edited = 'true';
        }}
      >
        <div className="customer-cbs-titlebar">
          <h1>{isViewMode ? 'View Individual Customer' : isEditMode ? 'Edit Individual Customer' : 'Individual Customer Onboarding'}</h1>
          <Link
            href="/customer_management"
            className="customer-onboarding-step-back"
            aria-label="Back to customer management"
            title="Back to customer management"
          >
            <ArrowLeft size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="loan-application-card">
          <nav className="loan-stepper customer-onboarding-stepper" aria-label="Customer onboarding steps">
            {wizardSteps.map((step, index) => {
              const Icon = step.icon;
              const isActive = index === currentStep;
              const isDone = index < currentStep;
              const isComplete = Object.keys(validateStep(index, form, lookupTypes)).length === 0;

              return (
                <button
                  key={step.id}
                  type="button"
                  className={`loan-step customer-onboarding-step ${isActive ? 'active' : ''} ${isDone ? 'done' : ''} ${isComplete ? 'complete' : ''
                    }`}
                  onClick={() => navigateToStep(index)}
                  disabled={isSaving}
                  aria-current={isActive ? 'step' : undefined}
                  aria-label={`Step ${index + 1}: ${step.label}${isComplete ? ', completed' : ''}`}
                >
                  <span className="loan-step-bubble">
                    <Icon size={14} aria-hidden="true" />
                  </span>
                  <span className="loan-step-text">{step.label}</span>
                </button>
              );
            })}
          </nav>

          {submissionSuccess && (
            <div className="customer-onboarding-notice customer-onboarding-notice-success" role="status">
              <strong>✓ Customer onboarding saved successfully.</strong>
              <span>Customer ID: {customerId}</span>
            </div>
          )}
          {lookupError && (
            <div
              role="alert"
              style={{
                margin: '12px 0',
                padding: '10px 12px',
                border: '1px solid #efcaca',
                borderRadius: '8px',
                background: '#fff5f5',
                color: '#8f2d2d',
                fontSize: '13px',
              }}
            >
              {lookupError}
            </div>
          )}
          {/* Step 1: Personal Details */}
          {currentStep === 0 && (
            <div className="loan-form-section customer-personal-section">
              <div className="field-grid three-col customer-band-top">
                <Field label="Lead ID *" value={form.leadId} onChange={(value) => updateField('leadId', value)} error={currentStepErrors.leadId}>
                  <div className="customer-lead-id-control">
                    <input
                      id="field-lead-id"
                      type="text"
                      value={form.leadId ?? ''}
                      onChange={(event) => updateField('leadId', event.target.value)}
                      onClick={!isEditMode ? openLeadPicker : undefined}
                      placeholder={!isEditMode ? 'Search lead ID' : undefined}
                      aria-label="Lead ID"
                      aria-haspopup={!isEditMode ? 'dialog' : undefined}
                      className={!isEditMode ? 'customer-lead-id-picker-input' : undefined}
                      readOnly={isEditMode}
                    />
                    {!isEditMode && <button type="button" className="customer-lead-search-button" onClick={openLeadPicker} aria-label="Search leads"><Search size={21} /></button>}
                    {leadPrefilled && form.leadId && <button type="button" className="customer-lead-clear-button" onClick={clearLeadForm} aria-label="Clear lead and onboarding form" title="Clear form"><X size={18} /></button>}
                  </div>
                </Field>



                <Field
                  label="PAN Card *"
                  value={form.panCard}
                  readOnly
                  maxLength={10}
                  error={currentStepErrors.panCard}
                />
                {leadPrefilled ? (
                  <Field
                    label="Branch"
                    value={form.branch}
                    readOnly
                  />
                ) : (
                  <SelectField
                    label="Branch"
                    value={form.branchId}
                    onChange={(value) => updateField('branchId', value)}
                    options={bankBranches
                      .filter((branch) =>
                        branch.id !== undefined
                        && branch.id !== null
                        && typeof branch.branchName === 'string'
                        && branch.branchName.trim(),
                      )
                      .map((branch) => ({
                        value: String(branch.id),
                        label: branch.branchName,
                      }))}
                    placeholder={branchesLoading ? 'Loading branches...' : 'Select branch'}
                    error={branchLoadError || currentStepErrors.branch}
                    disabled={branchesLoading || Boolean(branchLoadError)}
                  />
                )}
              </div>

              <hr className="customer-section-divider" />

              <div className="field-grid name-four-col customer-title-row">
                {leadPrefilled ? (
                  <Field label="Title *" value={leadTitleDisplay || form.title} readOnly error={currentStepErrors.title} />
                ) : (
                  <SelectField
                    label="Title *"
                    value={form.title}
                    onChange={(value) => updateField('title', value)}
                    options={getLookupOptions(lookupTypes, 'Title')}
                    placeholder={getLookupPlaceholder(lookupTypes, 'Title')}
                    error={currentStepErrors.title}
                    disabled={isEditMode}
                  />
                )}
                <Field
                  label="First Name *"
                  value={form.fullName}
                  onChange={(value) => updateField('fullName', value)}
                  maxLength={NAME_MAX_LENGTH}
                  error={currentStepErrors.fullName}
                />

                <Field
                  label="Middle Name"
                  value={form.middleName}
                  onChange={(value) => updateField('middleName', value)}
                  maxLength={NAME_MAX_LENGTH}
                  error={currentStepErrors.middleName}
                />

                <Field
                  label="Last Name *"
                  value={form.lastName}
                  onChange={(value) => updateField('lastName', value)}
                  maxLength={NAME_MAX_LENGTH}
                  error={currentStepErrors.lastName}
                />

              </div>

              <div className="field-grid customer-dob-age-row">
                <Field
                  label="Date of Birth *"
                  className="personal-dob-field"
                  value={form.dob}
                  onChange={(value) => updateField('dob', value)}
                  error={currentStepErrors.dob}
                  children={(
                    <LeadDatePicker
                      id="field-date-of-birth"
                      name="dob"
                      label="Date of Birth"
                      value={form.dob}
                      onChange={(value) => updateField('dob', value)}
                      min={getDobMinimumDate()}
                      max={getTodayInputDate()}
                      calendarStartDate={getTodayInputDate()}
                      className="customer-onboarding-date-picker"
                      invalid={Boolean(currentStepErrors.dob)}
                      emptyLabel=""
                      required
                    />
                  )}
                />
                <Field
                  label="Age"
                  value={form.age}
                  onChange={() => { }}
                  readOnly
                />
              </div>

              <hr className="customer-section-divider" />

              <div className="field-grid name-four-col customer-title-row">
                <SelectField
                  label="Title *"
                  value={form.fatherTitle}
                  onChange={(value) => updateField('fatherTitle', value)}
                  options={getLookupOptions(lookupTypes, 'Title')}
                  placeholder={getLookupPlaceholder(lookupTypes, 'Title')}
                  error={currentStepErrors.fatherTitle}
                />
                <Field
                  label="Father / Husband First Name *"
                  value={form.fatherFirstName}
                  onChange={(value) => updateField('fatherFirstName', value)}
                  maxLength={NAME_MAX_LENGTH}
                  error={currentStepErrors.fatherFirstName}
                />
                <Field
                  label="Father / Husband Middle Name"
                  value={form.fatherMiddleName}
                  onChange={(value) => updateField('fatherMiddleName', value)}
                  maxLength={NAME_MAX_LENGTH}
                  error={currentStepErrors.fatherMiddleName}
                />
                <Field
                  label="Father / Husband Last Name *"
                  value={form.fatherLastName}
                  onChange={(value) => updateField('fatherLastName', value)}
                  maxLength={NAME_MAX_LENGTH}
                  error={currentStepErrors.fatherLastName}
                />
              </div>

              <div className="field-grid name-four-col customer-title-row">
                <SelectField
                  label="Title *"
                  value={form.motherTitle}
                  onChange={(value) => updateField('motherTitle', value)}
                  options={getLookupOptions(lookupTypes, 'Title')}
                  placeholder={getLookupPlaceholder(lookupTypes, 'Title')}
                  error={currentStepErrors.motherTitle}
                />
                <Field
                  label="Mother First Name *"
                  value={form.motherFirstName}
                  onChange={(value) => updateField('motherFirstName', value)}
                  maxLength={NAME_MAX_LENGTH}
                  error={currentStepErrors.motherFirstName}
                />
                <Field
                  label="Mother Middle Name"
                  value={form.motherMiddleName}
                  onChange={(value) => updateField('motherMiddleName', value)}
                  maxLength={NAME_MAX_LENGTH}
                  error={currentStepErrors.motherMiddleName}
                />
                <Field
                  label="Mother Last Name *"
                  value={form.motherLastName}
                  onChange={(value) => updateField('motherLastName', value)}
                  maxLength={NAME_MAX_LENGTH}
                  error={currentStepErrors.motherLastName}
                />
              </div>

              {isSpouseFieldVisible(form) && (
                <div className="field-grid name-four-col customer-title-row">
                  <SelectField
                    label="Title *"
                    value={form.spouseTitle}
                    onChange={(value) => updateField('spouseTitle', value)}
                    options={getLookupOptions(lookupTypes, 'Title')}
                    placeholder={getLookupPlaceholder(lookupTypes, 'Title')}
                    error={currentStepErrors.spouseTitle}
                  />
                  <Field
                    label="Spouse First Name *"
                    value={form.spouseFirstName}
                    onChange={(value) => updateField('spouseFirstName', value)}
                    maxLength={NAME_MAX_LENGTH}
                    error={currentStepErrors.spouseFirstName}
                  />
                  <Field
                    label="Spouse Middle Name"
                    value={form.spouseMiddleName}
                    onChange={(value) => updateField('spouseMiddleName', value)}
                    maxLength={NAME_MAX_LENGTH}
                    error={currentStepErrors.spouseMiddleName}
                  />
                  <Field
                    label="Spouse Last Name *"
                    value={form.spouseLastName}
                    onChange={(value) => updateField('spouseLastName', value)}
                    maxLength={NAME_MAX_LENGTH}
                    error={currentStepErrors.spouseLastName}
                  />
                </div>
              )}

              <hr className="customer-section-divider" />

              <div className="field-grid name-four-col customer-identity-row">
                <Field
                  label="Customer *"
                  value={form.customerType}
                  readOnly
                />

                <Field
                  label="Email ID *"
                  type="email"
                  value={form.email}
                  onChange={(value) => updateField('email', value)}
                  error={currentStepErrors.email}
                />

                <SelectField
                  label="KYC Status *"
                  value={form.kycStatus}
                  onChange={(value) => updateField('kycStatus', value)}
                  options={getLookupOptions(lookupTypes, 'KYC Status')}
                  placeholder={getLookupPlaceholder(lookupTypes, 'KYC Status')}
                  error={currentStepErrors.kycStatus}
                />

                <Field
                  label="CKYC *"
                  value={form.kycRegn}
                  onChange={(value) => updateField('kycRegn', value)}
                  disabled={isEditMode}
                  inputMode="numeric"
                  maxLength={14}
                  error={currentStepErrors.kycRegn}
                />
              </div>

              <div className="field-grid name-four-col customer-identity-row">
                <Field
                  label="Gender *"
                  value={form.gender}
                  readOnly
                />

                <Field
                  label="Aadhaar Card *"
                  value={form.aadhaarNumber}
                  readOnly
                  inputMode="numeric"
                  maxLength={12}
                  error={currentStepErrors.aadhaarNumber}
                />

                <Field
                  label="Mobile Number *"
                  value={form.mobileNo}
                  onChange={(value) =>
                    updateField(
                      'mobileNo',
                      value.replace(/\D/g, '').slice(0, 10)
                    )
                  }
                  inputMode="numeric"
                  maxLength={10}
                  error={currentStepErrors.mobileNo}
                />

                <Field
                  label="Alternate Contact Number"
                  value={form.alternateContact}
                  onChange={(value) =>
                    updateField(
                      'alternateContact',
                      value.replace(/\D/g, '').slice(0, 10)
                    )
                  }
                  inputMode="numeric"
                  maxLength={10}
                  error={currentStepErrors.alternateContact}
                />
              </div>

              <div className="field-grid name-four-col customer-identity-row">
                <Field
                  label="Marital Status *"
                  value={form.maritalStatus}
                  readOnly
                />
                <Field
                  label="Occupation"
                  value={form.occupation}
                  onChange={(value) => updateField('occupation', value)}
                  maxLength={NAME_MAX_LENGTH}
                  error={currentStepErrors.occupation}
                />
                <Field
                  label="Membership Number"
                  value={form.membershipNumber}
                  onChange={(value) => updateField('membershipNumber', value)}
                  maxLength={50}
                />
              </div>

            </div>
          )}

          {/* Step 2: Address Details */}
          {currentStep === 1 && (
            <div className="loan-form-section customer-address-section">
              <div className="field-grid three-col">
                <SelectField
                  label="Residential Status *"
                  value={form.residentialStatus}
                  onChange={(value) =>
                    updateField('residentialStatus', value)
                  }
                  options={getLookupOptions(lookupTypes, 'Residential Status')}
                  placeholder={getLookupPlaceholder(lookupTypes, 'Residential Status')}
                  error={currentStepErrors.residentialStatus}
                />

                <SelectField
                  label="Residential Type *"
                  value={form.residentialType}
                  onChange={(value) =>
                    updateField('residentialType', value)
                  }
                  options={getLookupOptions(lookupTypes, 'Residential Type')}
                  placeholder={getLookupPlaceholder(lookupTypes, 'Residential Type')}
                  error={currentStepErrors.residentialType}
                />

                <Field
                  label="Flat / Building Name *"
                  value={form.flatBuildingName}
                  onChange={(value) =>
                    updateField('flatBuildingName', value)
                  }
                  maxLength={61}
                  error={currentStepErrors.flatBuildingName}
                />

                <Field
                  label="Street / Road *"
                  value={form.streetRoad}
                  onChange={(value) => updateField('streetRoad', value)}
                  maxLength={61}
                  error={currentStepErrors.streetRoad}
                />

                <Field
                  label="Landmark"
                  value={form.landMark}
                  onChange={(value) => updateField('landMark', value)}
                  maxLength={61}
                  error={currentStepErrors.landMark}
                />

                <Field
                  label="City *"
                  value={form.city}
                  onChange={(value) => updateField('city', value)}
                  maxLength={61}
                  error={currentStepErrors.city}
                />

                <SelectField
                  label="State *"
                  value={form.state}
                  onChange={(value) => updateField('state', value)}
                  options={getLookupOptions(lookupTypes, 'State')}
                  placeholder={getLookupPlaceholder(lookupTypes, 'State')}
                  error={currentStepErrors.state}
                />

                <Field
                  label="PIN Code *"
                  value={form.pinCode}
                  onChange={(value) =>
                    updateField(
                      'pinCode',
                      value.replace(/\D/g, '').slice(0, 6)
                    )
                  }
                  inputMode="numeric"
                  maxLength={6}
                  error={currentStepErrors.pinCode}
                />
              </div>
            </div>
          )}

          {/* Step 3: Employment Information */}
          {currentStep === 2 && (
            <div className="loan-form-section">
              <div className="field-grid three-col">
                <SelectField
                  label="Employment Type *"
                  value={form.employmentType}
                  onChange={(value) => updateField('employmentType', value)}
                  options={getLookupOptions(lookupTypes, 'Employment Type')}
                  placeholder={getLookupPlaceholder(lookupTypes, 'Employment Type')}
                  error={currentStepErrors.employmentType}
                />

                <SelectField
                  label="Employer Type"
                  value={form.employerType}
                  onChange={(value) => updateField('employerType', value)}
                  options={getLookupOptions(lookupTypes, 'Employer Type')}
                  placeholder={getLookupPlaceholder(lookupTypes, 'Employer Type')}
                />

                <Field
                  label="Qualification *"
                  value={form.qualification}
                  onChange={(value) => updateField('qualification', value)}
                  maxLength={NAME_MAX_LENGTH}
                  error={currentStepErrors.qualification}
                />

                <Field
                  label={`${form.employmentType === 'Self Employed' ? 'Nature of Business / Profession' : 'Designation'} *`}
                  value={form.designation}
                  onChange={(value) => updateField('designation', value)}
                  maxLength={NAME_MAX_LENGTH}
                  error={currentStepErrors.designation}
                />

                <Field
                  label={form.employmentType === 'Self Employed' ? 'Business Email ID' : 'Employee Email ID'}
                  type="email"
                  value={form.empEmailId}
                  onChange={(value) => updateField('empEmailId', value)}
                  error={currentStepErrors.empEmailId}
                />

                <Field
                  label={`${form.employmentType === 'Self Employed' ? 'Business Start Date' : 'Date of Joining'} *`}
                  type="date"
                  datePickerName="date-of-joining"
                  value={form.dateOfJoining}
                  onChange={(value) => updateField('dateOfJoining', value)}
                  error={currentStepErrors.dateOfJoining}
                  max={new Date().toISOString().slice(0, 10)}
                />

                <Field
                  label={`${form.employmentType === 'Self Employed' ? 'Business / Trade Name' : 'Employer Name'} *`}
                  value={form.employerName}
                  onChange={(value) => updateField('employerName', value)}
                  maxLength={NAME_MAX_LENGTH}
                  error={currentStepErrors.employerName}
                />

                <Field
                  label="No. of Years of Service"
                  type="number"
                  min="0"
                  step="0.1"
                  value={form.yearsOfService}
                  onChange={(value) => updateField('yearsOfService', value)}
                  inputMode="decimal"
                />

                {form.employmentType !== 'Self Employed' && (
                  <Field
                    label="Date of Retirement"
                    type="date"
                    datePickerName="date-of-retirement"
                    value={form.dateOfRetirement}
                    onChange={(value) => updateField('dateOfRetirement', value)}
                    error={currentStepErrors.dateOfRetirement}
                    min={form.dateOfJoining || undefined}
                  />
                )}

                <SelectField
                  label="Listed Status"
                  value={form.listedStatus}
                  onChange={(value) => updateField('listedStatus', value)}
                  options={getLookupOptions(lookupTypes, 'Listed Status')}
                  placeholder={getLookupPlaceholder(lookupTypes, 'Listed Status')}
                />

                {form.employmentType === 'Self Employed' && (
                  <Field
                    label="Business Location *"
                    value={form.location}
                    onChange={(value) => updateField('location', value)}
                    maxLength={NAME_MAX_LENGTH}
                    error={currentStepErrors.location}
                  />
                )}

              </div>

              {form.employmentType !== 'Self Employed' && <div className="loan-data-table-wrap previous-employment-table-wrap">
                <h3>Previous Employment Details</h3>

                <div className="previous-employment-table-frame">
                  <table className="loan-data-table">
                  <thead>
                    <tr>
                      <th>Employment Type</th>
                      <th>Employer Name</th>
                      <th>Designation</th>
                      <th>Location</th>
                      <th>Date of Joining</th>
                      <th>Date of Relieving</th>
                      <th>Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {form.previousEmployment.map((record, index) => {
                      const errorKey = (field) =>
                        currentStepErrors[
                        `previousEmployment.${index}.${field}`
                        ];

                      return (
                        <tr key={`employment-${index}`}>
                          <td>
                            <TableInput
                              label="Employment Type"
                              value={record.employmentType}
                              onChange={(value) =>
                                updateArrayItem(
                                  'previousEmployment',
                                  index,
                                  'employmentType',
                                  value
                                )
                              }
                              error={errorKey('employmentType')}
                            />
                          </td>

                          <td>
                            <TableInput
                              label="Employer Name"
                              value={record.employerName}
                              onChange={(value) =>
                                updateArrayItem(
                                  'previousEmployment',
                                  index,
                                  'employerName',
                                  value
                                )
                              }
                              error={errorKey('employerName')}
                            />
                          </td>

                          <td>
                            <TableInput
                              label="Designation"
                              value={record.designation}
                              onChange={(value) =>
                                updateArrayItem(
                                  'previousEmployment',
                                  index,
                                  'designation',
                                  value
                                )
                              }
                              error={errorKey('designation')}
                            />
                          </td>

                          <td>
                            <TableInput
                              label="Location"
                              value={record.location}
                              onChange={(value) =>
                                updateArrayItem(
                                  'previousEmployment',
                                  index,
                                  'location',
                                  value
                                )
                              }
                              error={errorKey('location')}
                            />
                          </td>

                          <td>
                            <TableInput
                              label="Date of Joining"
                              type="date"
                              datePickerName={`previous-employment-${index}-date-of-joining`}
                              datePickerClassName="previous-employment-date-picker"
                              value={record.dateOfJoining}
                              onChange={(value) =>
                                updateArrayItem(
                                  'previousEmployment',
                                  index,
                                  'dateOfJoining',
                                  value
                                )
                              }
                              error={errorKey('dateOfJoining')}
                            />
                          </td>

                          <td>
                            <TableInput
                              label="Date of Relieving"
                              type="date"
                              datePickerName={`previous-employment-${index}-date-of-relieving`}
                              datePickerClassName="previous-employment-date-picker"
                              value={record.dateOfRelieving}
                              onChange={(value) =>
                                updateArrayItem(
                                  'previousEmployment',
                                  index,
                                  'dateOfRelieving',
                                  value
                                )
                              }
                              error={errorKey('dateOfRelieving')}
                            />
                          </td>

                          <td>
                            <button
                              type="button"
                              className="loan-inline-button danger"
                              aria-label="Delete employment record"
                              onClick={() =>
                                removeArrayItem('previousEmployment', index)
                              }
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}

                    {form.previousEmployment.length === 0 && (
                      <tr>
                        <td colSpan={7}>
                          No previous employment records added.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  </table>
                </div>

                <button
                  type="button"
                  className="loan-inline-button add-row-button previous-employment-add-button"
                  aria-label="Add Previous Employment"
                  disabled={!previousEmploymentAddAllowed}
                  onClick={() => {
                    const lastEmploymentRow = form.previousEmployment[form.previousEmployment.length - 1] || {};
                    if (!isPreviousEmploymentRowComplete(lastEmploymentRow)) {
                      const rowIndex = form.previousEmployment.length - 1;
                      const rowErrors = Object.fromEntries(
                        Object.entries(validateStep(currentStep, form, lookupTypes)).filter(([key]) =>
                          key.startsWith(`previousEmployment.${rowIndex}.`)
                        )
                      );
                      setValidationErrors((previous) => ({
                        ...previous,
                        [currentStep]: {
                          ...(previous[currentStep] || {}),
                          ...rowErrors
                        }
                      }));
                      return;
                    }
                    setForm((previous) => ({
                      ...previous,
                      previousEmployment: [
                        ...previous.previousEmployment,
                        createPreviousEmployment()
                      ]
                    }));
                  }}
                >
                  <Plus size={14} /> Add
                </button>
              </div>}
            </div>
          )}

          {/* Step 4: Income Details */}
          {currentStep === 3 && (
            <div className="loan-form-section">
              <div className="field-grid three-col">
                <Field
                  label="Annual Income / CTC *"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.annualIncome}
                  onChange={(value) => updateField('annualIncome', value)}
                  inputMode="decimal"
                  error={currentStepErrors.annualIncome}
                />

                <SelectField
                  label="Risk Category *"
                  value={form.riskCategory}
                  onChange={(value) => updateField('riskCategory', value)}
                  options={getLookupOptions(lookupTypes, 'Risk Category')}
                  placeholder={getLookupPlaceholder(lookupTypes, 'Risk Category')}
                  error={currentStepErrors.riskCategory}
                />

                <SelectField
                  label="Income Tax Filer Status *"
                  value={form.incomeTaxFilerStatus}
                  onChange={(value) =>
                    updateField('incomeTaxFilerStatus', value)
                  }
                  options={getLookupOptions(lookupTypes, 'Income Tax Filer Status')}
                  placeholder={getLookupPlaceholder(lookupTypes, 'Income Tax Filer Status')}
                  error={currentStepErrors.incomeTaxFilerStatus}
                />
              </div>

              <div className="field-grid three-col">
                <Field
                  label="Other Source of Income"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.otherSourceIncome}
                  onChange={(value) => updateField('otherSourceIncome', value)}
                  inputMode="decimal"
                />

                <Field
                  label="Total Gross Income"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.totalGrossIncome}
                  onChange={(value) => updateField('totalGrossIncome', value)}
                  inputMode="decimal"
                />

                <Field
                  label="Total Net Income"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.totalNetIncome}
                  onChange={(value) => updateField('totalNetIncome', value)}
                  inputMode="decimal"
                />

                <Field
                  label="Income Tax"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.incomeTax}
                  onChange={(value) => updateField('incomeTax', value)}
                  inputMode="decimal"
                />
              </div>

              <section className="income-bank-details">
                <h3>Bank Account Details</h3>
                <div className="field-grid bank-account-fields">
                  <Field
                    label="Bank Name *"
                    value={form.bankName}
                    onChange={(value) => updateField('bankName', value)}
                    maxLength={NAME_MAX_LENGTH}
                    error={currentStepErrors.bankName}
                  />
                  <Field
                    label="Account Number *"
                    value={form.bankAccountNo}
                    onChange={(value) => updateField('bankAccountNo', value)}
                    inputMode="numeric"
                    maxLength={18}
                    error={currentStepErrors.bankAccountNo}
                  />
                  <SelectField
                    label="A/C Type *"
                    value={form.bankAccountType}
                    onChange={(value) => updateField('bankAccountType', value)}
                    options={getLookupOptions(lookupTypes, 'Bank Account Type')}
                    placeholder={getLookupPlaceholder(lookupTypes, 'Bank Account Type')}
                    error={currentStepErrors.bankAccountType}
                  />
                  <SelectField
                    label="A/C Status"
                    value={form.bankAccountStatus}
                    onChange={(value) => updateField('bankAccountStatus', value)}
                    options={getLookupOptions(lookupTypes, 'Bank Account Status')}
                    placeholder={getLookupPlaceholder(lookupTypes, 'Bank Account Status')}
                  />
                </div>
              </section>

              {(isIncomeTaxFiler || hasSavedTaxReturnAmounts) && <div className="loan-data-table-wrap">
                <h3>Income Tax Filing Details</h3>

                <table className="loan-data-table">
                  <thead>
                    <tr>
                      <th>Financial Year</th>
                      <th>Gross Income</th>
                      <th>TDS Paid</th>
                    </tr>
                  </thead>

                  <tbody>
                    {form.taxReturns.map((row, index) => (
                      <tr key={row.financialYear}>
                        <td>{row.financialYear}</td>
                        <td>
                          <TableInput
                            label={`${row.financialYear} gross income`}
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={row.grossIncome}
                            onChange={(value) =>
                              updateArrayItem(
                                'taxReturns',
                                index,
                                'grossIncome',
                                value
                              )
                            }
                            error={
                              currentStepErrors[
                              `taxReturns.${index}.grossIncome`
                              ]
                            }
                          />
                        </td>
                        <td>
                          <TableInput
                            label={`${row.financialYear} TDS paid`}
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={row.tdsPaid}
                            onChange={(value) =>
                              updateArrayItem(
                                'taxReturns',
                                index,
                                'tdsPaid',
                                value
                              )
                            }
                            error={
                              currentStepErrors[
                              `taxReturns.${index}.tdsPaid`
                              ]
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>}
            </div>
          )}

          {/* Step 7: Document Details */}
          {currentStep === 6 && (
            <div className="loan-form-section">
              {customerDocumentsLoading && <p role="status">Loading customer documents...</p>}
              {customerDocumentsError && <p role="alert">{customerDocumentsError}</p>}
              <div className="loan-data-table-wrap document-table-wrap">
                <button
                  type="button"
                  className="loan-inline-button add-row-button document-add-button"
                  onClick={() =>
                    setForm((previous) => ({
                      ...previous,
                      documents: [
                        ...previous.documents,
                        createDocument('')
                      ]
                    }))
                  }
                >
                  <Plus size={14} /> Add Document
                </button>
                <div className="document-table-frame onboarding-rounded-table-frame">
                  <table className="loan-data-table">
                  <thead>
                    <tr>
                      <th>Serial Number</th>
                      <th>Document Name</th>
                      <th>Document Upload</th>
                      <th>Expiry Date</th>
                      <th>Remarks</th>
                      <th>View / Delete</th>
                    </tr>
                  </thead>

                  <tbody>
                    {form.documents.map((row, index) => {
                      const fileError =
                        currentStepErrors[`documents.${index}.file`];
                      const expiryError =
                        currentStepErrors[`documents.${index}.expiryDate`];

                      return (
                        <tr key={`document-${index}`}>
                          <td>{index + 1}</td>

                          <td>
                            <select
                              value={row.name}
                              data-filled={row.name ? 'true' : undefined}
                              onChange={(event) =>
                                updateArrayItem('documents', index, 'name', event.target.value)
                              }
                              aria-label="Document name"
                              aria-invalid={Boolean(currentStepErrors[`documents.${index}.name`])}
                            >
                              <option value="">
                                {getLookupPlaceholder(lookupTypes, 'Document Name')}
                              </option>
                              {getLookupOptions(lookupTypes, 'Document Name').map((option) => (
                                <option key={option} value={option}>{option}</option>
                              ))}
                            </select>
                            <FieldError message={currentStepErrors[`documents.${index}.name`]} />
                          </td>

                          <td>
                            <label className="loan-file-input">
                              <UploadCloud size={15} />
                              <input
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                                onChange={(event) => {
                                  updateDocumentFile(
                                    index,
                                    event.target.files?.[0] || null
                                  );
                                  event.target.value = '';
                                }}
                              />
                              <span>{row.file?.name || 'Upload'}</span>
                            </label>
                            {row.documentId && !hasNewDocumentFile(row) && (
                              <small className="document-saved-note">Saved. Choose a file to replace it.</small>
                            )}
                            <FieldError message={fileError} />
                          </td>

                          <td>
                            <TableInput
                              label="Document expiry date"
                              type="date"
                              datePickerName={`document-${index}-expiry-date`}
                              datePickerClassName="document-expiry-date-picker"
                              value={row.expiryDate}
                              onChange={(value) =>
                                updateArrayItem(
                                  'documents',
                                  index,
                                  'expiryDate',
                                  value
                                )
                              }
                              error={expiryError}
                            />
                          </td>

                          <td>
                            <TableInput
                              label="Document remarks"
                              value={row.remarks}
                              onChange={(value) =>
                                updateArrayItem(
                                  'documents',
                                  index,
                                  'remarks',
                                  value
                                )
                              }
                              maxLength={31}
                              error={currentStepErrors[`documents.${index}.remarks`]}
                            />
                          </td>

                          <td>
                            <div className="loan-table-actions">
                              <button
                                type="button"
                                className="loan-inline-button"
                                onClick={() => openDocument(row, index)}
                                disabled={!row.file || openingDocumentIndex === index}
                                aria-label={`View ${row.name || 'document'}`}
                                title={
                                  row.file
                                    ? 'View document'
                                    : 'Upload a document to view'
                                }
                              >
                                <Eye size={14} />
                              </button>

                              <button
                                type="button"
                                className="loan-inline-button"
                                onClick={() => downloadDocument(row, index)}
                                disabled={!row.file || openingDocumentIndex === index}
                                aria-label={`Download ${row.name || 'document'}`}
                                title={
                                  row.file
                                    ? 'Download document'
                                    : 'Upload a document to download'
                                }
                              >
                                <Download size={14} />
                              </button>

                              <button
                                type="button"
                                className="loan-inline-button danger"
                                onClick={() => removeDocument(index)}
                                title="Remove document"
                                aria-label={`Delete ${row.name || 'document'}`}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {form.documents.length === 0 && (
                      <tr>
                        <td colSpan={6}>No documents added.</td>
                      </tr>
                    )}
                  </tbody>
                  </table>
                </div>

                <p className="loan-file-help">
                  Supported formats: PDF, JPG, JPEG, PNG. Maximum file size: 5
                  MB.
                </p>
              </div>
            </div>
          )}

          {/* Step 5: Loan History */}
          {currentStep === 4 && (
            <div className="loan-form-section">
              <div className="loan-data-table-wrap loan-history-table-wrap">
                <button
                  type="button"
                  className="loan-inline-button add-row-button loan-history-add-button"
                  aria-label="Add Loan History"
                  onClick={() =>
                    setForm((previous) => ({
                      ...previous,
                      loanHistory: [
                        ...previous.loanHistory,
                        createLoanHistoryRow()
                      ]
                    }))
                  }
                >
                  <Plus size={14} /> Add Loan History
                </button>
                <div className="loan-history-table-frame onboarding-rounded-table-frame">
                  <table className="loan-data-table">
                  <thead>
                    <tr>
                      <th>Serial Number</th>
                      <th>Bank Name</th>
                      <th>Account Number</th>
                      <th>Type of Loan</th>
                      <th>Total Outstanding</th>
                      <th>EMI</th>
                      <th>Expiry Date</th>
                      <th>Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {form.loanHistory.map((loan, index) => {
                      const errorKey = (field) =>
                        currentStepErrors[`loanHistory.${index}.${field}`];

                      return (
                        <tr key={`loan-${index}`}>
                          <td>{index + 1}</td>

                          <td>
                            <TableInput
                              label="Bank name"
                              value={loan.bankName}
                              onChange={(value) =>
                                updateArrayItem(
                                  'loanHistory',
                                  index,
                                  'bankName',
                                  value
                                )
                              }
                              error={errorKey('bankName')}
                            />
                          </td>

                          <td className={errorKey('accountNumber') ? 'loan-account-number-has-error' : undefined}>
                            <TableInput
                              label="Account number"
                              type="text"
                              inputMode="numeric"
                              maxLength={18}
                              overlayError
                              value={loan.accountNumber}
                              onChange={(value) =>
                                updateArrayItem(
                                  'loanHistory',
                                  index,
                                  'accountNumber',
                                  value
                                )
                              }
                              error={errorKey('accountNumber')}
                            />
                          </td>

                          <td>
                            <TableInput
                              label="Type of loan"
                              value={loan.loanType}
                              onChange={(value) =>
                                updateArrayItem(
                                  'loanHistory',
                                  index,
                                  'loanType',
                                  value
                                )
                              }
                              error={errorKey('loanType')}
                            />
                          </td>

                          <td>
                            <TableInput
                              label="Total outstanding"
                              type="number"
                              min="0"
                              step="0.01"
                              value={loan.totalOutstanding}
                              onChange={(value) =>
                                updateArrayItem(
                                  'loanHistory',
                                  index,
                                  'totalOutstanding',
                                  value
                                )
                              }
                              error={errorKey('totalOutstanding')}
                            />
                          </td>

                          <td>
                            <TableInput
                              label="EMI"
                              type="number"
                              min="0"
                              step="0.01"
                              value={loan.emi}
                              onChange={(value) =>
                                updateArrayItem(
                                  'loanHistory',
                                  index,
                                  'emi',
                                  value
                                )
                              }
                              error={errorKey('emi')}
                            />
                          </td>

                          <td>
                            <TableInput
                              label="Expiry date"
                              type="date"
                              datePickerName={`loan-${index}-expiry-date`}
                              datePickerClassName="loan-history-date-picker"
                              value={loan.expiryDate}
                              onChange={(value) =>
                                updateArrayItem(
                                  'loanHistory',
                                  index,
                                  'expiryDate',
                                  value
                                )
                              }
                              error={errorKey('expiryDate')}
                            />
                          </td>

                          <td>
                            <button
                              type="button"
                              className="loan-inline-button danger"
                              aria-label={`Delete loan record ${index + 1}`}
                              onClick={() =>
                                removeArrayItem('loanHistory', index)
                              }
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}

                    {form.loanHistory.length === 0 && (
                      <tr>
                        <td colSpan={8}>No loan history records added.</td>
                      </tr>
                    )}
                  </tbody>
                  </table>
                </div>

              </div>
            </div>
          )}

          {/* Step 6: Reference */}
          {currentStep === 5 && (
            <div className="loan-form-section">
              <p className="reference-instructions">
                Mandatory to take any two references for future contact purpose.
              </p>
              <div className="loan-data-table-wrap reference-table-wrap">
                <div className="reference-table-frame onboarding-rounded-table-frame">
                  <table className="loan-data-table reference-table">
                  <thead>
                    <tr>
                      <th>Sr</th>
                      <th>Name of the Reference <em className="customer-required-mark">*</em></th>
                      <th>Relation <em className="customer-required-mark">*</em></th>
                      <th>Location <em className="customer-required-mark">*</em></th>
                      <th>Contact No. <em className="customer-required-mark">*</em></th>
                      <th>Email ID <em className="customer-required-mark">*</em></th>
                    </tr>
                  </thead>
                  <tbody>
                    {form.references.map((reference, index) => {
                      const errorKey = (field) =>
                        currentStepErrors[`references.${index}.${field}`];

                      return (
                        <tr key={`reference-${index}`}>
                          <td>{index + 1}</td>
                          <td>
                            <TableInput
                              label={`Reference ${index + 1} name`}
                              value={reference.referenceName}
                              onChange={(value) =>
                                updateArrayItem('references', index, 'referenceName', value)
                              }
                              maxLength={NAME_MAX_LENGTH}
                              error={errorKey('referenceName')}
                            />
                          </td>
                          <td>
                            <select
                              value={reference.relation ?? ''}
                              onChange={(event) =>
                                updateArrayItem('references', index, 'relation', event.target.value)
                              }
                              aria-label={`Reference ${index + 1} relation`}
                              aria-invalid={Boolean(errorKey('relation'))}
                              aria-required="true"
                            >
                              <option value="">{getLookupPlaceholder(lookupTypes, 'Relation')}</option>
                              {getLookupOptions(lookupTypes, 'Relation').map((option) => (
                                <option key={option} value={option}>{option}</option>
                              ))}
                            </select>
                            <FieldError message={errorKey('relation')} />
                          </td>
                          <td>
                            <TableInput
                              label={`Reference ${index + 1} location`}
                              value={reference.location}
                              onChange={(value) =>
                                updateArrayItem('references', index, 'location', value)
                              }
                              maxLength={NAME_MAX_LENGTH}
                              error={errorKey('location')}
                            />
                          </td>
                          <td>
                            <TableInput
                              label={`Reference ${index + 1} contact number`}
                              value={reference.contactNo}
                              onChange={(value) =>
                                updateArrayItem('references', index, 'contactNo', value)
                              }
                              inputMode="numeric"
                              maxLength={10}
                              error={errorKey('contactNo')}
                            />
                          </td>
                          <td>
                            <TableInput
                              label={`Reference ${index + 1} email`}
                              type="email"
                              value={reference.email}
                              onChange={(value) =>
                                updateArrayItem('references', index, 'email', value)
                              }
                              error={errorKey('email')}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Navigation */}
          <div className={`loan-form-actions ${currentStep === 0 ? 'first-step' : ''}`}>
            {currentStep === 0 && (
              <Link
                href="/customer_management"
                className="loan-back-button"
                style={{ textDecoration: 'none' }}
              >
                Cancel
              </Link>
            )}
            {currentStep > 0 && (
              <button
                type="button"
                className="loan-back-button"
                onClick={goBack}
                disabled={isSaving}
              >
                <ArrowLeft size={16} />
                Back
              </button>
            )}

            <button
              type="button"
              className="loan-continue-button"
              onClick={goNext}
              disabled={isSaving}
            >
              {isSaving ? 'Saving...' : isLastStep ? 'Save and Finish' : 'Next'}
              <ArrowRight size={14} />
            </button>
          </div>
          {saveError && (
            <div
              className="customer-onboarding-notice customer-onboarding-notice-error customer-onboarding-save-error"
              role="alert"
            >
              {saveError}
            </div>
          )}
        </div>
      </div>
      {leadPickerOpen && (
        <div className="customer-lead-picker-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setLeadPickerOpen(false); }}>
          <section className="customer-lead-picker" role="dialog" aria-modal="true" aria-labelledby="customer-lead-picker-title" onKeyDown={(event) => { if (event.key === 'Escape') setLeadPickerOpen(false); }}>
            <header className="customer-lead-picker-head">
              <div><h2 id="customer-lead-picker-title">Select a lead pending customer approval</h2></div>
              <button className="icon-button" type="button" onClick={() => setLeadPickerOpen(false)} aria-label="Close lead search"><X size={18} /></button>
            </header>
            <div className="customer-lead-picker-body">
              <label className="customer-lead-picker-search" htmlFor="customer-lead-search">
                <Search size={21} aria-hidden="true" />
                <input id="customer-lead-search" type="search" value={leadSearch} onChange={(event) => setLeadSearch(event.target.value)} placeholder="Search by Lead ID, first name, or mobile number" autoComplete="off" autoFocus />
              </label>
              <div className="customer-lead-picker-results">
                <table className="customer-lead-picker-table">
                  <thead><tr><th scope="col">Lead ID</th><th scope="col">Customer Name</th><th scope="col">Mobile Number</th><th scope="col"><span className="sr-only">Action</span></th></tr></thead>
                  <tbody>
                    {leadPickerLoading
                      ? <tr><td className="customer-lead-picker-empty" colSpan="4">Loading leads...</td></tr>
                      : leadPickerError
                        ? <tr><td className="customer-lead-picker-empty" colSpan="4" role="alert">{leadPickerError}</td></tr>
                        : matchingLeads.map((lead, index) => {
                          const leadId = String(lead.leadId || lead.id || index);
                          const customerName = [lead.firstName, lead.middleName, lead.lastName].filter(Boolean).join(' ');
                          return (
                            <tr key={leadId}>
                              <td className="customer-lead-picker-id">{lead.leadId || lead.id || '—'}</td>
                              <td>{customerName || '—'}</td>
                              <td>{lead.mobileNumber || lead.mobile || '—'}</td>
                              <td><button className="customer-lead-picker-select" type="button" onClick={() => selectLead(lead)} disabled={Boolean(selectingLeadId)}>{selectingLeadId === leadId ? 'Loading...' : 'Select'}</button></td>
                            </tr>
                          );
                        })}
                    {!leadPickerLoading && !leadPickerError && matchingLeads.length === 0 && <tr><td className="customer-lead-picker-empty" colSpan="4">No Customer Approval Pending leads match your search.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      )}
      {documentPreviewLayer}
    </AppShell>
  );
}
