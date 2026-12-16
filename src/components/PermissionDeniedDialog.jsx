'use client';

import { useEffect, useRef, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { PERMISSION_DENIED_EVENT, PERMISSION_DENIED_MESSAGE } from '../lib/permissions';

/**
 * The "You don't have permission" popup. Mounted once by AppShell; opened by
 * notifyPermissionDenied() / ensurePermission() from lib/permissions.
 */
export default function PermissionDeniedDialog() {
  const [message, setMessage] = useState('');
  const okButton = useRef(null);

  useEffect(() => {
    const open = (event) => setMessage(event.detail?.message || PERMISSION_DENIED_MESSAGE);
    window.addEventListener(PERMISSION_DENIED_EVENT, open);
    return () => window.removeEventListener(PERMISSION_DENIED_EVENT, open);
  }, []);

  useEffect(() => {
    if (!message) return undefined;
    okButton.current?.focus();
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMessage('');
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [message]);

  if (!message) return null;

  return (
    <div
      className="los-permission-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setMessage('');
      }}
    >
      <div
        className="los-permission-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="los-permission-title"
        aria-describedby="los-permission-message"
      >
        <ShieldAlert size={30} aria-hidden="true" />
        <h2 id="los-permission-title">Permission required</h2>
        <p id="los-permission-message">{message}</p>
        <button ref={okButton} type="button" onClick={() => setMessage('')}>OK</button>
      </div>
    </div>
  );
}
