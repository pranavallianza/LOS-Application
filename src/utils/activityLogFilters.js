const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidIsoDate(value) {
  const text = String(value ?? "").trim();
  const match = text.match(ISO_DATE_PATTERN);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function formatDateRange(fromDate, toDate) {
  const from = String(fromDate ?? "").trim();
  const to = String(toDate ?? "").trim();
  if (from && to) return `${from} to ${to}`;
  if (from) return from;
  if (to) return to;
  return "";
}

export function parseDateRange(input) {
  const raw = String(input ?? "").trim();
  if (!raw) {
    return { valid: true, fromDate: "", toDate: "", normalized: "", error: "" };
  }

  const hasToSeparator = /\bto\b/i.test(raw);
  const hasSpacedDash = /\s-\s/.test(raw);

  if (hasToSeparator || hasSpacedDash) {
    const parts = raw.split(hasToSeparator ? /\bto\b/i : /\s-\s/).map((part) => part.trim());
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      return {
        valid: false,
        fromDate: "",
        toDate: "",
        normalized: raw,
        error: "Please enter both start and end dates (YYYY-MM-DD to YYYY-MM-DD).",
      };
    }

    const [fromDate, toDate] = parts;
    if (!ISO_DATE_PATTERN.test(fromDate)) {
      return {
        valid: false,
        fromDate: "",
        toDate: "",
        normalized: raw,
        error: "Start date must be in YYYY-MM-DD format.",
      };
    }
    if (!isValidIsoDate(fromDate)) {
      return {
        valid: false,
        fromDate: "",
        toDate: "",
        normalized: raw,
        error: "Start date is invalid. Please enter a valid calendar date.",
      };
    }
    if (!ISO_DATE_PATTERN.test(toDate)) {
      return {
        valid: false,
        fromDate: "",
        toDate: "",
        normalized: raw,
        error: "End date must be in YYYY-MM-DD format.",
      };
    }
    if (!isValidIsoDate(toDate)) {
      return {
        valid: false,
        fromDate: "",
        toDate: "",
        normalized: raw,
        error: "End date is invalid. Please enter a valid calendar date.",
      };
    }
    if (fromDate > toDate) {
      return {
        valid: false,
        fromDate: "",
        toDate: "",
        normalized: raw,
        error: "Start date cannot be after end date.",
      };
    }

    return {
      valid: true,
      fromDate,
      toDate,
      normalized: `${fromDate} to ${toDate}`,
      error: "",
    };
  }

  if (!ISO_DATE_PATTERN.test(raw)) {
    return {
      valid: false,
      fromDate: "",
      toDate: "",
      normalized: raw,
      error: "Please enter a valid date in YYYY-MM-DD format, or a range like YYYY-MM-DD to YYYY-MM-DD.",
    };
  }
  if (!isValidIsoDate(raw)) {
    return {
      valid: false,
      fromDate: "",
      toDate: "",
      normalized: raw,
      error: "Please enter a valid calendar date (e.g., 2026-12-15).",
    };
  }

  return {
    valid: true,
    fromDate: raw,
    toDate: raw,
    normalized: raw,
    error: "",
  };
}

export function matchesDateRange(dateTime, dateFilter) {
  const parsed = parseDateRange(dateFilter);
  if (!parsed.fromDate && !parsed.toDate) {
    return parsed.valid;
  }
  if (!parsed.valid) return false;

  const match = String(dateTime ?? "").trim().match(/^(\d{4}-\d{2}-\d{2})/);
  if (!match) return false;

  const logDate = match[1];
  if (parsed.fromDate && logDate < parsed.fromDate) return false;
  if (parsed.toDate && logDate > parsed.toDate) return false;
  return true;
}

export function matchesUserFilter(logUser, filterUser) {
  const trimmed = String(filterUser ?? "").trim();
  if (!trimmed) return true;
  return String(logUser ?? "").toLowerCase().includes(trimmed.toLowerCase());
}
