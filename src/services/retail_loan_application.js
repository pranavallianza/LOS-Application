import axios from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, '') || '';
const API_ROOT = API_BASE_URL
  ? /\/api(?:\/v\d+)?$/i.test(API_BASE_URL)
    ? API_BASE_URL
    : `${API_BASE_URL}/api`
  : '';

function getRequestHeaders() {
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  const storedAuthData = window.localStorage.getItem('authData');
  if (!storedAuthData) {
    throw new Error('Your session is unavailable. Please sign in again.');
  }

  let authData;
  try {
    authData = JSON.parse(storedAuthData);
  } catch {
    throw new Error('Your session is invalid. Please sign in again.');
  }

  if (!authData?.accessToken) {
    throw new Error('Your session has expired. Please sign in again.');
  }

  headers.Authorization = `Bearer ${authData.accessToken}`;
  return headers;
}

function getErrorMessage(error) {
  if (axios.isAxiosError(error)) {
    const responseData = error.response?.data;
    const responseText = typeof responseData === 'string'
      ? responseData
      : [responseData?.message, responseData?.error].filter(Boolean).join(' ');
    if (
      error.response?.status === 404
      && /no static resource\s+api\/retail-loan\b/i.test(responseText)
    ) {
      return 'Applications not found';
    }

    const message = responseData?.message || responseData?.error;
    if (typeof message === 'string' && message.trim()) return message;
    if (!error.response) {
      return 'Unable to reach the retail loan application service. Check your connection and try again.';
    }
  }
  return error instanceof Error ? error.message : 'The retail loan application request failed.';
}

function unwrapResponse(result) {
  if (result?.success === false) {
    throw new Error(result.message || result.error || 'The retail loan application request failed.');
  }
  return result?.data ?? result;
}

async function request(method, path, { data, params, signal } = {}) {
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
      headers: getRequestHeaders(),
    });
    return unwrapResponse(response.data);
  } catch (error) {
    throw new Error(getErrorMessage(error));
  }
}

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeApplication(application, fallbackForm = {}) {
  const record = application?.retailLoanApplication || application?.application || application || {};
  const form = isRecord(record.retailLoanForm)
    ? record.retailLoanForm
    : isRecord(fallbackForm)
      ? fallbackForm
      : {};
  const customerName = [
    form.firstName,
    form.middleName,
    form.lastName,
  ].filter(Boolean).join(' ').trim();
  const applicationId = record.id
    ?? record.applicationId
    ?? record.application_id
    ?? record.loanApplicationId
    ?? record.loan_application_id
    ?? record.retailLoanApplicationId
    ?? record.retail_loan_application_id
    ?? form.id;
  const displayName = record.customerName
    || (typeof record.customer === 'string' ? record.customer : '')
    || customerName;

  return {
    ...form,
    ...record,
    ...(applicationId !== undefined && applicationId !== null ? { id: String(applicationId) } : {}),
    customer: displayName,
    customerName: displayName,
    customerId: record.customerId ?? form.customerId,
    product: record.product ?? record.productName ?? form.productName,
    productName: record.productName ?? record.product ?? form.productName,
    amount: record.amount ?? record.loanAmount ?? form.loanAmount,
    applicationDate: record.applicationDate ?? record.createdAt ?? form.applicationDate ?? form.effectiveDate,
    // The retail loan API returns the application status as accountStatus.
    status: record.status ?? record.applicationStatus ?? record.accountStatus ?? form.status ?? form.accountStatus,
    branch: record.branch ?? record.branchName ?? form.branch ?? form.branchName,
    retailLoanForm: form,
  };
}

function getPageItems(result) {
  if (Array.isArray(result)) return result;
  const candidates = [
    result?.content,
    result?.items,
    result?.records,
    result?.data,
    result?.retailLoanApplications,
    result?.applications,
    result?.data?.content,
    result?.data?.items,
    result?.data?.records,
    result?.data?.retailLoanApplications,
  ];
  return candidates.find(Array.isArray) || null;
}

