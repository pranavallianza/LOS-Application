"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  Filter,
  RotateCcw,
  ShieldCheck,
  UserRound,
  X,
  Zap,
} from "lucide-react";
import AppShell from "../../components/AppShell";
import { getActivityLogs } from "../../services/activity_log";
import {
  formatDateRange,
  matchesDateRange,
  matchesUserFilter,
  parseDateRange,
} from "../../utils/activityLogFilters";

const initialFilters = {
  date: "",
  module: "All Modules",
  action: "All Actions",
  user: "",
  role: "",
};

function SelectField({ icon: Icon, label, value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef(null);

  const selectedOption = options.find((opt) => opt.value === value) || options[0];

  useEffect(() => {
    if (!open) return;
    function handleOutsideClick(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [open]);

  function selectOption(optionValue) {
    onChange(optionValue);
    setOpen(false);
  }

  function handleKeyDown(event) {
    if (event.key === "Escape") {
      setOpen(false);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!open) {
        const currentIndex = options.findIndex((opt) => opt.value === value);
        setActiveIndex(currentIndex >= 0 ? currentIndex : 0);
        setOpen(true);
      } else if (activeIndex >= 0 && options[activeIndex]) {
        selectOption(options[activeIndex].value);
      }
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        const currentIndex = options.findIndex((opt) => opt.value === value);
        setActiveIndex(currentIndex >= 0 ? currentIndex : 0);
        setOpen(true);
      } else {
        setActiveIndex((index) => Math.min(options.length - 1, index + 1));
      }
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (open) {
        setActiveIndex((index) => Math.max(0, index - 1));
      }
    }
  }

  return (
    <div className="activity-filter-field" ref={containerRef}>
      <span>{label}</span>
      <div className="activity-dropdown">
        <button
          type="button"
          className={`activity-input activity-select${open ? " is-open" : ""}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={label}
          onClick={() => {
            const currentIndex = options.findIndex((opt) => opt.value === value);
            setActiveIndex(currentIndex >= 0 ? currentIndex : 0);
            setOpen((current) => !current);
          }}
          onKeyDown={handleKeyDown}
        >
          <Icon size={15} />
          <span className="activity-select-value">{selectedOption?.label ?? ""}</span>
          <ChevronDown size={14} className={open ? "is-rotated" : ""} />
        </button>
        {open && (
          <ul className="activity-dropdown-menu" role="listbox" aria-label={label}>
            {options.map((option, index) => {
              const selected = option.value === value;
              const active = index === activeIndex;
              return (
                <li
                  key={`${option.value}-${option.label}`}
                  role="option"
                  aria-selected={selected}
                  className={`activity-dropdown-option${selected ? " is-selected" : ""}${active ? " is-active" : ""}`}
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    selectOption(option.value);
                  }}
                >
                  <span>{option.label}</span>
                  {selected && <Check size={13} aria-hidden="true" />}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function DateRangeField({ label, placeholder, value, error, inputRef, onChange, onKeyDown }) {
  const [open, setOpen] = useState(false);
  const [pickerFrom, setPickerFrom] = useState("");
  const [pickerTo, setPickerTo] = useState("");
  const [pickerError, setPickerError] = useState("");
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    function handleOutsideClick(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    function handleEscape(event) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  function openPicker() {
    const parsed = parseDateRange(value);
    setPickerFrom(parsed.valid ? parsed.fromDate : "");
    setPickerTo(parsed.valid ? parsed.toDate : "");
    setPickerError("");
    setOpen((current) => !current);
  }

  function updatePickerDates(nextFrom, nextTo) {
    setPickerFrom(nextFrom);
    setPickerTo(nextTo);
    if (nextFrom && nextTo && nextFrom > nextTo) {
      setPickerError("Start date cannot be after end date.");
      return;
    }
    setPickerError("");
    onChange(formatDateRange(nextFrom, nextTo));
  }

  return (
    <div className="activity-filter-field" ref={containerRef}>
      <span>{label}</span>
      <div className="activity-date-wrap">
        <div className={`activity-input${error ? " is-invalid" : ""}`}>
          <button
            type="button"
            className="activity-calendar-trigger"
            aria-label="Open date picker"
            aria-expanded={open}
            title="Open calendar"
            onClick={openPicker}
          >
            <CalendarDays size={15} />
          </button>
          <input
            ref={inputRef}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "activity-date-error" : undefined}
          />
        </div>
        {open && (
          <div className="activity-date-popover" role="dialog" aria-label="Select date range">
            <div className="activity-date-popover-grid">
              <label className="activity-date-popover-field">
                <span>Start Date</span>
                <input
                  type="date"
                  value={pickerFrom}
                  max={pickerTo || undefined}
                  onChange={(event) => updatePickerDates(event.target.value, pickerTo)}
                />
              </label>
              <label className="activity-date-popover-field">
                <span>End Date</span>
                <input
                  type="date"
                  value={pickerTo}
                  min={pickerFrom || undefined}
                  onChange={(event) => updatePickerDates(pickerFrom, event.target.value)}
                />
              </label>
            </div>
            {pickerError && (
              <p className="activity-field-error" role="alert">
                {pickerError}
              </p>
            )}
            <div className="activity-date-popover-actions">
              <button
                type="button"
                className="activity-date-popover-link"
                onClick={() => {
                  setPickerFrom("");
                  setPickerTo("");
                  setPickerError("");
                  onChange("");
                }}
              >
                Clear
              </button>
              <button
                type="button"
                className="activity-button primary"
                disabled={Boolean(pickerError)}
                onClick={() => setOpen(false)}
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
      {error && (
        <small id="activity-date-error" className="activity-field-error" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}

function SearchField({ icon: Icon, label, placeholder, value, onChange, onKeyDown }) {
  return (
    <label className="activity-filter-field">
      <span>{label}</span>
      <div className="activity-input">
        <Icon size={15} />
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
        />
      </div>
    </label>
  );
}

export default function ActivityLogPage() {
  const [logs, setLogs] = useState([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [filters, setFilters] = useState(initialFilters);
  const [applied, setApplied] = useState(initialFilters);
  const [dateError, setDateError] = useState("");
  const [knownModules, setKnownModules] = useState([]);
  const [knownActions, setKnownActions] = useState([]);
  const [knownRoles, setKnownRoles] = useState([]);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState("10");
  const dateInputRef = useRef(null);
  const pageSize = Number(rowsPerPage);
  useEffect(() => {
    let cancelled = false;
    async function loadLogs() {
      setLoading(true);
      setLoadError("");
      try {
        const parsedDate = parseDateRange(applied.date);
        const result = await getActivityLogs({
          page: page - 1,
          size: pageSize,
          sortBy: "createdAt",
          sortDir: "desc",
          module: applied.module !== "All Modules" ? applied.module : undefined,
          action: applied.action !== "All Actions" ? applied.action : undefined,
          userName: applied.user.trim() || undefined,
          fromDate: parsedDate.valid && parsedDate.fromDate ? parsedDate.fromDate : undefined,
          toDate: parsedDate.valid && parsedDate.toDate ? parsedDate.toDate : undefined,
        });
        if (cancelled) return;
        const mapped = result.content.map((log, index) => ({
          id: `${log.dateTime ?? "activity"}-${index}`,
          dateTime: log.dateTime ?? "-",
          user: log.user ?? "-",
          role: log.role ?? "-",
          action: String(log.action ?? "-"),
          module: log.module ?? "-",
          details: log.details ?? "-",
          ipAddress: log.ipAddress ?? "-",
        }));
        setLogs(mapped);
        setKnownModules((prev) => [
          ...new Set([...prev, ...mapped.map((log) => log.module).filter((v) => v && v !== "-")]),
        ]);
        setKnownActions((prev) => [
          ...new Set([...prev, ...mapped.map((log) => log.action).filter((v) => v && v !== "-")]),
        ]);
        setKnownRoles((prev) => [
          ...new Set([...prev, ...mapped.map((log) => log.role).filter((v) => v && v !== "-")]),
        ]);
        setTotalElements(result.totalElements);
        setTotalPages(Math.max(1, result.totalPages));
      } catch (error) {
        if (!cancelled) setLoadError(error.message || "No activity log found");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadLogs();
    return () => { cancelled = true; };
  }, [applied.action, applied.date, applied.module, applied.user, page, pageSize]);
  const setFilter = (field, value) => {
    setFilters((current) => ({ ...current, [field]: value }));
    if (field === "date") {
      if (!String(value ?? "").trim()) {
        setDateError("");
      } else {
        const parsed = parseDateRange(value);
        setDateError(parsed.valid ? "" : parsed.error);
      }
    }
  };
  const filteredLogs = useMemo(
    () =>
      logs.filter((log) => {
        const matches = (value, filter) =>
          !filter || String(value ?? "").toLowerCase().includes(filter.toLowerCase());
        return (
          matchesDateRange(log.dateTime, applied.date) &&
          (applied.module === "All Modules" || log.module === applied.module) &&
          (applied.action === "All Actions" || log.action === applied.action) &&
          matchesUserFilter(log.user, applied.user) &&
          matches(log.role, applied.role)
        );
      }),
    [applied, logs],
  );
  const modules = knownModules;
  const actions = knownActions;
  const roles = knownRoles;
  const visibleLogs = filteredLogs;
  const activeFilters = Object.entries(applied).filter(
    ([key, value]) =>
      (value && !["date", "module", "action"].includes(key)) ||
      (["date", "module", "action"].includes(key) &&
        value !== initialFilters[key]),
  );
  function applyFilters() {
    const parsed = parseDateRange(filters.date);
    if (!parsed.valid) {
      setDateError(parsed.error);
      dateInputRef.current?.focus();
      return;
    }
    setDateError("");
    const next = {
      ...filters,
      date: parsed.normalized,
      user: filters.user.trim(),
    };
    setFilters(next);
    setApplied(next);
    setPage(1);
  }
  function handleFilterKeyDown(event) {
    if (event.key === "Enter") {
      event.preventDefault();
      applyFilters();
    }
  }
  function resetFilters() {
    setFilters(initialFilters);
    setApplied(initialFilters);
    setDateError("");
    setPage(1);
  }
  function changeRowsPerPage(value) {
    setRowsPerPage(value);
    setPage(1);
  }

  return (
    <AppShell title="Activity Logs">
      <style>{`
      .activity-page{max-width:1450px;margin:0 auto;color:var(--ink)}.activity-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:20px;margin:0 0 17px}.activity-heading-main{display:flex;align-items:flex-start;gap:12px}.activity-heading-icon{display:grid;place-items:center;width:38px;height:38px;border-radius:8px;background:#e7f4f3;color:#177E7A}.activity-heading h1{margin:0;color:#193b3a;font:800 21px Manrope,sans-serif}.activity-heading p{margin:3px 0 0;color:#79938f;font-size:11px}.activity-notification{display:grid;place-items:center;position:relative;width:34px;height:34px;color:#527084}.activity-notification b{position:absolute;top:0;right:0;display:grid;place-items:center;width:15px;height:15px;border-radius:50%;background:#df3861;color:#fff;font-size:9px}.activity-panel{border:1px solid #dfe9e6;border-radius:7px;background:#fff;box-shadow:0 4px 18px rgba(23,126,122,.05)}.activity-filter-head{display:flex;align-items:center;gap:9px;padding:13px 15px;border-bottom:1px solid #e8efed;color:#193b3a;font-size:12px;font-weight:800}.activity-filter-head svg{color:#177E7A}.activity-filters{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:15px 18px;padding:14px 15px 13px;align-items:start}.activity-filter-field{display:grid;gap:7px;min-width:0}.activity-filter-field>span{color:#294d4b;font-size:10px;font-weight:800}.activity-input{display:flex;align-items:center;gap:8px;width:100%;height:29px;min-width:0;padding:0 9px;border:1px solid #d8e5e2;border-radius:5px;background:#fff;color:#6b827d;text-align:left}.activity-input>svg:first-child{flex:none}.activity-input:focus-within,.activity-input.is-open{border-color:#177E7A;box-shadow:0 0 0 3px #177E7A12}.activity-input.is-invalid{border-color:#d14343;box-shadow:0 0 0 3px rgba(209,67,67,.1)}.activity-input input,.activity-input select{width:100%;min-width:0;border:0;outline:0;background:transparent;color:#365b58;font-size:10px}.activity-input input::placeholder{color:#91a49f}.activity-input select{appearance:none;cursor:pointer}.activity-select{cursor:pointer}.activity-select-value{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#365b58;font-size:10px;line-height:1.2}.activity-select>svg:last-child{flex:none;color:#71877f;transition:transform .15s ease}.activity-select>svg:last-child.is-rotated{transform:rotate(180deg)}.activity-dropdown{position:relative;min-width:0}.activity-dropdown-menu{position:absolute;top:calc(100% + 4px);left:0;right:0;z-index:40;max-height:220px;overflow-y:auto;margin:0;padding:4px;list-style:none;border:1px solid #d8e5e2;border-radius:6px;background:#fff;box-shadow:0 10px 24px rgba(23,126,122,.12)}.activity-dropdown-option{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:4px;color:#365b58;font-size:10px;line-height:1.35;cursor:pointer;text-align:left}.activity-dropdown-option span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.activity-dropdown-option.is-active,.activity-dropdown-option:hover{background:#f1f8f7;color:#193b3a}.activity-dropdown-option.is-selected{background:#e7f4f3;color:#177E7A;font-weight:700}.activity-date-wrap{position:relative;min-width:0}.activity-calendar-trigger{display:grid;place-items:center;flex:none;padding:0;border:0;background:transparent;color:inherit;cursor:pointer}.activity-calendar-trigger:hover{color:#177E7A}.activity-date-popover{position:absolute;top:calc(100% + 6px);left:0;z-index:45;width:min(300px,calc(100vw - 40px));padding:12px;border:1px solid #d8e5e2;border-radius:6px;background:#fff;box-shadow:0 10px 24px rgba(23,126,122,.12)}.activity-date-popover-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.activity-date-popover-field{display:grid;gap:5px;min-width:0}.activity-date-popover-field span{color:#294d4b;font-size:10px;font-weight:700}.activity-date-popover-field input{width:100%;height:30px;padding:0 8px;border:1px solid #d8e5e2;border-radius:5px;background:#fff;color:#365b58;font-size:10px;outline:0}.activity-date-popover-field input:focus{border-color:#177E7A;box-shadow:0 0 0 3px #177E7A12}.activity-date-popover-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:10px}.activity-date-popover-link{padding:0;border:0;background:transparent;color:#177E7A;font-size:10px;font-weight:700;cursor:pointer}.activity-field-error{margin:4px 0 0;color:#c93737;font-size:10px;font-weight:600;line-height:1.3}.activity-filter-actions{display:flex;justify-content:flex-end;gap:9px;padding:0 15px 14px}.activity-button{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:30px;padding:0 14px;border:1px solid #d7e4e1;border-radius:5px;background:#fff;color:#426864;font-size:10px;font-weight:800}.activity-button:hover{background:#f5f8f7}.activity-button.primary{border-color:#177E7A;background:#177E7A;color:#fff;box-shadow:0 4px 10px #177E7A26}.activity-button.primary:hover{background:#116864}.activity-active{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:13px 0 12px;color:#5d7974;font-size:10px}.activity-active strong{color:#375f5c}.activity-chip{display:inline-flex;align-items:center;gap:5px;padding:5px 8px;border:1px solid #cfe8e6;border-radius:13px;background:#f1f8f7;color:#177E7A;font-size:10px}.activity-chip button{display:grid;place-items:center;color:#648b86}.activity-clear{color:#177E7A;font-weight:800;cursor:pointer}.activity-table-panel{overflow:hidden}.activity-table-wrap{overflow:auto}.activity-table{width:100%;min-width:1050px;border-collapse:collapse}.activity-table th,.activity-table td{padding:10px 12px;border-bottom:1px solid #e9f0ee;text-align:left;vertical-align:middle;color:#385e5a;font-size:10px}.activity-table th{height:39px;background:#f8faf9;color:#486b67;font-size:9px;font-weight:800;white-space:nowrap}.activity-table tbody tr:not(.activity-detail):hover{background:#fbfdfc}.activity-table tbody tr:last-child td{border-bottom:0}.activity-check{width:34px;text-align:center!important}.activity-check input{width:12px;height:12px;accent-color:#177E7A}.activity-date{color:#264f4c!important;font-weight:700;line-height:1.35}.activity-date small{display:block;color:#71877f;font-size:9px;font-weight:500}.activity-module{display:flex;align-items:center;gap:6px;color:#365f5d;font-weight:700}.activity-module i{display:grid;place-items:center;width:16px;height:16px;border-radius:5px;background:#e7f4f3;color:#177E7A;font-style:normal}.activity-record{color:#177E7A!important;font-weight:700}.activity-badge{display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:12px;font-size:9px;font-weight:800}.activity-badge.verified{background:#dff7e9;color:#278b5a}.activity-badge.updated{background:#e1f2f0;color:#177E7A}.activity-badge.created{background:#e7f4f3;color:#177E7A}.activity-status{display:inline-flex;padding:4px 9px;border-radius:12px;font-size:9px;font-weight:800}.activity-status.verified{background:#dff7e9;color:#278b5a}.activity-status.pending{background:#fff0d9;color:#d7861b}.activity-status.active{background:#e1f2f0;color:#177E7A}.activity-user{line-height:1.3;color:#395f5b}.activity-user strong{display:block;font-size:9px}.activity-user small{display:block;color:#849a96;font-size:8px}.activity-expand{display:grid;place-items:center;width:25px;height:25px;color:#52786f}.activity-detail td{padding:0 10px 10px;background:#fbfdfc}.activity-detail-card{display:grid;grid-template-columns:1fr 1.05fr 1.15fr;border:1px solid #e5eeec;border-radius:5px;background:linear-gradient(100deg,#f8fcfb,#f3f9f8)}.activity-detail-section{min-height:120px;padding:13px 16px;border-right:1px solid #dce9e6}.activity-detail-section:last-child{border-right:0}.activity-detail-section h4{display:flex;align-items:center;gap:6px;margin:0 0 10px;color:#294d4b;font-size:10px}.activity-detail-section h4 svg{color:#177E7A}.activity-detail-grid{display:grid;grid-template-columns:105px 1fr;gap:7px;color:#78908c;font-size:9px}.activity-detail-grid strong{color:#486b67;font-weight:700}.activity-change-box{padding:11px;border:1px solid #deebe8;border-radius:5px;background:#f9fcfb}.activity-change-box div{display:grid;grid-template-columns:72px 1fr;gap:8px;margin:0 0 8px;color:#7a928d;font-size:9px}.activity-change-box div:last-child{margin:0}.activity-change-box strong{color:#52766f;font-weight:700}.activity-footer{display:flex;align-items:center;justify-content:space-between;gap:15px;padding:13px 14px;color:#71877f;font-size:9px}.activity-pagination{display:flex;align-items:center;gap:13px}.activity-page-button{display:grid;place-items:center;width:23px;height:23px;border:1px solid #dce9e6;border-radius:5px;color:#58736d}.activity-page-button:disabled{opacity:.35}.activity-page-number{display:grid;place-items:center;width:22px;height:22px;border-radius:5px;color:#456763;font-weight:700}.activity-page-number.active{background:#177E7A;color:#fff}.activity-rows{height:26px;padding:0 7px;border:1px solid #d8e5e2;border-radius:4px;background:#fff;color:#54756e;font-size:9px}@media(max-width:900px){.activity-filters{grid-template-columns:repeat(2,minmax(0,1fr))}.activity-detail-card{grid-template-columns:1fr}.activity-detail-section{border-right:0;border-bottom:1px solid #dce9e6}.activity-detail-section:last-child{border-bottom:0}}@media(max-width:560px){.activity-heading{align-items:flex-start}.activity-heading p{max-width:250px}.activity-filters{grid-template-columns:1fr}.activity-filter-actions{justify-content:stretch}.activity-button{flex:1}.activity-footer{align-items:flex-start;flex-direction:column}.activity-pagination{width:100%;justify-content:space-between}}
    `}</style>
      <main className="activity-page">
        <header className="activity-heading">
          <div className="activity-heading-main">
            <span className="activity-heading-icon">
              <FileText size={20} />
            </span>
            <div>
              <h1>Activity Logs</h1>
              <p>
                Track and monitor user activities and changes across your
                application.
              </p>
            </div>
          </div>
          <button className="activity-notification" aria-label="Notifications">
            {/* <Bell size={17} /> */}
            {/* <b>3</b> */}
          </button>
        </header>
        <section className="activity-panel">
          <div className="activity-filter-head">
            <Filter size={15} /> Filters
          </div>
          <div className="activity-filters">
            <DateRangeField
              label="Date Range"
              placeholder="Filter by date..."
              value={filters.date}
              error={dateError}
              inputRef={dateInputRef}
              onChange={(value) => setFilter("date", value)}
              onKeyDown={handleFilterKeyDown}
            />
            <SelectField
              icon={ShieldCheck}
              label="Module"
              value={filters.module}
              options={[
                { value: "All Modules", label: "All Modules" },
                ...modules.map((module) => ({ value: module, label: module })),
              ]}
              onChange={(value) => setFilter("module", value)}
            />
            <SelectField
              icon={Zap}
              label="Action Type"
              value={filters.action}
              options={[
                { value: "All Actions", label: "All Actions" },
                ...actions.map((action) => ({ value: action, label: action })),
              ]}
              onChange={(value) => setFilter("action", value)}
            />
            <SelectField
              icon={ShieldCheck}
              label="Role"
              value={filters.role}
              options={[
                { value: "", label: "All Roles" },
                ...roles.map((role) => ({ value: role, label: role })),
              ]}
              onChange={(value) => setFilter("role", value)}
            />
            <SearchField
              icon={UserRound}
              label="User"
              placeholder="Search user..."
              value={filters.user}
              onChange={(value) => setFilter("user", value)}
              onKeyDown={handleFilterKeyDown}
            />
          </div>
          <div className="activity-filter-actions">
            <button
              className="activity-button"
              type="button"
              onClick={resetFilters}
            >
              <RotateCcw size={13} /> Reset Filters
            </button>
            <button
              className="activity-button"
              type="button"
              onClick={() => {
                setFilters(applied);
                setDateError("");
              }}
              style={{ marginLeft: "auto" }}
            >
              Cancel
            </button>
            <button
              className="activity-button primary"
              type="button"
              onClick={applyFilters}
            >
              <Filter size={13} /> Apply Filters
            </button>
          </div>
        </section>
        <div className="activity-active">
          <strong>Active Filters:</strong>
          {activeFilters.length === 0 ? (
            <span>None</span>
          ) : (
            activeFilters.map(([key, value]) => (
              <span className="activity-chip" key={key}>
                {key === "date" ? "Date" : key}: {value}
                <button
                  type="button"
                  aria-label={`Remove ${key} filter`}
                  onClick={() => {
                    const next = {
                      ...applied,
                      [key]: initialFilters[key] || "",
                    };
                    setApplied(next);
                    setFilters(next);
                    if (key === "date") setDateError("");
                    setPage(1);
                  }}
                >
                  <X size={11} />
                </button>
              </span>
            ))
          )}
          {activeFilters.length > 0 && (
            <button
              className="activity-clear"
              type="button"
              onClick={resetFilters}
            >
              Clear All
            </button>
          )}
        </div>
        <section className="activity-panel activity-table-panel">
          <div className="activity-table-wrap">
            <table className="activity-table">
              <thead>
                <tr>
                  <th>Date & Time</th>
                  <th>User</th>
                  <th>Role</th>
                  <th>Action</th>
                  <th>Module</th>
                  <th>Details</th>
                  <th>IP Address</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan="7" style={{ padding: 45, textAlign: "center", color: "#78908c" }}>Loading activity logs…</td></tr>
                ) : loadError ? (
                  <tr><td colSpan="7" style={{ padding: 45, textAlign: "center", color: "#78908c" }}>No activity log found</td></tr>
                ) : visibleLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="activity-date">{log.dateTime}</td>
                    <td>{log.user}</td>
                    <td>{log.role}</td>
                    <td><span className={`activity-badge ${log.action.toLowerCase()}`}>{log.action}</span></td>
                    <td><span className="activity-module">{log.module}</span></td>
                    <td>{log.details}</td>
                    <td>{log.ipAddress}</td>
                  </tr>
                ))}
                {!loading && !loadError && visibleLogs.length === 0 && (
                  <tr>
                    <td
                      colSpan="7"
                      style={{
                        padding: 45,
                        textAlign: "center",
                        color: "#78908c",
                      }}
                    >
                      No activity log found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <footer className="activity-footer">
            <span>
              Showing {totalElements ? (page - 1) * pageSize + 1 : 0} -{" "}
              {Math.min(page * pageSize, totalElements)} of {totalElements} logs
            </span>
            <div className="activity-pagination">
              <button
                className="activity-page-button"
                type="button"
                disabled={page === 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                <ChevronLeft size={13} />
              </button>
              {Array.from({ length: totalPages }, (_, index) => index + 1).map(
                (pageNumber) => (
                  <button
                    className={`activity-page-number${pageNumber === page ? " active" : ""}`}
                    type="button"
                    key={pageNumber}
                    onClick={() => setPage(pageNumber)}
                  >
                    {pageNumber}
                  </button>
                ),
              )}
              <button
                className="activity-page-button"
                type="button"
                disabled={page === totalPages}
                onClick={() =>
                  setPage((current) => Math.min(totalPages, current + 1))
                }
              >
                <ChevronRight size={13} />
              </button>
              <span>Rows per page</span>
              <select
                className="activity-rows"
                value={rowsPerPage}
                onChange={(event) => changeRowsPerPage(event.target.value)}
              >
                <option>10</option>
                <option>25</option>
                <option>50</option>
              </select>
            </div>
          </footer>
        </section>
      </main>
    </AppShell>
  );
}
