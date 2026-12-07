import { Building2, Check, CheckCircle2, Copy, Eye, EyeOff, FileBarChart, Loader2, Mail, MessageCircle, Share2, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { REPORT_CATEGORIES } from '../../../../features/reports/reportCatalog';
import api, { authStore } from '../../../../services/api';
import {
  absoluteShareUrl,
  DataPreparationStatus,
  ErrorNotice,
  formatDate,
  inputClass,
  labelClass,
  primaryButton,
  secondaryButton,
  Spinner,
  usePreparedLink,
} from './shareUi';

const VALIDITY_PRESETS = [7, 15, 30, 60, 90, 180, 365];

/** Last options per signed-in user (this tab only): the form opens at once and is refreshed in the background. */
const optionsCache = { userId: null, value: null, at: 0 };
const OPTIONS_CACHE_MS = 10 * 60_000;
const currentUserId = () => {
  try {
    return authStore.getUser()?.id || null;
  } catch {
    return null;
  }
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Create a sharing link: recipient, validity and protection, then the reports to share. Every report the creator may
 * share is offered and selected by default; firms and reports come from GET /api/accountant-access/options (the
 * creator's hierarchy and permissions) and the Reports module's own catalog.
 */
export default function CreateShareLink({ onDone, onCancel }) {
  const [options, setOptions] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState({
    recipientName: '', caFirmName: '', recipientEmail: '', recipientPhone: '', description: '',
    validityDays: 30, maxViews: '', usePasscode: false, passcode: '', watermarkText: '',
  });
  const [showPasscode, setShowPasscode] = useState(false);
  const [firmIds, setFirmIds] = useState(new Set());
  const [reportIds, setReportIds] = useState(new Set());
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState(null);

  const applyOptions = (res) => {
    setOptions(res);
    const shareable = (res.firms || []).filter((f) => (f.categories || []).length > 0);
    setFirmIds(new Set(shareable.map((f) => f.id)));
    const cats = new Set(res.categories || []);
    setReportIds(new Set(REPORT_CATEGORIES.filter((c) => cats.has(c.key)).flatMap((c) => c.reports.map((r) => r.id))));
  };

  const load = async () => {
    setLoadError('');
    const userId = currentUserId();
    const cached = userId && optionsCache.userId === userId && Date.now() - optionsCache.at < OPTIONS_CACHE_MS
      ? optionsCache.value : null;
    if (cached) applyOptions(cached); // show the form now; the request below only updates what changed
    try {
      const res = await api.accountantAccess.options();
      if (userId) Object.assign(optionsCache, { userId, value: res, at: Date.now() });
      if (!cached || JSON.stringify(cached) !== JSON.stringify(res)) applyOptions(res);
    } catch (e) {
      if (!cached) setLoadError(e.message || 'Could not load what you can share.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const shareableFirms = useMemo(() => (options?.firms || []).filter((f) => (f.categories || []).length > 0), [options]);
  const blockedFirms = useMemo(() => (options?.firms || []).filter((f) => (f.categories || []).length === 0), [options]);

  /** Categories available in at least one selected firm, with the catalog's reports. */
  const categories = useMemo(() => {
    const available = new Set();
    shareableFirms.filter((f) => firmIds.has(f.id)).forEach((f) => f.categories.forEach((c) => available.add(c)));
    return REPORT_CATEGORIES.filter((c) => available.has(c.key)).map((c) => ({
      ...c,
      firmCount: shareableFirms.filter((f) => firmIds.has(f.id) && f.categories.includes(c.key)).length,
    }));
  }, [shareableFirms, firmIds]);

  const selectedReports = useMemo(
    () => categories.flatMap((c) => c.reports.filter((r) => reportIds.has(r.id)).map((r) => ({ categoryKey: c.key, reportKey: r.id }))),
    [categories, reportIds]
  );
  const totalReports = categories.reduce((n, c) => n + c.reports.length, 0);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const toggle = (setter, id) => setter((cur) => {
    const next = new Set(cur);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const setCategory = (category, on) => setReportIds((cur) => {
    const next = new Set(cur);
    category.reports.forEach((r) => (on ? next.add(r.id) : next.delete(r.id)));
    return next;
  });

  const validate = () => {
    const e = {};
    if (!form.recipientName.trim()) e.recipientName = 'Enter the CA or accountant’s name.';
    if (!EMAIL_RE.test(form.recipientEmail.trim())) e.recipientEmail = 'Enter a valid email address.';
    if (form.recipientPhone && !/^[0-9+()\-\s]{6,30}$/.test(form.recipientPhone.trim())) e.recipientPhone = 'Enter a valid contact number.';
    const days = Number(form.validityDays);
    if (!Number.isInteger(days) || days < 1 || days > (options?.maxLinkDays || 365)) e.validityDays = `Choose between 1 and ${options?.maxLinkDays || 365} days.`;
    if (form.maxViews !== '' && (!Number.isInteger(Number(form.maxViews)) || Number(form.maxViews) < 1)) e.maxViews = 'Enter a whole number of views, or leave it empty for no limit.';
    if (form.usePasscode && (form.passcode.length < 6 || form.passcode.length > 64)) e.passcode = 'Use 6 to 64 characters.';
    if (firmIds.size === 0) e.firms = 'Select at least one firm.';
    if (selectedReports.length === 0) e.reports = 'Select at least one report.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    setSubmitError('');
    if (!validate()) return;
    setSubmitting(true);
    try {
      const res = await api.accountantAccess.createLink({
        recipientName: form.recipientName.trim(),
        caFirmName: form.caFirmName.trim() || null,
        recipientEmail: form.recipientEmail.trim(),
        recipientPhone: form.recipientPhone.trim() || null,
        description: form.description.trim() || null,
        validityDays: Number(form.validityDays),
        maxViews: form.maxViews === '' ? null : Number(form.maxViews),
        passcode: form.usePasscode ? form.passcode : null,
        watermarkText: form.watermarkText.trim() || null,
        firmIds: Array.from(firmIds),
        reports: selectedReports,
      });
      setCreated({ ...res, url: absoluteShareUrl(res.url), passcodeSet: form.usePasscode });
    } catch (e) {
      setSubmitError(e.message || 'The link could not be created.');
    } finally {
      setSubmitting(false);
    }
  };

  if (created) return <CreatedLinkPanel created={created} onDone={() => onDone(created.link?.summary?.id)} />;
  if (loadError) return <ErrorNotice message={loadError} onRetry={load} />;
  if (!options) return <Spinner label="Loading the reports you can share…" />;

  if (shareableFirms.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600 space-y-3">
        <p className="font-semibold text-slate-800">There are no reports you can share yet.</p>
        <p>Sharing follows your access to Reports. Ask your administrator to give you report access in at least one firm.</p>
        <button type="button" onClick={onCancel} className={secondaryButton}>Back</button>
      </div>
    );
  }

  const errorText = (key) => errors[key] && <p id={`share-${key}-error`} className="mt-1 text-xs text-red-600">{errors[key]}</p>;
  const described = (key) => (errors[key] ? { 'aria-invalid': true, 'aria-describedby': `share-${key}-error` } : {});

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <h2 className="text-sm font-bold text-slate-900">Recipient</h2>
        <p className="text-xs text-slate-500 mb-4">Who will receive the read-only reports.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="share-recipientName" className={labelClass}>CA / Accountant name *</label>
            <input id="share-recipientName" className={inputClass} value={form.recipientName} onChange={set('recipientName')} maxLength={150} {...described('recipientName')} />
            {errorText('recipientName')}
          </div>
          <div>
            <label htmlFor="share-caFirmName" className={labelClass}>CA firm name</label>
            <input id="share-caFirmName" className={inputClass} value={form.caFirmName} onChange={set('caFirmName')} maxLength={200} />
          </div>
          <div>
            <label htmlFor="share-recipientEmail" className={labelClass}>Email address *</label>
            <input id="share-recipientEmail" type="email" className={inputClass} value={form.recipientEmail} onChange={set('recipientEmail')} maxLength={254} {...described('recipientEmail')} />
            {errorText('recipientEmail')}
          </div>
          <div>
            <label htmlFor="share-recipientPhone" className={labelClass}>Contact number</label>
            <input id="share-recipientPhone" type="tel" className={inputClass} value={form.recipientPhone} onChange={set('recipientPhone')} maxLength={30} {...described('recipientPhone')} />
            {errorText('recipientPhone')}
          </div>
          <div className="md:col-span-2">
            <label htmlFor="share-description" className={labelClass}>Sharing description</label>
            <textarea id="share-description" rows={2} className={`${inputClass} h-auto py-2`} value={form.description} onChange={set('description')} maxLength={1000} placeholder="For example: FY 2025-26 audit" />
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <h2 className="text-sm font-bold text-slate-900">Access and protection</h2>
        <p className="text-xs text-slate-500 mb-4">The link stops working at the end of the validity period, when it reaches its view limit, or when it is revoked.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="share-validityDays" className={labelClass}>Validity period *</label>
            <select id="share-validityDays" className={inputClass} value={form.validityDays} onChange={set('validityDays')} {...described('validityDays')}>
              {VALIDITY_PRESETS.filter((d) => d <= (options.maxLinkDays || 365)).map((d) => (
                <option key={d} value={d}>{d} days (until {formatDate(Date.now() + d * 86_400_000)})</option>
              ))}
            </select>
            {errorText('validityDays')}
          </div>
          <div>
            <label htmlFor="share-maxViews" className={labelClass}>Maximum views</label>
            <input id="share-maxViews" type="number" min={1} inputMode="numeric" className={inputClass} value={form.maxViews} onChange={set('maxViews')} placeholder="No limit" {...described('maxViews')} />
            {errorText('maxViews')}
          </div>
          <div>
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer">
              <input type="checkbox" className="h-4 w-4 accent-[#753c8d]" checked={form.usePasscode} onChange={set('usePasscode')} />
              Protect with a passcode
            </label>
            {form.usePasscode && (
              <div className="mt-2">
                <label htmlFor="share-passcode" className="sr-only">Passcode</label>
                <div className="relative">
                  <input id="share-passcode" type={showPasscode ? 'text' : 'password'} autoComplete="new-password" className={`${inputClass} pr-10`} value={form.passcode} onChange={set('passcode')} maxLength={64} {...described('passcode')} />
                  <button type="button" onClick={() => setShowPasscode((s) => !s)} aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 cursor-pointer">
                    {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errorText('passcode')}
                <p className="mt-1 text-[11px] text-slate-500">Send the passcode separately from the link (for example by phone).</p>
              </div>
            )}
          </div>
          <div>
            <label htmlFor="share-watermark" className={labelClass}>Watermark</label>
            <input id="share-watermark" className={inputClass} value={form.watermarkText} onChange={set('watermarkText')} maxLength={120}
              placeholder={form.recipientName ? `Shared with ${form.recipientName.trim()}` : 'Shown across every report page'} />
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Data coverage</h2>
          <p className="text-xs text-slate-500">{options.dataScopeLabel}.{options.adminCount + options.userCount > 0 ? ` Includes ${[
            options.adminCount ? `${options.adminCount} Admin${options.adminCount === 1 ? '' : 's'}` : null,
            options.userCount ? `${options.userCount} User${options.userCount === 1 ? '' : 's'}` : null,
          ].filter(Boolean).join(' and ')} in your hierarchy.` : ''}</p>
        </div>
        <fieldset>
          <legend className={labelClass}>Firms ({firmIds.size} of {shareableFirms.length} selected)</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
            {shareableFirms.map((f) => (
              <label key={f.id} className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 cursor-pointer ${firmIds.has(f.id) ? 'border-theme-purple/40 bg-theme-purple-subtle/50' : 'border-slate-200'}`}>
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#753c8d]" checked={firmIds.has(f.id)} onChange={() => toggle(setFirmIds, f.id)} />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800"><Building2 className="h-3.5 w-3.5 text-slate-400" /><span className="truncate">{f.name}</span></span>
                  <span className="block text-[11px] text-slate-500 truncate">
                    {[f.organizationName, f.organizationAdmin ? `Admin: ${f.organizationAdmin}` : null, f.gstin].filter(Boolean).join(' · ') || '—'}
                  </span>
                </span>
              </label>
            ))}
          </div>
          {errorText('firms')}
          {blockedFirms.length > 0 && (
            <p className="mt-2 text-[11px] text-slate-500">Not shareable (no report access): {blockedFirms.map((f) => f.name).join(', ')}.</p>
          )}
        </fieldset>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Reports to share</h2>
            <p className="text-xs text-slate-500">{selectedReports.length} of {totalReports} reports selected in {categories.length} categor{categories.length === 1 ? 'y' : 'ies'}.</p>
          </div>
          <div className="flex gap-2">
            <button type="button" className={secondaryButton} onClick={() => setReportIds(new Set(categories.flatMap((c) => c.reports.map((r) => r.id))))}>Select all</button>
            <button type="button" className={secondaryButton} onClick={() => setReportIds(new Set())}>Select none</button>
          </div>
        </div>
        {errorText('reports')}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {categories.map((c) => {
            const chosen = c.reports.filter((r) => reportIds.has(r.id)).length;
            const Icon = c.icon || FileBarChart;
            return (
              <fieldset key={c.key} className="rounded-xl border border-slate-200">
                <legend className="sr-only">{c.label}</legend>
                <label className="flex items-center gap-2.5 px-3 py-2.5 border-b border-slate-100 bg-slate-50/70 rounded-t-xl cursor-pointer">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[#753c8d]"
                    checked={chosen === c.reports.length}
                    ref={(el) => { if (el) el.indeterminate = chosen > 0 && chosen < c.reports.length; }}
                    onChange={(e) => setCategory(c, e.target.checked)}
                  />
                  <Icon className="h-4 w-4 text-theme-purple" />
                  <span className="text-sm font-semibold text-slate-800">{c.label}</span>
                  <span className="ml-auto text-[11px] font-semibold text-slate-500">{chosen}/{c.reports.length}</span>
                </label>
                {c.firmCount < firmIds.size && (
                  <p className="px-3 pt-2 text-[11px] text-amber-700">Available in {c.firmCount} of {firmIds.size} selected firms.</p>
                )}
                <div className="p-2 grid grid-cols-1 sm:grid-cols-2 gap-x-2">
                  {c.reports.map((r) => (
                    <label key={r.id} className="flex items-center gap-2 px-1.5 py-1.5 rounded-md hover:bg-slate-50 text-sm text-slate-700 cursor-pointer">
                      <input type="checkbox" className="h-4 w-4 accent-[#753c8d]" checked={reportIds.has(r.id)} onChange={() => toggle(setReportIds, r.id)} />
                      <span className="truncate" title={r.description}>{r.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          })}
        </div>
      </section>

      <ErrorNotice message={submitError} />
      <div className="flex flex-wrap items-center justify-end gap-2 pb-2">
        <button type="button" className={secondaryButton} onClick={onCancel} disabled={submitting}>Cancel</button>
        <button type="submit" className={primaryButton} disabled={submitting} aria-busy={submitting}>
          {!submitting && <ShieldCheck className="h-4 w-4" />}
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitting ? 'Creating the link…' : `Create link with ${selectedReports.length} report${selectedReports.length === 1 ? '' : 's'}`}
        </button>
      </div>
    </form>
  );
}

export function CreatedLinkPanel({ created, onDone, title = 'Link created' }) {
  const [copied, setCopied] = useState(false);
  const linkId = created.link?.summary?.id;
  const [detail, setDetail] = usePreparedLink(linkId, created.link);
  const [retrying, setRetrying] = useState(false);
  const preparedHere = Boolean(created.link?.dataPreparing);
  const retry = async () => {
    setRetrying(true);
    try {
      setDetail(await api.accountantAccess.refreshLink(linkId));
    } catch (e) {
      setDetail((d) => ({ ...d, snapshot: { ...(d?.snapshot || {}), status: 'FAILED', errorMessage: e.message || d?.snapshot?.errorMessage } }));
    } finally {
      setRetrying(false);
    }
  };
  const url = created.url;
  const recipient = created.link?.summary?.recipientName || '';
  const message = `Hello ${recipient}, here are the read-only reports shared with you on Taxzilla: ${url}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: 'Shared reports', text: message, url });
    } catch {
      // cancelled
    }
  };
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4 max-w-3xl">
      <div className="flex items-start gap-3">
        <span className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0"><CheckCircle2 className="h-5 w-5" /></span>
        <div>
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          <p className="text-sm text-slate-600">Send this link to the recipient. You can copy it again any time from the link’s details.</p>
        </div>
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <label htmlFor="share-created-url" className="sr-only">Link address</label>
        <input id="share-created-url" readOnly value={url} onFocus={(e) => e.target.select()} className={`${inputClass} font-mono text-xs`} />
        <button type="button" onClick={copy} className={primaryButton}>{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? 'Copied' : 'Copy link'}</button>
      </div>
      <div className="flex flex-wrap gap-2">
        {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
          <button type="button" onClick={share} className={secondaryButton}><Share2 className="h-4 w-4" />Share</button>
        )}
        <a className={secondaryButton} href={`mailto:${encodeURIComponent(created.link?.summary?.recipientEmail || '')}?subject=${encodeURIComponent('Shared reports from Taxzilla')}&body=${encodeURIComponent(message)}`}>
          <Mail className="h-4 w-4" />Email
        </a>
        <a className={secondaryButton} href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
          <MessageCircle className="h-4 w-4" />WhatsApp
        </a>
      </div>
      <DataPreparationStatus detail={detail} showReady={preparedHere} onRetry={retry} retrying={retrying} />
      {created.passcodeSet && <p className="text-xs text-amber-700">This link needs the passcode you set. Share it separately, not in the same message.</p>}
      <div className="flex justify-end">
        <button type="button" onClick={onDone} className={secondaryButton}>View link details</button>
      </div>
    </div>
  );
}
