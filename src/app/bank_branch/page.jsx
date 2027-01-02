"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Check, RotateCcw, Save } from "lucide-react";
import Link from "next/link";
import AppShell from "../../components/AppShell";
import LeadDatePicker from "../../components/LeadDatePicker";
import {
  createBankBranch,
  getBankBranches,
  updateBankBranch,
} from "../../services/bank_branch";
import { getLoggedInBankName } from "../../services/bankProfile";
import {
  getBankBranchLocalDate,
  normalizeBankBranchValue,
  validateBankBranchForm,
} from "../../utils/bankBranchValidation";

const initialForm = {
  bankName: "",
  branchCode: "",
  branchName: "",
  rbiLicenseNo: "",
  registrationNo: "",
  incorporationDate: "",
  workingFrom: "",
  workingTo: "",
  address: "",
  address1: "",
  address2: "",
  city: "",
  state: "",
  country: "",
  pinCode: "",
  primaryContactNumber: "",
  secondaryContactNumber: "",
  emailId: "",
};

function Field({
  label,
  name,
  form,
  errors,
  onChange,
  required = false,
  type = "text",
  maxLength,
  inputMode,
  readOnly = false,
  placeholder,
  hint,
  onBlur,
  disabled = false,
}) {
  const errorId = `branch-${name}-error`;
  const hintId = `branch-${name}-hint`;
  const describedBy = [
    hint ? hintId : null,
    errorId,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <label className="bank-branch-field" htmlFor={`branch-${name}`}>
      <span>
        {label}
        {required && <em aria-hidden="true"> *</em>}
      </span>
      <input
        id={`branch-${name}`}
        name={name}
        type={type}
        value={form[name] ?? ""}
        onChange={onChange}
        onBlur={onBlur}
        required={required}
        maxLength={maxLength}
        max={name === "incorporationDate" ? getBankBranchLocalDate() : undefined}
        inputMode={inputMode}
        readOnly={readOnly}
        placeholder={placeholder}
        disabled={disabled}
        aria-invalid={Boolean(errors[name])}
        aria-describedby={describedBy}
      />
      {hint && (
        <small id={hintId} className="bank-branch-field-hint">
          {hint}
        </small>
      )}
      <small id={errorId} className={errors[name] ? "bank-branch-field-error is-visible" : "bank-branch-field-error"} role={errors[name] ? "alert" : undefined}>
        {errors[name] || " "}
      </small>
    </label>
  );
}

