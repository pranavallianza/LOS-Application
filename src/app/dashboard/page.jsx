'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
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
import { api } from '../../services/api';
import { getCustomerName } from '../../components/GoldLoanApplication';

const applicationStatuses = [
  { label: 'Approved', value: 680, percent: 54, color: '#2878eb' },
  { label: 'Pending', value: 245, percent: 20, color: '#f49b26' },
  { label: 'Rejected', value: 125, percent: 10, color: '#18b879' },
  { label: 'In Progress', value: 200, percent: 16, color: '#a855ee' },
];

const monthlyApplications = [
  { month: 'Jul', value: 120 },
  { month: 'Aug', value: 145 },
  { month: 'Sep', value: 170 },
  { month: 'Oct', value: 155 },
  { month: 'Nov', value: 210 },
  { month: 'Dec', value: 190 },
];
const applicationTotal = applicationStatuses.reduce((total, status) => total + status.value, 0);
const statusChartCircumference = 2 * Math.PI * 58;

const products = [
  { name: 'Gold loan', share: 34, color: 'gold' },
  { name: 'Home loan', share: 12, color: 'home' },
  { name: 'Personal loan', share: 24, color: 'personal' },
  { name: 'Vehicle loan', share: 8, color: 'vehicle' },
  { name: 'Business loan', share: 18, color: 'business' },
  { name: 'Education loan', share: 4, color: 'education' },
];

