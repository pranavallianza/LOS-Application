'use client';

import { useEffect, useMemo, useState } from 'react';
import { Calculator, Download, RotateCcw, X } from 'lucide-react';

const INITIAL_VALUES = {
  amount: '1000000',
  rate: '10.5',
  tenure: '60',
  processingFee: '1',
  extraPayment: '0',
  comparisonRate: '9.5',
};

const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

function calculateEmi(principal, annualRate, months) {
  const monthlyRate = annualRate / 1200;
  if (monthlyRate === 0) return principal / months;
  const growth = (1 + monthlyRate) ** months;
  return (principal * monthlyRate * growth) / (growth - 1);
}

function createSchedule(principal, annualRate, months, extraPayment = 0) {
  const monthlyRate = annualRate / 1200;
  const emi = calculateEmi(principal, annualRate, months);
  let balance = principal;
  let totalInterest = 0;
  const rows = [];

  for (let month = 1; month <= months && balance > 0.005; month += 1) {
    const openingBalance = balance;
    const interest = openingBalance * monthlyRate;
    const payment = Math.min(openingBalance + interest, emi + extraPayment);
    const principalPaid = Math.min(openingBalance, payment - interest);
    balance = Math.max(0, openingBalance - principalPaid);
    totalInterest += interest;
    rows.push({
      month,
      payment: Math.round((principalPaid + interest) * 100) / 100,
      principal: Math.round(principalPaid * 100) / 100,
      interest: Math.round(interest * 100) / 100,
      balance: Math.round(balance * 100) / 100,
    });
  }

  return { emi, rows, totalInterest, isRepaid: balance <= 0.005 };
}

function estimateApr(netDisbursed, payments) {
  if (netDisbursed <= 0 || !payments.length) return null;
  const presentValue = (monthlyRate) => payments.reduce(
    (total, payment, index) => total + payment / ((1 + monthlyRate) ** (index + 1)),
    0,
  );
  if (presentValue(0) <= netDisbursed) return 0;

  let low = 0;
  let high = 1;
  for (let iteration = 0; iteration < 80; iteration += 1) {
    const middle = (low + high) / 2;
    if (presentValue(middle) > netDisbursed) low = middle;
    else high = middle;
  }
  return ((1 + (low + high) / 2) ** 12 - 1) * 100;
}

function readNumber(value) {
  return value.trim() === '' ? NaN : Number(value);
}

function formatCurrency(value) {
  return currency.format(Number.isFinite(value) ? value : 0);
}

