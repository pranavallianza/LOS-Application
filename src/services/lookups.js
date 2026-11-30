const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL
).replace(/\/+$/, "");
const API_V1_URL = /\/api\/v\d+$/i.test(API_BASE_URL)
  ? API_BASE_URL
  : `${API_BASE_URL}/api`;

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
  const { params, ...fetchOptions } = options;
  const url = new URL(`${API_V1_URL}${path}`, window.location.origin);
  if (params && typeof params === 'object') {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    });
  }

  const response = await fetch(url.toString(), {
    ...fetchOptions,
    headers: getRequestHeaders(),
    cache: "no-store",
  });
  console.log(`Lookup API request to ${path} returned status ${response.status}`);
  console.log(response, "ad");
  console.log(options, "options");

  const result = await response.json().catch(() => null);
  if (!response.ok || result?.success === false) {
    throw new Error(
      result?.message || result?.error || `Lookup request failed (${response.status}).`,
    );
  }

  return result;
}

function toDisplayStatus(status, isActive = true) {
  const active = status ? status.toUpperCase() === "ACTIVE" : isActive;
  return active ? "Active" : "Inactive";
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

  return result.data.map((lookup) => ({
    id: lookup.id ?? lookup.code,
    code: lookup.code ?? "",
    name: lookup.name ?? "",
    description: lookup.description ?? "",
    status: toDisplayStatus(lookup.status, lookup.isActive),
    isFixed: Boolean(lookup.isFixed),
    subLookups: Array.isArray(lookup.subLookups)
      ? lookup.subLookups.map((option, index) => ({
          id: option.id ?? option.code ?? `${lookup.code}-${index}`,
          code: option.code ?? option.sub_lookup_code ?? "",
          name: option.name ?? option.description ?? option.code ?? "",
          description: option.description ?? option.name ?? "",
          status: toDisplayStatus(option.status, option.isActive),
          displayOrder: option.displayOrder ?? option.display_order ?? index + 1,
        }))
      : [],
  }));
}

export async function getLookupOptions(lookupTypeCode, signal) {
  const result = await requestLookupApi(
    `/lookups/${encodeURIComponent(lookupTypeCode)}/sub-lookups`,
    { method: "GET", signal },
  );
  if (!Array.isArray(result?.data)) {
    throw new Error(`The lookup options for ${lookupTypeCode} were not returned as a list.`);
  }
  return result.data.map((option, index) => {
    const name = option.description ?? option.name ?? option.code ?? "";
    return {
      id: option.id ?? option.code ?? `${lookupTypeCode}-${index}`,
      code: option.code ?? "",
      name,
      description: option.description ?? "",
      status: toDisplayStatus(option.status, option.isActive),
      displayOrder: option.display_order ?? option.displayOrder ?? index + 1,
    };
  });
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