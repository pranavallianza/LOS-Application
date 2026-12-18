"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import "./rule.css";

import {
  ChevronLeft,
  Pencil,
  Search,
  ToggleLeft,
  ToggleRight,
  Trash2,
} from "lucide-react";
import AppShell from "../../components/AppShell";
import {
  createRule,
  deleteRuleById,
  getRuleOptions,
  getRules,
  setRuleActive,
  updateRule,
} from "../../services/Rule";
import { ensurePermission } from '../../lib/permissions';
import { confirmAction } from '../../lib/confirm';

/* Parameters, their units and choice options come from the backend (GET /api/rules/options),
   which reads the Rule Parameter, Rule Operator and Rule Decision lookups. */
const OPS = { lt: "Below", between: "Between", gt: "Above", eq: "Is" };
const OP_ALIASES = {
  lt: ["lt", "below", "less than", "less than or equal", "less than or equal to"],
  between: ["between", "range"],
  gt: ["gt", "above", "greater than", "greater than or equal", "greater than or equal to"],
  eq: ["eq", "is", "equal", "equals", "equal to"],
};
const DECISIONS = {
  Allow: "Application passes this check.",
  Override: "Application continues, with extra rate added.",
  Reject: "Application is declined.",
  Refer: "Application is sent for manual review.",
};

const todayInputDate = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};
/* ---------- Helpers ---------- */
const normalizeOption = (value) =>
  String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const getOperatorValue = (option) => {
  const values = [normalizeOption(option.code), normalizeOption(option.name)];
  return Object.entries(OP_ALIASES).find(([, aliases]) =>
    aliases.some((alias) => values.includes(normalizeOption(alias))),
  )?.[0];
};
const getDecisionValue = (option) => {
  const values = [normalizeOption(option.code), normalizeOption(option.name)];
  const aliases = {
    Allow: ["allow", "approve", "approved", "accept", "accepted"],
    Override: ["override"],
    Reject: ["reject", "rejected", "decline", "declined"],
    Refer: ["refer", "referforreview", "review"],
  };
  return Object.entries(aliases).find(([, names]) =>
    names.some((name) => values.includes(normalizeOption(name))),
  )?.[0];
};
const findLookupOption = (options, value) =>
  options.find((option) =>
    [option.code, option.id, option.name, option.value].some(
      (candidate) =>
        candidate !== undefined &&
        candidate !== null &&
        String(candidate).toLowerCase() === String(value ?? "").toLowerCase(),
    ),
  );
