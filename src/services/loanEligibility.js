import axios from 'axios';

const ELIGIBILITY_PROXY_URL = '/api/loan-eligibility-proxy';
const LEADS_API_URL = '/api/lead-proxy/leads';

function getValidationErrors(payload) {
  const source = payload?.data ?? payload;
  const validation = source?.validationErrors
    ?? source?.fieldErrors
    ?? source?.errors
    ?? source?.violations;
  if (Array.isArray(validation)) {
    return Object.fromEntries(validation.map(item => [
      item?.field ?? item?.propertyPath ?? item?.path ?? item?.name ?? 'general',
      item?.message ?? item?.defaultMessage ?? String(item)
    ]));
  }
  if (validation && typeof validation === 'object') {
    return Object.fromEntries(Object.entries(validation).map(([field, value]) => [
      field,
      typeof value === 'string'
        ? value
        : value?.message ?? value?.defaultMessage ?? JSON.stringify(value)
    ]));
  }
  return {};
}

function getResponseError(payload, fallback) {
  const error = new Error(payload?.message || payload?.error || fallback);
  error.validationErrors = getValidationErrors(payload);
  return error;
}

function addRequestContext(error, endpoint, status) {
  const statusText = Number.isInteger(status) ? ` (HTTP ${status})` : '';
  const requestError = new Error(`${endpoint}${statusText}: ${error.message}`);
  requestError.validationErrors = error.validationErrors || {};
  return requestError;
}

function getAssessmentRequestError(error, fallback) {
  if (axios.isAxiosError(error)) {
    const responseData = error.response?.data;
    const validationErrors = getValidationErrors(responseData);
    const message = responseData?.message
      || responseData?.error
      || (Object.keys(validationErrors).length
        ? 'The assessment was rejected. Review the validation errors and try again.'
        : error.response
          ? fallback
          : 'Unable to reach the loan eligibility service. Check your connection and try again.');
    const requestError = new Error(message);
    requestError.validationErrors = validationErrors;
    return requestError;
  }
  return error instanceof Error ? error : new Error(fallback);
}

function authHeaders() {
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
  try {
    const authData = JSON.parse(window.localStorage.getItem('authData') || '{}');
    if (authData.accessToken) headers.Authorization = `Bearer ${authData.accessToken}`;
  } catch {
    throw new Error('Your sign-in session is invalid. Please sign in again.');
  }
  return headers;
}

function getLeadRequestError(error) {
  if (axios.isAxiosError(error)) {
    const responseData = error.response?.data;
    const message = responseData?.message || responseData?.error;
    if (typeof message === 'string' && message.trim()) return message;
    if (!error.response) {
      return 'Unable to reach the lead service. Check your connection and try again.';
    }
  }
  return error instanceof Error ? error.message : 'Unable to load leads.';
}

export async function getEligibilityLeads({
  page = 0,
  size = 10,
  status = '',
  search = '',
  signal
} = {}) {
  try {
    const response = await axios.get(LEADS_API_URL, {
      params: { page, size, status, search },
      headers: authHeaders(),
      signal
    });
    const payload = response.data;
    if (payload?.success === false) {
      throw new Error(payload.message || payload.error || 'Unable to load leads.');
    }

    const result = payload?.data ?? payload;
    const items = Array.isArray(result)
      ? result
      : [
          result?.content,
          result?.items,
          result?.leads,
          result?.records,
          result?.data?.content,
          result?.data?.items,
          result?.data?.leads
        ].find(Array.isArray);

    if (!items) {
      throw new Error('The lead service returned an unsupported lead list.');
    }

    const totalValue = result?.totalElements
      ?? result?.totalCount
      ?? result?.total
      ?? result?.data?.totalElements;
    const totalElements = Number(totalValue);
    const totalPagesValue = result?.totalPages ?? result?.data?.totalPages;
    const totalPagesNumber = Number(totalPagesValue);
    const totalPages = Number.isFinite(totalPagesNumber) && totalPagesNumber >= 0
      ? totalPagesNumber
      : Number.isFinite(totalElements) && totalValue !== undefined
        ? Math.ceil(totalElements / size)
        : null;
    const hasNext = totalPages !== null
      ? page + 1 < totalPages
      : typeof result?.hasNext === 'boolean'
        ? result.hasNext
        : typeof result?.last === 'boolean'
          ? !result.last
          : items.length === size;

    return {
      items,
      totalElements: Number.isFinite(totalElements) ? totalElements : items.length,
      totalPages,
      hasNext
    };
  } catch (error) {
    throw new Error(getLeadRequestError(error));
  }
}

export async function assessLoanEligibility(assessment) {
  const submitEndpoint = 'POST /api/loan-eligibility/assess';
  let postResponse;

  try {
    postResponse = await axios.post(`${ELIGIBILITY_PROXY_URL}/assess`, assessment, {
      headers: authHeaders()
    });
  } catch (error) {
    throw addRequestContext(
      getAssessmentRequestError(error, 'Unable to assess loan eligibility.'),
      submitEndpoint,
      error?.response?.status
    );
  }

  const postResult = postResponse.data;
  if (postResult?.success === false) {
    throw addRequestContext(
      getResponseError(postResult, 'Unable to assess loan eligibility.'),
      submitEndpoint,
      postResponse.status
    );
  }

  const postData = postResult?.data ?? postResult;
  const assessmentId = postData?.assessmentId
    ?? postData?.assessment_id
    ?? postData?.assessment?.assessmentId
    ?? postData?.assessment?.assessment_id
    ?? postData?.id;
  if (assessmentId === undefined || assessmentId === null || assessmentId === '') {
    throw new Error('The assessment was submitted, but the response did not include an assessment ID.');
  }

  let getResponse;
  try {
    getResponse = await axios.get(
      `${ELIGIBILITY_PROXY_URL}/${encodeURIComponent(assessmentId)}`,
      { headers: authHeaders() }
    );
  } catch (error) {
    throw addRequestContext(
      getAssessmentRequestError(error, 'Unable to retrieve the assessment result.'),
      'GET /api/loan-eligibility/{assessmentId}',
      error?.response?.status
    );
  }

  if (getResponse.data?.success === false) {
    throw addRequestContext(
      getResponseError(
        getResponse.data,
        'Unable to retrieve the assessment result.'
      ),
      'GET /api/loan-eligibility/{assessmentId}',
      getResponse.status
    );
  }

  const getData = getResponse.data?.data ?? getResponse.data;
  return {
    assessmentId,
    // The per-ratio statuses (ratios) and warnings come only with the assess response,
    // so keep them when the stored assessment does not return them.
    result: getData && typeof getData === 'object'
      ? {
        ...getData,
        ratios: getData.ratios ?? postData?.ratios,
        warnings: getData.warnings ?? postData?.warnings
      }
      : getData
  };
}