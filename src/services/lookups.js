import axios from "axios";

const API_URL = "/api/lookup-proxy";

function getRequestHeaders() {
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

async function requestLookupApi(path, options = {}) {
  try {
    const response = await axios({
      method: options.method || "GET",
      url: `${API_URL}${path}`,
      data: options.body,
      params: options.params,
      signal: options.signal,
      headers: getRequestHeaders(),
    });
    const result = response.data;

    if (result?.success === false) {
      throw new Error(result.message || result.error || "The lookup request failed.");
    }

    return result;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const message = error.response?.data?.message || error.response?.data?.error;
      if (typeof message === "string" && message.trim()) throw new Error(message);
      if (!error.response) {
        throw new Error("Unable to reach the lookup service. Check your connection and try again.");
      }
    }
    throw error instanceof Error ? error : new Error("The lookup request failed.");
  }
}

function toDisplayStatus(status, isActive = true) {
  const statusValue = String(status ?? "").toUpperCase();
  const active = statusValue ? statusValue === "ACTIVE" : isActive !== false;
  return active ? "Active" : "Inactive";
}

function normalizeSubLookup(option, index, lookupTypeCode) {
  const code = String(option.code ?? option.sub_lookup_code ?? option.subLookupCode ?? "");
  const name = String(option.name || option.sub_lookup_name || option.subLookupName || option.description || option.sub_lookup_description || option.subLookupDescription || code);
  return {
    id: option.id ?? option.sub_lookup_id ?? option.subLookupId ?? (code || `${lookupTypeCode}-${index}`),
    code,
    value: option.value ?? name,
    name,
    description: option.description ?? option.sub_lookup_description ?? option.subLookupDescription ?? "",
    status: toDisplayStatus(option.status, option.isActive ?? option.is_active),
    displayOrder: option.display_order ?? option.displayOrder ?? index + 1,
  };
}

// export async function getLookupTypes(signal) {
//   const result = await requestLookupApi("/api/lookups?search=&status=ALL", {
//     method: "GET",
//     signal,
//   });
//   if (!Array.isArray(result?.data)) {
//     throw new Error("The lookup service returned an unsupported lookup list.");
//   }
//   return result.data.map((lookup) => ({
//     id: lookup.id ?? lookup.code,
//     code: lookup.code ?? "",
//     name: lookup.name ?? "",
//     description: lookup.description ?? "",
//     status: toDisplayStatus(lookup.status, lookup.isActive),
//     isFixed: Boolean(lookup.isFixed),
//     subLookups: [],
//   }));
// }

export async function fetchLookups(params = {}, signal) {
  const result = await requestLookupApi("/lookups", {
    method: "GET",
    params: {
      search: params.search ?? "",
      status: params.status ?? "ALL",
    },
    signal,
  });

  if (!Array.isArray(result?.data)) {
    throw new Error("The lookup service returned an unsupported lookup list.");
  }

  return result.data;
}

export async function getLookupTypes(signal) {
  const result = await requestLookupApi("/lookups", {
    method: "GET",
    params: {
      search: "",
      status: "ALL",
    },
    signal,
  });

  if (!Array.isArray(result?.data)) {
    throw new Error("The lookup service returned an unsupported lookup list.");
  }

  return result.data.map((lookup) => {
    const code = lookup.code ?? lookup.lookupCode ?? lookup.lookup_code ?? "";
    const id = lookup.id ?? lookup.lookupId ?? lookup.lookup_id ?? code;
    return {
      id,
      code: String(code),
      name: String(
        lookup.name ?? lookup.lookupName ?? lookup.lookup_name ?? "",
      ),
      description: String(
        lookup.description ??
          lookup.lookupDescription ??
          lookup.lookup_description ??
          "",
      ),
      status: toDisplayStatus(lookup.status, lookup.isActive ?? lookup.is_active),
      isFixed: Boolean(lookup.isFixed ?? lookup.is_fixed),
      subLookups: Array.isArray(lookup.subLookups ?? lookup.sub_lookups)
        ? (lookup.subLookups ?? lookup.sub_lookups).map((option, index) =>
            normalizeSubLookup(option, index, code),
          )
        : [],
    };
  });
}

export async function getLookupOptions(lookupTypeCode, signal) {
  const result = await requestLookupApi(
    `/lookups/${encodeURIComponent(lookupTypeCode)}/sub-lookups`,
    { method: "GET", signal },
  );
  if (!Array.isArray(result?.data)) {
    throw new Error(`The lookup options for ${lookupTypeCode} were not returned as a list.`);
  }
  return result.data.map((option, index) =>
    normalizeSubLookup(option, index, lookupTypeCode),
  );
}

export async function createLookupType(lookupType) {
  return requestLookupApi("/lookups", {
    method: "POST",
    body: JSON.stringify(lookupType),
  });
}

export async function updateLookupType(lookupId, lookupType) {
  return requestLookupApi(`/lookups/${encodeURIComponent(lookupId)}`, {
    method: "PUT",
    body: JSON.stringify(lookupType),
  });
}

export async function deleteLookupType(lookupId) {
  return requestLookupApi(`/lookups/${encodeURIComponent(lookupId)}`, {
    method: "DELETE",
  });
}

export async function createLookupSubType(lookupTypeCode, subType) {
  return requestLookupApi(
    `/lookups/${encodeURIComponent(lookupTypeCode)}/sub-lookups`,
    {
      method: "POST",
      body: JSON.stringify(subType),
    },
  );
}

export async function updateLookupSubType(subLookupId, subType) {
  return requestLookupApi(`/sub-lookups/${encodeURIComponent(subLookupId)}`, {
    method: "PUT",
    body: JSON.stringify(subType),
  });
}

export async function deleteLookupSubType(subLookupId) {
  return requestLookupApi(`/sub-lookups/${encodeURIComponent(subLookupId)}`, {
    method: "DELETE",
  });
}

export async function setLookupTypeActive(lookupType, active) {
  return requestLookupApi(
    `/lookups/${encodeURIComponent(lookupType.id ?? lookupType.code)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ status: active ? "Active" : "Inactive" }),
    },
  );
}

export async function setLookupSubTypeActive(subTypeId, active) {
  return requestLookupApi(
    `/sub-lookups/${encodeURIComponent(subTypeId)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ status: active ? "Active" : "Inactive" }),
    },
  );
}