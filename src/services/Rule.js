import axios from "axios";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
const API_URL = API_BASE_URL
  ? /\/api(?:\/v\d+)?$/i.test(API_BASE_URL)
    ? API_BASE_URL
    : `${API_BASE_URL}/api`
  : "";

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
  if (!API_URL) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured.");
  }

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
    throw new Error(getErrorMessage(error));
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

const normalizeLabel = (value) =>
  String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

export async function getRuleFieldOptions(fieldLabels, signal) {
  const lookups = await requestRuleApi("GET", "/lookups", {
    params: { search: "", status: "ALL" },
    signal,
  });

  if (!Array.isArray(lookups)) {
    throw new Error("The lookup service returned an unsupported lookup list.");
  }

  const fieldLookups = await Promise.all(
    fieldLabels.map(async (fieldLabel) => {
      const lookup = lookups.find(
        (item) => normalizeLabel(item.name ?? item.label) === normalizeLabel(fieldLabel),
      );
      if (!lookup?.code) {
        throw new Error(`No lookup type labeled "${fieldLabel}" was found.`);
      }

      const options = await requestRuleApi(
        "GET",
        `/lookups/${encodeURIComponent(lookup.code)}/sub-lookups`,
        { signal },
      );
      if (!Array.isArray(options)) {
        throw new Error(`The "${fieldLabel}" lookup values were not returned as a list.`);
      }

      return [
        fieldLabel,
        options
          .map((option, index) => ({
            id: option.id ?? option.code ?? `${normalizeLabel(fieldLabel)}-${index}`,
            code: option.code ?? option.id ?? "",
            name: option.description ?? option.name ?? option.code ?? "",
            displayOrder: option.display_order ?? option.displayOrder ?? index + 1,
          }))
          .filter((option) => option.name)
          .sort((left, right) => left.displayOrder - right.displayOrder),
      ];
    }),
  );

  return Object.fromEntries(fieldLookups);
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