const metrics = [
  {
    label: 'Total Applications',
    value: '1,250',
    change: '12%',
    direction: 'up',
    color: 'blue',
    action: 'View Loan Applications',
    Icon: FileText,
  },
  {
    label: 'Pending Applications',
    value: '245',
    change: '8%',
    direction: 'up',
    color: 'orange',
    action: 'View Pending Cases',
    Icon: Clock3,
  },
  {
    label: 'Approved Loans',
    value: '680',
    change: '15%',
    direction: 'up',
    color: 'green',
    action: 'View Approved Loans',
    Icon: Check,
  },
  {
    label: 'Rejected Loans',
    value: '125',
    change: '5%',
    direction: 'down',
    color: 'red',
    action: 'View Rejected Loans',
    Icon: X,
  },
  {
    label: 'Total Loan Amount',
    value: '₹ 45.50 Cr',
    change: '14%',
    direction: 'up',
    color: 'purple',
    action: 'View Details',
    Icon: IndianRupee,
  },
  {
    label: 'Total Disbursed Amount',
    value: '₹ 38.20 Cr',
    change: '16%',
    direction: 'up',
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

export default function DashboardPage() {
  const [greeting, setGreeting] = useState('Good day');
  const [userName, setUserName] = useState('User');
  const [today, setToday] = useState('');

  useEffect(() => {
    const now = new Date();
    const storedAuthData = window.localStorage.getItem('authData');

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
  }, []);

  const recentApplications = api.applications.slice(0, 4);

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
        </header>

        <section className="dashboard-metrics" aria-label="Portfolio overview">
          {metrics.map(({ label, value, change, direction, color, action, Icon }) => (
            <article className={`dashboard-metric ${color}`} key={label}>
              <div className="metric-icon-row">
                <span className="metric-icon">
                  <Icon size={16} strokeWidth={2.2} aria-hidden="true" />
                </span>
                <ChevronRight className="metric-chevron" size={14} aria-hidden="true" />
              </div>
              <p>{label}</p>
              <strong>{value}</strong>
              <span className={`metric-change ${direction}`}>
                {direction === 'up' ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
                {change} <span>vs last month</span>
              </span>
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
                <BarChart3 size={17} aria-hidden="true" />
                Loan Application Status
              </h2>
              <span className="chart-period">
                Last 30 Days
                <ChevronDown size={13} aria-hidden="true" />
              </span>
            </div>
            <div className="status-content">
              <svg
                className="status-donut"
                viewBox="0 0 180 180"
                role="img"
                aria-label={`Loan application status: ${applicationTotal.toLocaleString()} total applications`}
              >
                <g transform="rotate(-90 90 90)">
                  <circle
                    cx="90"
                    cy="90"
                    r="58"
                    fill="none"
                    stroke="#e8eef5"
                    strokeWidth="27"
                  />
                  {applicationStatuses.map((status, index) => {
                    const previousPercent = applicationStatuses
                      .slice(0, index)
                      .reduce((total, item) => total + item.percent, 0);

                    return (
                      <circle
                        key={status.label}
                        cx="90"
                        cy="90"
                        r="58"
                        fill="none"
                        stroke={status.color}
                        strokeWidth="27"
                        strokeDasharray={`${statusChartCircumference * status.percent / 100} ${statusChartCircumference}`}
                        strokeDashoffset={-statusChartCircumference * previousPercent / 100}
                      />
                    );
                  })}
                </g>
                <text className="donut-total" x="90" y="86" textAnchor="middle">
                  {applicationTotal.toLocaleString()}
                </text>
                <text className="donut-caption" x="90" y="105" textAnchor="middle">
                  Total
                </text>
              </svg>
              <ul className="status-legend" aria-label="Application status breakdown">
                {applicationStatuses.map((status) => (
                  <li key={status.label}>
                    <i className="status-marker" style={{ backgroundColor: status.color }} />
                    <span>{status.label}</span>
                    <strong>{status.percent}%</strong>
                    <span className="status-count">({status.value})</span>
                  </li>
                ))}
              </ul>
            </div>
          </article>

          <article className="dashboard-card monthly-card">
            <div className="card-heading">
              <h2 className="chart-title">
                <TrendingUp size={17} aria-hidden="true" />
                Monthly Loan Applications
              </h2>
              <span className="chart-period">
                Last 6 Months
                <ChevronDown size={13} aria-hidden="true" />
              </span>
            </div>
            <svg
              className="monthly-chart"
              viewBox="0 0 600 170"
              role="img"
              aria-label="Monthly loan applications for the last six months"
            >
              <defs>
                <linearGradient id="monthlyApplicationsGradient" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#4598ff" />
                  <stop offset="100%" stopColor="#1762cf" />
                </linearGradient>
              </defs>
              {[0, 50, 100, 150, 200, 250].map((tick) => {
                const y = 132 - (tick / 250) * 112;
                return (
                  <g key={tick}>
                    <line className="chart-gridline" x1="45" y1={y} x2="590" y2={y} />
                    <text className="chart-axis-label" x="37" y={y + 3} textAnchor="end">
                      {tick}
                    </text>
                  </g>
                );
              })}
              {monthlyApplications.map((item, index) => {
                const barHeight = (item.value / 250) * 112;
                const x = 46 + index * 90 + 28;
                const y = 132 - barHeight;

                return (
                  <g key={item.month}>
                    <text className="chart-bar-value" x={x + 17} y={y - 5} textAnchor="middle">
                      {item.value}
                    </text>
                    <rect
                      x={x}
                      y={y}
                      width="34"
                      height={barHeight}
                      rx="4"
                      fill="url(#monthlyApplicationsGradient)"
                    />
                    <text className="chart-month-label" x={x + 17} y="153" textAnchor="middle">
                      {item.month}
                    </text>
                  </g>
                );
              })}
            </svg>
          </article>
        </section>

        <section className="dashboard-card portfolio-card">
          <div className="card-heading">
            <h2>Portfolio by product</h2>
            <span className="sample-label">Sample data</span>
          </div>
          <div className="product-grid">
            {products.map((product) => (
              <div className="product-item" key={product.name}>
                <div className="product-label">
                  <span>{product.name}</span>
                  <strong>{product.share}%</strong>
                </div>
                <div className="product-track">
                  <span
                    className={`product-fill ${product.color}`}
                    style={{ width: `${product.share}%` }}
                  />
                </div>
              </div>
            ))}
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
                    <th>Application ID</th>
                    <th>Applicant Name</th>
                    <th>Loan Type</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Applied On</th>
                  </tr>
                </thead>
                <tbody>
                  {recentApplications.map((application) => (
                    <tr key={application.id}>
                      <td><strong className="application-id">{application.id}</strong></td>
                      <td>{getCustomerName(application)}</td>
                      <td>{application.product}</td>
                      <td className="application-amount">{formatAmount(application.amount)}</td>
                      <td>
                        <span className={`application-status ${application.status.toLowerCase().replace(/ /g, '-')}`}>
                          {application.status}
                        </span>
                      </td>
                      <td className="updated-time">
                        {application.applicationDate || application.updated}
                      </td>
                    </tr>
                  ))}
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
              {quickActions.map(({ label, href, Icon, color }) => (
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

        .metric-change {
          display: flex;
          align-items: center;
          gap: 3px;
          margin-top: 6px;
          color: #10aa6b;
          font-size: 9px;
          font-weight: 700;
          white-space: nowrap;
        }

        .metric-change.down {
          color: #ec4b56;
        }

        .metric-change span {
          color: #62738c;
          font-weight: 500;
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

        .sample-label {
          color: #899b97;
          font-size: 10px;
          font-weight: 500;
        }

        .status-content {
          display: grid;
          grid-template-columns: minmax(135px, 0.95fr) minmax(150px, 1.05fr);
          align-items: center;
          gap: 10px;
          min-height: 140px;
        }

        .status-donut {
          display: block;
          width: 150px;
          max-width: 100%;
          height: 150px;
          margin: 0 auto;
        }

        .donut-total {
          fill: #142c50;
          font-size: 20px;
          font-weight: 700;
        }

        .donut-caption {
          fill: #526782;
          font-size: 11px;
          font-weight: 500;
        }

        .status-legend {
          display: grid;
          gap: 12px;
          margin: 0;
          padding: 0;
          list-style: none;
        }

        .status-legend li {
          display: grid;
          grid-template-columns: 10px minmax(0, 1fr) auto auto;
          align-items: center;
          gap: 7px;
          color: #263d5e;
          font-size: 11px;
          font-weight: 500;
        }

        .status-marker {
          width: 10px;
          height: 10px;
          border-radius: 50%;
        }

        .status-legend strong {
          color: #142c50;
          font-size: 11px;
          font-weight: 700;
        }

        .status-count {
          color: #526782;
          font-size: 11px;
          text-align: right;
        }

        .monthly-chart {
          display: block;
          width: 100%;
          height: 145px;
          overflow: visible;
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
          grid-template-columns: minmax(0, 1.3fr) minmax(300px, 0.9fr);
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
          grid-template-columns: repeat(3, minmax(0, 1fr));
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
            grid-template-columns: minmax(0, 1.2fr) minmax(260px, 0.8fr);
          }
        }

        @media (max-width: 680px) {
          .dashboard-page {
            margin: -23px -15px -34px;
            padding: 16px;
          }

          .dashboard-heading {
            align-items: flex-start;
            flex-direction: column;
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

          .quick-action-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .product-grid {
            column-gap: 18px;
          }

          .status-content {
            grid-template-columns: minmax(110px, 0.85fr) minmax(135px, 1.15fr);
            gap: 8px;
          }

          .status-donut {
            width: clamp(110px, 36vw, 150px);
            height: auto;
          }

          .status-legend {
            gap: 10px;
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
