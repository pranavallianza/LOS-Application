import { confirmAction, runPreconfirmed } from './confirm';

// Asks for a two-step confirmation before any button that changes data runs its action,
// on every page inside the app shell. The button is recognised by its label when clicked:
//   - form submit buttons (Save, Submit, Update, Import, ...), except search/filter/login style ones;
//   - other buttons whose label starts with an action word (Approve, Reject, Delete, Verify, ...).
// Opt-outs on the button (or an ancestor):
//   data-no-confirm          the handler asks itself, or the button only opens something
//   data-confirm="single"    one step only: the page's own dialog was the first confirmation

const NEVER = /^(cancel|close|back|previous|prev|next|search|clear|reset|filter|apply filter|view|print|download|export|retry|select|browse|log ?in|sign ?in|forgot|ok|go\b|return|show|hide|set today|contact|not\b|no\b|expand|collapse|open|refresh|reload|validate|continue|yes\b)|\botp\b/i;
const OPENER = /^(\+|add\b|create\b|new\b|edit\b|apply for\b)/i;
const ACTION = /^(save|submit|approve|reject|hold|delete|remove|verify|sanction|disburse|update|import|replace|activate|deactivate|enable|disable|assign|finali[sz]e|complete|mark|confirm|send|discard|block|unblock|lock|unlock|restore|publish)\b/i;
const DANGER = /^(delete|remove|reject|discard|deactivate|disable|block|mark .* inactive)/i;

function labelOf(element) {
  const text = (element.tagName === 'INPUT' ? element.value : element.innerText) || '';
  const visible = text.replace(/\s+/g, ' ').trim();
  return visible || (element.getAttribute('aria-label') || element.getAttribute('title') || '').trim();
}

function isSubmitButton(element) {
  if (element.tagName === 'INPUT') return element.type === 'submit' && Boolean(element.form);
  return element.type === 'submit' && Boolean(element.form);
}

export function needsConfirmation(element) {
  if (!element || element.disabled) return false;
  if (element.closest('[data-no-confirm]')) return false;
  const label = labelOf(element);
  if (!label || NEVER.test(label)) return false;
  if (isSubmitButton(element)) {
    return !(element.form.getAttribute('role') === 'search');
  }
  if (OPENER.test(label)) return false;
  return ACTION.test(label);
}

function sentenceCase(label) {
  return label.charAt(0).toLowerCase() + label.slice(1);
}

export function installActionConfirmGuard() {
  if (typeof document === 'undefined') return () => {};

  const onClick = (event) => {
    const element = event.target instanceof Element
      ? event.target.closest('button, input[type="submit"]')
      : null;
    if (!element || !needsConfirmation(element)) return;

    event.preventDefault();
    event.stopImmediatePropagation();

    const label = labelOf(element).replace(/[….]+$/, '');
    confirmAction({
      title: label,
      message: `Are you sure you want to ${sentenceCase(label)}?`,
      confirmLabel: label,
      tone: DANGER.test(label) ? 'danger' : undefined,
      steps: element.closest('[data-confirm="single"]') ? 1 : 2,
    }).then((confirmed) => {
      if (!confirmed || !element.isConnected || element.disabled) return;
      runPreconfirmed(() => {
        element.setAttribute('data-confirmed-click', '');
        try {
          element.click();
        } finally {
          element.removeAttribute('data-confirmed-click');
        }
      });
    });
  };

  // The confirmed re-click must reach the page's own handlers, so it skips this guard.
  const guard = (event) => {
    const element = event.target instanceof Element ? event.target.closest('[data-confirmed-click]') : null;
    if (element) return;
    onClick(event);
  };

  document.addEventListener('click', guard, true);
  return () => document.removeEventListener('click', guard, true);
}
