'use client';

import { useEffect, useState } from 'react';
import { useRouter } from '../lib/navigation';
import {
  Banknote,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Eye,
  FilePlus2,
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

function getCount(value, fallback) {
  const count = Number(value);
  return Number.isFinite(count) && count >= 0 ? count : fallback;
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
  const [counts, setCounts] = useState({ approved: 0, disbursed: 0 });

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
      setCounts({
        approved: getCount(data?.counts?.approved ?? result?.counts?.approved, rows.filter(
          (application) => String(application.status || '').toLowerCase() === 'approved',
        ).length),
        disbursed: getCount(data?.counts?.disbursed ?? result?.counts?.disbursed, rows.filter(
          (application) => String(application.status || '').toLowerCase() === 'disbursed',
        ).length),
      });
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

  const metrics = [
    { label: 'Total No. of Applications', value: totalElements, icon: FilePlus2, tone: 'teal' },
    { label: 'Approved Applications', value: counts.approved, icon: CheckCircle2, tone: 'green' },
    { label: 'Disbursed Applications', value: counts.disbursed, icon: Banknote, tone: 'blue' },
  ];

  const pageApplications = applications;

  return (
    <AppShell title="Gold Loan Dashboard">
      <div className="loan-dashboard">
        {persistenceError && (
          <div className="bank-master-alert" role="alert">{persistenceError}</div>
        )}
        <PageHeader
          title="Gold Loan Dashboard"
          description="Review application progress and manage gold-loan requests."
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

        <section className="loan-metrics" aria-label="Gold Loan application summary">
          {metrics.map(({ label, value, icon: Icon, tone }) => (
            <Card className="loan-metric-card" key={label}>
              <div className={`loan-metric-icon ${tone}`}>
                <Icon size={19} aria-hidden="true" />
              </div>
              <div>
                <p>{label}</p>
                <strong>{value}</strong>
              </div>
            </Card>
          ))}
        </section>

        <Card className="loan-table-card">
          <div className="loan-table-heading">
            <div><h2>Gold Loan Applications</h2></div>
            <span className="sample-data-label">Live API data</span>
          </div>

          <form
            className="loan-search-row"
            onSubmit={(event) => {
              event.preventDefault();
              setSearchTerm(searchInput);
              setCurrentPage(1);
            }}
          >
            <label className="loan-search">
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search by application ID, customer, customer ID, or account number"
                aria-label="Search Gold Loan applications"
              />
            </label>
            <button className="secondary-button loan-search-button" type="submit">
              <Search size={15} aria-hidden="true" />
              Search
            </button>
          </form>

          {!loaded ? (
            <div className="loan-table-message" role="status">Loading Gold Loan applications...</div>
          ) : applications.length === 0 ? (
            <div className="loan-table-message">
              <FilePlus2 size={22} aria-hidden="true" />
              <strong>
                {!searchTerm
                  ? 'No Gold Loan applications yet'
                  : 'No applications match your search'}
              </strong>
              <span>
                {!searchTerm
                  ? 'Applications will appear here when they are available.'
                  : 'Try another application ID, customer name, customer ID, or account number.'}
              </span>
            </div>
          ) : (
            <>
              <div className="loan-applications-list">
                {pageApplications.map((application, index) => {
                  const id = getApplicationId(application);
                  const displayId = formatApplicationIdDisplay(id);
                  return (
                    <article className="loan-application-row" key={id}>
                      <div className="loan-application-row-heading">
                        <div className="loan-application-row-title">
                          <span className="loan-row-number">
                            {(currentPage - 1) * PAGE_SIZE + index + 1}
                          </span>
                          <div>
                            <span className="loan-row-label">Application ID</span>
                            <strong className="application-id">{displayId}</strong>
                          </div>
                        </div>
                        <div className="loan-application-row-actions">
                          <span className={`loan-status ${getStatusClass(application.status)}`}>
                            {getStatusLabel(application.status)}
                          </span>
                          <div className="application-actions">
                            <button
                              className="application-action-button"
                              type="button"
                              onClick={() => router.push(`/gold_loan_application/view/${encodeURIComponent(id)}`)}
                              aria-label={`View Gold Loan application ${displayId}`}
                              title="View application"
                            >
                              <Eye size={16} aria-hidden="true" />
                            </button>
                            <button
                              className="application-action-button"
                              type="button"
                              onClick={() => router.push(`/gold_loan_application/edit/${encodeURIComponent(id)}`)}
                              aria-label={`Edit Gold Loan application ${displayId}`}
                              title="Edit application"
                            >
                              <Pencil size={15} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>
                      <dl className="loan-application-details">
                        <div>
                          <dt>Customer Name</dt>
                          <dd>{getCustomerName(application)}</dd>
                        </div>
                        <div>
                          <dt>Customer ID</dt>
                          <dd>{application.customerId || application.goldLoanForm?.customerId || 'Not available'}</dd>
                        </div>
                        <div>
                          <dt>Loan Account Number</dt>
                          <dd>{application.goldLoanForm?.loanAccountNumber || 'Not available'}</dd>
                        </div>
                        <div>
                          <dt>Loan Amount</dt>
                          <dd className="loan-amount">{formatAmount(application.amount)}</dd>
                        </div>
                        <div>
                          <dt>Application Date</dt>
                          <dd>{formatApplicationDate(application.applicationDate || application.createdAt || application.date)}</dd>
                        </div>
                        <div>
                          <dt>Branch</dt>
                          <dd>{application.branch || application.goldLoanForm?.branch || 'Not available'}</dd>
                        </div>
                      </dl>
                    </article>
                  );
                })}
              </div>

              <div className="loan-pagination" aria-label="Gold Loan application pagination">
                <div className="loan-pagination-controls">
                  <span className="loan-page-indicator" aria-live="polite">Page {currentPage} of {pageCount}</span>
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                    disabled={currentPage === 1}
                    aria-label="Previous page"
                  >
                    <ChevronLeft size={15} aria-hidden="true" />
                    Previous
                  </button>
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))}
                    disabled={currentPage === pageCount}
                    aria-label="Next page"
                  >
                    Next
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </>
          )}

          {loaded && applications.length > 0 && (
            <p className="data-note">
              These records come from the Gold Loan application service.
            </p>
          )}
        </Card>
      </div>
      <LoanDashboardStyles />
      <style jsx>{`
        .loan-dashboard {
          min-width: 0;
          font-size: 12px;
        }

        .loan-dashboard :global(.page-header) {
          margin-top: 0;
          margin-bottom: 12px;
          padding-top: 0;
        }

        .loan-dashboard :global(.page-header h1) {
          margin: 0;
          font-size: 24px;
          line-height: 1.2;
        }

        .loan-dashboard :global(.loan-metrics) {
          gap: 12px;
          margin-bottom: 14px;
        }

        .loan-dashboard :global(.loan-metric-card.card) {
          display: grid;
          grid-template-columns: 36px minmax(0, 1fr);
          align-items: center;
          gap: 10px;
          min-height: 72px;
          padding: 12px 14px;
          border-radius: 10px;
        }

        .loan-dashboard :global(.loan-metric-icon) {
          width: 36px;
          height: 36px;
          border-radius: 9px;
        }

        .loan-dashboard :global(.loan-metric-card p) {
          margin: 0 0 2px;
          font-size: 11px;
          line-height: 1.25;
        }

        .loan-dashboard :global(.loan-metric-card strong) {
          font-size: 20px;
          line-height: 1.1;
        }

        .loan-dashboard :global(.loan-table-card.card) {
          padding: 14px;
          border-radius: 10px;
        }

        .loan-dashboard :global(.loan-table-heading) {
          margin-bottom: 10px;
          gap: 10px;
        }

        .loan-dashboard :global(.loan-table-heading h2) {
          margin: 0;
          font-size: 15px;
        }

        .loan-dashboard :global(.sample-data-label),
        .loan-dashboard :global(.data-note),
        .loan-dashboard :global(.loan-table-message) {
          font-size: 11px;
        }

        .loan-dashboard :global(.loan-search-row) {
          gap: 8px;
          margin-bottom: 10px;
        }

        .loan-dashboard :global(.loan-search) {
          min-height: 36px;
          padding: 0 10px;
          gap: 8px;
        }

        .loan-dashboard :global(.loan-search input) {
          height: 34px;
          font-size: 12px;
        }

        .loan-dashboard :global(.loan-search-button) {
          min-height: 36px;
          padding: 0 12px;
          font-size: 12px;
        }

        .loan-dashboard :global(.loan-application-row) {
          padding: 12px;
        }

        .loan-dashboard :global(.loan-application-details) {
          grid-template-columns: repeat(6, minmax(0, 1fr));
          gap: 8px;
        }

        .loan-dashboard :global(.loan-application-details > div) {
          padding: 8px;
        }

        .loan-dashboard :global(.application-actions) {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
        }

        .loan-dashboard :global(.application-action-button) {
          width: 28px;
          height: 28px;
        }

        .loan-pagination {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 12px;
          padding: 12px 0 0;
          color: #718185;
          font-size: 11px;
        }

        .loan-pagination-controls {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-left: auto;
        }

        .loan-page-indicator {
          font-weight: 600;
          color: #5f7075;
          white-space: nowrap;
        }

        .loan-pagination button {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          min-height: 32px;
          padding: 0 10px;
          font-size: 11px;
        }

        .loan-pagination button:disabled {
          cursor: not-allowed;
          opacity: 0.5;
        }

        @media (max-width: 900px) {
          .loan-dashboard :global(.loan-application-details) {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
        }

        @media (max-width: 640px) {
          .loan-pagination {
            justify-content: flex-start;
          }

          .loan-pagination-controls {
            width: 100%;
            justify-content: space-between;
            margin-left: 0;
            flex-wrap: wrap;
          }

          .loan-dashboard :global(.loan-application-row-heading) {
            align-items: flex-start;
            flex-direction: column;
          }

          .loan-dashboard :global(.loan-application-row-actions) {
            width: 100%;
            justify-content: space-between;
          }

          .loan-dashboard :global(.loan-application-details) {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
      `}</style>
    </AppShell>
  );
}
