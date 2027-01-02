'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Banknote,
  Briefcase,
  Building2,
  Calendar,
  CreditCard,
  Download,
  Eye,
  FileCheck,
  FileText,
  Home,
  Landmark,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  User,
  UserCheck,
  UsersRound,
  Wallet,
  X,
} from 'lucide-react';
import AppShell from './AppShell';
import Card from './Card';
import {
  getIndividualCustomer,
  getIndividualCustomerDocumentFile,
  getIndividualCustomerDocuments,
} from '../services/individual_customer_onboarding.js';

function formatFileSize(bytes) {
  const size = Number(bytes);
  if (!Number.isFinite(size) || size <= 0) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

const PROFILE_TABS = [
  { id: 'personal', label: 'Personal Details', icon: User },
  { id: 'address', label: 'Address Details', icon: Home },
  { id: 'employment', label: 'Employment info', icon: Briefcase },
  { id: 'income', label: 'Income Details', icon: Wallet },
  { id: 'documents', label: 'Documents', icon: FileText },
  { id: 'loan', label: 'Loan History', icon: Landmark },
  { id: 'references', label: 'Reference', icon: UsersRound },
];

function getCustomerForm(customer) {
  const savedForm = customer.onboardingForm && typeof customer.onboardingForm === 'object'
    ? customer.onboardingForm
    : customer.formData && typeof customer.formData === 'object'
      ? customer.formData
      : customer;
  const personal = savedForm.personal || {};
  const identity = savedForm.identity || {};
  const family = savedForm.family || {};
  const address = savedForm.address || {};
  const employment = savedForm.employment || {};
  const income = savedForm.income || {};
  const bank = savedForm.bank || {};
  const [firstName, ...lastNameParts] = String(customer.name || customer.customerName || '').trim().split(/\s+/);

  return {
    ...savedForm,
    leadId: personal.leadId ?? savedForm.leadId ?? customer.leadId ?? '',
    panCard: identity.panNumber ?? savedForm.panCard ?? customer.panCard ?? '',
    branch: savedForm.branchName ?? savedForm.branch ?? customer.branch ?? '',
    title: personal.title ?? savedForm.title ?? customer.title ?? '',
    fullName: personal.firstName ?? savedForm.fullName ?? firstName ?? '',
    middleName: personal.middleName ?? savedForm.middleName ?? '',
    lastName: personal.lastName ?? savedForm.lastName ?? lastNameParts.join(' ') ?? '',
    dob: personal.dob ?? savedForm.dob ?? '',
    age: savedForm.age ?? personal.age ?? '',
    fatherName: savedForm.fatherName || [family.fatherFirstName ?? savedForm.fatherFirstName, family.fatherMiddleName ?? savedForm.fatherMiddleName, family.fatherLastName ?? savedForm.fatherLastName].filter(Boolean).join(' '),
    motherName: savedForm.motherName || [family.motherFirstName ?? savedForm.motherFirstName, family.motherMiddleName ?? savedForm.motherMiddleName, family.motherLastName ?? savedForm.motherLastName].filter(Boolean).join(' '),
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
    email: personal.email ?? savedForm.email ?? customer.email ?? '',
    customerType: personal.customerType ?? savedForm.customerType ?? customer.type ?? '',
    kycStatus: personal.kycStatus ?? savedForm.kycStatus ?? customer.kyc ?? '',
    aadhaarNumber: identity.aadhaarNumber ?? savedForm.aadhaarNumber ?? customer.aadhaarNumber ?? '',
    gender: personal.gender ?? savedForm.gender ?? '',
    kycRegn: identity.ckycNumber ?? savedForm.kycRegn ?? '',
    maritalStatus: personal.maritalStatus ?? savedForm.maritalStatus ?? '',
    mobileNo: personal.mobile ?? savedForm.mobileNo ?? customer.phone ?? '',
    alternateContact: personal.alternateContact ?? savedForm.alternateContact ?? '',
    occupation: personal.occupation ?? savedForm.occupation ?? '',
    residentialStatus: address.residentialStatus ?? savedForm.residentialStatus ?? '',
    residentialType: address.residentialType ?? savedForm.residentialType ?? '',
    flatBuildingName: address.flatBuildingName ?? savedForm.flatBuildingName ?? '',
    streetRoad: address.streetRoad ?? savedForm.streetRoad ?? '',
    landMark: address.landmark ?? savedForm.landMark ?? '',
    city: address.city ?? savedForm.city ?? '',
    state: address.state ?? savedForm.state ?? '',
    pinCode: address.pinCode ?? savedForm.pinCode ?? '',
    employmentType: employment.employmentType ?? savedForm.employmentType ?? '',
    employerType: employment.employerType ?? savedForm.employerType ?? '',
    loanCategory: employment.loanCategory ?? savedForm.loanCategory ?? '',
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
    bankName: bank.bankName ?? savedForm.bankName ?? '',
    bankAccountNo: bank.accountNumber ?? savedForm.bankAccountNo ?? '',
    bankAccountType: bank.accountType ?? savedForm.bankAccountType ?? '',
    bankAccountStatus: bank.accountStatus ?? savedForm.bankAccountStatus ?? '',
    riskCategory: income.riskCategory ?? savedForm.riskCategory ?? '',
    salaryCertificate: income.salaryCertificate ?? savedForm.salaryCertificate ?? null,
    formNo16: income.formNo16 ?? savedForm.formNo16 ?? null,
    documents: Array.isArray(savedForm.documents) ? savedForm.documents : [],
    taxReturns: Array.isArray(savedForm.taxReturns)
      ? savedForm.taxReturns
      : Array.isArray(income.taxReturns) ? income.taxReturns : [],
    previousEmployment: Array.isArray(savedForm.previousEmployment)
      ? savedForm.previousEmployment.filter((row) => Object.values(row).some((value) => String(value ?? '').trim()))
      : Array.isArray(employment.previousEmployment)
        ? employment.previousEmployment.filter((row) => Object.values(row).some((value) => String(value ?? '').trim()))
      : [],
    loanHistory: Array.isArray(savedForm.loanHistory)
      ? savedForm.loanHistory.filter((loan) => Object.entries(loan).some(([key, value]) =>
        !['id', 'source'].includes(key) && String(value ?? '').trim()
      ))
      : [],
    references: Array.isArray(savedForm.references) ? savedForm.references : [],
  };
}

function getCustomerResponseData(result) {
  const data = result?.data && !Array.isArray(result.data) ? result.data : result;
  return data?.customer ?? data;
}

function displayValue(value, label = '') {
  if (value === undefined || value === null || String(value).trim() === '') return '';
  if (typeof value === 'object' && typeof value.name === 'string') return value.name;
  if (/date|joining|relieving|retirement|dob/i.test(label) && String(value).includes('-')) {
    const date = new Date(`${value}T00:00:00`);
    if (!Number.isNaN(date.getTime())) {
      return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
    }
  }
  if (/income|outstanding|emi|amount|tds/i.test(label) && Number.isFinite(Number(String(value).replace(/[^\d.]/g, '')))) {
    const num = Number(String(value).replace(/[^\d.]/g, ''));
    return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return String(value);
}

function DetailCard({ label, value, isFile = false, required = false }) {
  const isPresentFile = isFile && value;

  return (
    <div className="view-detail-box">
      <span className="view-detail-label">
        {label}
        {required && <em className="customer-view-required-mark" aria-hidden="true">*</em>}
      </span>
      <div className="view-detail-value-wrap">
        {isPresentFile ? (
          <span className="view-file-pill">
            <FileText size={14} className="view-file-icon" aria-hidden="true" />
            <span className="view-file-text">{typeof value === 'object' ? value.name : String(value)}</span>
          </span>
        ) : (
          <input
            className="view-detail-value"
            type="text"
            value={displayValue(value, label)}
            disabled
            aria-label={label}
          />
        )}
      </div>
    </div>
  );
}

export default function CustomerProfileView({ customerId }) {
  const [customer, setCustomer] = useState(null);
  const [activeTab, setActiveTab] = useState('personal');
  const [loadError, setLoadError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [documents, setDocuments] = useState([]);
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [documentsError, setDocumentsError] = useState('');
  const [documentActionError, setDocumentActionError] = useState('');
  const [openingDocumentId, setOpeningDocumentId] = useState(null);
  const [documentPreview, setDocumentPreview] = useState(null);

  // Uploaded files live in the documents API, not in the customer record.
  useEffect(() => {
    let active = true;
    setDocuments([]);
    setDocumentsError('');
    setDocumentsLoading(true);
    getIndividualCustomerDocuments(customerId)
      .then((list) => {
        if (active) setDocuments(list);
      })
      .catch((error) => {
        if (active) {
          setDocumentsError(error instanceof Error
            ? `Documents could not be loaded: ${error.message}`
            : 'Documents could not be loaded.');
        }
      })
      .finally(() => {
        if (active) setDocumentsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [customerId]);

  useEffect(() => {
    if (!documentPreview) return undefined;
    return () => URL.revokeObjectURL(documentPreview.url);
  }, [documentPreview]);

  const openSavedDocument = async (doc, download = false) => {
    setDocumentActionError('');
    setOpeningDocumentId(doc.id);
    try {
      const file = await getIndividualCustomerDocumentFile(customerId, doc.id, doc.originalFileName || 'document');
      const url = URL.createObjectURL(file);
      if (download) {
        const link = document.createElement('a');
        link.href = url;
        link.download = file.name;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        setDocumentPreview({ file, url });
      }
    } catch (error) {
      setDocumentActionError(error instanceof Error ? error.message : 'The document could not be opened.');
    } finally {
      setOpeningDocumentId(null);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setCustomer(null);
    setLoadError('');
    setIsLoading(true);

    getIndividualCustomer(customerId, controller.signal)
      .then((response) => {
        const record = getCustomerResponseData(response);
        if (!record || typeof record !== 'object' || Array.isArray(record)) {
          throw new Error('The customer service returned an invalid customer record.');
        }
        if (active) setCustomer(record);
      })
      .catch((error) => {
        if (active && !controller.signal.aborted) {
          setLoadError(error instanceof Error
            ? `Customer details could not be loaded: ${error.message}`
            : 'Customer details could not be loaded.');
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [customerId]);

  const handleTabKeyDown = (event) => {
    const index = PROFILE_TABS.findIndex((tab) => tab.id === activeTab);
    let target = index;
    if (event.key === 'ArrowRight') target = (index + 1) % PROFILE_TABS.length;
    else if (event.key === 'ArrowLeft') target = (index - 1 + PROFILE_TABS.length) % PROFILE_TABS.length;
    else if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = PROFILE_TABS.length - 1;
    else return;

    event.preventDefault();
    setActiveTab(PROFILE_TABS[target].id);
    event.currentTarget.querySelectorAll('[role="tab"]')[target]?.focus();
  };

  const form = customer ? getCustomerForm(customer) : null;
  return (
    <AppShell title={`View Customer: ${customerId}`}>
      <div className="customer-view-page">
        {/* Top Header Row matching Edit with exact green back button */}
        <div className="loan-onboarding-heading customer-view-top-header">
          <div className="customer-view-heading-copy">
            <h1>View Individual Customer</h1>
            <p>Customer ID: {customerId}</p>
          </div>
          <Link
            href="/customer_management"
            className="loan-back-button"
            style={{
              height: '32px',
              minWidth: 'auto',
              padding: '0 10px',
              gap: '6px',
              fontSize: '13px',
              background: '#346c96',
              borderColor: '#346c96',
              color: '#fff',
              textDecoration: 'none',
              borderRadius: '8px',
              display: 'inline-flex',
              alignItems: 'center',
              fontWeight: '600',
            }}
          >
            <ArrowLeft size={14} />
            Back
          </Link>
        </div>

        {isLoading || loadError ? (
          <Card className="customer-view-card customer-view-state">
            {isLoading ? <p>Loading customer details...</p> : <p role="alert">{loadError}</p>}
          </Card>
        ) : (
          <Card className="loan-application-card customer-view-card">
            {/* Stepper / Tab Navigation matching Edit & Add steps */}
            <nav
              className="loan-stepper customer-onboarding-stepper"
              role="tablist"
              aria-label="Customer details sections"
              onKeyDown={handleTabKeyDown}
            >
              {PROFILE_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    className={`loan-step customer-onboarding-step ${isActive ? 'active' : ''}`}
                    id={`customer-view-tab-${tab.id}`}
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-controls="customer-view-tabpanel"
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => setActiveTab(tab.id)}
                  >
                    <span className="loan-step-bubble">
                      <Icon size={14} aria-hidden="true" />
                    </span>
                    <span className="loan-step-text">{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Tab Panel Content with Exact Fields of Edit & Add form */}
            <section
              className={`customer-view-tabpanel ${activeTab === 'personal' ? 'personal' : ''}`}
              id="customer-view-tabpanel"
              role="tabpanel"
              aria-labelledby={`customer-view-tab-${activeTab}`}
              tabIndex={0}
            >
              {/* TAB 1: Personal Details (Step 0) */}
              {activeTab === 'personal' && (
                <div className="customer-view-sections-stack">
                  <div className="customer-view-section-card">
                    <div className="customer-view-section-header">
                      <h2>Applicant Details & Identity</h2>
                    </div>
                    <div className="customer-view-grid three-col">
                      <DetailCard label="Lead ID" value={form.leadId} required />
                      <DetailCard label="PAN Card" value={form.panCard} required />
                      <DetailCard label="Branch" value={form.branch} />
                    </div>
                  </div>

                  <div className="customer-view-section-card">
                    <div className="customer-view-section-header">
                      <h2>Applicant Name</h2>
                    </div>
                    <div className="customer-view-grid four-col">
                      <DetailCard label="Title" value={form.title} required />
                      <DetailCard label="First Name" value={form.fullName} required />
                      <DetailCard label="Middle Name" value={form.middleName} />
                      <DetailCard label="Last Name" value={form.lastName} required />
                    </div>
                  </div>

                  <div className="customer-view-section-card">
                    <div className="customer-view-section-header">
                      <h2>Demographic & KYC Information</h2>
                    </div>
                    <div className="customer-view-grid three-col">
                      <DetailCard label="Date of Birth" value={form.dob} required />
                      <DetailCard label="Age" value={form.age ? `${form.age} years` : ''} />
                      <DetailCard label="Father's / Husband's Name" value={form.fatherName} />
                      <DetailCard label="Father's / Husband's Title" value={form.fatherTitle} required />
                      <DetailCard label="Father's / Husband's First Name" value={form.fatherFirstName} required />
                      <DetailCard label="Father's / Husband's Middle Name" value={form.fatherMiddleName} />
                      <DetailCard label="Father's / Husband's Last Name" value={form.fatherLastName} required />
                      <DetailCard label="Mother's Name" value={form.motherName} />
                      <DetailCard label="Mother's Title" value={form.motherTitle} required />
                      <DetailCard label="Mother's First Name" value={form.motherFirstName} required />
                      <DetailCard label="Mother's Middle Name" value={form.motherMiddleName} />
                      <DetailCard label="Mother's Last Name" value={form.motherLastName} required />
                      <DetailCard
                        label="Spouse's Name"
                        value={[form.spouseFirstName, form.spouseMiddleName, form.spouseLastName].filter(Boolean).join(' ')}
                      />
                      <DetailCard
                        label="Spouse's Title"
                        value={form.spouseTitle}
                        required={form.maritalStatus === 'Married' && String(form.title ?? '').trim().replace(/\.$/, '').toLowerCase() === 'mr'}
                      />
                      <DetailCard
                        label="Spouse's First Name"
                        value={form.spouseFirstName}
                        required={form.maritalStatus === 'Married' && String(form.title ?? '').trim().replace(/\.$/, '').toLowerCase() === 'mr'}
                      />
                      <DetailCard label="Spouse's Middle Name" value={form.spouseMiddleName} />
                      <DetailCard
                        label="Spouse's Last Name"
                        value={form.spouseLastName}
                        required={form.maritalStatus === 'Married' && String(form.title ?? '').trim().replace(/\.$/, '').toLowerCase() === 'mr'}
                      />
                      <DetailCard label="Email ID" value={form.email} required />
                      <DetailCard label="Customer Type" value={form.customerType} required />
                      <DetailCard label="KYC Status" value={form.kycStatus} required />
                      <DetailCard label="Aadhaar Card" value={form.aadhaarNumber} required />
                      <DetailCard label="CKYC Registration" value={form.kycRegn} required />
                      <DetailCard label="Gender" value={form.gender} required />
                      <DetailCard label="Mobile Number" value={form.mobileNo} required />
                      <DetailCard label="Alternate Contact" value={form.alternateContact} />
                      <DetailCard label="Occupation" value={form.occupation} />
                      <DetailCard label="Marital Status" value={form.maritalStatus} required />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: Address Details (Step 1) */}
              {activeTab === 'address' && (
                <div className="customer-view-sections-stack">
                  <div className="customer-view-section-card">
                    <div className="customer-view-section-header">
                      <h2>Residential Details</h2>
                    </div>
                    <div className="customer-view-grid two-col">
                      <DetailCard label="Residential Status" value={form.residentialStatus} required />
                      <DetailCard label="Residential Type" value={form.residentialType} required />
                    </div>
                  </div>

                  <div className="customer-view-section-card">
                    <div className="customer-view-section-header">
                      <h2>Address Location</h2>
                    </div>
                    <div className="customer-view-grid three-col">
                      <DetailCard label="Flat / Building Name" value={form.flatBuildingName} required />
                      <DetailCard label="Street / Road" value={form.streetRoad} required />
                      <DetailCard label="Landmark" value={form.landMark} />
                      <DetailCard label="City" value={form.city} required />
                      <DetailCard label="State" value={form.state} required />
                      <DetailCard label="PIN Code" value={form.pinCode} required />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: Employment Info (Step 2) */}
              {activeTab === 'employment' && (
                <div className="customer-view-sections-stack">
                  <div className="customer-view-section-card">
                    <div className="customer-view-section-header">
                      <h2>Current Employment Information</h2>
                    </div>
                    <div className="customer-view-grid three-col">
                      <DetailCard label="Employment Type" value={form.employmentType} required />
                      <DetailCard label="Employer Type" value={form.employerType} />
                      <DetailCard label="Loan Category" value={form.loanCategory} />
                      <DetailCard label="Designation / Nature of Business" value={form.designation} required />
                      <DetailCard label="Employer / Business Name" value={form.employerName} required />
                      <DetailCard label="Date of Joining / Business Start" value={form.dateOfJoining} required />
                      <DetailCard label="Qualification" value={form.qualification} required />
                      <DetailCard label="No. of Years of Service" value={form.yearsOfService} />
                      <DetailCard label="Listed Status" value={form.listedStatus} />
                      <DetailCard label="Employee / Business Email" value={form.empEmailId} />
                      <DetailCard
                        label="Employer / Business Location"
                        value={form.location}
                        required={form.employmentType === 'Self Employed'}
                      />
                      <DetailCard label="Date of Retirement" value={form.dateOfRetirement} />
                      <DetailCard label="Appointment Letter" value={form.appointmentLetter} isFile />
                    </div>
                  </div>

                  <div className="customer-view-section-card">
                    <div className="customer-view-section-header">
                      <h2>Previous Employment History</h2>
                    </div>
                    {form.previousEmployment && form.previousEmployment.length > 0 ? (
                      <div className="customer-view-table-wrap">
                        <table className="customer-view-table">
                          <thead>
                            <tr>
                              <th style={{ width: 45 }}>Sr.</th>
                              <th>Employment Type <em className="customer-view-required-mark" aria-hidden="true">*</em></th>
                              <th>Employer Name <em className="customer-view-required-mark" aria-hidden="true">*</em></th>
                              <th>Designation <em className="customer-view-required-mark" aria-hidden="true">*</em></th>
                              <th>Location <em className="customer-view-required-mark" aria-hidden="true">*</em></th>
                              <th>Date of Joining <em className="customer-view-required-mark" aria-hidden="true">*</em></th>
                              <th>Date of Relieving <em className="customer-view-required-mark" aria-hidden="true">*</em></th>
                            </tr>
                          </thead>
                          <tbody>
                            {form.previousEmployment.map((row, index) => (
                              <tr key={index}>
                                <td className="row-sr">{index + 1}</td>
                                <td>{displayValue(row.employmentType)}</td>
                                <td><strong>{displayValue(row.employerName)}</strong></td>
                                <td>{displayValue(row.designation)}</td>
                                <td>{displayValue(row.location)}</td>
                                <td>{displayValue(row.dateOfJoining, 'Date')}</td>
                                <td>{displayValue(row.dateOfRelieving, 'Date')}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="customer-view-empty">No previous employment records provided.</p>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: Income Details (Step 3) */}
              {activeTab === 'income' && (
                <div className="customer-view-sections-stack">
                  <div className="customer-view-section-card">
                    <div className="customer-view-section-header">
                      <h2>Income & Banking Information</h2>
                    </div>
                    <div className="customer-view-grid three-col">
                      <DetailCard label="Annual Income" value={form.annualIncome} required />
                      <DetailCard label="Other Source of Income" value={form.otherSourceIncome} />
                      <DetailCard label="Total Gross Income" value={form.totalGrossIncome} />
                      <DetailCard label="Total Net Income" value={form.totalNetIncome} />
                      <DetailCard label="Income Tax" value={form.incomeTax} />
                      <DetailCard label="Income Tax Filer Status" value={form.incomeTaxFilerStatus} required />
                      <DetailCard label="Bank Name" value={form.bankName} required />
                      <DetailCard label="Bank Account Number" value={form.bankAccountNo} required />
                      <DetailCard label="A/C Type" value={form.bankAccountType} required />
                      <DetailCard label="A/C Status" value={form.bankAccountStatus} />
                      <DetailCard label="Risk Category" value={form.riskCategory} required />
                      <DetailCard label="Salary Certificate" value={form.salaryCertificate} isFile />
                      <DetailCard label="Form 16 Document" value={form.formNo16} isFile />
                    </div>
                  </div>

                  {form.incomeTaxFilerStatus === 'Filer' && (
                    <div className="customer-view-section-card">
                      <div className="customer-view-section-header">
                        <h2>Income Tax Filing Details</h2>
                      </div>
                      {form.taxReturns && form.taxReturns.length > 0 ? (
                        <div className="customer-view-table-wrap">
                          <table className="customer-view-table">
                            <thead>
                              <tr>
                                <th style={{ width: 45 }}>Sr.</th>
                                <th>Financial Year</th>
                                <th style={{ textAlign: 'right' }}>Gross Income <em className="customer-view-required-mark" aria-hidden="true">*</em></th>
                                <th style={{ textAlign: 'right' }}>TDS Paid <em className="customer-view-required-mark" aria-hidden="true">*</em></th>
                              </tr>
                            </thead>
                            <tbody>
                              {form.taxReturns.map((tax, index) => (
                                <tr key={index}>
                                  <td className="row-sr">{index + 1}</td>
                                  <td><strong>{displayValue(tax.financialYear)}</strong></td>
                                  <td style={{ textAlign: 'right' }}>{displayValue(tax.grossIncome, 'income')}</td>
                                  <td style={{ textAlign: 'right' }}>{displayValue(tax.tdsPaid, 'tds')}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="customer-view-empty">No income tax filing details provided.</p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: Documents (Step 4) */}
              {activeTab === 'documents' && (
                <div className="customer-view-section-card">
                  <div className="customer-view-section-header">
                    <h2>Customer Uploaded Documents</h2>
                  </div>
                  {documentActionError && <p className="customer-view-empty" role="alert" style={{ color: '#b42318' }}>{documentActionError}</p>}
                  {documentsLoading ? (
                    <p className="customer-view-empty" role="status">Loading documents...</p>
                  ) : documentsError ? (
                    <p className="customer-view-empty" role="alert" style={{ color: '#b42318' }}>{documentsError}</p>
                  ) : documents.length > 0 ? (
                    <div className="customer-view-table-wrap">
                      <table className="customer-view-table">
                        <thead>
                          <tr>
                            <th style={{ width: 45 }}>Sr.</th>
                            <th>Document Name</th>
                            <th>Uploaded File</th>
                            <th>Expiry Date</th>
                            <th>Remarks</th>
                            <th>Uploaded On</th>
                            <th style={{ width: 90 }}>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {documents.map((doc, index) => {
                            const label = displayValue(doc.documentType) || doc.originalFileName || 'document';
                            const busy = openingDocumentId === doc.id;
                            return (
                              <tr key={doc.id ?? index}>
                                <td className="row-sr">{index + 1}</td>
                                <td><strong>{displayValue(doc.documentType)}</strong></td>
                                <td>
                                  <span className="view-file-pill">
                                    <FileText size={13} className="view-file-icon" aria-hidden="true" />
                                    <span>{doc.originalFileName}</span>
                                  </span>
                                  {formatFileSize(doc.fileSizeBytes) && (
                                    <span style={{ marginLeft: 6, color: '#6f8589', fontSize: 12 }}>{formatFileSize(doc.fileSizeBytes)}</span>
                                  )}
                                </td>
                                <td>{displayValue(doc.expiryDate, 'date')}</td>
                                <td>{displayValue(doc.remarks)}</td>
                                <td>{displayValue(String(doc.uploadedAt || '').slice(0, 10), 'date')}</td>
                                <td>
                                  <div className="view-doc-actions">
                                    <button type="button" onClick={() => openSavedDocument(doc)} disabled={busy} title="View document" aria-label={`View ${label}`}>
                                      <Eye size={14} aria-hidden="true" />
                                    </button>
                                    <button type="button" onClick={() => openSavedDocument(doc, true)} disabled={busy} title="Download document" aria-label={`Download ${label}`}>
                                      <Download size={14} aria-hidden="true" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="customer-view-empty">No customer documents uploaded.</p>
                  )}
                </div>
              )}

              {/* TAB 6: Loan Details (Step 5) */}
              {activeTab === 'loan' && (
                <div className="customer-view-section-card">
                  <div className="customer-view-section-header">
                    <h2>Loan History & Existing Credit Facilities</h2>
                  </div>
                  {form.loanHistory && form.loanHistory.length > 0 ? (
                    <div className="customer-view-table-wrap">
                      <table className="customer-view-table">
                        <thead>
                          <tr>
                            <th style={{ width: 45 }}>Sr.</th>
                            <th>Bank Name <em className="customer-view-required-mark" aria-hidden="true">*</em></th>
                            <th>Account Number <em className="customer-view-required-mark" aria-hidden="true">*</em></th>
                            <th>Type of Loan <em className="customer-view-required-mark" aria-hidden="true">*</em></th>
                            <th style={{ textAlign: 'right' }}>Total Outstanding <em className="customer-view-required-mark" aria-hidden="true">*</em></th>
                            <th style={{ textAlign: 'right' }}>Monthly EMI <em className="customer-view-required-mark" aria-hidden="true">*</em></th>
                            <th>Expiry Date <em className="customer-view-required-mark" aria-hidden="true">*</em></th>
                          </tr>
                        </thead>
                        <tbody>
                          {form.loanHistory.map((loan, index) => (
                            <tr key={index}>
                              <td className="row-sr">{index + 1}</td>
                              <td><strong>{displayValue(loan.bankName)}</strong></td>
                              <td>{displayValue(loan.accountNumber)}</td>
                              <td>{displayValue(loan.loanType)}</td>
                              <td style={{ textAlign: 'right' }}>{displayValue(loan.totalOutstanding, 'outstanding')}</td>
                              <td style={{ textAlign: 'right' }}>{displayValue(loan.emi, 'emi')}</td>
                              <td>{displayValue(loan.expiryDate, 'date')}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="customer-view-empty">No loan history records provided for this customer.</p>
                  )}
                </div>
              )}

              {activeTab === 'references' && (
                <div className="customer-view-section-card">
                  <div className="customer-view-section-header">
                    <h2>References</h2>
                    <p>References provided for future contact.</p>
                  </div>
                  {form.references && form.references.length > 0 ? (
                    <div className="customer-view-table-wrap">
                      <table className="customer-view-table">
                        <thead>
                          <tr>
                            <th style={{ width: 45 }}>Sr.</th>
                            <th>Name of the Reference <em className="customer-view-required-mark" aria-hidden="true">*</em></th>
                            <th>Relation <em className="customer-view-required-mark" aria-hidden="true">*</em></th>
                            <th>Location <em className="customer-view-required-mark" aria-hidden="true">*</em></th>
                            <th>Contact No. <em className="customer-view-required-mark" aria-hidden="true">*</em></th>
                            <th>Email ID <em className="customer-view-required-mark" aria-hidden="true">*</em></th>
                          </tr>
                        </thead>
                        <tbody>
                          {form.references.map((reference, index) => (
                            <tr key={`reference-${index}`}>
                              <td className="row-sr">{index + 1}</td>
                              <td><strong>{displayValue(reference.referenceName)}</strong></td>
                              <td>{displayValue(reference.relation)}</td>
                              <td>{displayValue(reference.location)}</td>
                              <td>{displayValue(reference.contactNo)}</td>
                              <td>{displayValue(reference.email)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="customer-view-empty">No references provided.</p>
                  )}
                </div>
              )}
            </section>

            <footer className="customer-view-footer">
              <span>This customer profile is read-only.</span>
            </footer>
          </Card>
        )}
      </div>

      {documentPreview && (
        <div
          className="view-doc-preview-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) setDocumentPreview(null);
          }}
        >
          <section className="view-doc-preview" role="dialog" aria-modal="true" aria-label={`Preview ${documentPreview.file.name}`}>
            <header>
              <h2>{documentPreview.file.name}</h2>
              <button type="button" onClick={() => setDocumentPreview(null)} aria-label="Close document preview">
                <X size={18} aria-hidden="true" />
              </button>
            </header>
            <div className="view-doc-preview-content">
              {documentPreview.file.type.startsWith('image/') ? (
                <img src={documentPreview.url} alt={documentPreview.file.name} />
              ) : documentPreview.file.type === 'application/pdf' || documentPreview.file.name.toLowerCase().endsWith('.pdf') ? (
                <iframe src={documentPreview.url} title={`Preview ${documentPreview.file.name}`} />
              ) : (
                <p>Preview is not available for this file type. Use Download to view the document.</p>
              )}
            </div>
          </section>
        </div>
      )}

      <style jsx global>{`
        .view-doc-actions { display: flex; gap: 6px; }
        .view-doc-actions button { display: inline-grid; place-items: center; width: 30px; height: 30px; border: 1px solid #cfdcdc; border-radius: 8px; background: #fff; color: #08644f; cursor: pointer; }
        .view-doc-actions button:hover:not(:disabled) { background: #eef6f4; }
        .view-doc-actions button:disabled { opacity: .5; cursor: wait; }
        .view-doc-preview-backdrop { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 20px; background: rgba(16,35,39,.62); }
        .view-doc-preview { display: flex; width: min(900px,100%); height: min(760px,90vh); flex-direction: column; overflow: hidden; border-radius: 12px; background: #fff; box-shadow: 0 20px 60px #10232755; }
        .view-doc-preview header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px; border-bottom: 1px solid #e3ebeb; }
        .view-doc-preview header h2 { margin: 0; color: #23474c; font-size: 15px; overflow-wrap: anywhere; }
        .view-doc-preview header button { display: inline-grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 8px; background: transparent; color: #23474c; cursor: pointer; }
        .view-doc-preview-content { display: grid; flex: 1; min-height: 0; place-items: center; overflow: auto; padding: 16px; background: #f5f8f8; }
        .view-doc-preview-content img { display: block; max-width: 100%; max-height: 100%; object-fit: contain; }
        .view-doc-preview-content iframe { width: 100%; height: 100%; border: 0; background: #fff; }
        .customer-view-page { min-width: 0; color: #163a5f; font-family:"DM Sans", sans-serif; }
        .customer-view-top-header {
          flex-direction:row !important;
          align-items:center;
          justify-content:space-between;
          width:100%;
          margin-top:-15px;
          margin-bottom:26px;
        }
        .customer-view-heading-copy { display:flex; align-items:baseline; gap:18px; }
        .customer-view-top-header .loan-back-button { flex:none; }
        .customer-view-heading-copy h1 { margin:10px; color:#0d2b4e; font:700 20px "DM Sans", sans-serif; }
        .customer-view-heading-copy p { margin:0; color:#4f686c; font:500 15px Manrope; }
        .customer-view-sub-id { display:flex; align-items:center; gap:12px; margin:0; color:#526871; font-size:13px; font-weight:500; }
        .customer-view-sub-id > span:first-child { color:#526871; }
        .customer-view-card { padding:6px 16px 16px; border:0; border-radius:0; background:#fff; box-shadow:none; }
        .customer-view-state { min-height:140px; display:grid; place-items:center; color:#718185; padding:24px; border:1px solid #b1c4d4; border-radius:3px; background:#eef5f9; }
        .customer-view-summary { min-height:112px; display:flex; align-items:center; justify-content:space-between; gap:28px; margin-bottom:20px; padding:22px 24px; border:1px solid #b1c4d4; border-radius:3px; background:#eef5f9; }
        .customer-view-identity { display:flex; align-items:center; gap:16px; min-width:0; }
        .customer-view-avatar { width:64px; height:64px; flex:0 0 64px; display:grid; place-items:center; border-radius:50%; background:#08644f; color:#fff; font-size:21px; font-weight:700; }
        .customer-view-identity-copy { display:flex; flex-direction:column; gap:3px; min-width:0; }
        .customer-view-identity-copy strong { overflow:hidden; color:#1b2c31; font-size:23px; font-weight:700; text-overflow:ellipsis; white-space:nowrap; }
        .customer-view-identity-copy span { overflow:hidden; color:#5b7079; font-size:14px; text-overflow:ellipsis; white-space:nowrap; }
        .customer-view-summary-stats { display:flex; align-items:center; }
        .customer-view-summary-stats > div { min-width:112px; display:flex; flex-direction:column; gap:4px; padding:0 20px; border-left:1px solid #e2eae8; }
        .customer-view-summary-stats > div span { color:#61747b; font-size:12px; }
        .customer-view-summary-stats > div strong { color:#1d3034; font-size:15px; font-weight:600; }
        .customer-view-summary-stats > div strong.customer-view-kyc-value { color:#08745b; }

        .kyc-badge {
          display: inline-flex;
          align-items: center;
          align-self: flex-start;
          width: fit-content;
          padding: 2px 8px;
          border-radius: 12px;
          font-size: 11px;
          font-weight: 700;
        }

        .kyc-badge.verified {
          background: #e7f5ec;
          color: #277a56;
          border: 1px solid #c2e5d0;
        }

        .kyc-badge.pending {
          background: #fef7ed;
          color: #b45309;
          border: 1px solid #fde3be;
        }

        /* Tabs Navigation */
        .customer-onboarding-stepper {
          box-sizing:border-box;
          width:100%;
          flex-wrap:nowrap;
          padding:18px 24px;
          border:1px solid #d5e5dc;
          border-radius:10px;
          background:#f5f7f7;
          overflow-x:auto;
          scrollbar-width:auto;
        }
        .customer-onboarding-stepper::-webkit-scrollbar {
          height:4px;
        }
        .customer-onboarding-stepper::-webkit-scrollbar-track {
          background:#eef1f1;
          border-radius:8px;
        }
        .customer-onboarding-stepper::-webkit-scrollbar-thumb {
          background:#aebdbc;
          border-radius:8px;
        }
        .customer-onboarding-stepper .customer-onboarding-step { font-family:inherit; cursor:pointer; }
        .customer-view-tabpanel { padding:18px 24px 20px; border:1px solid #b1c4d4; border-top:0; border-radius:0 0 3px 3px; background:#eef5f9; }
        .customer-view-tabpanel:focus { outline:2px solid #08745b; outline-offset:2px; }
        .customer-view-tabpanel.personal > .customer-view-sections-stack:first-child { display:flex; flex-direction:column; gap:18px; }

        /* Section Cards & Stacks */
        .customer-view-sections-stack {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .customer-view-section-card {
          padding: 0;
          border: 0;
          border-radius: 0;
          background: transparent;
          box-shadow: none;
        }

        .customer-view-section-header { display:none; }

        .customer-view-section-header h2 {
          margin: 0;
          color: #1d3b48;
          font-family: Manrope, sans-serif;
          font-size: 15.5px;
          font-weight: 700;
          letter-spacing: -0.01em;
        }

        /* Responsive Detail Grids */
        .customer-view-grid {
          display: grid;
          gap: 12px;
        }

        .customer-view-grid.three-col {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }

        .customer-view-grid.two-col {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .customer-view-grid.four-col {
          grid-template-columns: repeat(4, minmax(0, 1fr));
        }

        @media (max-width: 920px) {
          .customer-view-grid.three-col,
          .customer-view-grid.four-col {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 560px) {
          .customer-view-grid.three-col,
          .customer-view-grid.two-col,
          .customer-view-grid.four-col {
            grid-template-columns: 1fr;
          }
        }

        /* Field Card Tile */
        .view-detail-box {
          display: flex;
          flex-direction: column;
          gap: 6px;
          padding: 0;
          border: 0;
          border-radius: 0;
          background: transparent;
          min-width: 0;
        }

        .view-detail-label {
          color: #244e6c;
          font-size: 11px;
          font-weight: 700;
          text-transform: none;
          letter-spacing: 0;
        }

        .customer-view-required-mark {
          color: #c62828;
          font-style: normal;
          font-weight: 700;
          margin-left: 3px;
        }

        .view-detail-value-wrap {
          display: flex;
          align-items: center;
          min-width: 0;
        }

        .customer-view-page .customer-view-grid,
        .customer-view-page .customer-view-sections-stack {
          background: transparent;
        }

        .view-detail-value {
          box-sizing: border-box;
          width: 100%;
          height: 32px;
          min-height: 32px;
          padding: 0 9px;
          border: 1px solid #aebfcb;
          border-radius: 4px;
          background: #ffffff;
          color: #182b3e;
          font: inherit;
          font-size: 12.5px;
          font-weight: 400;
          cursor: default;
          opacity: 1;
          -webkit-text-fill-color: #182b3e;
        }
        .view-detail-value:disabled { cursor:not-allowed; opacity:1; }

        .view-file-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 4px 10px;
          border: 1px solid #bfe0d8;
          border-radius: 6px;
          background: #edf6f4;
          color: #177e7a;
          font-size: 12px;
          font-weight: 600;
        }

        .view-file-icon {
          color: #177e7a;
          flex-shrink: 0;
        }

        .view-file-text {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          max-width: 220px;
        }

        /* Table Styling */
        .customer-view-table-wrap {
          overflow-x: auto;
          border: 1px solid #dfe9eb;
          border-radius: 8px;
          background: #fff;
        }

        .customer-view-table {
          width: 100%;
          min-width: 620px;
          border-collapse: collapse;
          text-align: left;
        }

        .customer-view-table th {
          padding: 12px 14px;
          background: #f8fbfa;
          border-bottom: 1px solid #dfe9eb;
          color: #486369;
          font-family: Manrope, sans-serif;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.04em;
          text-transform: none;
          white-space: nowrap;
        }

        .customer-view-table td {
          padding: 13px 14px;
          border-bottom: 1px solid #edf3f4;
          color: #355358;
          font-size: 12.5px;
          white-space: nowrap;
        }

        .customer-view-table tbody tr:hover {
          background: #f9fcfc;
        }

        .row-sr {
          color: #8c9fa2;
          font-weight: 600;
          text-align: center;
        }

        .view-doc-status-pill {
          display: inline-flex;
          align-items: center;
          padding: 2px 8px;
          border-radius: 10px;
          background: #eaf5f0;
          color: #277955;
          font-size: 11px;
          font-weight: 700;
        }

        .customer-view-empty {
          margin: 0;
          padding: 26px;
          border: 1px dashed #dbe6e4;
          border-radius: 8px;
          color: #7b9195;
          font-size: 13px;
          text-align: center;
        }

        .customer-view-footer {
          display:flex; justify-content:flex-end; gap:8px; margin-top:20px; padding:0; border:0; color:#5b7079; font-size:13px; text-align:right;
        }

        @media (max-width: 900px) {
          .customer-view-summary { align-items:flex-start; flex-direction:column; }
          .customer-view-summary-stats > div:first-child { border-left:0; padding-left:0; }
          .customer-view-card { padding:28px 32px; }
        }
        @media (max-width: 560px) {
          .customer-view-top-header { margin-top:0; }
          .customer-view-heading-copy { align-items:flex-start; flex-direction:column; gap:4px; }
          .customer-view-heading-copy h1 { margin:0; font-size:19px; }
          .customer-view-summary { padding:18px; }
          .customer-view-avatar { width:52px; height:52px; flex-basis:52px; }
          .customer-view-identity-copy strong { font-size:19px; }
          .customer-view-identity-copy span { white-space:normal; }
          .customer-view-summary-stats { width:100%; justify-content:space-between; }
          .customer-view-summary-stats > div { min-width:0; padding:0 10px; }
          .customer-view-tabpanel { padding:0; }
          .customer-view-card { padding:20px 18px; }
          .customer-view-tabpanel.personal > .customer-view-sections-stack:first-child { grid-template-columns:1fr; }
        }
        .los-page-wrap:has(.customer-view-page){width:100%;max-width:none;padding:0;background:#ffffff}
        .customer-view-page{max-width:none;padding:0;color:#163a5f;font-family:"DM Sans",sans-serif;background:#ffffff}
        .customer-view-top-header{min-height:44px;margin:0!important;padding:6px 16px!important;border-bottom:1px solid #d7e2ec;background:#ffffff}
        .customer-view-heading-copy h1{margin:0!important;color:#0d2b4e!important;font:700 20px "DM Sans",sans-serif!important;letter-spacing:-0.01em}
        .customer-view-heading-copy p{color:#526a80!important;font-size:12px}
        .customer-view-page .loan-back-button{border-radius:3px!important;background:#346c96!important;border-color:#346c96!important;box-shadow:none!important}
        .customer-view-page .customer-view-card{border:1px solid #a9bfd0!important;border-radius:3px!important;background:#eef5f9!important;box-shadow:none!important}
        .customer-view-page .customer-onboarding-stepper{height:33px!important;min-height:33px!important;padding:0!important;border:0!important;border-radius:0!important;background:#f8fafc!important}
        .customer-view-page .customer-onboarding-step{height:33px!important;min-height:33px!important;padding:0 13px!important;border:1px solid #c3d2de!important;border-right:0!important;border-bottom:0!important;border-radius:0!important;background:#f8fafc!important;color:#203d59!important}
        .customer-view-page .customer-onboarding-step.active{background:#d5e6f4!important;border-color:#a9bfd0!important;border-bottom:2px solid #2d6291!important;color:#0b2d4d!important;box-shadow:none!important;font-weight:700!important}
        .customer-view-page .customer-view-section-card{border-color:#a9bfd0!important;border-radius:3px!important;background:#eef5f9!important}
        .customer-view-page .customer-view-section-header{border-color:#c1d0db!important;color:#183b5d!important}
        .customer-view-page .view-detail-value{border-color:#aebfcb!important;border-radius:4px!important;background:#ffffff!important;color:#182b3e!important}
        .customer-view-page .customer-view-table th{border-color:#a9bfd0!important;background:#dcebf6!important;color:#183b5d!important}
        .customer-view-page .customer-view-table td{border-color:#c1d0db!important;background:#edf5f9!important}
      `}</style>
    </AppShell>
  );
}
