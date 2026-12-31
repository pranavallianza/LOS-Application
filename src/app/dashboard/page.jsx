'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUp,
  BarChart3,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  FileText,
  FilePlus2,
  IndianRupee,
  Settings,
  ShieldCheck,
  TrendingUp,
  UsersRound,
  Wallet,
  Zap,
  X,
} from 'lucide-react';
import AppShell from '../../components/AppShell';
import InterestRateCalculator from '../../components/InterestRateCalculator';
import { canAccessRoute, readStoredAccess, toAccess } from '../../lib/permissions';
import { LOGOUT_PENDING_KEY } from '../../services/login';
import {
  getDashboardSummary,
  getLeadWorkflow,
  getMonthlyApplications,
  getPortfolioByProduct,
  getRecentLeads,
} from '../../services/dashboard';
import { getCustomerName } from '../../components/GoldLoanApplication';

const productColors = ['gold', 'home', 'personal', 'vehicle', 'business', 'education'];

const metrics = [
  {
    label: 'Total Applications',
    key: 'totalApplications',
    color: 'blue',
    action: 'View Loan Applications',
    Icon: FileText,
  },
  {
    label: 'Pending Applications',
    key: 'pendingApplications',
    color: 'orange',
    action: 'View Pending Cases',
    Icon: Clock3,
  },
  {
    label: 'Approved Loans',
    key: 'approvedLoans',
    color: 'green',
    action: 'View Approved Loans',
    Icon: Check,
  },
  {
    label: 'Rejected Loans',
    key: 'rejectedLoans',
    color: 'red',
    action: 'View Rejected Loans',
    Icon: X,
  },
  {
    label: 'Total Loan Amount',
    key: 'totalLoanAmount',
    currency: true,
    color: 'purple',
    action: 'View Details',
    Icon: IndianRupee,
  },
  {
    label: 'Total Disbursed Amount',
    key: 'totalDisbursedAmount',
    currency: true,
    color: 'teal',
    action: 'View Disbursement',
    Icon: Wallet,
  },
];

const quickActions = [
  { label: 'New Loan Application', href: '/loan_application', Icon: FilePlus2, color: 'blue' },
  { label: 'Check Eligibility', href: '/loan_eligibility', Icon: ShieldCheck, color: 'green' },
  { label: 'Manage Rules', href: '/rule_engine', Icon: Settings, color: 'purple' },
  { label: 'View Reports', href: '/reports', Icon: BarChart3, color: 'blue' },
  { label: 'Manage Leads', href: '/lead_management', Icon: UsersRound, color: 'orange' },
  { label: 'User Management', href: '/user_management', Icon: UsersRound, color: 'teal' },
];

function getGreeting(date) {
  const hour = date.getHours();
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

function getDisplayName(authData) {
  const user = authData?.user ?? authData?.profile ?? authData;
  if (!user || typeof user !== 'object') return '';

  const name =
    user.fullName ||
    user.name ||
    [user.firstName, user.lastName].filter(Boolean).join(' ') ||
    user.username ||
    '';

  return typeof name === 'string' ? name.trim() : '';
}

function formatAmount(amount) {
  return typeof amount === 'string' ? amount.replace(/^INR\s*/i, '₹') : amount;
}

function getRecentLeadId(lead) {
  return lead?.leadId || lead?.id || lead?._id || '—';
}

function getRecentLeadApplicantName(lead) {
  return lead?.customerName || lead?.name || getCustomerName(lead);
}

function getRecentLeadLoanType(lead) {
  return lead?.loanProductTypeName
    || lead?.loanTypeName
    || lead?.loanProductType
    || lead?.loanType
    || lead?.product
    || lead?.productName
    || '—';
}

function getRecentLeadAmount(lead) {
  const amount = lead?.loanAmount ?? lead?.amount;
  return amount === null || amount === undefined || amount === '' ? '—' : formatAmount(amount);
}

function getRecentLeadAppliedDate(lead) {
  return lead?.applicationDate || lead?.appliedOn || lead?.leadDate || lead?.date || lead?.createdAt || '—';
}

function formatMetricValue(value, currency = false) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return currency
    ? new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        notation: 'compact',
        maximumFractionDigits: 2,
      }).format(number)
    : new Intl.NumberFormat('en-IN').format(number);
}

