'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, CirclePlus, Eye, Plus, Save, Search, Trash2, X } from 'lucide-react';
import AppShell from '../../components/AppShell';
import { createGoldRateMaster, getGoldRateMasterById, getGoldRateMasters, getGoldRateProducts } from '../../services/gold_rate_master';
import { fetchLookups } from '../../services/lookups';
import { ensurePermission } from '../../lib/permissions';

const emptyRate = (id) => ({ id, purityCarat: '', netWeight: '', rate: '', marginPercent: '' });
const initialForm = () => ({
  productCode: '',
  effectiveDate: '',
  rates: [emptyRate(1)]
});

function todayString() {
  const today = new Date();
  const offset = today.getTimezoneOffset();
  return new Date(today.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

function validateRateRow(rate, purityOptions, seenPurities = new Set()) {
  const rowErrors = {};
  const purity = String(rate.purityCarat ?? '').trim().toUpperCase();
  const netWeight = String(rate.netWeight ?? '').trim();
  const rateValue = String(rate.rate ?? '').trim();
  const marginPercent = String(rate.marginPercent ?? '').trim();

  const purityError = `rate-${rate.id}-purityCarat`;
  const weightError = `rate-${rate.id}-netWeight`;
  const rateError = `rate-${rate.id}-rate`;
  const marginError = `rate-${rate.id}-marginPercent`;

  if (!purity || !purityOptions.some((option) => option.toUpperCase() === purity)) {
    rowErrors[purityError] = 'Select an assessed purity carat from the lookup list.';
  } else if (seenPurities.has(purity)) {
    rowErrors[purityError] = 'Each purity carat must be unique.';
  } else {
    seenPurities.add(purity);
  }

  if (!netWeight || !/^\d+(?:\.\d{1,3})?$/.test(netWeight) || Number(netWeight) <= 0) {
    rowErrors[weightError] = 'Net weight must be greater than 0, with up to 3 decimal places.';
  }
  if (!rateValue || !/^\d+(?:\.\d{1,2})?$/.test(rateValue) || Number(rateValue) <= 0) {
    rowErrors[rateError] = 'Rate must be greater than 0, with up to 2 decimal places.';
  }
  if (
    !marginPercent
    || !/^\d+(?:\.\d{1,2})?$/.test(marginPercent)
    || Number(marginPercent) < 0
    || Number(marginPercent) > 100
  ) {
    rowErrors[marginError] = 'Margin must be between 0 and 100%, with up to 2 decimal places.';
  }

  return rowErrors;
}

function validate(form, products, purityOptions) {
  const errors = {};
  const productCode = form.productCode.trim();

  if (!products.some((product) => product.code.toUpperCase() === productCode.toUpperCase())) {
    errors.productCode = 'Select a product code from the backend list.';
  } else if (!/^[A-Z0-9][A-Z0-9_-]{1,19}$/i.test(productCode)) {
    errors.productCode = 'Use 2–20 letters, numbers, hyphens, or underscores.';
  }
  if (!form.effectiveDate) {
    errors.effectiveDate = 'Select an effective date.';
  } else if (form.effectiveDate < todayString()) {
    errors.effectiveDate = 'Effective date cannot be in the past.';
  }

  const enteredRows = form.rates.filter((rate) => (
    [rate.purityCarat, rate.netWeight, rate.rate, rate.marginPercent].some((value) => value.trim())
  ));
  if (enteredRows.length === 0) {
    errors.rates = 'Enter at least one gold rate row.';
  }

  const purityValues = new Set();
  enteredRows.forEach((rate) => {
    Object.assign(errors, validateRateRow(rate, purityOptions, purityValues));
  });

  return errors;
}

const styles = `
.grm-wrap{max-width:1340px;margin:0 auto;color:#263b3d}
.grm-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:16px}
.grm-create{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:42px;padding:0 15px;border:1px solid #177e7a;border-radius:5px;background:#177e7a;color:#fff;font-size:12px;font-weight:700}
.grm-create:hover{background:#0c6662}
.grm-message{display:flex;align-items:flex-start;gap:8px;margin:0 0 14px;padding:11px 13px;border:1px solid #c4dfd1;border-radius:5px;background:#f1faf5;color:#276b4f;font-size:12px;line-height:1.5}
.grm-message.error{border-color:#e7cccc;background:#fff7f7;color:#a43838}
.grm-directory{overflow:hidden;border:1px solid #dce6e3;border-radius:7px;background:#fff;box-shadow:0 5px 18px #193a620c}
.grm-directory-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 18px;border-bottom:1px solid #e5ecea}
.grm-directory-head h2{margin:0;color:#1d4143;font-size:17px}
.grm-count{color:#758789;font-size:12px}
.grm-list-wrap{max-width:100%;overflow:auto}
.grm-list{width:100%;min-width:650px;border-collapse:collapse}
.grm-list th,.grm-list td{height:54px;padding:10px 15px;border-bottom:1px solid #edf1f0;text-align:left;color:#354d4f;font-size:12px}
.grm-list th{height:42px;background:#f6f9f8;color:#607577;font-size:10px;font-weight:800;text-transform:uppercase}
.grm-list tbody tr:hover{background:#fbfdfc}
.grm-list tbody tr:last-child td{border-bottom:0}
.grm-code{color:#176e67!important;font-weight:750}
.grm-actions{display:flex;justify-content:flex-end}
.grm-icon{display:grid;place-items:center;width:33px;height:33px;border:1px solid transparent;border-radius:4px;color:#4c686a}
.grm-icon:hover{border-color:#cfdfdc;background:#f2f8f6;color:#176e67}
.grm-empty{padding:48px 18px!important;text-align:center!important;color:#718284!important}
.grm-empty strong,.grm-empty span{display:block}
.grm-empty strong{color:#355356;font-size:13px}
.grm-empty span{margin-top:5px;font-size:11px}
.grm-overlay{position:fixed;inset:0;z-index:20;display:grid;place-items:center;padding:20px;background:#102d35a6}
.grm-dialog{display:flex;flex-direction:column;width:min(980px,100%);max-height:92vh;overflow:hidden;border:1px solid #dce6e3;border-radius:8px;background:#fff;box-shadow:0 24px 70px #0d262d40}
.grm-dialog-head{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:18px 22px;border-bottom:1px solid #e5ecea;background:#f8fbfa}
.grm-dialog-head h2{margin:0;color:#1c4847;font-size:18px}
.grm-dialog-head p{margin:4px 0 0;color:#718486;font-size:12px}
.grm-close{display:grid;place-items:center;flex:0 0 34px;width:34px;height:34px;border:1px solid #dce6e3;border-radius:5px;color:#526a6c}
.grm-close:hover{background:#eef5f3}
.grm-form{overflow:auto;padding:22px}
.grm-fields{display:grid;grid-template-columns:minmax(220px,1fr) minmax(220px,1fr);gap:18px 26px;align-items:start;margin:0 auto 22px}
.grm-field{display:grid;gap:7px;min-width:0;color:#344d4f;font-size:12px;font-weight:700}
.grm-field input,.grm-field select{width:100%;height:40px;padding:0 10px;border:1px solid #b9cbca;border-radius:4px;background:#fbfdfc;color:#263d3f;font:400 13px Arial,sans-serif;outline:none}
.grm-field input:focus,.grm-field select:focus,.grm-cell input:focus,.grm-cell select:focus{border-color:#177e7a;box-shadow:0 0 0 3px #177e7a19}
.grm-field input[aria-invalid=true],.grm-cell input[aria-invalid=true],.grm-cell select[aria-invalid=true]{border-color:#b83b3b;background:#fffafa}
.grm-product-control{display:flex;gap:8px;min-width:0}
.grm-product-control input{min-width:0;flex:1;background:#f2f6f5;cursor:pointer}
.grm-product-search{display:grid;place-items:center;flex:0 0 40px;height:40px;border:1px solid #b9cbca;border-radius:4px;background:#fff;color:#176e67}
.grm-product-search:hover{border-color:#177e7a;background:#f2f8f6}
.grm-picker-overlay{z-index:30}
.grm-picker{width:min(680px,100%)}
.grm-picker-content{display:flex;flex-direction:column;min-height:0;padding:18px 22px}
.grm-picker-search{position:relative;margin-bottom:14px}
.grm-picker-search svg{position:absolute;top:50%;left:12px;transform:translateY(-50%);color:#718486}
.grm-picker-search input{box-sizing:border-box;width:100%;height:42px;padding:0 12px 0 38px;border:1px solid #b9cbca;border-radius:5px;color:#263d3f;font:400 13px Arial,sans-serif}
.grm-picker-search input:focus{border-color:#177e7a;box-shadow:0 0 0 3px #177e7a19;outline:none}
.grm-picker-results{max-height:min(420px,55vh);overflow:auto;border:1px solid #e1e9e7;border-radius:5px}
.grm-picker-table{width:100%;border-collapse:collapse}
.grm-picker-table th,.grm-picker-table td{padding:11px 14px;border-bottom:1px solid #edf1f0;text-align:left;color:#354d4f;font-size:12px}
.grm-picker-table th{position:sticky;top:0;background:#f6f9f8;color:#607577;font-size:10px;text-transform:uppercase}
.grm-picker-table tbody tr:last-child td{border-bottom:0}
.grm-picker-table tbody tr:hover{background:#f5faf8}
.grm-picker-code{color:#176e67!important;font-weight:700}
.grm-picker-select{padding:6px 10px;border:1px solid #d0ddda;border-radius:4px;background:#fff;color:#176e67;font-size:11px;font-weight:700}
.grm-picker-select:hover{border-color:#177e7a;background:#f2f8f6}
.grm-picker-empty{padding:32px 16px!important;text-align:center!important;color:#718284!important}
.grm-error{color:#b33737;font-size:10px;font-weight:500;line-height:1.4}
.grm-table-wrap{max-width:100%;overflow-x:auto;border:1px solid #c1cdcb;border-radius:3px}
.grm-table{width:100%;min-width:780px;border-collapse:collapse;table-layout:fixed}
.grm-table th,.grm-table td{height:54px;padding:7px 10px;border-right:1px solid #cbd4d3;border-bottom:1px solid #cbd4d3;text-align:center;color:#30474a;font-size:11px}
.grm-table th{height:42px;background:#f1f5f4;font-weight:700}
.grm-table tbody tr:last-child td{border-bottom:0}
.grm-table th:last-child,.grm-table td:last-child{width:48px;border-right:0}
.grm-table th:first-child,.grm-table td:first-child{width:55px}
.grm-cell input,.grm-cell select{width:100%;height:34px;padding:0 8px;border:1px solid #c6d3d1;border-radius:3px;background:#fff;color:#2d4648;font-size:12px;text-align:center;outline:none}
.grm-percent-input{position:relative;width:100%}
.grm-percent-input input{padding-right:26px!important;padding-left:26px!important}
.grm-percent-suffix{position:absolute;top:50%;right:10px;transform:translateY(-50%);pointer-events:none;color:#52696b;font-size:12px;font-weight:700}
.grm-table tbody td{vertical-align:top}
.grm-table tbody td:first-child{padding-top:15px}
.grm-table tbody td:last-child{padding-top:7px}
.grm-cell .grm-error{display:block;margin-top:4px}
.grm-remove{display:grid;place-items:center;width:30px;height:30px;margin:auto;border-radius:4px;color:#865959}
.grm-remove:hover{background:#fbefef;color:#a02e2e}
.grm-tools{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:12px}
.grm-add{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:0 10px;border:1px solid #ccddda;border-radius:4px;background:#f8fbfa;color:#176e67;font-size:11px;font-weight:700}
.grm-add:hover{background:#eff7f5}
.grm-actions-footer{display:flex;justify-content:flex-end;gap:12px;margin-top:24px;padding-top:17px;border-top:1px solid #e7eeec}
.grm-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:39px;padding:0 16px;border:1px solid #d0ddda;border-radius:5px;background:#fff;color:#41585a;font-size:12px;font-weight:700}
.grm-btn:hover{background:#f4f8f7}
.grm-submit{border-color:#177e7a;background:#177e7a;color:#fff}
.grm-submit:hover{background:#0c6662}
.grm-tier-view{padding:18px 22px;overflow:auto}
.grm-tier-view h3{margin:0 0 12px;color:#355356;font-size:14px}
.grm-view-table{width:100%;min-width:600px;border-collapse:collapse}
.grm-view-table th,.grm-view-table td{padding:12px;border-bottom:1px solid #e9efed;text-align:left;color:#354d4f;font-size:12px}
.grm-view-table th{background:#f6f9f8;color:#607577;font-size:10px;text-transform:uppercase}
.grm-dialog-footer{display:flex;justify-content:flex-end;gap:10px;padding:13px 20px;border-top:1px solid #e7eeec}
@media(max-width:600px){.grm-heading{align-items:flex-start;flex-direction:column}.grm-create{width:100%}.grm-fields{grid-template-columns:1fr;gap:14px}.grm-form{padding:17px 14px}.grm-actions-footer{display:grid;grid-template-columns:1fr 1fr}.grm-btn{padding:0 10px}.grm-dialog-head{padding:15px}.grm-tier-view{padding:15px}.grm-picker-content{padding:14px}.grm-picker-table th,.grm-picker-table td{padding:10px 9px}}
.grm-wrap{max-width:1440px;padding:8px 26px 34px;color:#213547}
.grm-heading{margin:8px 0 20px}
.grm-heading h1{color:#1d3b50!important;font-size:26px!important;letter-spacing:-.03em}
.grm-heading>div:first-child{margin:0!important}
.grm-page-description{margin:6px 0 0;color:#6b7c8f;font-size:13px;line-height:1.45}
.grm-create{min-height:44px;padding:0 17px;border-radius:9px;box-shadow:0 4px 12px #087e741f;font-size:13px;cursor:pointer}
.grm-directory{border-color:#e0e8ef;border-radius:14px;box-shadow:0 8px 28px #1837480d}
.grm-directory-head{min-height:62px;padding:17px 22px;background:linear-gradient(180deg,#fff,#fbfdff)}
.grm-directory-head h2{color:#1d3b50;font-size:17px;letter-spacing:-.01em}
.grm-count{display:inline-flex;align-items:center;min-height:26px;padding:0 10px;border:1px solid #e1e8ef;border-radius:999px;background:#f5f8fb;color:#65768a;font-size:11px;font-weight:650}
.grm-list-wrap{overflow-x:auto}
.grm-list{min-width:0}
.grm-list th,.grm-list td{height:56px;padding:11px 20px;border-color:#edf1f5;color:#405468;font-size:13px}
.grm-list th{height:44px;background:#f5f8fb;color:#65768a;font-size:10px;letter-spacing:.045em}
.grm-list th:last-child,.grm-list td:last-child{width:88px;text-align:center}
.grm-list tbody tr{transition:background .15s ease}
.grm-list tbody tr:hover{background:#f7fafc}
.grm-code{font-variant-numeric:tabular-nums;letter-spacing:.015em}
.grm-actions{justify-content:center}
.grm-icon{width:35px;height:35px;border:1px solid #e4eaf0;border-radius:8px;background:#fff;color:#526b80;cursor:pointer}
.grm-icon:hover{border-color:#bfd2df;background:#f1f7fa;color:#176e67}
.grm-empty{padding:64px 18px!important}
.grm-empty strong{color:#304a60;font-size:14px}
.grm-empty span{color:#718096;font-size:12px}
@media(max-width:700px){.grm-wrap{padding-right:20px;padding-left:20px}.grm-list{min-width:0}.grm-list thead{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}.grm-list,.grm-list tbody,.grm-list tbody tr,.grm-list tbody td{display:block;width:100%}.grm-list tbody{display:grid;gap:10px;padding:12px}.grm-list tbody tr:not(:has(.grm-empty)){padding:8px 14px;border:1px solid #e3eaf0;border-radius:10px;background:#fff}.grm-list tbody tr:not(:has(.grm-empty)):hover{background:#f8fafc}.grm-list tbody td{display:flex;align-items:center;justify-content:space-between;gap:14px;width:100%;height:auto;min-height:38px;padding:7px 0;border:0;text-align:right}.grm-list tbody td:before{content:attr(data-label);color:#74869a;font-size:10px;font-weight:700;text-align:left}.grm-list tbody td:last-child{width:100%;padding-top:8px;border-top:1px solid #edf1f5;text-align:right}.grm-list tbody td:last-child:before{content:none}.grm-list tbody td.grm-empty{display:block!important;height:auto!important;padding:28px 12px!important;text-align:center}.grm-actions{justify-content:flex-end}}
@media(max-width:480px){.grm-wrap{padding:4px 14px 24px}.grm-heading{gap:12px}.grm-heading h1{font-size:23px!important}.grm-directory-head{align-items:flex-start;padding:15px}.grm-list tbody{padding:10px}}
`;

export default function GoldRateMasterPage() {
  const [masters, setMasters] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [dialog, setDialog] = useState(null);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState('');
  const [purityOptions, setPurityOptions] = useState([]);
  const [purityLoading, setPurityLoading] = useState(true);
  const [purityError, setPurityError] = useState('');
  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [productSearchError, setProductSearchError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const viewingMasterId = dialog?.type === 'view' ? dialog.master.id : null;

  useEffect(() => {
    const controller = new AbortController();

    async function loadMasters() {
      try {
        setMasters(await getGoldRateMasters(controller.signal));
      } catch (error) {
        if (!controller.signal.aborted) {
          setMessage({
            type: 'error',
            text: error instanceof Error ? error.message : 'Unable to load gold rate masters.'
          });
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadMasters();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadProducts() {
      try {
        const rows = await getGoldRateProducts(controller.signal);
        if (!controller.signal.aborted) {
          setProducts(rows);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setProductsError(error instanceof Error ? error.message : 'Unable to load products from the backend.');
        }
      } finally {
        if (!controller.signal.aborted) setProductsLoading(false);
      }
    }

    loadProducts();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPurityOptions() {
      try {
        const rows = await fetchLookups({ search: '', status: 'ALL' }, controller.signal);
        const lookup = rows.find((row) => row.name?.trim().toLowerCase() === 'assessed purity carat');
        if (!lookup) {
          throw new Error('The Assessed Purity Carat lookup was not found.');
        }
        const options = Array.isArray(lookup.subLookups)
          ? lookup.subLookups.map((option) => option.name).filter((name) => typeof name === 'string' && name.trim())
          : [];
        setPurityOptions(options);
      } catch (error) {
        if (!controller.signal.aborted) {
          setPurityError(error instanceof Error ? error.message : 'Unable to load assessed purity carat options.');
        }
      } finally {
        if (!controller.signal.aborted) setPurityLoading(false);
      }
    }

    loadPurityOptions();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!viewingMasterId) return undefined;

    const controller = new AbortController();
    const masterId = viewingMasterId;

    async function loadMasterDetails() {
      try {
        const master = await getGoldRateMasterById(masterId, controller.signal);
        if (!controller.signal.aborted) {
          setDialog((current) => (
            current?.type === 'view' && current.master.id === masterId
              ? { ...current, master, loading: false, error: '' }
              : current
          ));
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setDialog((current) => (
            current?.type === 'view' && current.master.id === masterId
              ? {
                ...current,
                loading: false,
                error: error instanceof Error ? error.message : 'Unable to load gold rate details.'
              }
              : current
          ));
        }
      }
    }

    loadMasterDetails();
    return () => controller.abort();
  }, [viewingMasterId]);

  function openCreate() {
    if (!ensurePermission('gold_rate_master.create')) return;
    setForm(initialForm());
    setErrors({});
    setDialog({ type: 'form' });
    setMessage(null);
  }

  function closeDialog() {
    setDialog(null);
    setForm(initialForm());
    setErrors({});
    setProductPickerOpen(false);
    setProductSearch('');
    setProductSearchError('');
  }

  function updateHeader(field, value) {
    setForm((current) => ({ ...current, [field]: field === 'productCode' ? value.toUpperCase() : value }));
    setErrors((current) => ({ ...current, [field]: '' }));
    setMessage(null);
  }

  function openProductPicker() {
    setProductSearch('');
    setProductSearchError('');
    setProductPickerOpen(true);
  }

  function handleProductSearchChange(rawValue) {
    const digitsOnly = rawValue.replace(/\D/g, '');
    setProductSearch(digitsOnly);
    setProductSearchError(
      digitsOnly !== rawValue ? 'Product code search accepts numeric digits only (0–9).' : ''
    );
  }

  function selectProduct(product) {
    updateHeader('productCode', product.code);
    setProductPickerOpen(false);
    setProductSearch('');
    setProductSearchError('');
  }

  const productSearchRows = products.map((product) => ({
    ...product,
    effectiveDates: masters
      .filter((master) => master.productCode.toLowerCase() === product.code.toLowerCase())
      .map((master) => master.effectiveDate)
      .filter(Boolean)
      .sort((left, right) => right.localeCompare(left))
  }));
  const filteredProducts = productSearchRows.filter((product) => (
    String(product.code || '').includes(productSearch.trim())
  ));
  const filteredMasters = masters.filter((master) => {
    const productName = products.find((product) => product.code.toUpperCase() === master.productCode.toUpperCase())?.name || '';
    return `${master.productCode} ${productName} ${master.effectiveDate}`.toLowerCase().includes(search.trim().toLowerCase());
  });

  function updateRate(id, field, value) {
    setForm((current) => ({
      ...current,
      rates: current.rates.map((rate) => rate.id === id ? { ...rate, [field]: value } : rate)
    }));
    setErrors((current) => ({ ...current, [`rate-${id}-${field}`]: '', rates: '' }));
  }

  function addRate() {
    const rowErrors = {};
    const seenPurities = new Set();
    form.rates.forEach((rate) => {
      Object.assign(rowErrors, validateRateRow(rate, purityOptions, seenPurities));
    });

    const firstInvalidField = Object.keys(rowErrors)[0];
    if (firstInvalidField) {
      setErrors((current) => ({
        ...current,
        ...rowErrors,
        rates: 'Please fill in the current purity row before adding another row.'
      }));
      document.getElementById(`gr-${firstInvalidField}`)?.focus();
      return;
    }

    const nextId = Math.max(0, ...form.rates.map((rate) => rate.id)) + 1;
    setErrors((current) => ({ ...current, rates: '' }));
    setForm((current) => ({ ...current, rates: [...current.rates, emptyRate(nextId)] }));
  }

  function removeRate(id) {
    setForm((current) => ({ ...current, rates: current.rates.filter((rate) => rate.id !== id) }));
    setErrors((current) => Object.fromEntries(
      Object.entries(current).filter(([key]) => !key.startsWith(`rate-${id}-`))
    ));
  }

  async function submit(event) {
    event.preventDefault();
    const nextErrors = validate(form, products, purityOptions);
    setErrors(nextErrors);
    const firstError = Object.keys(nextErrors)[0];
    if (firstError) {
      if (firstError === 'rates') {
        document.getElementById(`gr-rate-${form.rates[0]?.id}-purityCarat`)?.focus();
      } else {
        document.getElementById(`gr-${firstError}`)?.focus();
      }
      return;
    }

    const productCode = form.productCode.trim().toUpperCase();
    if (masters.some((master) => master.productCode.toUpperCase() === productCode)) {
      setErrors((current) => ({ ...current, productCode: 'A gold rate master with this product code already exists.' }));
      document.getElementById('gr-productCode')?.focus();
      return;
    }

    const master = {
      productCode,
      effectiveDate: form.effectiveDate,
      rates: form.rates
        .filter((rate) => [rate.purityCarat, rate.netWeight, rate.rate, rate.marginPercent].some((value) => value.trim()))
        .map((rate) => ({
          purityCarat: rate.purityCarat.trim().toUpperCase(),
          netWeight: rate.netWeight.trim(),
          rate: rate.rate.trim(),
          marginPercent: rate.marginPercent.trim()
        }))
    };

    setSubmitting(true);
    try {
      await createGoldRateMaster(master);
    } catch (error) {
      setMessage({
        type: 'error',
        text: error instanceof Error ? error.message : 'Unable to save gold rate master.'
      });
      setSubmitting(false);
      return;
    }

    try {
      setMasters(await getGoldRateMasters());
      closeDialog();
      setMessage({ type: 'success', text: 'Gold rate master saved.' });
    } catch (error) {
      closeDialog();
      setMessage({
        type: 'error',
        text: `Gold rate master was saved, but the list could not be refreshed: ${error instanceof Error ? error.message : 'Unable to load gold rate masters.'}`
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell title="">
      <style>{styles}</style>
      <style>{`
        .grm-wrap{max-width:1440px;padding:8px 26px 30px;color:#213547}
        .grm-heading{margin:8px 0 14px}
        .grm-heading h1{color:#1d3b50!important;font-size:25px!important;letter-spacing:-.03em}
        .grm-page-description{margin:5px 0 0;color:#6b7c8f;font-size:12px;line-height:1.45}
        .grm-toolbar{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:12px;margin:0 0 14px;padding:14px;border:1px solid #dfe8e6;border-radius:6px;background:#f8faf9}
        .grm-search-group{display:grid;gap:6px;max-width:none}
        .grm-search-label{color:#52696b;font-size:10px;font-weight:700}
        .grm-search{display:flex;align-items:center;gap:8px;height:39px;padding:0 10px;border:1px solid #cbd9d7;border-radius:5px;background:#fff;color:#78898a}
        .grm-search:focus-within{border-color:#568e88;box-shadow:0 0 0 3px rgba(23,126,122,.1)}
        .grm-search input{width:100%;min-width:0;height:100%;border:0;outline:0;background:transparent;color:#203c42;font:inherit;font-size:12px}
        .grm-create{min-height:39px;padding:0 15px;border-radius:5px;box-shadow:none;font-size:12px;cursor:pointer}
        .grm-directory{border-color:#dfe8e6;border-radius:6px;box-shadow:none}
        .grm-results-meta{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border-bottom:1px solid #e8eeec;color:#738486;font-size:10px}
        .grm-results-meta strong{color:#355356;font-size:11px}
        .grm-list{width:100%;min-width:0;table-layout:fixed}
        .grm-list th:first-child,.grm-list td:first-child{width:7%}
        .grm-list th:nth-child(2),.grm-list td:nth-child(2){width:17%}
        .grm-list th:nth-child(3),.grm-list td:nth-child(3){width:26%}
        .grm-list th:nth-child(4),.grm-list td:nth-child(4){width:20%}
        .grm-list th:nth-child(5),.grm-list td:nth-child(5){width:16%}
        .grm-list th:last-child,.grm-list td:last-child{width:14%;text-align:center}
        .grm-list th,.grm-list td{height:48px;padding:9px 12px;border-color:#edf1f0;font-size:11px}
        .grm-list th{height:40px;background:#f5f8f7;color:#5a7072;font-size:9px;letter-spacing:.035em}
        .grm-list tbody tr:hover{background:#fafcfb}
        .grm-results-footer{padding:11px 14px;border-top:1px solid #e8eeec;color:#718284;font-size:10px}
        .grm-form-page{max-width:1440px;margin:0 auto;padding:4px 20px 16px;color:var(--ink)}
        .grm-form-page-header{display:flex;align-items:center;justify-content:space-between;gap:18px;margin-bottom:10px}
        .grm-form-page-eyebrow{margin:0 0 3px;color:#177e7a;font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
        .grm-form-page-header h1{margin:0;color:#1d3b50;font:700 22px Manrope,sans-serif;letter-spacing:-.02em}
        .grm-form-page-description{margin:5px 0 0;color:#6c7d8f;font-size:11px;line-height:1.4}
        .grm-form-card{overflow:hidden;border:1px solid #dce5ed;border-radius:12px;background:#fff;box-shadow:0 8px 28px #1837480d}
        .grm-form-page .grm-form{overflow:visible;padding:14px;background:#f7f9fb}
        .grm-form-section{margin-bottom:9px;padding:13px 15px;border:1px solid #e0e8ef;border-radius:9px;background:#fff}
        .grm-form-section:last-of-type{margin-bottom:0}
        .grm-form-section-head{display:flex;align-items:center;gap:9px;margin-bottom:10px}
        .grm-form-section-number{display:grid;flex:0 0 25px;place-items:center;width:25px;height:25px;border-radius:7px;background:#e7f3f0;color:#177e7a;font-size:10px;font-weight:800}
        .grm-form-section-head h2{margin:0 0 2px;color:#24465b;font-size:13px}
        .grm-form-section-head p{margin:0;color:#6c7d8f;font-size:10px;line-height:1.35}
        .grm-form-page .grm-fields{gap:12px 16px;margin:0;max-width:none}
        .grm-form-page .grm-field{gap:4px;font-size:10px}
        .grm-form-page .grm-field input,.grm-form-page .grm-field select{box-sizing:border-box;height:36px;border-color:#d3dee7;border-radius:6px;background:#fff;font:inherit;font-size:11px}
        .grm-form-page .grm-product-search{flex-basis:36px;height:36px;border-color:#d3dee7;border-radius:6px}
        .grm-form-page .grm-table-wrap{border-color:#e0e8ef;border-radius:8px;background:#fff}
        .grm-form-page .grm-table th,.grm-form-page .grm-table td{height:42px;padding:6px 8px;border-color:#edf1f5;font-size:10px}
.grm-form-page .grm-table tbody td{vertical-align:top}
.grm-form-page .grm-table tbody td:first-child{padding-top:15px}
.grm-form-page .grm-table tbody td:last-child{padding-top:7px}
        .grm-form-page .grm-cell input,.grm-form-page .grm-cell select{height:32px;border-color:#d3dee7;border-radius:5px;font-size:11px}
        .grm-form-page .grm-tools{margin-top:8px}
        .grm-form-page .grm-add{min-height:32px;border-radius:6px;font-size:10px;cursor:pointer}
        .grm-form-page .grm-actions-footer{margin-top:10px;padding-top:10px}
        .grm-form-page .grm-btn{min-height:36px;border-radius:6px;font-size:11px;cursor:pointer}
        .grm-back{display:grid;place-items:center;flex:0 0 34px;width:34px;height:34px;min-height:34px;padding:0;border-radius:6px}
        .los-main-content:has(.grm-form-page){scrollbar-width:none}
        .los-main-content:has(.grm-form-page)::-webkit-scrollbar{display:none}
        .los-page-wrap:has(.grm-form-page){padding-top:8px;padding-bottom:12px}
        @media(max-width:700px){
          .grm-wrap{padding:4px 16px 24px}
          .grm-toolbar{grid-template-columns:1fr}
          .grm-create{width:100%}
          .grm-results-meta{align-items:flex-start;flex-direction:column}
          .grm-form-page{padding:8px 16px 24px}
          .grm-form-page-header{align-items:flex-start}
          .grm-form-page .grm-fields{grid-template-columns:repeat(2,minmax(0,1fr))}
        }
        @media(max-width:540px){
          .grm-form-page-header{align-items:flex-start;flex-direction:column}
          .grm-back{align-self:flex-end}
          .grm-form-page .grm-fields{grid-template-columns:1fr}
          .grm-results-footer{font-size:10px}
        }
      `}</style>
      {dialog?.type !== 'form' && <main className="grm-wrap">
        <div className="grm-heading">
          <div>
            <h1 style={{ margin: 0, color: '#23474C', font: '700 23px Manrope' }}>Gold Rate Master</h1>
            <p className="grm-page-description">Manage effective-dated gold rates by product and purity.</p>
          </div>
        </div>
        <div className="grm-toolbar">
          <div className="grm-search-group">
            <label className="grm-search-label" htmlFor="grm-search">Search gold rates</label>
            <div className="grm-search"><Search size={15} aria-hidden="true" /><input id="grm-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Product code, name or effective date" /></div>
          </div>
          <button className="grm-create" type="button" onClick={openCreate}><Plus size={16} /> Add gold rate</button>
        </div>

        {message && !dialog && (
          <div className={`grm-message ${message.type}`} role={message.type === 'error' ? 'alert' : 'status'}>
            {message.text}
          </div>
        )}

        <section className="grm-directory" aria-labelledby="grm-directory-title">
          <h2 className="sr-only" id="grm-directory-title">Gold rate configurations</h2>
          <div className="grm-results-meta">
            <strong>{loading ? 'Loading gold rates…' : `${filteredMasters.length} masters shown / ${masters.length} total`}</strong>
            <span>Search covers product code, product name and effective date.</span>
          </div>
          <div className="grm-list-wrap">
            <table className="grm-list">
              <thead>
                <tr><th scope="col">Sr. No.</th><th scope="col">Product code</th><th scope="col">Product name</th><th scope="col">Effective date</th><th scope="col">Purity rates</th><th scope="col">Actions</th></tr>
              </thead>
              <tbody>
                {loading && <tr><td className="grm-empty" colSpan="6">Loading gold rate masters...</td></tr>}
                {!loading && filteredMasters.map((master, index) => (
                  <tr key={master.id}>
                    <td data-label="Sr. No.">{index + 1}</td>
                    <td className="grm-code" data-label="Product code">{master.productCode}</td>
                    <td data-label="Product name">{products.find((product) => product.code.toUpperCase() === master.productCode.toUpperCase())?.name || '—'}</td>
                    <td data-label="Effective date">{master.effectiveDate}</td>
                    <td data-label="Purity rates">{master.rates.length}</td>
                    <td data-label="Actions">
                      <div className="grm-actions">
                        <button
                          className="grm-icon"
                          type="button"
                          onClick={() => setDialog({ type: 'view', master, loading: true, error: '' })}
                          aria-label={`View ${master.productCode}`}
                          title="View"
                        >
                          <Eye size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && filteredMasters.length === 0 && (
                  <tr>
                    <td className="grm-empty" colSpan="6">
                      <strong>{search ? 'No matching gold rate masters' : 'No gold rate masters yet'}</strong>
                      <span>{search ? 'Try another product code, name or effective date.' : 'Create a master to manage effective-dated gold rates by purity.'}</span>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="grm-results-footer">Showing {filteredMasters.length} {filteredMasters.length === 1 ? 'master' : 'masters'}</div>
        </section>
      </main>}

      {dialog?.type === 'form' && (
        <main className="grm-form-page" aria-labelledby="grm-form-title">
          <header className="grm-form-page-header">
            <div>
              <h1 id="grm-form-title">Create gold rate master</h1>
            </div>
            <button className="grm-btn grm-back" type="button" onClick={closeDialog} disabled={submitting} aria-label="Back to gold rates" title="Back to gold rates"><ChevronLeft size={14} /></button>
          </header>
          <section className="grm-form-card">
            {message?.type === 'error' && <div className="grm-message error" role="alert">{message.text}</div>}
            <form className="grm-form" onSubmit={submit} noValidate>
              <section className="grm-form-section" aria-labelledby="grm-info-heading">
                <div className="grm-form-section-head"><span className="grm-form-section-number">01</span><div><h2 id="grm-info-heading">Product and effective date</h2><p>Select the product and when its gold rates take effect.</p></div></div>
                <div className="grm-fields">
                <div className="grm-field">
                  <label htmlFor="gr-productCode">Product Code *</label>
                  <div className="grm-product-control">
                    <input
                      id="gr-productCode"
                      value={form.productCode}
                      placeholder="Search and select a product"
                      readOnly
                      aria-readonly="true"
                      aria-haspopup="dialog"
                      aria-required="true"
                      aria-invalid={Boolean(errors.productCode)}
                      aria-describedby={errors.productCode ? 'gr-productCode-error' : undefined}
                      onClick={openProductPicker}
                    />
                    <button className="grm-product-search" type="button" onClick={openProductPicker} aria-label="Search products" title="Search products">
                      <Search size={17} />
                    </button>
                  </div>
                  {errors.productCode && <small className="grm-error" id="gr-productCode-error">{errors.productCode}</small>}
                </div>
                <label className="grm-field" htmlFor="gr-effectiveDate">
                  Effective Date *
                  <input
                    id="gr-effectiveDate"
                    value={form.effectiveDate}
                    onChange={(event) => updateHeader('effectiveDate', event.target.value)}
                    type="date"
                    min={todayString()}
                    aria-required="true"
                    aria-invalid={Boolean(errors.effectiveDate)}
                    aria-describedby={errors.effectiveDate ? 'gr-effectiveDate-error' : undefined}
                  />
                  {errors.effectiveDate && <small className="grm-error" id="gr-effectiveDate-error">{errors.effectiveDate}</small>}
                </label>
                </div>
              </section>

              <section className="grm-form-section" aria-labelledby="grm-rates-heading">
                <div className="grm-form-section-head"><span className="grm-form-section-number">02</span><div><h2 id="grm-rates-heading">Gold rates by purity</h2><p>Enter weight, rate and margin for each purity level.</p></div></div>
                <div className="grm-table-wrap">
                <table className="grm-table">
                  <thead>
                    <tr><th scope="col">Sr.</th><th scope="col">Assessed Purity Carat</th><th scope="col">Net Weight (g)</th><th scope="col">Rate</th><th scope="col">Margin (%)</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
                  </thead>
                  <tbody>
                    {form.rates.map((rate, index) => (
                      <tr key={rate.id}>
                        <td>{index + 1}</td>
                        {[
                          ['purityCarat', 'Purity carat', 'select', 'Select purity'],
                          ['netWeight', 'Net weight in grams', 'number', '0.001'],
                          ['rate', 'Rate', 'number', '0.01'],
                          ['marginPercent', 'Margin (%)', 'number', '0.01']
                        ].map(([field, label, type, placeholder]) => {
                          const errorKey = `rate-${rate.id}-${field}`;
                          return (
                            <td className="grm-cell" key={field}>
                              {type === 'select' ? (
                                <select
                                  id={`gr-${errorKey}`}
                                  aria-label={`${label}, row ${index + 1}`}
                                  value={rate[field]}
                                  onChange={(event) => updateRate(rate.id, field, event.target.value)}
                                  disabled={purityLoading || purityOptions.length === 0}
                                  aria-required="true"
                                  aria-invalid={Boolean(errors[errorKey])}
                                  aria-describedby={errors[errorKey] ? `gr-${errorKey}-error` : undefined}
                                >
                                  <option value="">{purityLoading ? 'Loading purity options…' : placeholder}</option>
                                  {purityOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                                </select>
                              ) : field === 'marginPercent' ? (
                                <div className="grm-percent-input">
                                  <input
                                    id={`gr-${errorKey}`}
                                    aria-label={`${label}, row ${index + 1}`}
                                    type={type}
                                    min={type === 'number' ? '0' : undefined}
                                    max="100"
                                    step="0.01"
                                    inputMode="decimal"
                                    placeholder={placeholder}
                                    value={rate[field]}
                                    onChange={(event) => updateRate(rate.id, field, event.target.value)}
                                    aria-invalid={Boolean(errors[errorKey])}
                                    aria-describedby={errors[errorKey] ? `gr-${errorKey}-error` : undefined}
                                  />
                                  <span className="grm-percent-suffix" aria-hidden="true">%</span>
                                </div>
                              ) : (
                                <input
                                  id={`gr-${errorKey}`}
                                  aria-label={`${label}, row ${index + 1}`}
                                  type={type}
                                  min={type === 'number' ? '0' : undefined}
                                  max={field === 'marginPercent' ? '100' : undefined}
                                  step={field === 'netWeight' ? '0.001' : '0.01'}
                                  inputMode="decimal"
                                  placeholder={placeholder}
                                  value={rate[field]}
                                  onChange={(event) => updateRate(rate.id, field, event.target.value)}
                                  aria-invalid={Boolean(errors[errorKey])}
                                  aria-describedby={errors[errorKey] ? `gr-${errorKey}-error` : undefined}
                                />
                              )}
                              {errors[errorKey] && <small className="grm-error" id={`gr-${errorKey}-error`}>{errors[errorKey]}</small>}
                              {field === 'purityCarat' && purityError && <small className="grm-error" role="alert">{purityError}</small>}
                            </td>
                          );
                        })}
                        <td>
                          {form.rates.length > 1 && (
                            <button className="grm-remove" type="button" onClick={() => removeRate(rate.id)} aria-label={`Remove rate row ${index + 1}`} title="Remove row">
                              <Trash2 size={15} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
                {errors.rates && <p className="grm-error" role="alert">{errors.rates}</p>}
                <div className="grm-tools"><button className="grm-add" type="button" onClick={addRate}><CirclePlus size={15} /> Add purity rate</button></div>
              </section>
              <div className="grm-actions-footer">
                <button className="grm-btn" type="button" onClick={closeDialog}>Cancel</button>
                <button className="grm-btn grm-submit" type="submit" disabled={submitting}><Save size={15} /> {submitting ? 'Saving…' : 'Create master'}</button>
              </div>
            </form>
          </section>
        </main>
      )}

      {productPickerOpen && dialog?.type === 'form' && (
        <div className="grm-overlay grm-picker-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setProductPickerOpen(false); }}>
          <section className="grm-dialog grm-picker" role="dialog" aria-modal="true" aria-labelledby="grm-picker-title" onKeyDown={(event) => { if (event.key === 'Escape') setProductPickerOpen(false); }}>
            <header className="grm-dialog-head">
              <div><h2 id="grm-picker-title">Select a product</h2><p>Search the product catalog by numeric product code.</p></div>
              <button className="grm-close" type="button" onClick={() => setProductPickerOpen(false)} aria-label="Close product search"><X size={18} /></button>
            </header>
            <div className="grm-picker-content">
              <label className="grm-picker-search" htmlFor="gr-product-search">
                <Search size={17} aria-hidden="true" />
                <input
                  id="gr-product-search"
                  type="search"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={productSearch}
                  onKeyDown={(event) => {
                    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && !/^\d$/.test(event.key)) {
                      event.preventDefault();
                      setProductSearchError('Product code search accepts numeric digits only (0–9).');
                    }
                  }}
                  onChange={(event) => handleProductSearchChange(event.target.value)}
                  placeholder="Search by numeric product code"
                  autoComplete="off"
                  autoFocus
                  aria-invalid={Boolean(productSearchError)}
                  aria-describedby={productSearchError ? 'gr-product-search-error' : undefined}
                />
              </label>
              {productSearchError && (
                <small className="grm-error" id="gr-product-search-error" role="alert" style={{ display: 'block', marginTop: '-8px', marginBottom: '10px' }}>
                  {productSearchError}
                </small>
              )}
              <div className="grm-picker-results">
                <table className="grm-picker-table">
                  <thead><tr><th scope="col">Product code</th><th scope="col">Product name</th><th scope="col">Effective date(s)</th><th scope="col"><span className="sr-only">Action</span></th></tr></thead>
                  <tbody>
                    {productsLoading
                      ? <tr><td className="grm-picker-empty" colSpan="4">Loading products from the backend...</td></tr>
                      : filteredProducts.map((product) => (
                        <tr key={String(product.id)}>
                          <td className="grm-picker-code">{product.code}</td>
                          <td>{product.name}</td>
                          <td>{product.effectiveDates.length ? product.effectiveDates.join(' · ') : 'No saved rates'}</td>
                          <td><button className="grm-picker-select" type="button" onClick={() => selectProduct(product)}>Select</button></td>
                        </tr>
                      ))}
                    {!productsLoading && filteredProducts.length === 0 && (
                      <tr><td className="grm-picker-empty" colSpan="4">{productsError || (products.length ? 'No products match your search.' : 'No products are available in the backend catalog.')}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      )}

      {dialog?.type === 'view' && (
        <div className="grm-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
          <section className="grm-dialog" role="dialog" aria-modal="true" aria-labelledby="grm-view-title">
            <header className="grm-dialog-head">
              <div><h2 id="grm-view-title">{dialog.master.productCode}</h2><p>Effective {dialog.master.effectiveDate}</p></div>
              <button className="grm-close" type="button" onClick={() => setDialog(null)} aria-label="Close details"><X size={18} /></button>
            </header>
            <div className="grm-tier-view">
              {dialog.loading ? (
                <p role="status">Loading gold rate details…</p>
              ) : dialog.error ? (
                <div className="grm-message error" role="alert">{dialog.error}</div>
              ) : (
                <>
                  <h3>Gold rates by purity</h3>
                  <table className="grm-view-table">
                    <thead><tr><th>Purity carat</th><th>Net weight (g)</th><th>Rate</th><th>Margin (%)</th></tr></thead>
                    <tbody>
                      {dialog.master.rates.map((rate) => (
                        <tr key={rate.id}>
                          <td>{rate.purityCarat}</td><td>{rate.netWeight}</td><td>{rate.rate}</td><td>{rate.marginPercent}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>
            <footer className="grm-dialog-footer"><button className="grm-btn" type="button" onClick={() => setDialog(null)}>Close</button></footer>
          </section>
        </div>
      )}
    </AppShell>
  );
}