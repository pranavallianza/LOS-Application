const NAME_FIELDS = new Set(["bankName", "branchName", "city", "state", "country"]);
const LOCATION_NAME_FIELDS = new Set(["city", "state", "country"]);
const NUMERIC_FIELDS = new Set(["pinCode", "primaryContactNumber", "secondaryContactNumber"]);
const ADDRESS_FIELDS = new Set(["address", "address1", "address2"]);
const OPTIONAL_FIELDS = new Set(["address2", "secondaryContactNumber"]);
const LABELS = {
  bankName: "Bank Name", branchCode: "Branch Code", branchName: "Branch Name",
  rbiLicenseNo: "RBI License No", registrationNo: "Registration No",
  incorporationDate: "Incorporation Date", workingFrom: "Working From", workingTo: "Working To",
  address: "Address", address1: "Address 1", address2: "Address 2", city: "City",
  state: "State", country: "Country", pinCode: "PIN Code",
  primaryContactNumber: "Primary Contact Number", secondaryContactNumber: "Secondary Contact Number", emailId: "Email ID",
};

export function normalizeBankBranchValue(field, value) {
  if (NUMERIC_FIELDS.has(field)) return value.replace(/\D/g, "").slice(0, field === "pinCode" ? 6 : 10);
  if (NAME_FIELDS.has(field)) return value.replace(/[^A-Za-z ]/g, "").replace(/\s{2,}/g, " ").slice(0, 61);
  if (field === "branchCode") return value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20);
  if (field === "rbiLicenseNo") return value.trim().toUpperCase().replace(/[^A-Z0-9/.-]/g, "").slice(0, 50);
  if (LOCATION_NAME_FIELDS.has(field)) return value.replace(/[^A-Za-z ]/g, "").replace(/\s{2,}/g, " ");
  if (ADDRESS_FIELDS.has(field)) return value.replace(/[^A-Za-z0-9 ]/g, "");
  if (field === "emailId") return value.slice(0, 100);
  return value;
}

export function getBankBranchLocalDate() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

export function validateBankBranchForm(form) {
  const errors = {};
  Object.keys(LABELS).forEach((field) => {
    const value = String(form[field] ?? "").trim();
    if (!value) {
      if (!OPTIONAL_FIELDS.has(field)) errors[field] = `${LABELS[field]} is required.`;
      return;
    }
    if (NAME_FIELDS.has(field)) {
      if (LOCATION_NAME_FIELDS.has(field)) {
        if (value.length > 25) errors[field] = `${LABELS[field]} must be 25 characters or fewer.`;
        else if (!/^[A-Za-z]+(?: [A-Za-z]+)*$/.test(value)) errors[field] = "Use letters and single spaces only.";
      } else if (value.length > 60) errors[field] = "Only 60 characters are allowed.";
      else if (!/^[A-Za-z]+(?: [A-Za-z]+)*$/.test(value)) errors[field] = "Use letters and single spaces only.";
    } else if (field === "branchCode") {
      if (value.length > 20) errors[field] = "Branch Code must be 20 characters or fewer.";
      else if (!/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(value)) errors[field] = "Use uppercase letters, numbers, and hyphens only.";
    } else if (ADDRESS_FIELDS.has(field)) {
      if (value.length > 50) errors[field] = `${LABELS[field]} must be 50 characters or fewer.`;
      else if (!/^[A-Za-z0-9]+(?: [A-Za-z0-9]+)*$/.test(value)) errors[field] = "Use letters, numbers, and single spaces only.";
    } else if (field === "pinCode" && !/^[1-9][0-9]{5}$/.test(value)) {
      errors[field] = "Enter a valid 6-digit Indian PIN Code.";
    } else if (field === "primaryContactNumber") {
      if (!/^\d{10}$/.test(value)) errors[field] = "Enter exactly 10 digits.";
      else if (!/^[6-9]/.test(value)) errors[field] = "Primary Contact Number must start with 6, 7, 8, or 9.";
    } else if (field === "secondaryContactNumber" && !/^\d{10}$/.test(value)) {
      errors[field] = "Enter exactly 10 digits.";
    } else if (field === "emailId") {
      if (value.length > 100) errors[field] = "Email ID must be 100 characters or fewer.";
      else if (!/^[A-Z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i.test(value)) errors[field] = "Enter a valid email address.";
    } else if (field === "rbiLicenseNo") {
      if (value.length < 5) errors[field] = `${LABELS[field]} must be at least 5 characters.`;
      else if (value.length > 50) errors[field] = `${LABELS[field]} must be 50 characters or fewer.`;
      else if (!/^[A-Z0-9/.-]+$/.test(value)) errors[field] = `${LABELS[field]} may contain only letters, numbers, /, ., and hyphens.`;
    } else if (field === "registrationNo" && !/^[A-Z0-9/-]{3,30}$/i.test(value)) {
      errors[field] = `${LABELS[field]} must be 3–30 letters, numbers, /, or hyphens.`;
    } else if (field === "incorporationDate") {
      const parsed = new Date(`${value}T00:00:00.000Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) errors[field] = "Enter a valid incorporation date.";
      else if (value > getBankBranchLocalDate()) errors[field] = "Incorporation Date cannot be in the future.";
    }
  });
  if (form.primaryContactNumber && form.secondaryContactNumber && form.primaryContactNumber === form.secondaryContactNumber) {
    errors.secondaryContactNumber = "Primary and secondary contact numbers must be different.";
  }
  const from = String(form.workingFrom || "").trim();
  const to = String(form.workingTo || "").trim();
  if (!from) errors.workingFrom = "Working From is required.";
  if (!to) errors.workingTo = "Working To is required.";
  else if (from && to <= from) errors.workingTo = "Working To must be later than Working From.";
  return errors;
}