function getCollection(data, keys) {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  for (const key of keys) {
    if (Array.isArray(data[key])) return data[key];
    if (data[key] && typeof data[key] === 'object') {
      for (const nestedKey of keys) {
        if (Array.isArray(data[key][nestedKey])) return data[key][nestedKey];
      }
      return Object.entries(data[key]).map(([name, value]) => (
        typeof value === 'object' && value !== null
          ? { name, ...value }
          : { name, share: value }
      ));
    }
  }
  return Object.entries(data)
    .filter(([key, value]) => !['totalAmount', 'total_amount'].includes(key) && value !== null)
    .map(([name, value]) => (
      typeof value === 'object'
        ? { name, ...value }
        : { name, share: value }
    ));
}

function getLeadStageName(stage) {
  if (typeof stage === 'string' || typeof stage === 'number') return String(stage);
  return (
    stage?.statusName ||
    stage?.leadStatusName ||
    stage?.leadStatus ||
    stage?.stageName ||
    stage?.status ||
    stage?.stage ||
    stage?.name ||
    stage?.label ||
    ''
  );
}

function getLeadStageCount(stage) {
  const count = Number(
    stage?.count ?? stage?.leadCount ?? stage?.totalLeads ?? stage?.applicationCount,
  );
  return Number.isFinite(count) ? count : null;
}

function getProductName(product) {
  if (typeof product === 'string') return product;
  return product?.productName || product?.product_name || product?.name || product?.label || '';
}

function getProductShare(product, totalAmount, portfolioData) {
  const share = Number(
    product?.share ??
      product?.percentage ??
      product?.percent ??
      product?.portfolioPercentage ??
      product?.portfolio_percentage,
  );
  if (Number.isFinite(share)) return Math.max(0, Math.min(100, share));

  const amount = Number(
    product?.amount ?? product?.totalAmount ?? product?.total_amount ?? product?.loanAmount,
  );
  const total = Number(totalAmount ?? portfolioData?.totalAmount ?? portfolioData?.total_amount);
  return Number.isFinite(amount) && Number.isFinite(total) && total > 0
    ? Math.max(0, Math.min(100, (amount / total) * 100))
    : 0;
}

function getApiError(errors, key) {
  return errors[key] || '';
}

