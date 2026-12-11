"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Check, RotateCcw, Save } from "lucide-react";
import Link from "next/link";
import AppShell from "../../components/AppShell";
import { createBankBranch } from "../../services/bank_branch";
import { getLoggedInBankName } from "../../services/bankProfile";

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

const fieldRules = [
  ["bankName", "Bank Name"],
  ["branchCode", "Branch Code"],
  ["branchName", "Branch Name"],
  ["rbiLicenseNo", "RBI License No"],
  ["registrationNo", "Registration No"],
  ["incorporationDate", "Incorporation Date"],
  ["workingFrom", "Working From"],
  ["workingTo", "Working To"],
  ["address", "Address"],
  ["address1", "Address1"],
  ["address2", "Address2"],
  ["city", "City"],
  ["state", "State"],
  ["country", "Country"],
  ["pinCode", "PinCode"],
  ["primaryContactNumber", "Primary Contact Number"],
  ["secondaryContactNumber", "Secondary Contact Number"],
  ["emailId", "Email ID"],
];

function validate(form) {
  const errors = {};
  const value = (field) => String(form[field] || "").trim();
  const text = (field, label, pattern, message) => {
    if (value(field) && !pattern.test(value(field)))
      errors[field] = `${label} ${message}`;
  };
  fieldRules.forEach(([field, label]) => {
    if (!value(field)) errors[field] = `${label} is required.`;
  });
  if (value("bankName").length > 120)
    errors.bankName = "Bank Name cannot exceed 120 characters.";
  if (value("branchName").length > 120)
    errors.branchName = "Branch Name cannot exceed 120 characters.";
  text(
    "bankName",
    "Bank Name",
    /^[A-Za-z0-9][A-Za-z0-9 .&'()-]*$/,
    "can contain only letters, numbers, spaces, and . & ' ( ) -.",
  );
  text(
    "branchName",
    "Branch Name",
    /^[A-Za-z0-9][A-Za-z0-9 .&'()-]*$/,
    "can contain only letters, numbers, spaces, and . & ' ( ) -.",
  );
  text(
    "city",
    "City",
    /^[A-Za-z][A-Za-z .'-]*$/,
    "can contain only letters, spaces, apostrophes, periods, and hyphens.",
  );
  text(
    "state",
    "State",
    /^[A-Za-z][A-Za-z .'-]*$/,
    "can contain only letters, spaces, apostrophes, periods, and hyphens.",
  );
  text(
    "country",
    "Country",
    /^[A-Za-z][A-Za-z .'-]*$/,
    "can contain only letters, spaces, apostrophes, periods, and hyphens.",
  );
  ["address", "address1", "address2"].forEach((field) => {
    text(
      field,
      field === "address"
        ? "Address"
        : field === "address1"
          ? "Address1"
          : "Address2",
      /^[A-Za-z0-9][A-Za-z0-9\s,./#'()-]*$/,
      "contains invalid characters.",
    );
  });
  if (
    value("branchCode") &&
    !/^[A-Z0-9][A-Z0-9-]{1,19}$/i.test(value("branchCode"))
  )
    errors.branchCode = "Use 2–20 letters, numbers, or hyphens.";
  if (value("pinCode") && !/^\d{6}$/.test(value("pinCode")))
    errors.pinCode = "PinCode must contain 6 digits.";
  ["primaryContactNumber", "secondaryContactNumber"].forEach((field) => {
    if (value(field) && !/^\d{10}$/.test(value(field)))
      errors[field] = "Phone number must contain exactly 10 digits.";
  });
  if (
    value("emailId") &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value("emailId"))
  )
    errors.emailId = "Enter a valid email address.";
  if (
    value("rbiLicenseNo") &&
    !/^[A-Z0-9/-]{3,30}$/i.test(value("rbiLicenseNo"))
  )
    errors.rbiLicenseNo = "Use 3–30 letters, numbers, /, or hyphens.";
  if (
    value("registrationNo") &&
    !/^[A-Z0-9/-]{3,30}$/i.test(value("registrationNo"))
  )
    errors.registrationNo = "Use 3–30 letters, numbers, /, or hyphens.";
  if (
    value("incorporationDate") &&
    value("incorporationDate") > new Date().toISOString().slice(0, 10)
  )
    errors.incorporationDate = "Incorporation Date cannot be in the future.";
  if (
    value("workingFrom") &&
    value("workingTo") &&
    value("workingFrom") >= value("workingTo")
  )
    errors.workingTo = "End time must be later than start time.";
  return errors;
}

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
}) {
  const errorId = `branch-${name}-error`;
  const hintId = `branch-${name}-hint`;
  const describedBy = [
    hint ? hintId : null,
    errors[name] ? errorId : null,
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
        value={form[name]}
        onChange={onChange}
        required={required}
        maxLength={maxLength}
        inputMode={inputMode}
        readOnly={readOnly}
        placeholder={placeholder}
        aria-invalid={Boolean(errors[name])}
        aria-describedby={describedBy || undefined}
      />
      {hint && (
        <small id={hintId} className="bank-branch-field-hint">
          {hint}
        </small>
      )}
      {errors[name] && <small id={errorId}>{errors[name]}</small>}
    </label>
  );
}

export default function BankBranchPage() {
  const [form, setForm] = useState(initialForm);
  const [currentBankName, setCurrentBankName] = useState("");
  const [isLoadingBankName, setIsLoadingBankName] = useState(true);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [requestError, setRequestError] = useState("");
  const [bankNameError, setBankNameError] = useState("");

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

  function updateField(event) {
    const { name } = event.target;
    const value = [
      "pinCode",
      "primaryContactNumber",
      "secondaryContactNumber",
    ].includes(name)
      ? event.target.value.replace(/\D/g, "")
      : event.target.value;
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: "" }));
    setNotice("");
  }

  function resetForm() {
    setForm({ ...initialForm, bankName: currentBankName });
    setErrors({});
    setNotice("");
    setRequestError("");
  }

  async function submitForm(event) {
    event.preventDefault();
    const nextErrors = validate(form);
    setErrors(nextErrors);
    setNotice("");
    setRequestError("");
    if (Object.keys(nextErrors).length) {
      document.getElementById(`branch-${Object.keys(nextErrors)[0]}`)?.focus();
      return;
    }
    setSubmitting(true);
    try {
      const result = await createBankBranch(form);
      setNotice(result?.message || "Branch submitted successfully.");
    } catch (error) {
      setRequestError(error?.message || "Unable to submit the branch.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell title="Bank Branch Master">
      <div className="bank-branch-page">
        <header className="bank-branch-heading">
          <div>
            <p className="bank-branch-eyebrow">Branch management</p>
            <h1>Bank Branch Master</h1>
            <span>Manage branch information, registered address, and contact details.</span>
          </div>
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
        <form className="bank-branch-card" onSubmit={submitForm} noValidate>
          <section className="bank-branch-section">
            <div className="bank-branch-section-title">
              <span>01</span>
              <div>
                <h2>Branch Information</h2>
                <p>Enter the branch identity and regulatory details.</p>
              </div>
            </div>
            <div className="bank-branch-grid">
              <Field
                label="Bank Name"
                name="bankName"
                form={form}
                errors={errors}
                onChange={updateField}
                readOnly
                placeholder={
                  isLoadingBankName ? "Loading bank name..." : ""
                }
                hint="Filled from your signed-in bank setup."
                required
                maxLength={120}
              />
              <Field
                label="Branch Code"
                name="branchCode"
                form={form}
                errors={errors}
                onChange={updateField}
                required
                maxLength={20}
              />
              <Field
                label="Branch Name"
                name="branchName"
                form={form}
                errors={errors}
                onChange={updateField}
                required
                maxLength={120}
              />
              <Field
                label="RBI License No"
                name="rbiLicenseNo"
                form={form}
                errors={errors}
                onChange={updateField}
                required
                maxLength={30}
              />
              <Field
                label="Registration No"
                name="registrationNo"
                form={form}
                errors={errors}
                onChange={updateField}
                required
                maxLength={30}
              />
              <Field
                label="Incorporation Date"
                name="incorporationDate"
                type="date"
                form={form}
                errors={errors}
                onChange={updateField}
                required
              />
              <div className="bank-branch-time-field">
                <span className="bank-branch-time-title">Working Timings</span>
                <div className="bank-branch-time-controls">
                  <label htmlFor="branch-workingFrom">
                    <span>From</span>
                    <input
                      id="branch-workingFrom"
                      name="workingFrom"
                      type="time"
                      value={form.workingFrom}
                      onChange={updateField}
                      required
                    />
                  </label>
                  <span className="bank-branch-time-separator">to</span>
                  <label htmlFor="branch-workingTo">
                    <span>To</span>
                    <input
                      id="branch-workingTo"
                      name="workingTo"
                      type="time"
                      value={form.workingTo}
                      onChange={updateField}
                      required
                    />
                  </label>
                </div>
                {errors.workingTo && (
                  <small className="bank-branch-time-error">
                    {errors.workingTo}
                  </small>
                )}
              </div>
            </div>
          </section>
          <section className="bank-branch-section">
            <div className="bank-branch-section-title">
              <span>02</span>
              <div>
                <h2>Branch Address</h2>
                <p>Use the registered address for this branch.</p>
              </div>
            </div>
            <div className="bank-branch-grid">
              <Field
                label="Address"
                name="address"
                form={form}
                errors={errors}
                onChange={updateField}
                required
                maxLength={160}
              />
              <Field
                label="Address1"
                name="address1"
                form={form}
                errors={errors}
                onChange={updateField}
                required
                maxLength={160}
              />
              <Field
                label="Address2"
                name="address2"
                form={form}
                errors={errors}
                onChange={updateField}
                required
                maxLength={160}
              />
              <Field
                label="City"
                name="city"
                form={form}
                errors={errors}
                onChange={updateField}
                required
                maxLength={80}
              />
              <Field
                label="State"
                name="state"
                form={form}
                errors={errors}
                onChange={updateField}
                required
                maxLength={80}
              />
              <Field
                label="Country"
                name="country"
                form={form}
                errors={errors}
                onChange={updateField}
                required
                maxLength={80}
              />
              <Field
                label="PinCode"
                name="pinCode"
                form={form}
                errors={errors}
                onChange={updateField}
                required
                maxLength={6}
                inputMode="numeric"
              />
            </div>
          </section>
          <section className="bank-branch-section">
            <div className="bank-branch-section-title">
              <span>03</span>
              <div>
                <h2>Contact Details</h2>
                <p>Provide the primary branch contact channels.</p>
              </div>
            </div>
            <div className="bank-branch-grid">
              <Field
                label="Primary Contact Number"
                name="primaryContactNumber"
                type="tel"
                form={form}
                errors={errors}
                onChange={updateField}
                required
                maxLength={10}
                inputMode="numeric"
              />
              <Field
                label="Secondary Contact Number"
                name="secondaryContactNumber"
                type="tel"
                form={form}
                errors={errors}
                onChange={updateField}
                required
                maxLength={10}
                inputMode="numeric"
              />
              <Field
                label="Email ID"
                name="emailId"
                type="email"
                form={form}
                errors={errors}
                onChange={updateField}
                required
                maxLength={160}
              />
            </div>
          </section>
          <footer className="bank-branch-actions">
            <button
              className="bank-branch-reset"
              type="button"
              onClick={resetForm}
            >
              <RotateCcw size={16} />
              Cancel
            </button>
            <button
              className="bank-branch-submit"
              type="submit"
              disabled={submitting || isLoadingBankName || !currentBankName}
            >
              <Save size={16} />
              {submitting
                ? "Submitting..."
                : isLoadingBankName
                  ? "Loading..."
                  : "Submit"}
            </button>
          </footer>
        </form>
      </div>
    </AppShell>
  );
}
