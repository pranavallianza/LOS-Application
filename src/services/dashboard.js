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

async function getApiData(path, fallbackMessage, params) {
  if (!API_BASE_URL) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured.");
  }

  try {
    const response = await axios.get(`${API_BASE_URL}${path}`, {
      headers: getAuthHeaders(),
      params,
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

function getDashboardData(endpoint, fallbackMessage) {
  return getApiData(`/api/dashboard/${endpoint}`, fallbackMessage);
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

export async function getRecentLeads() {
  const result = await getApiData(
    "/api/leads",
    "Unable to load recent applications.",
    { page: 0, size: 10, status: "", search: "" },
  );
  const items = Array.isArray(result)
    ? result
    : [result?.content, result?.items, result?.leads, result?.records, result?.data?.content]
      .find(Array.isArray);

  if (!items) {
    throw new Error("The leads service returned an unsupported lead list.");
  }

  return items;
}

export async function getMonthlyApplications(period = "6") {
  const normalizedPeriod = String(period);
  if (!["6", "12", "yearly"].includes(normalizedPeriod)) {
    throw new Error("Monthly applications period must be 6, 12, or yearly.");
  }

  const data = await getDashboardData(
    `monthly-applications?period=${encodeURIComponent(normalizedPeriod)}`,
    "Unable to load monthly applications.",
  );
  const isValidRecord = (record) => (
    record
    && typeof record === "object"
    && Number.isFinite(record.year)
    && Number.isFinite(record.count)
    && record.count >= 0
    && (normalizedPeriod === "yearly" || (typeof record.month === "string" && record.month.trim()))
  );

  if (!Array.isArray(data) || !data.every(isValidRecord)) {
    throw new Error("The monthly applications service returned invalid data.");
  }

  return data;
}
