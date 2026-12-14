import axios from "axios";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");

function getAuthHeaders() {
  const headers = { Accept: "application/json" };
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

  if (typeof authData?.accessToken !== "string" || !authData.accessToken) {
    throw new Error("Your session has expired. Please sign in again.");
  }

  headers.Authorization = `Bearer ${authData.accessToken}`;
  const bankCode =
    process.env.NEXT_PUBLIC_BANK_CODE?.trim() ||
    authData.bankCode ||
    authData.bank_code ||
    authData.user?.bankCode ||
    authData.user?.bank_code;
  if (typeof bankCode === "string" && bankCode.trim()) {
    headers["X-Bank-Code"] = bankCode.trim();
  }

  return headers;
}

async function getDashboardData(endpoint, fallbackMessage) {
  if (!API_BASE_URL) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured.");
  }

  try {
    const response = await axios.get(`${API_BASE_URL}/api/dashboard/${endpoint}`, {
      headers: getAuthHeaders(),
    });
    const result = response.data;

    if (result?.success === false) {
      throw new Error(result.message || result.error || fallbackMessage);
    }

    return result?.data ?? result;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const message = error.response?.data?.message || error.response?.data?.error;
      if (typeof message === "string" && message.trim()) {
        throw new Error(message);
      }
      if (!error.response) {
        throw new Error("Unable to reach the dashboard service. Check your connection and try again.");
      }
    }

    throw new Error(error instanceof Error ? error.message : fallbackMessage);
  }
}

export function getDashboardSummary() {
  return getDashboardData("summary", "Unable to load dashboard summary.");
}

export function getLeadWorkflow() {
  return getDashboardData("lead-workflow", "Unable to load lead workflow.");
}

export function getPortfolioByProduct() {
  return getDashboardData("portfolio-by-product", "Unable to load portfolio by product.");
}
