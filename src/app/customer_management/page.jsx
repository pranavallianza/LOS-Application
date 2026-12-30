'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  FilePlus2,
  Pencil,
  Search,
  Trash2,
  UsersRound,
  X,
} from 'lucide-react';
import AppShell from '../../components/AppShell';
import Card from '../../components/Card';
import PageHeader from '../../components/PageHeader';
import { getIndividualCustomers } from '../../services/individual_customer_onboarding.js';

function formatCustomerNameWithTitle(customer) {
  if (!customer) return '—';
  const form = customer.onboardingForm || {};
  let title = form.title || customer.title || '';
  let firstName = form.fullName || customer.firstName || '';
  let lastName = form.lastName || customer.lastName || '';

  if (!firstName && customer.name) {
    const parts = customer.name.trim().split(/\s+/);
    if (/^(mr|mrs|ms|dr|miss|shri|smt)\.?$/i.test(parts[0])) {
      title = title || parts[0];
      firstName = parts[1] || '';
      lastName = parts.slice(2).join(' ') || '';
    } else {
      firstName = parts[0] || '';
      lastName = parts.slice(1).join(' ') || '';
    }
  }

  let formattedTitle = title ? title.trim() : '';
  if (/^(mr|mrs|ms|dr)$/i.test(formattedTitle)) {
    formattedTitle = `${formattedTitle.charAt(0).toUpperCase()}${formattedTitle.slice(1).toLowerCase()}.`;
  }

  const nameDisplay = [formattedTitle, firstName, lastName].filter(Boolean).join(' ').trim();
  return nameDisplay || customer.name || '—';
}

function getCustomerEmail(customer) {
  if (customer.email && customer.email.trim()) return customer.email.trim();
  if (customer.onboardingForm?.email && customer.onboardingForm.email.trim()) {
    return customer.onboardingForm.email.trim();
  }
  return '—';
}

function getCustomerCode(customer) {
  return customer.customerCode
    ?? customer.customer_code
    ?? customer.code
    ?? customer.id
    ?? '';
}

// The list API (CustomerListItemDto) returns fullName / mobile / kycStatus;
// the page reads name / phone / kyc, so fill those in when they are missing.
function normalizeListCustomer(customer) {
  return {
    ...customer,
    name: customer.name ?? customer.fullName,
    phone: customer.phone ?? customer.mobile,
    kyc: customer.kyc ?? customer.kycStatus,
  };
}

function isDraftCustomer(customer) {
  return String(customer.onboardingStatus || '').toUpperCase() === 'DRAFT';
}

