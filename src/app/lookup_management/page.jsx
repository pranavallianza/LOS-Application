"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Layers3,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import AppShell from "../../components/AppShell";
import {
  createLookupSubType,
  createLookupType,
  deleteLookupSubType,
  deleteLookupType,
  getLookupOptions,
  getLookupTypes,
  setLookupSubTypeActive,
  setLookupTypeActive,
  updateLookupSubType,
  updateLookupType,
} from "../../services/lookups";
import "./lookup-management.css";
import { ensurePermission } from '../../lib/permissions';
import { confirmAction } from '../../lib/confirm';

const PAGE_SIZE = 10;

const emptyForm = {
  lookupId: "",
  code: "",
  name: "",
  status: "Active",
  description: "",
};

function getPageNumbers(current, total) {
  const start = Math.max(1, Math.min(current - 2, total - 4));
  return Array.from(
    { length: Math.min(5, total) },
    (_, index) => start + index,
  );
}

function StatusBadge({ status }) {
  return (
    <span className={`lookup-status ${status.toLowerCase()}`}>{status}</span>
  );
}

export default function LookupManagementPage() {
  const [lookups, setLookups] = useState([]);
  const [activeTab, setActiveTab] = useState("lookup");
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(null);
  const [errors, setErrors] = useState({});
  const [search, setSearch] = useState("");
  const [searchBy, setSearchBy] = useState("all");
  const [statusFilter, setStatusFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState([]);
  const [toast, setToast] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [optionsLoading, setOptionsLoading] = useState({});
  const [optionsErrors, setOptionsErrors] = useState({});
  const loadedOptionCodes = useRef(new Set());
  const optionRequests = useRef(new Map());

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setLoadError("");

    getLookupTypes(controller.signal)
      .then((lookupTypes) => {
        loadedOptionCodes.current.clear();
        optionRequests.current.clear();
        setOptionsLoading({});
        setOptionsErrors({});
        setLookups(lookupTypes);
        setExpanded([]);
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setLoadError(error.message || "Unable to load lookups.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [reloadKey]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const filteredLookups = useMemo(() => {
    const query = search.trim().toLowerCase();
    return lookups.filter((lookup) => {
      const matchesStatus =
        statusFilter === "All" || lookup.status === statusFilter;
      const searchableValues = {
        all: [
          lookup.code,
          lookup.name,
          lookup.description,
          ...lookup.subLookups.flatMap((sub) => [sub.code, sub.name, sub.description]),
        ],
        code: [
          lookup.code,
          ...lookup.subLookups.map((sub) => sub.code),
        ],
        name: [
          lookup.name,
          ...lookup.subLookups.map((sub) => sub.name),
        ],
        description: [
          lookup.description,
          ...lookup.subLookups.map((sub) => sub.description),
        ],
      };
      const matchesSearch =
        !query ||
        searchableValues[searchBy]
          .join(" ")
          .toLowerCase()
          .includes(query);
      return matchesStatus && matchesSearch;
    });
  }, [lookups, search, searchBy, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredLookups.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const visibleLookups = filteredLookups.slice(
    startIndex,
    startIndex + PAGE_SIZE,
  );

  function resetForm() {
    setForm(emptyForm);
    setEditing(null);
    setErrors({});
  }

  function switchTab(tab) {
    setActiveTab(tab);
    resetForm();
  }

  function startEditLookup(lookup) {
    if (!ensurePermission('lookup.update')) return;
    setActiveTab("lookup");
    setEditing({ type: "lookup", id: lookup.id });
    setErrors({});
    setForm({
      lookupId: "",
      code: lookup.code,
      name: lookup.name,
      status: lookup.status,
      description: lookup.description,
    });
    document
      .getElementById("lookup-form")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function startEditSubLookup(lookup, subLookup) {
    if (!ensurePermission('lookup.update')) return;
    const subLookupCode = String(subLookup.code ?? "");
    const lookupCode = String(lookup.code ?? "");
    setActiveTab("sub");
    setEditing({
      type: "sub",
      id: subLookup.id,
      parentId: lookup.id,
      displayOrder:
        subLookup.displayOrder ??
        subLookup.display_order ??
        lookup.subLookups.findIndex((item) => item.id === subLookup.id) + 1,
    });
    setErrors({});
    setForm({
      lookupId: String(lookup.id),
      code: subLookupCode.startsWith(lookupCode)
        ? subLookupCode.slice(lookupCode.length)
        : subLookupCode,
      name: subLookup.name,
      status: subLookup.status,
      description: subLookup.description,
    });
    document
      .getElementById("lookup-form")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function startAddSubLookup(lookup) {
    if (!ensurePermission('lookup.create')) return;
    setActiveTab("sub");
    setEditing(null);
    setErrors({});
    setForm({ ...emptyForm, lookupId: String(lookup.id) });
    void loadLookupOptions(lookup);
    document
      .getElementById("lookup-form")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function validateForm() {
    const nextErrors = {};
    const enteredCode = form.code.trim().toUpperCase();
    const parent = lookups.find(
      (lookup) => String(lookup.id) === form.lookupId,
    );
    const code =
      activeTab === "sub" ? `${parent?.code ?? ""}${enteredCode}` : enteredCode;
    if (activeTab === "sub" && !form.lookupId)
      nextErrors.lookupId = "Select a lookup.";
    if (!isEditing && !enteredCode) nextErrors.code = "Code is required.";
    else if (!isEditing && !/^\d+$/.test(enteredCode))
      nextErrors.code = activeTab === "sub"
        ? "Enter the numeric suffix only, such as 01."
        : "Lookup Code must contain numbers only.";
    else if (!isEditing && code.length > 20)
      nextErrors.code = "Code cannot exceed 20 digits.";
    else if (!isEditing) {
      const existingCodes = lookups.flatMap((lookup) => [
        { type: "lookup", id: lookup.id, code: lookup.code },
        ...lookup.subLookups.map((sub) => ({
          type: "sub",
          id: sub.id,
          code: sub.code,
        })),
      ]);
      const duplicate = existingCodes.some(
        (record) =>
          record.code.toLowerCase() === code.toLowerCase() &&
          !(record.type === editing?.type && String(record.id) === String(editing?.id)),
      );
      if (duplicate) nextErrors.code = "This code is already in use.";
    }
    if (!form.name.trim()) nextErrors.name = "Name is required.";
    else if (form.name.trim().length < 2)
      nextErrors.name = "Name must contain at least 2 characters.";
    else if (form.name.trim().length > 120)
      nextErrors.name = "Name cannot exceed 120 characters.";
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting || !validateForm()) return;

    const parent =
      activeTab === "sub"
        ? lookups.find((lookup) => String(lookup.id) === form.lookupId)
        : null;
    const values = {
      code:
        activeTab === "sub"
          ? `${parent?.code ?? ""}${form.code.trim().toUpperCase()}`
          : form.code.trim().toUpperCase(),
      name: form.name.trim(),
      status: form.status,
      description: form.description.trim(),
    };

    const nextId = Date.now();

    setIsSubmitting(true);
    try {
      if (activeTab === "lookup" && !editing) {
        const result = await createLookupType({
          code: values.code,
          name: values.name,
          status: values.status.toUpperCase(),
          description: values.description,
          // isFixed: false,
          // permissions: ["VIEW", "CREATE", "EDIT", "DELETE"],
        });
        const createdLookup = result?.data ?? result;
        setLookups((current) => [
          {
            id: createdLookup?.id ?? createdLookup?.lookupId ?? nextId,
            ...values,
            status: values.status,
            subLookups: [],
          },
          ...current,
        ]);
        resetForm();
        setSearch("");
        setSearchBy("all");
        setStatusFilter("All");
        setPage(1);
        setToast("Lookup created successfully.");
        try {
          const lookupTypes = await getLookupTypes();
          loadedOptionCodes.current.clear();
          setLookups((current) => {
            const refreshedCodes = new Set(lookupTypes.map((lookup) => lookup.code));
            return [
              ...lookupTypes,
              ...current.filter((lookup) => !refreshedCodes.has(lookup.code)),
            ];
          });
          setExpanded([]);
        } catch {
          setToast("Lookup created, but the list could not be refreshed.");
        }
        return;
      }

      if (activeTab === "sub" && !editing) {
        if (!parent?.code) throw new Error("Select a valid lookup.");

        const result = await createLookupSubType(parent.code, {
          code: values.code,
          name: values.name,
          status: values.status.toUpperCase(),
          description: values.description,
        });

        const createdSubLookupResult = result?.data ?? result;
        const createdSubLookup = {
          id:
            createdSubLookupResult?.id
            ?? createdSubLookupResult?.subLookupId
            ?? nextId,
          ...values,
          status: values.status,
        };
        setLookups((current) =>
          current.map((lookup) =>
            lookup.code === parent.code
              ? {
                  ...lookup,
                  subLookups: [...lookup.subLookups, createdSubLookup],
                }
              : lookup,
          ),
        );
        setExpanded((current) =>
          current.includes(parent.id) ? current : [...current, parent.id],
        );
        resetForm();
        setSearch("");
        setSearchBy("all");
        setStatusFilter("All");
        setPage(1);

        try {
          const subLookups = await getLookupOptions(parent.code);
          loadedOptionCodes.current.add(parent.code);
          setLookups((current) =>
            current.map((lookup) =>
              lookup.code === parent.code
                ? {
                    ...lookup,
                    subLookups: subLookups.some((sub) => sub.code === values.code)
                      ? subLookups
                      : [...subLookups, createdSubLookup],
                  }
                : lookup,
            ),
          );
          setToast("Sub lookup created successfully.");
        } catch {
          setToast("Sub lookup created, but the list could not be refreshed.");
        }
        return;
      }

      if (activeTab === "lookup") {
        if (editing?.type === "lookup") {
          await updateLookupType(editing.id, {
            name: values.name,
            status: values.status,
            description: values.description,
          });
          setLookups((current) =>
            current.map((lookup) =>
              lookup.id === editing.id ? { ...lookup, ...values } : lookup,
            ),
          );
          setToast("Lookup updated successfully.");
        } else {
          setLookups((current) => [
            ...current,
            { id: nextId, ...values, subLookups: [] },
          ]);
          setToast("Lookup created successfully.");
        }
      } else if (editing?.type === "sub") {
        await updateLookupSubType(editing.id, {
          name: values.name,
          description: values.description,
          display_order: editing.displayOrder,
          status: values.status,
        });
        setLookups((current) =>
          current.map((lookup) =>
            lookup.id === editing.parentId
              ? {
                  ...lookup,
                  subLookups: lookup.subLookups.map((sub) =>
                    sub.id === editing.id ? { ...sub, ...values } : sub,
                  ),
                }
              : lookup,
          ),
        );
        setToast("Sub lookup updated successfully.");
      } else {
        const parentId = Number(form.lookupId);
        setLookups((current) =>
          current.map((lookup) =>
            lookup.id === parentId
              ? {
                  ...lookup,
                  subLookups: [...lookup.subLookups, { id: nextId, ...values }],
                }
              : lookup,
          ),
        );
        setExpanded((current) =>
          current.includes(parentId) ? current : [...current, parentId],
        );
        setToast("Sub lookup created successfully.");
      }

      resetForm();
      setPage(1);
    } catch (error) {
      setToast(error.message || "Unable to create the lookup.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function toggleLookupStatus(lookup) {
    if (!ensurePermission("lookup.update")) return;
    const nextStatus = lookup.status === "Active" ? "Inactive" : "Active";
    setLookups((current) =>
      current.map((item) =>
        item.id === lookup.id ? { ...item, status: nextStatus } : item,
      ),
    );
    try {
      await setLookupTypeActive(lookup, nextStatus === "Active");
      setToast(`${lookup.name} marked ${nextStatus.toLowerCase()}.`);
    } catch (error) {
      setLookups((current) =>
        current.map((item) =>
          item.id === lookup.id ? { ...item, status: lookup.status } : item,
        ),
      );
      setToast(
        error.message || `Unable to ${nextStatus.toLowerCase()} lookup.`,
      );
    }
  }

  async function toggleSubStatus(parentId, subLookup) {
    if (!ensurePermission("lookup.update")) return;
    const nextStatus = subLookup.status === "Active" ? "Inactive" : "Active";
    setLookups((current) =>
      current.map((lookup) =>
        lookup.id === parentId
          ? {
              ...lookup,
              subLookups: lookup.subLookups.map((sub) =>
                sub.id === subLookup.id ? { ...sub, status: nextStatus } : sub,
              ),
            }
          : lookup,
      ),
    );
    try {
      await setLookupSubTypeActive(subLookup.id, nextStatus === "Active");
      setToast(`${subLookup.name} marked ${nextStatus.toLowerCase()}.`);
    } catch (error) {
      setLookups((current) =>
        current.map((lookup) =>
          lookup.id === parentId
            ? {
                ...lookup,
                subLookups: lookup.subLookups.map((sub) =>
                  sub.id === subLookup.id
                    ? { ...sub, status: subLookup.status }
                    : sub,
                ),
              }
            : lookup,
        ),
      );
      setToast(
        error.message || `Unable to ${nextStatus.toLowerCase()} sub lookup.`,
      );
    }
  }

  async function deleteLookup(lookup) {
    if (!ensurePermission("lookup.delete")) return;
    if (!(await confirmAction({
      title: 'Delete lookup',
      message: `Delete "${lookup.name}" and its ${lookup.subLookups.length} sub lookup(s)?`,
      confirmLabel: 'Delete',
      tone: 'danger',
    }))) return;
    try {
      await deleteLookupType(lookup.id);
    } catch (error) {
      setToast(error.message || "Unable to delete the lookup.");
      return;
    }
    setLookups((current) => current.filter((item) => item.id !== lookup.id));
    setExpanded((current) => current.filter((id) => id !== lookup.id));
    setToast("Lookup deleted.");
  }

  async function deleteSubLookup(parent, subLookup) {
    if (!ensurePermission("lookup.delete")) return;
    if (!(await confirmAction({
      title: 'Delete sub lookup',
      message: `Delete sub lookup "${subLookup.name}"?`,
      confirmLabel: 'Delete',
      tone: 'danger',
    }))) return;
    try {
      await deleteLookupSubType(subLookup.id);
    } catch (error) {
      setToast(error.message || "Unable to delete the sub lookup.");
      return;
    }
    setLookups((current) =>
      current.map((lookup) =>
        lookup.id === parent.id
          ? {
              ...lookup,
              subLookups: lookup.subLookups.filter(
                (sub) => sub.id !== subLookup.id,
              ),
            }
          : lookup,
      ),
    );
    setToast("Sub lookup deleted.");
  }

  async function toggleExpanded(lookup) {
    const isExpanded = expanded.includes(lookup.id);
    setExpanded((current) =>
      isExpanded
        ? current.filter((item) => item !== lookup.id)
        : [...current, lookup.id],
    );
    if (isExpanded) return;
    await loadLookupOptions(lookup);
  }

  async function loadLookupOptions(lookup) {
    if (loadedOptionCodes.current.has(lookup.code)) return;
    let request = optionRequests.current.get(lookup.code);
    if (!request) {
      setOptionsLoading((current) => ({ ...current, [lookup.code]: true }));
      setOptionsErrors((current) => ({ ...current, [lookup.code]: "" }));
      request = getLookupOptions(lookup.code);
      optionRequests.current.set(lookup.code, request);
    }

    try {
      const subLookups = await request;
      loadedOptionCodes.current.add(lookup.code);
      setLookups((current) =>
        current.map((item) =>
          item.code === lookup.code ? { ...item, subLookups } : item,
        ),
      );
    } catch (error) {
      setOptionsErrors((current) => ({
        ...current,
        [lookup.code]: error.message || "Unable to load sub-lookups.",
      }));
    } finally {
      optionRequests.current.delete(lookup.code);
      setOptionsLoading((current) => ({ ...current, [lookup.code]: false }));
    }
  }

  function updateField(field, value) {
    const nextValue = field === "code" ? value.toUpperCase() : value;
    setForm((current) => ({
      ...current,
      [field]: nextValue,
    }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: "" }));
  }

  const isEditing = editing !== null;
  const isSubTab = activeTab === "sub";
  const selectedLookup = isSubTab
    ? lookups.find((lookup) => String(lookup.id) === form.lookupId)
    : null;

  return (
    <AppShell title="Lookup Management">
      <main className="lookup-page">
        <header className="lookup-heading">
          <div>
            <h1>Lookup Management</h1>
            <p className="lookup-subtitle">Create and manage lookup types and their values.</p>
          </div>
          <div className="lookup-summary">
            <Layers3 size={17} />
            <span>
              <strong>{lookups.length}</strong> lookups
            </span>
          </div>
        </header>

        <section className="lookup-card" id="lookup-form">
          <div className="lookup-card-heading">
            <div>
              <h2>
                {isEditing
                  ? `Edit ${isSubTab ? "sub lookup" : "lookup"}`
                  : `Create ${isSubTab ? "a sub lookup" : "a lookup"}`}
              </h2>
              <p>
                Add a lookup master or define a sub lookup under an existing
                master.
              </p>
            </div>
          </div>
          <div className="lookup-tabs" role="tablist" aria-label="Lookup type">
            <button
              type="button"
              role="tab"
              aria-selected={!isSubTab}
              className={!isSubTab ? "selected" : ""}
              onClick={() => switchTab("lookup")}
            >
              Lookup
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isSubTab}
              className={isSubTab ? "selected" : ""}
              onClick={() => switchTab("sub")}
            >
              Sub lookup
            </button>
          </div>

          <form className="lookup-form" onSubmit={handleSubmit} noValidate>
            {isSubTab && (
              <div className="lookup-field">
                <label htmlFor="lookup-parent">
                  Select Lookup <span className="lookup-required" aria-hidden="true">*</span>
                </label>
                <select
                  id="lookup-parent"
                  required
                  value={form.lookupId}
                  onChange={(event) => {
                    const lookupId = event.target.value;
                    updateField("lookupId", lookupId);
                    const parent = lookups.find(
                      (lookup) => String(lookup.id) === lookupId,
                    );
                    if (parent) void loadLookupOptions(parent);
                  }}
                  aria-invalid={Boolean(errors.lookupId)}
                >
                  <option value="">Select a lookup</option>
                  {lookups.map((lookup) => (
                    <option key={lookup.id} value={lookup.id}>
                      {lookup.code} — {lookup.name}
                    </option>
                  ))}
                </select>
                {errors.lookupId && (
                  <span className="lookup-error">{errors.lookupId}</span>
                )}
              </div>
            )}
            <div className="lookup-field">
              <label htmlFor="lookup-code">
                {isSubTab ? "Sub Lookup Code" : "Lookup Code"}
                <span className="lookup-required" aria-hidden="true">*</span>
              </label>
              {isSubTab ? (
                <div className="lookup-code-composer">
                  <span className="lookup-code-prefix">
                    {selectedLookup?.code || "Lookup code"}
                  </span>
                  <input
                    id="lookup-code"
                    value={form.code}
                    required
                    maxLength={Math.max(0, 20 - (selectedLookup?.code?.length ?? 0))}
                    onChange={(event) =>
                      updateField("code", event.target.value)
                    }
                    placeholder="01"
                    autoComplete="off"
                    inputMode="numeric"
                    readOnly={isEditing}
                    aria-invalid={Boolean(errors.code)}
                    aria-describedby={errors.code ? "lookup-code-error" : undefined}
                    aria-label="Sub Lookup code suffix"
                  />
                </div>
              ) : (
                <input
                  id="lookup-code"
                  value={form.code}
                  onChange={(event) => updateField("code", event.target.value)}
                  required
                  placeholder="e.g. 10027"
                  autoComplete="off"
                  maxLength={20}
                  inputMode="numeric"
                  pattern="[0-9]{1,20}"
                  readOnly={isEditing}
                  aria-invalid={Boolean(errors.code)}
                  aria-describedby={errors.code ? "lookup-code-error" : undefined}
                />
              )}
              {errors.code && (
                <span className="lookup-error" id="lookup-code-error" role="alert">{errors.code}</span>
              )}
              <span className="lookup-hint">
                {isEditing
                  ? "Code cannot be changed after creation."
                  : isSubTab
                    ? "Enter only the numeric suffix, for example 01."
                    : "Codes are unique and should be integers."}
              </span>
            </div>
            <div className="lookup-field">
              <label htmlFor="lookup-name">
                {isSubTab ? "Sub Lookup Name" : "Lookup Name"}
                <span className="lookup-required" aria-hidden="true">*</span>
              </label>
              <input
                id="lookup-name"
                value={form.name}
                onChange={(event) => updateField("name", event.target.value)}
                placeholder="Enter a display name"
                required
                minLength={2}
                maxLength={120}
                aria-describedby={errors.name ? "lookup-name-error" : undefined}
                aria-invalid={Boolean(errors.name)}
              />
              {errors.name && (
                <span className="lookup-error" id="lookup-name-error" role="alert">{errors.name}</span>
              )}
            </div>
            <div className="lookup-field lookup-description">
              <label htmlFor="lookup-description">
                {isSubTab ? "Sub Lookup Description" : "Lookup Description"}
              </label>
              <textarea
                id="lookup-description"
                rows="2"
                value={form.description}
                maxLength={250}
                onChange={(event) =>
                  updateField("description", event.target.value)
                }
                placeholder="Add a brief description (optional)"
              />
            </div>
            <div className="lookup-field">
              <label htmlFor="lookup-status">
                {isSubTab ? "Sub Lookup Status" : "Lookup Status"}
                <span className="lookup-required" aria-hidden="true">*</span>
              </label>
              <select
                id="lookup-status"
                required
                value={form.status}
                onChange={(event) => updateField("status", event.target.value)}
              >
                <option>Active</option>
                <option>Inactive</option>
              </select>
            </div>
            <div className="lookup-form-actions">
              {isEditing && (
                <button
                  type="button"
                  className="lookup-button secondary"
                  onClick={resetForm}
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                className="lookup-button primary"
                disabled={isSubmitting}
              >
                {/* <Plus size={16} /> */}
                {isSubmitting
                  ? "Creating..."
                  : isEditing
                    ? "Update"
                    : isSubTab
                      ? "Add sub lookup"
                      : "Create lookup"}
              </button>
            </div>
          </form>
        </section>

        <section className="lookup-list-section">
          <div className="lookup-list-heading">
            <div>
              <h2>Lookup list</h2>
              <p>Browse and manage lookup masters and their values.</p>
            </div>
            <span className="lookup-count">
              {isLoading
                ? "Loading"
                : `${filteredLookups.length} ${filteredLookups.length === 1 ? "record" : "records"}`}
            </span>
          </div>

          <div className="lookup-toolbar">
            <label className="lookup-search-by" htmlFor="lookup-search-by">
              Search By
              <select
                id="lookup-search-by"
                value={searchBy}
                onChange={(event) => {
                  setSearchBy(event.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Fields</option>
                <option value="code">Lookup Code</option>
                <option value="name">Lookup Name</option>
                <option value="description">Lookup Description</option>
              </select>
            </label>
            <label className="lookup-search" htmlFor="lookup-search">
              <Search size={17} />
              <input
                id="lookup-search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search code, name, or description"
              />
            </label>
            <label className="lookup-status-filter" htmlFor="lookup-filter">
              Status
              <select
                id="lookup-filter"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option>All</option>
                <option>Active</option>
                <option>Inactive</option>
              </select>
            </label>
          </div>

          <div className="lookup-table-wrap">
            <table className="lookup-table">
              <thead>
                <tr>
                  <th className="expand-column">
                    <span className="sr-only">Expand</span>
                  </th>
                  <th>Code</th>
                  <th>Name</th>
                  <th>Description</th>
                  <th>Status</th>
                  <th className="actions-column">Actions</th>
                </tr>
              </thead>
              <tbody>
                {isLoading && (
                  <tr>
                    <td className="lookup-empty" colSpan="6">
                      <strong>Loading lookup types...</strong>
                    </td>
                  </tr>
                )}
                {!isLoading && loadError && (
                  <tr>
                    <td className="lookup-empty" colSpan="6">
                      <strong>Unable to load lookups</strong>
                      <span>{loadError}</span>
                      <button
                        type="button"
                        onClick={() => setReloadKey((current) => current + 1)}
                      >
                        Retry
                      </button>
                    </td>
                  </tr>
                )}
                {!isLoading &&
                  !loadError &&
                  visibleLookups.map((lookup, index) => {
                    const isExpanded = expanded.includes(lookup.id);
                    return (
                      <LookupRow
                        key={lookup.id}
                        lookup={lookup}
                        rowNumber={startIndex + index + 1}
                        isExpanded={isExpanded}
                        onExpand={() => toggleExpanded(lookup)}
                        optionsLoading={Boolean(optionsLoading[lookup.code])}
                        optionsError={optionsErrors[lookup.code]}
                        onRetryOptions={() => void loadLookupOptions(lookup)}
                        onEdit={() => startEditLookup(lookup)}
                        onAddSub={() => startAddSubLookup(lookup)}
                        onDelete={() => deleteLookup(lookup)}
                        onToggle={() => toggleLookupStatus(lookup)}
                        onEditSub={startEditSubLookup}
                        onDeleteSub={deleteSubLookup}
                        onToggleSub={toggleSubStatus}
                      />
                    );
                  })}
                {!isLoading && !loadError && visibleLookups.length === 0 && (
                  <tr>
                    <td className="lookup-empty" colSpan="6">
                      <div className="lookup-empty-icon">
                        <Search size={20} />
                      </div>
                      <strong>
                        {search.trim() || statusFilter !== "All"
                          ? "No Records Found"
                          : lookups.length
                            ? "No matching lookups"
                            : "No lookups yet"}
                      </strong>
                      <span>
                        {search.trim() || statusFilter !== "All"
                          ? "No lookups match the selected search and status filters."
                          : "Create your first lookup using the form above."}
                      </span>
                      {(search.trim() || statusFilter !== "All") && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearch("");
                            setSearchBy("all");
                            setStatusFilter("All");
                            setPage(1);
                          }}
                        >
                          Clear filters
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <footer className="lookup-pagination">
            <span>
              Showing {filteredLookups.length ? startIndex + 1 : 0}–
              {Math.min(startIndex + PAGE_SIZE, filteredLookups.length)} of{" "}
              {filteredLookups.length}
            </span>
            <div>
              <button
                type="button"
                aria-label="Previous page"
                disabled={currentPage === 1}
                onClick={() => setPage(currentPage - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              {getPageNumbers(currentPage, totalPages).map((pageNumber) => (
                <button
                  type="button"
                  key={pageNumber}
                  aria-current={pageNumber === currentPage ? "page" : undefined}
                  className={pageNumber === currentPage ? "current" : ""}
                  onClick={() => setPage(pageNumber)}
                >
                  {pageNumber}
                </button>
              ))}
              <button
                type="button"
                aria-label="Next page"
                disabled={currentPage === totalPages}
                onClick={() => setPage(currentPage + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </footer>
        </section>
      </main>
      {toast && (
        <div className="lookup-toast" role="status">
          <span>{toast}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setToast("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </AppShell>
  );
}

function LookupRow({
  lookup,
  rowNumber,
  isExpanded,
  onExpand,
  onEdit,
  onAddSub,
  onDelete,
  onToggle,
  onEditSub,
  onDeleteSub,
  onToggleSub,
  optionsLoading,
  optionsError,
  onRetryOptions,
}) {
  return (
    <>
      <tr className="lookup-row">
        <td>
          <button
            type="button"
            className="lookup-expand"
            aria-label={`${isExpanded ? "Collapse" : "Expand"} ${lookup.name}`}
            aria-expanded={isExpanded}
            onClick={onExpand}
          >
            {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </td>
        <td>
          <span className="lookup-code">{lookup.code}</span>
        </td>
        <td>
          <span className="lookup-name">{lookup.name}</span>
          <span className="lookup-row-number">#{rowNumber}</span>
        </td>
        <td className="lookup-description-cell">{lookup.description || "—"}</td>
        <td>
          <StatusBadge status={lookup.status} />
        </td>
        <td className="lookup-actions-cell">
          <div className="lookup-row-actions">
            <button
              type="button"
              className={`lookup-toggle ${lookup.status === "Active" ? "on" : ""}`}
              role="switch"
              aria-checked={lookup.status === "Active"}
              aria-label={`Mark ${lookup.name} ${lookup.status === "Active" ? "inactive" : "active"}`}
              onClick={onToggle}
            >
              <span />
            </button>
            <button
              type="button"
              className="lookup-icon-action with-label"
              aria-label={`Edit ${lookup.name}`}
              onClick={onEdit}
            >
              <Pencil size={13} />
              <span>Edit</span>
            </button>
            <button
              type="button"
              className="lookup-icon-action add with-label"
              aria-label={`Add sub lookup to ${lookup.name}`}
              onClick={onAddSub}
            >
              <Plus size={15} />
              <span>Sub</span>
            </button>
            <button
              type="button"
              className="lookup-icon-action danger with-label"
              aria-label={`Delete ${lookup.name}`}
              title={`Delete ${lookup.name}`}
              onClick={onDelete}
            >
              <Trash2 size={13} />
              <span>Delete</span>
            </button>
          </div>
        </td>
      </tr>
      {isExpanded && (
        <tr className="lookup-expanded-row">
          <td colSpan="6">
            <div className="lookup-sub-panel">
              <div className="lookup-sub-heading">
                <div>
                  <strong>Sub lookups</strong>
                </div>
                <button type="button" onClick={onAddSub}>
                  <Plus size={14} /> Add sub lookup
                </button>
              </div>
              {optionsLoading ? (
                <p className="lookup-sub-empty">Loading sub-lookups...</p>
              ) : optionsError ? (
                <p className="lookup-sub-empty" role="alert">
                  {optionsError}{" "}
                  <button type="button" onClick={onRetryOptions}>
                    Retry
                  </button>
                </p>
              ) : lookup.subLookups.length === 0 ? (
                <p className="lookup-sub-empty">
                  No sub lookups have been added to this master yet.
                </p>
              ) : (
                <div className="lookup-sub-list">
                  {lookup.subLookups.map((subLookup) => (
                    <div className="lookup-sub-row" key={subLookup.id}>
                      <span className="lookup-sub-code">{subLookup.code}</span>
                      <span className="lookup-sub-identity">
                        <span className="lookup-sub-name">{subLookup.name}</span>
                        <StatusBadge status={subLookup.status} />
                      </span>
                      <span className="lookup-sub-description">
                        {subLookup.description || "—"}
                      </span>
                      <div className="lookup-row-actions">
                        <button
                          type="button"
                          className={`lookup-toggle small ${subLookup.status === "Active" ? "on" : ""}`}
                          role="switch"
                          aria-checked={subLookup.status === "Active"}
                          aria-label={`Mark ${subLookup.name} ${subLookup.status === "Active" ? "inactive" : "active"}`}
                          onClick={() => onToggleSub(lookup.id, subLookup)}
                        >
                          <span />
                        </button>
                        <button
                          type="button"
                          className="lookup-icon-action"
                          aria-label={`Edit ${subLookup.name}`}
                          title="Edit sub lookup"
                          onClick={() => onEditSub(lookup, subLookup)}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="lookup-icon-action danger"
                          aria-label={`Delete ${subLookup.name}`}
                          title="Delete sub lookup"
                          onClick={() => onDeleteSub(lookup, subLookup)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
