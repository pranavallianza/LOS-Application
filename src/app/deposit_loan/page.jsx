'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, Eye, Pencil, Plus, Search } from 'lucide-react';
import AppShell from '../../components/AppShell';
import { getDepositLoanApplications } from '../../services/deposit_loan';
import './deposit-loan.css';

const PAGE_SIZE = 10;

function unwrapRecord(result) {
  const data = result?.data ?? result;
  return data?.fdApplication ?? data?.depositLoanApplication ?? data?.application ?? data;
}

function getApplicationId(record) {
  const row = unwrapRecord(record) ?? {};
  return String(row.fdApplicationId ?? row.id ?? row.applicationId ?? row._id ?? '').trim();
}

function getRows(result) {
  const data = result?.data ?? result;
  const rows = data?.content ?? data?.fdApplications ?? data?.applications ?? data?.data ?? data;
  return Array.isArray(rows) ? rows : [];
}

function getResponseData(result) {
  return result?.data ?? result ?? {};
}

function getDisplayValue(record, section, key) {
  const row = unwrapRecord(record) ?? {};
  return row?.[section]?.[key] ?? row?.[key] ?? '';
}

function formatDate(value) {
  if (!value) return 'Not available';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

export default function DepositLoanPage() {
  const router = useRouter();
  const [applications, setApplications] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);

  useEffect(() => {
    const controller = new AbortController();
    setLoaded(false);
    setError('');

    getDepositLoanApplications({
      page: currentPage - 1,
      size: PAGE_SIZE,
      search: searchInput,
      signal: controller.signal,
    }).then((result) => {
      const data = getResponseData(result);
      const rows = getRows(result);
      const pages = Number(data?.totalPages ?? result?.totalPages);
      setApplications(rows);
      setPageCount(Number.isFinite(pages) && pages > 0 ? pages : 1);
    }).catch((requestError) => {
      if (requestError?.name === 'AbortError' || requestError?.code === 'ERR_CANCELED') return;
      setApplications([]);
      setError(requestError instanceof Error ? requestError.message : 'Deposit loan applications could not be loaded.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoaded(true);
    });

    return () => controller.abort();
  }, [currentPage, searchInput]);

  const openApplication = (mode, record) => {
    const id = getApplicationId(record);
    if (!id) {
      setError('This deposit loan application does not have a valid ID.');
      return;
    }
    window.sessionStorage.setItem('depositLoanApplication', JSON.stringify(record));
    router.push(`/deposit_loan/apply.jsx?mode=${mode}&id=${encodeURIComponent(id)}`);
  };

  return (
    <AppShell title="Deposit Loan Customers">
      <main className="deposit-loan-page dl-register">
        <header className="dl-list-heading">
          <h1>Deposit Loan Customers</h1>
          <button className="dl-button dl-primary dl-add-button" type="button" onClick={() => router.push('/deposit_loan/apply.jsx')}>
            <Plus size={17} aria-hidden="true" /> Apply Loan Deposit Customer
          </button>
        </header>

        {error && <div className="bank-master-alert" role="alert">{error}</div>}
        <section className="dl-list-panel" aria-label="Deposit loan customers">
          <div className="dl-list-toolbar">
            <label className="dl-search">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                placeholder="Search customer or account"
                aria-label="Search deposit loan customers"
                value={searchInput}
                onChange={(event) => {
                  setSearchInput(event.target.value);
                  setCurrentPage(1);
                }}
              />
            </label>
          </div>
          <div className="dl-list-overflow">
            <table className="dl-list-table">
              <thead>
                <tr>
                  <th>Customer No.</th>
                  <th>Customer Name</th>
                  <th>Account No.</th>
                  <th>Branch</th>
                  <th>Loan Amount</th>
                  <th>Effective Date</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loaded && applications.map((record) => {
                  const id = getApplicationId(record);
                  const customerName = [getDisplayValue(record, 'accountInfo', 'firstName'), getDisplayValue(record, 'accountInfo', 'middleName'), getDisplayValue(record, 'accountInfo', 'lastName')].filter(Boolean).join(' ');
                  return (
                    <tr key={id || `${customerName}-${getDisplayValue(record, 'accountInfo', 'customerNo')}`}>
                      <td>{getDisplayValue(record, 'accountInfo', 'customerNo') || 'Not available'}</td>
                      <td>{customerName || getDisplayValue(record, 'accountInfo', 'accountNameType') || 'Not available'}</td>
                      <td>{getDisplayValue(record, 'accountInfo', 'accountNo') || 'Not available'}</td>
                      <td>{getDisplayValue(record, 'accountInfo', 'branch') || 'Not available'}</td>
                      <td>{getDisplayValue(record, 'limit', 'sanctionedLimit') || getDisplayValue(record, 'repayment', 'loanAmount') || 'Not available'}</td>
                      <td>{formatDate(getDisplayValue(record, 'accountInfo', 'accountOpeningDate'))}</td>
                      <td>{getDisplayValue(record, 'accountInfo', 'accountStatus') || 'Not available'}</td>
                      <td className="dl-action-cell">
                        <button type="button" className="dl-action-button" onClick={() => openApplication('view', record)} aria-label={`View deposit loan application ${id}`} title="View application"><Eye size={15} aria-hidden="true" /></button>
                        <button type="button" className="dl-action-button" onClick={() => openApplication('edit', record)} aria-label={`Edit deposit loan application ${id}`} title="Edit application"><Pencil size={14} aria-hidden="true" /></button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {loaded && applications.length === 0 && <div className="dl-empty-state"><strong>No deposit loan applications found</strong><span>Apply for a deposit loan customer to create the first record.</span></div>}
          {!loaded && <div className="dl-empty-state"><strong>Loading applications...</strong></div>}
          {loaded && applications.length > 0 && (
            <div className="dl-pagination">
              <span>Page {currentPage} of {pageCount}</span>
              <button type="button" className="dl-button dl-secondary" onClick={() => setCurrentPage((page) => Math.max(1, page - 1))} disabled={currentPage === 1}><ChevronLeft size={15} aria-hidden="true" /> Previous</button>
              <button type="button" className="dl-button dl-secondary" onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))} disabled={currentPage === pageCount}>Next <ChevronRight size={15} aria-hidden="true" /></button>
            </div>
          )}
        </section>
      </main>
    </AppShell>
  );
}
