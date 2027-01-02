import apiClient from "./apiClient";

export const LOGOUT_PENDING_KEY = "los-logout-pending";

export async function login(credentials) {
  return request("/api/auth/login", credentials, "Unable to sign in");
}

export async function verifyOtp({ email, tempToken, otp }) {
  return request(
    "/api/auth/verify-otp",
    { email, otp, ...(tempToken ? { tempToken } : {}) },
    "Unable to verify OTP",
  );
}

export async function logout() {
  const response = await apiClient.post("/api/auth/logout");
  return response.data;
}

async function request(path, body, defaultMessage, headers = {}) {
  try {
    const response = await apiClient.post(path, body, { headers });
    return response.data;
  } catch (error) {
    const message = error.response?.data?.message || error.response?.data?.error;
    throw new Error(message || defaultMessage);
  }
}
