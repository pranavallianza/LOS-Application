'use client';

import { useState } from 'react';
import { Briefcase, FileText, Home, User, Users, Wallet } from 'lucide-react';
import AppShell from '../../../components/AppShell';
import LeadDatePicker from '../../../components/LeadDatePicker';

const customerFields = [
  { label: 'Lead ID', name: 'leadId' },
  { label: 'Branch', name: 'branch' },
  { label: 'Customer ID', name: 'customerNo' },
  { label: 'Effective Date', name: 'effectiveDate', type: 'date' },
];

const customerDetailFields = [
  { label: 'Full Name', name: 'fullName' },
  { label: 'Date of Birth', name: 'dateOfBirth', type: 'date' },
  { label: 'Age', name: 'age', type: 'number', step: '1' },
  {
    label: 'Customer Type',
    name: 'customerType',
    type: 'select',
    options: ['Individual', 'Non-individual'],
  },
  { label: 'PAN No', name: 'panNo' },
  { label: 'Aadhar No', name: 'aadharNo' },
  { label: 'Occupation', name: 'occupation' },
  { label: 'No of Yrs of service', name: 'yearsOfService', type: 'number', step: 'any' },
  { label: 'Designation', name: 'designation' },
  {
    label: 'Resident Status',
    name: 'residentStatus',
    type: 'select',
    options: ['Resident', 'Non-resident'],
  },
  {
    label: 'Gender',
    name: 'gender',
    type: 'select',
    options: ['Female', 'Male', 'Other'],
  },
  {
    label: 'Marital Status',
    name: 'maritalStatus',
    type: 'select',
    options: ['Single', 'Married', 'Divorced', 'Widowed'],
  },
];

const loanFields = [
  { label: 'Eligible Loan Amount', name: 'eligibleLoanAmount', type: 'number' },
  { label: 'Tenure', name: 'tenure', type: 'number', step: '1' },
  { label: 'Interest Rate', name: 'interestRate', type: 'number', step: 'any' },
  { label: 'Instalment Amount', name: 'instalmentAmount', type: 'number' },
  { label: 'Sanction Date', name: 'sanctionDate', type: 'date' },
  { label: 'Expiry Date', name: 'expiryDate', type: 'date' },
  { label: 'Purpose of Loan', name: 'purposeOfLoan' },
];

const incomeFields = [
  { label: 'Gross Income', name: 'grossIncome', type: 'number' },
  { label: 'Deductions', name: 'deductions', type: 'number' },
  { label: 'Net Income', name: 'netIncome', type: 'number' },
  { label: 'Income Source', name: 'incomeSource' },
  { label: 'Additional Income', name: 'additionalIncome', type: 'number' },
  { label: 'No of Dependents', name: 'dependents', type: 'number', step: '1' },
  { label: 'Net Worth', name: 'netWorth', type: 'number' },
  { label: 'CIBIL Score', name: 'cibilScore', type: 'number', step: '1' },
];

const propertyFields = [
  { label: 'Security Value', name: 'securityValue', type: 'number' },
  { label: 'Value as per Valuer', name: 'valueAsPerValuer', type: 'number' },
  { label: 'Valuation Done on', name: 'valuationDoneOn', type: 'date' },
  { label: 'Inspection Done on', name: 'inspectionDoneOn', type: 'date' },
  { label: 'Inspection Done by', name: 'inspectionDoneBy' },
  { label: 'Margin %', name: 'margin', type: 'number', step: 'any' },
  { label: 'Unit/Gala/Flat/Bldg', name: 'unitGalaFlatBldg' },
  { label: 'Street / Area Name', name: 'streetAreaName' },
  { label: 'Landmark', name: 'landmark' },
  { label: 'City', name: 'city' },
  { label: 'State', name: 'state' },
  { label: 'PinCode', name: 'pinCode' },
];

