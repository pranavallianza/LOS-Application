"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  LoaderCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import AppShell from "./AppShell";
import {
  deleteCustomerDocument,
  getCustomerDocumentFile,
  getCustomerDocuments,
  replaceCustomerDocument,
  uploadCustomerDocument,
} from "../services/customer_documents";
import { confirmAction } from '../lib/confirm';

const ACCEPTED_FILES = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const styles = `
  .customer-documents-page{min-height:100vh;padding:30px 22px 48px;background:#f4f7f8;color:#17333d;font-family:"DM Sans",sans-serif}
  .customer-documents-shell{width:min(1200px,100%);margin:0 auto}
  .customer-documents-header{display:flex;align-items:flex-start;justify-content:space-between;gap:20px;margin-bottom:22px}
  .customer-documents-eyebrow{display:flex;align-items:center;gap:7px;margin:0 0 7px;color:#42706e;font-size:11px;font-weight:750;letter-spacing:.1em;text-transform:uppercase}
  .customer-documents-title{margin:0;color:#153a43;font-size:clamp(25px,3vw,32px);font-weight:760;letter-spacing:-.04em;line-height:1.15}
  .customer-documents-subtitle{margin:8px 0 0;color:#627780;font-size:13px;line-height:1.6}
  .customer-documents-secure{display:inline-flex;align-items:center;gap:8px;padding:9px 12px;border:1px solid #d5e7e2;border-radius:999px;background:#f8fffc;color:#2e6e5a;font-size:11px;font-weight:700;white-space:nowrap}
  .customer-documents-card{border:1px solid #e1e9e9;border-radius:13px;background:#fff;box-shadow:0 4px 16px rgba(17,54,60,.035)}
  .customer-documents-search{padding:18px 20px;margin-bottom:16px}
  .customer-documents-card-title{margin:0;color:#1b3d45;font-size:14px;font-weight:750}
  .customer-documents-card-copy{margin:5px 0 0;color:#778a90;font-size:11px;line-height:1.5}
  .customer-documents-search-form{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:10px;width:100%;max-width:560px;margin-top:14px}
  .customer-documents-search-input-wrap{position:relative}
  .customer-documents-search-code-input{padding-right:40px}
  .customer-documents-search-clear{position:absolute;top:50%;right:6px;display:grid;place-items:center;width:28px;height:28px;padding:0;border:0;border-radius:5px;background:transparent;color:#71858a;cursor:pointer;transform:translateY(-50%)}
  .customer-documents-search-clear:hover:not(:disabled){background:#edf5f4;color:#147c75}
  .customer-documents-search-clear:disabled{cursor:not-allowed;opacity:.55}
  .customer-documents-field{display:grid;gap:6px;min-width:0}
  .customer-documents-field label{color:#415e64;font-size:11px;font-weight:700}
  .customer-documents-input,.customer-documents-select,.customer-documents-textarea{box-sizing:border-box;width:100%;min-height:40px;padding:9px 11px;border:1px solid #d5e0e1;border-radius:7px;background:#fff;color:#203e45;font:inherit;font-size:12px;outline:none;transition:border-color .15s,box-shadow .15s}
  .customer-documents-input:focus,.customer-documents-select:focus,.customer-documents-textarea:focus{border-color:#168078;box-shadow:0 0 0 3px rgba(22,128,120,.1)}
  .customer-documents-input::placeholder,.customer-documents-textarea::placeholder{color:#94a3a6}
  .customer-documents-textarea{min-height:40px;resize:vertical}
  .customer-documents-button{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:40px;min-height:40px;align-self:end;padding:0 14px;border:1px solid #147c75;border-radius:7px;background:#147c75;color:#fff;font:inherit;font-size:11px;font-weight:750;cursor:pointer;transition:background .15s,border-color .15s}
  .customer-documents-button:hover:not(:disabled){border-color:#0f6963;background:#0f6963}
  .customer-documents-button:disabled{opacity:.55;cursor:not-allowed}
  .customer-documents-button.secondary{border-color:#d5e1e1;background:#fff;color:#3b5e63}
  .customer-documents-button.secondary:hover:not(:disabled){border-color:#b9cecc;background:#f4faf9}
  .customer-documents-button.danger{border-color:#efd6d3;background:#fff;color:#a33d36}
  .customer-documents-button.danger:hover:not(:disabled){border-color:#e9c2bd;background:#fff5f4}
  .customer-documents-button.icon{min-width:33px;width:33px;min-height:32px;padding:0}
  .customer-documents-button.compact{min-height:31px;padding:0 9px;font-size:10px}
  .customer-documents-error,.customer-documents-notice{display:flex;align-items:flex-start;gap:8px;margin:12px 0 0;padding:10px 12px;border:1px solid;border-radius:7px;font-size:11px;line-height:1.5}
  .customer-documents-error{border-color:#efcfcc;background:#fff7f6;color:#9e342c}
  .customer-documents-notice{border-color:#cfe7d8;background:#f5fcf7;color:#28704d}
  .customer-documents-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:11px;margin:0 0 16px}
  .customer-documents-stat{display:flex;align-items:center;gap:12px;padding:14px 16px}
  .customer-documents-stat-icon{display:grid;place-items:center;flex:0 0 34px;width:34px;height:34px;border-radius:9px;background:#e8f4f2;color:#147c75}
  .customer-documents-stat-label{margin:0;color:#71858a;font-size:10px;font-weight:700}
  .customer-documents-stat-value{margin:4px 0 0;color:#1e4149;font-size:20px;font-weight:760;line-height:1}
  .customer-documents-upload{padding:18px 20px;margin-bottom:16px}
  .customer-documents-section-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;margin-bottom:14px}
  .customer-documents-upload-grid{display:grid;grid-template-columns:1.15fr 1.15fr .9fr 1.3fr auto;gap:11px;align-items:end}
  .customer-documents-file{padding:8px;border:1px dashed #cbd9d9;border-radius:7px;background:#fbfdfd;color:#547076;font-size:11px}
  .customer-documents-upload-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:10px}
  .customer-documents-help{margin:0;color:#7c8f93;font-size:10px;line-height:1.5}
  .customer-documents-list{overflow:hidden}
  .customer-documents-list-head{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 18px;border-bottom:1px solid #e8eeee}
  .customer-documents-filter{position:relative;width:min(280px,100%)}
  .customer-documents-filter svg{position:absolute;top:50%;left:10px;transform:translateY(-50%);color:#829496}
  .customer-documents-filter input{padding-left:32px}
  .customer-documents-table-wrap{overflow-x:auto}
  .customer-documents-table{width:100%;border-collapse:collapse;min-width:820px}
  .customer-documents-table th{padding:10px 12px;background:#f8fbfb;color:#72868a;font-size:9px;font-weight:750;letter-spacing:.06em;text-align:left;text-transform:uppercase;white-space:nowrap}
  .customer-documents-table td{padding:12px;border-top:1px solid #edf1f1;color:#405c62;font-size:11px;vertical-align:middle}
  .customer-documents-table tbody tr:hover{background:#fcfefe}
  .customer-documents-file-name{display:flex;align-items:center;gap:9px;min-width:190px}
  .customer-documents-file-icon{display:grid;place-items:center;flex:0 0 30px;width:30px;height:30px;border-radius:7px;background:#edf5f4;color:#2c7770}
  .customer-documents-file-title{max-width:230px;overflow:hidden;color:#23464e;font-size:11px;font-weight:700;text-overflow:ellipsis;white-space:nowrap}
  .customer-documents-file-subtitle{margin-top:3px;color:#8a9a9d;font-size:9px}
  .customer-documents-type{display:inline-flex;padding:4px 7px;border:1px solid #e2ebea;border-radius:5px;background:#f8fbfb;color:#4d686d;font-size:9px;font-weight:700}
  .customer-documents-row-actions{display:flex;justify-content:flex-end;gap:5px}
  .customer-documents-empty{padding:42px 18px;text-align:center}
  .customer-documents-empty-icon{display:grid;place-items:center;width:42px;height:42px;margin:0 auto 10px;border-radius:12px;background:#eff6f5;color:#378078}
  .customer-documents-empty h3{margin:0;color:#2b4d53;font-size:13px}
  .customer-documents-empty p{max-width:440px;margin:6px auto 0;color:#819295;font-size:11px;line-height:1.6}
  .customer-documents-loading{display:flex;align-items:center;justify-content:center;gap:8px;padding:35px;color:#657c80;font-size:11px}
  .customer-documents-footer{display:flex;align-items:flex-start;gap:8px;margin:12px 2px 0;color:#7b8c90;font-size:9px;line-height:1.5}
  .customer-documents-modal-backdrop{position:fixed;inset:0;z-index:1200;display:grid;place-items:center;padding:18px;background:rgba(13,36,41,.55)}
  .customer-documents-modal{display:flex;width:min(820px,100%);height:min(720px,90vh);flex-direction:column;overflow:hidden;border:1px solid #dce8e7;border-radius:12px;background:#fff;box-shadow:0 20px 60px rgba(10,33,38,.3)}
  .customer-documents-modal-head{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:13px 16px;border-bottom:1px solid #e7eeee}
  .customer-documents-modal-title{margin:0;color:#1d4149;font-size:13px;font-weight:750;overflow-wrap:anywhere}
  .customer-documents-modal-subtitle{margin:4px 0 0;color:#809194;font-size:10px}
  .customer-documents-modal-body{display:grid;flex:1;min-height:0;place-items:center;overflow:auto;background:#f2f6f6}
  .customer-documents-modal-body img{display:block;max-width:100%;max-height:100%;object-fit:contain}
  .customer-documents-modal-body iframe{width:100%;height:100%;border:0;background:#fff}
  .customer-documents-modal-fallback{max-width:420px;padding:25px;color:#647a7e;font-size:12px;line-height:1.6;text-align:center}
  .customer-documents-replace-modal{width:min(560px,100%);height:auto;max-height:90vh}
  .customer-documents-replace-body{display:grid;gap:13px;overflow:auto;padding:17px}
  .customer-documents-modal-actions{display:flex;justify-content:flex-end;gap:8px;padding:12px 16px;border-top:1px solid #e7eeee}
  .customer-documents-spin{animation:customer-documents-spin 1s linear infinite}
  @keyframes customer-documents-spin{to{transform:rotate(360deg)}}
  @media(max-width:900px){.customer-documents-upload-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.customer-documents-upload-grid .customer-documents-submit{grid-column:span 2}}
  @media(max-width:640px){.customer-documents-page{padding:22px 12px 35px}.customer-documents-header{flex-direction:column}.customer-documents-search,.customer-documents-upload{padding:15px}.customer-documents-search-form{grid-template-columns:1fr;max-width:none}.customer-documents-search-form .customer-documents-button{justify-self:start}.customer-documents-summary{gap:7px}.customer-documents-stat{gap:8px;padding:11px 9px}.customer-documents-stat-icon{flex-basis:29px;width:29px;height:29px}.customer-documents-stat-value{font-size:17px}.customer-documents-upload-grid{grid-template-columns:1fr}.customer-documents-upload-grid .customer-documents-submit{grid-column:auto}.customer-documents-list-head{align-items:flex-start;flex-direction:column}.customer-documents-filter{width:100%}.customer-documents-upload-foot{align-items:flex-start;flex-direction:column}}
`;

