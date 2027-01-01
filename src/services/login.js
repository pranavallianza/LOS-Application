export const LOGOUT_PENDING_KEY = "los-logout-pending";

export async function login(credentials) {
  return request(
    "/api/auth/login",
    credentials,
    "Unable to sign in",
  );
}

export async function verifyOtp({ email, tempToken, otp }) {
  return request(
    "/api/auth/verify-otp",
    { email, otp, ...(tempToken ? { tempToken } : {}) },
    "Unable to verify OTP",
  );
}

export async function refreshToken(refreshTokenValue) {
  return request(
    "/api/auth/refresh-token",
    { refreshToken: refreshTokenValue },
    "Unable to refresh your session",
  );
}

export async function logout() {
  const { accessToken, bankCode } = getStoredAuthCredentials();
  const headers = {};
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  } else if (bankCode) {
    headers.Authorization = `Bearer ${bankCode}`;
  }
  if (bankCode) {
    headers["X-Bank-Code"] = bankCode;
  }
  return request(
    "/api/auth/logout",
    undefined,
    "Unable to log out",
    headers,
  );
}

function getStoredAuthCredentials() {
  const storedAuth = window.localStorage.getItem("authData");
  if (!storedAuth) {
    return { accessToken: "", bankCode: "" };
  }

  let authData;
  try {
    authData = JSON.parse(storedAuth);
  } catch {
    return { accessToken: "", bankCode: "" };
  }

  const accessToken = typeof authData?.accessToken === "string" ? authData.accessToken.trim() : "";
  const bankCodeCandidate =
    authData?.bankCode ??
    authData?.bank_code ??
    authData?.data?.bankCode ??
    authData?.data?.bank_code ??
    authData?.user?.bankCode ??
    authData?.user?.bank_code;
  const bankCode = typeof bankCodeCandidate === "string" ? bankCodeCandidate.trim() : "";

  return { accessToken, bankCode };
}

async function request(path, body, defaultMessage, headers = {}) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(defaultMessage);
  }

  if (!response.ok || result?.success === false) {
    throw new Error(result?.message || result?.error || defaultMessage);
  }

  return result;
}
