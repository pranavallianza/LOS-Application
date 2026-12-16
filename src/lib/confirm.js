// Two-step ("double") confirmation for actions that change data.
// ConfirmDialog (mounted by AppShell) shows the questions; confirmAction() asks from any page or handler.

export const CONFIRM_EVENT = 'los:confirm-action';

let hostCount = 0;
let preconfirmed = false;

/** Called by ConfirmDialog while it is mounted. */
export function registerConfirmHost() {
  hostCount += 1;
  return () => {
    hostCount -= 1;
  };
}

/**
 * Asks the user to confirm twice. Resolves true only when both steps are accepted.
 *
 * options:
 *   title         first step heading, e.g. "Approve sanction"
 *   message       first step question
 *   details       optional [[label, value], ...] shown on both steps
 *   confirmLabel  final button text, e.g. "Approve"
 *   finalMessage  optional second step text
 *   tone          'danger' for delete/reject style actions
 *   steps         2 (default), or 1 where the page already asked once in its own dialog
 */
export function confirmAction(options = {}) {
  if (preconfirmed) return Promise.resolve(true);
  if (typeof window === 'undefined') return Promise.resolve(false);

  if (hostCount === 0) {
    // Pages outside the app shell: fall back to the browser's own confirm boxes.
    const first = window.confirm(options.message || 'Are you sure?');
    const confirmed = first && (options.steps === 1 || window.confirm(options.finalMessage || 'Please confirm again to continue.'));
    return Promise.resolve(confirmed);
  }

  return new Promise((resolve) => {
    window.dispatchEvent(new CustomEvent(CONFIRM_EVENT, { detail: { ...options, resolve } }));
  });
}

/**
 * Runs `callback` (a re-dispatched click) so that a confirmAction() it calls synchronously
 * resolves at once: the user has just confirmed this click, so it is never asked twice over.
 */
export function runPreconfirmed(callback) {
  preconfirmed = true;
  try {
    callback();
  } finally {
    preconfirmed = false;
  }
}