function firstValue(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== "") ?? "";
}

function normalizeDocument(record, index) {
  const documentType = record?.documentType;
  const typeName = typeof documentType === "object"
    ? firstValue(documentType.name, documentType.label, documentType.description)
    : documentType;
  const documentId = firstValue(
    record?.documentId,
    record?.document_id,
    record?.id,
    record?.docId,
  );
  const fileName = firstValue(
    record?.fileName,
    record?.file_name,
    record?.originalFileName,
    record?.original_filename,
    record?.name,
  );

  return {
    ...record,
    id: documentId,
    typeCode: firstValue(
      record?.documentTypeCode,
      record?.document_type_code,
      typeof documentType === "object" ? documentType.code : "",
    ),
    typeName: firstValue(
      record?.documentTypeName,
      record?.document_type_name,
      typeName,
      "Customer document",
    ),
    fileName: fileName || `Document ${index + 1}`,
    expiryDate: firstValue(record?.expiryDate, record?.expiry_date),
    remarks: firstValue(record?.remarks, record?.description),
    uploadedAt: firstValue(
      record?.uploadedAt,
      record?.uploaded_at,
      record?.createdAt,
      record?.created_at,
    ),
  };
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

function validateSelectedFile(file) {
  if (!file) return "Choose a document file.";
  if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type)) {
    return "Only PDF, JPG, and PNG documents are supported.";
  }
  if (file.size > MAX_FILE_SIZE) return "The document must be 5 MB or smaller.";
  return "";
}

