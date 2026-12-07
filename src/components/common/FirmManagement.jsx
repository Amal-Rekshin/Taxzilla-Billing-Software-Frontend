import {
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  Edit2,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useIndianStates } from '../../data/indianStates';
import api from '../../services/api';
import {
  GSTIN_MAX_LENGTH,
  extractStateCodeFromGstin,
  formatGstinInput,
  formatPhoneInput,
  getPhoneMaxLength,
  isValidGstin,
  isValidPhone,
} from '../../utils/validationUtils';

/**
 * Self-service Firm Management.
 *
 * Any Admin or User creates firms directly: no approval step and no firm limit. The server assigns
 * the parent Admin and owner from the logged-in account, so the form never sends ownership IDs.
 * Switching is validated by the server before the active firm changes.
 */

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const PREFIX_REGEX = /^[A-Za-z0-9/_-]{1,16}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FY_OPTIONS = [
  { value: '04-01', label: 'April – March' },
  { value: '01-01', label: 'January – December' },
  { value: '07-01', label: 'July – June' },
  { value: '10-01', label: 'October – September' },
];

const EMPTY_FORM = {
  name: '',
  gstin: '',
  pan: '',
  stateCode: '',
  address: '',
  phone: '',
  email: '',
  financialYearStart: '04-01',
  invoicePrefix: 'INV-',
};

/** Strips the machine code the API puts before human messages, e.g. "FIRM_HAS_DATA: ...". */
export function friendlyError(err, fallback = 'Something went wrong. Please try again.') {
  const raw = err?.message || fallback;
  return String(raw).replace(/^[A-Z][A-Z_]+:\s*/, '');
}

export function validateFirmForm(form) {
  const errors = {};
  const name = form.name.trim();
  if (!name) errors.name = 'Firm name is required';
  else if (name.length > 150) errors.name = 'Firm name cannot exceed 150 characters';

  const gstin = formatGstinInput(form.gstin || '');
  if (gstin && !isValidGstin(gstin)) errors.gstin = 'Enter a valid 15-character GSTIN (e.g. 29ABCDE1234F1Z5)';
  if (!form.stateCode && !gstin) errors.stateCode = "Select the firm's state";
  if (gstin && form.stateCode && isValidGstin(gstin) && gstin.slice(0, 2) !== form.stateCode) {
    errors.stateCode = `State must match the GSTIN (${gstin.slice(0, 2)})`;
  }

  const pan = (form.pan || '').trim().toUpperCase();
  if (pan && !PAN_REGEX.test(pan)) errors.pan = 'PAN must look like ABCDE1234F';

  if (form.phone && form.phone.trim() && !isValidPhone(formatPhoneInput(form.phone))) {
    errors.phone = 'Phone must be 10 digits (or +91 followed by 10 digits)';
  }
  if (form.email && form.email.trim() && !EMAIL_REGEX.test(form.email.trim())) {
    errors.email = 'Enter a valid e-mail address';
  }
  if (form.invoicePrefix && !PREFIX_REGEX.test(form.invoicePrefix.trim())) {
    errors.invoicePrefix = 'Up to 16 letters, digits, / _ -';
  }
  return errors;
}

function toPayload(form) {
  const gstin = formatGstinInput(form.gstin || '');
  return {
    name: form.name.trim().replace(/\s+/g, ' '),
    gstin: gstin || '',
    pan: (form.pan || '').trim().toUpperCase(),
    stateCode: form.stateCode || (gstin ? gstin.slice(0, 2) : ''),
    address: form.address.trim(),
    phone: form.phone ? formatPhoneInput(form.phone) : '',
    email: form.email.trim(),
    financialYearStart: form.financialYearStart || '04-01',
    invoicePrefix: (form.invoicePrefix || '').trim(),
  };
}

