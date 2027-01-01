 "use client";

import { useEffect, useState } from "react";
import {
  Building2, CalendarDays, ContactRound, Check, KeyRound, Mail, Pencil, Phone,
  ShieldCheck, UsersRound, X, UserRound,
} from "lucide-react";
import { getUserProfile, updateUserProfile } from "../services/user_profile";

const profileSections = [
  {
    title: "Employee and Personal Information", icon: UserRound, className: "personal",
    fields: [
      { label: "Full Name", keys: ["fullName", "name"] },
      { label: "First Name", keys: ["first_name"] },
      { label: "Middle Name", keys: ["middle_name"] },
      { label: "Last Name", keys: ["last_name"] },
      { label: "Mobile Number", keys: ["mobile", "mobile_number", "phone", "phone_number"], editable: true },
      { label: "Date of Birth", keys: ["dob", "date_of_birth", "dateOfBirth"], date: true },
      { label: "Gender", keys: ["gender"] },
      // { label: "Designation", keys: ["designation"] },
    ],
  },
  {
    title: "Login & Access Information", icon: KeyRound, className: "login",
    fields: [
      { label: "User Name", keys: ["username", "user_name"] },
      { label: "Email Address", keys: ["email", "email_address"], editable: true },
      { label: "Password", keys: ["password"], password: true },
      { label: "Account State", keys: ["status", "account_state", "account_status"] },
    ],
  },
  {
    title: "Role and Access Information", icon: ShieldCheck, className: "access",
    fields: [
      { label: "Designation", keys: ["designation_name"] },
      { label: "User Role", keys: ["user_role", "role", "role_name"] },
      { label: "System Role", keys: ["system_role"] },
      { label: "Login Branch", keys: ["login_branch", "login_branch_name", "branch", "branch_name"] },
      { label: "Branch ID", keys: ["login_branch_id", "branch_id"] },
      { label: "Allow MultiBranch", keys: ["allow_multibranch", "allow_multi_branch"], boolean: true },
      { label: "Allow Login On Holidays", keys: ["login_on_holidays", "holiday_login", "allow_login_in_holidays"], boolean: true },
    ],
  },
  {
    title: "Session and Login Settings", icon: ContactRound, className: "session",
    fields: [
      { label: "Permitted Login Time", keys: ["login_time", "permitted_login_time"] },
      { label: "Permitted Logout Time", keys: ["logout_time", "permitted_logout_time"] },
      { label: "Last Login Date", keys: ["last_login_date", "lastlogindate", "lastLoginDate"], date: true },
      { label: "Last Login Time", keys: ["last_login_time", "lastlogintime", "lastLoginTime"] },
      { label: "Session Timeout (Seconds)", keys: ["inactive_session_timeout", "session_timeout", "session_timeout_seconds", "idle_timeout_seconds"] },
    ],
  },
  {
    title: "Organization Information", icon: Building2, className: "organization",
    fields: [
      { label: "Organization Name", keys: ["organization_name"] },
      { label: "Organization Code", keys: ["organization_code"] },
      { label: "Employee Number", keys: ["employee_id", "emp_no", "employee_no", "employee_number"] },
    ],
  },
];

function getFieldValue(profile, keys) {
  const available = keys.filter((key) => Object.prototype.hasOwnProperty.call(profile || {}, key));
  const key = available.find((candidate) => profile[candidate] !== null && profile[candidate] !== undefined && profile[candidate] !== "") || available[0];
  return key ? { key, value: profile[key] } : null;
}

function formatDate(value) {
  if (!value) return "Not added";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-CA");
}

