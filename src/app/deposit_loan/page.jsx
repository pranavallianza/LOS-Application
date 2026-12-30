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

export default function DepositLoanPage() {
  const router = useRouter();
  const [applications, setApplications] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchDraft, setSearchDraft] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [totalApplications, setTotalApplications] = useState(0);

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
      const reportedTotal = Number(data?.totalElements ?? data?.totalCount ?? data?.total);
      const estimatedTotal = pages > 1
        ? (pages - 1) * PAGE_SIZE + rows.length
        : rows.length;
      setTotalApplications(
        Number.isFinite(reportedTotal) && reportedTotal >= 0
          ? reportedTotal
          : estimatedTotal,
      );
    }).catch((requestError) => {
      if (requestError?.name === 'AbortError' || requestError?.code === 'ERR_CANCELED') return;
      setApplications([]);
      setPageCount(1);
      setTotalApplications(0);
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
    <AppShell title="Deposit Loan">
      <main className="deposit-loan-page dl-register">
        {error && <div className="bank-master-alert" role="alert">{error}</div>}
        <section className="dl-list-panel" aria-label="Deposit loan customers">
          <header className="dl-list-heading">
            <div>
              <h1>Deposit Loan Management</h1>
              <p>Manage deposit loan customer applications</p>
            </div>
            <button className="dl-button dl-primary dl-add-button" type="button" onClick={() => router.push('/deposit_loan/apply.jsx')}>
              <Plus size={20} aria-hidden="true" /> Apply Loan Deposit Customer
            </button>
          </header>

          <form
            className="dl-dashboard-filters"
            aria-label="Application filters"
            onSubmit={(event) => {
              event.preventDefault();
              setSearchInput(searchDraft.trim());
              setCurrentPage(1);
            }}
          >
            <label className="dl-filter-field" htmlFor="deposit-loan-search">
              <span>Search applications</span>
              <span className="dl-search">
                <Search size={18} aria-hidden="true" />
                <input
                  id="deposit-loan-search"
                  type="search"
                  placeholder="Search by customer ID, customer name, or account number..."
                  aria-label="Search deposit loan applications"
                  value={searchDraft}
                  onChange={(event) => setSearchDraft(event.target.value)}
                />
              </span>
            </label>
            <button className={`dl-search-submit${searchDraft.trim() ? ' is-active' : ''}`} type="submit">
              <Search size={18} aria-hidden="true" /> Search
            </button>
          </form>
          <div className="dl-results-meta">
            <strong>{totalApplications} {totalApplications === 1 ? 'application' : 'applications'}</strong>
            <span>Search by customer ID, customer name, or account number.</span>
          </div>
          <div className="dl-list-overflow">
            <table className="dl-list-table">
              <thead>
                <tr>
                  <th>Sr. No.</th>
                  <th>Customer No.</th>
                  <th>Customer Name</th>
                  <th>Account No.</th>
                  <th>Branch</th>
                  <th>Loan Amount</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loaded && applications.map((record, index) => {
                  const id = getApplicationId(record);
                  const customerName = [getDisplayValue(record, 'accountInfo', 'firstName'), getDisplayValue(record, 'accountInfo', 'middleName'), getDisplayValue(record, 'accountInfo', 'lastName')].filter(Boolean).join(' ');
                  const status = String(getDisplayValue(record, 'accountInfo', 'accountStatus') || 'Not available');
                  const statusClass = status.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
                  return (
                    <tr key={id || `${customerName}-${getDisplayValue(record, 'accountInfo', 'customerNo')}`}>
                      <td>{(currentPage - 1) * PAGE_SIZE + index + 1}</td>
                      <td>{getDisplayValue(record, 'accountInfo', 'customerNo') || 'Not available'}</td>
                      <td>{customerName || getDisplayValue(record, 'accountInfo', 'accountNameType') || 'Not available'}</td>
                      <td>{getDisplayValue(record, 'accountInfo', 'accountNo') || 'Not available'}</td>
                      <td>{getDisplayValue(record, 'accountInfo', 'branch') || 'Not available'}</td>
                      <td>{getDisplayValue(record, 'limit', 'sanctionedLimit') || getDisplayValue(record, 'repayment', 'loanAmount') || 'Not available'}</td>
                      <td><span className={`dl-status-badge status-${statusClass}`}>{status}</span></td>
                      <td className="dl-action-cell">
                        <button type="button" className="dl-action-button" onClick={() => openApplication('view', record)} aria-label={`View deposit loan application ${id}`} title="View application"><Eye size={15} aria-hidden="true" /></button>
                        <button type="button" className="dl-action-button" onClick={() => openApplication('edit', record)} aria-label={`Edit deposit loan application ${id}`} title="Edit application"><Pencil size={14} aria-hidden="true" /></button>
                      </td>
                    </tr>
                  );
                })}
                {loaded && applications.length === 0 && (
                  <tr><td className="dl-table-empty" colSpan={8}>No deposit loan applications found.</td></tr>
                )}
                {!loaded && (
                  <tr><td className="dl-table-empty" colSpan={8}>Loading applications...</td></tr>
                )}
              </tbody>
            </table>
          </div>
          {loaded && applications.length > 0 && (
            <div className="dl-pagination">
              <span>Showing {totalApplications ? (currentPage - 1) * PAGE_SIZE + 1 : 0}–{Math.min(currentPage * PAGE_SIZE, totalApplications)} of {totalApplications}</span>
              <div className="dl-pagination-controls">
                <button type="button" className="dl-page-button" onClick={() => setCurrentPage((page) => Math.max(1, page - 1))} disabled={currentPage === 1} aria-label="Previous page" title="Previous page"><ChevronLeft size={15} aria-hidden="true" /></button>
                <strong>{currentPage} / {pageCount}</strong>
                <button type="button" className="dl-page-button" onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))} disabled={currentPage === pageCount} aria-label="Next page" title="Next page"><ChevronRight size={15} aria-hidden="true" /></button>
              </div>
            </div>
          )}
        </section>
      </main>
    </AppShell>
  );
}
