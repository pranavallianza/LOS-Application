'use client';

import { useEffect, useState } from 'react';
import { useRouter } from '../lib/navigation';
import {
  ChevronLeft,
  ChevronRight,
  Coins,
  Eye,
  Pencil,
  Search,
} from 'lucide-react';
import AppShell from './AppShell';
import Card from './Card';
import PageHeader from './PageHeader';
import LoanDashboardStyles from './LoanDashboardStyles';
import {
  formatAmount,
  formatApplicationDate,
  getApplicationId,
  getCustomerName,
  getStatusClass,
  getStatusLabel,
  normalizeGoldLoanApplication,
} from './GoldLoanApplication';
import { getGoldLoanApplications } from '../services/gold_loan_application';

const PAGE_SIZE = 10;

const formatApplicationIdDisplay = (value) => {
  const raw = String(value || '').trim();
  if (!raw) return 'Not available';

  if (/^GL-/i.test(raw)) {
    const parts = raw.split('-').filter(Boolean);
    if (parts.length >= 3) {
      const [prefix, maybeTs, ...rest] = parts;
      if (/^\d{10,}$/.test(maybeTs)) {
        return `${prefix}-${rest.join('-') || maybeTs}`;
      }
    }
  }

  return raw;
};

function getResponseData(result) {
  return result?.data && typeof result.data === 'object' && !Array.isArray(result.data)
    ? result.data
    : result;
}

function getApplicationRows(result) {
  const data = getResponseData(result);
  const rows = [
    result?.data,
    data?.content,
    data?.items,
    data?.records,
    data?.goldApplications,
    data?.applications,
    result?.content,
    result?.items,
    result?.records,
    result?.goldApplications,
    result?.applications,
  ].find(Array.isArray);

  if (!rows) {
    throw new Error('The gold loan application service returned an unsupported application list.');
  }
  return rows;
}