function getErrorText(error, fallback) {
  return error instanceof Error ? error.message : fallback;
}

function saveBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName || "customer-document";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function CustomerDocumentManagement() {
  const [customerCodeInput, setCustomerCodeInput] = useState("");
  const [loadedCustomerCode, setLoadedCustomerCode] = useState("");
  const [documents, setDocuments] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeDocumentAction, setActiveDocumentAction] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [documentFilter, setDocumentFilter] = useState("");
  const [uploadForm, setUploadForm] = useState({
    documentTypeCode: "",
    expiryDate: "",
    remarks: "",
    file: null,
  });
  const [replaceTarget, setReplaceTarget] = useState(null);
  const [replaceForm, setReplaceForm] = useState({
    file: null,
    documentTypeCode: "",
    expiryDate: "",
    remarks: "",
  });
  const [previewDocument, setPreviewDocument] = useState(null);

  const normalizedDocuments = useMemo(
    () => documents.map(normalizeDocument),
    [documents],
  );
  const filteredDocuments = useMemo(() => {
    const query = documentFilter.trim().toLowerCase();
    if (!query) return normalizedDocuments;
    return normalizedDocuments.filter((document) =>
      [
        document.fileName,
        document.typeName,
        document.typeCode,
        document.remarks,
      ].some((value) => String(value || "").toLowerCase().includes(query)),
    );
  }, [documentFilter, normalizedDocuments]);

  useEffect(() => {
    if (!previewDocument?.url) return undefined;
    return () => URL.revokeObjectURL(previewDocument.url);
  }, [previewDocument]);

  async function handleSearch(event) {
    event.preventDefault();
    const customerCode = customerCodeInput.trim();
    if (!customerCode) {
      setError("Enter a customer code to view its documents.");
      setNotice("");
      return;
    }

    setSearchLoading(true);
    setError("");
    setNotice("");
    setDocuments([]);
    setLoadedCustomerCode("");
    setDocumentFilter("");
    try {
      const result = await getCustomerDocuments(customerCode);
      setDocuments(result);
      setLoadedCustomerCode(customerCode);
    } catch (searchError) {
      setError(getErrorText(searchError, "Unable to load customer documents."));
    } finally {
      setSearchLoading(false);
    }
  }

  function handleClearSearch() {
    setCustomerCodeInput("");
    setLoadedCustomerCode("");
    setDocuments([]);
    setDocumentFilter("");
    setError("");
    setNotice("");
    setPreviewDocument(null);
  }

  async function runDocumentMutation(successMessage, request) {
    if (!loadedCustomerCode) return false;
    setSaving(true);
    setError("");
    setNotice("");

    try {
      await request();
    } catch (requestError) {
      setError(getErrorText(requestError, "The document operation failed."));
      setSaving(false);
      return false;
    }

    try {
      const result = await getCustomerDocuments(loadedCustomerCode);
      setDocuments(result);
      setNotice(successMessage);
      setSaving(false);
      return true;
    } catch (refreshError) {
      setError(
        `The change was saved, but the document list could not be refreshed: ${getErrorText(refreshError, "Please refresh the list.")}`,
      );
      setSaving(false);
      return false;
    }
  }

  async function handleUpload(event) {
    event.preventDefault();
    const fileError = validateSelectedFile(uploadForm.file);
    if (fileError) {
      setError(fileError);
      setNotice("");
      return;
    }
    if (!uploadForm.documentTypeCode.trim()) {
      setError("Enter the document type code to upload a new document.");
      setNotice("");
      return;
    }

    const completed = await runDocumentMutation(
      "Document uploaded successfully.",
      () => uploadCustomerDocument(loadedCustomerCode, uploadForm),
    );
    if (completed) {
      setUploadForm({ documentTypeCode: "", expiryDate: "", remarks: "", file: null });
      const fileInput = document.getElementById("customer-document-upload-file");
      if (fileInput) fileInput.value = "";
    }
  }

  async function handleReplace(event) {
    event.preventDefault();
    const fileError = validateSelectedFile(replaceForm.file);
    if (fileError) {
      setError(fileError);
      setNotice("");
      return;
    }

    const completed = await runDocumentMutation(
      "Document replaced successfully.",
      () => replaceCustomerDocument(
        loadedCustomerCode,
        replaceTarget.id,
        replaceForm,
      ),
    );
    if (completed) setReplaceTarget(null);
  }

  async function handleDelete(document) {
    if (!document.id) {
      setError("This document has no ID, so it cannot be deleted.");
      return;
    }
    const confirmed = await confirmAction({
      title: 'Delete document',
      message: `Delete "${document.fileName}" from customer ${loadedCustomerCode}? This action cannot be undone.`,
      confirmLabel: 'Delete',
      tone: 'danger',
    });
    if (!confirmed) return;

    await runDocumentMutation(
      "Document deleted successfully.",
      () => deleteCustomerDocument(loadedCustomerCode, document.id),
    );
  }

  async function handleView(document) {
    if (!document.id) {
      setError("This document has no ID, so it cannot be opened.");
      return;
    }
    setError("");
    setNotice("");
    setActiveDocumentAction(`view-${document.id}`);
    try {
      const result = await getCustomerDocumentFile(
        loadedCustomerCode,
        document.id,
        "view",
      );
      const url = URL.createObjectURL(result.blob);
      setPreviewDocument({
        ...result,
        url,
        fileName: result.fileName || document.fileName,
        document,
      });
    } catch (viewError) {
      setError(getErrorText(viewError, "Unable to open the document."));
    } finally {
      setActiveDocumentAction("");
    }
  }

  async function handleDownload(document) {
    if (!document.id) {
      setError("This document has no ID, so it cannot be downloaded.");
      return;
    }
    setError("");
    setNotice("");
    setActiveDocumentAction(`download-${document.id}`);
    try {
      const result = await getCustomerDocumentFile(
        loadedCustomerCode,
        document.id,
        "download",
      );
      saveBlob(result.blob, result.fileName || document.fileName);
    } catch (downloadError) {
      setError(getErrorText(downloadError, "Unable to download the document."));
    } finally {
      setActiveDocumentAction("");
    }
  }

  function openReplaceDialog(document) {
    setReplaceTarget(document);
    setReplaceForm({ file: null, documentTypeCode: "", expiryDate: "", remarks: "" });
    setError("");
    setNotice("");
  }

  return (
    <AppShell>
      <div className="customer-documents-page">
        <style>{styles}</style>
        <main className="customer-documents-shell">
          <header className="customer-documents-header">
            <div>
              <p className="customer-documents-eyebrow">
                <FileText size={13} aria-hidden="true" />
                Customer servicing / documents
              </p>
              <h1 className="customer-documents-title">Document Management</h1>
              <p className="customer-documents-subtitle">
                Retrieve and securely manage customer documents, including upload,
                replacement, preview, download, and deletion.
              </p>
            </div>
            <div className="customer-documents-secure">
              <ShieldCheck size={15} aria-hidden="true" />
              Authorized access
            </div>
          </header>

          <section className="customer-documents-card customer-documents-search">
            <h2 className="customer-documents-card-title">Find customer documents</h2>
            <p className="customer-documents-card-copy">
              Search using the customer code registered in the loan system.
            </p>
            <form className="customer-documents-search-form" onSubmit={handleSearch}>
              <div className="customer-documents-field">
                <label htmlFor="customer-document-code">Customer code</label>
                <div className="customer-documents-search-input-wrap">
                  <input
                    id="customer-document-code"
                    className="customer-documents-input customer-documents-search-code-input"
                    value={customerCodeInput}
                    onChange={(event) => setCustomerCodeInput(event.target.value)}
                    placeholder="Enter customer code"
                    autoComplete="off"
                    required
                  />
                  {customerCodeInput && (
                    <button
                      className="customer-documents-search-clear"
                      type="button"
                      onClick={handleClearSearch}
                      aria-label="Clear customer document search"
                      title="Clear search"
                      disabled={searchLoading || saving}
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
              <button
                className="customer-documents-button"
                type="submit"
                disabled={searchLoading || saving}
              >
                {searchLoading
                  ? <LoaderCircle size={15} className="customer-documents-spin" />
                  : <Search size={15} />}
                {searchLoading ? "Loading documents…" : "Search customer"}
              </button>
            </form>
            {error && !replaceTarget && (
              <div className="customer-documents-error" role="alert">
                <AlertCircle size={15} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}
            {notice && (
              <div className="customer-documents-notice" role="status">
                <CheckCircle2 size={15} aria-hidden="true" />
                <span>{notice}</span>
              </div>
            )}
          </section>

          {!loadedCustomerCode ? (
            <section className="customer-documents-card customer-documents-empty">
              <div className="customer-documents-empty-icon">
                <Search size={20} aria-hidden="true" />
              </div>
              <h3>{searchLoading ? "Retrieving customer documents" : "Search for a customer to get started"}</h3>
              <p>
                Enter a customer code above to securely retrieve the documents
                associated with that customer.
              </p>
              {searchLoading && (
                <div className="customer-documents-loading" aria-live="polite">
                  <LoaderCircle size={15} className="customer-documents-spin" />
                  Contacting the document service…
                </div>
              )}
            </section>
          ) : (
            <>
              <section className="customer-documents-summary" aria-label="Document summary">
                <div className="customer-documents-card customer-documents-stat">
                  <span className="customer-documents-stat-icon"><FileText size={17} /></span>
                  <div>
                    <p className="customer-documents-stat-label">Customer code</p>
                    <p className="customer-documents-stat-value" style={{ fontSize: 14 }}>{loadedCustomerCode}</p>
                  </div>
                </div>
                <div className="customer-documents-card customer-documents-stat">
                  <span className="customer-documents-stat-icon"><CheckCircle2 size={17} /></span>
                  <div>
                    <p className="customer-documents-stat-label">Documents on file</p>
                    <p className="customer-documents-stat-value">{normalizedDocuments.length}</p>
                  </div>
                </div>
                <div className="customer-documents-card customer-documents-stat">
                  <span className="customer-documents-stat-icon"><ShieldCheck size={17} /></span>
                  <div>
                    <p className="customer-documents-stat-label">Access status</p>
                    <p className="customer-documents-stat-value" style={{ fontSize: 14, color: "#28704d" }}>Authorized</p>
                  </div>
                </div>
              </section>

              <section className="customer-documents-card customer-documents-upload">
                <div className="customer-documents-section-head">
                  <div>
                    <h2 className="customer-documents-card-title">Upload a document</h2>
                    <p className="customer-documents-card-copy">
                      Add a new document to customer {loadedCustomerCode}.
                    </p>
                  </div>
                </div>
                <form onSubmit={handleUpload}>
                  <div className="customer-documents-upload-grid">
                    <div className="customer-documents-field">
                      <label htmlFor="customer-document-type-code">Document type code <span aria-hidden="true">*</span></label>
                      <input
                        id="customer-document-type-code"
                        className="customer-documents-input"
                        value={uploadForm.documentTypeCode}
                        onChange={(event) => setUploadForm((current) => ({ ...current, documentTypeCode: event.target.value }))}
                        placeholder="e.g. 1002401"
                        required
                      />
                    </div>
                    <div className="customer-documents-field">
                      <label htmlFor="customer-document-upload-file">Document file <span aria-hidden="true">*</span></label>
                      <input
                        id="customer-document-upload-file"
                        className="customer-documents-file"
                        type="file"
                        accept={ACCEPTED_FILES}
                        onChange={(event) => setUploadForm((current) => ({ ...current, file: event.target.files?.[0] || null }))}
                        required
                      />
                    </div>
                    <div className="customer-documents-field">
                      <label htmlFor="customer-document-expiry">Expiry date</label>
                      <input
                        id="customer-document-expiry"
                        className="customer-documents-input"
                        type="date"
                        value={uploadForm.expiryDate}
                        onChange={(event) => setUploadForm((current) => ({ ...current, expiryDate: event.target.value }))}
                      />
                    </div>
                    <div className="customer-documents-field">
                      <label htmlFor="customer-document-remarks">Remarks</label>
                      <input
                        id="customer-document-remarks"
                        className="customer-documents-input"
                        value={uploadForm.remarks}
                        onChange={(event) => setUploadForm((current) => ({ ...current, remarks: event.target.value }))}
                        placeholder="Optional notes"
                        maxLength={500}
                      />
                    </div>
                    <button className="customer-documents-button customer-documents-submit" type="submit" disabled={saving}>
                      {saving
                        ? <LoaderCircle size={14} className="customer-documents-spin" />
                        : <Upload size={14} />}
                      Upload
                    </button>
                  </div>
                  <div className="customer-documents-upload-foot">
                    <p className="customer-documents-help">
                      PDF, JPG, or PNG · Maximum file size 5 MB · Type code is required for new uploads.
                    </p>
                  </div>
                </form>
              </section>

              <section className="customer-documents-card customer-documents-list">
                <div className="customer-documents-list-head">
                  <div>
                    <h2 className="customer-documents-card-title">Customer documents</h2>
                    <p className="customer-documents-card-copy">
                      {filteredDocuments.length} of {normalizedDocuments.length} document{normalizedDocuments.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="customer-documents-filter">
                    <Search size={14} aria-hidden="true" />
                    <input
                      className="customer-documents-input"
                      value={documentFilter}
                      onChange={(event) => setDocumentFilter(event.target.value)}
                      placeholder="Filter by file, type, or remarks"
                      aria-label="Filter customer documents"
                    />
                  </div>
                </div>
                {searchLoading ? (
                  <div className="customer-documents-loading">
                    <LoaderCircle size={15} className="customer-documents-spin" />
                    Refreshing document list…
                  </div>
                ) : filteredDocuments.length === 0 ? (
                  <div className="customer-documents-empty">
                    <div className="customer-documents-empty-icon"><FileText size={20} /></div>
                    <h3>{normalizedDocuments.length ? "No matching documents" : "No documents found"}</h3>
                    <p>
                      {normalizedDocuments.length
                        ? "Try a different search term."
                        : "There are no documents for this customer yet. Use the upload form above to add one."}
                    </p>
                  </div>
                ) : (
                  <div className="customer-documents-table-wrap">
                    <table className="customer-documents-table">
                      <thead>
                        <tr>
                          <th scope="col">Document</th>
                          <th scope="col">Type code</th>
                          <th scope="col">Expiry date</th>
                          <th scope="col">Remarks</th>
                          <th scope="col">Uploaded</th>
                          <th scope="col" style={{ textAlign: "right" }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredDocuments.map((document, index) => {
                          const rowBusy = Boolean(activeDocumentAction) || saving;
                          return (
                            <tr key={document.id || `${document.fileName}-${index}`}>
                              <td>
                                <div className="customer-documents-file-name">
                                  <span className="customer-documents-file-icon"><FileText size={15} /></span>
                                  <div>
                                    <div className="customer-documents-file-title" title={document.fileName}>{document.fileName}</div>
                                    <div className="customer-documents-file-subtitle">{document.typeName}</div>
                                  </div>
                                </div>
                              </td>
                              <td><span className="customer-documents-type">{document.typeCode || "—"}</span></td>
                              <td>{document.expiryDate ? <span><CalendarDays size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />{formatDate(document.expiryDate)}</span> : "—"}</td>
                              <td title={document.remarks}>{document.remarks || "—"}</td>
                              <td>{formatDate(document.uploadedAt)}</td>
                              <td>
                                <div className="customer-documents-row-actions">
                                  <button
                                    className="customer-documents-button secondary compact"
                                    type="button"
                                    onClick={() => handleView(document)}
                                    disabled={rowBusy || !document.id}
                                    title="View document"
                                  >
                                    {activeDocumentAction === `view-${document.id}`
                                      ? <LoaderCircle size={12} className="customer-documents-spin" />
                                      : <Eye size={12} />}
                                    View
                                  </button>
                                  <button
                                    className="customer-documents-button secondary icon"
                                    type="button"
                                    onClick={() => handleDownload(document)}
                                    disabled={rowBusy || !document.id}
                                    aria-label={`Download ${document.fileName}`}
                                    title="Download document"
                                  >
                                    {activeDocumentAction === `download-${document.id}`
                                      ? <LoaderCircle size={13} className="customer-documents-spin" />
                                      : <Download size={13} />}
                                  </button>
                                  <button
                                    className="customer-documents-button secondary compact"
                                    type="button"
                                    onClick={() => openReplaceDialog(document)}
                                    data-no-confirm=""
                                    disabled={rowBusy || !document.id}
                                    title="Replace document"
                                  >
                                    <RefreshCw size={11} />
                                    Replace
                                  </button>
                                  <button
                                    className="customer-documents-button danger icon"
                                    type="button"
                                    onClick={() => handleDelete(document)}
                                    data-no-confirm=""
                                    disabled={rowBusy || !document.id}
                                    aria-label={`Delete ${document.fileName}`}
                                    title="Delete document"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
              <p className="customer-documents-footer">
                <ShieldCheck size={13} aria-hidden="true" />
                Document actions are authenticated and performed against the selected customer. Deletion is permanent; verify the customer code and document before confirming.
              </p>
            </>
          )}
        </main>

        {previewDocument && (
          <div
            className="customer-documents-modal-backdrop"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setPreviewDocument(null);
            }}
          >
            <section
              className="customer-documents-modal"
              role="dialog"
              aria-modal="true"
              aria-label={`Preview ${previewDocument.fileName}`}
            >
              <header className="customer-documents-modal-head">
                <div>
                  <h2 className="customer-documents-modal-title">{previewDocument.fileName}</h2>
                  <p className="customer-documents-modal-subtitle">
                    {previewDocument.document.typeName} · Customer {loadedCustomerCode}
                  </p>
                </div>
                <button
                  className="customer-documents-button secondary icon"
                  type="button"
                  onClick={() => setPreviewDocument(null)}
                  aria-label="Close preview"
                >
                  <X size={15} />
                </button>
              </header>
              <div className="customer-documents-modal-body">
                {previewDocument.contentType?.startsWith("image/") ? (
                  <img src={previewDocument.url} alt={previewDocument.fileName} />
                ) : previewDocument.contentType === "application/pdf"
                  || previewDocument.fileName.toLowerCase().endsWith(".pdf") ? (
                    <iframe src={previewDocument.url} title={`Preview ${previewDocument.fileName}`} />
                  ) : (
                    <div className="customer-documents-modal-fallback">
                      Preview is unavailable for this file type. Download the file to open it.
                    </div>
                  )}
              </div>
              <footer className="customer-documents-modal-actions">
                <button
                  className="customer-documents-button secondary"
                  type="button"
                  onClick={() => setPreviewDocument(null)}
                >
                  Close
                </button>
                <button
                  className="customer-documents-button"
                  type="button"
                  onClick={() => saveBlob(previewDocument.blob, previewDocument.fileName)}
                >
                  <Download size={14} />
                  Download
                </button>
              </footer>
            </section>
          </div>
        )}

        {replaceTarget && (
          <div
            className="customer-documents-modal-backdrop"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !saving) setReplaceTarget(null);
            }}
          >
            <section
              className="customer-documents-modal customer-documents-replace-modal"
              role="dialog"
              aria-modal="true"
              aria-label={`Replace ${replaceTarget.fileName}`}
            >
              <header className="customer-documents-modal-head">
                <div>
                  <h2 className="customer-documents-modal-title">Replace document</h2>
                  <p className="customer-documents-modal-subtitle">
                    {replaceTarget.fileName} · Leave optional fields blank to retain existing values.
                  </p>
                </div>
                <button
                  className="customer-documents-button secondary icon"
                  type="button"
                  onClick={() => setReplaceTarget(null)}
                  disabled={saving}
                  aria-label="Close replace form"
                >
                  <X size={15} />
                </button>
              </header>
              <form onSubmit={handleReplace}>
                <div className="customer-documents-replace-body">
                  <div className="customer-documents-field">
                    <label htmlFor="customer-document-replacement-file">Replacement file <span aria-hidden="true">*</span></label>
                    <input
                      id="customer-document-replacement-file"
                      className="customer-documents-file"
                      type="file"
                      accept={ACCEPTED_FILES}
                      onChange={(event) => setReplaceForm((current) => ({ ...current, file: event.target.files?.[0] || null }))}
                      required
                    />
                  </div>
                  <div className="customer-documents-field">
                    <label htmlFor="customer-document-replacement-type">Document type code</label>
                    <input
                      id="customer-document-replacement-type"
                      className="customer-documents-input"
                      value={replaceForm.documentTypeCode}
                      onChange={(event) => setReplaceForm((current) => ({ ...current, documentTypeCode: event.target.value }))}
                      placeholder={replaceTarget.typeCode || "Keep existing type"}
                    />
                  </div>
                  <div className="customer-documents-field">
                    <label htmlFor="customer-document-replacement-expiry">Expiry date</label>
                    <input
                      id="customer-document-replacement-expiry"
                      className="customer-documents-input"
                      type="date"
                      value={replaceForm.expiryDate}
                      onChange={(event) => setReplaceForm((current) => ({ ...current, expiryDate: event.target.value }))}
                    />
                  </div>
                  <div className="customer-documents-field">
                    <label htmlFor="customer-document-replacement-remarks">Remarks</label>
                    <textarea
                      id="customer-document-replacement-remarks"
                      className="customer-documents-textarea"
                      value={replaceForm.remarks}
                      onChange={(event) => setReplaceForm((current) => ({ ...current, remarks: event.target.value }))}
                      placeholder="Leave blank to keep existing remarks"
                      maxLength={500}
                    />
                  </div>
                  <p className="customer-documents-help">PDF, JPG, or PNG · Maximum file size 5 MB.</p>
                  {error && (
                    <div className="customer-documents-error" role="alert">
                      <AlertCircle size={15} aria-hidden="true" />
                      <span>{error}</span>
                    </div>
                  )}
                </div>
                <footer className="customer-documents-modal-actions">
                  <button
                    className="customer-documents-button secondary"
                    type="button"
                    onClick={() => setReplaceTarget(null)}
                    disabled={saving}
                  >
                    Cancel
                  </button>
                  <button className="customer-documents-button" type="submit" disabled={saving}>
                    {saving
                      ? <LoaderCircle size={14} className="customer-documents-spin" />
                      : <RefreshCw size={13} />}
                    Replace document
                  </button>
                </footer>
              </form>
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}
