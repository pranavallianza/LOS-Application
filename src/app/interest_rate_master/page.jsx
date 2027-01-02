'use client';

import { useEffect, useState } from 'react';
import { Check, ChevronLeft, ClipboardCheck, Eye, LoaderCircle, Pencil, Plus, Save, Search, Trash2, X } from 'lucide-react';
import AppShell from '../../components/AppShell';
import {
  approveInterestRateMaster,
  createInterestRateMaster,
  deleteInterestRateMaster,
  getInterestRateMasters,
  getInterestRateMaster,
  getInterestRateProducts,
  rejectInterestRateMaster,
  updateInterestRateMaster,
} from '../../services/interestRateMaster';
import { ensurePermission, hasPermissionCode, readStoredAccess } from '../../lib/permissions';

const getToday = () => {
  const date = new Date();
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 10);
};
const emptyBand = (id) => ({ id, upToAmount: '', upToMonths: '', normalInterest: '', penalRate: '', adhocRate: '' });
const initialForm = () => ({ productCode: '', productName: '', effectiveDate: getToday(), rateType: 'FIXED', bands: [emptyBand(1)] });

function formatUpperAmount(amount) {
  if (amount === undefined || amount === null || amount === '') return '—';
  return `₹${Number(amount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

const RATE_TYPE_LABELS = { FIXED: 'Fixed', FLOATING: 'Floating' };

// Label and colour of a rate sheet's place in the approval flow.
function getStatus(master) {
  if (master.status === 'PENDING') return { label: 'Pending approval', tone: 'pending' };
  if (master.status === 'REJECTED') return { label: 'Rejected', tone: 'rejected' };
  if (master.status !== 'APPROVED') return { label: '—', tone: 'past' };
  if (master.currentlyApplied) return { label: 'In use', tone: 'active' };
  return master.effectiveDate > getToday()
    ? { label: 'Approved', tone: 'approved' }
    : { label: 'Replaced', tone: 'past' };
}

function getSignedInUserId() {
  try {
    const authData = JSON.parse(window.localStorage.getItem('authData'));
    return authData?.userId ?? authData?.user?.id ?? null;
  } catch {
    return null;
  }
}

// The backend counts whoever last edited a sheet, or else created it, as its maker.
function isOwnSheet(master) {
  const maker = master.modifiedBy ?? master.createdBy;
  return maker != null && String(maker) === String(getSignedInUserId());
}

function validate(form, products) {
  const errors = {};
  if (!products.some((product) => product.code === form.productCode)) errors.productCode = 'Select a product.';
  if (form.productName.trim().length < 2 || form.productName.trim().length > 100) errors.productName = 'The product name appears when you select a product.';
  if (!form.effectiveDate) errors.effectiveDate = 'Select an effective date.';
  else if (form.effectiveDate < getToday()) errors.effectiveDate = 'Effective date cannot be in the past.';
  if (!['FIXED', 'FLOATING'].includes(form.rateType)) errors.rateType = 'Select Fixed or Floating.';

  const completedBands = [];
  form.bands.forEach((band) => {
    const populated = ['upToAmount', 'upToMonths', 'normalInterest', 'penalRate', 'adhocRate']
      .some((field) => String(band[field]).trim());
    if (!populated) return;
    if (!/^\d+(\.\d{1,2})?$/.test(band.upToAmount) || Number(band.upToAmount) <= 0) {
      errors[`band-${band.id}-upToAmount`] = 'Enter an amount greater than zero with up to 2 decimal places.';
    }
    if (!/^\d+$/.test(band.upToMonths) || Number(band.upToMonths) < 1 || Number(band.upToMonths) > 480) {
      errors[`band-${band.id}-upToMonths`] = 'Enter a whole number of months from 1 to 480.';
    }
    for (const [field, label, required] of [['normalInterest', 'Normal interest', true], ['penalRate', 'Penal rate', false], ['adhocRate', 'Adhoc rate', false]]) {
      if (required && !band[field].trim()) errors[`band-${band.id}-${field}`] = `${label} is required for each rate tier.`;
      if (band[field] && (!/^\d+(\.\d{1,2})?$/.test(band[field]) || Number(band[field]) > 100)) {
        errors[`band-${band.id}-${field}`] = `${label} must be between 0 and 100%.`;
      }
    }
    if (/^\d+(\.\d{1,2})?$/.test(band.upToAmount) && /^\d+$/.test(band.upToMonths)) {
      completedBands.push({ id: band.id, amount: Number(band.upToAmount), months: Number(band.upToMonths) });
    }
  });
  if (completedBands.length === 0) errors.bands = 'Add at least one rate tier with an amount, months and normal interest rate.';
  // Tiers may share an amount or a tenure, but not both: the loan would then have two rates.
  const seenLimits = new Set();
  completedBands.forEach((band) => {
    const limits = `${band.amount}|${band.months}`;
    if (seenLimits.has(limits)) errors[`band-${band.id}-upToAmount`] = 'Another tier already has this amount and number of months.';
    seenLimits.add(limits);
  });
  return errors;
}

const styles = `
.ir-wrap{max-width:1340px;margin:0 auto;color:#263b3d}.ir-card{overflow:hidden;border:1px solid #dce6e3;border-radius:8px;background:#fff;box-shadow:0 6px 22px #193a6210}.ir-title{margin:0;padding:15px 20px;border-bottom:1px solid #e5ecea;background:#f8fbfa;color:#1c4847;text-align:center;font:700 18px Georgia,serif;text-decoration:underline}.ir-form{padding:22px 5% 24px}.ir-top-fields{display:grid;grid-template-columns:minmax(180px,.65fr) minmax(300px,1.5fr) minmax(180px,.7fr);gap:18px 26px;align-items:start;margin:0 auto 22px;max-width:1100px}.ir-field{display:grid;gap:7px;min-width:0;color:#344d4f;font-size:12px;font-weight:700}.ir-field input{width:100%;height:40px;padding:0 10px;border:1px solid #b9cbca;border-radius:4px;background:#fbfdfc;color:#263d3f;font:400 13px Arial,sans-serif;outline:none}.ir-field input:focus,.ir-cell input:focus{border-color:#177e7a;box-shadow:0 0 0 3px #177e7a19}.ir-field input[aria-invalid=true],.ir-cell input[aria-invalid=true]{border-color:#b83b3b;background:#fffafa}.ir-error{color:#b33737;font-size:12px;font-weight:500;line-height:1.4}.ir-table-wrap{overflow-x:auto;border:1px solid #c1cdcb;border-radius:3px}.ir-table{width:100%;min-width:700px;border-collapse:collapse;table-layout:fixed}.ir-table th,.ir-table td{height:49px;padding:7px 10px;border-right:1px solid #cbd4d3;border-bottom:1px solid #cbd4d3;text-align:center;color:#30474a;font-size:12px}.ir-table th{height:38px;background:#f1f5f4;font-weight:700}.ir-table tbody tr:last-child td{border-bottom:0}.ir-table th:last-child,.ir-table td:last-child{width:45px;border-right:0}.ir-table th:first-child,.ir-table td:first-child{width:65px}.ir-cell input{width:100%;height:34px;padding:0 8px;border:1px solid #c6d3d1;border-radius:3px;background:#fff;color:#2d4648;font-size:12px;text-align:center;outline:none}.ir-cell .ir-error{display:block;margin-top:4px}.ir-tools{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:12px}.ir-add{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:0 10px;border:1px solid #ccddda;border-radius:4px;background:#f8fbfa;color:#176e67;font-size:12px;font-weight:700}.ir-add:hover{background:#eff7f5}.ir-remove{display:inline-grid;place-items:center;width:30px;height:30px;border-radius:4px;color:#865959}.ir-remove:hover{background:#fbefef;color:#a02e2e}.ir-actions{display:flex;justify-content:center;gap:12px;margin-top:28px;padding-top:17px;border-top:1px solid #e7eeec}.ir-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:39px;padding:0 16px;border:1px solid #d0ddda;border-radius:5px;background:#fff;color:#41585a;font-size:12px;font-weight:700}.ir-btn:hover{background:#f4f8f7}.ir-submit{border-color:#177e7a;background:#177e7a;color:white}.ir-submit:hover{background:#0c6662}.ir-btn:disabled{opacity:.7;cursor:wait}.ir-message{margin:0 0 14px;padding:11px 13px;border:1px solid #c4dfd1;border-radius:5px;background:#f1faf5;color:#276b4f;font-size:12px;line-height:1.5}.ir-message.error{border-color:#e7cccc;background:#fff7f7;color:#a43838}.ir-spin{animation:ir-spin 1s linear infinite}@keyframes ir-spin{to{transform:rotate(360deg)}}
@media(max-width:850px){.ir-top-fields{grid-template-columns:repeat(2,minmax(0,1fr));gap:15px}.ir-field:nth-child(2){grid-column:1/-1;grid-row:2}}
@media(max-width:520px){.ir-form{padding:17px 14px}.ir-top-fields{grid-template-columns:1fr;gap:14px}.ir-field:nth-child(2){grid-column:auto;grid-row:auto}.ir-actions{display:grid;grid-template-columns:1fr 1fr}.ir-btn{padding:0 10px}.ir-title{font-size:16px}}
.irm-wrap{max-width:1340px;margin:0 auto;color:#263b3d}.irm-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:16px}.irm-create{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:42px;padding:0 15px;border:1px solid #177e7a;border-radius:5px;background:#177e7a;color:#fff;font-size:12px;font-weight:700}.irm-create:hover{background:#0c6662}.irm-message{display:flex;align-items:flex-start;gap:8px;margin:0 0 14px;padding:11px 13px;border:1px solid #c4dfd1;border-radius:5px;background:#f1faf5;color:#276b4f;font-size:12px;line-height:1.5}.irm-message.error{border-color:#e7cccc;background:#fff7f7;color:#a43838}.irm-message.info{border-color:#d7e4e5;background:#f5f9f9;color:#47666a}.irm-directory{overflow:hidden;border:1px solid #dce6e3;border-radius:7px;background:#fff;box-shadow:0 5px 18px #193a620c}.irm-directory-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 18px;border-bottom:1px solid #e5ecea}.irm-directory-head h2{margin:0;color:#1d4143;font-size:17px}.irm-count{color:#758789;font-size:12px}.irm-list-wrap{max-width:100%;overflow:auto}.irm-list{width:100%;min-width:740px;border-collapse:collapse}.irm-list th,.irm-list td{height:54px;padding:10px 15px;border-bottom:1px solid #edf1f0;text-align:left;color:#354d4f;font-size:12px}.irm-list th{height:42px;background:#f6f9f8;color:#607577;font-size:12px;font-weight:800;text-transform:uppercase}.irm-list tbody tr:hover{background:#fbfdfc}.irm-list tbody tr:last-child td{border-bottom:0}.irm-code{color:#176e67!important;font-weight:750}.irm-actions{display:flex;justify-content:flex-end;gap:5px}.irm-icon{display:grid;place-items:center;width:33px;height:33px;border:1px solid transparent;border-radius:4px;color:#4c686a}.irm-icon:hover{border-color:#cfdfdc;background:#f2f8f6;color:#176e67}.irm-icon.danger:hover{border-color:#efd0d0;background:#fff5f5;color:#b33737}.irm-empty{padding:48px 18px!important;text-align:center!important;color:#718284!important}.irm-empty strong,.irm-empty span{display:block}.irm-empty strong{color:#355356;font-size:13px}.irm-empty span{margin-top:5px;font-size:12px}.irm-overlay{position:fixed;inset:0;z-index:20;display:grid;place-items:center;padding:20px;background:#102d35a6}.irm-dialog{display:flex;flex-direction:column;width:min(980px,100%);max-height:92vh;overflow:hidden;border:1px solid #dce6e3;border-radius:8px;background:#fff;box-shadow:0 24px 70px #0d262d40}.irm-dialog.narrow{width:min(520px,100%)}.irm-dialog-head{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:18px 22px;border-bottom:1px solid #e5ecea;background:#f8fbfa}.irm-dialog-head h2{margin:0;color:#1c4847;font-size:18px}.irm-dialog-head p{margin:4px 0 0;color:#718486;font-size:12px}.irm-close{display:grid;place-items:center;flex:0 0 34px;width:34px;height:34px;border:1px solid #dce6e3;border-radius:5px;color:#526a6c}.irm-close:hover{background:#eef5f3}.irm-form{overflow:auto;padding:22px}.irm-form .ir-top-fields{max-width:none;grid-template-columns:minmax(180px,.65fr) minmax(260px,1.5fr) minmax(180px,.7fr)}.irm-form .ir-table{min-width:700px}.irm-form .ir-table-wrap{max-width:100%}.irm-form .ir-actions{justify-content:flex-end;margin-top:22px}.irm-dialog-footer{display:flex;justify-content:flex-end;gap:10px;padding:13px 20px;border-top:1px solid #e7eeec}.irm-tier-view{padding:18px 22px;overflow:auto}.irm-tier-view h3{margin:0 0 12px;color:#355356;font-size:14px}.irm-tier-table{width:100%;min-width:540px;border-collapse:collapse}.irm-tier-table th,.irm-tier-table td{padding:11px 12px;border-bottom:1px solid #e8efed;text-align:left;color:#354d4f;font-size:12px}.irm-tier-table th{background:#f6f9f8;color:#607577;font-size:12px;text-transform:uppercase}.irm-tier-table td:first-child{font-weight:700}.irm-submit:disabled{cursor:wait}@media(max-width:700px){.irm-heading{align-items:stretch;flex-direction:column}.irm-create{width:100%}.irm-form .ir-top-fields{grid-template-columns:1fr}.irm-form .ir-field:nth-child(2){grid-column:auto;grid-row:auto}.irm-dialog{max-height:96vh}.irm-dialog-head{padding:15px 16px}.irm-form{padding:16px}.irm-dialog-footer{padding:12px 16px}.irm-dialog-footer .ir-btn{flex:1}.irm-directory-head{padding:14px}.irm-tier-view{padding:14px 16px}}
`;

export default function InterestRateMasterPage() {
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [masters, setMasters] = useState([]);
  const [loadingMasters, setLoadingMasters] = useState(true);
  const [dialog, setDialog] = useState(null);
  const [search, setSearch] = useState('');
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [reviewError, setReviewError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    async function loadMasters() {
      setLoadingMasters(true);
      try {
        const rows = await getInterestRateMasters({ page: 0, size: 100, signal: controller.signal });
        if (!controller.signal.aborted) setMasters(rows);
      } catch (error) {
        if (!controller.signal.aborted) {
          setMessage({ type: 'error', text: error.message || 'Unable to load interest rate masters.' });
        }
      } finally {
        if (!controller.signal.aborted) setLoadingMasters(false);
      }
    }

    loadMasters();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadProducts() {
      try {
        const rows = await getInterestRateProducts(controller.signal);
        if (!controller.signal.aborted) {
          setProducts(rows.filter((product) => product.code && product.name));
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setMessage({ type: 'error', text: error.message || 'Unable to load products.' });
        }
      } finally {
        if (!controller.signal.aborted) setProductsLoading(false);
      }
    }

    loadProducts();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!products.length) return;
    setMasters((current) => current.map((master) => {
      const product = products.find((item) => item.code.toLowerCase() === master.productCode.toLowerCase());
      return product ? { ...master, productName: master.productName || product.name } : master;
    }));
  }, [products]);

  function openCreate() {
    if (!ensurePermission('interest_rate_master.create')) return;
    setForm(initialForm());
    setErrors({});
    setMessage(null);
    setProductSearch('');
    setProductPickerOpen(false);
    setDialog({ type: 'form' });
  }

  function updateHeader(field, value) {
    const selectedProduct = field === 'productCode'
      ? products.find((product) => product.code === value)
      : null;
    setForm((current) => ({
      ...current,
      [field]: value,
      ...(field === 'productCode' ? { productName: selectedProduct?.name || '' } : {})
    }));
    setErrors((current) => ({ ...current, [field]: '', ...(field === 'productCode' ? { productName: '' } : {}) }));
    setMessage(null);
  }

  function selectProduct(product) {
    updateHeader('productCode', product.code);
    setProductPickerOpen(false);
    setProductSearch('');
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
    `${product.code} ${product.name} ${product.effectiveDates.join(' ')}`.toLowerCase().includes(productSearch.trim().toLowerCase())
  ));
  const filteredMasters = masters.filter((master) => (
    `${master.productCode} ${master.productName} ${master.effectiveDate}`.toLowerCase().includes(search.trim().toLowerCase())
  ));
  function updateBand(id, field, value) {
    setForm((current) => ({ ...current, bands: current.bands.map((band) => band.id === id ? { ...band, [field]: value } : band) }));
    setErrors((current) => ({ ...current, [`band-${id}-${field}`]: '', bands: '' }));
    setMessage(null);
  }

  function addBand() {
    setForm((current) => {
      const nextId = current.bands.reduce((highestId, band) => Math.max(highestId, Number(band.id) || 0), 0) + 1;
      return { ...current, bands: [...current.bands, emptyBand(nextId)] };
    });
  }

  function removeBand(id) {
    setForm((current) => current.bands.length > 1
      ? { ...current, bands: current.bands.filter((band) => band.id !== id) }
      : current);
    setErrors((current) => Object.fromEntries(
      Object.entries(current).filter(([key]) => !key.startsWith(`band-${id}-`)),
    ));
  }

  async function submit(event) {
    event.preventDefault();
    const nextErrors = validate(form, products);
    setErrors(nextErrors);
    const invalid = Object.keys(nextErrors)[0];
    if (invalid) {
      document.getElementById(`ir-${invalid}`)?.focus();
      return;
    }

    if (masters.some((master) => (
      master.productCode.toLowerCase() === form.productCode.trim().toLowerCase()
      && master.effectiveDate === form.effectiveDate
      && master.status !== 'REJECTED'
      && master.id !== dialog.master?.id
    ))) {
      setErrors((current) => ({ ...current, effectiveDate: 'This product already has a rate sheet for this date. Choose a different date.' }));
      document.getElementById('ir-effectiveDate')?.focus();
      return;
    }

    const existingMaster = dialog.master;
    const master = {
      id: existingMaster?.id || globalThis.crypto?.randomUUID?.() || `rate-master-${Date.now()}`,
      productCode: form.productCode.trim(),
      productName: form.productName.trim(),
      effectiveDate: form.effectiveDate,
      rateType: form.rateType,
      bands: form.bands.filter((band) => band.upToAmount !== '' && band.upToMonths !== '' && band.normalInterest !== '').map((band, index) => ({ ...band, id: index + 1 })),
      updatedAt: new Date().toISOString()
    };

    setSaving(true);
    try {
      const payload = {
        productCode: master.productCode,
        effectiveDate: master.effectiveDate,
        rateType: master.rateType,
        tiers: master.bands.map((band) => ({
          upToAmount: Number(band.upToAmount),
          upToMonths: Number(band.upToMonths),
          normalRate: Number(band.normalInterest),
          penalRate: band.penalRate === '' || band.penalRate == null ? null : Number(band.penalRate),
          adhocRate: band.adhocRate === '' || band.adhocRate == null ? null : Number(band.adhocRate)
        }))
      };
      payload.tiers.sort((left, right) => left.upToAmount - right.upToAmount || left.upToMonths - right.upToMonths);
      const result = existingMaster
        ? await updateInterestRateMaster(existingMaster.id, payload)
        : await createInterestRateMaster(payload);
      const savedMaster = {
        ...master,
        ...result.data,
        productCode: result.data?.productCode || master.productCode,
        productName: master.productName,
        effectiveDate: result.data?.effectiveDate || master.effectiveDate,
        bands: result.data?.bands?.length ? result.data.bands : master.bands,
      };
      const nextMasters = existingMaster
        ? masters.map((record) => record.id === existingMaster.id ? savedMaster : record)
        : [savedMaster, ...masters];
      setMasters(nextMasters);
      setDialog(null);
      setMessage({
        type: 'success',
        text: existingMaster
          ? result.result?.message || 'Interest rate master updated successfully.'
          : result.result?.message || 'Interest rate master saved successfully.'
      });
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Unable to save interest rates.' });
    } finally {
      setSaving(false);
    }
  }

  function reset() {
    setForm(initialForm());
    setErrors({});
    setMessage(null);
    setDialog(null);
  }

  // Approved rates that have taken effect are history: the backend refuses to change them.
  function explainLocked(master, action) {
    setMessage({
      type: 'info',
      text: `The ${master.productName} rate sheet effective ${master.effectiveDate} has already taken effect, so it can't be ${action}. To change the rates, create a new rate sheet with a later effective date.`
    });
  }

  async function openEdit(master) {
    if (!ensurePermission('interest_rate_master.update')) return;
    if (master.editable === false) {
      explainLocked(master, 'edited');
      return;
    }
    setSaving(true);
    try {
      const details = await getInterestRateMaster(master.id);
      const selected = details || master;
      setForm({
        productCode: selected.productCode,
        productName: selected.productName || master.productName,
        effectiveDate: selected.effectiveDate,
        rateType: selected.rateType || '',
        // The API returns numbers; the form and its validation work on strings.
        bands: selected.bands.map((band) => ({
          ...band,
          ...Object.fromEntries(['upToAmount', 'upToMonths', 'normalInterest', 'penalRate', 'adhocRate']
            .map((field) => [field, band[field] == null ? '' : String(band[field])])),
        }))
      });
      setErrors({});
      setMessage(null);
      setDialog({ type: 'form', master: selected });
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Unable to load the interest rate master.' });
    } finally {
      setSaving(false);
    }
  }

  function openDelete(master) {
    if (!ensurePermission('interest_rate_master.update')) return;
    if (master.editable === false) {
      explainLocked(master, 'deleted');
      return;
    }
    setDialog({ type: 'delete', master });
  }

  async function openView(master) {
    setSaving(true);
    setRejecting(false);
    setRejectReason('');
    setReviewError('');
    try {
      const details = await getInterestRateMaster(master.id);
      setDialog({ type: 'view', master: details || master });
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Unable to load the interest rate master.' });
    } finally {
      setSaving(false);
    }
  }

  async function review(master, decision) {
    if (!ensurePermission(`interest_rate_master.${decision}`)) return;
    const reason = rejectReason.trim();
    if (decision === 'reject' && !reason) {
      setReviewError('Enter the reason for rejecting this rate sheet.');
      document.getElementById('irm-reject-reason')?.focus();
      return;
    }

    setSaving(true);
    setReviewError('');
    try {
      const result = decision === 'approve'
        ? await approveInterestRateMaster(master.id)
        : await rejectInterestRateMaster(master.id, reason);
      setDialog(null);
      setMessage({ type: 'success', text: `${master.productName} rate sheet effective ${master.effectiveDate} ${decision === 'approve' ? 'approved' : 'rejected'}.` });
      setMasters((current) => current.map((record) => (
        record.id === master.id ? { ...record, ...result.data, productName: record.productName } : record
      )));
      // Approving a sheet effective today also replaces the one that was in use.
      try {
        setMasters(await getInterestRateMasters({ page: 0, size: 100 }));
      } catch {
        // The decision is saved and shown; the other rows refresh on the next visit.
      }
    } catch (error) {
      setReviewError(error.message || 'Unable to save your decision.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteMaster(master) {
    setSaving(true);
    try {
      await deleteInterestRateMaster(master.id);
      setMasters((current) => current.filter((record) => record.id !== master.id));
      setDialog(null);
      setMessage({ type: 'success', text: 'Interest rate master deleted successfully.' });
    } catch (error) {
      setDialog(null);
      setMessage({ type: 'error', text: error.message || 'Unable to delete the interest rate master.' });
    } finally {
      setSaving(false);
    }
  }

  const viewed = dialog?.type === 'view' ? dialog.master : null;
  const access = loadingMasters ? null : readStoredAccess();
  const canReview = Boolean(access) && hasPermissionCode(access, 'interest_rate_master.approve');
  const reviewing = viewed?.status === 'PENDING' && canReview;
  const ownSheet = reviewing && isOwnSheet(viewed);
  const datePassed = reviewing && viewed.effectiveDate < getToday();

  return (
    <AppShell title="">
      <style>{styles}</style>
      <style>{`
        .irm-create:disabled{opacity:.65;cursor:not-allowed}
        .ir-required{margin-left:3px;color:#c62828;font-weight:800}
        .ir-field select[aria-invalid=true]{border-color:#b83b3b;background:#fffafa}
        .irm-list tbody td:last-child .irm-actions{justify-content:center}
        .irm-form .ir-top-fields{grid-template-columns:repeat(3,minmax(0,1fr))}
        .irm-form .ir-field select{box-sizing:border-box;width:100%;height:40px;padding:0 10px;border:1px solid #b9cbca;border-radius:4px;background:#fbfdfc;color:#263d3f;font:400 13px Arial,sans-serif}
        .irm-form .ir-field select:focus{border-color:#177e7a;box-shadow:0 0 0 3px #177e7a19;outline:none}
        .irm-form .ir-field input[readonly]{background:#f2f6f5;color:#52686a;cursor:default}
        .irm-product-control{display:flex;gap:8px;min-width:0}
        .irm-product-control input{min-width:0;flex:1}
        .irm-product-search{display:grid;place-items:center;flex:0 0 40px;height:40px;border:1px solid #b9cbca;border-radius:4px;background:#fff;color:#176e67}
        .irm-product-search:hover:not(:disabled){border-color:#177e7a;background:#f2f8f6}
        .irm-product-search:disabled{opacity:.55;cursor:not-allowed}
        .irm-picker-overlay{z-index:30}
        .irm-picker{width:min(680px,100%)}
        .irm-picker-content{display:flex;flex-direction:column;min-height:0;padding:18px 22px}
        .irm-picker-search{position:relative;margin-bottom:14px}
        .irm-picker-search svg{position:absolute;top:50%;left:12px;transform:translateY(-50%);color:#718486}
        .irm-picker-search input{box-sizing:border-box;width:100%;height:42px;padding:0 12px 0 38px;border:1px solid #b9cbca;border-radius:5px;color:#263d3f;font:400 13px Arial,sans-serif}
        .irm-picker-search input:focus{border-color:#177e7a;box-shadow:0 0 0 3px #177e7a19;outline:none}
        .irm-picker-results{max-height:min(420px,55vh);overflow:auto;border:1px solid #e1e9e7;border-radius:5px}
        .irm-picker-table{width:100%;border-collapse:collapse}
        .irm-picker-table th,.irm-picker-table td{padding:11px 14px;border-bottom:1px solid #edf1f0;text-align:left;color:#354d4f;font-size:12px}
        .irm-picker-table th{position:sticky;top:0;background:#f6f9f8;color:#607577;font-size:12px;text-transform:uppercase}
        .irm-picker-table tbody tr:last-child td{border-bottom:0}
        .irm-picker-table tbody tr:hover{background:#f5faf8}
        .irm-picker-code{color:#176e67!important;font-weight:700}
        .irm-picker-select{padding:6px 10px;border:1px solid #d0ddda;border-radius:4px;background:#fff;color:#176e67;font-size:12px;font-weight:700}
        .irm-picker-select:hover{border-color:#177e7a;background:#f2f8f6}
        .irm-picker-select:disabled{border-color:#e1e9e7;background:#f6f9f8;color:#849294;cursor:not-allowed}
        .irm-picker-samples td{background:#fbfcfc;color:#849294}
        .irm-picker-sample-note{margin:0 0 10px;color:#718486;font-size:12px;line-height:1.5}
        .irm-picker-empty{padding:32px 16px!important;text-align:center!important;color:#718284!important}
        @media(max-width:520px){.irm-picker-content{padding:14px}.irm-picker-table th,.irm-picker-table td{padding:10px 9px}}
        .irm-form .ir-table{min-width:900px}
        .irm-form .ir-table th:last-child,.irm-form .ir-table td:last-child{width:auto;border-right:0}
        .ir-tier-index{display:flex;align-items:center;justify-content:center;gap:4px}
        .ir-remove:disabled{opacity:.35;cursor:not-allowed}
        .irm-list{min-width:1050px}
        @media(max-width:850px){.irm-form .ir-top-fields{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:520px){.irm-form .ir-top-fields{grid-template-columns:1fr}}
        .irm-wrap{max-width:1440px;padding:8px 26px 30px;color:#213547}
        .irm-heading{margin:8px 0 14px}
        .irm-heading h1{color:#1d3b50!important;font-size:25px!important;letter-spacing:-.03em}
        .irm-page-description{margin:5px 0 0;color:#6b7c8f;font-size:12px;line-height:1.45}
        .irm-toolbar{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:12px;margin:0 0 14px;padding:14px;border:1px solid #dfe8e6;border-radius:6px;background:#f8faf9}
        .irm-search-group{display:grid;gap:6px}
        .irm-search-label{color:#52696b;font-size:12px;font-weight:700}
        .irm-search{display:flex;align-items:center;gap:8px;height:39px;padding:0 10px;border:1px solid #cbd9d7;border-radius:5px;background:#fff;color:#78898a}
        .irm-search:focus-within{border-color:#568e88;box-shadow:0 0 0 3px rgba(23,126,122,.1)}
        .irm-search input{width:100%;min-width:0;height:100%;border:0;outline:0;background:transparent;color:#203c42;font:inherit;font-size:12px}
        .irm-create{min-height:39px;padding:0 15px;border-radius:5px;box-shadow:none;font-size:12px;cursor:pointer}
        .irm-directory{border-color:#dfe8e6;border-radius:6px;box-shadow:none}
        .irm-results-meta{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border-bottom:1px solid #e8eeec;color:#738486;font-size:12px}
        .irm-results-meta strong{color:#355356;font-size:12px}
        .irm-list{width:100%;min-width:0;table-layout:fixed}
        .irm-list th:first-child,.irm-list td:first-child{width:7%}
        .irm-list th:nth-child(2),.irm-list td:nth-child(2){width:12%}
        .irm-list th:nth-child(3),.irm-list td:nth-child(3){width:19%}
        .irm-list th:nth-child(4),.irm-list td:nth-child(4){width:13%}
        .irm-list th:nth-child(5),.irm-list td:nth-child(5){width:10%}
        .irm-list th:nth-child(6),.irm-list td:nth-child(6){width:9%}
        .irm-list th:nth-child(7),.irm-list td:nth-child(7){width:15%}
        .irm-status{display:inline-block;padding:3px 9px;border-radius:999px;font-size:12px;font-weight:700;white-space:nowrap}
        .irm-status.pending{background:#fdf3dc;color:#835708}
        .irm-status.active{background:#e2f4ea;color:#1f6b47}
        .irm-status.approved{background:#e5eff8;color:#2a5a86}
        .irm-status.rejected{background:#fbe9e9;color:#a43838}
        .irm-status.past{background:#eef2f1;color:#5a7072}
        .irm-icon.review{border-color:#177e7a;color:#177e7a}
        .irm-icon.locked{opacity:.45}
        .irm-facts{display:flex;flex-wrap:wrap;gap:10px 30px;margin:0 0 16px;font-size:12px}
        .irm-facts dt{color:#607577;font-weight:700}
        .irm-facts dd{margin:4px 0 0;color:#263d3f}
        .irm-review-note{margin:16px 0 0;padding:10px 12px;border:1px solid #d7e4e5;border-radius:5px;background:#f5f9f9;color:#47666a;font-size:12px;line-height:1.5}
        .irm-reject{display:grid;gap:6px;margin-top:16px;color:#344d4f;font-size:12px;font-weight:700}
        .irm-reject textarea{box-sizing:border-box;width:100%;min-height:72px;padding:9px 10px;border:1px solid #b9cbca;border-radius:5px;color:#263d3f;font:400 13px Arial,sans-serif;resize:vertical}
        .irm-reject textarea:focus{border-color:#177e7a;box-shadow:0 0 0 3px #177e7a19;outline:none}
        .irm-review-error{margin:12px 0 0;color:#b33737;font-size:12px;font-weight:600}
        .irm-dialog-footer .ir-btn:disabled{cursor:not-allowed}
        .irm-list th:last-child,.irm-list td:last-child{width:15%;text-align:center}
        .irm-list th,.irm-list td{height:48px;padding:9px 12px;border-color:#edf1f0;font-size:12px}
        .irm-list th{height:40px;background:#f5f8f7;color:#5a7072;font-size:11px;letter-spacing:.035em}
        .irm-list tbody tr:hover{background:#fafcfb}
        .irm-results-footer{padding:11px 14px;border-top:1px solid #e8eeec;color:#718284;font-size:12px}
        .irm-form-page{max-width:1440px;margin:0 auto;padding:4px 20px 16px;color:var(--ink)}
        .irm-form-page-header{display:flex;align-items:center;justify-content:space-between;gap:18px;margin-bottom:10px}
        .irm-form-page-eyebrow{margin:0 0 3px;color:#177e7a;font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
        .irm-form-page-header h1{margin:0;color:#1d3b50;font:700 22px Manrope,sans-serif;letter-spacing:-.02em}
        .irm-form-page-description{margin:5px 0 0;color:#6c7d8f;font-size:12px;line-height:1.4}
        .irm-form-card{overflow:hidden;border:1px solid #dce5ed;border-radius:12px;background:#fff;box-shadow:0 8px 28px #1837480d}
        .irm-form-page .irm-message{margin:0;padding:9px 12px;border-radius:0;font-size:12px}
        .irm-form-page .ir-form{overflow:visible;padding:14px;background:#f7f9fb}
        .irm-form-section{margin-bottom:9px;padding:13px 15px;border:1px solid #e0e8ef;border-radius:9px;background:#fff}
        .irm-form-section:last-of-type{margin-bottom:0}
        .irm-form-section-head{display:flex;align-items:center;gap:9px;margin-bottom:10px}
        .irm-form-section-number{display:grid;flex:0 0 25px;place-items:center;width:25px;height:25px;border-radius:7px;background:#e7f3f0;color:#177e7a;font-size:12px;font-weight:800}
        .irm-form-section-head h2{margin:0 0 2px;color:#24465b;font-size:13px}
        .irm-form-section-head p{margin:0;color:#6c7d8f;font-size:12px;line-height:1.35}
        .irm-form-page .ir-top-fields{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px 16px;margin:0;max-width:none}
        .irm-form-page .ir-field{gap:4px;font-size:12px}
        .irm-form-page .ir-field input,.irm-form-page .ir-field select{box-sizing:border-box;height:36px;border-color:#d3dee7;border-radius:6px;background:#fff;font:inherit;font-size:12px}
        .irm-form-page .irm-product-search{flex-basis:36px;height:36px;border-color:#d3dee7;border-radius:6px}
        .irm-form-page .ir-table-wrap{border-color:#e0e8ef;border-radius:8px;background:#fff}
        .irm-form-page .ir-table th,.irm-form-page .ir-table td{height:42px;padding:6px 8px;border-color:#edf1f5;font-size:12px}
        .irm-form-page .ir-cell input{height:32px;border-color:#d3dee7;border-radius:5px;font-size:12px}
        .irm-form-page .ir-tools{margin-top:8px}
        .irm-form-page .ir-add{min-height:32px;border-radius:6px;font-size:12px;cursor:pointer}
        .irm-form-page .ir-actions{justify-content:flex-end;gap:8px;margin-top:10px;padding-top:10px}
        .irm-form-page .ir-btn{min-height:36px;border-radius:6px;font-size:12px;cursor:pointer}
        .irm-form-back{display:grid;place-items:center;flex:0 0 34px;width:34px;height:34px;min-height:34px;padding:0;border-radius:6px}
        .los-main-content:has(.irm-form-page){scrollbar-width:none}
        .los-main-content:has(.irm-form-page)::-webkit-scrollbar{display:none}
        .los-page-wrap:has(.irm-form-page){padding-top:8px;padding-bottom:12px}
        @media(max-width:900px){.irm-form-page .ir-top-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.irm-form-page .ir-field:nth-child(2){grid-column:auto;grid-row:auto}}
        @media(max-width:700px){
          .irm-wrap{padding:4px 16px 24px}
          .irm-toolbar{grid-template-columns:1fr}
          .irm-create{width:100%}
          .irm-results-meta{align-items:flex-start;flex-direction:column}
          .irm-form-page{padding:8px 16px 24px}
          .irm-form-page .ir-form{padding:12px}
          .irm-form-section{padding:12px}
          .irm-list thead{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}
          .irm-list,.irm-list tbody,.irm-list tbody tr,.irm-list tbody td{display:block;width:100%}
          .irm-list tbody{display:grid;gap:10px;padding:12px}
          .irm-list tbody tr:not(:has(.irm-empty)){padding:8px 14px;border:1px solid #e3eaf0;border-radius:10px;background:#fff}
          .irm-list tbody tr:not(:has(.irm-empty)):hover{background:#f8fafc}
          .irm-list tbody td{display:flex;align-items:center;justify-content:space-between;gap:14px;width:100%;height:auto;min-height:38px;padding:7px 0;border:0;text-align:right}
          .irm-list tbody td:nth-child(n){width:100%}
          .irm-list tbody td:before{content:attr(data-label);color:#74869a;font-size:12px;font-weight:700;text-align:left}
          .irm-list tbody td:last-child{padding-top:8px;border-top:1px solid #edf1f5;text-align:right}
          .irm-list tbody td:last-child:before{content:none}
          .irm-list tbody td.irm-empty{display:block!important;height:auto!important;padding:28px 12px!important;text-align:center}
          .irm-actions{justify-content:flex-end}
        }
        .irm-form-page{font-family:"DM Sans","Segoe UI",Arial,sans-serif;color:#244e6c}
        .irm-form-page-header h1{font-family:inherit}
        .irm-form-page-eyebrow{color:#315f80}
        .irm-form-page .irm-form-card{border-color:#b5c8d6;border-radius:4px;box-shadow:none}
        .irm-form-page .ir-form{background:#f2f7fa}
        .irm-form-page .irm-form-section{border-color:#b5c8d6;border-radius:4px;background:#fff}
        .irm-form-page .irm-form-section-head h2{color:#244e6c;font-family:inherit;font-size:14px}
        .irm-form-page .irm-form-section-head p,.irm-form-page .irm-form-page-description{font-family:inherit}
        .irm-form-page .ir-field{color:#31566f;font-family:inherit;font-size:12px;font-weight:600}
        .irm-form-page .ir-field input,.irm-form-page .ir-field select{height:40px;border-color:#b5c8d6;border-radius:4px;background:#f7fbff;color:#244e6c;font-family:inherit;font-size:12px}
        .irm-form-page .ir-field input:focus,.irm-form-page .ir-field select:focus,.irm-form-page .ir-cell input:focus{border-color:#315f80;box-shadow:0 0 0 3px rgba(49,95,128,.12);outline:none}
        .irm-form-page .ir-field input[readonly]{background:#edf3f7;color:#526b7a}
        .irm-form-page .irm-product-search{height:40px;flex-basis:40px;border-color:#b5c8d6;border-radius:4px;background:#f7fbff;color:#315f80}
        .irm-form-page .ir-table-wrap{border-color:#b5c8d6;border-radius:4px}
        .irm-form-page .ir-table th{background:#eaf4f8;color:#31566f;font-family:inherit}
        .irm-form-page .ir-table td{background:#fff;color:#244e6c;font-family:inherit}
        .irm-form-page .ir-cell input{height:38px;border-color:#b5c8d6;border-radius:4px;background:#f7fbff;color:#244e6c;font-family:inherit;font-size:12px}
        .irm-form-page .ir-tools .ir-add{border-color:#b5c8d6;border-radius:4px;background:#f7fbff;color:#315f80;font-family:inherit}
        .irm-form-page .ir-actions{min-height:54px;margin-top:12px;padding:8px 12px;border:1px solid #b5c8d6;background:#f2f7fa}
        .irm-form-page .ir-btn{min-height:36px;border-color:#b5c8d6;border-radius:4px;background:#f7fbff;color:#244e6c;font-family:inherit}
        .irm-form-page .ir-btn:hover{background:#eaf4f8}
        .irm-form-page .ir-submit{border-color:#315f80;background:#315f80;color:#fff}
        .irm-form-page .ir-submit:hover{background:#244e6c}
        .irm-form-page .irm-form-back{display:inline-flex;align-items:center;justify-content:center;gap:6px;flex:0 0 auto;width:auto;height:36px;min-height:36px;padding:0 12px;border:1px solid #b5c8d6;border-radius:4px;background:#f7fbff;color:#244e6c;font-family:inherit;font-size:12px;font-weight:600;white-space:nowrap}
        .irm-form-page .irm-form-back:hover{background:#eaf4f8}
        @media(max-width:540px){.irm-form-page-header{align-items:flex-start;flex-direction:column}.irm-form-page .irm-form-back{align-self:flex-start}.irm-form-page .ir-top-fields{grid-template-columns:1fr}.irm-form-page .ir-table{min-width:700px}.irm-results-footer{font-size:12px}}
      `}</style>
      {dialog?.type !== 'form' && <main className="irm-wrap">
        <div className="irm-heading">
          <div>
            <h1 style={{ margin: 0, color: '#23474C', font: '700 23px Manrope' }}>
              Interest Rate Master
            </h1>
            <p className="irm-page-description">Set effective-dated interest tiers by product, amount and tenure.</p>
          </div>
        </div>
        <div className="irm-toolbar">
          <div className="irm-search-group">
            <label className="irm-search-label" htmlFor="irm-search">Search interest rates</label>
            <div className="irm-search"><Search size={15} aria-hidden="true" /><input id="irm-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Product code, name or effective date" /></div>
          </div>
          <button className="irm-create" type="button" onClick={openCreate}><Plus size={16} /> Create interest rate master</button>
        </div>
        {message && !dialog && <div className={`irm-message ${message.type}`} role={message.type === 'error' ? 'alert' : 'status'}>{message.text}</div>}
        <section className="irm-directory" aria-labelledby="irm-directory-title">
          <h2 className="sr-only" id="irm-directory-title">Interest rate masters</h2>
          <div className="irm-results-meta"><strong>{loadingMasters ? 'Loading interest rates…' : `${filteredMasters.length} masters shown / ${masters.length} total`}</strong><span>Search covers product code, product name and effective date.</span></div>
          <div className="irm-list-wrap">
            <table className="irm-list">
              <thead><tr><th scope="col">Sr. No.</th><th scope="col">Product code</th><th scope="col">Product name</th><th scope="col">Effective date</th><th scope="col">Rate type</th><th scope="col">Rate tiers</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
              <tbody>
                {loadingMasters && <tr><td className="irm-empty" colSpan="8">Loading interest rate masters...</td></tr>}
                {!loadingMasters && filteredMasters.map((master, index) => (
                  <tr key={master.id}>
                    <td data-label="Sr. No.">{index + 1}</td>
                    <td className="irm-code" data-label="Product code">{master.productCode}</td>
                    <td data-label="Product name">{master.productName}</td>
                    <td data-label="Effective date">{master.effectiveDate}</td>
                    <td data-label="Rate type">{RATE_TYPE_LABELS[master.rateType] || '—'}</td>
                    <td data-label="Rate tiers">{master.bands.length} {master.bands.length === 1 ? 'tier' : 'tiers'}</td>
                    <td data-label="Status"><span className={`irm-status ${getStatus(master).tone}`}>{getStatus(master).label}</span></td>
                    <td data-label="Actions"><div className="irm-actions">
                      {master.status === 'PENDING' && canReview
                        ? <button className="irm-icon review" type="button" onClick={() => openView(master)} data-no-confirm="" aria-label={`Approve or reject ${master.productName}`} title="Approve or reject" disabled={saving}><ClipboardCheck size={16} /></button>
                        : <button className="irm-icon" type="button" onClick={() => openView(master)} aria-label={`View ${master.productName}`} title="View" disabled={saving}><Eye size={16} /></button>}
                      <button className={`irm-icon${master.editable === false ? ' locked' : ''}`} type="button" onClick={() => openEdit(master)} aria-label={`Edit ${master.productName}`} title={master.editable === false ? 'Already in effect: cannot be edited' : 'Edit'} disabled={saving}><Pencil size={16} /></button>
                      <button className={`irm-icon danger${master.editable === false ? ' locked' : ''}`} type="button" onClick={() => openDelete(master)} data-no-confirm="" aria-label={`Delete ${master.productName}`} title={master.editable === false ? 'Already in effect: cannot be deleted' : 'Delete'} disabled={saving}><Trash2 size={16} /></button>
                    </div></td>
                  </tr>
                ))}
                {!loadingMasters && filteredMasters.length === 0 && <tr><td className="irm-empty" colSpan="8"><strong>{search ? 'No matching interest rate masters' : 'No interest rate masters yet'}</strong><span>{search ? 'Try another product code, name or effective date.' : 'Create a master to manage product rates and tenure tiers.'}</span></td></tr>}
              </tbody>
            </table>
          </div>
          <div className="irm-results-footer">Showing {filteredMasters.length} {filteredMasters.length === 1 ? 'master' : 'masters'}</div>
        </section>
      </main>}

      {dialog?.type === 'form' && (
        <main className="irm-form-page" aria-labelledby="irm-form-page-title">
          <header className="irm-form-page-header">
            <div>
              <p className="irm-form-page-eyebrow">Interest rate setup</p>
              <h1 id="irm-form-page-title">{dialog.master ? 'Edit interest rate master' : 'Create interest rate master'}</h1>
              <p className="irm-form-page-description">Choose a product, select an interest type, set the effective date, and define its rate tiers. Required fields are marked with an asterisk.</p>
            </div>
            <button className="ir-btn irm-form-back" type="button" onClick={reset} disabled={saving} aria-label="Back to interest rate masters" title="Back to interest rate masters"><ChevronLeft size={14} /> Back to interest rate masters</button>
          </header>
          <section className="irm-form-card">
            {message?.type === 'error' && <div className="irm-message error" role="alert">{message.text}</div>}
            <form className="ir-form irm-form" onSubmit={submit} noValidate>
              <section className="irm-form-section" aria-labelledby="irm-product-heading">
                <div className="irm-form-section-head"><span className="irm-form-section-number">01</span><div><h2 id="irm-product-heading">Product and effective date</h2><p>Choose the product and when these rates take effect.</p></div></div>
                <div className="ir-top-fields">
                <div className="ir-field">
                  <label htmlFor="ir-productCode">Product Code <span className="ir-required" aria-hidden="true">*</span></label>
                  <div className="irm-product-control">
                    <input id="ir-productCode" value={form.productCode} placeholder="Search and select a product" readOnly aria-readonly="true" aria-haspopup="dialog" aria-required="true" aria-invalid={Boolean(errors.productCode)} aria-describedby={errors.productCode ? 'ir-productCode-error' : undefined} onClick={() => { setProductSearch(''); setProductPickerOpen(true); }} />
                    <button className="irm-product-search" type="button" aria-label="Search products" title="Search products" onClick={() => { setProductSearch(''); setProductPickerOpen(true); }}>
                      <Search size={17} />
                    </button>
                  </div>
                  {errors.productCode && <small className="ir-error" id="ir-productCode-error">{errors.productCode}</small>}
                </div>
                <label className="ir-field" htmlFor="ir-productName">
                  <span>Product Name <span className="ir-required" aria-hidden="true">*</span></span>
                  <input id="ir-productName" value={form.productName} readOnly aria-readonly="true" aria-required="true" aria-invalid={Boolean(errors.productName)} aria-describedby={errors.productName ? 'ir-productName-error' : undefined} />
                  {errors.productName && <small className="ir-error" id="ir-productName-error">{errors.productName}</small>}
                </label>
                <label className="ir-field" htmlFor="ir-effectiveDate">
                  <span>Effective Date <span className="ir-required" aria-hidden="true">*</span></span>
                  <input id="ir-effectiveDate" value={form.effectiveDate} onChange={(event) => updateHeader('effectiveDate', event.target.value)} type="date" min={getToday()} aria-required="true" aria-invalid={Boolean(errors.effectiveDate)} aria-describedby={errors.effectiveDate ? 'ir-effectiveDate-error' : undefined} />
                  {errors.effectiveDate && <small className="ir-error" id="ir-effectiveDate-error">{errors.effectiveDate}</small>}
                </label>
                <label className="ir-field" htmlFor="ir-rateType">
                  <span>Interest Type <span className="ir-required" aria-hidden="true">*</span></span>
                  <select
                    id="ir-rateType"
                    value={form.rateType}
                    onChange={(event) => updateHeader('rateType', event.target.value)}
                    required
                    aria-required="true"
                    aria-invalid={Boolean(errors.rateType)}
                    aria-describedby={errors.rateType ? 'ir-rateType-error' : undefined}
                  >
                    <option value="">Select Fixed or Floating</option>
                    <option value="FIXED">Fixed</option>
                    <option value="FLOATING">Floating</option>
                  </select>
                  {errors.rateType && <small className="ir-error" id="ir-rateType-error">{errors.rateType}</small>}
                </label>
                </div>
              </section>
              <section className="irm-form-section" aria-labelledby="irm-tiers-heading">
                <div className="irm-form-section-head"><span className="irm-form-section-number">02</span><div><h2 id="irm-tiers-heading">Interest rate tiers</h2><p>Set the rates for each amount and tenure limit. A loan uses the smallest tier that covers both its amount and its tenure.</p></div></div>
                <div className="ir-table-wrap">
                <table className="ir-table">
                  <thead><tr><th>Sr.</th><th>Up to Amount (₹) <span className="ir-required" aria-hidden="true">*</span></th><th>Up to Months <span className="ir-required" aria-hidden="true">*</span></th><th>Normal Int. % <span className="ir-required" aria-hidden="true">*</span></th><th>Penal Rate %</th><th>Adhoc Rate %</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
                  <tbody>
                    {form.bands.map((band, index) => (
                      <tr key={band.id}>
                        <td>{index + 1}</td>
                        {[
                          ['upToAmount', 'Amount upper limit in rupees'], ['upToMonths', 'Tenure upper limit in months'], ['normalInterest', 'Normal interest rate'], ['penalRate', 'Penal rate'], ['adhocRate', 'Adhoc rate']
                        ].map(([field, label]) => {
                          const errorKey = `band-${band.id}-${field}`;
                          const isAmountOrMonths = ['upToAmount', 'upToMonths'].includes(field);
                          return (
                            <td className="ir-cell" key={field}>
                              <input id={`ir-${errorKey}`} aria-label={`${label}, tier ${index + 1}`} type="number" min={field === 'upToAmount' ? '0.01' : field === 'upToMonths' ? '1' : '0'} max={field === 'upToMonths' ? '480' : !isAmountOrMonths ? '100' : undefined} step={field === 'upToMonths' ? '1' : '0.01'} inputMode={field === 'upToMonths' ? 'numeric' : 'decimal'} value={band[field]} onChange={(event) => updateBand(band.id, field, event.target.value)} aria-invalid={Boolean(errors[errorKey])} aria-describedby={errors[errorKey] ? `ir-${errorKey}-error` : undefined} />
                              {errors[errorKey] && <small className="ir-error" id={`ir-${errorKey}-error`}>{errors[errorKey]}</small>}
                            </td>
                          );
                        })}
                        <td>
                          <button
                            className="ir-remove"
                            type="button"
                            onClick={() => removeBand(band.id)}
                            disabled={form.bands.length === 1}
                            aria-label={`Remove rate tier ${index + 1}`}
                            title={form.bands.length === 1 ? 'At least one tier is required' : 'Remove rate tier'}
                          >
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
                {errors.bands && <p className="ir-error" role="alert">{errors.bands}</p>}
                <div className="ir-tools">
                  <button className="ir-add" type="button" onClick={addBand}><Plus size={14} /> Add rate tier</button>
                </div>
              </section>
              <div className="ir-actions"><button className="ir-btn" type="button" onClick={reset} disabled={saving}>Cancel</button><button className="ir-btn ir-submit" type="submit" disabled={saving}>{saving ? <LoaderCircle className="ir-spin" size={15} /> : <Save size={15} />}{saving ? 'Saving...' : dialog.master ? 'Update master' : 'Create master'}</button></div>
            </form>
          </section>
        </main>
      )}

      {dialog?.type === 'view' && (
        <div className="irm-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
          <section className="irm-dialog" role="dialog" aria-modal="true" aria-labelledby="irm-view-title">
            <header className="irm-dialog-head"><div><h2 id="irm-view-title">{dialog.master.productName}</h2><p>{dialog.master.productCode} · Effective {dialog.master.effectiveDate}</p></div><button className="irm-close" type="button" onClick={() => setDialog(null)} aria-label="Close details"><X size={18} /></button></header>
            <div className="irm-tier-view">
              <dl className="irm-facts">
                <div><dt>Status</dt><dd><span className={`irm-status ${getStatus(dialog.master).tone}`}>{getStatus(dialog.master).label}</span></dd></div>
                <div><dt>Interest type</dt><dd>{RATE_TYPE_LABELS[dialog.master.rateType] || 'Not recorded'}</dd></div>
                {dialog.master.status === 'REJECTED' && dialog.master.rejectionReason && <div><dt>Reason for rejection</dt><dd>{dialog.master.rejectionReason}</dd></div>}
              </dl>
              <h3>Rate tiers</h3><table className="irm-tier-table"><thead><tr><th>Sr.</th><th>Up to amount</th><th>Up to months</th><th>Normal interest</th><th>Penal rate</th><th>Adhoc rate</th></tr></thead><tbody>{dialog.master.bands.map((band, index) => <tr key={band.id}><td>{index + 1}</td><td>{formatUpperAmount(band.upToAmount)}</td><td>{band.upToMonths}</td><td>{band.normalInterest}%</td><td>{band.penalRate !== '' && band.penalRate != null ? `${band.penalRate}%` : '—'}</td><td>{band.adhocRate !== '' && band.adhocRate != null ? `${band.adhocRate}%` : '—'}</td></tr>)}</tbody></table>
              {ownSheet && <p className="irm-review-note">You created or last edited this rate sheet, so someone else has to approve or reject it.</p>}
              {datePassed && !ownSheet && <p className="irm-review-note">The effective date has passed, so this rate sheet can&apos;t be approved. Edit it with today&apos;s date or later, or reject it.</p>}
              {reviewing && !ownSheet && rejecting && <label className="irm-reject" htmlFor="irm-reject-reason"><span>Reason for rejection <span className="ir-required" aria-hidden="true">*</span></span><textarea id="irm-reject-reason" value={rejectReason} maxLength={255} onChange={(event) => { setRejectReason(event.target.value); setReviewError(''); }} aria-required="true" autoFocus /></label>}
              {reviewError && <p className="irm-review-error" role="alert">{reviewError}</p>}
            </div>
            <footer className="irm-dialog-footer">
              {reviewing && !ownSheet && rejecting ? <>
                <button className="ir-btn" type="button" onClick={() => { setRejecting(false); setReviewError(''); }} disabled={saving}>Back</button>
                <button className="ir-btn ir-submit" type="button" onClick={() => review(dialog.master, 'reject')} data-confirm="single" disabled={saving}>Reject rate sheet</button>
              </> : <>
                <button className="ir-btn" type="button" onClick={() => setDialog(null)}>Close</button>
                {reviewing && !ownSheet && <button className="ir-btn" type="button" onClick={() => setRejecting(true)} data-no-confirm="" disabled={saving}><X size={15} /> Reject</button>}
                {reviewing && !ownSheet && <button className="ir-btn ir-submit" type="button" onClick={() => review(dialog.master, 'approve')} data-confirm="single" disabled={saving || datePassed}><Check size={15} /> Approve rate sheet</button>}
              </>}
            </footer>
          </section>
        </div>
      )}
      {productPickerOpen && dialog?.type === 'form' && (
        <div className="irm-overlay irm-picker-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setProductPickerOpen(false); }}>
          <section className="irm-dialog irm-picker" role="dialog" aria-modal="true" aria-labelledby="irm-picker-title" onKeyDown={(event) => { if (event.key === 'Escape') setProductPickerOpen(false); }}>
            <header className="irm-dialog-head">
              <div><h2 id="irm-picker-title">Select a product</h2><p>Search the product catalog by product code or product name.</p></div>
              <button className="irm-close" type="button" onClick={() => setProductPickerOpen(false)} aria-label="Close product search"><X size={18} /></button>
            </header>
            <div className="irm-picker-content">
              <label className="irm-picker-search" htmlFor="irm-product-search">
                <Search size={17} aria-hidden="true" />
                <input id="irm-product-search" type="search" value={productSearch} onChange={(event) => setProductSearch(event.target.value)} placeholder="Search by code or product name" autoComplete="off" autoFocus />
              </label>
              <div className="irm-picker-results">
                <table className="irm-picker-table">
                  <thead><tr><th scope="col">Product code</th><th scope="col">Product name</th><th scope="col">Effective date(s)</th><th scope="col"><span className="sr-only">Action</span></th></tr></thead>
                  <tbody>
                    {productsLoading
                      ? <tr><td className="irm-picker-empty" colSpan="4">Loading products...</td></tr>
                      : filteredProducts.map((product) => (
                        <tr key={String(product.id)}>
                          <td className="irm-picker-code">{product.code}</td>
                          <td>{product.name}</td>
                          <td>{product.effectiveDates.length ? product.effectiveDates.join(' · ') : 'No saved rates'}</td>
                          <td><button className="irm-picker-select" type="button" onClick={() => selectProduct(product)}>Select</button></td>
                        </tr>
                      ))}
                    {!productsLoading && filteredProducts.length === 0 && (
                      products.length
                        ? <tr><td className="irm-picker-empty" colSpan="4">No products match your search.</td></tr>
                        : <tr><td className="irm-picker-empty" colSpan="4">No products are available yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      )}
      {dialog?.type === 'delete' && (
        <div className="irm-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
          <section className="irm-dialog narrow" role="dialog" aria-modal="true" aria-labelledby="irm-delete-title">
            <header className="irm-dialog-head"><div><h2 id="irm-delete-title">Delete interest rate master?</h2><p>{dialog.master.productCode} · {dialog.master.productName}</p></div><button className="irm-close" type="button" onClick={() => setDialog(null)} aria-label="Close delete confirmation"><X size={18} /></button></header>
            <div className="irm-tier-view"><p style={{ margin: 0 }}>This permanently deletes this rate sheet and its tiers.</p></div>
            <footer className="irm-dialog-footer"><button className="ir-btn" type="button" onClick={() => setDialog(null)}>Cancel</button><button className="ir-btn ir-submit" type="button" onClick={() => deleteMaster(dialog.master)} data-confirm="single">Delete</button></footer>
          </section>
        </div>
      )}
    </AppShell>
  );
}