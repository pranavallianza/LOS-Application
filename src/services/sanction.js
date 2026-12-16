import axios from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, '') || '';
const API_ROOT = API_BASE_URL
  ? /\/api(?:\/v\d+)?$/i.test(API_BASE_URL)
    ? API_BASE_URL
    : `${API_BASE_URL}/api`
  : '';

function getAccessToken() {
  let authData;
  try {
    authData = JSON.parse(window.localStorage.getItem('authData') || 'null');
  } catch {
    throw new Error('Your session is invalid. Please sign in again.');
  }
  if (!authData?.accessToken) {
    throw new Error('Your session has expired. Please sign in again.');
  }
  return authData.accessToken;
}

function getErrorMessage(error) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    const message = data?.message || data?.error;
    if (typeof message === 'string' && message.trim()) return message;
    if (!error.response) {
      return 'Unable to reach the sanction service. Check your connection and try again.';
    }
  }
  return error instanceof Error ? error.message : 'The sanction request failed.';
}

async function request(method, path, { data, params, signal, responseType } = {}) {
  if (!API_BASE_URL) {
    throw new Error('NEXT_PUBLIC_API_URL is not configured.');
  }
  try {
    const response = await axios({
      method,
      url: `${API_ROOT}${path}`,
      data,
      params,
      signal,
      responseType,
      headers: {
        Accept: responseType === 'blob' ? '*/*' : 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${getAccessToken()}`,
      },
    });
    if (responseType === 'blob') return response.data;
    if (response.data?.success === false) {
      throw new Error(response.data.message || 'The sanction request failed.');
    }
    return response.data;
  } catch (error) {
    if (axios.isCancel(error)) throw error;
    throw new Error(getErrorMessage(error));
  }
}

/** Sanction cases: onboarded customers whose latest eligibility check is Eligible or Refer for Review. */
export async function getSanctionQueue({ status = '', search = '', page = 0, size = 10, signal } = {}) {
  const result = await request('get', '/sanctions', {
    params: {
      page,
      size,
      ...(status ? { status } : {}),
      ...(search.trim() ? { search: search.trim() } : {}),
    },
    signal,
  });
  return {
    items: Array.isArray(result?.data) ? result.data : [],
    page: result?.page ?? page,
    totalPages: result?.totalPages ?? 1,
    totalElements: result?.totalElements ?? 0,
    counts: result?.counts ?? {},
  };
}

const casePath = (customerCode) => `/sanctions/${encodeURIComponent(customerCode)}`;

/** Customer, eligibility check, documents and decision history of one case. */
export async function getSanctionCase(customerCode, signal) {
  const result = await request('get', casePath(customerCode), { signal });
  return result?.data ?? null;
}

/** action: 'approve' | 'hold' | 'reject' */
export async function decideSanction(customerCode, action, body) {
  const result = await request('post', `${casePath(customerCode)}/${action}`, { data: body });
  return result?.data ?? null;
}

/** The customer's current sanctioned terms (amount, tenure, rate, dates), or null when not sanctioned. */
export async function getSanctionedTerms(customerCode, signal) {
  const result = await request('get', `${casePath(customerCode)}/sanctioned-terms`, { signal });
  return result?.data ?? null;
}

/** Opens a customer document in a new tab. */
export async function openSanctionDocument(customerCode, documentId) {
  const tab = window.open('', '_blank');
  try {
    const blob = await request('get', `${casePath(customerCode)}/documents/${encodeURIComponent(documentId)}`, {
      responseType: 'blob',
    });
    const url = URL.createObjectURL(blob);
    if (tab) tab.location.href = url;
    else window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) {
    tab?.close();
    throw error;
  }
}