export default function BankBranchPage() {
  const [form, setForm] = useState(initialForm);
  const [isViewMode, setIsViewMode] = useState(false);
  const [isLoadingBranch, setIsLoadingBranch] = useState(false);
  const [editingBranchId, setEditingBranchId] = useState("");
  const [currentBankName, setCurrentBankName] = useState("");
  const [isLoadingBankName, setIsLoadingBankName] = useState(true);
  const [errors, setErrors] = useState({});
  const [touchedFields, setTouchedFields] = useState({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [requestError, setRequestError] = useState("");
  const [bankNameError, setBankNameError] = useState("");
  const visibleErrors = Object.fromEntries(
    Object.entries(errors).filter(([field, message]) => message && (
      submitAttempted || touchedFields[field] ||
      (field === "secondaryContactNumber" && touchedFields.primaryContactNumber) ||
      (field === "workingTo" && touchedFields.workingFrom)
    )),
  );

  useEffect(() => {
    let active = true;

    async function loadBankName() {
      try {
        const bankName = await getLoggedInBankName();
        if (!active) return;

        setCurrentBankName(bankName);
        setForm((current) => ({ ...current, bankName }));
        setErrors((current) => ({ ...current, bankName: "" }));
      } catch (error) {
        if (active) {
          setBankNameError(
            error instanceof Error
              ? error.message
              : "Unable to load the bank name.",
          );
        }
      } finally {
        if (active) setIsLoadingBankName(false);
      }
    }

    loadBankName();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const branchId = params.get("id");
    const mode = params.get("mode");
    if (mode !== "view" && mode !== "edit") return;

    setIsViewMode(mode === "view");
    setEditingBranchId(mode === "edit" ? branchId : "");
    if (!branchId) {
      setRequestError("Branch ID is required for view mode.");
      return;
    }

    const controller = new AbortController();
    setIsLoadingBranch(true);
    Promise.all([
      getBankBranches(controller.signal),
      getLoggedInBankName(controller.signal),
    ])
      .then(([branches, loggedInBankName]) => {
        const branch = branches.find(
          (item) => String(item.id) === String(branchId),
        );
        if (!branch) {
          throw new Error("The requested branch was not found.");
        }
        setForm((current) => ({
          ...initialForm,
          ...current,
          ...branch,
          bankName: branch.bankName || loggedInBankName,
        }));
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setRequestError(
            error instanceof Error
              ? error.message
              : "Unable to load the branch.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingBranch(false);
      });

    return () => controller.abort();
  }, []);

  function updateField(event) {
    const { name } = event.target;
    const value = normalizeBankBranchValue(name, event.target.value);
    updateFieldValue(name, value);
  }

  function updateFieldValue(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
    setTouchedFields((current) => ({ ...current, [name]: true }));
    setErrors(validateBankBranchForm({ ...form, [name]: value }));
    setNotice("");
  }

  function blurField(event) {
    const { name } = event.target;
    const value = event.target.value.trim();
    const nextForm = { ...form, [name]: value };
    setForm(nextForm);
    setTouchedFields((current) => ({ ...current, [name]: true }));
    setErrors(validateBankBranchForm(nextForm));
  }

  function resetForm() {
    setForm({ ...initialForm, bankName: currentBankName });
    setErrors({});
    setTouchedFields({});
    setSubmitAttempted(false);
    setNotice("");
    setRequestError("");
  }

  async function submitForm(event) {
    event.preventDefault();
    if (submitting) return;
    setSubmitAttempted(true);
    const normalizedForm = Object.fromEntries(
      Object.entries(form).map(([key, value]) => [key, typeof value === "string" ? value.trim() : value]),
    );
    const nextErrors = validateBankBranchForm(normalizedForm);
    setForm(normalizedForm);
    setErrors(nextErrors);
    setNotice("");
    setRequestError("");
    if (Object.keys(nextErrors).length) {
      document.getElementById(`branch-${Object.keys(nextErrors)[0]}`)?.focus();
      return;
    }
    setSubmitting(true);
    try {
      const result = editingBranchId
        ? await updateBankBranch(editingBranchId, normalizedForm)
        : await createBankBranch(normalizedForm);
      setNotice(
        result?.message ||
          (editingBranchId
            ? "Branch updated successfully."
            : "Branch submitted successfully."),
      );
    } catch (error) {
      const message = error?.message || "Unable to submit the branch.";
      setRequestError(message);
      if (/branch\s*code.*(duplicate|already|exist|unique)|(duplicate|already|exist|unique).*branch\s*code/i.test(message)) {
        setErrors((current) => ({ ...current, branchCode: "This Branch Code is already in use." }));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell title="Bank Branch Master">
      <div className="bank-branch-page">
        <header className="bank-branch-toolbar">
          <h1 className="sr-only">Bank Branch Master</h1>
          <Link className="bank-branch-back" href="/bank_branch_list">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to branch list
          </Link>
        </header>
        {(bankNameError || requestError) && (
          <p className="bank-branch-alert" role="alert">
            {bankNameError || requestError}
          </p>
        )}
        {notice && (
          <p className="bank-branch-success" role="status">
            <Check size={17} />
            {notice}
          </p>
        )}
        <form
          className={`bank-branch-card${isViewMode ? " is-view" : ""}`}
          onSubmit={submitForm}
          noValidate
        >
          <div className="bank-branch-grid">
              <Field
                label="Bank Name"
                name="bankName"
                form={form}
                errors={visibleErrors}
                onChange={updateField}
                onBlur={blurField}
                readOnly
                disabled={isViewMode}
                placeholder={
                  isLoadingBankName ? "Loading bank name..." : ""
                }
                required
                maxLength={61}
              />
              <Field
                label="Branch Code"
                name="branchCode"
                form={form}
                errors={visibleErrors}
                onChange={updateField}
                onBlur={blurField}
                disabled={isViewMode}
                required
                maxLength={20}
              />
              <Field
                label="Branch Name"
                name="branchName"
                form={form}
                errors={visibleErrors}
                onChange={updateField}
                onBlur={blurField}
                disabled={isViewMode}
                required
                maxLength={61}
              />
              <Field
                label="RBI License No"
                name="rbiLicenseNo"
                form={form}
                errors={visibleErrors}
                onChange={updateField}
                onBlur={blurField}
                disabled={isViewMode}
                required
                maxLength={50}
              />
              <Field
                label="Registration No"
                name="registrationNo"
                form={form}
                errors={visibleErrors}
                onChange={updateField}
                onBlur={blurField}
                disabled={isViewMode}
                required
                maxLength={30}
              />
              <div className="bank-branch-field bank-branch-date-field">
                <span>
                  Incorporation Date <em aria-hidden="true">*</em>
                </span>
                <LeadDatePicker
                  id="branch-incorporationDate"
                  name="incorporationDate"
                  label="Incorporation Date"
                  value={form.incorporationDate}
                  onChange={(value) => updateFieldValue("incorporationDate", value)}
                  max={getBankBranchLocalDate()}
                  disabled={isViewMode}
                  required
                  invalid={Boolean(visibleErrors.incorporationDate)}
                  emptyLabel="dd-mm-yyyy"
                  className="branch-incorporation-date-picker"
                  popupPlacement="auto"
                />
                <small
                  id="branch-incorporationDate-error"
                  className={visibleErrors.incorporationDate ? "bank-branch-field-error is-visible" : "bank-branch-field-error"}
                  role={visibleErrors.incorporationDate ? "alert" : undefined}
                >
                  {visibleErrors.incorporationDate || " "}
                </small>
              </div>
              <div className="bank-branch-time-field">
                <span className="bank-branch-time-title">Working Timings</span>
                <div className="bank-branch-time-controls">
                  <label htmlFor="branch-workingFrom">
                    <span>From <em aria-hidden="true">*</em></span>
                    <input
                      id="branch-workingFrom"
                      name="workingFrom"
                      type="time"
                      value={form.workingFrom ?? ""}
                      onChange={updateField}
                      onBlur={blurField}
                      disabled={isViewMode}
                      aria-invalid={Boolean(visibleErrors.workingFrom)}
                      aria-describedby="branch-workingFrom-error"
                      required
                    />
                  </label>
                  <span className="bank-branch-time-separator">to</span>
                  <label htmlFor="branch-workingTo">
                    <span>To <em aria-hidden="true">*</em></span>
                    <input
                      id="branch-workingTo"
                      name="workingTo"
                      type="time"
                      value={form.workingTo ?? ""}
                      onChange={updateField}
                      onBlur={blurField}
                      disabled={isViewMode}
                      aria-invalid={Boolean(visibleErrors.workingTo)}
                      aria-describedby="branch-workingTo-error"
                      required
                    />
                  </label>
                </div>
                <small id="branch-workingFrom-error" className={`bank-branch-time-error${visibleErrors.workingFrom ? " is-visible" : ""}`} role={visibleErrors.workingFrom ? "alert" : undefined}>{visibleErrors.workingFrom || " "}</small>
                <small id="branch-workingTo-error" className={`bank-branch-time-error${visibleErrors.workingTo ? " is-visible" : ""}`} role={visibleErrors.workingTo ? "alert" : undefined}>{visibleErrors.workingTo || " "}</small>
              </div>
              <Field
                label="Address"
                name="address"
                form={form}
                errors={visibleErrors}
                onChange={updateField}
                onBlur={blurField}
                disabled={isViewMode}
                required
              />
              <Field
                label="Address1"
                name="address1"
                form={form}
                errors={visibleErrors}
                onChange={updateField}
                onBlur={blurField}
                disabled={isViewMode}
                required
              />
              <Field
                label="Address2"
                name="address2"
                form={form}
                errors={visibleErrors}
                onChange={updateField}
                onBlur={blurField}
                disabled={isViewMode}
              />
              <Field
                label="City"
                name="city"
                form={form}
                errors={visibleErrors}
                onChange={updateField}
                onBlur={blurField}
                disabled={isViewMode}
                required
              />
              <Field
                label="State"
                name="state"
                form={form}
                errors={visibleErrors}
                onChange={updateField}
                onBlur={blurField}
                disabled={isViewMode}
                required
              />
              <Field
                label="Country"
                name="country"
                form={form}
                errors={visibleErrors}
                onChange={updateField}
                onBlur={blurField}
                disabled={isViewMode}
                required
              />
              <Field
                label="PinCode"
                name="pinCode"
                form={form}
                errors={visibleErrors}
                onChange={updateField}
                onBlur={blurField}
                disabled={isViewMode}
                required
                maxLength={6}
                inputMode="numeric"
              />
              <Field
                label="Primary Contact Number"
                name="primaryContactNumber"
                type="tel"
                form={form}
                errors={visibleErrors}
                onChange={updateField}
                onBlur={blurField}
                disabled={isViewMode}
                required
                maxLength={10}
                inputMode="numeric"
              />
              <Field
                label="Secondary Contact Number"
                name="secondaryContactNumber"
                type="tel"
                form={form}
                errors={visibleErrors}
                onChange={updateField}
                onBlur={blurField}
                disabled={isViewMode}
                maxLength={10}
                inputMode="numeric"
              />
              <Field
                label="Email ID"
                name="emailId"
                type="email"
                form={form}
                errors={visibleErrors}
                onChange={updateField}
                onBlur={blurField}
                disabled={isViewMode}
                required
                maxLength={100}
              />
          </div>
          {!isViewMode && (
            <footer className="bank-branch-actions">
              {editingBranchId ? null : (
                <button
                  className="bank-branch-reset"
                  type="button"
                  onClick={resetForm}
                >
                  <RotateCcw size={16} />
                  Cancel
                </button>
              )}
              <button
                className="bank-branch-submit"
                type="submit"
                disabled={submitting || isLoadingBankName || isLoadingBranch || !currentBankName}
              >
                <Save size={16} />
                {submitting
                  ? "Submitting..."
                  : isLoadingBankName
                    ? "Loading..."
                    : "Submit"}
              </button>
            </footer>
          )}
        </form>
      </div>
    </AppShell>
  );
}