function getCustomerLoanAmount(customer) {
  const loanHistory = customer.onboardingForm?.loanHistory || customer.loanHistory || [];
  const amount = customer.loanAmount;
  const directAmount = Number(String(amount ?? '').replace(/[^\d.]/g, ''));
  if (Number.isFinite(directAmount) && directAmount > 0) {
    return `₹${directAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  if (Array.isArray(loanHistory) && loanHistory.length > 0) {
    const total = loanHistory.reduce((sum, item) => {
      const num = Number(String(item.totalOutstanding || item.amount || '').replace(/[^\d.]/g, ''));
      return sum + (Number.isFinite(num) ? num : 0);
    }, 0);
    if (total > 0) {
      return `₹${total.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
  }

  return '—';
}

export default function CustomerManagementPage() {
  const [customers, setCustomers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [kycFilter, setKycFilter] = useState('All');
  const [onboardingFilter, setOnboardingFilter] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setIsLoading(true);
    setFormError('');

    getIndividualCustomers({
      search: searchTerm,
      // The API hides DRAFT (unsubmitted) customers by default; load them too so
      // onboarding can be continued from the list.
      onboardingStatus: 'ALL',
      size: 10,
      signal: controller.signal,
    })
      .then((records) => {
        if (active) setCustomers(records.map(normalizeListCustomer));
      })
      .catch((error) => {
        if (active && !controller.signal.aborted) {
          setFormError(error instanceof Error ? error.message : 'Customer records could not be loaded.');
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [searchTerm]);

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    setSearchTerm(searchInput);
    setCurrentPage(1);
  };

  const clearSearch = () => {
    setSearchInput('');
    setSearchTerm('');
    setCurrentPage(1);
  };

  const filteredCustomers = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return customers.filter((customer) => {
      const formattedName = formatCustomerNameWithTitle(customer);
      const email = getCustomerEmail(customer);
      const phone = customer.phone || customer.onboardingForm?.mobileNo || '';
      const customerId = getCustomerCode(customer);
      const matchesSearch = !query
        || `${customerId} ${formattedName} ${customer.name || ''} ${phone} ${email}`.toLowerCase().includes(query);
      const matchesKyc = kycFilter === 'All' || customer.kyc === kycFilter;
      const matchesOnboarding = onboardingFilter === 'All'
        || (onboardingFilter === 'Draft') === isDraftCustomer(customer);
      return matchesSearch && matchesKyc && matchesOnboarding;
    });
  }, [customers, searchTerm, kycFilter, onboardingFilter]);

  const customersPerPage = 5;
  const pageCount = Math.max(1, Math.ceil(filteredCustomers.length / customersPerPage));
  const activePage = Math.min(currentPage, pageCount);
  const pageCustomers = filteredCustomers.slice(
    (activePage - 1) * customersPerPage,
    activePage * customersPerPage
  );
  const pageStart = filteredCustomers.length ? (activePage - 1) * customersPerPage + 1 : 0;
  const pageEnd = Math.min(activePage * customersPerPage, filteredCustomers.length);

  const draftCount = customers.filter(isDraftCustomer).length;
  const registeredCount = customers.length - draftCount;
  const verifiedCount = customers.filter((customer) => customer.kyc === 'Verified').length;
  const pendingCount = customers.filter((customer) => customer.kyc === 'Pending').length;
  const loanCount = customers.reduce((total, customer) => {
    const activeLoans = Number(customer.activeLoans);
    return total + (Number.isFinite(activeLoans) ? activeLoans : 0);
  }, 0);

  return (
    <AppShell title="Customer Management">
      <div className="customer-dashboard">
        <PageHeader
          className="customer-management-page-header"
          title="Customer Management"
          description="Manage customer profiles, KYC verifications, and credit facilities."
          action={(
            <Link
              className="primary-button customer-add-button"
              href="/customer_management/customer_onboarding"
            >
              <FilePlus2 size={16} aria-hidden="true" />
              <span>Add Individual Customer</span>
            </Link>
          )}
        />

        {formError && (
          <p className="customer-storage-error" role="alert">
            {formError}
          </p>
        )}

        <form className="customer-search-row customer-filter-panel" onSubmit={handleSearchSubmit}>
          <div className="customer-filter-field customer-search-field">
            <label htmlFor="customer-search-input">Search customers</label>
            <div className="customer-search-bar">
              <Search size={17} className="customer-search-icon" aria-hidden="true" />
              <input
                id="customer-search-input"
                type="text"
                value={searchInput}
                onChange={(event) => {
                  const value = event.target.value;
                  setSearchInput(value);
                }}
                placeholder="Search by customer name, customer ID, phone, or email..."
                aria-label="Search customers"
              />
              {searchInput && (
                <button
                  type="button"
                  className="customer-search-clear"
                  onClick={clearSearch}
                  aria-label="Clear search text"
                  title="Clear search"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <button
            className={`secondary-button customer-search-button${searchInput.trim() ? ' has-search-text' : ''}`}
            type="submit"
          >
            <Search size={15} aria-hidden="true" />
            <span>Search</span>
          </button>

          <label className="customer-filter-field" htmlFor="customer-onboarding-filter">
            <span>Onboarding status</span>
            <span className="customer-filter-select-wrapper">
              <select
                id="customer-onboarding-filter"
                className="customer-filter-select"
                value={onboardingFilter}
                onChange={(event) => {
                  setOnboardingFilter(event.target.value);
                  setCurrentPage(1);
                }}
                aria-label="Filter by onboarding status"
              >
                <option value="All">All Onboarding Status</option>
                <option value="Draft">Draft ({draftCount})</option>
                <option value="Completed">Completed ({registeredCount})</option>
              </select>
              <ChevronDown size={14} className="customer-select-chevron" aria-hidden="true" />
            </span>
          </label>

          <label className="customer-filter-field" htmlFor="customer-kyc-filter">
            <span>KYC status</span>
            <span className="customer-filter-select-wrapper">
              <select
                id="customer-kyc-filter"
                className="customer-filter-select"
                value={kycFilter}
                onChange={(event) => {
                  setKycFilter(event.target.value);
                  setCurrentPage(1);
                }}
                aria-label="Filter by KYC status"
              >
                <option value="All">All KYC Status</option>
                <option value="Verified">Verified Only</option>
                <option value="Pending">Pending Only</option>
              </select>
              <ChevronDown size={14} className="customer-select-chevron" aria-hidden="true" />
            </span>
          </label>

          {(searchInput || kycFilter !== 'All' || onboardingFilter !== 'All') && (
            <button
              type="button"
              className="customer-filter-clear"
              onClick={() => {
                clearSearch();
                setKycFilter('All');
                setOnboardingFilter('All');
              }}
            >
              <X size={14} aria-hidden="true" />
              Clear filters
            </button>
          )}
        </form>

        <Card className="customer-table-card">
          <div className="customer-results-meta">
            <strong>{filteredCustomers.length} {filteredCustomers.length === 1 ? 'customer' : 'customers'}</strong>
            <span>
              {registeredCount} registered · {draftCount} drafts · {verifiedCount} KYC verified · {pendingCount} pending · {loanCount} active loans. Search covers customer ID, name, phone, and email.
            </span>
          </div>
          {/* Table with columns: Srno, CustomerID, customer name, email, phone number, loan amount, active loan, action */}
          <div className="customer-table-scroll">
            <table className="customer-directory-table">
              <thead>
                <tr>
                  <th scope="col" style={{ width: '65px', textAlign: 'center' }}>Sr. No.</th>
                  <th scope="col" style={{ width: '150px' }}>Customer ID</th>
                  <th scope="col">Customer Name</th>
                  <th scope="col">Email</th>
                  <th scope="col">Phone Number</th>
                  <th scope="col" style={{ textAlign: 'right' }}>Loan Amount</th>
                  <th scope="col" style={{ width: '110px', textAlign: 'center' }}>Active Loan</th>
                  <th scope="col" style={{ width: '130px', textAlign: 'center' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {pageCustomers.map((customer, index) => {
                  const customerName = formatCustomerNameWithTitle(customer);
                  const customerEmail = getCustomerEmail(customer);
                  const customerPhone = customer.phone || customer.onboardingForm?.mobileNo || '—';
                  const loanAmount = getCustomerLoanAmount(customer);
                  const customerId = getCustomerCode(customer);
                  const activeLoanCount = customer.activeLoans ?? '—';
                  const isDraft = isDraftCustomer(customer);

                  return (
                    <tr key={customerId || `${customerName}-${index}`}>
                      <td style={{ textAlign: 'center' }} className="customer-sr-cell">
                        {(activePage - 1) * customersPerPage + index + 1}
                      </td>
                      <td>
                        <strong className="customer-id-badge">{customerId || '—'}</strong>
                        {isDraft && (
                          <span
                            title="Onboarding not submitted yet"
                            style={{
                              display: 'inline-block',
                              marginLeft: '6px',
                              padding: '1px 8px',
                              borderRadius: '999px',
                              fontSize: '11px',
                              fontWeight: 600,
                              background: '#fff4e5',
                              border: '1px solid #f5c57a',
                              color: '#9a5b00',
                              verticalAlign: 'middle',
                            }}
                          >
                            Draft
                          </span>
                        )}
                      </td>
                      <td>
                        <strong className="customer-name-text">{customerName}</strong>
                      </td>
                      <td className="customer-email-cell">
                        {customerEmail}
                      </td>
                      <td className="customer-phone-cell">
                        {customerPhone}
                      </td>
                      <td style={{ textAlign: 'right' }} className="customer-amount-cell">
                        <strong>{loanAmount}</strong>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className={`customer-loan-pill ${activeLoanCount > 0 ? 'active' : 'zero'}`}>
                          {activeLoanCount}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div className="customer-row-actions">
                          <Link
                            className="customer-action-btn view"
                            href={`/customer_management/view/${encodeURIComponent(customerId)}`}
                            aria-label={`View ${customerName}`}
                            title="View customer profile"
                          >
                            <Eye size={15} aria-hidden="true" />
                          </Link>
                          <Link
                            className="customer-action-btn edit"
                            href={`/customer_management/customer_onboarding?edit=${encodeURIComponent(customerId)}`}
                            aria-label={isDraft ? `Continue onboarding ${customerName}` : `Edit ${customerName}`}
                            title={isDraft ? 'Continue onboarding' : 'Edit customer details'}
                          >
                            <Pencil size={14} aria-hidden="true" />
                          </Link>
                          <button
                            className="customer-action-btn delete"
                            type="button"
                            disabled
                            aria-label="Delete unavailable until the customer delete API is configured"
                            title="Delete unavailable until the customer delete API is configured"
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredCustomers.length === 0 && (
                  <tr>
                    <td colSpan={8} className="customer-empty-cell">
                      <div className="customer-empty-state">
                        <UsersRound size={26} aria-hidden="true" />
                        <strong>{isLoading ? 'Loading customers…' : 'No customers found'}</strong>
                        <span>
                          {isLoading
                            ? 'Customer records are being loaded from the API.'
                            : searchTerm
                            ? `No records match your search "${searchTerm}".`
                            : 'No customer profiles match the selected filter.'}
                        </span>
                        {!isLoading && (searchTerm || kycFilter !== 'All' || onboardingFilter !== 'All') && (
                          <button
                            type="button"
                            className="secondary-button customer-reset-btn"
                            onClick={() => {
                              clearSearch();
                              setKycFilter('All');
                              setOnboardingFilter('All');
                            }}
                          >
                            Reset filters
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )}

                {filteredCustomers.length > 0 && Array.from(
                  { length: customersPerPage - pageCustomers.length },
                  (_, index) => (
                    <tr key={`customer-empty-row-${activePage}-${index}`} aria-hidden="true">
                      {Array.from({ length: 8 }, (_, cellIndex) => (
                        <td key={cellIndex}>&nbsp;</td>
                      ))}
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
          {filteredCustomers.length > 0 && (
            <nav className="customer-pagination" aria-label="Customer pages">
              <span>Showing {pageStart}–{pageEnd} of {filteredCustomers.length}</span>
              <div className="customer-pagination-controls">
                <button
                  type="button"
                  onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                  disabled={activePage === 1}
                  aria-label="Previous page"
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                </button>
                <span className="customer-page-number">{activePage} / {pageCount}</span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))}
                  disabled={activePage === pageCount}
                  aria-label="Next page"
                >
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              </div>
            </nav>
          )}
        </Card>

      </div>

      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Google+Sans:ital,opsz,wght@0,17..18,400..700;1,17..18,400..700&display=swap');

        .customer-dashboard {
          min-width: 0;
          color: #163a5f;
          font-family: "Google Sans", Arial, sans-serif;
        }

        .customer-dashboard * {
          font-family: "Google Sans", Arial, sans-serif;
        }

        .customer-dashboard .customer-management-page-header h1 {
          font-size: 20px;
          letter-spacing: -0.01em;
          color: #0d2b4e;
        }

        .customer-add-button {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          border: 1px solid #28567c !important;
          border-radius: 3px;
          background: #2f5e89 !important;
          box-shadow: none;
          color: #fff !important;
          font-weight: 600;
          text-decoration: none;
          padding: 8px 16px;
          transition: background-color 0.15s ease;
        }

        .customer-add-button:hover {
          border-color: #244b6e !important;
          background: #244b6e !important;
        }

        .customer-storage-error {
          margin: 0 0 16px;
          padding: 12px 16px;
          border: 1px solid #efcaca;
          border-radius: 8px;
          background: #fff5f5;
          color: #8f2d2d;
          font-size: 13px;
        }

        /* 3 Metric Cards Grid */
        .customer-metric-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 16px;
          margin-bottom: 22px;
        }

        @media (max-width: 860px) {
          .customer-metric-grid {
            grid-template-columns: 1fr;
          }
        }

        :global(.customer-metric-card) {
          padding: 20px 22px;
          display: flex;
          align-items: center;
          gap: 18px;
          border: 1px solid #dfe9eb;
          border-radius: 12px;
          background: #fff;
          box-shadow: 0 3px 12px rgba(18, 42, 54, 0.03);
          transition: border-color 0.15s ease, box-shadow 0.15s ease;
        }

        :global(.customer-metric-card:hover) {
          border-color: #c9dbdc;
          box-shadow: 0 5px 16px rgba(18, 42, 54, 0.05);
        }

        .customer-metric-icon {
          width: 48px;
          height: 48px;
          display: grid;
          flex: 0 0 48px;
          place-items: center;
          border-radius: 10px;
        }

        .customer-metric-icon.teal {
          background: #e6f4f2;
          color: #177e7a;
        }

        .customer-metric-icon.green {
          background: #e7f5ec;
          color: #277a56;
        }

        .customer-metric-icon.blue {
          background: #e9f2fa;
          color: #2067a6;
        }

        .customer-metric-body {
          display: flex;
          flex-direction: column;
          min-width: 0;
        }

        .customer-metric-label {
          color: #657b81;
          font-size: 12.5px;
          font-weight: 600;
          margin-bottom: 2px;
          text-transform: capitalize;
        }

        .customer-metric-value {
          color: #193c44;
          font-family: Manrope, sans-serif;
          font-size: 26px;
          font-weight: 800;
          line-height: 1.15;
          letter-spacing: -0.02em;
        }

        .customer-metric-sub {
          color: #8c9e9f;
          font-size: 11px;
          font-weight: 500;
          margin-top: 4px;
        }

        /* Customer Table Card */
        :global(.customer-table-card) {
          padding: 22px;
          border: 1px solid #dfe9eb;
          border-radius: 12px;
          background: #fff;
          box-shadow: 0 4px 20px rgba(18, 42, 54, 0.04);
        }

        .customer-table-heading {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
          margin-bottom: 18px;
        }

        .customer-table-heading h2 {
          margin: 0;
          color: #1d3b48;
          font-family: Manrope, sans-serif;
          font-size: 18px;
          font-weight: 700;
          letter-spacing: -0.01em;
        }

        .customer-table-heading p {
          margin: 4px 0 0;
          color: #8a9da0;
          font-size: 12px;
        }

        /* Full Size Search Row like Retail Loan Dashboard */
        .customer-search-row {
          display: flex;
          align-items: stretch;
          gap: 10px;
          margin-bottom: 18px;
          width: 100%;
        }

        @media (max-width: 720px) {
          .customer-search-row {
            flex-direction: column;
          }
        }

        .customer-search-bar {
          flex: 1;
          min-width: 0;
          min-height: 42px;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 0 14px;
          border: 1px solid #cfe0e2;
          border-radius: 8px;
          background: #fff;
          color: #849497;
          transition: border-color 0.15s ease;
        }

        .customer-search-bar:focus-within {
          border-color: #177e7a;
          box-shadow: none;
        }

        .customer-search-bar input {
          width: 100%;
          min-width: 0;
          height: 38px;
          padding: 0;
          border: 0;
          outline: 0;
          color: #1d3b48;
          background: transparent;
          font-size: 13px;
        }

        .customer-search-bar input::placeholder {
          color: #9ab0b3;
        }

        .customer-search-clear {
          background: transparent;
          border: 0;
          color: #8a9da0;
          cursor: pointer;
          display: grid;
          place-items: center;
          padding: 4px;
          border-radius: 4px;
        }

        .customer-search-clear:hover {
          color: #1d3b48;
          background: #edf3f4;
        }

        .customer-filter-select-wrapper {
          position: relative;
          display: flex;
          align-items: center;
        }

        .customer-filter-select {
          min-height: 42px;
          padding: 0 36px 0 14px;
          border: 1px solid #cfe0e2;
          border-radius: 8px;
          background: #fff;
          color: #24464c;
          font-family: inherit;
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
          outline: 0;
          appearance: none;
          transition: border-color 0.15s ease, box-shadow 0.15s ease;
        }

        .customer-filter-select:focus {
          border-color: #177e7a;
          box-shadow: 0 0 0 3px rgba(23, 126, 122, 0.12);
        }

        :global(.customer-select-chevron) {
          position: absolute;
          right: 12px;
          pointer-events: none;
          color: #6a8286;
        }

        .customer-search-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          min-height: 42px;
          padding: 0 18px;
          border-radius: 8px;
          font-size: 13px;
          font-weight: 600;
          white-space: nowrap;
        }

        .customer-search-button.has-search-text {
          border-color: #177e7a;
          background: #177e7a;
          color: #fff;
        }

        .customer-search-button.has-search-text:hover {
          border-color: #126b67;
          background: #126b67;
        }

        /* Table Structure & Styling */
        .customer-table-scroll {
          overflow-x: auto;
          border: 1px solid #e2ecee;
          border-radius: 8px;
          scrollbar-width: thin;
        }

        .customer-pagination {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding-top: 14px;
          color: #6a8286;
          font-size: 12.5px;
        }

        .customer-pagination-controls {
          display: flex;
          gap: 8px;
        }

        .customer-pagination-controls button:disabled {
          cursor: not-allowed;
          opacity: 0.5;
        }

        .customer-directory-table {
          width: 100%;
          min-width: 960px;
          border-collapse: collapse;
          text-align: left;
          color: #556e73;
          font-size: 13px;
        }

        .customer-directory-table th {
          padding: 13px 14px;
          background: #f8fbfa;
          border-bottom: 1px solid #dfe9eb;
          color: #435e63;
          font-family: Manrope, sans-serif;
          font-size: 11.5px;
          font-weight: 700;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          white-space: nowrap;
        }

        .customer-directory-table td {
          padding: 14px 14px;
          border-bottom: 1px solid #edf3f4;
          white-space: nowrap;
          vertical-align: middle;
        }

        .customer-directory-table tbody tr:hover {
          background: #f7fbfa;
        }

        .customer-sr-cell {
          color: #8c9e9f;
          font-weight: 600;
          font-size: 12px;
        }

        .customer-id-badge {
          color: #177e7a;
          font-weight: 700;
          font-size: 12.5px;
          letter-spacing: -0.01em;
        }

        .customer-name-text {
          color: #1d3b48;
          font-weight: 700;
          font-size: 13px;
        }

        .customer-email-cell {
          color: #4a6369;
          font-size: 12.5px;
        }

        .customer-phone-cell {
          color: #4a6369;
          font-size: 12.5px;
        }

        .customer-amount-cell {
          color: #1d3b48;
          font-size: 13px;
        }

        .customer-loan-pill {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 26px;
          padding: 3px 8px;
          border-radius: 12px;
          font-size: 11px;
          font-weight: 700;
        }

        .customer-loan-pill.active {
          background: #e8f3fb;
          color: #1d6199;
          border: 1px solid #cbe1f3;
        }

        .customer-loan-pill.zero {
          background: #f1f5f5;
          color: #87999b;
        }

        /* Action Column Alignment */
        .customer-row-actions {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
        }

        .customer-action-btn {
          width: 32px;
          height: 32px;
          display: inline-grid;
          place-items: center;
          border: 1px solid #dfe9eb;
          border-radius: 6px;
          background: #fff;
          color: #526c71;
          cursor: pointer;
          transition: all 0.15s ease;
          text-decoration: none;
        }

        .customer-action-btn.view {
          border-color: #8bc2bc !important;
          background: #e6f4f2 !important;
          color: #177e7a !important;
        }

        .customer-action-btn.view:hover {
          border-color: #0c6662 !important;
          background: #177e7a !important;
          color: #fff !important;
        }

        .customer-action-btn.edit {
          border-color: #8bc2bc !important;
          background: #e6f4f2 !important;
          color: #177e7a !important;
        }

        .customer-action-btn.edit:hover {
          border-color: #0c6662 !important;
          background: #177e7a !important;
          color: #fff !important;
        }

        .customer-action-btn.delete:hover {
          border-color: #fca5a5;
          background: #fef2f2;
          color: #dc2626;
        }

        .customer-delete-confirm {
          background: #b83b3b;
          border-color: #b83b3b;
          color: #fff;
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }

        .customer-delete-confirm:hover {
          background: #992d2d;
          border-color: #992d2d;
        }

        /* Empty State */
        .customer-empty-cell {
          padding: 45px 20px;
          text-align: center;
        }

        .customer-empty-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          color: #7b9295;
        }

        .customer-empty-state strong {
          color: #1d3b48;
          font-size: 14px;
        }

        .customer-empty-state span {
          font-size: 12.5px;
          color: #8c9fa2;
        }

        .customer-reset-btn {
          margin-top: 6px;
          padding: 6px 14px;
          font-size: 12px;
        }

        .los-page-wrap:has(.customer-dashboard) {
          width: 100%;
          max-width: none;
          padding: 0;
          background: #ffffff;
        }

        .customer-dashboard {
          box-sizing: border-box;
          width: 100%;
          max-width: none;
          min-height: calc(100vh - 64px);
          padding: 12px 16px 20px;
          border: 0;
          border-radius: 0;
          background: #ffffff;
          color: #163a5f;
        }

        .customer-dashboard .customer-management-page-header {
          align-items: center;
          gap: 20px;
          margin: 0 0 12px;
          padding-bottom: 10px;
          border-bottom: 1px solid #d7e2ec;
        }

        .customer-dashboard .customer-management-page-header h1 {
          margin: 0 0 3px;
          color: #0d2b4e;
          font-size: 20px;
          font-weight: 700;
          letter-spacing: -0.01em;
        }

        .customer-dashboard .customer-management-page-header p {
          margin: 0;
          color: #4f677d;
          font-size: 12px;
          line-height: 1.4;
        }

        .customer-dashboard .customer-add-button {
          min-height: 32px;
          padding: 0 14px;
          border: 1px solid #28567c !important;
          border-radius: 3px;
          background: #2f5e89 !important;
          box-shadow: none;
          color: #fff !important;
          font-size: 12.5px;
          font-weight: 600;
          white-space: nowrap;
        }

        .customer-dashboard .customer-add-button:hover {
          border-color: #244b6e !important;
          background: #244b6e !important;
        }

        .customer-dashboard .customer-filter-panel {
          display: grid;
          grid-template-columns: minmax(230px, 1.5fr) auto repeat(2, minmax(160px, 1fr));
          align-items: end;
          gap: 12px;
          margin: 0 0 12px;
          padding: 12px 14px;
          border: 1px solid #b1c4d4;
          border-radius: 0;
          background: #eef5f9;
        }

        .customer-dashboard .customer-filter-field {
          display: grid;
          gap: 5px;
          min-width: 0;
          color: #163a5f;
          font-size: 12px;
          font-weight: 700;
        }

        .customer-dashboard .customer-search-bar {
          box-sizing: border-box;
          min-height: 30px;
          padding: 0 8px;
          border: 1px solid #aebfcb;
          border-radius: 3px;
          background: #fff;
        }

        .customer-dashboard .customer-search-bar:focus-within {
          border-color: #2d6291;
          box-shadow: 0 0 0 2px rgba(45, 98, 145, 0.14);
        }

        .customer-dashboard .customer-search-bar input {
          height: 28px;
          font-size: 12.5px;
          color: #182b3e;
        }

        .customer-dashboard .customer-filter-select-wrapper {
          width: 100%;
          min-width: 0;
        }

        .customer-dashboard .customer-filter-select {
          box-sizing: border-box;
          width: 100%;
          min-height: 30px;
          height: 30px;
          padding: 0 30px 0 8px;
          border: 1px solid #aebfcb;
          border-radius: 3px;
          background: #fff;
          color: #182b3e;
          font-size: 12.5px;
        }

        .customer-dashboard .customer-search-button {
          min-height: 30px;
          height: 30px;
          padding: 0 14px;
          border: 1px solid #b8c2ca;
          border-radius: 3px;
          background: #f2f2f2;
          color: #1f2933;
          font-size: 12px;
          font-weight: 600;
        }

        .customer-dashboard .customer-search-button.has-search-text {
          border-color: #28567c;
          background: #2f5e89;
          color: #fff;
        }

        .customer-dashboard .customer-filter-clear {
          grid-column: 1 / -1;
          display: inline-flex;
          align-items: center;
          justify-self: start;
          gap: 6px;
          min-height: 28px;
          padding: 0 10px;
          border: 1px solid #b8c2ca;
          border-radius: 3px;
          background: #f5f5f5;
          color: #1f2933;
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
        }

        .customer-dashboard .customer-table-card {
          padding: 0 !important;
          overflow: hidden;
          border: 1px solid #b1c4d4 !important;
          border-radius: 0;
          background: #eef5f9 !important;
          box-shadow: none !important;
        }

        .customer-dashboard .customer-results-meta {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 9px 12px;
          border-bottom: 1px solid #c1d0db;
          background: #eef5f9;
          color: #4f677d;
          font-size: 11.5px;
        }

        .customer-dashboard .customer-results-meta strong {
          flex: none;
          color: #0e3256;
          font-size: 12px;
        }

        .customer-dashboard .customer-results-meta span {
          text-align: right;
        }

        .customer-dashboard .customer-table-scroll {
          overflow: auto;
          border: 0;
          border-top: 1px solid #3c5468;
          border-bottom: 1px solid #3c5468;
          border-radius: 0;
          scrollbar-width: thin;
        }

        .customer-dashboard .customer-directory-table {
          width: 100%;
          min-width: 1040px;
          color: #163a5f;
          font-size: 12px;
        }

        .customer-dashboard .customer-directory-table th {
          height: 36px;
          padding: 7px 10px;
          border-right: 1px solid #b7cad9;
          border-bottom: 1px solid #8ea6b8;
          background: #dceaf6;
          color: #0e3256;
          font-size: 12px;
          font-weight: 700;
          letter-spacing: 0;
          text-transform: none;
        }

        .customer-dashboard .customer-directory-table th:last-child,
        .customer-dashboard .customer-directory-table td:last-child {
          border-right: 0;
        }

        .customer-dashboard .customer-directory-table td {
          height: 40px;
          padding: 7px 10px;
          border-right: 1px solid #cbd9e4;
          border-bottom: 1px solid #b5c6d4;
          background: #eef5f9;
          color: #182b3e;
          font-size: 12px;
        }

        .customer-dashboard .customer-directory-table tbody tr:hover td {
          background: #e3eef6;
        }

        .customer-dashboard .customer-id-badge {
          color: #0d3b66;
          font-size: 12px;
          font-weight: 700;
        }

        .customer-dashboard .customer-name-text {
          color: #163a5f;
          font-size: 12px;
          font-weight: 600;
        }

        .customer-dashboard .customer-email-cell,
        .customer-dashboard .customer-phone-cell {
          color: #2b455d;
          font-size: 12px;
        }

        .customer-dashboard .customer-amount-cell {
          color: #163a5f;
          font-size: 12px;
        }

        .customer-dashboard .customer-loan-pill {
          min-width: 26px;
          border-radius: 3px;
          font-size: 11px;
        }

        .customer-dashboard .customer-loan-pill.active {
          border: 1px solid #9bbad4;
          background: #d5e6f4;
          color: #0b2d4d;
        }

        .customer-dashboard .customer-loan-pill.zero {
          background: #f4f7fa;
          border: 1px solid #cbd9e4;
          color: #5b7287;
        }

        .customer-dashboard .customer-action-btn {
          width: 28px;
          height: 28px;
          border: 1px solid #a9bfd0 !important;
          border-radius: 3px;
          background: #f7fafc !important;
          color: #163a5f !important;
        }

        .customer-dashboard .customer-action-btn.view,
        .customer-dashboard .customer-action-btn.edit {
          border-color: #a9bfd0 !important;
          background: #f7fafc !important;
          color: #163a5f !important;
        }

        .customer-dashboard .customer-action-btn:hover,
        .customer-dashboard .customer-action-btn.view:hover,
        .customer-dashboard .customer-action-btn.edit:hover {
          border-color: #2d6291 !important;
          background: #d5e6f4 !important;
          color: #0b2d4d !important;
        }

        .customer-dashboard .customer-action-btn.delete:hover:not(:disabled) {
          border-color: #dfbdbb !important;
          background: #feeaea !important;
          color: #b42318 !important;
        }

        .customer-dashboard .customer-pagination {
          padding: 9px 12px;
          border-top: 0;
          background: #eef5f9;
          color: #4f677d;
          font-size: 11.5px;
        }

        .customer-dashboard .customer-pagination-controls {
          align-items: center;
          gap: 7px;
        }

        .customer-dashboard .customer-pagination-controls button {
          display: grid;
          width: 28px;
          height: 28px;
          place-items: center;
          padding: 0;
          border: 1px solid #a9bfd0;
          border-radius: 3px;
          background: #f7fafc;
          color: #163a5f;
          cursor: pointer;
        }

        .customer-dashboard .customer-pagination-controls button:hover:not(:disabled) {
          background: #d5e6f4;
        }

        .customer-dashboard .customer-pagination-controls button:disabled {
          cursor: not-allowed;
          opacity: 0.45;
        }

        .customer-dashboard .customer-page-number {
          min-width: 48px;
          color: #163a5f;
          font-weight: 700;
          text-align: center;
        }

        @media (max-width: 880px) {
          .customer-dashboard .customer-filter-panel {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 540px) {
          .los-page-wrap:has(.customer-dashboard) {
            padding: 10px;
          }

          .customer-dashboard {
            min-height: 0;
            padding: 10px;
          }

          .customer-dashboard .customer-management-page-header {
            align-items: flex-start;
            flex-direction: column;
            gap: 12px;
          }

          .customer-dashboard .customer-management-page-header > a {
            width: 100%;
          }

          .customer-dashboard .customer-filter-panel {
            grid-template-columns: minmax(0, 1fr);
            padding: 12px;
          }

          .customer-dashboard .customer-filter-clear {
            grid-column: auto;
          }

          .customer-dashboard .customer-results-meta {
            align-items: flex-start;
            flex-direction: column;
          }

          .customer-dashboard .customer-results-meta span {
            text-align: left;
          }

          .customer-dashboard .customer-pagination {
            align-items: flex-start;
            flex-direction: column;
          }
        }
      `}</style>
    </AppShell>
  );
}
