const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, '') || '';
const API_ROOT = `${API_BASE_URL.replace(/\/api(?:\/v\d+)?$/i, '')}/api`;
const INVALID_BANK_ACCOUNT_NUMBER_MESSAGE =
  'enter a valid bank account number 9 to 18 digits.';
const INVALID_REPEATED_ACCOUNT_NUMBER_MESSAGE = 'Enter a valid account number';
const INVALID_LOAN_TYPE_MESSAGE = 'Type of loan can contain letters and spaces only.';

function getHeaders() {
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

async function requestCustomersApi(path, options = {}) {
  if (!API_BASE_URL) {
    throw new Error('NEXT_PUBLIC_API_URL is not configured.');
  }

  const headers = { ...getHeaders(), ...options.headers };
  if (typeof FormData !== 'undefined' && options.body instanceof FormData) {
    // Let the browser set multipart/form-data with its boundary.
    delete headers['Content-Type'];
  }

  let response;
  try {
    response = await fetch(`${API_ROOT}${path}`, {
      ...options,
      headers,
      cache: 'no-store',
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error('Unable to reach the customer service. Check your connection and try again.');
    }
    throw error;
  }

  const result = await response.json().catch(() => null);
  if (!response.ok || result?.success === false) {
    const message = result?.message || result?.error || `Customer request failed (${response.status}).`;
    // Validation responses carry per-field messages in "errors"; show them instead of only the summary.
    const validationErrors = result?.errors && typeof result.errors === 'object'
      ? Object.fromEntries(
        Object.entries(result.errors)
          .filter(([, value]) => Boolean(value))
          .map(([field, value]) => [field, typeof value === 'string' ? value : String(value)])
      )
      : {};
    const fieldErrors = Object.values(validationErrors);
    const requestError = new Error(fieldErrors.length ? `${message}: ${fieldErrors.join('; ')}` : message);
    requestError.validationErrors = validationErrors;
    throw requestError;
  }

  return result;
}

function getList(result, description) {
  const candidates = [
    result,
    result?.data,
    result?.customers,
    result?.documents,
    result?.items,
    result?.content,
    result?.data?.customers,
    result?.data?.documents,
    result?.data?.items,
    result?.data?.content,
  ];
  const list = candidates.find(Array.isArray);
  if (!list) {
    throw new Error(`The customer service returned an unexpected ${description} list.`);
  }
  return list;
}

function getTotalPages(result) {
  const sources = [result?.data, result];
  for (const source of sources) {
    const totalPages = Number(source?.totalPages ?? source?.total_pages);
    if (Number.isInteger(totalPages) && totalPages >= 0) return totalPages;
  }
  return null;
}


// Previous employment and loan history rows are optional: the form ignores a row the user
// left blank, so leave it out of the payload too (the API would validate it and reject the step).
const withoutBlankRows = (rows, ignoredKeys = []) => (Array.isArray(rows)
  ? rows.filter((row) => Object.entries(row || {}).some(([key, value]) =>
    !ignoredKeys.includes(key) && String(value ?? '').trim()))
  : rows);

export async function createIndividualCustomer(customer, stepIndex = 6) {
  return requestCustomersApi('/customers', {
    method: 'POST',
    body: serializeCustomer(toCustomerPayload(customer, stepIndex)),
  });
}

function toCustomerPayload(customer, stepIndex) {
  const parsedBranchId = customer.branchId === '' || customer.branchId == null
    ? null
    : Number(customer.branchId);

  const payload = {
    branchId: Number.isSafeInteger(parsedBranchId) ? parsedBranchId : null,
    leadId: customer.leadId || null,
  };

  if (stepIndex >= 0) {
    Object.assign(payload, {
      personal: {
        title: customer.title,
        firstName: customer.fullName,
        middleName: customer.middleName,
        lastName: customer.lastName,
        dob: customer.dob,
        gender: customer.gender,
        maritalStatus: customer.maritalStatus,
        customerType: customer.customerType,
        membershipNumber: customer.membershipNumber,
        kycStatus: customer.kycStatus,
        occupation: customer.occupation,
        mobile: customer.mobileNo,
        alternateContact: customer.alternateContact,
        email: customer.email,
      },
      identity: {
        panNumber: customer.panCard,
        aadhaarNumber: customer.aadhaarNumber,
        ckycNumber: customer.kycRegn,
      },
      family: {
        fatherTitle: customer.fatherTitle,
        fatherFirstName: customer.fatherFirstName,
        fatherMiddleName: customer.fatherMiddleName,
        fatherLastName: customer.fatherLastName,
        motherTitle: customer.motherTitle,
        motherFirstName: customer.motherFirstName,
        motherMiddleName: customer.motherMiddleName,
        motherLastName: customer.motherLastName,
        spouseTitle: customer.spouseTitle,
        spouseFirstName: customer.spouseFirstName,
        spouseMiddleName: customer.spouseMiddleName,
        spouseLastName: customer.spouseLastName,
      },
    });
  }

  if (stepIndex >= 1) {
    payload.address = {
      residentialStatus: customer.residentialStatus,
      residentialType: customer.residentialType,
      flatBuildingName: customer.flatBuildingName,
      streetRoad: customer.streetRoad,
      landmark: customer.landMark,
      city: customer.city,
      state: customer.state,
      // Backend AddressRequest field is "pincode"; "pinCode" was silently dropped.
      pincode: customer.pinCode,
    };
  }

  if (stepIndex >= 2) {
    payload.employment = {
      employmentType: customer.employmentType,
      employerType: customer.employerType,
      loanCategory: customer.loanCategory,
      designation: customer.designation,
      employerName: customer.employerName,
      dateOfJoining: customer.dateOfJoining,
      qualification: customer.qualification,
      empEmailId: customer.empEmailId,
      listedStatus: customer.listedStatus,
      yearsOfService: customer.yearsOfService,
      location: customer.location,
      dateOfRetirement: customer.dateOfRetirement,
      appointmentLetter: customer.appointmentLetter,
    };
    payload.previousEmployment = withoutBlankRows(customer.previousEmployment);
  }

  if (stepIndex >= 3) {
    Object.assign(payload, {
      income: {
        annualIncome: customer.annualIncome,
        otherSourceIncome: customer.otherSourceIncome,
        totalGrossIncome: customer.totalGrossIncome,
        totalNetIncome: customer.totalNetIncome,
        incomeTax: customer.incomeTax,
        incomeTaxFilerStatus: customer.incomeTaxFilerStatus,
        riskCategory: customer.riskCategory,
        salaryCertificate: customer.salaryCertificate,
        formNo16: customer.formNo16,
      },
      bank: {
        bankName: customer.bankName,
        accountNumber: customer.bankAccountNo,
        accountType: customer.bankAccountType,
        accountStatus: customer.bankAccountStatus,
      },
      taxReturns: customer.taxReturns,
    });
  }

  if (stepIndex >= 4) {
    payload.loanHistory = withoutBlankRows(customer.loanHistory, ['id', 'source']);
    for (const [index, loan] of (payload.loanHistory || []).entries()) {
      const accountNumber = String(loan?.accountNumber ?? '');
      if (!/^\d{9,18}$/.test(accountNumber) || /^(\d)\1+$/.test(accountNumber)) {
        const message = /^(\d)\1+$/.test(accountNumber)
          ? INVALID_REPEATED_ACCOUNT_NUMBER_MESSAGE
          : INVALID_BANK_ACCOUNT_NUMBER_MESSAGE;
        const error = new Error(message);
        error.validationErrors = {
          [`loanHistory.${index}.accountNumber`]: message,
        };
        throw error;
      }
      if (loan?.loanType && !/^[A-Za-z ]+$/.test(String(loan.loanType))) {
        const error = new Error(INVALID_LOAN_TYPE_MESSAGE);
        error.validationErrors = {
          [`loanHistory.${index}.loanType`]: INVALID_LOAN_TYPE_MESSAGE,
        };
        throw error;
      }
    }
  }
  if (stepIndex >= 5) {
    // Backend requires each reference to carry srNo 1 or 2; the form only numbers rows on screen.
    payload.references = Array.isArray(customer.references)
      ? customer.references.map((reference, index) => ({ ...reference, srNo: index + 1 }))
      : customer.references;
  }
  if (stepIndex >= 6) payload.documents = customer.documents;

  return payload;
}

function serializeCustomer(customer) {
  return JSON.stringify(customer, (_key, value) => {
    if (typeof Blob !== 'undefined' && value instanceof Blob) {
      return {
        name: typeof File !== 'undefined' && value instanceof File ? value.name : '',
        type: value.type,
        size: value.size,
      };
    }
    return value;
  });
}

export async function updateIndividualCustomer(customerCode, customer, stepIndex = 6) {
  if (!customerCode) {
    throw new Error('The customer code is missing.');
  }
  return requestCustomersApi(`/customers/${encodeURIComponent(customerCode)}`, {
    method: 'PUT',
    body: serializeCustomer(toCustomerPayload(customer, stepIndex)),
  });
}

export async function uploadIndividualCustomerDocument(customerCode, {
  file,
  documentTypeCode,
  expiryDate,
  remarks,
}) {
  if (!customerCode) {
    throw new Error('The customer code is missing.');
  }
  if (!file) {
    throw new Error('Choose a file to upload.');
  }
  const body = new FormData();
  body.append('file', file);
  if (documentTypeCode) body.append('documentTypeCode', String(documentTypeCode));
  if (expiryDate) body.append('expiryDate', String(expiryDate));
  if (remarks) body.append('remarks', String(remarks));
  return requestCustomersApi(`/customers/${encodeURIComponent(customerCode)}/documents`, {
    method: 'POST',
    body,
  });
}

// Uploads a new file in place of a saved document; the backend soft-deletes the old one.
export async function replaceIndividualCustomerDocument(customerCode, documentId, {
  file,
  documentTypeCode,
  expiryDate,
  remarks,
}) {
  if (!customerCode || documentId == null) {
    throw new Error('The customer code or document ID is missing.');
  }
  if (!file) {
    throw new Error('Choose a file to upload.');
  }
  const body = new FormData();
  body.append('file', file);
  if (documentTypeCode) body.append('documentTypeCode', String(documentTypeCode));
  if (expiryDate) body.append('expiryDate', String(expiryDate));
  if (remarks != null) body.append('remarks', String(remarks));
  return requestCustomersApi(
    `/customers/${encodeURIComponent(customerCode)}/documents/${encodeURIComponent(documentId)}/replace`,
    { method: 'POST', body },
  );
}

export async function deleteIndividualCustomerDocument(customerCode, documentId) {
  if (!customerCode || documentId == null) {
    throw new Error('The customer code or document ID is missing.');
  }
  return requestCustomersApi(
    `/customers/${encodeURIComponent(customerCode)}/documents/${encodeURIComponent(documentId)}`,
    { method: 'DELETE' },
  );
}

// The file endpoints need the bearer token, so a plain link cannot open them; fetch the bytes instead.
export async function getIndividualCustomerDocumentFile(customerCode, documentId, fileName = 'document') {
  if (!API_BASE_URL) {
    throw new Error('NEXT_PUBLIC_API_URL is not configured.');
  }
  if (!customerCode || documentId == null) {
    throw new Error('The customer code or document ID is missing.');
  }
  const { Authorization } = getHeaders();
  let response;
  try {
    response = await fetch(
      `${API_ROOT}/customers/${encodeURIComponent(customerCode)}/documents/${encodeURIComponent(documentId)}/view`,
      { headers: { Authorization }, cache: 'no-store' },
    );
  } catch {
    throw new Error('Unable to reach the customer service. Check your connection and try again.');
  }
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.message || `The document could not be loaded (${response.status}).`);
  }
  const blob = await response.blob();
  return new File([blob], fileName, { type: blob.type || response.headers.get('Content-Type') || '' });
}

