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
  const bankCode = getStoredBankCode();
  return request(
    "/api/auth/logout",
    undefined,
    "Unable to log out",
    { Authorization: `Bearer ${bankCode}` },
  );
}

function getStoredBankCode() {
  const storedAuth = window.localStorage.getItem("authData");
  if (!storedAuth) {
    throw new Error("The saved sign-in data does not include a bank code.");
  }

  let authData;
  try {
    authData = JSON.parse(storedAuth);
  } catch {
    throw new Error("The saved sign-in data is invalid.");
  }

  const bankCode = authData?.bankCode ?? authData?.bank_code;
  if (typeof bankCode !== "string" || !bankCode.trim()) {
    throw new Error("The saved sign-in data does not include a bank code.");
  }

  return bankCode.trim();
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
