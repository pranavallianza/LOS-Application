import axios from "axios";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");

function getAuthData() {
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

  return authData;
}

function getErrorMessage(error) {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message || error.response?.data?.error;
    if (typeof message === "string" && message.trim()) return message;
    if (!error.response) {
      return "Unable to reach the Bank Master service. Check your connection and try again.";
    }
  }

  return error instanceof Error ? error.message : "Unable to save Bank Master details.";
}

export async function saveBankMaster(bankCode, organization) {
  if (!API_BASE_URL) {
    throw new Error("The Bank Master service is unavailable.");
  }
  if (typeof bankCode !== "string" || !bankCode.trim()) {
    throw new Error("Bank code is required to save Bank Master details.");
  }

  const authData = getAuthData();

  try {
    const response = await axios.patch(
      `${API_BASE_URL}/api/organizations/${encodeURIComponent(bankCode.trim())}`,
      organization,
      {
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${authData.accessToken}`,
        },
      },
    );
    const result = response.data;

    if (result?.success === false) {
      throw new Error(result.message || result.error || "Unable to save Bank Master details.");
    }

    return result;
  } catch (error) {
    throw new Error(getErrorMessage(error));
  }
}