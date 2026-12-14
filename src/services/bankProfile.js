import axios from "axios";

function getAuthData() {
  const storedAuthData = window.localStorage.getItem("authData");

  if (!storedAuthData) {
    throw new Error("Verified session data is unavailable. Please sign in again.");
  }

  try {
    const authData = JSON.parse(storedAuthData);
    if (!authData || typeof authData !== "object") {
      throw new Error("Invalid session data.");
    }
    return authData;
  } catch {
    throw new Error("Verified session data is invalid. Please sign in again.");
  }
}

function getBankCode(authData) {
  const bankCode =
    authData.bankCode ??
    authData.bank_code ??
    authData.data?.bankCode ??
    authData.data?.bank_code ??
    authData.data?.user?.bankCode ??
    authData.data?.user?.bank_code ??
    authData.user?.bankCode ??
    authData.user?.bank_code;

  if (typeof bankCode !== "string" || !bankCode.trim()) {
    throw new Error("Bank code is missing from the verified session.");
  }

  return bankCode.trim();
}

function getBankRecordCode(bank) {
  return (
    bank?.bankCode ??
    bank?.bank_code ??
    bank?.code ??
    bank?.bankCodeValue ??
    bank?.bank_code_value
  );
}

function getErrorMessage(error) {
  if (axios.isAxiosError(error)) {
    const responseData = error.response?.data;
    const message = responseData?.message || responseData?.error;
    if (typeof message === "string" && message.trim()) return message;
    if (!error.response) {
      return "Unable to reach the bank profile service. Check your connection and try again.";
    }
  }

  return error instanceof Error ? error.message : "Unable to load the bank profile.";
}

export async function getBankProfile(signal) {
  const authData = getAuthData();
  const bankCode = getBankCode(authData);

  const headers = { Accept: "application/json" };
  if (authData.accessToken) {
    headers.Authorization = `Bearer ${authData.accessToken}`;
  }

  try {
    const response = await axios.get(
      `/api/bank-profile/setup/banks/code/${encodeURIComponent(bankCode.trim())}`,
      { headers, signal },
    );
    const result = response.data;

    if (result?.success === false) {
      throw new Error(result.message || result.error || "Unable to load the bank profile.");
    }

    if (!result?.data || typeof result.data !== "object" || Array.isArray(result.data)) {
      throw new Error("The bank profile response did not include organization data.");
    }

    return result;
  } catch (error) {
    if (error?.name === "AbortError" || error?.code === "ERR_CANCELED") {
      throw error;
    }
    throw new Error(getErrorMessage(error));
  }
}

export async function getLoggedInBankName(signal) {
  const authData = getAuthData();
  const bankCode = getBankCode(authData);

  if (!authData.accessToken) {
    throw new Error("Your session has expired. Please sign in again.");
  }

  try {
    const response = await axios.get("/api/bank-profile/setup/banks", {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${authData.accessToken}`,
        "X-Bank-Code": bankCode,
      },
      signal,
    });
    const result = response.data;

    if (result?.success === false) {
      throw new Error(
        result.message || result.error || "Unable to load the bank name.",
      );
    }

    const records =
      result?.data?.banks ??
      result?.data ??
      result?.banks ??
      result;
    const banks = Array.isArray(records) ? records : [records];
    const matchingBank = banks.find((bank) => {
      const recordCode = getBankRecordCode(bank);
      return (
        recordCode !== undefined &&
        String(recordCode).trim().toLowerCase() === bankCode.toLowerCase()
      );
    });
    const bank = matchingBank || (banks.length === 1 ? banks[0] : null);
    const name = typeof bank?.name === "string" ? bank.name.trim() : "";

    if (!name) {
      throw new Error(
        "The bank setup response did not include a name for the signed-in bank.",
      );
    }

    return name;
  } catch (error) {
    if (error?.name === "AbortError" || error?.code === "ERR_CANCELED") {
      throw error;
    }
    throw new Error(getErrorMessage(error));
  }
}

export async function getBankOrganization(signal) {
  const authData = getAuthData();
  const bankCode = getBankCode(authData);

  const headers = { Accept: "application/json" };
  if (authData.accessToken) {
    headers.Authorization = `Bearer ${authData.accessToken}`;
  }

  try {
    const response = await axios.get(
      `/api/bank-profile/organizations/${encodeURIComponent(bankCode.trim())}`,
      { headers, signal },
    );
    const result = response.data;
    const organization = result?.data ?? result;

    if (
      result?.success === false ||
      !organization ||
      typeof organization !== "object" ||
      Array.isArray(organization)
    ) {
      throw new Error(
        result?.message || result?.error || "The organization response was invalid.",
      );
    }

    return result;
  } catch (error) {
    if (error?.name === "AbortError" || error?.code === "ERR_CANCELED") {
      throw error;
    }
    throw new Error(getErrorMessage(error));
  }
}