// Moves a DRAFT customer to COMPLETED once every step and required document is saved.
export async function submitIndividualCustomer(customerCode) {
  if (!customerCode) {
    throw new Error('The customer code is missing.');
  }
  return requestCustomersApi(`/customers/${encodeURIComponent(customerCode)}/submit`, {
    method: 'POST',
  });
}

export async function getIndividualCustomer(customerCode, signal) {
  if (!customerCode) {
    throw new Error('The customer code is missing.');
  }
  return requestCustomersApi(`/customers/${encodeURIComponent(customerCode)}`, {
    method: 'GET',
    signal,
  });
}

export async function getIndividualCustomers({
  search = '',
  status = '',
  onboardingStatus = '',
  size = 10,
  signal,
} = {}) {
  if (!Number.isInteger(size) || size < 1) {
    throw new Error('The customer list page size must be a positive integer.');
  }

  const customers = [];
  let page = 0;

  while (true) {
    const params = new URLSearchParams({
      search: String(search),
      page: String(page),
      size: String(size),
    });
    if (status) params.set('status', String(status));
    if (onboardingStatus) params.set('onboardingStatus', String(onboardingStatus));

    const result = await requestCustomersApi(`/customers?${params.toString()}`, {
      method: 'GET',
      signal,
    });
    const pageCustomers = getList(result, 'customer');
    customers.push(...pageCustomers);

    const totalPages = getTotalPages(result);
    if (totalPages !== null ? page + 1 >= totalPages : pageCustomers.length < size) {
      return customers;
    }

    page += 1;
  }
}

export async function getIndividualCustomerDocuments(customerCode) {
  if (!customerCode) {
    throw new Error('The customer code is missing.');
  }
  const result = await requestCustomersApi(
    `/customers/${encodeURIComponent(customerCode)}/documents`,
    { method: 'GET' },
  );
  return getList(result, 'customer document');
}
