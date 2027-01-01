'use client';

import { useEffect, useState } from 'react';
import { getApplicableInterestRate } from '../services/interestRateMaster';

const IDLE = { status: 'idle' };

/**
 * Looks up the Interest Rate Master rate for a loan product, amount and tenure.
 * Returns { status: 'idle' | 'loading' | 'found' | 'none', rate, penalRate, adhocRate,
 * effectiveDate, tierSrNo, message }. 'none' means no approved rate sheet covers the loan
 * (or the lookup failed); message says why, and the rate is then entered by hand.
 * A change of lookupKey (such as the lead ID) repeats the lookup even if the loan is the same.
 */
export function useApplicableInterestRate({ productCode, amount, tenureMonths, enabled = true, lookupKey = '' }) {
  const [result, setResult] = useState(IDLE);
  const code = String(productCode ?? '').trim();
  const amountValue = Number(String(amount ?? '').replace(/,/g, ''));
  const months = Number(tenureMonths);
  const ready = Boolean(enabled && code && amountValue > 0 && Number.isInteger(months) && months > 0);

  useEffect(() => {
    if (!ready) {
      setResult(IDLE);
      return undefined;
    }
    const controller = new AbortController();
    setResult({ status: 'loading' });
    // Wait for typing to settle before asking the backend.
    const timer = window.setTimeout(() => {
      getApplicableInterestRate({ productCode: code, amount: amountValue, tenureMonths: months, signal: controller.signal })
        .then((rate) => {
          if (controller.signal.aborted) return;
          const normalRate = Number(rate?.normalRate);
          setResult(Number.isFinite(normalRate)
            ? {
              status: 'found',
              rate: normalRate,
              penalRate: rate.penalRate ?? null,
              adhocRate: rate.adhocRate ?? null,
              effectiveDate: rate.effectiveDate || '',
              tierSrNo: rate.tierSrNo ?? null,
            }
            : { status: 'none', message: 'The rate sheet returned no normal rate.' });
        })
        .catch((error) => {
          if (controller.signal.aborted) return;
          setResult({ status: 'none', message: error.message || 'Unable to get the applicable interest rate.' });
        });
    }, 400);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [ready, code, amountValue, months, lookupKey]);

  return result;
}

/** One line describing where the interest rate came from, for a field's help text. */
export function describeApplicableRate(result) {
  if (result.status === 'loading') return 'Looking up the rate in Interest Rate Master...';
  if (result.status === 'found') {
    const extras = [
      result.penalRate != null ? `penal ${result.penalRate}%` : '',
      result.adhocRate != null ? `adhoc ${result.adhocRate}%` : '',
    ].filter(Boolean).join(', ');
    return `From Interest Rate Master: sheet effective ${result.effectiveDate}, tier ${result.tierSrNo}${extras ? ` (${extras})` : ''}.`;
  }
  if (result.status === 'none') {
    const reason = String(result.message || '').trim().replace(/\.?$/, '.');
    return `No Interest Rate Master rate: ${reason} Enter the rate manually.`;
  }
  return '';
}
