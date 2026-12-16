'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { CONFIRM_EVENT, registerConfirmHost } from '../lib/confirm';

/** The two-step confirmation popup. Mounted once by AppShell; opened by confirmAction(). */
export default function ConfirmDialog() {
  const [request, setRequest] = useState(null);
  const [step, setStep] = useState(1);
  const primaryButton = useRef(null);
  const requestRef = useRef(null);

  useEffect(() => {
    const unregister = registerConfirmHost();
    const open = (event) => {
      const next = event.detail;
      if (requestRef.current) {
        next.resolve(false); // One question at a time.
        return;
      }
      requestRef.current = next;
      setStep(1);
      setRequest(next);
    };
    window.addEventListener(CONFIRM_EVENT, open);
    return () => {
      window.removeEventListener(CONFIRM_EVENT, open);
      unregister();
      requestRef.current?.resolve(false);
      requestRef.current = null;
    };
  }, []);

  const finish = (confirmed) => {
    const current = requestRef.current;
    requestRef.current = null;
    setRequest(null);
    setStep(1);
    current?.resolve(confirmed);
  };

  const totalSteps = request?.steps === 1 ? 1 : 2;
  const accept = () => {
    if (step < totalSteps) setStep(step + 1);
    else finish(true);
  };

  useEffect(() => {
    if (!request) return undefined;
    primaryButton.current?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape') finish(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [request, step]);

  if (!request) return null;

  const danger = request.tone === 'danger';
  const confirmLabel = request.confirmLabel || 'Confirm';
  const isFinal = step === totalSteps;
  const title = isFinal && totalSteps > 1 ? 'Final confirmation' : (request.title || 'Please confirm');
  const message = isFinal && totalSteps > 1
    ? (request.finalMessage || `Please confirm once more. Do you really want to ${confirmLabel.toLowerCase()}?`)
    : (request.message || 'Are you sure you want to continue?');
  const Icon = danger ? AlertTriangle : ShieldCheck;

  return (
    <div className="los-confirm-backdrop" role="presentation" data-no-confirm="">
      <div
        className={`los-confirm-dialog${danger ? ' is-danger' : ''}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="los-confirm-title"
        aria-describedby="los-confirm-message"
      >
        <Icon size={30} aria-hidden="true" />
        {totalSteps > 1 && <span className="los-confirm-step">Step {step} of {totalSteps}</span>}
        <h2 id="los-confirm-title">{title}</h2>
        <p id="los-confirm-message">{message}</p>
        {Array.isArray(request.details) && request.details.length > 0 && (
          <dl className="los-confirm-details">
            {request.details.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value ?? '-'}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="los-confirm-actions">
          <button type="button" className="los-confirm-cancel" onClick={() => finish(false)}>Cancel</button>
          <button ref={primaryButton} type="button" className="los-confirm-accept" onClick={accept}>
            {isFinal ? `Yes, ${confirmLabel.toLowerCase()}` : 'Continue'}
          </button>
        </div>
      </div>
    </div>
  );
}
