'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import AppShell from '../../../components/AppShell';
import '../deposit-loan.css';

const tabs = ['Account Info', 'Nomination', 'Security Details', 'Limit', 'Repayment', 'Basic Details', 'Disbursement Details'];
const select = (label, options = []) => ({ label, type: 'select', options });
const text = (label, placeholder = '') => ({ label, placeholder });
const date = (label) => ({ label, type: 'date' });

function Field({ field, wide = false }) {
  const id = `deposit-${field.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return <label className={`dl-field${wide ? ' dl-wide' : ''}`} htmlFor={id}>
    <span>{field.label}</span>
    {field.type === 'select' ? <select id={id} defaultValue=""><option value="">-- Select --</option>{field.options.map((item) => <option key={item}>{item}</option>)}</select> : <input id={id} type={field.type === 'date' ? 'date' : 'text'} placeholder={field.placeholder || (field.type === 'date' ? 'DD/MM/YYYY' : '')} />}
  </label>;
}

function Grid({ fields, className = '' }) { return <div className={`dl-grid ${className}`.trim()}>{fields.map((field) => <Field key={field.label} field={field} wide={field.wide} />)}</div>; }

function DataTable({ columns, rows, setRows, addLabel }) {
  const add = () => setRows((current) => [...current, Object.fromEntries(columns.map((column) => [column, '']))]);
  return <section className="dl-table-wrap">
    {addLabel && <div className="dl-table-actions"><button type="button" className="dl-button dl-secondary" onClick={add}>+ {addLabel}</button><button type="button" className="dl-button dl-secondary" onClick={() => setRows((current) => current.length > 1 ? current.slice(0, -1) : current)}>Remove last row</button></div>}
    <div className="dl-overflow"><table className="dl-table"><thead><tr><th>Sr</th>{columns.map((column) => <th key={column}>{column}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index}><td>{index + 1}</td>{columns.map((column) => <td key={column}>{/date/i.test(column) ? <input aria-label={column} type="date" /> : /frequency|relation|status|type/i.test(column) ? <select aria-label={column}><option>-- Select --</option>{(column.includes('Frequency') ? ['Monthly', 'Quarterly', 'Half-yearly', 'Yearly'] : []).map((item) => <option key={item}>{item}</option>)}</select> : /upload/i.test(column) ? <input aria-label={column} type="file" /> : <input aria-label={column} type="text" />}</td>)}</tr>)}</tbody></table></div>
  </section>;
}

const initialRows = (columns) => [Object.fromEntries(columns.map((column) => [column, '']))];

export default function DepositLoanPage() {
  const [activeTab, setActiveTab] = useState(tabs[0]);
  const nomineeColumns = ['Full Name', 'Relation', 'Date of Birth', 'Name of the Guardian (if nominee is minor)', 'Place', 'Documents', 'Upload', 'Mobile', '% of Share'];
  const securityColumns = ['Security Type', 'Security Description', 'Account No', 'Deposit Date', 'Deposit Amount', 'Int Rate', 'Maturity Value', 'Maturity Date', 'Margin', 'Sanctioned Amount', 'Status'];
  const repaymentColumns = ['Loan Amount', 'Instalment Start Date', 'Rate of Interest', 'Instalment Frequency', 'No. of Instalments', 'Instalment Amount'];
  const [nominees, setNominees] = useState(() => initialRows(nomineeColumns));
  const [securities, setSecurities] = useState(() => initialRows(securityColumns));
  const [repayments, setRepayments] = useState(() => initialRows(repaymentColumns));
  const common = <div className="dl-common"><Field field={select('Branch', ['001 - Head Office', '002 - Main Branch'])} /><Field field={date('Effective Date')} /></div>;
  const accountFields = [text('Customer No'), text('Account No', 'New account: leave blank'), select('Product Code', ['Deposit Loan']), text('Product Name'), select('Scheme Code'), text('Scheme Name'), select('A/c Name'), text('First Name'), text('Middle Name'), text('Last Name'), select('Alias Type'), text('Alias Name'), text('Customer Type', 'Set by the system'), select('Mode of Operation'), text('Account Type', 'Set by the system'), select('Freeze Type'), text('Freeze Reason'), text('Account Status', 'Set by the system'), text('PAN No'), select('Collect Charges'), select('Statement Frequency'), select('Allow Sweep'), date('Next Printing Date'), select('Base CCY'), date('Last Transaction Date'), text('Relationship Manager Code'), text('Relationship Manager Name'), select('HNI Indicator')];
  const limitFields = [text('Name', '', true), text('Sanctioned Limit'), text('CIBIL Score'), date('Sanctioned Date'), text('Sanctioning Authority'), text('Interest Rate %'), text('Offset Rate %'), text('Total Interest Rate %'), select('EMI Date Fixed'), select('Bullet Payment'), select('EMI [Y/N]'), text('Instalment Amount'), text('Tenure (months)'), select('Moratorium [Y/N]'), text('Moratorium Period (months)'), select('Moratorium from (month)'), text('Moratorium to (month)'), select('Moratorium Principal'), select('Moratorium Interest'), date('Instalment Start Date'), date('Instalment End Date'), date('Expiry Date'), select('Asset Classification'), select('Rescheduled [Y/N]')];
  const basicFields = [text('Name', '', true), text('Sanctioned Limit'), select('Term Code'), select('Borrower Category'), select('Weaker Section'), select('Weaker Category'), select('Women Category'), select('Priority Sector'), select('Priority Category'), select('Priority Sub Category'), text('Purpose Code'), text('Purpose Sub Code'), select('Type of Advance'), select('Nature of Advance'), select('Industry Type'), select('NPA Frequency'), select('Industry Sub Type'), select('Secured')];
  const disbursementFields = [text('Link Account ID'), select('Branch'), text('Sanction Amount'), date('Effective Date'), select('Disbursement Mode')];

  const activeIndex = tabs.indexOf(activeTab);
  const isLastTab = activeIndex === tabs.length - 1;

  return <AppShell title="Deposit Loan Account Creation"><main className="deposit-loan-page dl-application">
    <div className="dl-application-topbar"><h1>Deposit Loan Account Creation</h1><Link href="/deposit_loan" className="dl-back-button"><ArrowLeft size={16} aria-hidden="true" /> Back</Link></div>
    <nav className="dl-tabs" aria-label="Account sections">{tabs.map((tab) => <button type="button" key={tab} className={tab === activeTab ? 'active' : ''} onClick={() => setActiveTab(tab)}>{tab}</button>)}</nav>
    <section className="dl-panel"><div className="dl-panel-heading"><div><h2>{activeTab}</h2><p>Enter the details for this section.</p></div>{common}</div>
      {activeTab === 'Account Info' && <><Grid fields={accountFields} /><p className="dl-note">Product availability and account defaults are configured by your administrator.</p></>}
      {activeTab === 'Nomination' && <><Grid fields={[text('Customer No'), text('Name', '', true)]} /><DataTable columns={nomineeColumns} rows={nominees} setRows={setNominees} addLabel="Add Nominee Details" /></>}
      {activeTab === 'Security Details' && <><Grid fields={[text('Security ID'), text('Account ID')]} /><DataTable columns={securityColumns} rows={securities} setRows={setSecurities} addLabel="Add Security Details" /></>}
      {activeTab === 'Limit' && <Grid fields={limitFields} className="dl-limit-grid" />}
      {activeTab === 'Repayment' && <><Grid fields={[text('Loan Amount')]} /><DataTable columns={repaymentColumns} rows={repayments} setRows={setRepayments} addLabel="Add instalment" /></>}
      {activeTab === 'Basic Details' && <Grid fields={basicFields} className="dl-basic-grid" />}
      {activeTab === 'Disbursement Details' && <Grid fields={disbursementFields} />}
      {activeTab === 'Limit' && <div className="dl-panel-footer"><button className="dl-button dl-secondary" type="button">OK</button></div>}
    </section><footer className="dl-footer"><button className="dl-button dl-primary" type="button" onClick={() => { if (!isLastTab) setActiveTab(tabs[activeIndex + 1]); }}>{isLastTab ? 'Submit' : 'Save and Continue'}</button></footer>
  </main></AppShell>;
}