const coApplicantColumns = [
  'Sr',
  'Customer No',
  'Full Name',
  'Membership No',
  'PAN',
  'Aadhar',
  'City',
  'State',
  'Pincode',
  'Occupation',
  'Gross Income',
  'Net Income',
  'Occupation',
];

const documents = ['PAN Card', 'Aadhar Card', 'Bank Statement', 'CIBIL Report'];

function Field({ field }) {
  const id = `sanction-${field.name}`;

  return (
    <label className="sanction-field" htmlFor={id}>
      <span>{field.label}</span>
      {field.type === 'select' ? (
        <select id={id} name={field.name} defaultValue="">
          <option value="" />
          {field.options.map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </select>
      ) : field.type === 'date' ? (
        <SanctionDateField field={field} id={id} />
      ) : (
        <input
          id={id}
          name={field.name}
          type={field.type || 'text'}
          step={field.step}
        />
      )}
    </label>
  );
}

function SanctionDateField({ field, id }) {
  const [value, setValue] = useState('');

  return (
    <LeadDatePicker
      id={id}
      name={field.name}
      label={field.label}
      value={value}
      onChange={setValue}
      calendarStartDate={value}
      className="customer-onboarding-date-picker"
      emptyLabel=""
    />
  );
}

function FieldGrid({ fields, className = '' }) {
  return (
    <div className={`sanction-field-grid${className ? ` ${className}` : ''}`}>
      {fields.map((field) => <Field field={field} key={field.name} />)}
    </div>
  );
}

function Section({ title, icon: Icon, children, className = '' }) {
  return (
    <section className={`sanction-section${className ? ` ${className}` : ''}`}>
      <h2 className="sanction-section-title form-card-title">
        <Icon size={18} color="#167c78" aria-hidden="true" />
        <span>{title}</span>
      </h2>
      {children}
    </section>
  );
}

export default function SanctionPage() {
  return (
    <AppShell title="Sanction">
      <style>{styles}</style>
      <div className="sanction-page">
        <Section title="Customer Basic Details" icon={User} className="sanction-customer-section">
          <FieldGrid fields={customerFields} className="sanction-customer-basic-grid" />
          <h3 className="sanction-subsection-title">
            <User size={16} color="#167c78" aria-hidden="true" />
            <span>Customer Basic Detail</span>
          </h3>
          <FieldGrid fields={customerDetailFields} />
        </Section>

        <Section title="Loan Details" icon={Wallet}>
          <FieldGrid fields={loanFields} />
        </Section>

        <Section title="Income Details" icon={Briefcase}>
          <FieldGrid fields={incomeFields} />
        </Section>

        <Section title="Property Details" icon={Home}>
          <FieldGrid fields={propertyFields.slice(0, 6)} className="sanction-property-grid" />
          <FieldGrid fields={propertyFields.slice(6, 8)} className="sanction-property-wide-grid" />
          <FieldGrid fields={propertyFields.slice(8)} className="sanction-property-address-grid" />
        </Section>

        <Section title="Co-Applicant / Guarantor Details" icon={Users} className="sanction-table-section">
          <div className="sanction-table-scroll">
            <table className="sanction-table sanction-coapplicant-table">
              <thead>
                <tr>
                  {coApplicantColumns.map((column, index) => (
                    <th scope="col" key={`${column}-${index}`}>{column}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[1, 2, 3].map((row) => (
                  <tr key={row}>
                    <td>{row}</td>
                    {coApplicantColumns.slice(1).map((column, index) => (
                      <td key={`${column}-${index}`} />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section title="Document Management" icon={FileText} className="sanction-table-section">
          <div className="sanction-table-scroll">
            <table className="sanction-table sanction-document-table">
              <thead>
                <tr>
                  {['Sr', 'Particulars', 'Documents ID', 'View'].map((column) => (
                    <th scope="col" key={column}>{column}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {documents.map((document, index) => (
                  <tr key={document}>
                    <td>{index + 1}</td>
                    <td>{document}</td>
                    <td />
                    <td>
                      <button
                        className="sanction-view-button"
                        type="button"
                        disabled
                        aria-label={`View ${document}: no document uploaded`}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <div className="sanction-actions">
          <button className="primary-button sanction-approve" type="button">Approve</button>
          <button className="secondary-button sanction-hold" type="button">Hold</button>
        </div>
      </div>
    </AppShell>
  );
}

const styles = `
.los-page-wrap:has(> .sanction-page){display:flex;width:100%;max-width:none;justify-content:center;padding:32px 36px 48px}
.sanction-page{display:grid;width:100%;max-width:none;gap:22px;color:#243039;font-family:'DM Sans',sans-serif}
.sanction-page .sanction-section{min-width:0;margin:0;padding:24px 28px;border:1px solid #dfe7e6;border-radius:10px;background:#fff;box-shadow:0 2px 8px rgba(17,39,45,.03)}
.sanction-customer-section{padding-top:12px!important}
.sanction-page .sanction-customer-section .sanction-section-title{display:none}
.sanction-page .sanction-section-title{display:flex;align-items:center;gap:10px;margin:0 0 18px;padding:0 0 12px;border-bottom:1px solid #edf2f1;color:#173e46;font:700 15px Manrope;text-align:left}
.sanction-field-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px 20px;align-items:start}
.sanction-customer-basic-grid{grid-template-areas:"lead . branch" "customer . effective"}
.sanction-customer-basic-grid .sanction-field:nth-child(1){grid-area:lead}
.sanction-customer-basic-grid .sanction-field:nth-child(2){grid-area:branch}
.sanction-customer-basic-grid .sanction-field:nth-child(3){grid-area:customer}
.sanction-customer-basic-grid .sanction-field:nth-child(4){grid-area:effective}
.sanction-property-wide-grid{grid-template-columns:minmax(0,1fr)}
.sanction-property-address-grid{grid-template-columns:repeat(4,minmax(0,1fr))}
.sanction-property-wide-grid .sanction-field input{width:calc(66.6667% - 6.6667px);max-width:none}
.sanction-property-wide-grid .sanction-field:first-child{gap:8px}
.sanction-field{display:grid;min-width:0;gap:6px;color:#2c4751;font-size:12px;font-weight:600;line-height:normal}
.sanction-field input,.sanction-field select{box-sizing:border-box;width:100%;height:40px;min-height:40px;min-width:0;padding:0 12px;border:1px solid #c6dacf;border-radius:6px;background:#fff;color:#1e3f45;font:12px 'DM Sans',sans-serif;outline:none;transition:border-color .15s,box-shadow .15s}
.sanction-field input:focus,.sanction-field select:focus{border-color:#177e7a;box-shadow:none}
.sanction-field .customer-onboarding-date-picker{width:100%;max-width:none}
.sanction-field .customer-onboarding-date-picker .lead-date-picker-trigger{box-sizing:border-box;width:100%;height:40px;min-height:40px;padding:0 12px;border:1px solid #c6dacf;border-radius:6px;background:#fff;color:#1e3f45;font:12px 'DM Sans',sans-serif}
.sanction-field .customer-onboarding-date-picker .lead-date-picker-trigger:focus{outline:none;border-color:#177e7a;box-shadow:none}
.sanction-page .sanction-subsection-title{display:flex;align-items:center;gap:8px;margin:22px 0 16px;padding:0 0 10px;border:0;border-bottom:1px solid #edf2f1;color:#173e46;font:700 14px Manrope;text-align:left}
.sanction-table-section{padding-bottom:16px}
.sanction-table-scroll{width:100%;overflow-x:auto;border:1px solid #dfe7e6;border-radius:8px;background:#fff}
.sanction-table{width:100%;border-collapse:collapse;color:#1e3f45;font:12px 'DM Sans',sans-serif;text-align:left}
.sanction-table th,.sanction-table td{height:40px;padding:8px 10px;border-right:1px solid #edf2f1;border-bottom:1px solid #edf2f1;white-space:nowrap}
.sanction-table th:last-child,.sanction-table td:last-child{border-right:0}
.sanction-table tbody tr:last-child td{border-bottom:0}
.sanction-table th{background:#f4f7f7;color:#2c4751;font-size:12px;font-weight:600}
.sanction-coapplicant-table th{font-size:10px}
.sanction-table td{background:#fff}
.sanction-coapplicant-table{min-width:1240px;table-layout:fixed}
.sanction-coapplicant-table th:first-child,.sanction-coapplicant-table td:first-child{width:42px;text-align:center}
.sanction-coapplicant-table th:nth-child(2),.sanction-coapplicant-table th:nth-child(4){width:105px}
.sanction-coapplicant-table th:nth-child(3){width:150px}
.sanction-coapplicant-table th:nth-child(5),.sanction-coapplicant-table th:nth-child(6){width:95px}
.sanction-coapplicant-table th:nth-child(7),.sanction-coapplicant-table th:nth-child(8),.sanction-coapplicant-table th:nth-child(9){width:90px}
.sanction-coapplicant-table th:nth-child(10),.sanction-coapplicant-table th:nth-child(13){width:115px}
.sanction-coapplicant-table th:nth-child(11),.sanction-coapplicant-table th:nth-child(12){width:105px}
.sanction-coapplicant-table tbody td:not(:first-child){height:34px}
.sanction-document-table{min-width:560px;table-layout:fixed}
.sanction-document-table th:first-child,.sanction-document-table td:first-child{width:70px;text-align:center}
.sanction-document-table th:nth-child(2){width:38%}
.sanction-document-table th:nth-child(3){width:34%}
.sanction-document-table th:nth-child(4){width:100px;text-align:center}
.sanction-document-table td:last-child{text-align:center}
.sanction-view-button{padding:4px 11px;border:1px solid #c6dacf;border-radius:6px;background:#fff;color:#167c78;font:600 12px 'DM Sans',sans-serif}
.sanction-view-button:disabled{cursor:not-allowed;opacity:.8}
.sanction-actions{display:flex;justify-content:flex-end;gap:14px;padding-top:10px;margin-bottom:40px}
.sanction-actions .primary-button,.sanction-actions .secondary-button{min-width:104px;height:38px;cursor:pointer}
.sanction-actions .primary-button{min-width:140px}
.sanction-actions .secondary-button{min-width:110px}
.sanction-actions .primary-button,.sanction-actions .secondary-button{border:1px solid #368262;background:#368262;color:#fff;box-shadow:0 6px 18px rgba(54,130,98,.18)}
.sanction-actions .primary-button:hover,.sanction-actions .secondary-button:hover{border-color:#2d6e52;background:#2d6e52;color:#fff}
@media(max-width:900px){.los-page-wrap:has(> .sanction-page){padding:32px 24px 40px}.sanction-field-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}.sanction-customer-basic-grid{grid-template-areas:"lead branch" "customer effective"}.sanction-property-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.sanction-property-wide-grid .sanction-field input{width:calc(66.6667% - 5.3333px)}.sanction-property-address-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:560px){.los-page-wrap:has(> .sanction-page){padding:24px 16px 32px}.sanction-page{gap:16px}.sanction-page .sanction-section{padding:20px 18px}.sanction-field-grid{grid-template-columns:minmax(0,1fr);gap:16px}.sanction-customer-basic-grid{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-areas:"lead branch" "customer effective"}.sanction-property-grid{grid-template-columns:minmax(0,1fr)}.sanction-property-wide-grid .sanction-field input{width:100%}.sanction-property-address-grid{grid-template-columns:minmax(0,1fr)}.sanction-actions{justify-content:stretch}.sanction-actions button{flex:1}}
`;
