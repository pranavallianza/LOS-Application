'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useRouter } from '../../lib/navigation';
import {
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Clock3,
  FileText,
  History,
  Layers,
  PauseCircle,
  Search,
  User,
  Wallet,
  XCircle,
} from 'lucide-react';
import AppShell from '../../components/AppShell';
import LeadDatePicker from '../../components/LeadDatePicker';
import { useAccessControl } from '../../components/AccessControl';
import { ensurePermission } from '../../lib/permissions';
import { confirmAction } from '../../lib/confirm';
import {
  decideSanction,
  getSanctionCase,
  getSanctionQueue,
  openSanctionDocument,
} from '../../services/sanction';

// Flow: Lead -> Loan Eligibility -> Customer Onboarding -> Sanction -> Retail Loan Application.
// A sanction case is an onboarded customer whose latest eligibility check is Eligible or Refer for Review.

const PAGE_SIZE = 10;

// ---------- formatting helpers ----------

function text(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return value.name ?? value.label ?? value.code ?? '';
  return String(value);
}

function joinName(...parts) {
  return parts.map(text).filter(Boolean).join(' ').trim();
}

function toNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(String(value).replace(/,/g, ''));
  return Number.isFinite(number) ? number : null;
}

function formatAmount(value) {
  const number = toNumber(value);
  if (number === null) return value ? String(value) : '—';
  return `₹${number.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function formatPercent(value) {
  const number = toNumber(value);
  return number === null ? '—' : `${number.toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`;
}

function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(String(value).replace(' ', 'T'));
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(String(value).replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString('en-IN', { dateStyle: 'medium' });
}

function todayIso() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function statusClass(status) {
  const key = String(status || '').toLowerCase();
  if (key === 'sanctioned' || key === 'approved' || key === 'eligible') return 'is-approved';
  if (key === 'rejected' || key === 'not eligible') return 'is-rejected';
  if (key === 'on hold' || key === 'hold') return 'is-hold';
  return 'is-pending';
}

const DECISION_LABELS = { APPROVED: 'Sanctioned', HOLD: 'On Hold', REJECTED: 'Rejected' };

// ---------- layout pieces ----------

function ReadOnlyField({ label, value }) {
  return (
    <label className="sanction-field">
      <span>{label}</span>
      <input value={value === '' || value === null || value === undefined ? '—' : value} readOnly tabIndex={-1} />
    </label>
  );
}

function ReadOnlyGrid({ items, className = '' }) {
  return (
    <div className={`sanction-field-grid${className ? ` ${className}` : ''}`}>
      {items.map(([label, value]) => <ReadOnlyField key={label} label={label} value={value} />)}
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

function SubTitle({ icon: Icon, children }) {
  return (
    <h3 className="sanction-subsection-title">
      <Icon size={16} color="#167c78" aria-hidden="true" />
      <span>{children}</span>
    </h3>
  );
}

// ---------- queue ----------

function SanctionQueue() {
  const router = useRouter();
  const [status, setStatus] = useState('Pending');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [state, setState] = useState({ loading: true, error: '', items: [], totalPages: 1, totalElements: 0, counts: {} });

  useEffect(() => {
    const controller = new AbortController();
    setState((current) => ({ ...current, loading: true, error: '' }));
    getSanctionQueue({
      status: status === 'All' ? '' : status,
      search,
      page,
      size: PAGE_SIZE,
      signal: controller.signal,
    })
      .then((result) => setState({ loading: false, error: '', ...result }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        setState((current) => ({ ...current, loading: false, error: error.message, items: [], totalPages: 1, totalElements: 0 }));
      });
    return () => controller.abort();
  }, [status, search, page]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setSearch(searchInput);
      setPage(0);
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [searchInput]);

  return (
    <div className="sanction-page">
      <section className="sanction-section sanction-queue">
        <div className="sanction-status-cards" role="group" aria-label="Filter sanction cases by status">
          {[
            { label: 'Pending', icon: Clock3, tone: 'pending', hint: 'Awaiting review' },
            { label: 'On Hold', icon: PauseCircle, tone: 'hold', hint: 'Needs follow-up' },
            { label: 'Sanctioned', icon: CheckCircle2, tone: 'sanctioned', hint: 'Approved cases' },
            { label: 'Rejected', icon: XCircle, tone: 'rejected', hint: 'Declined cases' },
            { label: 'All', icon: Layers, tone: 'all', hint: 'View all cases' },
          ].map(({ label, icon: Icon, tone, hint }) => (
            <button
              key={label}
              type="button"
              aria-pressed={status === label}
              className={`sanction-status-card ${tone}${status === label ? ' is-active' : ''}`}
              onClick={() => { setStatus(label); setPage(0); }}
            >
              <span className="sanction-status-card-icon"><Icon size={18} aria-hidden="true" /></span>
              <span className="sanction-status-card-label">{label === 'All' ? 'All Cases' : label}</span>
              <strong>{state.counts?.[label] ?? (label === 'All' && status === 'All' ? state.totalElements : '—')}</strong>
              <span className="sanction-status-card-hint">{hint}</span>
            </button>
          ))}
        </div>

        <form
          className="sanction-search"
          onSubmit={(event) => { event.preventDefault(); setSearch(searchInput); setPage(0); }}
        >
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search by customer ID, name, lead ID or product"
            aria-label="Search sanction cases"
          />
          <button type="submit" className="sanction-view-button sanction-search-submit">Search</button>
        </form>

        {state.error && <p className="sanction-alert is-error" role="alert">{state.error}</p>}

        <div className="sanction-table-scroll">
          <table className="sanction-table sanction-queue-table">
            <thead>
              <tr>
                {['Sr', 'Customer ID', 'Customer', 'Lead ID', 'Product', 'Eligible Amount', 'Eligibility', 'Status', 'Action'].map((column) => (
                  <th scope="col" key={column}>{column}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {state.loading ? (
                <tr><td colSpan={9} className="sanction-empty">Loading cases…</td></tr>
              ) : state.items.length === 0 ? (
                <tr><td colSpan={9} className="sanction-empty">No {status === 'All' ? '' : `${status.toLowerCase()} `}sanction cases.</td></tr>
              ) : state.items.map((item, index) => (
                <tr key={item.customerCode}>
                  <td>{page * PAGE_SIZE + index + 1}</td>
                  <td>{item.customerCode}</td>
                  <td>{item.customerName || '—'}</td>
                  <td>{item.leadId || '—'}</td>
                  <td>{item.productName || '—'}</td>
                  <td>{formatAmount(item.eligibleAmount)}</td>
                  <td><span className={`sanction-status ${statusClass(item.eligibilityDecision)}`}>{item.eligibilityDecision}</span></td>
                  <td><span className={`sanction-status ${statusClass(item.status)}`}>{item.status}</span></td>
                  <td>
                    <button
                      type="button"
                      className="sanction-view-button"
                      onClick={() => router.push(`/sanction?customer=${encodeURIComponent(item.customerCode)}`)}
                    >
                      Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="sanction-pager">
          <span>{state.totalElements} case{state.totalElements === 1 ? '' : 's'}</span>
          <div>
            <button type="button" className="sanction-view-button" disabled={page === 0 || state.loading} onClick={() => setPage((p) => p - 1)}>Previous</button>
            <span>{page + 1} / {Math.max(state.totalPages, 1)}</span>
            <button type="button" className="sanction-view-button" disabled={page + 1 >= state.totalPages || state.loading} onClick={() => setPage((p) => p + 1)}>Next</button>
          </div>
        </div>
      </section>
    </div>
  );
}

// ---------- case review ----------

function SanctionCase({ customerCode }) {
  const { hasPermission } = useAccessControl();
  const [state, setState] = useState({ loading: true, error: '', data: null });
  const [terms, setTerms] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState('');
  const [message, setMessage] = useState({ type: '', text: '' });

  const load = useCallback((signal) => {
    setState((current) => ({ ...current, loading: true, error: '' }));
    return getSanctionCase(customerCode, signal)
      .then((data) => {
        const eligibility = data?.eligibility || {};
        setState({ loading: false, error: '', data });
        setTerms({
          sanctionedAmount: eligibility.eligibleAmount ?? '',
          tenureMonths: eligibility.tenureMonths ?? '',
          interestRate: eligibility.finalInterestRate ?? eligibility.annualInterestRate ?? '',
          sanctionDate: todayIso(),
          expiryDate: '',
        });
      })
      .catch((error) => {
        if (signal?.aborted) return;
        setState({ loading: false, error: error.message, data: null });
      });
  }, [customerCode]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (state.loading && !state.data) {
    return <div className="sanction-page"><p className="sanction-empty">Loading case…</p></div>;
  }
  if (state.error) {
    return (
      <div className="sanction-page">
        <BackLink />
        <p className="sanction-alert is-error" role="alert">{state.error}</p>
      </div>
    );
  }

  const {
    customer, documents = [], decisions = [], actionable, notActionableReason, status,
    eligibility, sanction, leadId, branchCode, branchName, onboardedAt,
  } = state.data || {};
  const personal = customer?.personal || {};
  const identity = customer?.identity || {};
  const employment = customer?.employment || {};
  const income = customer?.income || {};
  const address = customer?.address || {};
  const customerName = joinName(personal.title, personal.firstName, personal.middleName, personal.lastName);

  const canApprove = actionable && hasPermission('sanction.approve');
  const setTerm = (name) => (event) => setTerms((current) => ({ ...current, [name]: event?.target ? event.target.value : event }));

  const eligibleAmount = toNumber(eligibility?.eligibleAmount);
  const enteredAmount = toNumber(terms?.sanctionedAmount);
  const aboveEligible = eligibleAmount !== null && eligibleAmount > 0 && enteredAmount !== null && enteredAmount > eligibleAmount;

  const submit = async (action) => {
    setMessage({ type: '', text: '' });
    const permission = { approve: 'sanction.approve', hold: 'sanction.update', reject: 'sanction.reject' }[action];
    if (!ensurePermission(permission)) return;
    if ((action === 'hold' || action === 'reject') && !remarks.trim()) {
      setMessage({ type: 'error', text: `Please enter remarks to ${action === 'hold' ? 'put this case on hold' : 'reject this case'}.` });
      return;
    }
    const who = customerName || customerCode;
    const caseDetails = [['Customer', `${who} (${customerCode})`]];
    const prompts = {
      approve: {
        title: 'Approve sanction',
        message: `Sanction this loan for ${who} on the terms below?`,
        details: [
          ...caseDetails,
          ['Sanctioned Amount', formatAmount(terms.sanctionedAmount)],
          ['Tenure', terms.tenureMonths ? `${terms.tenureMonths} months` : '-'],
          ['Interest Rate', formatPercent(terms.interestRate)],
          ['Sanction Date', formatDate(terms.sanctionDate)],
          ...(terms.expiryDate ? [['Expiry Date', formatDate(terms.expiryDate)]] : []),
        ],
        confirmLabel: 'Approve',
        finalMessage: `Final check: approving sanctions ${formatAmount(terms.sanctionedAmount)} for ${who}. The decision is recorded against your name and cannot be changed without a new eligibility check.`,
      },
      hold: {
        title: 'Put sanction on hold',
        message: `Put the sanction of ${who} on hold?`,
        details: [...caseDetails, ['Remarks', remarks.trim()]],
        confirmLabel: 'Hold',
        finalMessage: `Final check: the case of ${who} will move to On Hold and stay there until it is decided again.`,
      },
      reject: {
        title: 'Reject sanction',
        message: `Reject the sanction of ${who}?`,
        details: [...caseDetails, ['Remarks', remarks.trim()]],
        confirmLabel: 'Reject',
        tone: 'danger',
        finalMessage: `Final check: rejecting closes this case for ${who}. A new eligibility check is needed before it can be decided again.`,
      },
    };
    if (!(await confirmAction(prompts[action]))) return;

    const body = action === 'approve'
      ? {
          sanctionedAmount: toNumber(terms.sanctionedAmount),
          tenureMonths: toNumber(terms.tenureMonths),
          interestRate: toNumber(terms.interestRate),
          sanctionDate: terms.sanctionDate || null,
          expiryDate: terms.expiryDate || null,
          remarks: remarks.trim() || null,
        }
      : { remarks: remarks.trim() };

    setSubmitting(action);
    try {
      const result = await decideSanction(customerCode, action, body);
      setRemarks('');
      await load();
      setMessage({ type: 'success', text: `${customerName || customerCode} is now ${result?.status}.` });
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setSubmitting('');
    }
  };

  const viewDocument = async (documentId) => {
    try {
      await openSanctionDocument(customerCode, documentId);
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    }
  };

  return (
    <div className="sanction-page">
      <div className="sanction-case-header">
        <BackLink />
        <div className="sanction-case-title">
          <h1>{customerName || customerCode}</h1>
          <span className={`sanction-status ${statusClass(status)}`}>{status}</span>
        </div>
      </div>

      {message.text && (
        <p className={`sanction-alert ${message.type === 'error' ? 'is-error' : 'is-success'}`} role={message.type === 'error' ? 'alert' : 'status'}>
          {message.text}
        </p>
      )}

      <Section title="Customer Basic Details" icon={User} className="sanction-customer-section">
        <ReadOnlyGrid
          className="sanction-customer-basic-grid"
          items={[
            ['Lead ID', leadId],
            ['Branch', [branchCode, branchName].filter(Boolean).join(' - ')],
            ['Customer ID', customerCode],
            ['Onboarded On', formatDate(onboardedAt)],
          ]}
        />
        <SubTitle icon={User}>Customer Basic Detail</SubTitle>
        <ReadOnlyGrid
          items={[
            ['Full Name', customerName],
            ['Date of Birth', personal.dob],
            ['Age', personal.age],
            ['Customer Type', personal.customerType],
            ['PAN No', identity.panNumber],
            ['Aadhar No', identity.aadhaarNumber],
            ['Occupation', personal.occupation || text(employment.employmentType)],
            ['No of Yrs of service', employment.yearsOfService],
            ['Designation', employment.designation],
            ['Resident Status', text(address.residentialStatus)],
            ['Gender', text(personal.gender)],
            ['Marital Status', text(personal.maritalStatus)],
          ]}
        />
      </Section>

      <Section title="Loan Eligibility" icon={BadgeCheck}>
        {eligibility ? (
          <>
            <ReadOnlyGrid
              items={[
                ['Product', eligibility.productName],
                ['Requested Amount', formatAmount(eligibility.requestedAmount)],
                ['Eligible Amount', formatAmount(eligibility.eligibleAmount)],
                ['Eligibility Result', eligibility.decision],
                ['Interest Rate', formatPercent(eligibility.finalInterestRate ?? eligibility.annualInterestRate)],
                ['Tenure (months)', eligibility.tenureMonths],
                ['Eligible EMI', formatAmount(eligibility.eligibleEmi)],
                ['Proposed EMI', formatAmount(eligibility.proposedEmi)],
                ['CIBIL Score', eligibility.cibilScore],
                ['FOIR', formatPercent(eligibility.foir)],
                ['DTI', formatPercent(eligibility.dti)],
                ['LTV', formatPercent(eligibility.ltv)],
                ['Checked On', formatDateTime(eligibility.assessedAt)],
              ]}
            />
            {(eligibility.reasons?.length > 0 || eligibility.warnings?.length > 0) && (
              <ul className="sanction-reasons">
                {[...(eligibility.reasons || []), ...(eligibility.warnings || [])].map((reason) => <li key={reason}>{reason}</li>)}
              </ul>
            )}
          </>
        ) : (
          <p className="sanction-empty">No loan eligibility check found for this customer&apos;s lead.</p>
        )}
      </Section>

      <Section title="Sanction Terms" icon={Wallet}>
        {sanction && (
          <ReadOnlyGrid
            items={[
              ['Sanctioned Amount', formatAmount(sanction.sanctionedAmount)],
              ['Tenure (months)', sanction.tenureMonths],
              ['Interest Rate', formatPercent(sanction.interestRate)],
              ['Sanction Date', formatDate(sanction.sanctionDate)],
              ['Expiry Date', formatDate(sanction.expiryDate)],
              ['Sanctioned By', [sanction.sanctionedBy, sanction.sanctioningAuthority && `(${sanction.sanctioningAuthority})`].filter(Boolean).join(' ')],
            ]}
          />
        )}
        {!sanction && terms && (
          <>
            <div className="sanction-field-grid">
              <label className="sanction-field" htmlFor="sanction-amount">
                <span>Sanctioned Amount *</span>
                <input id="sanction-amount" type="number" min="1" step="any" value={terms.sanctionedAmount} onChange={setTerm('sanctionedAmount')} disabled={!canApprove} />
              </label>
              <label className="sanction-field" htmlFor="sanction-tenure">
                <span>Tenure (months)</span>
                <input id="sanction-tenure" type="number" min="1" step="1" value={terms.tenureMonths} onChange={setTerm('tenureMonths')} disabled={!canApprove} />
              </label>
              <label className="sanction-field" htmlFor="sanction-rate">
                <span>Interest Rate %</span>
                <input id="sanction-rate" type="number" min="0" step="any" value={terms.interestRate} onChange={setTerm('interestRate')} disabled={!canApprove} />
              </label>
              <label className="sanction-field" htmlFor="sanction-date">
                <span>Sanction Date</span>
                <LeadDatePicker id="sanction-date" name="sanctionDate" label="Sanction Date" value={terms.sanctionDate} onChange={setTerm('sanctionDate')} calendarStartDate={terms.sanctionDate} className="customer-onboarding-date-picker" emptyLabel="" disabled={!canApprove} />
              </label>
              <label className="sanction-field" htmlFor="sanction-expiry">
                <span>Expiry Date</span>
                <LeadDatePicker id="sanction-expiry" name="expiryDate" label="Expiry Date" value={terms.expiryDate} onChange={setTerm('expiryDate')} min={terms.sanctionDate} calendarStartDate={terms.expiryDate || terms.sanctionDate} className="customer-onboarding-date-picker" emptyLabel="" disabled={!canApprove} />
              </label>
            </div>
            {aboveEligible && (
              <p className="sanction-alert is-warning">
                The sanctioned amount is above the eligible amount of {formatAmount(eligibleAmount)}.
              </p>
            )}
          </>
        )}
      </Section>

      <Section title="Income Details" icon={Briefcase}>
        <ReadOnlyGrid
          items={[
            ['Annual Income', formatAmount(income.annualIncome)],
            ['Other Income', formatAmount(income.otherSourceIncome ?? income.otherIncome)],
            ['Gross Income', formatAmount(income.totalGrossIncome ?? income.grossIncome)],
            ['Net Income', formatAmount(income.totalNetIncome ?? income.netIncome)],
            ['Income Tax Filer', text(income.incomeTaxFilerStatus)],
            ['Risk Category', text(income.riskCategory)],
            ['Employer', employment.employerName],
            ['Employment Type', text(employment.employmentType)],
          ]}
        />
      </Section>

      <Section title="Document Management" icon={FileText} className="sanction-table-section">
        <div className="sanction-table-scroll">
          <table className="sanction-table sanction-document-table">
            <thead>
              <tr>
                {['Sr', 'Particulars', 'File', 'View'].map((column) => <th scope="col" key={column}>{column}</th>)}
              </tr>
            </thead>
            <tbody>
              {documents.length === 0 ? (
                <tr><td colSpan={4} className="sanction-empty">No documents uploaded for this customer.</td></tr>
              ) : documents.map((document, index) => (
                <tr key={document.id}>
                  <td>{index + 1}</td>
                  <td>{text(document.documentType) || 'Document'}</td>
                  <td title={document.originalFileName}>{document.originalFileName}</td>
                  <td>
                    <button className="sanction-view-button" type="button" onClick={() => viewDocument(document.id)}>View</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Decision History" icon={History} className="sanction-table-section">
        <div className="sanction-table-scroll">
          <table className="sanction-table sanction-history-table">
            <thead>
              <tr>
                {['Date', 'Decision', 'Sanctioned Amount', 'Remarks', 'By'].map((column) => <th scope="col" key={column}>{column}</th>)}
              </tr>
            </thead>
            <tbody>
              {decisions.length === 0 ? (
                <tr><td colSpan={5} className="sanction-empty">No decisions yet.</td></tr>
              ) : decisions.map((decision) => (
                <tr key={decision.id}>
                  <td>{formatDateTime(decision.decidedAt)}</td>
                  <td><span className={`sanction-status ${statusClass(DECISION_LABELS[decision.decision])}`}>{DECISION_LABELS[decision.decision] || decision.decision}</span></td>
                  <td>{decision.sanctionedAmount ? formatAmount(decision.sanctionedAmount) : '—'}</td>
                  <td className="sanction-wrap">{decision.remarks || '—'}</td>
                  <td>{[decision.decidedBy, decision.decidedByRole && `(${decision.decidedByRole})`].filter(Boolean).join(' ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      {actionable ? (
        <section className="sanction-section">
          <label className="sanction-field" htmlFor="sanction-remarks">
            <span>Remarks (required to hold or reject)</span>
            <textarea
              id="sanction-remarks"
              className="sanction-remarks"
              rows={3}
              maxLength={1000}
              value={remarks}
              onChange={(event) => setRemarks(event.target.value)}
              placeholder="Reason for the decision"
            />
          </label>
          <div className="sanction-actions">
            <button className="primary-button sanction-approve" type="button" data-no-confirm="" disabled={Boolean(submitting)} onClick={() => submit('approve')}>
              {submitting === 'approve' ? 'Sanctioning…' : 'Approve'}
            </button>
            <button className="secondary-button sanction-hold" type="button" data-no-confirm="" disabled={Boolean(submitting)} onClick={() => submit('hold')}>
              {submitting === 'hold' ? 'Saving…' : 'Hold'}
            </button>
            <button className="secondary-button sanction-reject" type="button" data-no-confirm="" disabled={Boolean(submitting)} onClick={() => submit('reject')}>
              {submitting === 'reject' ? 'Rejecting…' : 'Reject'}
            </button>
          </div>
        </section>
      ) : (
        <p className="sanction-alert">{notActionableReason}</p>
      )}
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/sanction" className="sanction-back">
      <ArrowLeft size={16} aria-hidden="true" /> Back to sanction queue
    </Link>
  );
}

function SanctionWorkspace() {
  const searchParams = useSearchParams();
  const customerCode = searchParams.get('customer');
  return customerCode ? <SanctionCase key={customerCode} customerCode={customerCode} /> : <SanctionQueue />;
}

export default function SanctionPage() {
  return (
    <AppShell title="Sanction">
      <style>{styles}</style>
      <Suspense fallback={<div className="sanction-page"><p className="sanction-empty">Loading…</p></div>}>
        <SanctionWorkspace />
      </Suspense>
    </AppShell>
  );
}

const styles = `.los-page-wrap:has(> .sanction-page){display:flex;width:100%;max-width:none;justify-content:center;padding:32px 36px 48px}
.sanction-page{display:grid;width:100%;max-width:none;gap:22px;color:#243039;font-family:'DM Sans',sans-serif}
.sanction-page .sanction-section{min-width:0;margin:0;padding:24px 28px;border:1px solid #dfe7e6;border-radius:10px;background:#fff;box-shadow:0 2px 8px rgba(17,39,45,.03)}
.sanction-customer-section{padding-top:12px!important}
.sanction-page .sanction-customer-section .sanction-section-title{display:none}
.sanction-page .sanction-section-title{display:flex;align-items:center;gap:10px;margin:0 0 18px;padding:0 0 12px;border-bottom:1px solid #edf2f1;color:#173e46;font:700 15px Manrope;text-align:left}
.sanction-field-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:14px 16px;align-items:start}
.sanction-customer-basic-grid{grid-template-columns:repeat(4,minmax(0,1fr))}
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
@media(max-width:1100px){.sanction-field-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:900px){.los-page-wrap:has(> .sanction-page){padding:32px 24px 40px}.sanction-field-grid,.sanction-customer-basic-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}}
@media(max-width:560px){.los-page-wrap:has(> .sanction-page){padding:24px 16px 32px}.sanction-page{gap:16px}.sanction-page .sanction-section{padding:20px 18px}.sanction-field-grid,.sanction-customer-basic-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.sanction-actions{justify-content:stretch}.sanction-actions button{flex:1}}

.sanction-queue-header h1,.sanction-case-title h1{margin:0;color:#173e46;font:700 24px Manrope}
.sanction-queue-header p{margin:6px 0 0;color:#5b6b70;font-size:14px}
.sanction-case-header{display:grid;gap:10px}
.sanction-case-title{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.sanction-back{display:inline-flex;align-items:center;gap:6px;width:max-content;color:#167c78;font-weight:600;font-size:13px;text-decoration:none}
.sanction-status-cards{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin-bottom:18px}
.sanction-status-card{display:grid;grid-template-columns:38px minmax(0,1fr) auto;grid-template-rows:auto auto;align-items:center;column-gap:11px;row-gap:3px;min-width:0;min-height:88px;padding:13px 15px;border:1px solid #e4ebeb;border-radius:11px;background:#fff;text-align:left;cursor:pointer;transition:box-shadow .16s ease,border-color .16s ease,transform .16s ease}
.sanction-status-card:hover{transform:translateY(-1px);border-color:#cddcda;box-shadow:0 6px 16px rgba(27,65,68,.07)}
.sanction-status-card:focus-visible{outline:3px solid rgba(23,126,122,.3);outline-offset:2px}
.sanction-status-card.is-active{border-color:#6eaaa4;box-shadow:0 0 0 2px rgba(23,126,122,.09),0 5px 14px rgba(27,65,68,.06)}
.sanction-status-card.pending{--status-accent:#5978c5;--status-tint:#edf2ff}
.sanction-status-card.hold{--status-accent:#a8742b;--status-tint:#fbf3e7}
.sanction-status-card.sanctioned{--status-accent:#338365;--status-tint:#eaf5ef}
.sanction-status-card.rejected{--status-accent:#b95c5c;--status-tint:#faeeee}
.sanction-status-card.all{--status-accent:#287d79;--status-tint:#e9f4f3}
.sanction-status-card-icon{grid-row:1 / 3;display:grid;place-items:center;width:38px;height:38px;border-radius:11px;background:var(--status-tint);color:var(--status-accent)}
.sanction-status-card-icon svg{color:inherit}
.sanction-status-card-label{overflow:hidden;color:#53686b;font-size:11px;font-weight:700;text-overflow:ellipsis;white-space:nowrap}
.sanction-status-card strong{justify-self:end;color:#193e43;font:700 20px Manrope,sans-serif}
.sanction-status-card-hint{grid-column:2 / 4;color:#7a8a8b;font-size:10px;font-weight:500;white-space:nowrap}
@media(max-width:1100px){.sanction-status-cards{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:650px){.sanction-status-cards{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.sanction-status-card{min-height:80px;padding:11px}}
.sanction-search{display:flex;align-items:center;gap:10px;margin-bottom:16px;padding:4px 5px 4px 13px;border:1px solid #e0e8e7;border-radius:10px;background:#f8faf9;color:#708183;transition:border-color .15s,box-shadow .15s}
.sanction-search:focus-within{border-color:#7eaaa6;box-shadow:0 0 0 3px rgba(23,126,122,.08)}
.sanction-search input{flex:1;min-width:0;height:38px;border:0;outline:none;background:transparent;color:#1e3f45;font:13px 'DM Sans',sans-serif}
.sanction-search-submit{min-height:36px;padding:0 16px!important;border-color:#1d7773!important;border-radius:7px!important;background:#1d7773!important;color:#fff!important}
.sanction-search-submit:hover{border-color:#155e5b!important;background:#155e5b!important}
.sanction-queue-table{min-width:920px}
.sanction-history-table{min-width:720px}
.sanction-queue .sanction-table-scroll{overflow-x:auto;border:1px solid #e3eaea;border-radius:10px;background:#fff}
.sanction-queue-table{border-collapse:separate;border-spacing:0}
.sanction-queue-table th,.sanction-queue-table td{height:48px;padding:10px 13px;border-right:0;border-bottom:1px solid #edf1f0}
.sanction-queue-table th{height:40px;background:#f6f8f8;color:#687b7d;font-size:10px;font-weight:700;letter-spacing:.035em;text-transform:uppercase}
.sanction-queue-table tbody tr{transition:background .12s ease}
.sanction-queue-table tbody tr:hover td{background:#f8fbfa}
.sanction-queue-table tbody tr:last-child td{border-bottom:0}
.sanction-queue-table td:nth-child(2){color:#176e67;font-weight:700}
.sanction-queue-table td:nth-child(3){color:#2c4548;font-weight:600}
.sanction-empty{padding:18px!important;color:#5b6b70;text-align:center}
.sanction-wrap{white-space:normal!important;max-width:360px}
.sanction-pager{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:14px;color:#5b6b70;font-size:12px}
.sanction-pager div{display:flex;align-items:center;gap:10px}
.sanction-view-button{cursor:pointer}
.sanction-view-button:disabled{opacity:.5}
.sanction-status{display:inline-block;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;background:#fff7e6;color:#a15c00}
.sanction-status.is-approved{background:#e7f6ee;color:#1f7a4d}
.sanction-status.is-rejected{background:#fdecec;color:#b42318}
.sanction-status.is-hold{background:#eef2ff;color:#3b4cca}
.sanction-alert{margin:0;padding:12px 16px;border:1px solid #dfe7e6;border-radius:8px;background:#f8faf9;color:#2c4751;font-size:13px}
.sanction-alert.is-error{border-color:#f5c2c0;background:#fdecec;color:#b42318}
.sanction-alert.is-success{border-color:#b7e1c8;background:#e7f6ee;color:#1f7a4d}
.sanction-field input[readonly]{background:#f6f9f8;color:#2c4751}
.sanction-field input:disabled{background:#f6f9f8}
.sanction-remarks{box-sizing:border-box;width:100%;padding:10px 12px;border:1px solid #c6dacf;border-radius:6px;font:13px 'DM Sans',sans-serif;resize:vertical}
.sanction-actions .sanction-reject{border-color:#b42318!important;background:#b42318!important}
.sanction-actions .sanction-reject:hover{border-color:#912018!important;background:#912018!important}
.sanction-actions .sanction-hold{border-color:#3b4cca!important;background:#3b4cca!important}
.sanction-actions button:disabled{opacity:.6;cursor:wait}
.sanction-alert.is-warning{margin-top:14px;border-color:#f5d48a;background:#fff8e6;color:#8a5a00}
.sanction-reasons{margin:16px 0 0;padding-left:18px;color:#5b6b70;font-size:12px;line-height:1.6}
`;