const normalizeRule = (
  rule,
  checkOptions,
  operatorOptions,
  decisionOptions,
) => {
  const rawParam = rule.param ?? rule.paramCode ?? "";
  const rawOperator = rule.op ?? rule.operator ?? "";
  const rawDecision = rule.decision ?? "";
  const checkOption = findLookupOption(checkOptions, rawParam);
  const operatorOption = findLookupOption(operatorOptions, rawOperator);
  const decisionOption = findLookupOption(decisionOptions, rawDecision);
  const status = String(rule.status ?? "").toUpperCase();
  const active =
    status === "ACTIVE"
      ? true
      : status === "INACTIVE"
        ? false
        : rule.active === undefined
          ? true
          : rule.active === true ||
            rule.active === 1 ||
            ["true", "active", "1"].includes(
              String(rule.active).toLowerCase(),
            );

  return {
    id: rule.id ?? rule.ruleId,
    param: checkOption?.name ?? String(rawParam),
    op:
      operatorOption?.value ??
      getOperatorValue({ code: rawOperator, name: rawOperator }) ??
      rawOperator,
    a: rule.a ?? rule.from ?? "",
    b: rule.b ?? rule.to ?? "",
    decision:
      decisionOption?.value ??
      getDecisionValue({ code: rawDecision, name: rawDecision }) ??
      rawDecision,
    offset: rule.offset ?? 0,
    unit: rule.unit ?? checkOption?.unit ?? "",
    effectiveDate: String(rule.effectiveDate ?? rule.effective_date ?? "").slice(
      0,
      10,
    ),
    active,
  };
};
const label = (r) => {
  const u = r.unit ?? "";
  if (r.op === "lt") return `Below ${r.a}${u}`;
  if (r.op === "gt") return `Above ${r.a}${u}`;
  if (r.op === "between") return `Between ${r.a}${u} - ${r.b}${u}`;
  return String(r.a);
};
const sentence = (r) => {
  if (r.a === "" || (r.op === "between" && r.b === ""))
    return "Fill in the values to preview your rule.";
  const when =
    r.op === "eq"
      ? `${r.param} is ${r.a}`
      : `${r.param} is ${label(r).toLowerCase()}`;
  const then =
    r.decision === "Reject"
      ? "reject the application"
      : r.decision === "Allow"
        ? "allow the application"
        : r.decision === "Refer"
          ? "refer the application for manual review"
          : `allow it and add ${r.offset === "" ? "?" : "+" + r.offset}% to the interest rate`;
  return `If ${when}, ${then}.`;
};
const EMPTY = () => ({
  param: "CIBIL Score",
  op: "lt",
  a: "",
  b: "",
  decision: "Allow",
  offset: "",
  effectiveDate: todayInputDate(),
});
const Plus = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
  >
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export default function RuleEngine() {
  const [rules, setRules] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [showForm, setShowForm] = useState(false);
  const [checkOptions, setCheckOptions] = useState([]);
  const [operatorOptions, setOperatorOptions] = useState([]);
  const [decisionOptions, setDecisionOptions] = useState([]);
  const [lookupsLoading, setLookupsLoading] = useState(true);
  const [lookupsError, setLookupsError] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submissionInProgress = useRef(false);
  const [editingRuleId, setEditingRuleId] = useState(null);
  const [statusFilter, setStatusFilter] = useState("ACTIVE");
  const [rulesLoading, setRulesLoading] = useState(true);
  const [rulesError, setRulesError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [rowActionId, setRowActionId] = useState(null);
  const [toast, setToast] = useState("");
  const [q, setQ] = useState("");
  const [fParam, setFParam] = useState("All");
  const [fDecision, setFDecision] = useState("All");

  const selectedParam = checkOptions.find((option) => option.name === form.param);
  const isChoice = Boolean(selectedParam?.choice);
  const choiceOptions = selectedParam?.options ?? [];

  useEffect(() => {
    if (lookupsLoading) return undefined;

    const controller = new AbortController();
    setRulesLoading(true);
    setRulesError("");

    getRules({ status: statusFilter, page: 0, size: 100 }, controller.signal)
      .then(({ items }) => {
        if (controller.signal.aborted) return;
        setRules(items.map((rule) =>
          normalizeRule(
            rule,
            checkOptions,
            operatorOptions,
            decisionOptions,
          ),
        ));
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setRulesError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to load rules.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setRulesLoading(false);
      });

    return () => controller.abort();
  }, [
    lookupsLoading,
    checkOptions,
    operatorOptions,
    decisionOptions,
    statusFilter,
    reloadKey,
  ]);

  useEffect(() => {
    const controller = new AbortController();
    setLookupsLoading(true);
    setLookupsError("");

    getRuleOptions(controller.signal)
      .then((ruleOptions) => {
        const checks = ruleOptions.parameters;
        // Lookup values the backend could not map to an operator or decision have no type;
        // they cannot be evaluated, so they are left out of the form.
        const operators = ruleOptions.operators
          .map((option) => ({
            ...option,
            value: option.shortCode || getOperatorValue(option),
          }))
          .filter((option) => option.value);
        const decisions = ruleOptions.decisions
          .map((option) => ({
            ...option,
            value:
              getDecisionValue(option) ||
              getDecisionValue({ code: option.type, name: option.type }),
          }))
          .filter((option) => option.value);
        if (checks.length === 0) {
          throw new Error('The "Rule Parameter" lookup has no values.');
        }
        if (operators.length === 0) {
          throw new Error('The "Rule Operator" lookup has no supported values.');
        }
        if (decisions.length === 0) {
          throw new Error('The "Rule Decision" lookup has no supported values.');
        }

        setCheckOptions(checks);
        setOperatorOptions(operators);
        setDecisionOptions(decisions);
        setForm((current) => ({
          ...current,
          param: checks.some((option) => option.name === current.param)
            ? current.param
            : checks[0]?.name ?? "",
          op: operators.some((option) => option.value === current.op)
            ? current.op
            : operators[0].value,
          decision: decisions.some((option) => option.value === current.decision)
            ? current.decision
            : decisions[0].value,
        }));
      })
      .catch((lookupError) => {
        if (!controller.signal.aborted) {
          setLookupsError(
            lookupError instanceof Error
              ? lookupError.message
              : "Unable to load rule lookup values.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLookupsLoading(false);
      });

    return () => controller.abort();
  }, []);

  const say = (m) => {
    setToast(m);
    setTimeout(() => setToast(""), 2500);
  };
  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setError("");
  };
  const changeParam = (param) => {
    const paramOption = checkOptions.find((option) => option.name === param);
    const choice = Boolean(paramOption?.choice);
    setForm({
      ...EMPTY(),
      param,
      op: choice
        ? operatorOptions.find((option) => option.value === "eq")?.value ?? "eq"
        : operatorOptions[0]?.value ?? "lt",
      decision: decisionOptions.some((option) => option.value === form.decision)
        ? form.decision
        : decisionOptions[0]?.value ?? "Allow",
      a: choice ? paramOption.options?.[0]?.name ?? "" : "",
    });
    setError("");
  };

  const resetForm = () => {
    setEditingRuleId(null);
    setForm({
      ...EMPTY(),
      param: checkOptions.find((option) => option.name === "CIBIL Score")?.name
        ?? checkOptions[0]?.name
        ?? "",
      op: operatorOptions.find((option) => option.value === "lt")?.value
        ?? operatorOptions[0]?.value
        ?? "lt",
      decision: decisionOptions.find((option) => option.value === "Allow")?.value
        ?? decisionOptions[0]?.value
        ?? "Allow",
    });
    setError("");
  };

  const openCreate = () => {
    resetForm();
    setShowForm(true);
  };

  const closeForm = () => {
    resetForm();
    setShowForm(false);
  };

  const startEdit = (rule) => {
    if (!ensurePermission('rule_engine.update')) return;
    setEditingRuleId(rule.id);
    setForm({
      param: rule.param,
      op: rule.op,
      a: String(rule.a ?? ""),
      b: String(rule.b ?? ""),
      decision: rule.decision,
      offset: String(rule.offset ?? ""),
      effectiveDate: rule.effectiveDate || todayInputDate(),
    });
    setError("");
    setShowForm(true);
  };

  const save = async () => {
    if (submissionInProgress.current) return;

    const checkOption = checkOptions.find((option) => option.name === form.param);
    if (!checkOption) {
      return setError("Select a Check value from the lookup list.");
    }
    const operatorOption = operatorOptions.find(
      (option) => option.value === form.op,
    );
    if (!operatorOption) {
      return setError("Select a valid When value is option.");
    }
    const decisionOption = decisionOptions.find(
      (option) => option.value === form.decision,
    );
    if (!decisionOption) {
      return setError("Select a valid Then option.");
    }
    if (!checkOption.code || !operatorOption.code || !decisionOption.code) {
      return setError("A lookup value is missing its API code.");
    }
    if (!form.effectiveDate)
      return setError("Select an effective date for this rule.");
    const originalRule =
      editingRuleId === null
        ? null
        : rules.find((rule) => String(rule.id) === String(editingRuleId));
    if (
      form.effectiveDate < todayInputDate() &&
      originalRule?.effectiveDate !== form.effectiveDate
    )
      return setError("Effective date cannot be in the past.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.effectiveDate))
      return setError("Enter the effective date in YYYY-MM-DD format.");
    if (form.a === "" || (form.op === "between" && form.b === ""))
      return setError("Enter the value for this rule.");
    // A choice parameter (e.g. Firm Registration) takes one of its options by name.
    const aValue = isChoice ? form.a : Number(form.a);
    const bValue = form.op === "between" && !isChoice ? Number(form.b) : undefined;
    if (isChoice && !choiceOptions.some((option) => option.name === form.a))
      return setError(`Choose one of the ${form.param} options.`);
    if (!isChoice && !Number.isFinite(aValue))
      return setError(form.op === "between" ? "From must be a valid number." : "Value must be a valid number.");
    if (bValue !== undefined && !Number.isFinite(bValue))
      return setError("To must be a valid number.");
    if (bValue !== undefined && aValue >= bValue)
      return setError("'From' must be lower than 'To'.");
    if (form.decision === "Override" && form.offset === "")
      return setError("Enter the extra rate to add for Override.");
    const offsetValue = form.decision === "Override" ? Number(form.offset) : 0;
    if (!Number.isFinite(offsetValue))
      return setError("Add to rate must be a valid number.");

    const payload = {
      param: checkOption.code,
      op: operatorOption.code,
      a: aValue,
      ...(bValue !== undefined ? { b: bValue } : {}),
      decision: decisionOption.code,
      effectiveDate: form.effectiveDate,
      offset: offsetValue,
    };

    setError("");
    submissionInProgress.current = true;
    setIsSubmitting(true);
    try {
      if (editingRuleId !== null) {
        await updateRule(editingRuleId, payload);
        say("Rule updated");
      } else {
        await createRule(payload);
        say("Rule created");
      }
      resetForm();
      setShowForm(false);
      setReloadKey((current) => current + 1);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to create the rule.",
      );
    } finally {
      submissionInProgress.current = false;
      setIsSubmitting(false);
    }
  };

  const toggleRuleStatus = async (rule) => {
    setRowActionId(rule.id);
    setRulesError("");
    try {
      await setRuleActive(rule.id, !rule.active);
      say(`Rule ${rule.active ? "deactivated" : "activated"}`);
      setReloadKey((current) => current + 1);
    } catch (requestError) {
      setRulesError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to update rule status.",
      );
    } finally {
      setRowActionId(null);
    }
  };

  const deleteRule = async (rule) => {
    if (!(await confirmAction({
      title: 'Delete rule',
      message: `Delete the rule for "${rule.param}"?`,
      confirmLabel: 'Delete',
      tone: 'danger',
    }))) return;

    setRowActionId(rule.id);
    setRulesError("");
    try {
      await deleteRuleById(rule.id);
      if (String(editingRuleId) === String(rule.id)) resetForm();
      say("Rule deleted");
      setReloadKey((current) => current + 1);
    } catch (requestError) {
      setRulesError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to delete the rule.",
      );
    } finally {
      setRowActionId(null);
    }
  };
  const visible = useMemo(
    () =>
      rules.filter(
        (r) =>
          (fParam === "All" || r.param === fParam) &&
          (fDecision === "All" || r.decision === fDecision) &&
          `${r.param} ${label(r)} ${r.decision}`
            .toLowerCase()
            .includes(q.trim().toLowerCase()),
      ),
    [rules, q, fParam, fDecision],
  );
  return (
    <AppShell>
      <div className="rl-page">
        {showForm ? (
          <header className="rl-form-head">
            <div>
              <p className="rl-eyebrow">Rule configuration</p>
              <h1>{editingRuleId === null ? "Create a rule" : "Edit rule"}</h1>
              <p>Define what to check, when it applies, and the resulting decision.</p>
            </div>
            <button
              className="rl-back"
              type="button"
              onClick={closeForm}
              disabled={isSubmitting}
              aria-label="Back to rules"
              title="Back to rules"
            >
              <ChevronLeft size={15} />
            </button>
          </header>
        ) : (
          <>
            <header className="rl-head">
              <div>
                <h1>Rule Engine</h1>
                <p>Manage decision rules used to evaluate applications.</p>
              </div>
              <span className="rl-badge big">{rules.length} rules</span>
            </header>
            <div className="rl-toolbar">
              <div className="rl-search-group">
                <label className="rl-search-label" htmlFor="rule-search">Search rules</label>
                <div className="rl-search">
                  <Search size={15} aria-hidden="true" />
                  <input
                    id="rule-search"
                    type="search"
                    value={q}
                    onChange={(event) => setQ(event.target.value)}
                    placeholder="Check, value or decision"
                  />
                </div>
              </div>
              <label className="inline">
                Check
                <select value={fParam} onChange={(event) => setFParam(event.target.value)}>
                  <option>All</option>
                  {checkOptions.map((option) => (
                    <option key={option.id} value={option.name}>{option.name}</option>
                  ))}
                </select>
              </label>
              <label className="inline">
                Decision
                <select value={fDecision} onChange={(event) => setFDecision(event.target.value)}>
                  <option>All</option>
                  {decisionOptions.map((option) => (
                    <option key={option.id} value={option.value}>{option.name}</option>
                  ))}
                </select>
              </label>
              <label className="inline">
                Status
                <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="ALL">All</option>
                </select>
              </label>
              <button className="rl-create" type="button" onClick={openCreate}>
                <Plus />
                Create a rule
              </button>
            </div>
          </>
        )}

        {showForm && <section className="rl-card rl-form-card" id="rule-form-section">
          <h2>Rule details</h2>
          <p className="rl-sub">
            Pick what to check, set the range and effective date, then choose what happens.
          </p>
          <form
              className="rl-create-form"
              onSubmit={(event) => {
                event.preventDefault();
                save();
              }}
              noValidate
            >
              <div className="rl-grid">
                <label className="span2">
                  <span>Check <i>*</i></span>
                  <select
                    value={form.param}
                    onChange={(e) => changeParam(e.target.value)}
                    disabled={lookupsLoading || checkOptions.length === 0}
                  >
                    {checkOptions.map((option) => (
                      <option key={option.id} value={option.name}>
                        {option.name}
                      </option>
                    ))}
                  </select>
                </label>
                {lookupsLoading && (
                  <p className="rl-sub" role="status">
                    Loading rule lookup values...
                  </p>
                )}
                {lookupsError && (
                  <p className="rl-error" role="alert">
                    {lookupsError}
                  </p>
                )}
                {!lookupsLoading && !lookupsError && checkOptions.length === 0 && (
                  <p className="rl-error" role="alert">
                    No Check lookup values are available.
                  </p>
                )}
                {!isChoice && (
                  <label>
                    <span>When value is <i>*</i></span>
                    <select
                      value={form.op}
                      onChange={(e) => set("op", e.target.value)}
                    >
                      {operatorOptions.map((option) => (
                        <option key={option.id} value={option.value}>
                          {option.name || OPS[option.value]}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  <span>
                    {isChoice
                      ? "Result"
                      : form.op === "between"
                        ? "From"
                        : "Value"}{" "}
                    <i>*</i>
                  </span>
                  {isChoice ? (
                    <select
                      value={form.a}
                      onChange={(e) => set("a", e.target.value)}
                    >
                      {choiceOptions.map((option) => (
                        <option key={option.id ?? option.code} value={option.name}>
                          {option.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="number"
                      placeholder={`${form.op === "between" ? "Minimum" : "Enter"} ${form.param}${selectedParam?.unit ? ` (${selectedParam.unit})` : ""}`}
                      value={form.a}
                      onChange={(e) => set("a", e.target.value)}
                    />
                  )}
                </label>
                {form.op === "between" && !isChoice && (
                  <label>
                    <span>To <i>*</i></span>
                    <input
                      type="number"
                      placeholder="e.g. 500"
                      value={form.b}
                      onChange={(e) => set("b", e.target.value)}
                    />
                  </label>
                )}
                <label>
                  <span>Effective date <i>*</i></span>
                  <input
                    type="date"
                    value={form.effectiveDate}
                    min={todayInputDate()}
                    required
                    aria-invalid={Boolean(
                      error &&
                        (!form.effectiveDate ||
                          form.effectiveDate < todayInputDate()),
                    )}
                    onChange={(e) => set("effectiveDate", e.target.value)}
                  />
                </label>
                <label>
                  <span>Then <i>*</i></span>
                  <select
                    value={form.decision}
                    onChange={(e) => set("decision", e.target.value)}
                    disabled={lookupsLoading || decisionOptions.length === 0}
                  >
                    {decisionOptions.map((option) => (
                      <option key={option.id} value={option.value}>
                        {option.name}
                      </option>
                    ))}
                  </select>
                  <small>{DECISIONS[form.decision]}</small>
                </label>
                {form.decision === "Override" && (
                  <label>
                    <span>Add to rate (%) <i>*</i></span>
                    <input
                      type="number"
                      step="0.5"
                      placeholder="e.g. 2"
                      value={form.offset}
                      onChange={(e) => set("offset", e.target.value)}
                    />
                    <small>Added to the base interest rate.</small>
                  </label>
                )}
              </div>
              <p className="rl-preview">
                <b>Preview</b>
                {sentence({ ...form, unit: selectedParam?.unit ?? "" })}
              </p>
              {error && (
                <p className="rl-error" role="alert">
                  {error}
                </p>
              )}
              <div className="rl-actions">
                <button
                  className="btn ghost"
                  type="button"
                  disabled={isSubmitting}
                  onClick={closeForm}
                >
                  Cancel
                </button>
                <button
                  className="btn primary"
                  type="submit"
                  disabled={
                    isSubmitting ||
                    lookupsLoading ||
                    checkOptions.length === 0 ||
                    operatorOptions.length === 0 ||
                    decisionOptions.length === 0
                  }
                  aria-busy={isSubmitting}
                >
                  <Plus />
                  {isSubmitting
                    ? editingRuleId === null
                      ? "Creating..."
                      : "Updating..."
                    : editingRuleId === null
                      ? "Create rule"
                      : "Update rule"}
                </button>
              </div>
            </form>
        </section>}

        {!showForm && <section className="rl-card flush" aria-labelledby="rule-list-title">
          <div className="rl-results-meta">
            <div>
              <h2 id="rule-list-title">Rule list</h2>
              <p>{rulesLoading ? "Loading rules..." : `${visible.length} rules shown / ${rules.length} total`}</p>
            </div>
            <span>Search and filters apply to the loaded rules.</span>
          </div>
          {rulesError && (
            <p className="rl-error rl-list-error" role="alert">
              {rulesError}{" "}
              <button
                className="rl-list-retry"
                type="button"
                onClick={() => setReloadKey((current) => current + 1)}
              >
                Retry
              </button>
            </p>
          )}
          <div className="rl-scroll">
            <table className="rl-table">
              <thead>
                <tr>
                  <th scope="col">Sr. No.</th>
                  <th scope="col">Check</th>
                  <th scope="col">Rule</th>
                  <th scope="col">Decision</th>
                  <th scope="col">Rate offset</th>
                  <th scope="col">Effective date</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rulesLoading ? (
                  <tr>
                    <td colSpan="8" className="empty" role="status">
                      Loading rules...
                    </td>
                  </tr>
                ) : visible.map((r, index) => (
                  <tr key={r.id}>
                    <td data-label="Sr. No.">{index + 1}</td>
                    <td className="strong" data-label="Check">{r.param}</td>
                    <td data-label="Rule">{label(r)}</td>
                    <td data-label="Decision">{r.decision}</td>
                    <td data-label="Rate offset">{r.decision === "Override" ? `+${r.offset}%` : "-"}</td>
                    <td data-label="Effective date">{r.effectiveDate || "—"}</td>
                    <td data-label="Status">
                      <span className={`rl-status-pill ${r.active ? "active" : "inactive"}`}>
                        {r.active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="rl-action-cell" data-label="Actions">
                      <div className="rl-row-actions">
                        <button
                          className="rl-edit"
                          type="button"
                          aria-label={`Edit ${r.param} rule`}
                          title="Edit rule"
                          disabled={
                            rowActionId === r.id ||
                            r.id === undefined ||
                            r.id === null
                          }
                          onClick={() => startEdit(r)}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          className="rl-status"
                          aria-label={`${r.active ? "Deactivate" : "Activate"} ${r.param} rule`}
                          title={r.active ? "Deactivate rule" : "Activate rule"}
                          type="button"
                          disabled={
                            rowActionId === r.id ||
                            r.id === undefined ||
                            r.id === null
                          }
                          onClick={() => toggleRuleStatus(r)}
                        >
                          {r.active ? <ToggleRight size={18} /> : <ToggleLeft size={18} />}
                        </button>
                        <button
                          className="rl-remove"
                          type="button"
                          aria-label={`Delete ${r.param} rule`}
                          title="Delete rule"
                          disabled={
                            rowActionId === r.id ||
                            r.id === undefined ||
                            r.id === null
                          }
                          onClick={() => deleteRule(r)}
                          data-no-confirm=""
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!rulesLoading && visible.length === 0 && (
                  <tr>
                    <td colSpan="8" className="empty">
                      {rulesError
                        ? "Rules could not be loaded."
                        : "No rules match. Clear the search or create a new rule."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="rl-results-footer">
            Showing {visible.length} {visible.length === 1 ? "rule" : "rules"}
          </div>
        </section>}

        {toast && (
          <div className="rl-toast" role="status">
            {toast}
          </div>
        )}
      </div>
    </AppShell>
  );
}
