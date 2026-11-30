const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, '') || '';
const API_ROOT = `${API_BASE_URL.replace(/\/api(?:\/v\d+)?$/i, '')}/api`;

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

  let response;
  try {
    response = await fetch(`${API_ROOT}${path}`, {
      ...options,
      headers: { ...getHeaders(), ...options.headers },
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
    throw new Error(
      result?.message || result?.error || `Customer request failed (${response.status}).`,
    );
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
      pinCode: customer.pinCode,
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
    payload.previousEmployment = customer.previousEmployment;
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

  if (stepIndex >= 4) payload.loanHistory = customer.loanHistory;
  if (stepIndex >= 5) payload.references = customer.references;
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
