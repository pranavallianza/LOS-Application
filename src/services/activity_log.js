import axios from "axios";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");

function getAuthHeaders() {
  const headers = { Accept: "application/json" };
  if (typeof window === "undefined") return headers;

  const storedAuth = window.localStorage.getItem("authData");
  if (!storedAuth) return headers;

  try {
    const authData = JSON.parse(storedAuth);
    if (authData?.accessToken) {
      headers.Authorization = `Bearer ${authData.accessToken}`;
    }
  } catch {
    throw new Error("Your sign-in data is invalid. Please sign in again.");
  }

  return headers;
}

export async function getActivityLogs({
  page = 0,
  size = 10,
  sortBy = "createdAt",
  sortDir = "desc",
  action,
  module,
  userName,
  fromDate,
  toDate,
} = {}) {
  if (!API_BASE_URL) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured.");
  }

  const params = { page, size, sortBy, sortDir };
  const trimmedAction = typeof action === "string" ? action.trim() : "";
  const trimmedModule = typeof module === "string" ? module.trim() : "";
  const trimmedUser = typeof userName === "string" ? userName.trim() : "";
  const trimmedFrom = typeof fromDate === "string" ? fromDate.trim() : "";
  const trimmedTo = typeof toDate === "string" ? toDate.trim() : "";

  if (trimmedAction) params.action = trimmedAction;
  if (trimmedModule) params.module = trimmedModule;
  if (trimmedUser) params.userName = trimmedUser;
  if (trimmedFrom) params.fromDate = trimmedFrom;
  if (trimmedTo) params.toDate = trimmedTo;

  try {
    const response = await axios.get(`${API_BASE_URL}/api/activity-logs`, {
      params,
      headers: getAuthHeaders(),
    });
    const result = response.data;
    if (result?.success === false) {
      throw new Error(result.message || result.error || "Unable to load activity logs.");
    }

    const data = result?.data;
    if (!Array.isArray(data?.content)) {
      throw new Error("The activity log service returned an invalid response.");
    }

    return {
      content: data.content,
      page: Number(data.page ?? page),
      size: Number(data.size ?? size),
      totalElements: Number(data.totalElements ?? data.content.length),
      totalPages: Number(data.totalPages ?? 1),
    };
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const message = error.response?.data?.message || error.response?.data?.error;
      throw new Error(message || "Unable to load activity logs.");
    }
    throw error instanceof Error ? error : new Error("Unable to load activity logs.");
  }
}
