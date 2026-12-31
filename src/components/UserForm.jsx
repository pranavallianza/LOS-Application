
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from '../lib/navigation';
import Calendar from 'react-calendar';
import {
  ArrowLeft,
  Calendar as CalendarIcon,
  Check,
  Eye,
  EyeOff,
  Lock,
  Save,
  Shield,
  User,
  Clock,
  AlertCircle,
} from 'lucide-react';

import PageHeader from './PageHeader';

import { fetchLookups } from '../services/lookups';
import {
  createUser,
  getBranches,
  getRoles,
  getUserById,
  updateUser,
  normalizeUserRecord,
  getBankCode,
} from '../services/user_management';

import {
  getMaxDateFor18YearsOld,
  calculateAge,
  isAtLeast18YearsOld,
  validatePasswordStrength,
  filterMobileInput as filterStandardMobileInput,
  normalizeIndianMobile,
  isValidMobile,
  isValidEmail,
  isValidUsername,
  isValid24HourTime,
  normalizeTo24HourTime,
} from '../utils/validation';

/* =========================================================
   CONSTANTS
========================================================= */

const NAME_MAX_LENGTH = 50;
const MOBILE_MAX_LENGTH = 20;
const EMAIL_MAX_LENGTH = 254;
const EMAIL_INPUT_MAX_LENGTH = 320;

const LOOKUP_TYPE_MATCHERS = {
  title: ['title', 'salutation'],
  gender: ['gender'],
  designation: ['designation', 'job title', 'position'],
  // Not 'account status' or a bare 'status': those match loan lookups (Account Status is Pending,
  // Disbursed, ...), and login accepts only users whose status is ACTIVE.
  status: ['user status', 'employee status'],
};
// User Role and System Role are not lookups: they are roles from the RBAC role table (r001),
// because u002.role_id and u003.system_role store r001 ids.

function getLookupMatch(lookups, matcherKeys = []) {
  const matchers = matcherKeys.map((item) => String(item).toLowerCase());
  const scored = (Array.isArray(lookups) ? lookups : [])
    .map((lookup) => {
      const haystack = [lookup?.name, lookup?.code, lookup?.lookupCode, lookup?.lookup_code, lookup?.description]
        .filter(Boolean)
        .map((value) => String(value).toLowerCase());
      let score = 0;
      for (const matcher of matchers) {
        for (const value of haystack) {
          if (value === matcher) score = Math.max(score, 3);
          else if (value.includes(matcher)) {
            if (matcher === 'status' && (value.includes('marital') || value.includes('kyc'))) continue;
            score = Math.max(score, 2);
          }
        }
      }
      return { lookup, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  const matchedLookup = scored[0]?.lookup || null;
  const subLookups = Array.isArray(matchedLookup?.subLookups)
    ? matchedLookup.subLookups
    : Array.isArray(matchedLookup?.sub_lookups)
      ? matchedLookup.sub_lookups
      : [];

  return {
    lookup: matchedLookup,
    code: matchedLookup?.code || matchedLookup?.lookupCode || matchedLookup?.lookup_code || '',
    options: subLookups
      .filter((item) => String(item?.status || 'Active').toLowerCase() === 'active')
      .map((item) => ({
        id: item?.id ?? item?.subLookupId ?? item?.sub_lookup_id ?? '',
        name: item?.name || item?.subLookupName || item?.sub_lookup_name || '',
        code: item?.code || item?.sub_lookup_code || item?.subLookupCode || '',
      }))
      .filter((item) => item.name),
  };
}

function findLookupOption(options, value) {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (!normalized) return null;
  return (options || []).find((option) => {
    const candidates = [option?.name, option?.code, option?.id, option?.branchName, option?.branchCode]
      .filter((candidate) => candidate !== undefined && candidate !== null)
      .map((candidate) => String(candidate).trim().toLowerCase());
    return candidates.includes(normalized);
  }) || null;
}

/* =========================================================
   DATE HELPERS
========================================================= */

function parseLocalDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(
    String(value ?? '')
  );

  if (!match) return null;

  const [, year, month, day] = match;

  const date = new Date(
    Number(year),
    Number(month) - 1,
    Number(day)
  );

  if (
    date.getFullYear() !== Number(year) ||
    date.getMonth() !== Number(month) - 1 ||
    date.getDate() !== Number(day)
  ) {
    return null;
  }

  return date;
}

function formatLocalDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function toTimePickerValue(value) {
  return normalizeTo24HourTime(value);
}

function fromTimePickerValue(value) {
  const normalized = toTimePickerValue(value);
  return normalized || '';
}

function TimePickerField({ id, label, value, onChange, hasError = false }) {
  const rootRef = useRef(null);
  const dialRef = useRef(null);
  const draggingRef = useRef(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activePart, setActivePart] = useState('hour');
  const [draft, setDraft] = useState({ hour: 9, minute: 0, period: 'AM' });

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleOutsideClick = (event) => {
      if (!rootRef.current?.contains(event.target)) setIsOpen(false);
    };

    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isOpen]);

  const openPicker = () => {
    const normalized = toTimePickerValue(value) || '09:00';
    const [hoursText, minutesText] = normalized.split(':');
    const hours = Number(hoursText);
    setDraft({
      hour: hours % 12 || 12,
      minute: Number(minutesText),
      period: hours >= 12 ? 'PM' : 'AM',
    });
    setActivePart('hour');
    setIsOpen(true);
  };

  const chooseAtPointer = (event) => {
    const dial = dialRef.current;
    if (!dial) return;

    const bounds = dial.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width) * 280 - 140;
    const y = ((event.clientY - bounds.top) / bounds.height) * 280 - 140;
    const angle = (Math.atan2(x, -y) + Math.PI * 2) % (Math.PI * 2);

    if (activePart === 'hour') {
      const hour = Math.round((angle / (Math.PI * 2)) * 12) % 12 || 12;
      setDraft((previous) => ({ ...previous, hour }));
    } else {
      const minute = (Math.round((angle / (Math.PI * 2)) * 12) % 12) * 5;
      setDraft((previous) => ({ ...previous, minute }));
    }
  };

  const handlePointerDown = (event) => {
    draggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    chooseAtPointer(event);
  };

  const handlePointerMove = (event) => {
    if (draggingRef.current) chooseAtPointer(event);
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  const angleValue = activePart === 'hour'
    ? ((draft.hour % 12) / 12) * Math.PI * 2
    : (draft.minute / 60) * Math.PI * 2;
  const handPoint = {
    x: 140 + Math.sin(angleValue) * 88,
    y: 140 - Math.cos(angleValue) * 88,
  };
  const displayHour24 = (draft.hour % 12) + (draft.period === 'PM' ? 12 : 0);
  const dialLabels = activePart === 'hour'
    ? Array.from({ length: 12 }, (_, index) => ({
        value: index === 0 ? 12 : index,
        label: String(index === 0 ? 12 : index).padStart(2, '0'),
        angle: (index / 12) * Math.PI * 2,
        selected: draft.hour === (index === 0 ? 12 : index),
      }))
    : Array.from({ length: 12 }, (_, index) => ({
        value: index * 5,
        label: String(index * 5).padStart(2, '0'),
        angle: (index / 12) * Math.PI * 2,
        selected: draft.minute === index * 5,
      }));

  return (
    <div className="user-time-picker" ref={rootRef}>
      <div className={`user-time-picker-trigger${hasError ? ' has-error' : ''}`}>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          maxLength={5}
          placeholder="HH:MM"
          value={value ?? ''}
          onChange={(event) => onChange(event.target.value)}
          aria-label={`${label} (24-hour HH:MM)`}
          aria-invalid={hasError}
          aria-describedby={hasError ? `${id}-error` : undefined}
          style={{
            flex: 1,
            minWidth: 0,
            border: 'none',
            background: 'transparent',
            outline: 'none',
            padding: 0,
            font: 'inherit',
            color: 'inherit',
          }}
        />
        <button
          type="button"
          onClick={openPicker}
          aria-label={`Choose ${label}`}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          style={{
            border: 'none',
            background: 'transparent',
            padding: 0,
            display: 'inline-grid',
            placeItems: 'center',
            cursor: 'pointer',
            color: 'inherit',
          }}
        >
          <Clock size={17} aria-hidden="true" />
        </button>
      </div>

      {isOpen && (
        <div className="user-time-picker-popover" role="dialog" aria-label={`Set ${label}`}>
          <div className="user-time-picker-display">
            <button
              type="button"
              className={activePart === 'hour' ? 'active' : ''}
              onClick={() => setActivePart('hour')}
              aria-label="Select hour"
            >
              {String(displayHour24).padStart(2, '0')}
            </button>
            <span>:</span>
            <button
              type="button"
              className={activePart === 'minute' ? 'active' : ''}
              onClick={() => setActivePart('minute')}
              aria-label="Select minute"
            >
              {String(draft.minute).padStart(2, '0')}
            </button>
            <div className="user-time-picker-period">
              {['AM', 'PM'].map((period) => (
                <button
                  key={period}
                  type="button"
                  className={draft.period === period ? 'active' : ''}
                  onClick={() => setDraft((previous) => ({ ...previous, period }))}
                >
                  {period === 'AM' ? '00-11' : '12-23'}
                </button>
              ))}
            </div>
          </div>

          <svg
            ref={dialRef}
            className="user-time-picker-dial"
            viewBox="0 0 280 280"
            role="slider"
            aria-label={`Choose ${activePart}`}
            aria-valuenow={activePart === 'hour' ? displayHour24 : draft.minute}
            aria-valuemin={0}
            aria-valuemax={activePart === 'hour' ? 23 : 55}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <circle cx="140" cy="140" r="126" className="dial-background" />
            {Array.from({ length: 60 }, (_, index) => {
              const angle = (index / 60) * Math.PI * 2;
              const major = index % 5 === 0;
              return (
                <line
                  key={`tick-${index}`}
                  x1={140 + Math.sin(angle) * (major ? 118 : 121)}
                  y1={140 - Math.cos(angle) * (major ? 118 : 121)}
                  x2={140 + Math.sin(angle) * 126}
                  y2={140 - Math.cos(angle) * 126}
                  className={major ? 'dial-tick major' : 'dial-tick'}
                />
              );
            })}
            <line x1="140" y1="140" x2={handPoint.x} y2={handPoint.y} className="dial-hand" />
            <circle cx={handPoint.x} cy={handPoint.y} r="21" className="dial-selected" />
            <circle cx="140" cy="140" r="5" className="dial-center" />
            {dialLabels.map(({ label: dialLabel, angle, selected }, index) => {
              const x = 140 + Math.sin(angle) * 91;
              const y = 140 - Math.cos(angle) * 91;
              return (
                <text
                  key={`label-${index}`}
                  x={x}
                  y={y}
                  className={`dial-label${selected ? ' selected' : ''}`}
                  dominantBaseline="central"
                  textAnchor="middle"
                >
                  {dialLabel}
                </text>
              );
            })}
          </svg>

          <button
            type="button"
            className="user-time-picker-set"
            onClick={() => {
              const hours = (draft.hour % 12) + (draft.period === 'PM' ? 12 : 0);
              onChange(fromTimePickerValue(`${String(hours).padStart(2, '0')}:${String(draft.minute).padStart(2, '0')}`));
              setIsOpen(false);
            }}
          >
            Set time
          </button>
        </div>
      )}
    </div>
  );
}

