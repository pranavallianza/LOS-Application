import axios from "axios";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
const API_PATH = /\/api(?:\/v\d+)?$/i.test(API_BASE_URL || "")
  ? `${API_BASE_URL}/rbac`
  : `${API_BASE_URL}/api/rbac`;

function getBankCode() {
  const configuredCode = process.env.NEXT_PUBLIC_BANK_CODE?.trim();
  if (configuredCode) return configuredCode;

  if (typeof window !== "undefined") {
    try {
      const authData = JSON.parse(window.localStorage.getItem("authData") || "{}");
      const bankCode = authData?.bankCode
        || authData?.bank_code
        || authData?.user?.bankCode
        || authData?.user?.bank_code;
      if (typeof bankCode === "string" && bankCode.trim()) return bankCode.trim();
    } catch {
      return "SBI001";
    }
  }

  return "SBI001";
}

function getHeaders() {
  const headers = {
    Accept: "application/json",
    "Content-Type": "application/json",
    "X-Bank-Code": getBankCode(),
  };

  if (typeof window !== "undefined") {
    const authData = JSON.parse(window.localStorage.getItem("authData") || "{}");
    if (typeof authData?.accessToken === "string" && authData.accessToken) {
      headers.Authorization = `Bearer ${authData.accessToken}`;
    }
  }

  return headers;
}

function getErrorMessage(error, fallback) {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message || error.response?.data?.error;
    if (typeof message === "string" && message.trim()) return message;
    if (!error.response) {
      return "Unable to reach the role access service. Check your connection and try again.";
    }
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

async function request(method, path, data) {
  if (!API_BASE_URL) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured.");
  }

  try {
    const response = await axios({
      method,
      url: `${API_PATH}${path}`,
      data,
      headers: getHeaders(),
    });

    if (response.data?.success === false) {
      throw new Error(response.data.message || response.data.error || "The role access request failed.");
    }

    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "The role access request failed."));
  }
}

export function getRoles() {
  return request("GET", "/roles");
}

export function getRolePermissions(roleId) {
  if (roleId === undefined || roleId === null || String(roleId).trim() === "") {
    throw new Error("Role ID is required.");
  }
  return request("GET", `/permissions?roleId=${encodeURIComponent(String(roleId).trim())}`);
}

export function getAvailablePermissions(roleId) {
  if (roleId === undefined || roleId === null || String(roleId).trim() === "") {
    return request("GET", "/permissions");
  }
  return request("GET", `/permissions?roleId=${encodeURIComponent(String(roleId).trim())}`);
}

export function createRolePermissions(payload) {
  return request("POST", "/roles/permissions", payload);
}

export function updateRolePermissions(payload) {
  return request("PUT", "/roles/permissions", payload);
}