export default function InterestRateCalculator() {
  const [isOpen, setIsOpen] = useState(false);
  const [values, setValues] = useState(INITIAL_VALUES);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const inputs = useMemo(() => ({
    amount: readNumber(values.amount),
    rate: readNumber(values.rate),
    tenure: readNumber(values.tenure),
    processingFee: readNumber(values.processingFee),
    extraPayment: readNumber(values.extraPayment),
    comparisonRate: readNumber(values.comparisonRate),
  }), [values]);
  const isValid = Number.isFinite(inputs.amount)
    && inputs.amount > 0
    && inputs.amount <= 1000000000000
    && Number.isFinite(inputs.rate)
    && inputs.rate >= 0
    && inputs.rate <= 60
    && Number.isInteger(inputs.tenure)
    && inputs.tenure >= 1
    && inputs.tenure <= 600
    && Number.isFinite(inputs.processingFee)
    && inputs.processingFee >= 0
    && inputs.processingFee <= 10
    && Number.isFinite(inputs.extraPayment)
    && inputs.extraPayment >= 0
    && Number.isFinite(inputs.comparisonRate)
    && inputs.comparisonRate >= 0
    && inputs.comparisonRate <= 60;

  const results = useMemo(() => {
    if (!isValid) return null;
    const standard = createSchedule(inputs.amount, inputs.rate, inputs.tenure);
    const withExtra = createSchedule(
      inputs.amount,
      inputs.rate,
      inputs.tenure,
      inputs.extraPayment,
    );
    const comparison = createSchedule(
      inputs.amount,
      inputs.comparisonRate,
      inputs.tenure,
      inputs.extraPayment,
    );
    if (!standard.isRepaid || !withExtra.isRepaid) return null;
    const fee = Math.round(inputs.amount * inputs.processingFee) / 100;
    return {
      standard,
      withExtra,
      comparison,
      fee,
      apr: estimateApr(
        inputs.amount - fee,
        withExtra.rows.map((row) => row.payment),
      ),
    };
  }, [inputs, isValid]);

  const updateValue = (name, value) => {
    setValues((current) => ({ ...current, [name]: value }));
  };

  const exportSchedule = () => {
    if (!results) return;
    const rows = [
      ['Month', 'Payment (INR)', 'Principal (INR)', 'Interest (INR)', 'Balance (INR)'],
      ...results.withExtra.rows.map((row) => [
        row.month,
        row.payment.toFixed(2),
        row.principal.toFixed(2),
        row.interest.toFixed(2),
        row.balance.toFixed(2),
      ]),
    ];
    const csv = rows.map((row) => row.join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'loan-amortization-schedule.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <>
      <button className="calculator-launch" type="button" onClick={() => setIsOpen(true)}>
        <Calculator size={15} aria-hidden="true" />
        Interest calculator
      </button>
      {isOpen && (
        <div className="irc-overlay" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setIsOpen(false);
        }}>
          <section
            className="irc-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="irc-title"
          >
            <header className="irc-header">
              <div className="irc-heading-icon"><Calculator size={19} aria-hidden="true" /></div>
              <div>
                <h2 id="irc-title">Loan interest calculator</h2>
                <p>Explore repayments, compare rates, and review the amortization schedule.</p>
              </div>
              <button className="irc-icon-button" type="button" onClick={() => setIsOpen(false)} aria-label="Close calculator">
                <X size={19} />
              </button>
            </header>

            <div className="irc-content">
              <section className="irc-input-panel" aria-label="Loan assumptions">
                <div className="irc-section-title">
                  <div><span>LOAN ASSUMPTIONS</span><h3>Customize your estimate</h3></div>
                  <button className="irc-reset" type="button" onClick={() => setValues(INITIAL_VALUES)}>
                    <RotateCcw size={13} aria-hidden="true" /> Reset
                  </button>
                </div>
                <div className="irc-fields">
                  <label>
                    Loan amount (₹)
                    <input autoFocus type="number" min="1" max="1000000000000" step="10000" value={values.amount} onChange={(event) => updateValue('amount', event.target.value)} />
                  </label>
                  <label>
                    Annual interest rate (%)
                    <input type="number" min="0" max="60" step="0.01" value={values.rate} onChange={(event) => updateValue('rate', event.target.value)} />
                  </label>
                  <label>
                    Tenure (months)
                    <input type="number" min="1" max="600" step="1" value={values.tenure} onChange={(event) => updateValue('tenure', event.target.value)} />
                  </label>
                  <label>
                    Processing fee (%)
                    <input type="number" min="0" max="10" step="0.01" value={values.processingFee} onChange={(event) => updateValue('processingFee', event.target.value)} />
                  </label>
                  <label>
                    Extra monthly payment (₹)
                    <input type="number" min="0" max="1000000000000" step="1000" value={values.extraPayment} onChange={(event) => updateValue('extraPayment', event.target.value)} />
                  </label>
                  <label>
                    Compare against rate (%)
                    <input type="number" min="0" max="60" step="0.01" value={values.comparisonRate} onChange={(event) => updateValue('comparisonRate', event.target.value)} />
                  </label>
                </div>
                <p className="irc-disclaimer">Estimates use monthly reducing-balance interest. Taxes, insurance, and lender-specific charges are excluded.</p>
              </section>

              {isValid && results && (
                <>
                  <section className="irc-results" aria-label="Loan estimate results">
                    <article className="irc-result-primary">
                      <span>Estimated monthly EMI</span>
                      <strong>{formatCurrency(results.standard.emi)}</strong>
                      <small>Based on {inputs.rate}% p.a. · {inputs.tenure} months</small>
                    </article>
                    <article><span>Total interest</span><strong>{formatCurrency(results.withExtra.totalInterest)}</strong><small>With additional payments</small></article>
                    <article><span>Total cost incl. fee</span><strong>{formatCurrency(inputs.amount + results.withExtra.totalInterest + results.fee)}</strong><small>Fee: {formatCurrency(results.fee)}</small></article>
                    <article><span>Estimated APR</span><strong>{results.apr === null ? '—' : `${results.apr.toFixed(2)}%`}</strong><small>Includes processing fee</small></article>
                  </section>

                  <section className="irc-insights" aria-label="Loan comparisons">
                    <div><span>Interest saved with extra payments</span><strong>{formatCurrency(Math.max(0, results.standard.totalInterest - results.withExtra.totalInterest))}</strong></div>
                    <div><span>Payoff with extra payments</span><strong>{results.withExtra.rows.length} months <small>({Math.max(0, inputs.tenure - results.withExtra.rows.length)} months earlier)</small></strong></div>
                    <div><span>Interest at comparison rate ({inputs.comparisonRate}%)</span><strong>{results.comparison.isRepaid ? formatCurrency(results.comparison.totalInterest) : 'Not repaid'}</strong></div>
                    <div><span>Interest difference vs comparison rate</span><strong>{results.comparison.isRepaid ? formatCurrency(results.withExtra.totalInterest - results.comparison.totalInterest) : '—'}</strong></div>
                  </section>

                  <section className="irc-schedule">
                    <div className="irc-schedule-heading">
                      <div><span>PAYMENT BREAKDOWN</span><h3>Amortization schedule</h3></div>
                      <button className="irc-export" type="button" onClick={exportSchedule}>
                        <Download size={14} aria-hidden="true" /> Export CSV
                      </button>
                    </div>
                    <div className="irc-table-wrap">
                      <table>
                        <thead><tr><th>Month</th><th>Payment</th><th>Principal</th><th>Interest</th><th>Balance</th></tr></thead>
                        <tbody>
                          {results.withExtra.rows.slice(0, 12).map((row) => (
                            <tr key={row.month}>
                              <td>{row.month}</td><td>{formatCurrency(row.payment)}</td>
                              <td>{formatCurrency(row.principal)}</td><td>{formatCurrency(row.interest)}</td>
                              <td>{formatCurrency(row.balance)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {results.withExtra.rows.length > 12 && <p className="irc-table-note">Showing the first 12 of {results.withExtra.rows.length} payments. Export the CSV for the complete schedule.</p>}
                  </section>
                </>
              )}
            </div>
          </section>
        </div>
      )}
      <style jsx>{`
        .calculator-launch{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:34px;padding:0 11px;border:1px solid #c8d9ef;border-radius:8px;background:#f4f8ff;color:#1762cf;font-family:Arial,sans-serif;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap}
        .calculator-launch:hover,.calculator-launch:focus-visible{background:#e8f1ff;outline:2px solid #9dc5ff;outline-offset:2px}
        .irc-overlay{position:fixed;z-index:1000;inset:0;display:grid;place-items:center;padding:20px;background:rgb(12 25 43 / 58%)}
        .irc-dialog{display:flex;width:min(940px,100%);max-height:min(92vh,900px);flex-direction:column;overflow:hidden;border:1px solid #dce5ef;border-radius:16px;background:#f8fafc;box-shadow:0 24px 80px rgb(6 20 39 / 30%);color:#16304a;font-family:Arial,sans-serif}
        .irc-header{display:flex;align-items:center;gap:13px;padding:19px 22px;border-bottom:1px solid #e6edf4;background:#fff}
        .irc-heading-icon{display:grid;width:40px;height:40px;flex:none;place-items:center;border-radius:12px;background:#eaf2ff;color:#1762cf}
        .irc-header h2{margin:0;color:#173f49;font-size:18px;line-height:1.3}
        .irc-header p{margin:3px 0 0;color:#6b7b8e;font-size:12px;line-height:1.45}
        .irc-icon-button{display:grid;width:34px;height:34px;flex:none;place-items:center;margin-left:auto;border:0;border-radius:8px;background:transparent;color:#607185;cursor:pointer}
        .irc-icon-button:hover{background:#eef2f6}
        .irc-content{overflow:auto;padding:18px 22px 22px}
        .irc-input-panel,.irc-schedule{padding:16px;border:1px solid #e1e9f1;border-radius:12px;background:#fff}
        .irc-section-title,.irc-schedule-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}
        .irc-section-title span,.irc-schedule-heading span{color:#7b8c9f;font-size:9px;font-weight:700;letter-spacing:1px}
        .irc-section-title h3,.irc-schedule-heading h3{margin:4px 0 0;color:#203a55;font-size:14px}
        .irc-reset,.irc-export{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid #dce5ee;border-radius:7px;background:#fff;color:#40566e;font-size:11px;font-weight:700;cursor:pointer}
        .irc-reset{padding:7px 9px}
        .irc-export{min-height:32px;padding:0 10px;color:#1762cf}
        .irc-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px;margin-top:15px}
        .irc-fields label{display:grid;gap:6px;color:#455a70;font-size:11px;font-weight:700}
        .irc-fields input{width:100%;height:38px;box-sizing:border-box;padding:0 10px;border:1px solid #d7e1eb;border-radius:7px;background:#fff;color:#1b334d;font:500 13px Arial,sans-serif}
        .irc-fields input:focus{border-color:#4689df;outline:2px solid rgb(70 137 223 / 18%)}
        .irc-disclaimer{margin:12px 0 0;color:#77879a;font-size:10px;line-height:1.5}
        .irc-results{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:12px}
        .irc-results article{display:flex;min-width:0;flex-direction:column;gap:6px;padding:13px;border:1px solid #e1e9f1;border-radius:10px;background:#fff}
        .irc-results article span,.irc-insights span{color:#697b8e;font-size:10px}
        .irc-results article strong{overflow-wrap:anywhere;color:#1b3550;font-size:16px;letter-spacing:-.3px}
        .irc-results article small{color:#8794a3;font-size:9px}
        .irc-results .irc-result-primary{border-color:#cfe0fb;background:linear-gradient(140deg,#f3f8ff,#fff)}
        .irc-results .irc-result-primary strong{color:#1762cf;font-size:19px}
        .irc-insights{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;margin:12px 0;overflow:hidden;border:1px solid #e1e9f1;border-radius:10px;background:#e1e9f1}
        .irc-insights>div{display:flex;justify-content:space-between;gap:10px;padding:11px 13px;background:#fff}
        .irc-insights strong{color:#1e3954;font-size:11px;text-align:right}
        .irc-insights strong small{color:#8390a0;font-size:9px;font-weight:500}
        .irc-table-wrap{margin-top:12px;overflow-x:auto}
        .irc-table-wrap table{width:100%;border-collapse:collapse;font-size:10px;text-align:right;white-space:nowrap}
        .irc-table-wrap th{padding:9px 10px;background:#f3f6fa;color:#63768b;font-size:9px;text-transform:uppercase;letter-spacing:.3px}
        .irc-table-wrap th:first-child,.irc-table-wrap td:first-child{text-align:left}
        .irc-table-wrap td{padding:9px 10px;border-bottom:1px solid #edf1f5;color:#324b65}
        .irc-table-note{margin:9px 0 0;color:#7a8a9b;font-size:10px}
        @media(max-width:700px){.irc-overlay{padding:8px}.irc-dialog{max-height:96vh;border-radius:12px}.irc-header{padding:14px}.irc-content{padding:12px}.irc-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.irc-results{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:430px){.irc-fields,.irc-insights{grid-template-columns:1fr}.irc-insights>div{align-items:flex-start;flex-direction:column;gap:5px}.irc-insights strong{text-align:left}.irc-results article strong{font-size:14px}.irc-schedule-heading{align-items:flex-start;flex-direction:column}}
      `}</style>
    </>
  );
}
