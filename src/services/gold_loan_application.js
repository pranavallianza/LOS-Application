import axios from "axios";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "") || "";
const API_ROOT = API_BASE_URL
  ? /\/api(?:\/v\d+)?$/i.test(API_BASE_URL)
    ? API_BASE_URL
    : `${API_BASE_URL}/api`
  : "";

function getRequestHeaders() {
  const headers = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };

  let authData;
  try {
    authData = JSON.parse(window.localStorage.getItem("authData") || "null");
  } catch {
    throw new Error("Your session is invalid. Please sign in again.");
  }

  if (!authData?.accessToken) {
    throw new Error("Your session has expired. Please sign in again.");
  }

  headers.Authorization = `Bearer ${authData.accessToken}`;
  return headers;
}

function getErrorMessage(error) {
  if (axios.isAxiosError(error)) {
    const responseData = error.response?.data;
    const message = responseData?.message || responseData?.error;
    if (typeof message === "string" && message.trim()) return message;
    if (!error.response) {
      return "Unable to reach the gold loan application service. Check your connection and try again.";
    }
  }

  return error instanceof Error
    ? error.message
    : "The gold loan application request failed.";
}

async function request(method, path, { data, params, signal } = {}) {
  if (!API_BASE_URL) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured.");
  }

  try {
    const response = await axios({
      method,
      url: `${API_ROOT}${path}`,
      data,
      params,
      signal,
      headers: getRequestHeaders(),
    });

    if (response.data?.success === false) {
      throw new Error(
        response.data.message ||
          response.data.error ||
          "The gold loan application request failed.",
      );
    }

    return response.data;
  } catch (error) {
    if (axios.isCancel(error)) throw error;
    throw new Error(getErrorMessage(error));
  }
}

export async function createGoldLoanApplication(application) {
  return request("POST", "/gold-applications", { data: application });
}

export async function getGoldLoanApplications({
  page = 0,
  size = 10,
  search = "",
  signal,
} = {}) {
  if (!Number.isInteger(page) || page < 0) {
    throw new Error("The gold loan application page must be a non-negative integer.");
  }
  if (!Number.isInteger(size) || size < 1) {
    throw new Error("The gold loan application page size must be a positive integer.");
  }

  return request("GET", "/gold-applications", {
    params: { page, size, search },
    signal,
  });
}

export async function getGoldLoanApplication(goldApplicationId, signal) {
  const id = String(goldApplicationId ?? "").trim();
  if (!id) {
    throw new Error("The gold loan application ID is missing.");
  }

  return request("GET", `/gold-applications/${encodeURIComponent(id)}`, {
    signal,
  });
}

export async function updateGoldLoanApplication(goldApplicationId, application) {
  const id = String(goldApplicationId ?? "").trim();
  if (!id) {
    throw new Error("The gold loan application ID is missing.");
  }

  return request("PUT", `/gold-applications/${encodeURIComponent(id)}`, {
    data: application,
  });
}