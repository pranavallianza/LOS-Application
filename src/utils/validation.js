export function isRequired(value) {
  return String(value ?? '').trim().length > 0;
}

const inputPatterns = {
  empNo: /[^a-zA-Z0-9_-]/g,
  firstName: /[^\p{L}\p{M} .'-]/gu,
  middleName: /[^\p{L}\p{M} .'-]/gu,
  lastName: /[^\p{L}\p{M} .'-]/gu,
  userName: /[^a-zA-Z0-9._-]/g,
  email: /[^a-zA-Z0-9.!#$%&'*+/=?^_`{|}~@%-]/g,
  idleTimeout: /[^0-9]/g,
  badLogins: /[^0-9]/g,
};

const inputMaxLengths = {
  empNo: 20,
  firstName: 50,
  middleName: 50,
  lastName: 50,
  userName: 30,
  password: 64,
  email: 254,
  idleTimeout: 5,
  badLogins: 2,
};

export function filterUserInput(field, value) {
  const pattern = inputPatterns[field];
  const filteredValue = pattern ? value.replace(pattern, '') : value;

  const maxLength = inputMaxLengths[field];
  return maxLength ? filteredValue.slice(0, maxLength) : filteredValue;
}

export function filterMobileInput(value) {
  const raw = String(value ?? '');
  if (!raw) return '';
  const compact = raw.replace(/[\s()-]/g, '');
  if (compact.startsWith('+')) {
    if (compact.startsWith('+91')) {
      const digits = compact.slice(3).replace(/\D/g, '').slice(0, 10);
      return `+91${digits}`;
    }
    return compact.replace(/[^\d+]/g, '').slice(0, 3);
  }
  const digits = compact.replace(/\D/g, '');
  if (digits.startsWith('0')) return digits.slice(0, 11);
  return digits.slice(0, 10);
}

export function normalizeIndianMobile(value) {
  const compact = String(value ?? '').trim().replace(/[\s()-]/g, '');
  if (compact.startsWith('+91')) return compact.slice(3);
  if (compact.startsWith('0') && compact.length === 11) return compact.slice(1);
  return compact;
}

export function isValidUsername(value) {
  return /^[a-zA-Z0-9]{3,30}$/.test(String(value ?? '').trim());
}

export function isValid24HourTime(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value ?? '').trim());
}

export function normalizeTo24HourTime(value) {
  const trimmed = String(value ?? '').trim();
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?$/i.exec(trimmed);
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = match[3] ? Number(match[3]) : 0;
  const period = match[4]?.toUpperCase();

  if (minutes > 59 || seconds > 59) return null;
  if (period) {
    if (hours < 1 || hours > 12) return null;
    if (period === 'PM' && hours < 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
  } else if (hours > 23) {
    return null;
  }

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function isValidEmployeeName(value) {
  return /^[\p{L}\p{M}]+(?:[ .'-][\p{L}\p{M}]+)*$/u.test(String(value ?? '').trim());
}

/**
 * Returns dynamic YYYY-MM-DD date representing exactly 18 years before today.
 * Adapts automatically to future years without needing any code changes.
 */
export function getMaxDateFor18YearsOld() {
  const today = new Date();
  const year = today.getFullYear() - 18;
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Calculates accurate age based on today's current date.
 */
export function calculateAge(dobString) {
  if (!dobString) return 0;
  const birthDate = new Date(dobString);
  const today = new Date();
  if (isNaN(birthDate.getTime())) return 0;

  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age;
}

/**
 * Validates if the given DOB has completed at least 18 years as of today.
 */
export function isAtLeast18YearsOld(dobString) {
  if (!dobString) return false;
  const maxDate = getMaxDateFor18YearsOld();
  return dobString <= maxDate;
}

/**
 * Validates a normalized 10-digit Indian mobile number starting with 6-9.
 */
export function isValidMobile(mobile) {
  if (!mobile) return false;
  return /^[6-9]\d{9}$/.test(normalizeIndianMobile(mobile));
}

/**
 * Validates a conventional RFC 5322 dot-atom email address and DNS-style domain.
 * This checks syntax only; it does not verify that a domain or mailbox exists.
 */
export function isValidEmail(email) {
  const address = String(email ?? '').trim();
  if (!address || address.length > 254) return false;

  const atIndex = address.indexOf('@');
  if (atIndex <= 0 || atIndex !== address.lastIndexOf('@')) return false;

  const local = address.slice(0, atIndex);
  const domain = address.slice(atIndex + 1);
  const atom = "[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+";

  if (local.length > 64 || !new RegExp(`^${atom}(?:\\.${atom})*$`).test(local)) {
    return false;
  }

  if (domain.length > 253) return false;
  const labels = domain.split('.');
  if (labels.length < 2 || labels.some((label) => label.length > 63)) return false;

  const validLabel = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/;
  if (labels.some((label) => !validLabel.test(label))) return false;

  const topLevelDomain = labels[labels.length - 1];
  return /^[A-Za-z]{2,63}$/.test(topLevelDomain) ||
    /^xn--[A-Za-z0-9-]{2,59}$/i.test(topLevelDomain);
}

/**
 * Validates password complexity:
 * - 8 to 64 characters
 * - At least one uppercase letter, lowercase letter, number, and allowed special character
 */
export function validatePasswordStrength(password) {
  if (!password) return 'Password is required.';
  if (password.length < 8) return 'Password must contain at least 8 characters.';
  if (password.length > 64) return 'Password must not exceed 64 characters.';
  if (typeof TextEncoder !== 'undefined' && new TextEncoder().encode(password).length > 72) {
    return 'Password must not exceed 72 UTF-8 bytes.';
  }
  if (!/[A-Z]/.test(password)) return 'Password must include at least one uppercase letter (A-Z).';
  if (!/[a-z]/.test(password)) return 'Password must include at least one lowercase letter (a-z).';
  if (!/[0-9]/.test(password)) return 'Password must include at least one number (0-9).';
  if (!/[@#$%&*]/.test(password)) return 'Password must include at least one special character (@, #, $, %, &, or *).';

  return '';
}
