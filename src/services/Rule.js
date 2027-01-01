import axios from "axios";

const API_URL = "/api/rule-proxy";

function getHeaders() {
  if (typeof window === "undefined") {
    throw new Error("Lookup values can only be loaded in the browser.");
  }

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

  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    Authorization: `Bearer ${authData.accessToken}`,
  };
}

function getErrorMessage(error) {
  if (axios.isAxiosError(error)) {
    const responseData = error.response?.data;
    const message = responseData?.message || responseData?.error;
    if (typeof message === "string" && message.trim()) return message;
    if (!error.response) {
      return "Unable to reach the API. Check your connection and try again.";
    }
  }

  return error instanceof Error ? error.message : "The API request failed.";
}

async function requestRuleApi(method, path, { data, params, signal } = {}) {
  try {
    const response = await axios({
      method,
      url: `${API_URL}${path}`,
      data,
      params,
      signal,
      headers: getHeaders(),
    });
    const result = response.data;

    if (result?.success === false) {
      throw new Error(result.message || result.error || "The rule API request failed.");
    }

    return result?.data ?? result;
  } catch (error) {
    const requestError = new Error(getErrorMessage(error));
    // Field errors ({ a: "...", offset: "..." }), so the form can show each one under its field.
    const fieldErrors = axios.isAxiosError(error) ? error.response?.data?.errors : null;
    requestError.fieldErrors = fieldErrors && typeof fieldErrors === "object" ? fieldErrors : {};
    throw requestError;
  }
}

function getRuleItems(result) {
  const items = Array.isArray(result)
    ? result
    : [
        result?.content,
        result?.items,
        result?.rules,
        result?.records,
        result?.data,
        result?.data?.content,
      ].find(Array.isArray);

  if (!items) {
    throw new Error("The rules API returned an unsupported rule list.");
  }

  const totalElements = Number(
    result?.totalElements
    ?? result?.totalCount
    ?? result?.total
    ?? result?.data?.totalElements
    ?? items.length,
  );
  return {
    items,
    totalElements: Number.isFinite(totalElements) ? totalElements : items.length,
  };
}

/**
 * The rule form choices as the backend resolves them from the Rule Parameter, Rule Operator
 * and Rule Decision lookups: parameters (with unit and, for choice parameters, options),
 * operators (with shortCode lt / between / gt / eq) and decisions (with type).
 */
export async function getRuleOptions(signal) {
  const result = await requestRuleApi("GET", "/rules/options", { signal });
  return {
    parameters: Array.isArray(result?.parameters) ? result.parameters : [],
    operators: Array.isArray(result?.operators) ? result.operators : [],
    decisions: Array.isArray(result?.decisions) ? result.decisions : [],
  };
}

export async function getRules(
  { status = "ACTIVE", page = 0, size = 100 } = {},
  signal,
) {
  const result = await requestRuleApi("GET", "/rules", {
    params: { status, page, size },
    signal,
  });
  return getRuleItems(result);
}

export async function createRule(payload) {
  return requestRuleApi("POST", "/rules", { data: payload });
}

export async function updateRule(ruleId, payload) {
  if (ruleId === undefined || ruleId === null || ruleId === "") {
    throw new Error("The rule ID is missing.");
  }
  return requestRuleApi("PUT", `/rules/${encodeURIComponent(ruleId)}`, {
    data: payload,
  });
}

export async function setRuleActive(ruleId, active) {
  if (ruleId === undefined || ruleId === null || ruleId === "") {
    throw new Error("The rule ID is missing.");
  }
  return requestRuleApi(
    "PATCH",
    `/rules/${encodeURIComponent(ruleId)}/status`,
    { data: { status: active ? "Active" : "Inactive" } },
  );
}

export async function deleteRuleById(ruleId) {
  if (ruleId === undefined || ruleId === null || ruleId === "") {
    throw new Error("The rule ID is missing.");
  }
  return requestRuleApi("DELETE", `/rules/${encodeURIComponent(ruleId)}`);
}