function FirmFormModal({ firm, onClose, onSaved }) {
  const isEdit = Boolean(firm);
  const { states } = useIndianStates();
  const [form, setForm] = useState(() =>
    firm
      ? {
          name: firm.name || '',
          gstin: firm.gstin ? formatGstinInput(firm.gstin) : '',
          pan: firm.pan || '',
          stateCode: firm.stateCode || '',
          address: firm.address || '',
          phone: firm.phone ? formatPhoneInput(firm.phone) : '',
          email: firm.email || '',
          financialYearStart: firm.financialYearStart || '04-01',
          invoicePrefix: firm.invoicePrefix || 'INV-',
        }
      : { ...EMPTY_FORM }
  );
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const onGstin = (value) => {
    const formatted = formatGstinInput(value);
    const fromGstin = extractStateCodeFromGstin(formatted);
    setForm((prev) => ({
      ...prev,
      gstin: formatted,
      stateCode: fromGstin && isValidGstin(formatted) ? fromGstin : prev.stateCode,
      pan: !prev.pan && isValidGstin(formatted) ? formatted.slice(2, 12) : prev.pan,
    }));
    setErrors((prev) => ({ ...prev, gstin: undefined, stateCode: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const found = validateFirmForm(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    setServerError('');
    try {
      const payload = toPayload(form);
      const saved = isEdit ? await api.firms.update(firm.id, payload) : await api.firms.create(payload);
      onSaved(saved, isEdit);
    } catch (err) {
      setServerError(friendlyError(err, isEdit ? 'Could not save the firm' : 'Could not create the firm'));
    } finally {
      setSaving(false);
    }
  };

  const field = 'w-full px-3 py-2 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#753C8D]/30 focus:border-[#753C8D]';
  const fieldClass = (key) => `${field} ${errors[key] ? 'border-red-400' : 'border-slate-200'}`;
  const label = 'block text-[11px] font-semibold text-slate-700 mb-1';
  const err = (key) => (errors[key] ? <p className="text-[10px] text-red-600 mt-1">{errors[key]}</p> : null);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 backdrop-blur-xs p-4" role="dialog" aria-modal="true" aria-label={isEdit ? 'Edit firm' : 'Create new firm'}>
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-2">
            <Building2 className="w-4.5 h-4.5 text-[#753C8D]" />
            <h3 className="font-bold text-sm text-slate-800">{isEdit ? 'Edit Firm' : 'Create New Firm'}</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/50">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} noValidate className="p-5 space-y-3.5 overflow-y-auto">
          {serverError && (
            <div role="alert" className="p-2.5 text-xs bg-red-50 border border-red-200 text-red-700 rounded-lg font-medium">
              {serverError}
            </div>
          )}

          <div>
            <label className={label} htmlFor="firm-name">
              Firm / Business Name <span className="text-red-500">*</span>
            </label>
            <input id="firm-name" autoFocus maxLength={150} className={fieldClass('name')} placeholder="e.g. Acme Traders" value={form.name} onChange={(e) => set('name', e.target.value)} />
            {err('name')}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={label} htmlFor="firm-gstin">GSTIN</label>
              <input id="firm-gstin" maxLength={GSTIN_MAX_LENGTH} className={`${fieldClass('gstin')} font-mono uppercase`} placeholder="29ABCDE1234F1Z5" value={form.gstin} onChange={(e) => onGstin(e.target.value)} />
              {err('gstin')}
            </div>
            <div>
              <label className={label} htmlFor="firm-pan">PAN</label>
              <input id="firm-pan" maxLength={10} className={`${fieldClass('pan')} font-mono uppercase`} placeholder="ABCDE1234F" value={form.pan} onChange={(e) => set('pan', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
              {err('pan')}
            </div>
          </div>

          <div>
            <label className={label} htmlFor="firm-state">
              State <span className="text-red-500">*</span>
            </label>
            <select id="firm-state" className={fieldClass('stateCode')} value={form.stateCode} onChange={(e) => set('stateCode', e.target.value)}>
              <option value="">Select state</option>
              {(states || []).map((s) => (
                <option key={s.code} value={s.code}>
                  {s.code} - {s.name}
                </option>
              ))}
            </select>
            {err('stateCode')}
          </div>

          <div>
            <label className={label} htmlFor="firm-address">Address</label>
            <textarea id="firm-address" rows={2} maxLength={500} className={`${fieldClass('address')} resize-none`} placeholder="Street, city, PIN" value={form.address} onChange={(e) => set('address', e.target.value)} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={label} htmlFor="firm-phone">Phone</label>
              <input id="firm-phone" maxLength={getPhoneMaxLength(form.phone)} className={fieldClass('phone')} placeholder="98765 43210" value={form.phone} onChange={(e) => set('phone', formatPhoneInput(e.target.value))} />
              {err('phone')}
            </div>
            <div>
              <label className={label} htmlFor="firm-email">E-mail</label>
              <input id="firm-email" type="email" maxLength={150} className={fieldClass('email')} placeholder="accounts@acme.in" value={form.email} onChange={(e) => set('email', e.target.value)} />
              {err('email')}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={label} htmlFor="firm-fy">Financial year</label>
              <select id="firm-fy" className={fieldClass('financialYearStart')} value={form.financialYearStart} onChange={(e) => set('financialYearStart', e.target.value)}>
                {FY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={label} htmlFor="firm-prefix">Invoice prefix</label>
              <input id="firm-prefix" maxLength={16} className={`${fieldClass('invoicePrefix')} font-mono`} placeholder="INV-" value={form.invoicePrefix} onChange={(e) => set('invoicePrefix', e.target.value)} />
              {err('invoicePrefix')}
            </div>
          </div>

          {!isEdit && (
            <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
              The firm is created immediately under your Admin's account, with its own items, parties, invoices, stock, ledgers and settings.
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#753C8D] hover:bg-[#612f75] rounded-lg disabled:opacity-60">
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isEdit ? 'Save changes' : 'Create firm'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ConfirmDialog({ title, body, confirmLabel, danger, busy, onCancel, onConfirm }) {
  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/40 p-4" role="alertdialog" aria-modal="true" aria-label={title}>
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-sm p-5">
        <h3 className="font-bold text-sm text-slate-800">{title}</h3>
        <p className="text-xs text-slate-600 mt-2 leading-relaxed">{body}</p>
        <div className="flex justify-end gap-2 mt-4">
          <button type="button" onClick={onCancel} className="px-3 py-1.5 text-xs font-semibold text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50">
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white rounded-lg disabled:opacity-60 ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-[#753C8D] hover:bg-[#612f75]'}`}
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function FirmManagementPanel({ onSwitched, onChanged, startWithCreate = false, initialFirm = null }) {
  const { activeFirm, switchFirm, refreshMe } = useAuth();
  const { states } = useIndianStates();
  const [firms, setFirms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [editing, setEditing] = useState(initialFirm || (startWithCreate ? 'new' : null));
  const [confirm, setConfirm] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (initialFirm) {
      setEditing(initialFirm);
    }
  }, [initialFirm]);

  const stateName = useCallback(
    (code) => (states || []).find((s) => s.code === code)?.name || code || '—',
    [states]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.firms.list();
      setFirms(Array.isArray(res) ? res : []);
    } catch (err) {
      setLoadError(friendlyError(err, 'Could not load firms'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return firms.filter((f) => {
      if (statusFilter !== 'ALL' && String(f.status).toUpperCase() !== statusFilter) return false;
      if (!q) return true;
      return [f.name, f.gstin, f.pan, f.address, f.email, f.phone, stateName(f.stateCode)]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [firms, query, statusFilter, stateName]);

  const isCurrent = (f) => String(activeFirm?.id || '') === String(f.id);

  const doSwitch = async (f) => {
    setBusyId(f.id);
    setNotice(null);
    try {
      await switchFirm(f);
      setNotice({ type: 'success', text: `Switched to ${f.name}.` });
      refreshMe?.().catch?.(() => {});
      onSwitched?.(f);
    } catch (err) {
      setNotice({ type: 'error', text: friendlyError(err, 'Could not switch firm') });
    } finally {
      setBusyId(null);
    }
  };

  const onSaved = async (saved, isEdit) => {
    setEditing(null);
    await load();
    onChanged?.();
    refreshMe?.().catch?.(() => {});
    setNotice(
      isEdit
        ? { type: 'success', text: `${saved.name} updated.` }
        : { type: 'success', text: `${saved.name} created.`, switchTo: saved }
    );
  };

  const runConfirmed = async () => {
    const { action, firm } = confirm;
    setBusyId(firm.id);
    try {
      if (action === 'deactivate') await api.firms.deactivate(firm.id);
      if (action === 'activate') await api.firms.activate(firm.id);
      if (action === 'delete') await api.firms.remove(firm.id);
      setNotice({
        type: 'success',
        text: action === 'delete' ? `${firm.name} deleted.` : `${firm.name} ${action === 'activate' ? 'activated' : 'deactivated'}.`,
      });
      setConfirm(null);
      await load();
      onChanged?.();
      refreshMe?.().catch?.(() => {});
    } catch (err) {
      setConfirm(null);
      setNotice({ type: 'error', text: friendlyError(err) });
    } finally {
      setBusyId(null);
    }
  };

  const confirmCopy = {
    deactivate: (f) => ({
      title: `Deactivate ${f.name}?`,
      body: 'Nobody can open this firm while it is deactivated. All its records are kept and you can reactivate it at any time.',
      confirmLabel: 'Deactivate',
      danger: true,
    }),
    activate: (f) => ({ title: `Reactivate ${f.name}?`, body: 'The firm becomes available again to everyone who has access to it.', confirmLabel: 'Reactivate' }),
    delete: (f) => ({
      title: `Delete ${f.name}?`,
      body: 'Only firms with no invoices, payments, items, parties or stock can be deleted. Firms with records must be deactivated instead. This cannot be undone.',
      confirmLabel: 'Delete firm',
      danger: true,
    }),
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            aria-label="Search firms"
            className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#753C8D]/30"
            placeholder="Search by name, GSTIN, state or address"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          aria-label="Filter by status"
          className="px-2.5 py-2 text-xs border border-slate-200 rounded-lg"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="ALL">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Deactivated</option>
        </select>
        <button type="button" onClick={load} title="Refresh" aria-label="Refresh firms" className="p-2 text-slate-500 border border-slate-200 rounded-lg hover:bg-slate-50">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
        <button
          type="button"
          onClick={() => setEditing('new')}
          className="flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#753C8D] hover:bg-[#612f75] rounded-lg shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" />
          Create New Firm
        </button>
      </div>

      {notice && (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium border ${
            notice.type === 'error' ? 'bg-red-50 border-red-200 text-red-700' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{notice.text}</span>
          <div className="flex items-center gap-2">
            {notice.switchTo && !isCurrent(notice.switchTo) && (
              <button type="button" onClick={() => doSwitch(notice.switchTo)} className="px-2.5 py-1 text-[11px] font-bold text-white bg-[#753C8D] rounded-md hover:bg-[#612f75]">
                Switch to {notice.switchTo.name}
              </button>
            )}
            <button type="button" aria-label="Dismiss" onClick={() => setNotice(null)} className="text-current opacity-60 hover:opacity-100">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading && firms.length === 0 ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading firms…
          </div>
        ) : loadError ? (
          <div className="py-10 text-center text-xs text-red-600 space-y-2">
            <p>{loadError}</p>
            <button type="button" onClick={load} className="px-3 py-1.5 font-semibold border border-red-200 rounded-lg hover:bg-red-50">Retry</button>
          </div>
        ) : visible.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            {firms.length === 0 ? 'You have no firms yet. Create your first firm to get started.' : 'No firms match your search.'}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visible.map((f) => {
              const active = String(f.status).toUpperCase() === 'ACTIVE';
              const current = isCurrent(f);
              const busy = busyId === f.id;
              return (
                <li key={f.id} className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 ${current ? 'bg-[#753C8D]/5' : ''}`}>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Building2 className="w-4 h-4 text-[#753C8D] shrink-0" />
                      <span className="font-bold text-sm text-slate-800 truncate">{f.name}</span>
                      {current && <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#753C8D] text-white">CURRENT</span>}
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          active ? 'bg-[#85C041]/15 text-[#4a771e] border border-[#85C041]/30' : 'bg-slate-100 text-slate-600 border border-slate-200'
                        }`}
                      >
                        {active ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                        {active ? 'Active' : 'Deactivated'}
                      </span>
                      {f.role && <span className="text-[10px] font-semibold text-slate-500 border border-slate-200 rounded px-1.5 py-0.5">{f.role}</span>}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                      <span className="font-mono">{f.gstin || 'Unregistered'}</span>
                      <span>{stateName(f.stateCode)}</span>
                      {f.createdByName && <span>Created by {f.createdByName}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {active && !current && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => doSwitch(f)}
                        className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#753C8D] border border-[#753C8D]/30 rounded-lg hover:bg-[#753C8D]/10 disabled:opacity-60"
                      >
                        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowRightLeft className="w-3.5 h-3.5" />}
                        Switch
                      </button>
                    )}
                    {f.canManage && (
                      <>
                        <button type="button" title="Edit firm" aria-label={`Edit ${f.name}`} onClick={() => setEditing(f)} className="p-1.5 text-slate-500 hover:text-[#753C8D] hover:bg-[#753C8D]/10 rounded-lg">
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={current}
                          title={current ? 'Switch to another firm first' : active ? 'Deactivate firm' : 'Reactivate firm'}
                          aria-label={`${active ? 'Deactivate' : 'Reactivate'} ${f.name}`}
                          onClick={() => setConfirm({ action: active ? 'deactivate' : 'activate', firm: f })}
                          className={`p-1.5 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed ${active ? 'text-amber-600 hover:bg-amber-50' : 'text-emerald-600 hover:bg-emerald-50'}`}
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={current}
                          title={current ? 'Switch to another firm first' : 'Delete firm (only if it has no records)'}
                          aria-label={`Delete ${f.name}`}
                          onClick={() => setConfirm({ action: 'delete', firm: f })}
                          className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {editing && <FirmFormModal firm={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={onSaved} />}
      {confirm && (
        <ConfirmDialog {...confirmCopy[confirm.action](confirm.firm)} busy={busyId === confirm.firm.id} onCancel={() => setConfirm(null)} onConfirm={runConfirmed} />
      )}
    </div>
  );
}

export default function FirmManagementModal({ isOpen, onClose, startWithCreate = false, initialFirm = null, onChanged }) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-start sm:items-center justify-center bg-black/40 backdrop-blur-xs p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Firm Management">
      <div className="bg-slate-50 rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[94vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 bg-white border-b border-slate-200">
          <div>
            <h2 className="font-bold text-sm text-slate-800">Firm Management</h2>
            <p className="text-[11px] text-slate-500">Create, switch and manage your firms. Each firm keeps its own data.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 overflow-y-auto">
          <FirmManagementPanel
            startWithCreate={startWithCreate}
            initialFirm={initialFirm}
            onSwitched={(f) => {
              onChanged?.(f);
              onClose();
            }}
            onChanged={onChanged}
          />
        </div>
      </div>
    </div>
  );
}
