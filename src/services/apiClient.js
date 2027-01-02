"use client";

import axios from "axios";

const CSRF_COOKIE_NAME = "XSRF-TOKEN";
const CSRF_HEADER_NAME = "X-XSRF-TOKEN";
const CSRF_METHODS = new Set(["post", "put", "patch", "delete"]);
const REFRESH_PATH = "/api/auth/refresh-token";

let refreshPromise = null;

function getCookie(name) {
  if (typeof document === "undefined") return "";
  const prefix = `${encodeURIComponent(name)}=`;
  const cookie = document.cookie
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith(prefix));
  return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : "";
}

async function ensureCsrfToken() {
  if (getCookie(CSRF_COOKIE_NAME)) return getCookie(CSRF_COOKIE_NAME);
  await apiClient.get("/api/auth/csrf", { _skipAuthRefresh: true });
  return getCookie(CSRF_COOKIE_NAME);
}

async function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = apiClient
      .post(REFRESH_PATH, undefined, {
        _skipAuthRefresh: true,
      })
      .then(async () => {
        if (typeof document !== "undefined") {
          document.cookie = `${CSRF_COOKIE_NAME}=; Max-Age=0; Path=/`;
        }
        await ensureCsrfToken();
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

function notifySessionExpired() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("los:session-expired"));
  window.location.replace("/login");
}

const apiClient = axios.create({
  baseURL: "",
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

apiClient.interceptors.request.use(async (config) => {
  config.withCredentials = true;
  config.headers.delete("Authorization");
  config.headers.delete("authorization");

  const method = (config.method || "get").toLowerCase();
  if (CSRF_METHODS.has(method) && !config._skipCsrf) {
    const csrfToken = await ensureCsrfToken();
    if (csrfToken) config.headers.set(CSRF_HEADER_NAME, csrfToken);
  }

  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config;

    if (!error.response || error.response.status !== 401 || !config) {
      throw error;
    }

    if (
      config._skipAuthRefresh ||
      config.url === REFRESH_PATH ||
      config._authRetry
    ) {
      if (config.url !== REFRESH_PATH && !config._skipAuthRefresh) {
        notifySessionExpired();
      }
      throw error;
    }

    try {
      await refreshSession();
      config._authRetry = true;
      config.headers = config.headers || {};
      config.headers.set(CSRF_HEADER_NAME, getCookie(CSRF_COOKIE_NAME));
      return apiClient(config);
    } catch (refreshError) {
      notifySessionExpired();
      throw refreshError;
    }
  },
);

apiClient.isAxiosError = axios.isAxiosError;
apiClient.isCancel = axios.isCancel;
apiClient.ensureCsrfToken = ensureCsrfToken;

export { CSRF_COOKIE_NAME, CSRF_HEADER_NAME };
export default apiClient;