export default function GoldLoanDashboard() {
  const router = useRouter();
  const [applications, setApplications] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [persistenceError, setPersistenceError] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [totalElements, setTotalElements] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoaded(false);
    setPersistenceError('');

    getGoldLoanApplications({
      page: currentPage - 1,
      size: PAGE_SIZE,
      search: searchTerm,
      signal: controller.signal,
    }).then((result) => {
      const rows = getApplicationRows(result);
      const data = getResponseData(result);
      const total = Number(
        data?.totalElements
          ?? result?.totalElements
          ?? rows.length,
      );
      const pages = Number(
        data?.totalPages
          ?? result?.totalPages
          ?? (Number.isFinite(total) ? Math.ceil(total / PAGE_SIZE) : 1),
      );

      setApplications(rows.map((application) => normalizeGoldLoanApplication(application)));
      setTotalElements(Number.isFinite(total) && total >= 0 ? total : rows.length);
      setPageCount(Number.isFinite(pages) && pages > 0 ? pages : 1);
    }).catch((error) => {
      if (error?.name === 'AbortError' || error?.code === 'ERR_CANCELED') return;
      setApplications([]);
      setPersistenceError(
        error instanceof Error
          ? error.message
          : 'Gold Loan applications could not be loaded.',
      );
    }).finally(() => {
      if (!controller.signal.aborted) setLoaded(true);
    });

    return () => controller.abort();
  }, [currentPage, searchTerm]);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setSearchTerm(searchInput);
      setCurrentPage(1);
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [searchInput]);

  const pageApplications = applications;
  const firstResult = totalElements === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const lastResult = Math.min(currentPage * PAGE_SIZE, totalElements);

  return (
    <AppShell title="Gold Loan Application Management">
      <div className="gold-loan-dashboard">
        {persistenceError && (
          <div className="bank-master-alert" role="alert">{persistenceError}</div>
        )}
        <PageHeader
          title="Gold Loan Application Management"
          description="View and manage Gold Loan applications."
          action={(
            <button
              className="primary-button apply-button"
              type="button"
              onClick={() => router.push('/gold_loan_application/apply')}
            >
              <Coins size={16} aria-hidden="true" />
              Apply for Gold Loan
            </button>
          )}
        />

        <Card className="gold-applications-card">
          <div className="gold-applications-heading">
            <div>
              <h2>Gold Loan Applications</h2>
              <p>Search and review submitted applications.</p>
            </div>
            <span className="gold-live-label">Live API data</span>
          </div>

          <form
            className="gold-search-row"
            onSubmit={(event) => {
              event.preventDefault();
              setSearchTerm(searchInput);
              setCurrentPage(1);
            }}
          >
            <label className="gold-search-field">
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search by application ID, customer, customer ID, or account number"
                aria-label="Search Gold Loan applications"
              />
            </label>
            <button className="gold-search-button" type="submit">
              <Search size={15} aria-hidden="true" />
              Search
            </button>
          </form>

          <div className="gold-results-summary">
            <strong>{totalElements} {totalElements === 1 ? 'application' : 'applications'}</strong>
            <span>Showing {firstResult}-{lastResult} of {totalElements}</span>
          </div>

          <div className="gold-table-scroll">
            <table className="gold-applications-table">
              <thead>
                <tr>
                  <th scope="col">Application ID</th>
                  <th scope="col">Customer Name</th>
                  <th scope="col">Customer ID</th>
                  <th scope="col">Loan Account No.</th>
                  <th scope="col">Loan Amount</th>
                  <th scope="col">Application Date</th>
                  <th scope="col">Branch</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {!loaded ? (
                  <tr>
                    <td className="gold-table-message" colSpan={9} role="status">
                      Loading Gold Loan applications...
                    </td>
                  </tr>
                ) : applications.length === 0 ? (
                  <tr>
                    <td className="gold-table-message" colSpan={9}>
                      {searchTerm
                        ? 'No applications match your search. Try another application ID, customer, customer ID, or account number.'
                        : 'No Gold Loan applications are available yet.'}
                    </td>
                  </tr>
                ) : pageApplications.map((application) => {
                  const id = getApplicationId(application);
                  const displayId = formatApplicationIdDisplay(id);
                  return (
                    <tr key={id}>
                      <td className="gold-application-id" title={displayId}>{displayId}</td>
                      <td title={getCustomerName(application)}>{getCustomerName(application)}</td>
                      <td title={application.customerId || application.goldLoanForm?.customerId || 'Not available'}>
                        {application.customerId || application.goldLoanForm?.customerId || 'Not available'}
                      </td>
                      <td title={application.goldLoanForm?.loanAccountNumber || 'Not available'}>
                        {application.goldLoanForm?.loanAccountNumber || 'Not available'}
                      </td>
                      <td className="gold-loan-amount">
                        {formatAmount(application.amount)}
                      </td>
                      <td>
                        {formatApplicationDate(application.applicationDate || application.createdAt || application.date)}
                      </td>
                      <td title={application.branch || application.goldLoanForm?.branch || 'Not available'}>
                        {application.branch || application.goldLoanForm?.branch || 'Not available'}
                      </td>
                      <td>
                        <span className={`gold-status ${getStatusClass(application.status)}`}>
                          {getStatusLabel(application.status)}
                        </span>
                      </td>
                      <td>
                        <div className="gold-row-actions">
                          <button
                            className="gold-action-button"
                            type="button"
                            onClick={() => router.push(`/gold_loan_application/view/${encodeURIComponent(id)}`)}
                            aria-label={`View Gold Loan application ${displayId}`}
                            title="View application"
                          >
                            <Eye size={16} aria-hidden="true" />
                          </button>
                          <button
                            className="gold-action-button"
                            type="button"
                            onClick={() => router.push(`/gold_loan_application/edit/${encodeURIComponent(id)}`)}
                            aria-label={`Edit Gold Loan application ${displayId}`}
                            title="Edit application"
                          >
                            <Pencil size={15} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {loaded && applications.length > 0 && (
            <div className="gold-pagination" aria-label="Gold Loan application pagination">
              <span className="gold-page-indicator" aria-live="polite">
                Page {currentPage} of {pageCount}
              </span>
              <div className="gold-pagination-buttons">
                <button
                  className="gold-page-button"
                  type="button"
                  onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                  disabled={currentPage === 1}
                  aria-label="Previous page"
                  title="Previous page"
                >
                  <ChevronLeft size={17} aria-hidden="true" />
                </button>
                <button
                  className="gold-page-button"
                  type="button"
                  onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))}
                  disabled={currentPage === pageCount}
                  aria-label="Next page"
                  title="Next page"
                >
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </Card>
      </div>
      <LoanDashboardStyles />
      <style jsx>{`
        .gold-loan-dashboard {
          min-width: 0;
          color: #244e6c;
          font-family: inherit;
          font-size: 12px;
        }

        .gold-loan-dashboard :global(.page-header) {
          margin-top: 0;
          margin-bottom: 14px;
          padding-top: 0;
        }

        .gold-loan-dashboard :global(.page-header h1) {
          margin: 0;
          color: #244e6c;
          font-family: inherit;
          font-size: 23px;
          line-height: 1.2;
        }

        .gold-loan-dashboard :global(.page-header p) {
          color: #526b76;
          font-size: 12px;
        }

        .gold-loan-dashboard :global(.gold-applications-card) {
          min-width: 0;
          padding: 16px;
          border: 1px solid #b5c8d6;
          border-radius: 4px;
          background: #eaf4f8;
        }

        .gold-applications-heading {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
          margin-bottom: 14px;
        }

        .gold-applications-heading h2 {
          margin: 0;
          color: #244e6c;
          font-family: inherit;
          font-size: 16px;
          font-weight: 700;
        }

        .gold-applications-heading p {
          margin: 5px 0 0;
          color: #526b76;
          font-size: 11px;
        }

        .gold-live-label {
          flex: 0 0 auto;
          padding: 5px 9px;
          border: 1px solid #b5c8d6;
          border-radius: 3px;
          color: #244e6c;
          background: #f7fbff;
          font-size: 10px;
          font-weight: 600;
        }

        .gold-search-row {
          display: flex;
          align-items: stretch;
          gap: 9px;
          margin-bottom: 14px;
        }

        .gold-search-field {
          min-width: 0;
          min-height: 39px;
          flex: 1;
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 0 11px;
          border: 1px solid #b5c8d6;
          border-radius: 3px;
          color: #526b76;
          background: #f7fbff;
        }

        .gold-search-field:focus-within {
          border-color: #315f80;
          box-shadow: 0 0 0 2px #315f8026;
        }

        .gold-search-field input {
          width: 100%;
          min-width: 0;
          height: 37px;
          padding: 0;
          border: 0;
          outline: 0;
          color: #244e6c;
          background: transparent;
          font-size: 12px;
        }

        .gold-search-field input::placeholder {
          color: #718797;
        }

        .gold-search-button {
          min-height: 39px;
          flex: 0 0 auto;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          padding: 0 15px;
          border: 1px solid #315f80;
          border-radius: 3px;
          color: #fff;
          background: #315f80;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
        }

        .gold-search-button:hover {
          border-color: #244b67;
          background: #244b67;
        }

        .gold-results-summary {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 10px;
          color: #526b76;
          font-size: 11px;
        }

        .gold-results-summary strong {
          color: #244e6c;
          font-size: 12px;
        }

        .gold-table-scroll {
          width: 100%;
          overflow-x: auto;
          border: 1px solid #b5c8d6;
          border-radius: 3px;
          background: #fff;
        }

        .gold-applications-table {
          width: 100%;
          min-width: 1120px;
          border-collapse: separate;
          border-spacing: 0;
          text-align: left;
        }

        .gold-applications-table th {
          height: 40px;
          padding: 0 11px;
          border-bottom: 1px solid #b5c8d6;
          color: #244e6c;
          background: #d6e8f4;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0;
          text-transform: none;
          white-space: nowrap;
        }

        .gold-applications-table td {
          max-width: 210px;
          height: 47px;
          padding: 0 11px;
          border-bottom: 1px solid #d7e2e8;
          color: #244e6c;
          font-size: 11px;
          font-weight: 500;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .gold-applications-table tbody tr:last-child td {
          border-bottom: 0;
        }

        .gold-applications-table tbody tr:hover {
          background: #f7fbff;
        }

        .gold-applications-table .gold-application-id {
          color: #315f80;
          font-weight: 700;
        }

        .gold-applications-table .gold-loan-amount {
          color: #244e6c;
          font-weight: 700;
        }

        .gold-status {
          display: inline-flex;
          align-items: center;
          min-height: 23px;
          padding: 3px 8px;
          border-radius: 3px;
          color: #617377;
          background: #eef2f2;
          font-size: 11px;
          font-weight: 700;
        }

        .gold-status.approved,
        .gold-status.disbursed {
          color: #31815e;
          background: #e7f3eb;
        }

        .gold-status.pending,
        .gold-status.awaiting-kyc,
        .gold-status.returned {
          color: #a16f35;
          background: #fbf1e2;
        }

        .gold-status.under-review {
          color: #4d7c9f;
          background: #eaf1f7;
        }

        .gold-status.rejected {
          color: #a95757;
          background: #faeaea;
        }

        .gold-row-actions {
          display: flex;
          align-items: center;
          gap: 5px;
        }

        .gold-action-button,
        .gold-page-button {
          width: 29px;
          height: 29px;
          display: inline-grid;
          place-items: center;
          border: 1px solid #b5c8d6;
          border-radius: 3px;
          color: #315f80;
          background: #fff;
          cursor: pointer;
        }

        .gold-action-button:hover,
        .gold-page-button:hover:not(:disabled) {
          border-color: #315f80;
          color: #244b67;
          background: #eaf4f8;
        }

        .gold-table-message {
          height: 105px !important;
          max-width: none !important;
          color: #526b76 !important;
          text-align: center;
          white-space: normal !important;
        }

        .gold-pagination {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 12px;
          padding-top: 12px;
          color: #526b76;
          font-size: 11px;
        }

        .gold-page-indicator {
          margin-right: 2px;
          color: #244e6c;
          font-weight: 600;
          white-space: nowrap;
        }

        .gold-pagination-buttons {
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .gold-page-button:disabled {
          cursor: not-allowed;
          opacity: .48;
        }

        .gold-action-button:focus-visible,
        .gold-page-button:focus-visible,
        .gold-search-button:focus-visible {
          outline: 2px solid #315f8055;
          outline-offset: 2px;
        }

        .gold-loan-dashboard :global(.apply-button) {
          border-color: #315f80 !important;
          background: #315f80 !important;
          border-radius: 3px;
          font-family: inherit;
        }

        .gold-loan-dashboard :global(.apply-button:hover) {
          border-color: #244b67 !important;
          background: #244b67 !important;
        }

        .gold-loan-dashboard :global(.apply-button:focus-visible) {
          outline: 2px solid #315f8055;
          outline-offset: 2px;
        }

        @media (max-width: 640px) {
          .gold-loan-dashboard :global(.gold-applications-card) {
            padding: 13px;
          }

          .gold-applications-heading {
            flex-direction: column;
            gap: 9px;
          }

          .gold-search-row {
            align-items: stretch;
          }

          .gold-search-button {
            padding: 0 11px;
          }

          .gold-pagination {
            justify-content: space-between;
          }
        }
      `}</style>
    </AppShell>
  );
}