export default function DashboardPage() {
  const [greeting, setGreeting] = useState('Good day');
  const [access, setAccess] = useState(() => toAccess(null));
  const [userName, setUserName] = useState('User');
  const [today, setToday] = useState('');
  const [dashboardSummary, setDashboardSummary] = useState(null);
  const [leadWorkflow, setLeadWorkflow] = useState(null);
  const [portfolioData, setPortfolioData] = useState(null);
  const [dashboardErrors, setDashboardErrors] = useState({});
  const [monthlyPeriod, setMonthlyPeriod] = useState('6');
  const [monthlyApplications, setMonthlyApplications] = useState(null);
  const [isLoadingMonthlyApplications, setIsLoadingMonthlyApplications] = useState(true);
  const [monthlyApplicationsError, setMonthlyApplicationsError] = useState('');
  const [recentApplications, setRecentApplications] = useState([]);
  const [isLoadingRecentApplications, setIsLoadingRecentApplications] = useState(true);
  const [recentApplicationsError, setRecentApplicationsError] = useState('');

  useEffect(() => {
    let isMounted = true;
    const now = new Date();
    const storedAuthData = window.localStorage.getItem('authData');
    setAccess(readStoredAccess());

    if (storedAuthData) {
      try {
        const name = getDisplayName(JSON.parse(storedAuthData));
        if (name) setUserName(name);
      } catch {
        window.localStorage.removeItem('authData');
      }
    }

    setGreeting(getGreeting(now));
    setToday(
      now.toLocaleDateString('en-US', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    );

    const loadDashboardData = async () => {
      const results = await Promise.allSettled([
        getDashboardSummary(),
        getLeadWorkflow(),
        getPortfolioByProduct(),
      ]);

      if (!isMounted) return;

      const errors = {};
      if (results[0].status === 'fulfilled') {
        setDashboardSummary(results[0].value);
      } else {
        errors.summary = results[0].reason?.message || 'Unable to load dashboard summary.';
      }
      if (results[1].status === 'fulfilled') {
        setLeadWorkflow(results[1].value);
      } else {
        errors.workflow = results[1].reason?.message || 'Unable to load lead workflow.';
      }
      if (results[2].status === 'fulfilled') {
        setPortfolioData(results[2].value);
      } else {
        errors.portfolio = results[2].reason?.message || 'Unable to load portfolio by product.';
      }
      setDashboardErrors(errors);
    };

    loadDashboardData();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    try {
      window.sessionStorage.removeItem('los-auth-redirect-ts');
    } catch {
      // Ignore storage errors.
    }

    const hasSession = () => {
      try {
        if (window.sessionStorage.getItem(LOGOUT_PENDING_KEY) === 'true') return false;
        const stored = window.localStorage.getItem('authData');
        const auth = stored ? JSON.parse(stored) : null;
        return typeof auth?.accessToken === 'string' && Boolean(auth.accessToken.trim());
      } catch {
        return false;
      }
    };

    if (!hasSession()) return undefined;

    const currentState = window.history.state && typeof window.history.state === 'object'
      ? window.history.state
      : {};
    if (!currentState.losDashboardGuard) {
      window.history.replaceState(
        { ...currentState, losDashboardRoot: true },
        '',
        window.location.href,
      );
      window.history.pushState(
        { ...currentState, losDashboardRoot: false, losDashboardGuard: true },
        '',
        window.location.href,
      );
    }

    const handleDashboardBack = (event) => {
      if (!hasSession()) return;
      if (event.state?.losDashboardRoot) {
        const nextState = event.state && typeof event.state === 'object' ? event.state : {};
        window.history.pushState(
          { ...nextState, losDashboardRoot: false, losDashboardGuard: true },
          '',
          window.location.href,
        );
      }
    };

    window.addEventListener('popstate', handleDashboardBack);
    return () => window.removeEventListener('popstate', handleDashboardBack);
  }, []);

  useEffect(() => {
    let isCurrent = true;

    getRecentLeads()
      .then((items) => {
        if (isCurrent) setRecentApplications(items);
      })
      .catch((error) => {
        if (isCurrent) {
          setRecentApplicationsError(
            error instanceof Error ? error.message : 'Unable to load recent applications.',
          );
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoadingRecentApplications(false);
      });

    return () => {
      isCurrent = false;
    };
  }, []);

  useEffect(() => {
    let isCurrent = true;
    setMonthlyApplications(null);
    setMonthlyApplicationsError('');
    setIsLoadingMonthlyApplications(true);

    getMonthlyApplications(monthlyPeriod)
      .then((data) => {
        if (isCurrent) setMonthlyApplications(data);
      })
      .catch((error) => {
        if (isCurrent) {
          setMonthlyApplicationsError(
            error instanceof Error ? error.message : 'Unable to load monthly applications.',
          );
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoadingMonthlyApplications(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [monthlyPeriod]);

  const leadStages = getCollection(leadWorkflow, [
    'stages',
    'workflow',
    'statuses',
    'leadStatuses',
    'leadWorkflow',
    'leadStatusWorkflow',
  ]);
  const portfolioProducts = getCollection(portfolioData, [
    'products',
    'portfolio',
    'items',
    'portfolioByProduct',
    'productPortfolio',
  ]);
  const maxMonthlyApplicationCount = Math.max(
    0,
    ...(monthlyApplications || []).map((item) => item.count),
  );
  const monthlyChartMax = Math.max(5, Math.ceil(maxMonthlyApplicationCount / 5) * 5);
  const monthlyChartTicks = Array.from({ length: 6 }, (_, index) => (monthlyChartMax / 5) * index);
  const periodLabel = monthlyPeriod === '6'
    ? 'Last 6 Months'
    : monthlyPeriod === '12'
      ? 'Last 12 Months'
      : 'Yearly';

  return (
    <AppShell title="Overview">
      <main className="dashboard-page">
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Google+Sans:ital,opsz,wght@0,17..18,400..700;1,17..18,400..700&display=swap"
        />
        <header className="dashboard-heading">
          <div>
            <p className="dashboard-date">{today}</p>
            <h1>{greeting}, {userName}</h1>
          </div>
          <InterestRateCalculator />
        </header>

        <section className="dashboard-metrics" aria-label="Portfolio overview">
          {getApiError(dashboardErrors, 'summary') && (
            <p className="dashboard-api-error" role="alert">
              {dashboardErrors.summary}
            </p>
          )}
          {metrics.map(({ label, key, currency, color, action, Icon }) => (
            <article className={`dashboard-metric ${color}`} key={label}>
              <div className="metric-icon-row">
                <span className="metric-icon">
                  <Icon size={16} strokeWidth={2.2} aria-hidden="true" />
                </span>
                <ChevronRight className="metric-chevron" size={14} aria-hidden="true" />
              </div>
              <p>{label}</p>
              <strong>{dashboardSummary ? formatMetricValue(dashboardSummary[key], currency) : '—'}</strong>
              <Link className="metric-action" href="/loan_application">
                {action}
                <ArrowUp className="metric-action-arrow" size={15} aria-hidden="true" />
              </Link>
            </article>
          ))}
        </section>

        <section className="dashboard-overview">
          <article className="dashboard-card status-card">
            <div className="card-heading">
              <h2 className="chart-title">
                <UsersRound size={17} aria-hidden="true" />
                Lead Status Workflow
              </h2>
              <span className="chart-period">{leadStages.length} stages</span>
            </div>
            <ol className="lead-status-stages" aria-label="Lead status workflow">
              {getApiError(dashboardErrors, 'workflow') ? (
                <li className="dashboard-api-error" role="alert">{dashboardErrors.workflow}</li>
              ) : leadStages.length ? leadStages.map((stage, index) => (
                <li className="lead-status-stage" key={`${getLeadStageName(stage)}-${index}`}>
                  <span className="lead-stage-number">{index + 1}</span>
                  <span>{getLeadStageName(stage) || `Stage ${index + 1}`}</span>
                  {getLeadStageCount(stage) !== null && (
                    <strong>{new Intl.NumberFormat('en-IN').format(getLeadStageCount(stage))}</strong>
                  )}
                </li>
              )) : (
                <li>{leadWorkflow === null ? 'Loading lead workflow…' : 'No lead workflow data available.'}</li>
              )}
            </ol>
          </article>

          <article className="dashboard-card monthly-card">
            <div className="card-heading">
              <h2 className="chart-title">
                <TrendingUp size={17} aria-hidden="true" />
                Monthly Loan Applications
              </h2>
              <label className="chart-period">
                <select
                  aria-label="Monthly application period"
                  value={monthlyPeriod}
                  onChange={(event) => setMonthlyPeriod(event.target.value)}
                >
                  <option value="6">Last 6 Months</option>
                  <option value="12">Last 12 Months</option>
                  <option value="yearly">Yearly</option>
                </select>
                <ChevronDown size={13} aria-hidden="true" />
              </label>
            </div>
            {isLoadingMonthlyApplications ? (
              <p className="monthly-chart-message" role="status">Loading monthly applications...</p>
            ) : monthlyApplicationsError ? (
              <p className="dashboard-api-error monthly-chart-message" role="alert">{monthlyApplicationsError}</p>
            ) : monthlyApplications?.length ? (
              <svg
                className="monthly-chart"
                viewBox="0 0 600 170"
                role="img"
                aria-label={`Loan applications: ${periodLabel.toLowerCase()}`}
              >
                <defs>
                  <linearGradient id="monthlyApplicationsGradient" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#4598ff" />
                    <stop offset="100%" stopColor="#1762cf" />
                  </linearGradient>
                </defs>
                {monthlyChartTicks.map((tick) => {
                  const y = 132 - (tick / monthlyChartMax) * 112;
                  return (
                    <g key={tick}>
                      <line className="chart-gridline" x1="45" y1={y} x2="590" y2={y} />
                      <text className="chart-axis-label" x="37" y={y + 3} textAnchor="end">
                        {new Intl.NumberFormat('en-IN').format(tick)}
                      </text>
                    </g>
                  );
                })}
                {monthlyApplications.map((item, index) => {
                  const barHeight = (item.count / monthlyChartMax) * 112;
                  const segmentWidth = 545 / monthlyApplications.length;
                  const barWidth = Math.min(34, segmentWidth * 0.68);
                  const x = 45 + index * segmentWidth + (segmentWidth - barWidth) / 2;
                  const y = 132 - barHeight;
                  const label = item.month ? item.month.slice(0, 3) : String(item.year);

                  return (
                    <g key={`${item.year}-${item.month || 'year'}-${index}`}>
                      <text className="chart-bar-value" x={x + barWidth / 2} y={y - 5} textAnchor="middle">
                        {new Intl.NumberFormat('en-IN').format(item.count)}
                      </text>
                      <rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={barHeight}
                        rx="4"
                        fill="url(#monthlyApplicationsGradient)"
                      />
                      <text className="chart-month-label" x={x + barWidth / 2} y="153" textAnchor="middle">
                        {label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            ) : (
              <p className="monthly-chart-message">No monthly application data available.</p>
            )}
          </article>
        </section>

        <section className="dashboard-card portfolio-card">
          <div className="card-heading">
            <h2>Portfolio by product</h2>
            <span className="sample-label">Live data</span>
          </div>
          <div className="product-grid">
            {getApiError(dashboardErrors, 'portfolio') ? (
              <p className="dashboard-api-error" role="alert">{dashboardErrors.portfolio}</p>
            ) : portfolioProducts.length ? portfolioProducts.map((product, index) => {
              const share = getProductShare(product, portfolioData?.totalAmount, portfolioData);
              const name = getProductName(product) || `Product ${index + 1}`;
              return (
                <div className="product-item" key={`${name}-${index}`}>
                  <div className="product-label">
                    <span>{name}</span>
                    <strong>{share.toFixed(1)}%</strong>
                  </div>
                  <div className="product-track">
                    <span
                      className={`product-fill ${productColors[index % productColors.length]}`}
                      style={{ width: `${share}%` }}
                    />
                  </div>
                </div>
              );
            }) : (
              <p>{portfolioData === null ? 'Loading portfolio…' : 'No portfolio data available.'}</p>
            )}
          </div>
        </section>

        <section className="dashboard-bottom-grid">
          <article className="dashboard-card recent-card">
            <div className="card-heading">
              <h2>Recent Loan Applications</h2>
              <Link href="/loan_application" className="view-all">
                View All <ChevronRight size={14} aria-hidden="true" />
              </Link>
            </div>
            <div className="recent-table-wrap">
              <table className="recent-table">
                <thead>
                  <tr>
                    <th>Lead ID</th>
                    <th>Applicant Name</th>
                    <th>Loan Type</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Applied On</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoadingRecentApplications ? (
                    <tr><td colSpan={6}>Loading recent applications...</td></tr>
                  ) : recentApplicationsError ? (
                    <tr><td className="dashboard-api-error" colSpan={6} role="alert">{recentApplicationsError}</td></tr>
                  ) : recentApplications.length ? recentApplications.map((application, index) => {
                    const status = application.leadStatus || application.status || '';
                    return (
                      <tr key={getRecentLeadId(application) || index}>
                        <td><strong className="application-id">{getRecentLeadId(application)}</strong></td>
                        <td>{getRecentLeadApplicantName(application)}</td>
                        <td>{getRecentLeadLoanType(application)}</td>
                        <td className="application-amount">{getRecentLeadAmount(application)}</td>
                        <td>
                          {status ? (
                            <span className={`application-status ${String(status).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>
                              {status}
                            </span>
                          ) : '—'}
                        </td>
                        <td className="updated-time">{getRecentLeadAppliedDate(application)}</td>
                      </tr>
                    );
                  }) : (
                    <tr><td colSpan={6}>No recent applications available.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </article>

          <article className="dashboard-card quick-actions-card">
            <div className="card-heading">
              <h2 className="chart-title">
                <Zap size={17} aria-hidden="true" />
                Quick Actions
              </h2>
            </div>
            <nav className="quick-action-grid" aria-label="Quick actions">
              {quickActions.filter(({ href }) => canAccessRoute(access, href)).map(({ label, href, Icon, color }) => (
                <Link className={`quick-action ${color}`} href={href} key={label}>
                  <span className="quick-action-icon">
                    <Icon size={16} aria-hidden="true" />
                  </span>
                  <span>{label}</span>
                </Link>
              ))}
            </nav>
          </article>
        </section>
      </main>

      <style jsx>{`
        .dashboard-page {
          min-height: calc(100vh - 68px);
          margin: -32px -36px -48px;
          padding: 24px;
          background: #f4f7f7;
          color: #173f49;
          font-family: "Google Sans", Arial, sans-serif;
          font-weight: 500;
        }

        @media (min-width: 1200px) {
          .dashboard-page > header,
          .dashboard-page > section {
            box-sizing: border-box;
            max-width: 1560px;
            margin-right: auto;
            margin-left: auto;
          }
        }

        .dashboard-heading {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 20px;
          margin-bottom: 12px;
        }

        .dashboard-date {
          margin: 0 0 4px;
          color: #738984;
          font-size: 12px;
          font-weight: 500;
        }

        .dashboard-heading h1 {
          margin: 0;
          color: #173f49;
          font-size: 24px;
          font-weight: 700;
          letter-spacing: -0.6px;
          line-height: 1.25;
        }

        .dashboard-metrics {
          display: grid;
          grid-template-columns: repeat(6, minmax(0, 1fr));
          gap: 12px;
          margin-bottom: 13px;
        }

        .dashboard-api-error {
          grid-column: 1 / -1;
          margin: 0;
          color: #b42318;
          font-size: 11px;
        }

        .dashboard-metric,
        .dashboard-card {
          border: 1px solid #dfe8e8;
          border-radius: 12px;
          background: #fff;
        }

        .dashboard-metric {
          display: flex;
          min-width: 0;
          width: 80%;
          min-height: 166px;
          flex-direction: column;
          justify-self: center;
          padding: 12px 11px 10px;
          box-shadow: 0 3px 12px rgb(22 53 89 / 8%);
        }

        .dashboard-metric.blue { background: linear-gradient(135deg, #f8fbff, #eaf2ff); }
        .dashboard-metric.orange { background: linear-gradient(135deg, #fffdfa, #fff0dd); }
        .dashboard-metric.green { background: linear-gradient(135deg, #f7fffb, #e4f7ef); }
        .dashboard-metric.red { background: linear-gradient(135deg, #fffafb, #ffeaee); }
        .dashboard-metric.purple { background: linear-gradient(135deg, #fdfaff, #f1eaff); }
        .dashboard-metric.teal { background: linear-gradient(135deg, #f7ffff, #def6f4); }

        .metric-icon-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 6px;
        }

        .metric-icon {
          display: inline-flex;
          width: 35px;
          height: 35px;
          align-items: center;
          justify-content: center;
          border-radius: 50%;
          background: #2878eb;
          color: #fff;
        }

        .orange .metric-icon { background: #ff9f27; }
        .green .metric-icon { background: #18b879; }
        .red .metric-icon { background: #ef4e59; }
        .purple .metric-icon { background: #8653e8; }
        .teal .metric-icon { background: #0ab9b6; }

        .metric-chevron {
          color: #7da8ef;
        }

        .orange .metric-chevron { color: #efa43c; }
        .green .metric-chevron { color: #39b985; }
        .red .metric-chevron { color: #e87983; }
        .purple .metric-chevron { color: #a48bdf; }
        .teal .metric-chevron { color: #4abfbc; }

        .dashboard-metric p {
          min-height: 16px;
          margin: 0 0 3px;
          color: #172d4c;
          font-size: 10px;
          font-weight: 700;
          line-height: 1.3;
        }

        .dashboard-metric strong {
          display: block;
          color: #142c50;
          font-size: clamp(16px, 1.32vw, 23px);
          font-weight: 700;
          letter-spacing: -0.6px;
          line-height: 1.2;
          white-space: nowrap;
        }

        .metric-action {
          display: flex;
          min-height: 25px;
          align-items: flex-end;
          justify-content: space-between;
          gap: 4px;
          margin-top: auto;
          padding-top: 6px;
          border-top: 1px solid rgb(79 111 150 / 12%);
          color: #172d4c;
          font-size: 9px;
          font-weight: 700;
          line-height: 1.25;
          text-decoration: none;
        }

        .metric-action:hover,
        .metric-action:focus-visible {
          color: #1769d2;
        }

        .metric-action-arrow {
          flex: 0 0 auto;
          color: #2878eb;
          transform: rotate(45deg);
        }

        .dashboard-overview {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
          margin-bottom: 13px;
        }

        .dashboard-card {
          min-width: 0;
          padding: 15px;
        }

        .status-card,
        .monthly-card {
          min-height: 190px;
        }

        .card-heading {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 10px;
        }

        .card-heading h2 {
          margin: 0;
          color: #173f49;
          font-size: 15px;
          font-weight: 700;
          letter-spacing: -0.2px;
        }

        .chart-title {
          display: flex;
          align-items: center;
          gap: 7px;
        }

        .chart-title svg {
          flex: 0 0 auto;
          color: #2878eb;
        }

        .chart-period {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          border: 1px solid #dce5f1;
          border-radius: 6px;
          padding: 5px 8px;
          color: #263d5e;
          font-size: 10px;
          font-weight: 500;
          white-space: nowrap;
        }

        .chart-period select {
          appearance: none;
          border: 0;
          background: transparent;
          color: inherit;
          font: inherit;
          cursor: pointer;
        }

        .sample-label {
          color: #899b97;
          font-size: 10px;
          font-weight: 500;
        }

        .lead-status-stages {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
          margin: 8px 0 0;
          padding: 0;
          list-style: none;
        }

        .lead-status-stage {
          display: flex;
          min-width: 0;
          min-height: 34px;
          align-items: center;
          gap: 8px;
          padding: 5px 8px;
          border: 1px solid #e3eaf2;
          border-radius: 6px;
          background: #f8fafc;
          color: #344e6a;
          font-size: 10px;
          font-weight: 600;
          line-height: 1.25;
        }

        .lead-stage-number {
          display: grid;
          width: 19px;
          height: 19px;
          flex: none;
          place-items: center;
          border-radius: 50%;
          background: #e8f0fc;
          color: #326ed0;
          font-size: 9px;
          font-weight: 800;
        }

        .monthly-chart {
          display: block;
          width: 100%;
          height: 145px;
          overflow: visible;
        }

        .monthly-chart-message {
          display: grid;
          min-height: 145px;
          place-items: center;
          margin: 0;
          color: #718284;
          font-size: 11px;
          text-align: center;
        }

        .chart-gridline {
          stroke: #e6edf5;
          stroke-width: 1;
        }

        .chart-axis-label,
        .chart-month-label {
          fill: #526782;
          font-family: inherit;
          font-size: 10px;
        }

        .chart-bar-value {
          fill: #142c50;
          font-family: inherit;
          font-size: 10px;
          font-weight: 700;
        }

        .portfolio-card {
          margin-bottom: 13px;
          padding: 15px;
        }

        .portfolio-card .card-heading {
          margin-bottom: 13px;
        }

        .product-grid {
          display: grid;
          grid-auto-flow: column;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          grid-template-rows: repeat(3, minmax(20px, auto));
          column-gap: 35px;
          row-gap: 7px;
        }

        .product-item {
          min-width: 0;
        }

        .product-label {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 3px;
          color: #263d5e;
          font-size: 12px;
          font-weight: 500;
        }

        .product-label strong {
          color: #142c50;
          font-weight: 700;
        }

        .product-track {
          height: 6px;
          overflow: hidden;
          border-radius: 5px;
          background: #e8eef5;
        }

        .product-fill {
          display: block;
          height: 100%;
          border-radius: inherit;
        }

        .product-fill.gold { background: #2878eb; }
        .product-fill.home { background: #6ea6f2; }
        .product-fill.personal { background: #1762cf; }
        .product-fill.vehicle { background: #8dbaf4; }
        .product-fill.business { background: #4c8be6; }
        .product-fill.education { background: #b2d0f7; }

        .dashboard-bottom-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.8fr) minmax(240px, 0.7fr);
          gap: 12px;
          align-items: stretch;
          margin-bottom: 13px;
        }

        .recent-card,
        .quick-actions-card {
          padding: 15px 15px 10px;
        }

        .recent-card .card-heading,
        .quick-actions-card .card-heading {
          margin-bottom: 8px;
        }

        .view-all:link,
        .view-all:visited {
          display: inline-flex;
          align-items: center;
          border-radius: 6px;
          gap: 3px;
          padding: 5px 6px;
          color: #2878eb;
          font-size: 11px;
          font-weight: 700;
          text-decoration: none;
        }

        .view-all:hover,
        .view-all:active,
        .view-all:focus-visible {
          background: #eaf2ff;
        }

        .quick-actions-card .chart-title svg {
          color: #f59e0b;
        }

        .quick-action-grid {
          display: grid;
          grid-template-columns: minmax(0, 1fr);
          gap: 8px;
        }

        :global(a.quick-action),
        :global(a.quick-action:link),
        :global(a.quick-action:visited) {
          display: flex;
          min-width: 0;
          min-height: 46px;
          align-items: center;
          gap: 7px;
          border: 1px solid transparent;
          border-radius: 9px;
          padding: 6px 7px;
          background: #f1f6ff;
          color: #17365e;
          font-size: 10px;
          font-weight: 600;
          line-height: 1.2;
          text-decoration: none;
          transition: background-color 140ms ease, border-color 140ms ease;
        }

        :global(a.quick-action:hover),
        :global(a.quick-action:focus-visible) {
          border-color: #c9dcfb;
          background: #e8f1ff;
          color: #17365e;
          text-decoration: none;
        }

        :global(a.quick-action:focus-visible) {
          outline: 2px solid #2878eb;
          outline-offset: 2px;
        }

        .quick-action-icon {
          display: inline-flex;
          width: 29px;
          height: 29px;
          flex: 0 0 29px;
          align-items: center;
          justify-content: center;
          border-radius: 8px;
          background: #dceaff;
          color: #2878eb;
        }

        :global(a.quick-action.green) {
          background: #effaf5;
          color: #17365e;
          text-decoration: none;
        }

        :global(a.quick-action.green .quick-action-icon) {
          background: #d7f5e8;
          color: #13a66b;
        }

        :global(a.quick-action.purple) {
          background: #f6f1ff;
          color: #17365e;
          text-decoration: none;
        }

        :global(a.quick-action.purple .quick-action-icon) {
          background: #eadfff;
          color: #8852df;
        }

        :global(a.quick-action.orange) {
          background: #fff7ec;
          color: #17365e;
          text-decoration: none;
        }

        :global(a.quick-action.orange .quick-action-icon) {
          background: #ffebcf;
          color: #e88a13;
        }

        :global(a.quick-action.teal) {
          background: #eefafa;
          color: #17365e;
          text-decoration: none;
        }

        :global(a.quick-action.teal .quick-action-icon) {
          background: #d5f3f2;
          color: #0b9f9e;
        }

        .recent-table-wrap {
          overflow-x: auto;
        }

        .recent-table {
          width: 100%;
          min-width: 560px;
          border-collapse: collapse;
          color: #263d5e;
          font-size: 11px;
          font-weight: 500;
          text-align: left;
        }

        .recent-table th {
          padding: 7px 8px;
          background: #f1f5fc;
          color: #526782;
          font-size: 10px;
          font-weight: 700;
          text-transform: uppercase;
        }

        .recent-table th:first-child {
          border-radius: 7px 0 0 7px;
        }

        .recent-table th:last-child {
          border-radius: 0 7px 7px 0;
        }

        .recent-table td {
          padding: 7px 8px;
          border-bottom: 1px solid #e8eef5;
          white-space: nowrap;
        }

        .recent-table tbody tr:last-child td {
          border-bottom: 0;
        }

        .application-id {
          color: #1762cf;
          font-size: 11px;
          font-weight: 700;
        }

        .application-amount {
          color: #142c50;
          font-weight: 700;
        }

        .updated-time {
          color: #526782;
        }

        .application-status {
          display: inline-flex;
          align-items: center;
          min-height: 17px;
          padding: 2px 8px;
          border-radius: 10px;
          background: #eaf2ff;
          color: #1762cf;
          font-size: 10px;
          font-weight: 700;
        }

        .application-status.approved {
          background: #dcfce7;
          color: #15803d;
        }

        .application-status.pending,
        .application-status.returned {
          background: #fff1df;
          color: #b45309;
        }

        .application-status.rejected {
          background: #fee2e2;
          color: #b91c1c;
        }

        .application-status.awaiting-kyc,
        .application-status.draft {
          background: #f3e8ff;
          color: #7e22ce;
        }

        .application-status.in-review,
        .application-status.under-review {
          background: #dbeafe;
          color: #1d4ed8;
        }

        @media (max-width: 1100px) {
          .dashboard-page {
            margin-top: -32px;
            margin-bottom: -48px;
            margin-right: -26px;
            margin-left: -26px;
            padding: 24px;
          }

          .dashboard-metrics {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }

          .dashboard-bottom-grid {
            grid-template-columns: minmax(0, 1.5fr) minmax(240px, 0.65fr);
          }
        }

        @media (max-width: 680px) {
          .dashboard-page {
            margin: -23px -15px -34px;
            padding: 16px;
          }

          .dashboard-heading {
            align-items: flex-start;
            flex-direction: row;
            gap: 12px;
          }

          .dashboard-heading h1 {
            font-size: 22px;
          }

          .dashboard-metrics {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px;
          }

          .dashboard-metric {
            min-height: 152px;
            padding: 10px 8px;
          }

          .dashboard-metric strong {
            font-size: clamp(16px, 4vw, 20px);
          }

          .dashboard-overview {
            grid-template-columns: 1fr;
            gap: 9px;
          }

          .dashboard-bottom-grid {
            grid-template-columns: 1fr;
          }

          .product-grid {
            column-gap: 18px;
          }

          .lead-status-stages {
            gap: 6px;
          }
        }

        @media (max-width: 420px) {
          .dashboard-metric strong {
            font-size: 17px;
          }

          .product-grid {
            grid-auto-flow: row;
            grid-template-columns: 1fr;
            grid-template-rows: none;
          }
        }
      `}</style>
    </AppShell>
  );
}
