export const MIN_AMOUNT_ERROR = 'Minimum amount must be greater than 0';
export const MAX_AMOUNT_ERROR = 'Maximum amount must be greater than 0';

export function tenureInMonths(value, unit) {
  return Number(value) * (String(unit).toLowerCase().startsWith('year') ? 12 : 1);
}

export function getTenureInputKeyError(key, label) {
  if (key === '.') {
    return `${label} must be a whole number only. Decimal values are not allowed.`;
  }
  if (key === '-') {
    return `${label} must be a positive whole number. Negative values are not allowed.`;
  }
  return `${label} must be a whole number only. Special characters and letters are not allowed.`;
}

export function getTenureError(rawValue, label, unit) {
  const value = String(rawValue ?? '').trim();
  if (!value) return '';

  if (value.includes('.')) {
    return `${label} must be a whole number only. Decimal values are not allowed.`;
  }
  if (value.startsWith('-')) {
    return `${label} must be a positive whole number. Negative values are not allowed.`;
  }
  if (!/^\d+$/.test(value)) {
    return `${label} must be a whole number only. Special characters and letters are not allowed.`;
  }
  if (Number(value) < 1) {
    return `${label} must be a whole number greater than 0.`;
  }
  if (tenureInMonths(value, unit) > 480) {
    return 'Enter a whole number greater than zero, up to 40 years.';
  }
  return '';
}

function getWholeAmountInputKeyError(key, label) {
  if (key === '.') {
    return `${label} must be a whole number greater than 0. Decimal values are not allowed.`;
  }
  if (key === '-') {
    return `${label} must be greater than 0`;
  }
  return `${label} must be a whole number greater than 0.`;
}

function getWholeAmountError(rawValue, label) {
  const value = String(rawValue ?? '').trim();
  if (!value) return '';

  if (value.startsWith('-')) {
    return `${label} must be greater than 0`;
  }
  if (value.includes('.')) {
    return `${label} must be a whole number greater than 0. Decimal values are not allowed.`;
  }
  if (!/^\d+$/.test(value)) {
    return `${label} must be a whole number greater than 0.`;
  }
  if (Number(value) <= 0) {
    return `${label} must be greater than 0`;
  }
  return '';
}

export function getMinAmountInputKeyError(key) {
  return getWholeAmountInputKeyError(key, 'Minimum amount');
}

export function getMinAmountError(rawValue) {
  return getWholeAmountError(rawValue, 'Minimum amount');
}

export function getMaxAmountInputKeyError(key) {
  return getWholeAmountInputKeyError(key, 'Maximum amount');
}

export function getMaxAmountError(rawValue) {
  return getWholeAmountError(rawValue, 'Maximum amount');
}