/* =========================================================
   NAME INPUT VALIDATION
========================================================= */

function isValidName(value) {
  return /^[a-zA-Z]+(?:[ '-][a-zA-Z]+)*$/.test(
    String(value ?? '').trim()
  );
}

/* =========================================================
   MOBILE INPUT VALIDATION
========================================================= */

function filterMobileInput(value) {
  return filterStandardMobileInput(String(value ?? '').slice(0, MOBILE_MAX_LENGTH));
}

/* =========================================================
   COMPONENT
========================================================= */

export default function UserForm({
  mode = 'add',
  initialData = null,
}) {
  const router = useRouter();
  const isEdit = mode === 'edit';

  const maxDobDate = useMemo(
    () => getMaxDateFor18YearsOld(),
    []
  );

  const maxDobCalendarDate = useMemo(
    () => parseLocalDate(maxDobDate),
    [maxDobDate]
  );

  const minDobCalendarDate = useMemo(() => {
    const date = new Date();
    date.setFullYear(date.getFullYear() - 100);
    return date;
  }, []);

  const maxDobFormatted = useMemo(() => {
    const parts = maxDobDate.split('-');

    const date = new Date(
      Number(parts[0]),
      Number(parts[1]) - 1,
      Number(parts[2])
    );

    return date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }, [maxDobDate]);

  const [form, setForm] = useState({
    empNo: initialData?.empNo || initialData?.employeeId || '',
    title: initialData?.title || '',
    firstName: initialData?.firstName || initialData?.name?.split(' ')[0] || '',
    middleName: initialData?.middleName || '',
    lastName: initialData?.lastName || initialData?.name?.split(' ').slice(1).join(' ') || '',
    mobile: initialData?.mobile || '',
    dateOfBirth: initialData?.dateOfBirth || '',

    userName: initialData?.userName || '',
    password: '',
    confirmPassword: '',
    email: initialData?.email || '',

    allow2FA:
      initialData?.allow2FA ??
      (initialData?.twoFAEnabled === 'Y'),

    designation: initialData?.designation || '',
    userRole: initialData?.userRole || initialData?.role || initialData?.roleId || '',
    systemRole: initialData?.systemRole || 'SUPER_ADMIN',
    status: initialData?.status || 'Active',

    allowMultiBranch:
      initialData?.allowMultiBranch ??
      (initialData?.multiBranchAccess === 'Y'),

    loginBranch:
      initialData?.loginBranch ||
      initialData?.branch ||
      '',

    allowLoginOnHolidays:
      initialData?.allowLoginOnHolidays ??
      (initialData?.loginOnHolidays === 'Y'),

    sessionTimeout:
      initialData?.sessionTimeout ??
      initialData?.idleTimeout ??
      initialData?.inactiveSessionTimeout ??
      900,

    badLogins: initialData?.badLogins ?? 3,

    loginTime: normalizeTo24HourTime(initialData?.loginTime) || '09:00',
    logoutTime: normalizeTo24HourTime(initialData?.logoutTime) || '18:00',
  });

  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [lookups, setLookups] = useState([]);
  const [branches, setBranches] = useState([]);
  const [roles, setRoles] = useState([]);
  const [optionsLoading, setOptionsLoading] = useState(true);

  const submittingRef = useRef(false);
  const dobPickerRef = useRef(null);

  const [isDobCalendarOpen, setIsDobCalendarOpen] =
    useState(false);

  const selectedDob = parseLocalDate(form.dateOfBirth);

  /* =========================================================
     DOB OUTSIDE CLICK
  ========================================================= */

  useEffect(() => {
    if (!isDobCalendarOpen) return undefined;

    const handleClickOutside = (event) => {
      if (!dobPickerRef.current?.contains(event.target)) {
        setIsDobCalendarOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      document.removeEventListener(
        'mousedown',
        handleClickOutside
      );
    };
  }, [isDobCalendarOpen]);

  useEffect(() => {
    let cancelled = false;

    const loadOptions = async () => {
      setOptionsLoading(true);
      try {
        const [lookupResponse, branchResponse, roleResponse] = await Promise.all([
          fetchLookups({ search: '', status: 'ALL' }),
          getBranches(),
          getRoles(),
        ]);

        if (cancelled) return;
        setLookups(Array.isArray(lookupResponse) ? lookupResponse : []);
        setBranches(Array.isArray(branchResponse) ? branchResponse : []);
        setRoles(Array.isArray(roleResponse) ? roleResponse : []);
      } catch (error) {
        if (!cancelled) {
          setSubmitError(error instanceof Error ? error.message : 'Unable to load form options.');
        }
      } finally {
        if (!cancelled) setOptionsLoading(false);
      }
    };

    loadOptions();
    return () => {
      cancelled = true;
    };
  }, []);

  const titleLookup = useMemo(() => getLookupMatch(lookups, LOOKUP_TYPE_MATCHERS.title), [lookups]);
  const designationLookup = useMemo(() => getLookupMatch(lookups, LOOKUP_TYPE_MATCHERS.designation), [lookups]);
  const statusLookup = useMemo(() => getLookupMatch(lookups, LOOKUP_TYPE_MATCHERS.status), [lookups]);
  const titleOptions = titleLookup.options;
  const designationOptions = designationLookup.options;
  const roleOptions = useMemo(
    () =>
      (Array.isArray(roles) ? roles : [])
        .map((role) => ({ id: role?.id ?? '', name: role?.name || '', code: role?.name || '' }))
        .filter((role) => role.name),
    [roles],
  );
  const userRoleOptions = roleOptions;
  const systemRoleOptions = roleOptions;
  const statusOptions = statusLookup.options;
  const branchOptions = useMemo(
    () =>
      (Array.isArray(branches) ? branches : [])
        .map((branch) => ({
          id: branch?.id ?? branch?.branchId ?? branch?.branch_id ?? '',
          name: branch?.branchName || branch?.branch_name || '',
          code: branch?.branchCode || branch?.branch_code || branch?.code || '',
        }))
        .filter((branch) => branch.name),
    [branches],
  );

  useEffect(() => {
    if (optionsLoading) return;

    setForm((current) => {
      const resolveValue = (options, value) => {
        if (!value) return value;
        const match = findLookupOption(options, value);
        if (match?.name) return match.name;
        return options.length > 0 ? '' : value;
      };
      const resolveBranch = (value) => {
        if (!value) return value;
        const match = findLookupOption(branchOptions, value);
        if (match?.name) return match.name;
        return branchOptions.length > 0 ? '' : value;
      };

      const next = {
        ...current,
        title: resolveValue(titleOptions, current.title),
        designation: resolveValue(designationOptions, current.designation),
        userRole: resolveValue(userRoleOptions, current.userRole),
        systemRole: resolveValue(systemRoleOptions, current.systemRole),
        status: resolveValue(statusOptions, current.status),
        loginBranch: current.allowMultiBranch ? current.loginBranch : resolveBranch(current.loginBranch),
      };

      const changed = Object.keys(next).some((key) => next[key] !== current[key]);
      return changed ? next : current;
    });
  }, [optionsLoading, titleOptions, designationOptions, userRoleOptions, systemRoleOptions, statusOptions, branchOptions]);

  /* =========================================================
     FIELD VALIDATION
  ========================================================= */

  const validateField = (name, value, values = form) => {
    let err = '';

    switch (name) {
      case 'empNo':
        if (!String(value ?? '').trim()) {
          err = 'Emp ID is required.';
        } else if (
          String(value).trim().length < 3 ||
          String(value).trim().length > 20
        ) {
          err = 'Emp ID must be between 3 and 20 characters.';
        } else if (
          !/^[a-zA-Z0-9_-]+$/.test(String(value).trim())
        ) {
          err = 'Emp ID can only contain letters, numbers, hyphens, and underscores.';
        }
        break;

      case 'title':
        if (!String(value ?? '').trim()) {
          err = 'Please select a Title.';
        } else if (titleOptions.length > 0 && !findLookupOption(titleOptions, value)) {
          err = 'Please select a valid Title.';
        }
        break;

      case 'firstName':
        if (!String(value ?? '').trim()) {
          err = 'First Name is required.';
        } else if (String(value).trim().length > 50) {
          err = 'First Name must not exceed 50 characters.';
        } else if (!isValidName(value)) {
          err = 'First Name may contain letters, spaces, hyphens, and apostrophes only.';
        }
        break;

      case 'middleName':
        // Middle Name is optional.
        if (String(value ?? '').trim()) {
          if (String(value).trim().length > 50) {
            err = 'Middle Name must not exceed 50 characters.';
          } else if (!isValidName(value)) {
            err = 'Middle Name may contain letters, spaces, hyphens, and apostrophes only.';
          }
        }
        break;

      case 'lastName':
        if (!String(value ?? '').trim()) {
          err = 'Last Name is required.';
        } else if (String(value).trim().length > 50) {
          err = 'Last Name must not exceed 50 characters.';
        } else if (!isValidName(value)) {
          err = 'Last Name may contain letters, spaces, hyphens, and apostrophes only.';
        }
        break;

      case 'mobile': {
        const cleanMobile = normalizeIndianMobile(value);

        if (!cleanMobile) {
          err = 'Mobile number is required.';
        } else if (!isValidMobile(cleanMobile)) {
          err = 'Enter a 10-digit Indian mobile number starting with 6, 7, 8, or 9 (optional +91 or 0 prefix allowed).';
        }
        break;
      }

      case 'dateOfBirth':
        if (!value) {
          err = 'Date of Birth is required.';
        } else {
          const dob = parseLocalDate(value);

          const today = new Date();

          const todayString = formatLocalDate(today);

          if (!dob) {
            err = 'Please enter a valid Date of Birth.';
          } else if (value > todayString) {
            err = 'Date of Birth cannot be in the future.';
          } else if (!isAtLeast18YearsOld(value)) {
            const age = calculateAge(value);

            err = `Applicant must be at least 18 years old (current age is ${age} years). Must be born on or before ${maxDobFormatted}.`;
          } else if (calculateAge(value) > 100) {
            err = 'Maximum allowed age is 100 years.';
          }
        }
        break;

      case 'userName':
        if (!String(value ?? '').trim()) {
          err = 'User Name is required.';
        } else if (
          String(value).trim().length < 3 ||
          String(value).trim().length > 30
        ) {
          err = 'User Name must be between 3 and 30 characters.';
        } else if (!isValidUsername(value)) {
          err = 'Username can contain letters and numbers only (no spaces or special characters).';
        }
        break;

      case 'password':
        if (!isEdit && !value) {
          err = 'Password is required.';
        } else if (value) {
          err = validatePasswordStrength(value);

          if (
            !err &&
            String(values.userName ?? '').trim().toLowerCase() ===
              String(value).toLowerCase()
          ) {
            err = 'Password must not be the same as the username.';
          }
        }
        break;

      case 'confirmPassword':
        if (!isEdit && !value) {
          err = 'Confirm Password is required.';
        } else if (!isEdit && value !== values.password) {
          err = 'Passwords do not match.';
        }
        break;

      case 'email':
        if (!String(value ?? '').trim()) {
          err = 'Email ID is required.';
        } else if (String(value).trim().length > 254) {
          err = 'Email address must not exceed 254 characters.';
        } else if (!isValidEmail(value)) {
          err = 'Enter a valid email address with a valid domain.';
        }
        break;

      case 'loginTime':
      case 'logoutTime':
        if (String(value ?? '').trim() && !isValid24HourTime(value)) {
          err = 'Enter a valid 24-hour time in HH:MM format (00:00–23:59).';
        }
        break;

      case 'designation':
        if (!String(value ?? '').trim()) {
          err = 'Please select a Designation.';
        } else if (designationOptions.length > 0 && !findLookupOption(designationOptions, value)) {
          err = 'Please select a valid Designation.';
        }
        break;

      case 'userRole':
        if (!String(value ?? '').trim()) {
          err = 'Please select a valid User Role.';
        } else if (userRoleOptions.length > 0 && !findLookupOption(userRoleOptions, value)) {
          err = 'Please select a valid User Role.';
        }
        break;

      case 'systemRole':
        if (!String(value ?? '').trim()) {
          err = 'Please select a System Role.';
        } else if (systemRoleOptions.length > 0 && !findLookupOption(systemRoleOptions, value)) {
          err = 'Please select a valid System Role.';
        }
        break;

      case 'status':
        if (!String(value ?? '').trim()) {
          err = 'Please select an Account Status.';
        } else if (statusOptions.length > 0 && !findLookupOption(statusOptions, value)) {
          err = 'Please select a valid Account Status.';
        }
        break;

      case 'loginBranch':
        if (!values.allowMultiBranch) {
          if (!String(value ?? '').trim()) {
            err = 'Please select a Login Branch.';
          } else if (branchOptions.length > 0 && !findLookupOption(branchOptions, value)) {
            err = 'Please select a valid Login Branch.';
          }
        }
        break;

      case 'sessionTimeout':
        if (
          value === '' ||
          value === null ||
          value === undefined
        ) {
          err = 'Session Timeout is required.';
        } else if (
          !/^\d+$/.test(String(value)) ||
          Number(value) < 60 ||
          Number(value) > 86400
        ) {
          err = 'Session Timeout must be between 60 and 86,400 seconds.';
        }
        break;

      case 'badLogins':
        if (
          value === '' ||
          value === null ||
          value === undefined
        ) {
          err = 'No. of Bad Login is required.';
        } else if (
          !/^\d+$/.test(String(value)) ||
          Number(value) < 0 ||
          Number(value) > 10
        ) {
          err = 'No. of Bad Login must be between 0 and 10.';
        }
        break;

      default:
        break;
    }

    return err;
  };

  /* =========================================================
     INPUT CHANGE HANDLER
  ========================================================= */

  const handleChange = (e) => {
    const input = e.currentTarget;

    const { name, type, checked } = input;

    const rawValue = input.value;

    let val;
    let inlineOverrideError = '';

    if (type === 'checkbox') {
      val = checked;
    } else if (
      ['firstName', 'middleName', 'lastName'].includes(name)
    ) {
      const labelMap = { firstName: 'First Name', middleName: 'Middle Name', lastName: 'Last Name' };
      if (rawValue.length > NAME_MAX_LENGTH) {
        inlineOverrideError = `${labelMap[name]} must not exceed ${NAME_MAX_LENGTH} characters.`;
      }
      val = rawValue.slice(0, NAME_MAX_LENGTH);
      if (!inlineOverrideError && val.trim() && !isValidName(val)) {
        inlineOverrideError = `${labelMap[name]} may contain letters, spaces, hyphens, and apostrophes only.`;
      }
    } else if (name === 'userName') {
      val = rawValue;
      if (rawValue && !/^[a-zA-Z0-9]+$/.test(rawValue)) {
        inlineOverrideError = 'Username can contain letters and numbers only (no spaces or special characters).';
      }
    } else if (name === 'mobile') {
      val = filterMobileInput(rawValue);
      if (val !== rawValue.replace(/[\s()-]/g, '') && rawValue.trim()) {
        inlineOverrideError = 'Enter digits only (optional +91 or 0 prefix allowed).';
      }
    } else if (name === 'email') {
      val = rawValue.slice(0, EMAIL_INPUT_MAX_LENGTH);
    } else if (name === 'sessionTimeout' || name === 'badLogins') {
      val = rawValue.replace(/\D/g, '');
    } else {
      val = rawValue;
    }

    // Immediately restore the previous value if the input is invalid.
    if (val === null || val === undefined) {
      input.value = String(form[name] ?? '');
      return;
    }

    // Update the displayed input when invalid characters were filtered.
    if (
      type !== 'checkbox' &&
      val !== rawValue &&
      typeof input.setSelectionRange === 'function'
    ) {
      const caret = input.selectionStart ?? rawValue.length;

      requestAnimationFrame(() => {
        const safeCaret = Math.min(caret, String(val).length);
        input.setSelectionRange(safeCaret, safeCaret);
      });
    }

    setSubmitError('');

    const nextForm = {
      ...form,
      [name]: val,
    };

    setForm((prev) => ({
      ...prev,
      [name]: val,
    }));

    if (name === 'allowMultiBranch') {
      setErrors((prev) => {
        const nextErrors = { ...prev };

        const branchError =
          checked || (!hasSubmitted && !touched.loginBranch)
            ? ''
            : validateField(
                'loginBranch',
                form.loginBranch,
                nextForm
              );

        if (branchError) {
          nextErrors.loginBranch = branchError;
        } else {
          delete nextErrors.loginBranch;
        }

        return nextErrors;
      });

      return;
    }

    if (
      hasSubmitted ||
      touched[name] ||
      Boolean(errors[name]) ||
      Boolean(inlineOverrideError) ||
      ['userRole', 'systemRole', 'designation', 'title', 'status', 'loginBranch'].includes(name) ||
      name === 'password' ||
      name === 'confirmPassword'
    ) {
      setErrors((prev) => {
        const nextErrors = { ...prev };

        const error = inlineOverrideError || validateField(name, val, nextForm);

        if (error) {
          nextErrors[name] = error;
        } else {
          delete nextErrors[name];
        }

        if (
          name === 'password' &&
          !isEdit &&
          (hasSubmitted ||
            touched.confirmPassword ||
            nextForm.confirmPassword)
        ) {
          const confirmError = validateField(
            'confirmPassword',
            nextForm.confirmPassword,
            nextForm
          );

          if (confirmError) {
            nextErrors.confirmPassword = confirmError;
          } else {
            delete nextErrors.confirmPassword;
          }
        }

        if (
          name === 'userName' &&
          (hasSubmitted || touched.password)
        ) {
          const passwordError = validateField(
            'password',
            nextForm.password,
            nextForm
          );

          if (passwordError) {
            nextErrors.password = passwordError;
          } else {
            delete nextErrors.password;
          }
        }

        return nextErrors;
      });
    }
  };

  /* =========================================================
     BLUR HANDLER
  ========================================================= */

  const handleBlur = (e) => {
    const { name, value, type, checked } = e.currentTarget;

    let inputValue = value;

    if (type === 'checkbox') {
      inputValue = checked;
    } else if (
      ['firstName', 'middleName', 'lastName'].includes(name)
    ) {
      inputValue = value.trim();
    } else if (name === 'mobile') {
      inputValue = filterMobileInput(value);
    } else if (name === 'email') {
      inputValue = value.trim();
    }

    const nextForm = {
      ...form,
      [name]: inputValue,
    };

    if (inputValue !== form[name]) {
      setForm((prev) => ({
        ...prev,
        [name]: inputValue,
      }));
    }

    setTouched((prev) => ({
      ...prev,
      [name]: true,
    }));

    const errorMsg = validateField(
      name,
      inputValue,
      nextForm
    );

    setErrors((prev) => {
      const nextErrors = { ...prev };

      if (errorMsg) {
        nextErrors[name] = errorMsg;
      } else {
        delete nextErrors[name];
      }

      if (
        name === 'userName' &&
        (hasSubmitted || touched.password)
      ) {
        const passwordError = validateField(
          'password',
          nextForm.password,
          nextForm
        );

        if (passwordError) {
          nextErrors.password = passwordError;
        } else {
          delete nextErrors.password;
        }
      }

      if (
        name === 'password' &&
        !isEdit &&
        (hasSubmitted || touched.confirmPassword)
      ) {
        const confirmError = validateField(
          'confirmPassword',
          nextForm.confirmPassword,
          nextForm
        );

        if (confirmError) {
          nextErrors.confirmPassword = confirmError;
        } else {
          delete nextErrors.confirmPassword;
        }
      }

      return nextErrors;
    });
  };

  const handleTimeChange = (name, value) => {
    const nextForm = { ...form, [name]: value };
    const error = validateField(name, value, nextForm);

    setForm(nextForm);
    setErrors((previous) => {
      const nextErrors = { ...previous };
      if (error) nextErrors[name] = error;
      else delete nextErrors[name];
      return nextErrors;
    });
    setSubmitError('');
  };

  /* =========================================================
     DOB HANDLERS
  ========================================================= */

  const handleDateOfBirthChange = (date) => {
    if (!(date instanceof Date)) return;

    const value = formatLocalDate(date);

    const nextForm = {
      ...form,
      dateOfBirth: value,
    };

    const error = validateField(
      'dateOfBirth',
      value,
      nextForm
    );

    setForm((prev) => ({
      ...prev,
      dateOfBirth: value,
    }));

    setTouched((prev) => ({
      ...prev,
      dateOfBirth: true,
    }));

    setErrors((prev) => {
      const nextErrors = { ...prev };

      if (error) {
        nextErrors.dateOfBirth = error;
      } else {
        delete nextErrors.dateOfBirth;
      }

      return nextErrors;
    });

    setSubmitError('');
    setIsDobCalendarOpen(false);
  };

  const handleDateOfBirthBlur = (event) => {
    if (dobPickerRef.current?.contains(event.relatedTarget)) {
      return;
    }

    setTouched((prev) => ({
      ...prev,
      dateOfBirth: true,
    }));

    const error = validateField(
      'dateOfBirth',
      form.dateOfBirth
    );

    setErrors((prev) => {
      const nextErrors = { ...prev };

      if (error) {
        nextErrors.dateOfBirth = error;
      } else {
        delete nextErrors.dateOfBirth;
      }

      return nextErrors;
    });
  };

  /* =========================================================
     SUBMIT HANDLER
  ========================================================= */

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (submittingRef.current) return;

    setSubmitError('');
    setHasSubmitted(true);

    const newErrors = {};

    const fieldsToValidate = [
      'empNo',
      'title',
      'firstName',
      'middleName',
      'lastName',
      'userName',
      'mobile',
      'email',
      'dateOfBirth',
      'designation',
      'userRole',
      'systemRole',
      'status',
      'sessionTimeout',
      'badLogins',
      'loginTime',
      'logoutTime',
    ];

    if (!isEdit || form.password) {
      fieldsToValidate.push('password');
    }

    if (!isEdit) {
      fieldsToValidate.push('confirmPassword');
    }

    if (!form.allowMultiBranch) {
      fieldsToValidate.push('loginBranch');
    }

    fieldsToValidate.forEach((field) => {
      const error = validateField(
        field,
        form[field],
        form
      );

      if (error) {
        newErrors[field] = error;
      }
    });

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);

      const firstErrorKey = Object.keys(newErrors)[0];

      const element = document.getElementById(
        `field-${firstErrorKey}`
      );

      if (element) {
        element.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });

        element.focus();
      }

      return;
    }

    setErrors(newErrors);

    let bankCode;
    try {
      bankCode = getBankCode();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Bank code is unavailable in your sign-in session.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    const fullName = [form.firstName, form.middleName, form.lastName]
      .map((name) => String(name ?? '').trim())
      .filter(Boolean)
      .join(' ');

    const toApiTime = (timeValue) => {
      const trimmed = String(timeValue ?? '').trim();
      if (!isValid24HourTime(trimmed)) return '';
      return `${trimmed}:00`;
    };

    const selectedTitle = findLookupOption(titleOptions, form.title);
    const selectedDesignation = findLookupOption(designationOptions, form.designation);
    const selectedUserRole = findLookupOption(userRoleOptions, form.userRole);
    const selectedSystemRole = findLookupOption(systemRoleOptions, form.systemRole);
    const selectedStatus = findLookupOption(statusOptions, form.status);
    const selectedBranch = findLookupOption(branchOptions, form.loginBranch);

    const statusValue = String(selectedStatus?.name || form.status || '').toUpperCase();
    const genderValue = String(form.title || selectedTitle?.name || '').toLowerCase().startsWith('mr')
      ? 'MALE'
      : 'FEMALE';

    const payload = {
      bank_code: bankCode,
      emp_no: String(form.empNo).trim(),
      username: String(form.userName).trim(),
      title: selectedTitle?.name || form.title,
      first_name: String(form.firstName).trim(),
      middle_name: String(form.middleName || '').trim(),
      last_name: String(form.lastName).trim(),
      email: String(form.email).trim(),
      mobile: normalizeIndianMobile(form.mobile),
      dob: form.dateOfBirth,
      gender: genderValue,
      designation: selectedDesignation?.name || form.designation,
      role_id: selectedUserRole?.id ? Number(selectedUserRole.id) || selectedUserRole.id : undefined,
      system_role: selectedSystemRole?.id ? Number(selectedSystemRole.id) || selectedSystemRole.id : (selectedSystemRole?.name || form.systemRole),
      login_branch_id: selectedBranch?.id ? Number(selectedBranch.id) || selectedBranch.id : undefined,
      login_time: toApiTime(form.loginTime),
      logout_time: toApiTime(form.logoutTime),
      inactive_session_timeout: Number(form.sessionTimeout),
      status: statusValue || 'ACTIVE'
     
    };

    Object.keys(payload).forEach((key) => {
      if (payload[key] === undefined || payload[key] === '') delete payload[key];
    });

    try {
      if (isEdit) {
        const userId = initialData?.id ?? initialData?.userId ?? initialData?.user_id;
        if (form.password) {
          payload.password = form.password;
          payload.confirm_password = form.confirmPassword || form.password;
        }
        await updateUser(userId, payload);
      } else {
        await createUser({
          ...payload,
          password: form.password,
          confirm_password: form.confirmPassword,
          generate_token: true,
        });
      }

      if (!isEdit) {
        setForm((currentForm) => ({
          ...currentForm,
          password: '',
          confirmPassword: '',
        }));
      }

      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem(
          'los_user_notification',
          isEdit
            ? `Employee ${fullName} (${String(form.empNo).trim()}) updated successfully.`
            : `New user ${fullName} (${String(form.empNo).trim()}) created successfully.`,
        );
      }

      router.push('/user_management');
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Unable to save the user. Please try again.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  /* =========================================================
     UI
  ========================================================= */

  return (
    <div>
      <PageHeader
        title={isEdit ? 'Edit Employee' : 'Add User'}
        action={
          <button
            type="button"
            className="secondary-button"
            onClick={() => router.push('/user_management')}
            aria-label="Back to User Management"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              padding: '8px 12px',
              backgroundColor: '#fff',
              border: '1px solid #C6DACF',
              color: '#167c78',
              borderRadius: '6px',
              fontWeight: 600,
            }}
          >
            <ArrowLeft size={16} color="#167c78" />
            <span>Back</span>
          </button>
        }
      />

      <form onSubmit={handleSubmit} noValidate>

        {/* ====================================================
            SECTION 1: EMPLOYEE AND PERSONAL INFORMATION
        ==================================================== */}

        <div className="form-card">
          <div className="form-card-title">
            <User size={18} color="#167c78" />
            <span>Employee and Personal Information</span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '0.55fr 0.55fr 1.3fr 1.3fr 1.3fr',
              gap: '18px',
            }}
            className="user-form-personal-grid"
          >
            <div>
              <label className="form-label" htmlFor="field-empNo">
                Emp ID <span>*</span>
              </label>

              <input
                id="field-empNo"
                name="empNo"
                type="text"
                maxLength={20}
                className={`form-input user-form-prominent-input ${errors.empNo ? 'has-error' : ''}`}
                value={form.empNo}
                onChange={handleChange}
                onBlur={handleBlur}
                placeholder=""
                aria-invalid={Boolean(errors.empNo)}
              />

              {errors.empNo && (
                <span className="field-error-text">
                  {errors.empNo}
                </span>
              )}
            </div>

            <div>
              <label className="form-label" htmlFor="field-title">
                Title <span>*</span>
              </label>

              <select
                id="field-title"
                name="title"
                className={`form-input user-form-prominent-input ${errors.title ? 'has-error' : ''}`}
                value={form.title}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-invalid={Boolean(errors.title)}
              >
                <option value="">{optionsLoading ? 'Loading...' : 'Select Title'}</option>
                {titleOptions.map((option) => (
                  <option key={option.id || option.code || option.name} value={option.name}>
                    {option.name}
                  </option>
                ))}
              </select>

              {errors.title && (
                <span className="field-error-text">
                  {errors.title}
                </span>
              )}
            </div>

            <div>
              <label className="form-label" htmlFor="field-firstName">
                First Name <span>*</span>
              </label>

              <input
                id="field-firstName"
                name="firstName"
                type="text"
                maxLength={50}
                autoComplete="given-name"
                className={`form-input ${errors.firstName ? 'has-error' : ''}`}
                value={form.firstName}
                onKeyDown={(e) => {
                  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && form.firstName.length >= NAME_MAX_LENGTH && e.currentTarget.selectionStart === e.currentTarget.selectionEnd) {
                    setErrors((prev) => ({ ...prev, firstName: `First Name must not exceed ${NAME_MAX_LENGTH} characters.` }));
                  }
                }}
                onChange={handleChange}
                onBlur={handleBlur}
                placeholder="Enter first name"
                aria-invalid={Boolean(errors.firstName)}
              />

              {errors.firstName && (
                <span className="field-error-text">
                  {errors.firstName}
                </span>
              )}
            </div>

            <div>
              <label className="form-label" htmlFor="field-middleName">
                Middle Name
              </label>

              <input
                id="field-middleName"
                name="middleName"
                type="text"
                maxLength={50}
                className={`form-input ${errors.middleName ? 'has-error' : ''}`}
                value={form.middleName}
                onKeyDown={(e) => {
                  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && form.middleName.length >= NAME_MAX_LENGTH && e.currentTarget.selectionStart === e.currentTarget.selectionEnd) {
                    setErrors((prev) => ({ ...prev, middleName: `Middle Name must not exceed ${NAME_MAX_LENGTH} characters.` }));
                  }
                }}
                onChange={handleChange}
                onBlur={handleBlur}
                placeholder="Middle name (optional)"
                aria-invalid={Boolean(errors.middleName)}
              />

              {errors.middleName && (
                <span className="field-error-text">
                  {errors.middleName}
                </span>
              )}
            </div>

            <div>
              <label className="form-label" htmlFor="field-lastName">
                Last Name <span>*</span>
              </label>

              <input
                id="field-lastName"
                name="lastName"
                type="text"
                maxLength={50}
                autoComplete="family-name"
                className={`form-input ${errors.lastName ? 'has-error' : ''}`}
                value={form.lastName}
                onKeyDown={(e) => {
                  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && form.lastName.length >= NAME_MAX_LENGTH && e.currentTarget.selectionStart === e.currentTarget.selectionEnd) {
                    setErrors((prev) => ({ ...prev, lastName: `Last Name must not exceed ${NAME_MAX_LENGTH} characters.` }));
                  }
                }}
                onChange={handleChange}
                onBlur={handleBlur}
                placeholder="Enter last name"
                aria-invalid={Boolean(errors.lastName)}
              />

              {errors.lastName && (
                <span className="field-error-text">
                  {errors.lastName}
                </span>
              )}
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '0.55fr 0.55fr 1.3fr 1.3fr 1.3fr',
              gap: '18px',
              marginTop: '18px',
            }}
            className="user-form-personal-details-grid"
          >
            <div className="user-form-mobile-field">
              <label className="form-label" htmlFor="field-mobile">
                Mobile <span>*</span>{' '}
                <small style={{ color: '#167c78', fontWeight: 600 }}>
                  (Starts with 6, 7, 8, or 9)
                </small>
              </label>

              <input
                id="field-mobile"
                name="mobile"
                type="tel"
                inputMode="tel"
                maxLength={MOBILE_MAX_LENGTH}
                autoComplete="tel"
                className={`form-input ${errors.mobile ? 'has-error' : ''}`}
                value={form.mobile}
                onChange={handleChange}
                onBlur={handleBlur}
                placeholder="Enter mobile number"
                aria-invalid={Boolean(errors.mobile)}
              />

              {errors.mobile && (
                <span className="field-error-text">
                  {errors.mobile}
                </span>
              )}
            </div>

            <div className="user-form-dob-field">
              <label className="form-label" htmlFor="field-dateOfBirth">
                Date of Birth <span>*</span>{' '}
                <small style={{ color: '#167c78', fontWeight: 600 }}>
                  (Min. 18 years old)
                </small>
              </label>

              <div className="dob-picker" ref={dobPickerRef}>
                <button
                  id="field-dateOfBirth"
                  type="button"
                  className={`dob-picker-trigger ${errors.dateOfBirth ? 'has-error' : ''}`}
                  aria-haspopup="dialog"
                  aria-expanded={isDobCalendarOpen}
                  aria-invalid={Boolean(errors.dateOfBirth)}
                  onClick={() => setIsDobCalendarOpen((open) => !open)}
                  onBlur={handleDateOfBirthBlur}
                >
                  <span className={selectedDob ? '' : 'dob-picker-placeholder'}>
                    {selectedDob
                      ? selectedDob.toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })
                      : 'Select date of birth'}
                  </span>

                  <CalendarIcon size={16} aria-hidden="true" />
                </button>

                <input
                  type="hidden"
                  name="dateOfBirth"
                  value={form.dateOfBirth}
                />

                {isDobCalendarOpen && (
                  <div
                    className="dob-calendar-popover"
                    role="dialog"
                    aria-label="Choose date of birth"
                  >
                    <Calendar
                      className="loan-birth-calendar"
                      value={selectedDob}
                      onChange={handleDateOfBirthChange}
                      minDate={minDobCalendarDate}
                      maxDate={maxDobCalendarDate}
                      defaultActiveStartDate={
                        selectedDob || maxDobCalendarDate
                      }
                      locale="en-IN"
                    />
                  </div>
                )}
              </div>

              {errors.dateOfBirth && (
                <span className="field-error-text">
                  {errors.dateOfBirth}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ====================================================
            SECTION 2: LOGIN INFORMATION
        ==================================================== */}

        <div className="form-card">
          <div className="form-card-title">
            <Lock size={18} color="#167c78" />
            <span>Login Information</span>
          </div>

          <div className={`login-information-grid${isEdit ? ' edit' : ''}`}>
            <div>
              <label className="form-label" htmlFor="field-userName">
                User Name <span>*</span>
              </label>

              <input
                id="field-userName"
                name="userName"
                type="text"
                maxLength={30}
                autoComplete="username"
                className={`form-input ${errors.userName ? 'has-error' : ''}`}
                value={form.userName}
                onChange={handleChange}
                onBlur={handleBlur}
                placeholder="Login username"
                aria-invalid={Boolean(errors.userName)}
                style={{
                  fontWeight: 600,
                  background: '#fcfdfd',
                }}
              />

              {errors.userName && (
                <span className="field-error-text">
                  {errors.userName}
                </span>
              )}
            </div>

            <div>
              <label className="form-label" htmlFor="field-password">
                {isEdit
                  ? 'Password (leave blank to keep existing)'
                  : 'Password *'}
              </label>

              <div style={{ position: 'relative' }}>
                <input
                  id="field-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  maxLength={64}
                  autoComplete="new-password"
                  className={`form-input ${errors.password ? 'has-error' : ''}`}
                  value={form.password}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  placeholder={
                    isEdit
                      ? 'Leave empty to keep existing'
                      : 'Enter strong password'
                  }
                  aria-invalid={Boolean(errors.password)}
                  style={{ paddingRight: '42px' }}
                />

                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                    color: '#708087',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                  aria-label={
                    showPassword ? 'Hide password' : 'Show password'
                  }
                >
                  {showPassword
                    ? <EyeOff size={16} />
                    : <Eye size={16} />}
                </button>
              </div>

              {errors.password && (
                <span className="field-error-text">
                  {errors.password}
                </span>
              )}
            </div>

            {!isEdit && (
              <div>
                <label className="form-label" htmlFor="field-confirmPassword">
                  Confirm Password <span>*</span>
                </label>

                <input
                  id="field-confirmPassword"
                  name="confirmPassword"
                  type="password"
                  maxLength={64}
                  autoComplete="new-password"
                  className={`form-input ${errors.confirmPassword ? 'has-error' : ''}`}
                  value={form.confirmPassword}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  placeholder="Re-enter password"
                  aria-invalid={Boolean(errors.confirmPassword)}
                />

                {errors.confirmPassword && (
                  <span className="field-error-text">
                    {errors.confirmPassword}
                  </span>
                )}
              </div>
            )}

            <div>
              <label className="form-label" htmlFor="field-email">
                Email ID <span>*</span>
              </label>

              <input
                id="field-email"
                name="email"
                type="email"
                maxLength={EMAIL_INPUT_MAX_LENGTH}
                autoComplete="email"
                className={`form-input ${errors.email ? 'has-error' : ''}`}
                value={form.email}
                onChange={handleChange}
                onBlur={handleBlur}
                placeholder="employee@bank.com"
                aria-invalid={Boolean(errors.email)}
              />

              {errors.email && (
                <span className="field-error-text">
                  {errors.email}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ====================================================
            SECTION 3: ROLE AND ACCESS INFORMATION
        ==================================================== */}

        <div className="form-card">
          <div className="form-card-title">
            <Shield size={18} color="#167c78" />
            <span>Role and Access Information</span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.25fr)',
              gap: '18px',
            }}
            className="user-form-role-grid"
          >
            <div>
              <label className="form-label" htmlFor="field-designation">
                Designation <span>*</span>
              </label>

              <select
                id="field-designation"
                name="designation"
                className={`form-input ${errors.designation ? 'has-error' : ''}`}
                value={form.designation}
                onChange={handleChange}
                onBlur={handleBlur}
              >
                <option value="">{optionsLoading ? 'Loading...' : 'Select Designation'}</option>

                {designationOptions.map((option) => (
                  <option key={option.id || option.code || option.name} value={option.name}>
                    {option.name}
                  </option>
                ))}
              </select>

              {errors.designation && (
                <span className="field-error-text">
                  {errors.designation}
                </span>
              )}
            </div>

            <div>
              <label className="form-label" htmlFor="field-userRole">
                User Role <span>*</span>
              </label>

              <select
                id="field-userRole"
                name="userRole"
                className={`form-input ${errors.userRole ? 'has-error' : ''}`}
                value={form.userRole}
                onChange={handleChange}
                onBlur={handleBlur}
              >
                <option value="">{optionsLoading ? 'Loading...' : 'Select User Role'}</option>
                {userRoleOptions.map((option) => (
                  <option key={option.id || option.code || option.name} value={option.name}>
                    {option.name}
                  </option>
                ))}
              </select>

              {errors.userRole && (
                <span className="field-error-text">
                  {errors.userRole}
                </span>
              )}
            </div>

            <div>
              <label className="form-label" htmlFor="field-systemRole">
                System Role <span>*</span>
              </label>

              <select
                id="field-systemRole"
                name="systemRole"
                className={`form-input ${errors.systemRole ? 'has-error' : ''}`}
                value={form.systemRole}
                onChange={handleChange}
                onBlur={handleBlur}
              >
                <option value="">{optionsLoading ? 'Loading...' : 'Select System Role'}</option>
                {systemRoleOptions.map((option) => (
                  <option key={option.id || option.code || option.name} value={option.name}>
                    {option.name}
                  </option>
                ))}
              </select>

              {errors.systemRole && (
                <span className="field-error-text">
                  {errors.systemRole}
                </span>
              )}
            </div>

            <div>
              <label className="form-label" htmlFor="field-loginBranch">
                Login Branch {!form.allowMultiBranch && <span>*</span>}
              </label>

              <select
                id="field-loginBranch"
                name="loginBranch"
                disabled={form.allowMultiBranch}
                className={`form-input ${errors.loginBranch ? 'has-error' : ''}`}
                value={
                  form.allowMultiBranch
                    ? ''
                    : form.loginBranch
                }
                onChange={handleChange}
                onBlur={handleBlur}
              >
                <option value="">
                  {form.allowMultiBranch
                    ? 'All branches permitted'
                    : optionsLoading ? 'Loading...' : 'Select Branch'}
                </option>

                {branchOptions.map((branch) => (
                  <option key={branch.id || branch.code || branch.name} value={branch.name}>
                    {branch.name}
                  </option>
                ))}
              </select>

              {errors.loginBranch && (
                <span className="field-error-text">
                  {errors.loginBranch}
                </span>
              )}
            </div>

            <div>
              <label className="form-label" htmlFor="field-status">
                Status <span>*</span>
              </label>

              <select
                id="field-status"
                name="status"
                className={`form-input ${errors.status ? 'has-error' : ''}`}
                value={form.status}
                onChange={handleChange}
                onBlur={handleBlur}
              >
                <option value="">{optionsLoading ? 'Loading...' : 'Select Status'}</option>
                {statusOptions.map((option) => (
                  <option key={option.id || option.code || option.name} value={option.name}>
                    {option.name}
                  </option>
                ))}
              </select>

              {errors.status && (
                <span className="field-error-text">
                  {errors.status}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ====================================================
            SECTION 4: SESSION AND LOGIN SETTINGS
        ==================================================== */}

        <div className="form-card">
          <div className="form-card-title">
            <Clock size={18} color="#167c78" />
            <span>Session and Login Settings</span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: '18px',
            }}
            className="user-form-session-grid"
          >
            <div>
              <label className="form-label" htmlFor="field-sessionTimeout">
                Session Timeout (in sec) <span>*</span>
              </label>

              <input
                id="field-sessionTimeout"
                name="sessionTimeout"
                type="text"
                inputMode="numeric"
                maxLength={5}
                className={`form-input ${errors.sessionTimeout ? 'has-error' : ''}`}
                value={form.sessionTimeout ?? ''}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-invalid={Boolean(errors.sessionTimeout)}
              />

              {errors.sessionTimeout && (
                <span className="field-error-text">
                  {errors.sessionTimeout}
                </span>
              )}
            </div>

            <div>
              <label className="form-label" htmlFor="field-loginTime">
                Login Time
              </label>

              <TimePickerField
                id="field-loginTime"
                label="Login Time"
                value={form.loginTime}
                hasError={Boolean(errors.loginTime)}
                onChange={(value) => handleTimeChange('loginTime', value)}
              />
              {errors.loginTime && <span className="field-error-text" id="field-loginTime-error">{errors.loginTime}</span>}

            </div>

            <div>
              <label className="form-label" htmlFor="field-logoutTime">
                LogOut Time
              </label>

              <TimePickerField
                id="field-logoutTime"
                label="Logout Time"
                value={form.logoutTime}
                hasError={Boolean(errors.logoutTime)}
                onChange={(value) => handleTimeChange('logoutTime', value)}
              />
              {errors.logoutTime && <span className="field-error-text" id="field-logoutTime-error">{errors.logoutTime}</span>}

            </div>
          </div>
        </div>

        {/* ====================================================
            GLOBAL ERROR BANNER
        ==================================================== */}

        {(Object.keys(errors).length > 0 || submitError) && (
          <div
            style={{
              padding: '12px 18px',
              borderRadius: '8px',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#b91c1c',
              fontSize: '12px',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <AlertCircle size={18} />

            <span>
              {submitError ||
                'Please correct the errors highlighted above before submitting the form.'}
            </span>
          </div>
        )}

        {/* ====================================================
            BOTTOM ACTIONS
        ==================================================== */}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '14px',
            paddingTop: '10px',
            marginBottom: '40px',
          }}
        >
          <button
            type="button"
            className="secondary-button"
            onClick={() => router.push('/user_management')}
            style={{ minWidth: '110px' }}
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={submitting}
            aria-busy={submitting}
            className="primary-button"
            style={{
              minWidth: '140px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            {isEdit ? <Save size={16} /> : <Check size={16} />}

            {submitting
              ? 'Submitting...'
              : isEdit
                ? 'Save Changes'
                : 'Submit'}
          </button>
        </div>
      </form>

      <style jsx global>{`
        .los-page-wrap:has(.user-form-personal-grid) { width:100%; max-width:none; padding:12px; background:#edf5f9; }
        .los-page-wrap:has(.user-form-personal-grid) > .user-management-page { max-width:none; min-height:calc(100vh - 78px); padding:10px 8px 22px; color:#183b5d; }
        .los-page-wrap:has(.user-form-personal-grid) .page-header { margin:0 0 12px; }
        .los-page-wrap:has(.user-form-personal-grid) .page-header h1 { color:#183c60; font:700 20px Manrope,sans-serif; letter-spacing:0; }
        .los-page-wrap:has(.user-form-personal-grid) .form-card { padding:16px 20px; border:1px solid #a9bfd0; border-radius:3px; background:#edf5f9; box-shadow:none; }
        .los-page-wrap:has(.user-form-personal-grid) .form-card-title { border-color:#c1d0db; color:#183b5d; }
        .los-page-wrap:has(.user-form-personal-grid) .form-card-title svg { color:#346c96!important; }
        .los-page-wrap:has(.user-form-personal-grid) .form-label { color:#385169; }
        .los-page-wrap:has(.user-form-personal-grid) .form-input,
        .los-page-wrap:has(.user-form-personal-grid) .form-select,
        .los-page-wrap:has(.user-form-personal-grid) textarea { border-color:#a9bfd0!important; border-radius:3px!important; background:#f7fafc!important; color:#183b5d!important; }
        .los-page-wrap:has(.user-form-personal-grid) .form-input:focus,
        .los-page-wrap:has(.user-form-personal-grid) .form-select:focus,
        .los-page-wrap:has(.user-form-personal-grid) textarea:focus { border-color:#628aa8!important; box-shadow:0 0 0 2px #346c9618!important; }
        .los-page-wrap:has(.user-form-personal-grid) .primary-button { border-color:#346c96!important; border-radius:3px!important; background:#346c96!important; box-shadow:none!important; }
        .los-page-wrap:has(.user-form-personal-grid) .primary-button:hover { border-color:#285a80!important; background:#285a80!important; }
        .los-page-wrap:has(.user-form-personal-grid) .secondary-button { border-color:#a9bfd0!important; border-radius:3px!important; background:#f7fafc!important; color:#183b5d!important; }
        .los-page-wrap:has(.user-form-personal-grid) .user-form-personal-grid { gap:14px!important; }
        @media(max-width:700px) {
          .los-page-wrap:has(.user-form-personal-grid) .form-card { padding:13px!important; }
          .los-page-wrap:has(.user-form-personal-grid) .user-form-personal-grid { grid-template-columns:1fr!important; }
        }
      `}</style>
    </div>
  );
}
