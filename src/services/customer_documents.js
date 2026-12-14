import axios from "axios";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
const MAX_DOCUMENT_SIZE = 5 * 1024 * 1024;
const ALLOWED_DOCUMENT_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

function getAuthHeaders() {
  const storedAuthData = window.localStorage.getItem("authData");
  if (!storedAuthData) {
    throw new Error("Your session is unavailable. Please sign in again.");
  }

  let authData;
  try {
    authData = JSON.parse(storedAuthData);
  } catch {
    throw new Error("Your session is invalid. Please sign in again.");
  }

  if (!authData?.accessToken) {
    throw new Error("Your session has expired. Please sign in again.");
  }

  const headers = {
    Accept: "application/json",
    Authorization: `Bearer ${authData.accessToken}`,
  };
  const bankCode = process.env.NEXT_PUBLIC_BANK_CODE?.trim()
    || authData?.bankCode
    || authData?.bank_code
    || authData?.user?.bankCode
    || authData?.user?.bank_code;
  if (bankCode) headers["X-Bank-Code"] = String(bankCode).trim();
  return headers;
}

function getCustomerDocumentsUrl(customerCode) {
  if (!API_BASE_URL) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured.");
  }

  if (typeof customerCode !== "string" || !customerCode.trim()) {
    throw new Error("Enter a customer code to continue.");
  }

  return `${API_BASE_URL}/api/customers/${encodeURIComponent(customerCode.trim())}/documents`;
}

function getDocumentUrl(customerCode, documentId, action = "") {
  if (documentId === undefined || documentId === null || String(documentId).trim() === "") {
    throw new Error("The document ID is missing.");
  }

  const baseUrl = `${getCustomerDocumentsUrl(customerCode)}/${encodeURIComponent(String(documentId))}`;
  return action ? `${baseUrl}/${action}` : baseUrl;
}

function getDocumentsList(result) {
  if (result?.success === false) {
    throw new Error(result.message || result.error || "Unable to load customer documents.");
  }
  const candidates = [
    result,
    result?.data,
    result?.documents,
    result?.items,
    result?.content,
    result?.data?.documents,
    result?.data?.items,
    result?.data?.content,
  ];
  const documents = candidates.find(Array.isArray);
  if (!documents) {
    throw new Error("The document service returned an unsupported document list.");
  }
  return documents;
}

function ensureSuccessfulResponse(result, fallback) {
  if (result?.success === false) {
    throw new Error(result.message || result.error || fallback);
  }
  return result;
}

async function getErrorMessage(error, fallback) {
  if (!axios.isAxiosError(error)) {
    return error instanceof Error ? error.message : fallback;
  }

  let responseData = error.response?.data;
  if (typeof Blob !== "undefined" && responseData instanceof Blob) {
    const responseText = await responseData.text();
    try {
      responseData = JSON.parse(responseText);
    } catch {
      responseData = null;
    }
  } else if (typeof responseData === "string") {
    try {
      responseData = JSON.parse(responseData);
    } catch {
      responseData = null;
    }
  }

  const message = responseData?.message || responseData?.error;
  if (typeof message === "string" && message.trim()) return message;
  if (!error.response) {
    return "Unable to reach the customer document service. Check your connection and try again.";
  }
  return fallback;
}

async function requestWithMessage(request, fallback) {
  try {
    return await request();
  } catch (error) {
    throw new Error(await getErrorMessage(error, fallback));
  }
}

function validateDocumentFile(file) {
  if (!(file instanceof File)) {
    throw new Error("Choose a document file to continue.");
  }
  if (!ALLOWED_DOCUMENT_TYPES.has(file.type)) {
    throw new Error("Only PDF, JPG, and PNG documents are supported.");
  }
  if (file.size > MAX_DOCUMENT_SIZE) {
    throw new Error("The document must be 5 MB or smaller.");
  }
}

function createDocumentFormData({ file, documentTypeCode, expiryDate, remarks }) {
  validateDocumentFile(file);
  const formData = new FormData();
  formData.append("file", file);

  if (documentTypeCode?.trim()) {
    formData.append("documentTypeCode", documentTypeCode.trim());
  }
  if (expiryDate) formData.append("expiryDate", expiryDate);
  if (remarks?.trim()) formData.append("remarks", remarks.trim());

  return formData;
}

export async function getCustomerDocuments(customerCode, signal) {
  return requestWithMessage(async () => {
    const response = await axios.get(getCustomerDocumentsUrl(customerCode), {
      headers: getAuthHeaders(),
      signal,
    });
    return getDocumentsList(response.data);
  }, "Unable to load customer documents.");
}

export async function uploadCustomerDocument(customerCode, document) {
  if (!document.documentTypeCode?.trim()) {
    throw new Error("Enter the document type code to upload a new document.");
  }

  return requestWithMessage(async () => {
    const response = await axios.post(
      getCustomerDocumentsUrl(customerCode),
      createDocumentFormData(document),
      { headers: getAuthHeaders() },
    );
    return ensureSuccessfulResponse(response.data, "Unable to upload the document.");
  }, "Unable to upload the document.");
}

export async function replaceCustomerDocument(customerCode, documentId, document) {
  return requestWithMessage(async () => {
    const response = await axios.post(
      getDocumentUrl(customerCode, documentId),
      createDocumentFormData(document),
      { headers: getAuthHeaders() },
    );
    return ensureSuccessfulResponse(response.data, "Unable to replace the document.");
  }, "Unable to replace the document.");
}

export async function deleteCustomerDocument(customerCode, documentId) {
  return requestWithMessage(async () => {
    const response = await axios.delete(getDocumentUrl(customerCode, documentId), {
      headers: getAuthHeaders(),
    });
    return ensureSuccessfulResponse(response.data, "Unable to delete the document.");
  }, "Unable to delete the document.");
}

export async function getCustomerDocumentFile(customerCode, documentId, action) {
  if (!["view", "download"].includes(action)) {
    throw new Error("Choose a supported document action.");
  }

  return requestWithMessage(async () => {
    const response = await axios.get(
      getDocumentUrl(customerCode, documentId, action),
      {
        headers: { ...getAuthHeaders(), Accept: "*/*" },
        responseType: "blob",
      },
    );
    return {
      blob: response.data,
      contentType: response.headers["content-type"] || response.data.type,
      fileName: getFileName(response.headers["content-disposition"]),
    };
  }, action === "view" ? "Unable to open the document." : "Unable to download the document.");
}

function getFileName(contentDisposition = "") {
  const encodedName = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const quotedName = contentDisposition.match(/filename="?([^";]+)"?/i)?.[1];
  let fileName = quotedName || "";
  if (encodedName) {
    try {
      fileName = decodeURIComponent(encodedName);
    } catch {
      fileName = quotedName || "";
    }
  }
  return fileName.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim();
}