export async function getRetailLoanApplications({
  page = 0,
  size = 10,
  status = '',
  search = '',
  signal,
} = {}) {
  if (!Number.isInteger(page) || page < 0) {
    throw new Error('The retail loan application page must be a non-negative integer.');
  }
  if (!Number.isInteger(size) || size < 1) {
    throw new Error('The retail loan application page size must be a positive integer.');
  }

  const result = await request('GET', '/retail-loan', {
    params: { page, size, status, search },
    signal,
  });
  const items = getPageItems(result);
  if (!items) {
    throw new Error('The retail loan application service returned an unsupported application list.');
  }

  const totalElementsValue = Number(
    result?.totalElements
    ?? result?.totalCount
    ?? result?.total
    ?? result?.data?.totalElements
    ?? result?.data?.totalCount,
  );
  const totalPagesValue = Number(
    result?.totalPages
    ?? result?.pageCount
    ?? result?.data?.totalPages,
  );
  return {
    items: items.map((application) => normalizeApplication(application)),
    totalElements: Number.isFinite(totalElementsValue) && totalElementsValue >= 0
      ? totalElementsValue
      : null,
    totalPages: Number.isFinite(totalPagesValue) && totalPagesValue >= 0
      ? totalPagesValue
      : null,
  };
}

export async function getAllRetailLoanApplications({ status = '', search = '', signal } = {}) {
  const size = 10;
  const items = [];
  let page = 0;
  let firstPage;

  while (true) {
    const result = await getRetailLoanApplications({
      page,
      size,
      status,
      search,
      signal,
    });
    if (page === 0) firstPage = result;
    items.push(...result.items);

    const totalPages = firstPage.totalPages
      ?? (firstPage.totalElements === null
        ? null
        : Math.ceil(firstPage.totalElements / size));
    if (totalPages !== null) {
      if (page + 1 >= totalPages) break;
      if (!result.items.length) {
        throw new Error('The retail loan application service returned an incomplete paginated result.');
      }
    } else if (result.items.length < size) {
      break;
    }

    page += 1;
    if (page >= 10000) {
      throw new Error('The retail loan application list exceeded the supported page limit.');
    }
  }

  if (firstPage.totalElements !== null && items.length < firstPage.totalElements) {
    throw new Error('The retail loan application service returned an incomplete paginated result.');
  }

  return {
    items,
    totalElements: firstPage.totalElements ?? items.length,
  };
}

export async function getRetailLoanApplication(applicationId, signal) {
  const id = String(applicationId ?? '').trim();
  if (!id) throw new Error('The retail loan application ID is missing.');

  const result = await request(
    'GET',
    `/retail-loan/${encodeURIComponent(id)}`,
    { signal },
  );
  const record = result?.retailLoanApplication || result?.application || result;
  if (
    !isRecord(record)
    || !(
      isRecord(record.retailLoanForm)
      || record.id !== undefined
      || record.applicationId !== undefined
      || record.application_id !== undefined
      || record.loanApplicationId !== undefined
      || record.loan_application_id !== undefined
      || record.retailLoanApplicationId !== undefined
      || record.retail_loan_application_id !== undefined
      || record.loanAccountNumber !== undefined
    )
  ) {
    throw new Error('The retail loan application service returned an unsupported application record.');
  }
  const application = normalizeApplication(result);
  return {
    ...application,
    id: application.id ?? id,
  };
}

function getRetailLoanForm(payload) {
  const form = payload?.retailLoanForm ?? payload;
  if (!isRecord(form)) {
    throw new Error('Retail loan application details are missing.');
  }
  return form;
}

export async function createRetailLoanApplication(payload) {
  const retailLoanForm = getRetailLoanForm(payload);
  const result = await request('POST', '/retail-loan', {
    data: { retailLoanForm },
  });
  return normalizeApplication(result, retailLoanForm);
}

export async function updateRetailLoanApplication(applicationId, payload) {
  const id = String(applicationId ?? '').trim();
  if (!id) throw new Error('The retail loan application ID is missing.');

  const retailLoanForm = getRetailLoanForm(payload);
  const result = await request(
    'PUT',
    `/retail-loan/${encodeURIComponent(id)}`,
    { data: { retailLoanForm } },
  );
  return normalizeApplication(result, retailLoanForm);
}