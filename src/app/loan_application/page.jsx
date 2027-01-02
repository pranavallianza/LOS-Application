'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from '../../lib/navigation';
import {
  FilePlus2,
  Search,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  X,
  Check,
} from 'lucide-react';
import AppShell from '../../components/AppShell';
import Card from '../../components/Card';
import {
  isGoldLoanApplication,
  readSavedGoldLoanApplications,
  getApplicationId,
  getCustomerName,
  getStatusLabel,
  formatAmount,
  formatApplicationDate,
  getStatusClass,
  GoldLoanApplicationView,
  LoanApplicationFormPage,
  persistGoldLoanApplication,
} from '../../components/GoldLoanApplication';
import RetailLoanApplicationForm, {
  readSavedRetailLoanApplications,
} from '../../components/RetailLoanApplicationForm';
import RetailLoanApplicationView from '../../components/RetailLoanApplicationView';
import { getLookupTypes } from '../../services/lookups';
import {
  createRetailLoanApplication as createRetailLoanApplicationApi,
  getAllRetailLoanApplications,
  getRetailLoanApplication,
  updateRetailLoanApplication as updateRetailLoanApplicationApi,
} from '../../services/retail_loan_application';
import { ensurePermission } from '../../lib/permissions';

const PAGE_SIZE = 5;
const normalizeLookupName = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function getApplicationDateKey(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';

  const isoDate = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoDate) return `${isoDate[1]}-${isoDate[2]}-${isoDate[3]}`;

  const localDate = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (localDate) {
    const day = Number(localDate[1]);
    const month = Number(localDate[2]);
    if (day <= 31 && month <= 12) {
      return `${localDate[3]}-${localDate[2].padStart(2, '0')}-${localDate[1].padStart(2, '0')}`;
    }
  }

  const parsedDate = new Date(text);
  if (!Number.isNaN(parsedDate.getTime())) {
    const year = parsedDate.getFullYear();
    const month = String(parsedDate.getMonth() + 1).padStart(2, '0');
    const day = String(parsedDate.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  return '';
}

function withCurrentLookupValue(options, currentValue) {
  const value = String(currentValue ?? '');
  return value && !options.some((option) => option.value === value)
    ? [{ value, label: value }, ...options]
    : options;
}

export default function LoanDashboardPage() {
  const router = useRouter();
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [dashboardApplications, setDashboardApplications] = useState([]);
  const [applicationsLoading, setApplicationsLoading] = useState(true);
  const [applicationsError, setApplicationsError] = useState('');
  const [selectedApplication, setSelectedApplication] = useState(null);
  const [applicationEdit, setApplicationEdit] = useState(null);
  const [applicationEditErrors, setApplicationEditErrors] = useState({});
  const [applicationRoute, setApplicationRoute] = useState(null);
  const [savedApplicationsLoaded, setSavedApplicationsLoaded] = useState(false);
  const [persistenceError, setPersistenceError] = useState('');
  const [applicationSaveNotice, setApplicationSaveNotice] = useState('');
  const [showRetailForm, setShowRetailForm] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [applicationStatusOptions, setApplicationStatusOptions] = useState([]);
  const [applicationStatusLoading, setApplicationStatusLoading] = useState(true);
  const [applicationStatusError, setApplicationStatusError] = useState('');
  const [routedApplication, setRoutedApplication] = useState(null);
  const [routedApplicationLoading, setRoutedApplicationLoading] = useState(false);
  const [routedApplicationError, setRoutedApplicationError] = useState('');
  const [apiApplicationIds, setApiApplicationIds] = useState(() => new Set());
  const applications = dashboardApplications;

  useEffect(() => {
    if (!applicationSaveNotice) return undefined;
    const timeoutId = window.setTimeout(() => setApplicationSaveNotice(''), 3000);
    return () => window.clearTimeout(timeoutId);
  }, [applicationSaveNotice]);

  useEffect(() => {
    try {
      const savedApplications = [
        ...readSavedGoldLoanApplications(),
        ...readSavedRetailLoanApplications(),
      ];
      setDashboardApplications((currentApplications) => {
        const existingIds = new Set(currentApplications.map(getApplicationId));
        return [
          ...currentApplications,
          ...savedApplications.filter(
            (saved) => !existingIds.has(getApplicationId(saved)),
          ),
        ];
      });
    } catch (error) {
      setPersistenceError(
        error instanceof Error
          ? `Saved loan applications could not be loaded: ${error.message}`
          : 'Saved loan applications could not be loaded from this browser.',
      );
    } finally {
      setSavedApplicationsLoaded(true);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadRetailLoanApplications() {
      setApplicationsLoading(true);
      setApplicationsError('');
      try {
        const { items } = await getAllRetailLoanApplications({
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          const applicationIds = new Set(items.map(getApplicationId));
          setApiApplicationIds(applicationIds);
          setDashboardApplications((currentApplications) => {
            const locallySavedApplications = currentApplications.filter(
              (application) => !applicationIds.has(getApplicationId(application)),
            );
            return [
              ...items,
              ...locallySavedApplications,
            ];
          });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setApplicationsError(
            error instanceof Error ? error.message : 'Unable to load retail loan applications.',
          );
        }
      } finally {
        if (!controller.signal.aborted) setApplicationsLoading(false);
      }
    }

    loadRetailLoanApplications();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const syncApplicationRoute = () => {
      const params = new URLSearchParams(window.location.search);
      const viewId = params.get('view');
      const editId = params.get('edit');
      if (viewId && !editId) {
        setApplicationRoute({ mode: 'view', id: viewId });
      } else if (editId && !viewId) {
        setApplicationRoute({ mode: 'edit', id: editId });
      } else {
        setApplicationRoute(null);
      }
    };

    syncApplicationRoute();
    window.addEventListener('popstate', syncApplicationRoute);
    return () => window.removeEventListener('popstate', syncApplicationRoute);
  }, []);

  useEffect(() => {
    if (!applicationRoute || !savedApplicationsLoaded || applicationsLoading) {
      setRoutedApplication(null);
      setRoutedApplicationError('');
      setRoutedApplicationLoading(Boolean(applicationRoute));
      return undefined;
    }

    const localApplication = applications.find(
      (record) => getApplicationId(record) === applicationRoute.id,
    );
    if (
      localApplication
      && (isGoldLoanApplication(localApplication) || !apiApplicationIds.has(applicationRoute.id))
    ) {
      setRoutedApplication(localApplication);
      setRoutedApplicationError('');
      setRoutedApplicationLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    setRoutedApplication(null);
    setRoutedApplicationError('');
    setRoutedApplicationLoading(true);

    async function loadApplication() {
      try {
        const application = await getRetailLoanApplication(applicationRoute.id, controller.signal);
        if (!controller.signal.aborted) setRoutedApplication(application);
      } catch (error) {
        if (!controller.signal.aborted) {
          setRoutedApplicationError(
            error instanceof Error ? error.message : 'Unable to load the loan application.',
          );
        }
      } finally {
        if (!controller.signal.aborted) setRoutedApplicationLoading(false);
      }
    }

    loadApplication();
    return () => controller.abort();
  }, [
    applicationRoute,
    applications,
    applicationsLoading,
    apiApplicationIds,
    savedApplicationsLoaded,
  ]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadApplicationStatuses() {
      try {
        const lookupTypes = (await getLookupTypes(controller.signal))
          .filter((lookup) => lookup.status === 'Active');
        const aliases = ['applicationstatus', 'loanapplicationstatus', 'status'];
        const lookup = lookupTypes.find((item) => (
          [item.code, item.name, item.description]
            .some((value) => aliases.includes(normalizeLookupName(value)))
        ));
        if (!lookup) throw new Error('The active Application Status lookup was not found.');

        const subLookups = Array.isArray(lookup.subLookups) ? lookup.subLookups : [];
        const options = subLookups
          .filter((option) => {
            const status = String(option.status ?? '').toUpperCase();
            return status ? status === 'ACTIVE' : option.isActive !== false;
          })
          .map((option) => {
            const value = option.name || option.code || option.description || '';
            return {
              value,
              label: option.description || option.name || option.code || '',
            };
          })
          .filter((option) => option.value && option.label);
        if (!options.length) throw new Error('The active Application Status lookup has no sub-lookups.');

        if (!controller.signal.aborted) {
          setApplicationStatusOptions(options);
          setApplicationStatusError('');
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setApplicationStatusError(error instanceof Error ? error.message : 'Unable to load application status options.');
        }
      } finally {
        if (!controller.signal.aborted) setApplicationStatusLoading(false);
      }
    }

    loadApplicationStatuses();
    return () => controller.abort();
  }, []);

  const applicationRows = useMemo(
    () =>
      applications.map((application, index) => ({
        application,
        sourceIndex: index,
        id: getApplicationId(application),
        customerName: getCustomerName(application),
        customerId: application.customerId
          || application.retailLoanForm?.customerId
          || application.goldLoanForm?.customerId
          || 'Not available',
        loanType: application.product || application.loanType || 'Not specified',
        applicationDateKey: getApplicationDateKey(
          application.applicationDate || application.createdAt || application.date,
        ),
      })),
    [applications],
  );

  const statusFilterOptions = useMemo(() => {
    const optionsByStatus = new Map();
    applicationStatusOptions.forEach((option) => {
      const key = normalizeLookupName(getStatusLabel(option.label || option.value));
      if (key && !optionsByStatus.has(key)) optionsByStatus.set(key, option);
    });
    applications.forEach((application) => {
      const value = String(application.status ?? '').trim();
      const label = String(getStatusLabel(value));
      const key = normalizeLookupName(label);
      if (value && key && !optionsByStatus.has(key)) {
        optionsByStatus.set(key, { value, label });
      }
    });
    return Array.from(optionsByStatus.values());
  }, [applicationStatusOptions, applications]);

  const filteredRows = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();
    const selectedStatus = statusFilterOptions.find((option) => option.value === statusFilter);
    const selectedStatusKeys = [statusFilter, selectedStatus?.label]
      .map(normalizeLookupName)
      .filter(Boolean);

    return applicationRows.filter(({ application, id, customerName, customerId, loanType, applicationDateKey }) => {
      const searchMatches = !normalizedSearch
        || [id, customerName, customerId, loanType].some((value) =>
          String(value).toLowerCase().includes(normalizedSearch),
        );
      const recordStatusKeys = [
        application.status,
        getStatusLabel(application.status),
      ].map(normalizeLookupName);
      const statusMatches = statusFilter === 'All'
        || selectedStatusKeys.some((key) => recordStatusKeys.includes(key));
      const fromDateMatches = !fromDate || Boolean(applicationDateKey && applicationDateKey >= fromDate);
      const toDateMatches = !toDate || Boolean(applicationDateKey && applicationDateKey <= toDate);
      return searchMatches && statusMatches && fromDateMatches && toDateMatches;
    });
  }, [applicationRows, searchTerm, statusFilter, statusFilterOptions, fromDate, toDate]);
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const pageRows = filteredRows.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const formatApplicationIdDisplay = (value) => {
    const text = String(value ?? '').replace(/\s+/g, ' ').trim();
    return text || 'Not available';
  };

  const openApplication = (application, index, mode) => {
    if (mode === 'edit' && !ensurePermission('loan_application.update')) return;
    const id = getApplicationId(application);
    if (id === 'Not available') {
      setPersistenceError('This loan application does not have an application ID and cannot be opened.');
      return;
    }

    setSelectedApplication(null);
    setApplicationRoute({ mode, id });
    router.push(`/loan_application?${mode}=${encodeURIComponent(id)}`);
  };

  const returnToLoanDashboard = () => {
    setApplicationRoute(null);
    router.push('/loan_application');
  };

  const saveRetailLoanApplication = async (updatedApplication) => {
    const applicationId = getApplicationId(updatedApplication);
    if (applicationId === 'Not available') {
      throw new Error('The retail loan application ID is missing.');
    }

    const response = await updateRetailLoanApplicationApi(applicationId, updatedApplication);
    const savedApplication = {
      ...updatedApplication,
      ...response,
      id: response.id ?? applicationId,
      customer: response.customer || updatedApplication.customer,
      customerName: response.customerName || updatedApplication.customerName,
      product: response.product || updatedApplication.product,
      productName: response.productName || updatedApplication.productName,
      amount: response.amount ?? updatedApplication.amount,
      applicationDate: response.applicationDate || updatedApplication.applicationDate,
      status: response.status || updatedApplication.status,
      branch: response.branch || updatedApplication.branch,
      retailLoanForm: response.retailLoanForm || updatedApplication.retailLoanForm,
    };
    setApiApplicationIds((currentIds) => new Set([...currentIds, applicationId]));
    setDashboardApplications((currentApplications) => {
      const exists = currentApplications.some((application) => (
        getApplicationId(application) === applicationId
      ));
      return exists
        ? currentApplications.map((application) => (
          getApplicationId(application) === applicationId ? savedApplication : application
        ))
        : [savedApplication, ...currentApplications];
    });
    setApplicationSaveNotice('Application updated successfully!');
    setPersistenceError('');
    setApplicationsError('');
    return savedApplication;
  };

  const saveGoldLoanApplication = (updatedApplication) => {
    persistGoldLoanApplication(updatedApplication);
    setDashboardApplications((currentApplications) => currentApplications.map((application) => (
      getApplicationId(application) === getApplicationId(updatedApplication)
        ? { ...application, ...updatedApplication }
        : application
    )));
    setApplicationSaveNotice('Application submitted successfully!');
    setPersistenceError('');
  };

  const createRetailLoanApplication = async (newApplication) => {
    const response = await createRetailLoanApplicationApi(newApplication);
    const applicationId = getApplicationId(response);
    if (applicationId === 'Not available') {
      throw new Error('The retail loan application API did not return an application ID.');
    }
    const savedApplication = {
      ...newApplication,
      ...response,
      id: applicationId,
      customer: response.customer || newApplication.customer,
      customerName: response.customerName || newApplication.customerName,
      product: response.product || newApplication.product,
      productName: response.productName || newApplication.productName,
      amount: response.amount ?? newApplication.amount,
      applicationDate: response.applicationDate || newApplication.applicationDate,
      status: response.status || newApplication.status,
      branch: response.branch || newApplication.branch,
      retailLoanForm: response.retailLoanForm || newApplication.retailLoanForm,
    };
    setApiApplicationIds((currentIds) => new Set([...currentIds, applicationId]));
    setDashboardApplications((currentApplications) => [
      savedApplication,
      ...currentApplications.filter(
        (application) => getApplicationId(application) !== applicationId,
      ),
    ]);
    setApplicationSaveNotice('Application submitted successfully!');
    setPersistenceError('');
    setApplicationsError('');
    return savedApplication;
  };

  const saveApplicationEdit = (event) => {
    event.preventDefault();
    const errors = {};
    if (!applicationEdit.customer.trim()) errors.customer = 'Customer name is required.';
    if (!applicationEdit.product.trim()) errors.product = 'Loan type is required.';
    const amount = Number(applicationEdit.amount);
    if (!applicationEdit.amount.trim() || !Number.isFinite(amount) || amount <= 0) {
      errors.amount = 'Enter a valid loan amount greater than zero.';
    }
    if (!applicationEdit.status.trim()) errors.status = 'Application status is required.';
    setApplicationEditErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setDashboardApplications((previous) => previous.map((application, index) => (
      index === selectedApplication.index
        ? {
          ...application,
          customer: applicationEdit.customer.trim(),
          customerName: applicationEdit.customer.trim(),
          product: applicationEdit.product.trim(),
          amount: String(amount),
          status: applicationEdit.status,
        }
        : application
    )));
    setSelectedApplication(null);
  };

  if (applicationRoute) {
    const application = routedApplication
      && getApplicationId(routedApplication) === applicationRoute.id
      ? routedApplication
      : null;

    if (
      !savedApplicationsLoaded
      || applicationsLoading
      || routedApplicationLoading
      || (!application && !routedApplicationError)
    ) {
      return (
        <AppShell title="Loan Application">
          <Card className="gold-application-message">
            <p>Loading application details...</p>
          </Card>
        </AppShell>
      );
    }

    if (routedApplicationError) {
      return (
        <AppShell title="Unable to Load Application">
          <PageHeader
            title="Unable to Load Application"
            action={(
              <button
                className="icon-button loan-dashboard-back"
                type="button"
                onClick={returnToLoanDashboard}
                aria-label="Back to Loan Dashboard"
              >
                <ArrowLeft size={19} aria-hidden="true" />
              </button>
            )}
          />
          <Card className="gold-application-message">
            <p role="alert">{routedApplicationError}</p>
            <button className="loan-secondary-btn" type="button" onClick={returnToLoanDashboard}>
              <ArrowLeft size={16} aria-hidden="true" />
              Return to Loan Dashboard
            </button>
          </Card>
        </AppShell>
      );
    }

    if (!application) {
      return (
        <AppShell title="Application Not Found">
          <PageHeader
            title="Loan Application Not Found"
            action={(
              <button
                className="icon-button loan-dashboard-back"
                type="button"
                onClick={returnToLoanDashboard}
                aria-label="Back to Loan Dashboard"
              >
                <ArrowLeft size={19} aria-hidden="true" />
              </button>
            )}
          />
          <Card className="gold-application-message">
            <p>
              The requested application could not be found.
            </p>
            <button className="loan-secondary-btn" type="button" onClick={returnToLoanDashboard}>
              <ArrowLeft size={16} aria-hidden="true" />
              Return to Loan Dashboard
            </button>
          </Card>
        </AppShell>
      );
    }

    if (applicationRoute.mode === 'view') {
      if (isGoldLoanApplication(application)) {
        return (
          <GoldLoanApplicationView
            key={applicationRoute.id}
            application={application}
            onBack={returnToLoanDashboard}
          />
        );
      }

      return (
        <RetailLoanApplicationView
          key={applicationRoute.id}
          application={application}
          onBack={returnToLoanDashboard}
        />
      );
    }

    if (isGoldLoanApplication(application)) {
      return (
        <LoanApplicationFormPage
          key={applicationRoute.id}
          application={application}
          onBack={returnToLoanDashboard}
          onSave={saveGoldLoanApplication}
        />
      );
    }

    return (
      <RetailLoanApplicationForm
        key={applicationRoute.id}
        application={application}
        onBack={returnToLoanDashboard}
        onSave={saveRetailLoanApplication}
      />
    );
  }

  if (showRetailForm) {
    return (
      <RetailLoanApplicationForm
        onBack={() => setShowRetailForm(false)}
        onCreate={createRetailLoanApplication}
      />
    );
  }

  return (
    <AppShell title="Loan Dashboard">
      <div className="loan-dashboard">
        {persistenceError && (
          <div className="bank-master-alert" role="alert">{persistenceError}</div>
        )}
        {applicationSaveNotice && (
          <div className="bank-master-success" role="status">
            <Check size={16} aria-hidden="true" />
            <span>{applicationSaveNotice}</span>
          </div>
        )}
        <section className="loan-management-surface" aria-labelledby="loan-management-title">
          <header className="loan-management-header">
            <div>
              <h1 id="loan-management-title">Loan Application Management</h1>
              <p>Review and manage loan applications</p>
            </div>
            <button
              className="primary-button apply-button"
              type="button"
              onClick={() => ensurePermission('loan_application.create') && setShowRetailForm(true)}
            >
              <FilePlus2 size={16} />
              Apply for Loan
            </button>
          </header>

          <form
            className="loan-filter-panel"
            onSubmit={(event) => {
              event.preventDefault();
              setSearchTerm(searchInput);
              setCurrentPage(1);
            }}
          >
            <label className="loan-filter-field loan-search-field" htmlFor="loan-application-search">
              <span>Search applications</span>
              <div className="loan-filter-control loan-search-control">
                <Search size={16} aria-hidden="true" />
                <input
                  id="loan-application-search"
                  type="text"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value.replace(/[^a-zA-Z0-9 ]/g, ''))}
                  placeholder="ID, customer, customer ID, or loan type"
                  aria-label="Search loan applications"
                />
                {searchInput && (
                  <button
                    className="loan-search-clear"
                    type="button"
                    aria-label="Clear search filter"
                    title="Clear search"
                    onClick={() => {
                      setSearchInput('');
                      setSearchTerm('');
                      setCurrentPage(1);
                    }}
                  >
                    <X size={15} aria-hidden="true" />
                  </button>
                )}
                <button
                  className={searchInput.trim() ? 'loan-search-submit has-value' : 'loan-search-submit'}
                  type="submit"
                  aria-label="Search applications"
                  title="Search"
                >
                  <Search size={15} aria-hidden="true" />
                </button>
              </div>
            </label>
            <label className="loan-filter-field" htmlFor="loan-application-status-filter">
              <span>Status</span>
              <select
                id="loan-application-status-filter"
                className="loan-filter-control"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  setCurrentPage(1);
                }}
              >
                <option value="All">All Status</option>
                {statusFilterOptions.map((option) => (
                  <option key={`${option.value}-${option.label}`} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="loan-filter-field" htmlFor="loan-application-from-date">
              <span>Application date from</span>
              <input
                id="loan-application-from-date"
                className="loan-filter-control"
                type="date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(event) => {
                  setFromDate(event.target.value);
                  setCurrentPage(1);
                }}
              />
            </label>
            <label className="loan-filter-field" htmlFor="loan-application-to-date">
              <span>Application date to</span>
              <input
                id="loan-application-to-date"
                className="loan-filter-control"
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(event) => {
                  setToDate(event.target.value);
                  setCurrentPage(1);
                }}
              />
            </label>
          </form>

          <Card className="loan-table-card">
            <div className="loan-table-summary">
              <strong>{filteredRows.length} {filteredRows.length === 1 ? 'application' : 'applications'}</strong>
              <span>Search covers application ID, customer name, customer ID, and loan type.</span>
            </div>

          {applicationsError && applications.length > 0 && (
            <div className="loan-table-message error-message" role="alert">
              Unable to refresh retail loan applications: {applicationsError}
            </div>
          )}

          {applicationsLoading && applications.length === 0 ? (
            <div className="loan-table-message" role="status">
              Loading loan applications...
            </div>
          ) : filteredRows.length === 0 ? (
            applicationsError ? (
              <div className="loan-table-message error-message" role="alert">
                {applicationsError === 'Applications not found'
                  ? applicationsError
                  : `Unable to load loan applications: ${applicationsError}`}
              </div>
            ) : (
              <div className="loan-table-message loan-empty-message">
                <FilePlus2 size={22} aria-hidden="true" />
                <strong>
                  {applications.length === 0
                    ? 'No loan applications yet'
                    : 'No applications match your search'}
                </strong>
                <span>
                  {applications.length === 0
                    ? 'Applications will appear here when they are available.'
                    : 'Try another application ID, customer name, customer ID, or loan type.'}
                </span>
              </div>
            )
          ) : (
            <>
            <div className="loan-table-scroll">
              <table className="loan-applications-table">
                <thead>
                  <tr>
                    <th scope="col">Sr. No.</th>
                    <th scope="col">Loan Application ID</th>
                    <th scope="col">Customer Name</th>
                    <th scope="col">Customer ID</th>
                    <th scope="col">Loan Type</th>
                    <th scope="col">Loan Amount</th>
                    <th scope="col">Application Date</th>
                    <th scope="col">Status</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map(
                    ({ application, sourceIndex, id, customerName, customerId, loanType }, index) => {
                      const displayId = formatApplicationIdDisplay(id);
                      return (
                        <tr key={`${id}-${index}`}>
                          <td>{(currentPage - 1) * PAGE_SIZE + index + 1}</td>
                          <td>
                            <strong className="application-id">{displayId}</strong>
                          </td>
                          <td>{customerName}</td>
                          <td>{customerId}</td>
                          <td>{loanType}</td>
                          <td className="loan-amount">
                            {formatAmount(application.amount)}
                          </td>
                          <td>
                            {formatApplicationDate(
                              application.applicationDate ||
                                application.createdAt ||
                                application.date,
                            )}
                          </td>
                          <td>
                            <span
                              className={`loan-status ${getStatusClass(
                                application.status,
                              )}`}
                            >
                              {getStatusLabel(application.status)}
                            </span>
                          </td>
                          <td>
                            <div className="application-actions">
                              <button
                                className="application-action-button"
                                type="button"
                                onClick={() => openApplication(application, sourceIndex, 'view')}
                                aria-label={`View application ${displayId}`}
                                title="View application"
                              >
                                <Eye size={16} aria-hidden="true" />
                              </button>
                              <button
                                className="application-action-button"
                                type="button"
                                onClick={() => openApplication(application, sourceIndex, 'edit')}
                                aria-label={`Edit application ${displayId}`}
                                title="Edit application"
                              >
                                <Pencil size={15} aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    },
                  )}
                  {Array.from({ length: PAGE_SIZE - pageRows.length }, (_, index) => (
                    <tr className="loan-empty-row" key={`empty-row-${currentPage}-${index}`} aria-hidden="true">
                      {Array.from({ length: 9 }, (_, cellIndex) => <td key={cellIndex} />)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="loan-pagination" aria-label="Loan application pagination">
              <span className="loan-pagination-summary" aria-live="polite">
                Showing {filteredRows.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0}–
                {Math.min(currentPage * PAGE_SIZE, filteredRows.length)} of {filteredRows.length}
              </span>
              <div className="loan-pagination-controls">
                <button
                  className="secondary-button loan-pagination-btn"
                  type="button"
                  onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                  disabled={currentPage === 1}
                  aria-label="Previous page"
                  title="Previous page"
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                </button>
                <span className="loan-pagination-page">{currentPage} / {pageCount}</span>
                <button
                  className="secondary-button loan-pagination-btn"
                  type="button"
                  onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))}
                  disabled={currentPage === pageCount}
                  aria-label="Next page"
                  title="Next page"
                >
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
            </>
          )}
          </Card>
        </section>

        {selectedApplication && (
          <div
            className="category-overlay"
            onClick={(event) => {
              if (event.target === event.currentTarget) setSelectedApplication(null);
            }}
          >
            <section
              className="category-dialog application-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="application-dialog-title"
            >
              <button
                className="category-close"
                type="button"
                onClick={() => setSelectedApplication(null)}
                aria-label="Close application details"
              >
                <X size={19} />
              </button>
              <div className="category-dialog-icon">
                {selectedApplication.mode === 'view'
                  ? <Eye size={20} aria-hidden="true" />
                  : <Pencil size={19} aria-hidden="true" />}
              </div>
              <h2 id="application-dialog-title">
                {selectedApplication.mode === 'view' ? 'Application Details' : 'Edit Application'}
              </h2>
              <p className="category-dialog-description">
                {selectedApplication.mode === 'view'
                  ? 'Review the selected loan application.'
                  : 'Update the displayed application record. Changes are kept in this session only.'}
              </p>

              {selectedApplication.mode === 'view' ? (
                <dl className="application-detail-list">
                  <div><dt>Application ID</dt><dd>{getApplicationId(selectedApplication.application)}</dd></div>
                  <div><dt>Customer</dt><dd>{getCustomerName(selectedApplication.application)}</dd></div>
                  <div><dt>Loan Type</dt><dd>{selectedApplication.application.product || selectedApplication.application.loanType || 'Not specified'}</dd></div>
                  <div><dt>Amount</dt><dd>{formatAmount(selectedApplication.application.amount)}</dd></div>
                  <div><dt>Status</dt><dd>{getStatusLabel(selectedApplication.application.status)}</dd></div>
                  <div><dt>Branch</dt><dd>{selectedApplication.application.branch || 'Not available'}</dd></div>
                </dl>
              ) : (
                <form className="application-edit-form" onSubmit={saveApplicationEdit} noValidate>
                  {applicationStatusError && (
                    <p className="bank-master-alert" role="alert">
                      Unable to load status dropdown values: {applicationStatusError}
                    </p>
                  )}
                  <LoanField
                    id="editApplicationCustomer"
                    label="Customer Name"
                    value={applicationEdit.customer}
                    onChange={(value) => setApplicationEdit((current) => ({ ...current, customer: value }))}
                    error={applicationEditErrors.customer}
                    maxLength={MAX_TEXT_LENGTH}
                    required
                  />
                  <LoanField
                    id="editApplicationLoanType"
                    label="Loan Type"
                    value={applicationEdit.product}
                    onChange={(value) => setApplicationEdit((current) => ({ ...current, product: value }))}
                    error={applicationEditErrors.product}
                    maxLength={MAX_TEXT_LENGTH}
                    required
                  />
                  <LoanField
                    id="editApplicationAmount"
                    label="Loan Amount (Rs.)"
                    type="number"
                    min="0.01"
                    step="any"
                    value={applicationEdit.amount}
                    onChange={(value) => setApplicationEdit((current) => ({ ...current, amount: value }))}
                    error={applicationEditErrors.amount}
                    required
                  />
                  <LoanField
                    id="editApplicationStatus"
                    label="Status"
                    value={applicationEdit.status}
                    onChange={(value) => setApplicationEdit((current) => ({ ...current, status: value }))}
                    options={withCurrentLookupValue(applicationStatusOptions, applicationEdit.status)}
                    disabled={applicationStatusLoading || !applicationStatusOptions.length}
                    error={applicationEditErrors.status}
                    required
                  />
                  <div className="application-dialog-actions">
                    <button className="loan-secondary-btn" type="button" onClick={() => setSelectedApplication(null)}>
                      Cancel
                    </button>
                    <button className="loan-primary-btn" type="submit">
                      Save Changes
                    </button>
                  </div>
                </form>
              )}
            </section>
          </div>
        )}

        <style jsx>{`
          .loan-dashboard {
            min-width: 0;
            font-size: 12px;
          }

          .loan-dashboard :global(.page-header) {
            margin-top: 0;
            margin-bottom: 12px;
            padding-top: 0;
          }

          .loan-dashboard :global(.page-header h1) {
            margin: 0;
            font-size: 24px;
            line-height: 1.2;
          }

          :global(.apply-button) {
            flex-shrink: 0;
            color: #ffffff !important;
            background: #177e7a !important;
            border-color: #177e7a !important;
            box-shadow: 0 4px 12px rgba(23, 126, 122, 0.22);
          }

          :global(.apply-button:hover) {
            color: #ffffff !important;
            background: #0c6662 !important;
            border-color: #0c6662 !important;
          }

          :global(.apply-button:focus-visible) {
            outline: 3px solid rgba(23, 126, 122, 0.35);
            outline-offset: 3px;
          }

          .loan-metrics {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 12px;
            margin-bottom: 16px;
          }

          .loan-metrics :global(.loan-metric-card) {
            min-height: 88px;
            height: 100%;
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 14px 16px;
          }

          .loan-metric-icon {
            width: 36px;
            height: 36px;
            display: grid;
            flex: 0 0 auto;
            place-items: center;
            border-radius: 8px;
          }

          .loan-metric-icon.teal {
            color: #177e7a;
            background: #e5f2f0;
          }

          .loan-metric-icon.green {
            color: #398365;
            background: #e7f3eb;
          }

          .loan-metric-icon.blue {
            color: #4e7da2;
            background: #e8f0f7;
          }

          .loan-metrics :global(.loan-metric-card p) {
            margin: 0 0 4px;
            color: #718185;
            font-size: 11px;
            line-height: 1.3;
          }

          .loan-metrics :global(.loan-metric-card strong) {
            color: #1e3f45;
            font: 700 22px Manrope, sans-serif;
            line-height: 1.1;
          }

          :global(.loan-table-card) {
            min-width: 0;
          }

          .loan-table-heading {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 12px;
            margin-bottom: 14px;
          }

          .loan-table-heading h2 {
            margin: 0;
            color: #23474c;
            font: 700 14px Manrope, sans-serif;
          }

          .loan-table-heading p {
            margin: 4px 0 0;
            color: #91a0a3;
            font-size: 10px;
          }

          .sample-data-label {
            flex-shrink: 0;
            padding: 6px 9px;
            border: 1px solid #e5ecec;
            border-radius: 20px;
            color: #718185;
            background: #f8fbfa;
            font-size: 10px;
            font-weight: 600;
          }

          .loan-search {
            min-height: 36px;
            display: flex;
            align-items: center;
            gap: 8px;
            margin-bottom: 14px;
            padding: 0 10px;
            border: 1px solid #dfe8e8;
            border-radius: 6px;
            color: #849497;
            background: #fff;
          }

          .loan-search-row {
            display: flex;
            align-items: stretch;
            gap: 8px;
            margin-bottom: 14px;
          }

          .loan-search-row .loan-search {
            flex: 1;
            min-width: 0;
            margin-bottom: 0;
          }

          .loan-search-button {
            flex: 0 0 auto;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            min-height: 36px;
            font-size: 11px;
          }

          .loan-search:focus-within {
            border-color: #70aaa4;
            box-shadow: 0 0 0 3px #177e7a18;
          }

          .loan-search input {
            width: 100%;
            min-width: 0;
            height: 34px;
            padding: 0;
            border: 0;
            outline: 0;
            color: #33474c;
            background: transparent;
            font-size: 11px;
          }

          .loan-search input::placeholder {
            color: #9aa8aa;
          }

          .loan-table-scroll {
            overflow-x: auto;
            border: 1px solid #edf2f1;
            border-radius: 6px;
          }

          .loan-applications-table {
            width: 100%;
            min-width: 980px;
            border-collapse: collapse;
            text-align: center;
            color: #617377;
            font-size: 10px;
          }

          .loan-applications-table th {
            padding: 10px 8px;
            border-top: 0;
            white-space: nowrap;
            text-align: center;
            font-weight: 700;
            color: #34565b;
          }

          .loan-applications-table td {
            padding: 10px 8px;
            white-space: nowrap;
            text-align: center;
            vertical-align: middle;
          }

          .application-id {
            color: #267a7a;
            font-weight: 700;
          }

          .loan-amount {
            color: #435f63;
            font-weight: 700;
          }

          .loan-status {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            padding: 4px 8px;
            border-radius: 20px;
            color: #617377;
            background: #eef2f2;
            font-size: 10px;
            font-weight: 700;
          }

          .loan-status.approved,
          .loan-status.disbursed {
            color: #31815e;
            background: #e7f3eb;
          }

          .loan-status.pending,
          .loan-status.awaiting-kyc,
          .loan-status.returned {
            color: #a16f35;
            background: #fbf1e2;
          }

          .loan-status.under-review {
            color: #4d7c9f;
            background: #eaf1f7;
          }

          .loan-status.rejected {
            color: #a95757;
            background: #faeaea;
          }

          .loan-pagination {
            display: flex;
            align-items: center;
            justify-content: flex-end;
            gap: 12px;
            padding: 12px 0 0;
            color: #718185;
            font-size: 11px;
          }

          .loan-pagination-controls {
            display: flex;
            align-items: center;
            justify-content: flex-end;
            gap: 10px;
          }

          .loan-pagination-page {
            white-space: nowrap;
            color: #617377;
            font-weight: 600;
          }

          .loan-pagination-btn {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            min-height: 32px;
            padding: 0 10px;
            font-size: 11px;
          }

          .loan-pagination button:disabled {
            cursor: not-allowed;
            opacity: .5;
          }

          .no-action {
            color: #a3afb0;
          }

          .application-actions {
            display: flex;
            align-items: center;
            gap: 6px;
          }

          .application-action-button {
            width: 30px;
            height: 30px;
            display: inline-grid;
            place-items: center;
            border: 1px solid #dfe8e8;
            border-radius: 6px;
            color: #267a7a;
            background: #fff;
          }

          .application-action-button:hover {
            border-color: #8bbab4;
            color: #165f5c;
            background: #edf6f4;
          }

          .application-dialog {
            width: min(100%, 560px);
          }

          .application-detail-list {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 10px;
            margin: 0;
          }

          .application-detail-list > div {
            min-width: 0;
            padding: 11px;
            border: 1px solid #e5ecec;
            border-radius: 7px;
          }

          .application-detail-list dt {
            margin-bottom: 5px;
            color: #718185;
            font-size: 10px;
          }

          .application-detail-list dd {
            margin: 0;
            overflow-wrap: anywhere;
            color: #34565b;
            font-size: 12px;
            font-weight: 700;
          }

          .application-edit-form {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 14px;
          }

          .application-dialog-actions {
            grid-column: 1 / -1;
            display: flex;
            justify-content: flex-end;
            gap: 10px;
            margin-top: 4px;
          }

          .category-overlay {
            position: fixed;
            z-index: 100;
            inset: 0;
            display: grid;
            place-items: center;
            padding: 20px;
            background: rgb(18 39 43 / 45%);
          }

          .category-dialog {
            position: relative;
            width: min(100%, 490px);
            padding: 30px;
            border: 1px solid #e5ecec;
            border-radius: 12px;
            background: #fff;
            box-shadow: 0 20px 60px rgb(23 63 73 / 20%);
          }

          .category-close {
            position: absolute;
            top: 14px;
            right: 14px;
            width: 34px;
            height: 34px;
            display: grid;
            place-items: center;
            border-radius: 6px;
            color: #718185;
          }

          .category-close:hover {
            color: #173e46;
            background: #f1f6f5;
          }

          .category-dialog-icon {
            width: 42px;
            height: 42px;
            display: grid;
            place-items: center;
            margin-bottom: 17px;
            border-radius: 9px;
            color: #177e7a;
            background: #e5f2f0;
          }

          .category-dialog h2 {
            margin: 0;
            color: #173e46;
            font: 700 20px Manrope, sans-serif;
            letter-spacing: -0.4px;
          }

          .category-dialog-description {
            margin: 8px 0 21px;
            color: #718185;
            font-size: 12px;
            line-height: 1.5;
          }

          .category-options {
            display: grid;
            gap: 10px;
          }

          .category-option {
            width: 100%;
            min-height: 76px;
            display: flex;
            align-items: center;
            gap: 13px;
            padding: 13px;
            border: 1px solid #e2eaea;
            border-radius: 8px;
            background: #fff;
            text-align: left;
            transition: border-color 0.16s ease, background-color 0.16s ease;
          }

          .category-option:hover,
          .category-option.selected {
            border-color: #8bbab4;
            background: #fbfefd;
          }

          .category-option-icon {
            width: 38px;
            height: 38px;
            display: grid;
            flex: 0 0 auto;
            place-items: center;
            border-radius: 8px;
          }

          .category-option-icon.retail {
            color: #177e7a;
            background: #e5f2f0;
          }

          .category-option-icon.corporate {
            color: #4e7da2;
            background: #e8f0f7;
          }

          .category-option-copy {
            display: grid;
            gap: 5px;
          }

          .category-option-copy strong {
            color: #34565b;
            font-size: 12px;
          }

          .category-option-copy span {
            color: #849497;
            font-size: 11px;
          }

          .category-option-arrow {
            margin-left: auto;
            color: #819396;
            font-size: 18px;
          }

          .corporate-notice {
            display: flex;
            align-items: flex-start;
            gap: 10px;
            margin-top: 14px;
            padding: 12px;
            border: 1px solid #f0dfc5;
            border-radius: 7px;
            color: #a16f35;
            background: #fffaf2;
          }

          .corporate-notice svg {
            flex: 0 0 auto;
            margin-top: 1px;
          }

          .corporate-notice div {
            display: grid;
            gap: 5px;
          }

          .corporate-notice strong {
            font-size: 11px;
          }

          .corporate-notice span {
            color: #8d795f;
            font-size: 10px;
            line-height: 1.5;
          }

          .category-back {
            margin-top: 19px;
            padding: 7px 0;
            color: #177e7a;
            font-size: 11px;
            font-weight: 700;
          }

          .category-back:hover {
            color: #0c5d5d;
            text-decoration: underline;
          }

          .apply-button:focus-visible,
          .category-option:focus-visible,
          .category-close:focus-visible,
          .category-back:focus-visible {
            outline: 3px solid #177e7a55;
            outline-offset: 2px;
          }

          @media (max-width: 900px) {
            .loan-metrics {
              gap: 11px;
            }

            .loan-metrics :global(.loan-metric-card) {
              padding: 16px;
            }

            .loan-metric-icon {
              width: 37px;
              height: 37px;
            }

            .loan-metrics :global(.loan-metric-card p) {
              font-size: 11px;
            }
          }

          @media (max-width: 640px) {
            .loan-metrics {
              grid-template-columns: 1fr;
            }

            .loan-metrics :global(.loan-metric-card) {
              min-height: 92px;
            }

            :global(.loan-table-card) {
              padding: 16px;
            }

            .loan-table-heading {
              flex-direction: column;
            }

            .category-dialog {
              padding: 24px 20px;
            }

            .application-edit-form,
            .application-detail-list {
              grid-template-columns: 1fr;
            }
          }

          /* Match the compact pale blue banking layout used across customer management. */
          :global(.los-page-wrap:has(.loan-dashboard)) {
            width: 100%;
            max-width: none;
            padding: 12px;
            background: #edf5f9;
          }

          .loan-dashboard {
            max-width: none;
            min-height: calc(100vh - 78px);
            padding: 10px 8px 22px;
            color: #183b5d;
          }

          .loan-dashboard :global(.page-header) { margin: 0 0 12px; }
          .loan-dashboard :global(.page-header h1) {
            color: #183c60;
            font: 700 20px Manrope, sans-serif;
            letter-spacing: 0;
          }
          :global(.apply-button) {
            min-height: 34px;
            padding: 0 13px;
            border: 1px solid #346c96 !important;
            border-radius: 3px;
            background: #346c96 !important;
            box-shadow: none;
            font-size: 12px;
          }
          :global(.apply-button:hover) { border-color: #285a80 !important; background: #285a80 !important; }

          .loan-metrics { gap: 10px; margin-bottom: 12px; }
          .loan-metrics :global(.loan-metric-card) {
            min-height: 76px;
            padding: 10px 14px;
            border: 1px solid #a9bfd0;
            border-radius: 3px;
            background: #edf5f9;
            box-shadow: none;
          }
          .loan-metric-icon { width: 36px; height: 36px; border-radius: 3px; color: #183b5d !important; background: #dcebf6 !important; }
          .loan-metrics :global(.loan-metric-card p) { color: #526a80; font-size: 11px; }
          .loan-metrics :global(.loan-metric-card strong) { color: #183b5d; font-size: 20px; }

          :global(.loan-table-card) {
            overflow: hidden;
            padding: 0;
            border: 1px solid #a9bfd0;
            border-radius: 3px;
            background: #edf5f9;
            box-shadow: none;
          }
          .loan-table-heading {
            min-height: 42px;
            align-items: center;
            margin: 0;
            padding: 8px 12px;
            border-bottom: 1px solid #c1d0db;
          }
          .loan-table-heading h2 { color: #183b5d; font-size: 15px; }
          .loan-search-row { margin: 0; padding: 10px 12px; border-bottom: 1px solid #c1d0db; }
          .loan-search {
            min-height: 36px;
            border: 1px solid #a9bfd0;
            border-radius: 3px;
            background: #f7fafc;
          }
          .loan-search input { height: 34px; color: #183b5d; font-size: 12px; }
          .loan-search-button { min-height: 36px; border-radius: 3px; font-size: 12px; }
          .loan-table-scroll { border: 0; border-radius: 0; }
          .loan-applications-table { color: #385169; font-size: 12px; }
          .loan-applications-table th {
            padding: 10px 12px;
            border: 1px solid #a9bfd0;
            background: #dcebf6;
            color: #183b5d;
            font-size: 11px;
          }
          .loan-applications-table td { padding: 9px 12px; border-bottom: 1px solid #c1d0db; background: #edf5f9; }
          .loan-applications-table tbody tr:hover td { background: #dcebf6; }
          .application-id { color: #183b5d; }
          .loan-table-message { color: #526a80; }
          .loan-empty-message {
            display: flex;
            min-height: 120px;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 10px;
            padding: 24px 16px;
            text-align: center;
          }
          .loan-empty-message > :global(svg) { flex: 0 0 auto; }
          .loan-empty-message strong { line-height: 1.5; }
          .loan-empty-message span { line-height: 1.6; }

          @media (max-width: 640px) {
            :global(.loan-table-card) { padding: 0; }
            .loan-table-heading { flex-direction: row; }
            .loan-search-row { flex-direction: column; }
          }

          .loan-management-surface {
            max-width: 1540px;
            margin: 4px auto 0;
            padding: 14px;
            border: 1px solid #dce7ed;
            border-radius: 10px;
            background: #fff;
            box-shadow: 0 2px 8px rgba(31, 49, 71, .035);
          }

          .loan-management-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            margin: 0 0 15px;
          }

          .loan-management-header h1 {
            margin: 0;
            color: #1e3f45;
            font-size: 24px;
            font-weight: 700;
            letter-spacing: -.025em;
          }

          .loan-management-header p {
            margin: 5px 0 0;
            color: #718185;
            font-size: 11px;
          }

          .loan-management-header :global(.apply-button) {
            min-height: 38px;
            border-radius: 5px;
            background: #16877f !important;
            border-color: #16877f !important;
            font-size: 11px;
          }

          .loan-management-header :global(.apply-button:hover) {
            background: #11736c !important;
            border-color: #11736c !important;
          }

          .loan-filter-panel {
            display: grid;
            grid-template-columns: minmax(220px, 1.15fr) repeat(3, minmax(150px, 1fr));
            align-items: end;
            gap: 11px;
            margin: 0 0 13px;
            padding: 12px;
            border: 1px solid #dce8ee;
            border-radius: 6px;
            background: #f2f7fa;
          }

          .loan-filter-field {
            display: grid;
            min-width: 0;
            gap: 5px;
            color: #526a80;
            font-size: 10px;
            font-weight: 600;
          }

          .loan-filter-control {
            box-sizing: border-box;
            width: 100%;
            min-width: 0;
            height: 38px;
            padding: 0 10px;
            border: 1px solid #d5e0e7;
            border-radius: 5px;
            outline: 0;
            color: #314b60;
            background: #fff;
            font-family: inherit;
            font-size: 11px;
            font-weight: 400;
          }

          .loan-filter-control:focus {
            border-color: #6ea7a1;
            box-shadow: 0 0 0 3px rgba(22, 135, 127, .1);
          }

          .loan-search-control {
            display: flex;
            align-items: center;
            gap: 8px;
            padding-left: 10px;
            color: #778b98;
          }

          .loan-search-control input {
            flex: 1;
            width: 100%;
            min-width: 0;
            height: 34px;
            padding: 0;
            border: 0;
            outline: 0;
            color: #314b60;
            background: transparent;
            font-size: 11px;
          }

          .loan-search-control button {
            display: grid;
            width: 34px;
            height: 34px;
            flex: 0 0 34px;
            place-items: center;
            border: 0;
            border-radius: 4px;
            color: #fff;
            background: #16877f;
            cursor: pointer;
          }

          .loan-search-control .loan-search-clear {
            width: 30px;
            flex: 0 0 30px;
            padding: 0;
            border: 0;
            color: #627789;
            background: transparent;
          }

          .loan-search-control .loan-search-clear:hover {
            color: #0f2e50;
            background: #e5edf4;
            border-color: transparent;
          }

          .loan-search-control .loan-search-submit.has-value {
            color: #ffffff;
            background: #244B6E;
            border-color: #244B6E;
          }

          .loan-search-control .loan-search-submit.has-value:hover {
            background: #1d3d5a;
            border-color: #1d3d5a;
          }

          .loan-search-control button:hover { background: #11736c; }
          .loan-search-control button:focus-visible { outline: 2px solid #16877f; outline-offset: 2px; }

          .loan-dashboard :global(.loan-table-card) {
            overflow: hidden;
            min-width: 0;
            padding: 0;
            border: 1px solid #dce7ed;
            border-radius: 6px;
            background: #fff;
            box-shadow: none;
          }

          .loan-table-summary {
            display: flex;
            min-height: 36px;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            padding: 7px 12px;
            border-bottom: 1px solid #e6edf0;
          }

          .loan-table-summary strong {
            color: #405d70;
            font-size: 10px;
            font-weight: 700;
          }

          .loan-table-summary span {
            color: #80909b;
            font-size: 9px;
            text-align: right;
          }

          .loan-table-scroll {
            overflow-x: auto;
            border: 0;
            border-radius: 0;
          }

          .loan-applications-table {
            width: 100%;
            min-width: 1040px;
            border-collapse: collapse;
            color: #385169;
            font-size: 11px;
          }

          .loan-applications-table th {
            padding: 10px 9px;
            border: 0;
            border-bottom: 1px solid #e5ecef;
            background: #f5f8f8;
            color: #627b8c;
            font-size: 9px;
            font-weight: 700;
            text-align: left;
            text-transform: uppercase;
            white-space: nowrap;
          }

          .loan-applications-table td {
            padding: 9px;
            border: 0;
            border-bottom: 1px solid #edf1f3;
            background: #fff;
            color: #455e70;
            vertical-align: middle;
          }

          .loan-applications-table tbody tr:hover td { background: #f8fbfc; }
          .loan-applications-table tbody tr:last-child td { border-bottom: 0; }
          .loan-applications-table .application-id { color: #157b77; font-weight: 700; }
          .loan-applications-table .loan-amount { white-space: nowrap; }
          .loan-applications-table .loan-status { white-space: nowrap; }

          .loan-dashboard .loan-pagination {
            display: flex;
            min-height: 42px;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            margin: 0;
            padding: 6px 10px;
            border-top: 1px solid #e6edf0;
          }

          .loan-pagination-summary {
            color: #7a8e9b;
            font-size: 9px;
          }

          .loan-dashboard .loan-pagination-controls {
            display: flex;
            align-items: center;
            gap: 9px;
          }

          .loan-pagination-page {
            min-width: 30px;
            color: #405d70;
            font-size: 10px;
            font-weight: 700;
            text-align: center;
          }

          .loan-dashboard .loan-pagination-btn {
            display: grid;
            width: 30px;
            min-width: 30px;
            height: 30px;
            min-height: 30px;
            place-items: center;
            padding: 0;
            border: 1px solid #dce6eb;
            border-radius: 5px;
            color: #527385;
            background: #fff;
          }

          .loan-dashboard .loan-pagination-btn:disabled {
            color: #bdc9cf;
            background: #f8fafb;
            cursor: not-allowed;
          }

          @media (max-width: 1050px) {
            .loan-filter-panel { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          }

          @media (max-width: 640px) {
            .loan-management-surface { margin-top: 0; padding: 11px; }
            .loan-management-header { align-items: flex-start; flex-direction: column; }
            .loan-management-header h1 { font-size: 20px; }
            .loan-filter-panel { grid-template-columns: minmax(0, 1fr); gap: 9px; padding: 10px; }
            .loan-table-summary { align-items: flex-start; flex-direction: column; gap: 3px; }
            .loan-table-summary span { text-align: left; }
            .loan-applications-table { min-width: 920px; }
          }

          /* Exact reference screenshot match: Loan Application Management */
          :global(.los-page-wrap:has(.loan-dashboard)) {
            box-sizing: border-box;
            width: 100%;
            max-width: none;
            padding: 14px 16px 24px;
            background: #edf4f8;
          }

          .loan-dashboard {
            min-width: 0;
            color: #0f2e50;
          }

          .loan-management-surface {
            max-width: none;
            margin: 0;
            padding: 0;
            border: 0;
            border-radius: 0;
            background: transparent;
            box-shadow: none;
          }

          .loan-management-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            margin: 0 0 12px;
            padding: 0;
          }

          .loan-management-header h1 {
            margin: 0;
            color: #0d2b4e;
            font-size: 21px;
            font-weight: 700;
            letter-spacing: -0.01em;
            line-height: 1.25;
          }

          .loan-management-header p {
            margin: 2px 0 0;
            color: #5c7184;
            font-size: 12px;
            font-weight: 400;
          }

          .loan-management-header :global(.apply-button) {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            min-height: 36px;
            height: 36px;
            padding: 0 20px;
            border: 1px solid #2b5a84 !important;
            border-radius: 4px;
            background: #2f5e89 !important;
            color: #ffffff !important;
            font-size: 13px;
            font-weight: 700;
            box-shadow: none !important;
          }

          .loan-management-header :global(.apply-button:hover) {
            border-color: #244b6e !important;
            background: #244b6e !important;
          }

          /* Filter bar */
          .loan-filter-panel {
            display: grid;
            grid-template-columns: minmax(320px, 2.3fr) minmax(180px, 1fr) minmax(160px, 0.85fr) minmax(160px, 0.85fr);
            align-items: end;
            gap: 14px;
            margin: 0 0 14px;
            padding: 12px 16px;
            border: 1px solid #9bb1c4;
            border-radius: 6px;
            background: #f2f7fb;
          }

          .loan-filter-field {
            display: grid;
            min-width: 0;
            gap: 5px;
            color: #0f2e50;
            font-size: 12px;
            font-weight: 700;
          }

          .loan-filter-control {
            box-sizing: border-box;
            width: 100%;
            min-width: 0;
            height: 35px;
            padding: 0 10px;
            border: 1px solid #9bb1c4;
            border-radius: 4px;
            outline: 0;
            color: #163a5f;
            background: #ffffff;
            font-family: inherit;
            font-size: 12.5px;
            font-weight: 400;
          }

          .loan-filter-control:focus {
            border-color: #2f5e89;
            box-shadow: 0 0 0 2px rgba(47, 94, 137, 0.14);
          }

          /* Separate bordered Search button right beside the search input */
          .loan-search-control {
            position: relative;
            display: flex;
            align-items: center;
            gap: 8px;
            height: 35px;
            padding: 0;
            border: 0;
            border-radius: 0;
            background: transparent;
            color: #4a667d;
          }

          .loan-search-control:focus-within {
            border: 0;
            box-shadow: none;
          }

          .loan-search-control > :global(svg) {
            position: absolute;
            left: 11px;
            top: 50%;
            transform: translateY(-50%);
            color: #4d6b82;
            pointer-events: none;
            z-index: 1;
          }

          .loan-search-control input {
            flex: 1 1 auto;
            width: 100%;
            min-width: 0;
            height: 35px;
            padding: 0 10px 0 34px;
            border: 1px solid #9bb1c4;
            border-radius: 4px;
            outline: 0;
            color: #163a5f;
            background: #ffffff;
            font-size: 12.5px;
          }

          .loan-search-control input::placeholder {
            color: #7b8fa1;
          }

          .loan-search-control input:focus {
            border-color: #2f5e89;
            box-shadow: 0 0 0 2px rgba(47, 94, 137, 0.14);
          }

          .loan-search-control button {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            width: auto;
            flex: 0 0 auto;
            height: 35px;
            padding: 0 16px;
            border: 1px solid #9bb1c4;
            border-radius: 4px;
            color: #0f2e50;
            background: #eef4f9;
            font-family: inherit;
            font-size: 12.5px;
            font-weight: 700;
            white-space: nowrap;
            cursor: pointer;
          }

          .loan-search-control .loan-search-submit::after {
            content: 'Search';
          }

          .loan-search-control button:hover {
            background: #dce8f2;
            border-color: #7d98b0;
          }

          /* Table card */
          .loan-dashboard :global(.loan-table-card) {
            overflow: hidden;
            min-width: 0;
            padding: 0;
            border: 1px solid #9bb1c4;
            border-radius: 6px;
            background: #edf4f8;
            box-shadow: none;
          }

          .loan-table-summary {
            display: flex;
            min-height: 38px;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            padding: 8px 14px;
            border-bottom: 1px solid #9bb1c4;
            background: #edf4f8;
          }

          .loan-table-summary strong {
            color: #0f2e50;
            font-size: 12px;
            font-weight: 700;
          }

          .loan-table-summary span {
            color: #627789;
            font-size: 11.5px;
            text-align: right;
          }

          .loan-table-scroll {
            overflow-x: auto;
            border: 0;
            border-radius: 0;
          }

          .loan-applications-table {
            width: 100%;
            min-width: 1040px;
            border-collapse: collapse;
            background: #edf4f8;
            color: #163a5f;
            font-size: 12.5px;
          }

          .loan-applications-table th {
            padding: 10px 12px;
            border: 0;
            border-right: 1px solid #b8cad8;
            border-bottom: 1px solid #9bb1c4;
            background: #dbe8f3;
            color: #0f2e50;
            font-size: 12.5px;
            font-weight: 700;
            letter-spacing: 0;
            text-transform: none;
            text-align: left;
            white-space: nowrap;
          }

          .loan-applications-table th:first-child,
          .loan-applications-table th:nth-child(8),
          .loan-applications-table th:last-child {
            text-align: center;
          }

          .loan-applications-table th:nth-child(6) {
            text-align: right;
          }

          .loan-applications-table th:last-child,
          .loan-applications-table td:last-child {
            border-right: 0;
          }

          .loan-applications-table td {
            padding: 10px 12px;
            border: 0;
            border-right: 1px solid #c5d4df;
            border-bottom: 1px solid #c5d4df;
            background: #edf4f8;
            color: #203d59;
            font-size: 12.5px;
            text-align: left;
            vertical-align: middle;
          }

          .loan-applications-table td:first-child,
          .loan-applications-table td:nth-child(8),
          .loan-applications-table td:last-child {
            text-align: center;
          }

          .loan-applications-table td:nth-child(6) {
            text-align: right;
          }

          .loan-applications-table tbody tr:hover td {
            background: #e4eff7;
          }

          .loan-applications-table tbody tr:last-child td {
            border-bottom: 0;
          }

          .loan-applications-table tbody .loan-empty-row td {
            height: 42px;
            background: #edf4f8;
          }

          .loan-applications-table .application-id {
            color: #0d2b4e;
            font-weight: 700;
          }

          .loan-applications-table .loan-amount {
            color: #0d2b4e;
            font-weight: 700;
            white-space: nowrap;
          }

          /* Status badges */
          .loan-applications-table .loan-status {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-width: 72px;
            height: 24px;
            padding: 0 12px;
            border: 1px solid #c4cfd7;
            border-radius: 999px;
            background: #f0f4f7;
            color: #465a69;
            font-size: 11.5px;
            font-weight: 700;
            white-space: nowrap;
          }

          .loan-applications-table .loan-status.approved,
          .loan-applications-table .loan-status.sanctioned,
          .loan-applications-table .loan-status.disbursed,
          .loan-applications-table .loan-status.active {
            border-color: #b4d8be;
            background: #e7f4ea;
            color: #2b7343;
          }

          /* Action icon buttons */
          .application-actions {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
          }

          .application-action-button {
            display: inline-grid;
            place-items: center;
            width: 30px;
            height: 30px;
            padding: 0;
            border: 1px solid #9bb1c4;
            border-radius: 4px;
            background: #f5f9fc;
            color: #0f2e50;
            cursor: pointer;
          }

          .application-action-button:hover {
            background: #dce8f2;
            border-color: #7d98b0;
          }

          /* Pagination footer */
          .loan-dashboard .loan-pagination {
            display: flex;
            min-height: 44px;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            margin: 0;
            padding: 7px 14px;
            border-top: 1px solid #9bb1c4;
            background: #edf4f8;
          }

          .loan-pagination-summary {
            color: #6b7f90;
            font-size: 11.5px;
          }

          .loan-dashboard .loan-pagination-controls {
            display: flex;
            align-items: center;
            gap: 10px;
          }

          .loan-pagination-page {
            min-width: 32px;
            color: #0f2e50;
            font-size: 12px;
            font-weight: 700;
            text-align: center;
          }

          .loan-dashboard .loan-pagination-btn {
            display: grid;
            width: 30px;
            min-width: 30px;
            height: 30px;
            min-height: 30px;
            place-items: center;
            padding: 0;
            border: 1px solid #9bb1c4;
            border-radius: 4px;
            color: #0f2e50;
            background: #f5f9fc;
          }

          .loan-dashboard .loan-pagination-btn:hover:not(:disabled) {
            background: #dce8f2;
          }

          .loan-dashboard .loan-pagination-btn:disabled {
            color: #9cb0c1;
            background: #f1f6f9;
            border-color: #c5d4df;
            cursor: not-allowed;
          }

          @media (max-width: 1100px) {
            .loan-filter-panel {
              grid-template-columns: repeat(2, minmax(0, 1fr));
            }
          }

          @media (max-width: 640px) {
            :global(.los-page-wrap:has(.loan-dashboard)) {
              padding: 10px 10px 20px;
            }
            .loan-management-header {
              align-items: flex-start;
              flex-direction: column;
            }
            .loan-filter-panel {
              grid-template-columns: minmax(0, 1fr);
              gap: 10px;
              padding: 10px 12px;
            }
            .loan-table-summary {
              align-items: flex-start;
              flex-direction: column;
              gap: 4px;
            }
            .loan-table-summary span {
              text-align: left;
            }
          }

          .loan-dashboard,
          .loan-dashboard * {
            font-family: "DM Sans", sans-serif;
          }
        `}</style>
      </div>
    </AppShell>
  );
}