function formatValue(value, field) {
  if (value === null || value === undefined || value === "") return "Not added";
  if (field.boolean) {
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (value === 1 || value === "1" || String(value).toLowerCase() === "true") return "Yes";
    if (value === 0 || value === "0" || ["false", "no", "disabled"].includes(String(value).toLowerCase())) return "No";
    if (["true", "yes", "enabled"].includes(String(value).toLowerCase())) return "Yes";
  }
  if (field.date) return formatDate(value);
  if (field.password) return "••••••••••";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function validateProfileField(label, value) {
  const text = String(value ?? "").trim();
  if (!text) return "";
  if (label === "Mobile Number" && !/^[6-9]\d{9}$/.test(text)) {
    return "Enter a valid 10-digit Indian mobile number starting with 6–9.";
  }
  if (label === "Email Address" && !/^[A-Z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i.test(text)) {
    return "Enter a valid email address.";
  }
  return "";
}

function ProfileField({ field, profile, isEditing, draftProfile, fieldErrors, onDraftChange, onFieldBlur }) {
  const result = getFieldValue(profile, field.keys) || (field.editable ? { key: field.keys[0], value: "" } : null);
  if (!result) return null;
  const draftValue = draftProfile[result.key] ?? (result.value == null ? "" : String(result.value));
  const validationError = fieldErrors[result.key];
  const shownValue = formatValue(isEditing && field.editable ? draftValue : result.value, field);
  return (
    <div className="profile-row">
      <span className="profile-label">{field.label}</span>
      {isEditing && field.editable ? (
        <div className="profile-edit-control">
          <input
            aria-label={field.label}
            className={`profile-input${validationError ? " has-error" : ""}`}
            type={field.label === "Email Address" ? "email" : field.label === "Mobile Number" ? "tel" : "text"}
            inputMode={field.label === "Mobile Number" ? "numeric" : undefined}
            maxLength={field.label === "Mobile Number" ? 10 : field.label === "Email Address" ? 254 : undefined}
            autoComplete={field.label === "Mobile Number" ? "tel-national" : field.label === "Email Address" ? "email" : undefined}
            value={draftValue}
            aria-invalid={Boolean(validationError)}
            aria-describedby={validationError ? `${result.key}-error` : undefined}
            onChange={(event) => onDraftChange(result.key, event.target.value, field.label)}
            onBlur={() => onFieldBlur(result.key, field.label, draftValue)}
          />
          {validationError && <span className="profile-field-error" id={`${result.key}-error`} role="alert">{validationError}</span>}
        </div>
      ) : (
        <strong className={`profile-value${field.boolean && shownValue === "No" ? " muted" : ""}`}>
          {shownValue}
        </strong>
      )}
    </div>
  );
}

export default function UserProfile() {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [draftProfile, setDraftProfile] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      try {
        const data = await getUserProfile();
        if (active) setProfile(data);
      } catch (err) {
        if (active) setError(err?.message || "Unable to load the user profile.");
      } finally {
        if (active) setIsLoading(false);
      }
    }
    loadProfile();
    return () => { active = false; };
  }, []);

  const name = profile?.fullName || profile?.full_name || profile?.name || profile?.username || profile?.user_name || "User Profile";
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const employee = getFieldValue(profile || {}, ["employee_id", "emp_no", "employee_no", "employee_number"]);
  const designation = getFieldValue(profile || {}, ["designation_name", "designation", "job_title"]);
  const summaryItems = [
    { label: "Email Address", icon: Mail, result: getFieldValue(profile || {}, ["email", "email_address"]) },
    { label: "Mobile Number", icon: Phone, result: getFieldValue(profile || {}, ["mobile", "mobile_number", "phone", "phone_number"]) },
    { label: "Login Branch", icon: Building2, result: getFieldValue(profile || {}, ["login_branch", "login_branch_name", "branch", "branch_name"]) },
    { label: "User Role", icon: ShieldCheck, result: getFieldValue(profile || {}, ["system_role", "user_role", "role", "role_name"]) },
    { label: "Gender", icon: UsersRound, result: getFieldValue(profile || {}, ["gender"]) },
    { label: "Date of Birth", icon: CalendarDays, result: getFieldValue(profile || {}, ["dob", "date_of_birth", "dateOfBirth"]), date: true },
  ].filter((item) => item.result);

  function startEditing() {
    setSuccessMessage("");
    const draft = {};
    profileSections.flatMap((section) => section.fields).filter((field) => field.editable).forEach((field) => {
      const result = getFieldValue(profile || {}, field.keys);
      const key = result?.key || field.keys[0];
      draft[key] = result?.value == null ? "" : String(result.value);
    });
    setDraftProfile(draft);
    setFieldErrors({});
    setSaveError("");
    setIsEditing(true);
  }

  function cancelEditing() {
    setDraftProfile({});
    setFieldErrors({});
    setSaveError("");
    setIsEditing(false);
  }

  async function saveProfile() {
    const errors = {};
    profileSections.flatMap((section) => section.fields).filter((field) => field.editable).forEach((field) => {
      const result = getFieldValue(profile || {}, field.keys);
      const key = result?.key || field.keys[0];
      const message = validateProfileField(field.label, draftProfile[key]);
      if (message) errors[key] = message;
    });
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    setIsSaving(true);
    setSaveError("");
    try {
      const updated = await updateUserProfile(draftProfile);
      setProfile((current) => ({ ...current, ...draftProfile, ...(updated || {}) }));
      setDraftProfile({});
      setIsEditing(false);
      setSuccessMessage("Profile updated successfully.");
      window.setTimeout(() => setSuccessMessage(""), 4000);
    } catch (err) {
      setSaveError(err?.message || "Unable to update the user profile.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <main className="user-profile-page">
      <header className="profile-hero">
        <div className="profile-hero-icon" aria-hidden="true"><UsersRound size={25} /></div>
        <div className="profile-heading">
          <h1>My Profile</h1>
          <p>View and manage your profile information</p>
        </div>
        <div className="profile-actions">
          {isEditing ? (
            <>
              <button className="profile-button cancel" type="button" onClick={cancelEditing} disabled={isSaving}><X size={15} /> Cancel</button>
              <button className="profile-button save" type="button" onClick={saveProfile} disabled={isSaving}><Check size={15} />{isSaving ? "Saving..." : "Save"}</button>
            </>
          ) : (
            <button className="profile-button edit" type="button" onClick={startEditing}><Pencil size={15} /> Edit Profile</button>
          )}
        </div>
      </header>

      {successMessage && <div className="profile-toast" role="status">{successMessage}</div>}

      {isLoading ? <div className="profile-message">Loading user profile...</div> :
        error ? <div className="profile-message error" role="alert">{error}</div> : (
          <>
            {saveError && <div className="profile-message error" role="alert">{saveError}</div>}
            <div className="profile-layout">
              <aside className="profile-overview">
                <div className="profile-overview-art" aria-hidden="true" />
                <div className="profile-avatar" aria-hidden="true">{initials || "U"}</div>
                <h2>{name}</h2>
                <p className="profile-designation">
                  {designation ? formatValue(designation.value, {}) : (employee ? `Employee: ${employee.value}` : "User account")}
                </p>
                <div className="profile-overview-divider" />
                <div className="profile-overview-details">
                  {summaryItems.map(({ label, icon: Icon, result, date }) => (
                    <div className="profile-overview-item" key={label}>
                      <span className="profile-overview-icon"><Icon size={16} aria-hidden="true" /></span>
                      <span className="profile-overview-value" aria-label={label} title={`${label}: ${formatValue(result.value, { date })}`}>
                        {formatValue(result.value, { date })}
                      </span>
                    </div>
                  ))}
                </div>
              </aside>
              <div className="profile-detail-stack">
                {profileSections.filter((section) => section.className === "personal" || section.className === "login" || section.className === "session").map((section) => {
                  const Icon = section.icon;
                  const fields = section.className === "login"
                    ? [
                        ...section.fields,
                        ...profileSections.find((item) => item.className === "access").fields,
                        ...profileSections.find((item) => item.className === "organization").fields,
                      ]
                    : section.fields;
                  return (
                    <section className={`profile-card ${section.className}`} key={section.title}>
                      <h2><Icon size={18} aria-hidden="true" />{section.title}</h2>
                      <div className="profile-fields">
                        {fields.map((field) => (
                          <ProfileField
                            key={`${section.title}-${field.label}`}
                            field={field}
                            profile={profile || {}}
                            isEditing={isEditing}
                            draftProfile={draftProfile}
                            fieldErrors={fieldErrors}
                            onDraftChange={(key, value, label) => {
                              setDraftProfile((current) => ({ ...current, [key]: value }));
                              if (fieldErrors[key]) setFieldErrors((current) => ({ ...current, [key]: validateProfileField(label, value) }));
                            }}
                            onFieldBlur={(key, label, value) => setFieldErrors((current) => ({ ...current, [key]: validateProfileField(label, value) }))}
                          />
                        ))}
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>
          </>
        )}

      <style>{`
        .user-profile-page {
          --ink: #07344a;
          --muted: #66808d;
          --line: #e0e7e9;
          --teal: #008b8b;
          width: 100%;
          max-width: 1320px;
          margin: 0 auto;
          padding: 10px 12px 20px;
          color: var(--ink);
          font-family: Arial, Helvetica, sans-serif;
          box-sizing: border-box;
        }
        .user-profile-page * { box-sizing: border-box; }
        .profile-summary {
          display: flex; align-items: center; justify-content: space-between; gap: 18px;
          min-height: 64px; padding: 10px 16px; margin-bottom: 14px;
          border: 1px solid var(--line); border-radius: 11px; background: #fff;
          box-shadow: 0 2px 7px rgba(13, 48, 60, .035);
        }
        .profile-identity { display: flex; align-items: center; gap: 11px; min-width: 0; }
        .profile-avatar {
          display: grid; place-items: center; width: 42px; height: 42px; flex: 0 0 42px;
          border-radius: 50%; background: #dff1ee; color: #007e7e; font-size: 15px; font-weight: 700;
        }
        .profile-identity h1 { margin: 0 0 5px; font-size: 18px; line-height: 1.3; font-weight: 700; color: #07344a; }
        .profile-identity p { margin: 0; color: var(--muted); font-size: 12px; }
        .profile-actions { display: flex; gap: 8px; flex-shrink: 0; }
        .profile-button {
          display: inline-flex; align-items: center; justify-content: center; gap: 7px;
          min-height: 32px; padding: 6px 10px; border: 1px solid #d4e1e4; border-radius: 7px;
          background: #fff; color: #17616d; font-size: 13px; font-weight: 600; cursor: pointer;
        }
        .profile-button.edit { border-color: #c9e0e0; color: #007f83; }
        .profile-button.save { color: white; background: #008b8b; border-color: #008b8b; }
        .profile-button.cancel { color: #566b73; }
        .profile-button:disabled { opacity: .6; cursor: wait; }
        .profile-grid { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.95fr) minmax(0, 1.1fr); gap: 12px; align-items: start; }
        .profile-column { display: flex; flex-direction: column; gap: 9px; min-width: 0; }
        /* Stack Session under Login, and Organization under Role, without large empty grid gaps. */
        .profile-card {
          min-width: 0; padding: 14px 15px 11px; background: #fff; border: 1px solid var(--line);
          border-radius: 9px; box-shadow: 0 1px 4px rgba(13, 48, 60, .03);
        }
        .profile-card h2 {
          display: flex; align-items: center; gap: 8px; margin: 0 0 8px; padding-bottom: 9px;
          border-bottom: 1px solid #edf1f2; color: #07344a; font-size: 13px; font-weight: 700; line-height: 1.35;
        }
        .profile-card h2 svg { flex: 0 0 auto; color: var(--teal); stroke-width: 1.8; }
        .profile-fields { display: flex; flex-direction: column; width: 100%; }
        .profile-row {
          display: flex; align-items: center; justify-content: space-between; gap: 7px;
          min-width: 0; min-height: 42px; padding: 9px 0; border-bottom: 1px solid #edf1f2;
        }
        .profile-row:last-child { border-bottom: 0; }
        .profile-label { flex: 1 1 45%; min-width: 0; color: #708893; font-size: 12px; line-height: 1.4; }
        .profile-value {
          flex: 0 1 55%; min-width: 0; overflow-wrap: anywhere; text-align: right;
          color: #07344a; font-size: 12px; font-weight: 700; line-height: 1.4;
        }
        .profile-value.muted { color: #708893; font-weight: 500; }
        .profile-input {
          width: 100%; min-width: 0; padding: 5px 7px; border: 1px solid #b7d7d8;
          border-radius: 5px; outline: none; color: #07344a; font: inherit; font-size: 12px; text-align: right;
        }
        .profile-edit-control { display: flex; flex: 0 1 60%; flex-direction: column; gap: 4px; width: 60%; min-width: 0; }
        .profile-input:focus { border-color: var(--teal); box-shadow: 0 0 0 2px rgba(0,139,139,.1); }
        .profile-input.has-error { border-color: #c43d3d; }
        .profile-field-error { color: #a52e2e; font-size: 11px; line-height: 1.35; text-align: left; }
        /* Grid placement is reset at smaller widths below. */
        /* Keep the avatar as a simple profile image/initials circle; no status dot or overlay. */
        .profile-avatar::before, .profile-avatar::after { content: none !important; display: none !important; }
        .profile-message { padding: 12px 14px; border: 1px solid var(--line); border-radius: 9px; background: white; color: var(--muted); }
        .profile-message.error { border-color: #f0c7c7; color: #a52e2e; }
        .profile-toast {
          width: fit-content; max-width: 100%; margin: 0 0 12px auto; padding: 12px 18px;
          border: 1px solid #b8dfc4; border-radius: 9px; background: #effaf2; color: #176b35;
          box-shadow: 0 5px 18px rgba(18, 75, 39, .16); font-size: 14px; font-weight: 600;
          animation: profile-toast-in .2s ease-out;
        }
        @keyframes profile-toast-in { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: translateY(0); } }
        @media (max-width: 1050px) {
          .profile-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
          .profile-column { gap: 12px; }
          .profile-card { padding: 13px 14px 10px; }
          .profile-fields { display: flex; flex-direction: column; }
        }
        @media (max-width: 650px) {
          .user-profile-page { padding: 4px 0 18px; }
          .profile-summary { align-items: flex-start; padding: 14px; margin-bottom: 14px; }
          .profile-identity { gap: 9px; }
          .profile-avatar { width: 40px; height: 40px; flex-basis: 40px; }
          .profile-identity h1 { font-size: 16px; }
          .profile-actions { gap: 5px; }
          .profile-toast { width: 100%; text-align: center; }
          .profile-button { padding: 7px 9px; font-size: 12px; }
          .profile-grid { grid-template-columns: minmax(0, 1fr); gap: 9px; }
          .profile-column { gap: 12px; }
          .profile-card { padding: 12px 13px 9px; }
          .profile-fields { display: flex; flex-direction: column; }
        }
        .user-profile-page {
          --ink: #173e46;
          --muted: #647689;
          --line: #dce5ed;
          --blue: #2563a6;
          --blue-dark: #18395e;
          --teal: #167c78;
          max-width: none;
          padding: 8px 12px 22px;
          font-family: inherit;
        }
        .los-page-wrap:has(.user-profile-page) {
          max-width: none;
          padding-top: 20px;
          padding-bottom: 20px;
        }
        .profile-hero {
          display: flex; align-items: center; gap: 14px; min-height: 82px; padding: 14px 18px;
          margin-bottom: 16px; border: 1px solid #d5e5f8; border-radius: 13px;
          background: linear-gradient(110deg, #edf5ff 0%, #e5f0ff 48%, #f6f9ff 100%);
          box-shadow: 0 3px 12px rgba(35, 83, 139, .07);
        }
        .profile-hero-icon {
          display: grid; place-items: center; width: 52px; height: 52px; flex: 0 0 52px;
          border-radius: 50%; background: #d6e8ff; color: var(--blue);
        }
        .profile-heading { flex: 1; min-width: 0; }
        .profile-heading h1 { margin: 0 0 4px; color: var(--blue-dark); font-size: 20px; line-height: 1.3; font-weight: 700; }
        .profile-heading p { margin: 0; color: #536d8d; font-size: 13px; }
        .profile-actions { margin-left: auto; }
        .profile-button {
          min-height: 38px; padding: 8px 14px; border-radius: 8px;
          transition: background .15s ease, box-shadow .15s ease;
        }
        .profile-button.edit, .profile-button.save { border-color: var(--blue); background: var(--blue); color: #fff; }
        .profile-button.edit:hover, .profile-button.save:hover {
          background: #1d528e; box-shadow: 0 3px 9px rgba(37, 99, 166, .2);
        }
        .profile-layout {
          display: grid; grid-template-columns: minmax(250px, .34fr) minmax(0, 1fr);
          gap: 14px; align-items: start;
        }
        .profile-overview {
          position: sticky; top: 16px; display: flex; flex-direction: column; flex-wrap: nowrap;
          align-items: center; isolation: isolate; overflow: hidden; min-width: 0; min-height: 390px;
          grid-column: 1; grid-row: auto; padding: 22px 20px;
          border: 1px solid #d1e1f4; border-radius: 14px;
          background: linear-gradient(180deg, #fff 0%, #fff 76%, #f0f7ff 100%);
          box-shadow: 0 4px 14px rgba(35, 83, 139, .06); text-align: center;
        }
        .profile-overview-art {
          position: absolute; z-index: -1; right: -20%; bottom: -28px; left: -20%; height: 95px;
          border-radius: 50% 50% 0 0 / 35% 35% 0 0;
          background: linear-gradient(155deg, rgba(197, 222, 255, .18), rgba(175, 213, 255, .66));
        }
        .profile-avatar {
          display: grid; place-items: center; width: 112px; height: 112px; margin: 0 auto 13px;
          border: 4px solid #c9e0ff; border-radius: 50%; background: linear-gradient(145deg, #e5f0ff, #cfe3ff);
          box-shadow: 0 3px 12px rgba(37, 99, 166, .12); color: var(--blue-dark); font-size: 38px; font-weight: 700;
        }
        .profile-overview h2 {
          width: 100%; margin: 0 0 4px; color: var(--blue-dark); font-size: 19px;
          line-height: 1.35; overflow-wrap: anywhere;
        }
        .profile-designation {
          width: 100%; min-height: 20px; margin: 0; color: #5b7291;
          font-size: 13px; overflow-wrap: anywhere;
        }
        .profile-overview-divider { width: 100%; height: 1px; margin: 18px 0 14px; background: #d8e5f4; }
        .profile-overview-details { display: grid; align-self: stretch; gap: 7px; text-align: left; }
        .profile-overview-item { display: flex; align-items: center; gap: 10px; min-width: 0; }
        .profile-overview-icon {
          display: grid; place-items: center; width: 31px; height: 31px; flex: 0 0 31px;
          border-radius: 50%; background: #edf4ff; color: var(--blue);
        }
        .profile-overview-value {
          min-width: 0; color: var(--blue-dark); font-size: 12px; font-weight: 600;
          line-height: 1.4; overflow-wrap: anywhere;
        }
        .profile-detail-stack, .profile-additional { display: flex; flex-direction: column; gap: 13px; min-width: 0; }
        .profile-detail-stack, .profile-additional { grid-column: 2; }
        .profile-card {
          padding: 14px 18px 12px; border-color: #d3e2f5; border-radius: 13px;
          box-shadow: 0 3px 12px rgba(35, 83, 139, .055);
        }
        .profile-card h2 {
          gap: 10px; margin: -14px -18px 4px; padding: 12px 18px;
          border: 0; border-radius: 13px 13px 0 0;
          background: linear-gradient(90deg, #eef5ff, #f8fbff);
          color: var(--blue-dark); font-size: 15px;
        }
        .profile-card h2 svg { color: var(--blue); stroke-width: 2; }
        .profile-fields {
          position: relative; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0;
        }
        .profile-fields::after {
          position: absolute; top: 8px; bottom: 8px; left: 50%;
          border-left: 1px solid #d5e3f5; content: "";
        }
        .profile-row { min-height: 39px; padding: 8px 12px 8px 4px; border-color: #edf2f8; }
        .profile-row:nth-child(even) { padding-right: 4px; padding-left: 25px; }
        .profile-row:nth-last-child(-n + 2) { border-bottom: 0; }
        .profile-label { color: #5e7492; font-size: 13px; }
        .profile-value { color: var(--blue-dark); font-size: 13px; }
        .profile-value.muted { color: #708096; }
        .profile-input { padding: 6px 8px; border-color: #b7cde8; border-radius: 6px; color: var(--blue-dark); }
        .profile-input:focus { border-color: var(--blue); box-shadow: 0 0 0 2px rgba(37, 99, 166, .12); }
        @media (max-width: 900px) {
          .profile-overview {
            display: flex; flex-direction: column; flex-wrap: nowrap; align-items: center;
            padding-right: 15px; padding-left: 15px;
          }
          .profile-fields { grid-template-columns: minmax(0, 1fr); }
          .profile-fields::after { display: none; }
          .profile-row, .profile-row:nth-child(even) { padding: 8px 2px; }
          .profile-row:nth-last-child(2) { border-bottom: 1px solid #edf2f8; }
          .profile-row:last-child { border-bottom: 0; }
        }
        @media (max-width: 650px) {
          .user-profile-page { padding: 4px 0 18px; }
          .profile-hero { gap: 10px; min-height: 70px; padding: 12px; margin-bottom: 12px; }
          .profile-hero-icon { width: 42px; height: 42px; flex-basis: 42px; }
          .profile-heading h1 { font-size: 17px; }
          .profile-heading p { font-size: 11px; }
          .profile-actions { gap: 5px; }
          .profile-button { min-height: 34px; padding: 7px 9px; font-size: 12px; }
          .profile-layout { grid-template-columns: minmax(0, 1fr); gap: 11px; }
          .profile-overview { position: relative; grid-column: 1; grid-row: auto; min-height: 0; padding: 20px 16px; }
          .profile-overview-details { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .profile-overview-item { gap: 7px; }
          .profile-overview-icon { width: 28px; height: 28px; flex-basis: 28px; }
          .profile-overview-value { font-size: 11px; }
          .profile-detail-stack, .profile-additional { grid-column: 1; gap: 11px; }
          .profile-card { padding: 12px 13px 9px; }
          .profile-card h2 { margin: -12px -13px 4px; padding: 10px 13px; font-size: 14px; }
        }
        @media (min-width: 2000px) {
          .user-profile-page { padding: 8px 24px 12px; }
          .profile-hero { gap: 20px; min-height: 144px; padding: 16px 24px; margin-bottom: 16px; border-radius: 20px; }
          .profile-hero-icon { width: 72px; height: 72px; flex-basis: 72px; }
          .profile-hero-icon svg { width: 36px; height: 36px; }
          .profile-heading h1 { margin-bottom: 6px; font-size: 32px; }
          .profile-heading p { font-size: 20px; }
          .profile-actions { gap: 12px; }
          .profile-button { min-height: 56px; padding: 12px 20px; border-radius: 12px; font-size: 20px; }
          .profile-button svg { width: 24px; height: 24px; }
          .profile-layout { grid-template-columns: minmax(500px, .34fr) minmax(0, 1fr); gap: 20px; }
          .profile-overview { top: 16px; min-height: 650px; padding: 24px; border-radius: 20px; }
          .profile-overview-art { bottom: -36px; height: 120px; }
          .profile-avatar { width: 180px; height: 180px; margin-bottom: 16px; border-width: 6px; font-size: 60px; }
          .profile-overview h2 { margin-bottom: 6px; font-size: 30px; }
          .profile-designation { min-height: 28px; font-size: 20px; }
          .profile-overview-divider { margin: 18px 0 14px; }
          .profile-overview-details { gap: 8px; }
          .profile-overview-item { gap: 12px; }
          .profile-overview-icon { width: 42px; height: 42px; flex-basis: 42px; }
          .profile-overview-icon svg { width: 22px; height: 22px; }
          .profile-overview-value { font-size: 22px; }
          .profile-detail-stack { gap: 12px; }
          .profile-card { padding: 14px 18px 12px; border-radius: 18px; }
          .profile-card h2 { gap: 12px; margin: -14px -18px 4px; padding: 12px 18px; border-radius: 18px 18px 0 0; font-size: 24px; }
          .profile-card h2 svg { width: 28px; height: 28px; }
          .profile-fields::after { top: 8px; bottom: 8px; }
          .profile-row { min-height: 56px; gap: 10px; padding: 6px 12px 6px 4px; }
          .profile-row:nth-child(even) { padding-right: 4px; padding-left: 25px; }
          .profile-label, .profile-value { font-size: 22px; }
          .profile-input { padding: 8px 10px; border-radius: 8px; font-size: 20px; }
        }
        @media (max-height: 700px) {
          .los-page-wrap:has(.user-profile-page) { padding-top: 12px; padding-bottom: 12px; }
          .user-profile-page { padding: 0 12px; }
          .profile-hero { gap: 10px; min-height: 60px; padding: 8px 14px; margin-bottom: 8px; }
          .profile-hero-icon { width: 40px; height: 40px; flex-basis: 40px; }
          .profile-hero-icon svg { width: 20px; height: 20px; }
          .profile-heading h1 { margin-bottom: 2px; font-size: 18px; }
          .profile-heading p { font-size: 12px; }
          .profile-button { min-height: 32px; padding: 6px 10px; font-size: 12px; }
          .profile-button svg { width: 15px; height: 15px; }
          .profile-layout { gap: 10px; }
          .profile-overview { top: 8px; min-height: 0; padding: 14px; }
          .profile-overview-art { bottom: -20px; height: 55px; }
          .profile-avatar { width: 80px; height: 80px; margin-bottom: 8px; border-width: 3px; font-size: 27px; }
          .profile-overview h2 { margin-bottom: 2px; font-size: 16px; }
          .profile-designation { min-height: 16px; font-size: 11px; }
          .profile-overview-divider { margin: 10px 0 8px; }
          .profile-overview-details { gap: 4px; }
          .profile-overview-item { gap: 7px; }
          .profile-overview-icon { width: 24px; height: 24px; flex-basis: 24px; }
          .profile-overview-icon svg { width: 14px; height: 14px; }
          .profile-overview-value { font-size: 11px; }
          .profile-detail-stack { gap: 8px; }
          .profile-card { padding: 8px 12px 6px; border-radius: 9px; }
          .profile-card h2 { gap: 7px; margin: -8px -12px 0; padding: 7px 12px; border-radius: 9px 9px 0 0; font-size: 13px; }
          .profile-card h2 svg { width: 16px; height: 16px; }
          .profile-fields::after { top: 4px; bottom: 4px; }
          .profile-row { min-height: 28px; gap: 6px; padding: 4px 8px 4px 2px; }
          .profile-row:nth-child(even) { padding-right: 2px; padding-left: 12px; }
          .profile-label, .profile-value { font-size: 11px; }
          .profile-input { padding: 3px 5px; font-size: 11px; }
        }
      `}</style>
    </main>
  );
}
