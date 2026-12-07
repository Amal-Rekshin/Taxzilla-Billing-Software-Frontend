import { AlertTriangle, Check, CheckCircle2, Info, RefreshCw, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import api, { resolveApiUrl } from '../../services/api';
import defaultTaxzillaLogo from '../../assets/Taxzilla_logo.jpg';
import { notifyPortalBrandingChanged } from '../../features/branding/portalBranding';
import { usePortalBranding } from '../../features/branding/PortalBrandingContext';
import BrandLogo from './BrandLogo';

const ACCEPT = 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp';
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const ALLOWED_EXT = /\.(png|jpe?g|webp)$/i;
const MAX_BYTES = 2 * 1024 * 1024;

/** Client-side pre-check; the backend validates the actual bytes again. */
export function precheckLogoFile(file) {
  if (!file) return 'Choose an image file.';
  if (!ALLOWED_EXT.test(file.name || '') || (file.type && !ALLOWED_TYPES.has(file.type))) {
    return 'Only PNG, JPG/JPEG or WebP images are accepted.';
  }
  if (file.size > MAX_BYTES) return 'The logo must be 2 MB or smaller.';
  if (file.size === 0) return 'The file is empty.';
  return null;
}

function formatBytes(n) {
  if (!n) return '';
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

const COPY = {
  owner: {
    title: 'Platform Default Portal Logo',
    description:
      'Shown inside the portal of every Super Admin hierarchy that has not uploaded its own logo. It never replaces a Super Admin’s custom logo, and the login page always shows the Taxzilla logo.',
    remove: 'Remove logo',
    removeConfirm: 'Remove the platform default? Hierarchies without their own logo will see the Taxzilla logo.',
    removed: 'Platform default removed. Hierarchies without their own logo show the Taxzilla logo.',
    saved: 'Platform default saved. Hierarchies without a custom logo show it now.',
  },
  superAdmin: {
    title: 'Portal Logo',
    description:
      'Your logo is shown inside the portal for you, your Admins and their Users. Other Super Admins’ hierarchies never see it, and the login page always shows the Taxzilla logo.',
    remove: 'Reset to default',
    removeConfirm: 'Reset to the default logo? Your whole hierarchy will see the default Taxzilla logo again.',
    removed: 'Logo reset. Your hierarchy now sees the default logo.',
    saved: 'Logo saved. Your hierarchy’s portal shows it now.',
  },
};

/**
 * Upload / preview / replace / reset the portal logo.
 * mode="superAdmin": the caller's own hierarchy logo (the backend takes the Super Admin from the session; no id is
 * sent). mode="owner": the platform default for hierarchies without their own logo.
 */
export default function PortalLogoManager({ mode = 'superAdmin' }) {
  const isOwner = mode === 'owner';
  const text = COPY[isOwner ? 'owner' : 'superAdmin'];
  const client = isOwner ? api.branding.owner : api.branding.superAdmin;

  const [view, setView] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [pendingFile, setPendingFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [busy, setBusy] = useState(null); // 'save' | 'remove'
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });
  const inputRef = useRef(null);
  // What this Super Admin's portal shows now (their own resolved logo, loaded with the session's token).
  const portal = usePortalBranding();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setView(await client.get());
    } catch (err) {
      setLoadError(err?.message || 'Could not load the logo settings.');
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => () => previewUrl && URL.revokeObjectURL(previewUrl), [previewUrl]);

  const current = isOwner ? view?.defaultLogo : view?.customLogo;
  const ownerDefault = isOwner ? view?.defaultLogo : view?.ownerDefaultLogo;
  // The platform default is public; a Super Admin's own logo is only served to their signed-in session.
  const effectiveSrc = isOwner
    ? resolveApiUrl(view?.defaultLogo?.url) || defaultTaxzillaLogo
    : portal.logoSrc || defaultTaxzillaLogo;

  let status;
  if (isOwner) {
    status = current ? { label: 'Platform default active', tone: 'green' } : { label: 'Taxzilla logo', tone: 'slate' };
  } else if (current) {
    status = { label: 'Custom logo', tone: 'green' };
  } else if (ownerDefault) {
    status = { label: 'Platform default', tone: 'purple' };
  } else {
    status = { label: 'Default Taxzilla logo', tone: 'slate' };
  }
  const toneClass = {
    green: 'text-[#548021] bg-[#85C041]/15 border-[#85C041]/30',
    purple: 'text-[#753C8D] bg-[#753C8D]/10 border-[#753C8D]/25',
    slate: 'text-slate-600 bg-slate-100 border-slate-200',
  }[status.tone];

  const pickFile = (e) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    if (!file) return;
    const problem = precheckLogoFile(file);
    if (problem) {
      setFeedback({ type: 'error', message: problem });
      return;
    }
    setFeedback({ type: '', message: '' });
    setConfirmRemove(false);
    setPendingFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const cancelPending = () => {
    setPendingFile(null);
    setPreviewUrl(null);
  };

  const afterChange = (nextView, message) => {
    setView(nextView);
    setFeedback({ type: 'success', message });
    // This tab's portal (sidebar, previews) reloads its branding at once; other sessions of the hierarchy pick it
    // up on their next load or when their window regains focus.
    notifyPortalBrandingChanged();
  };

  const save = async () => {
    if (!pendingFile) return;
    setBusy('save');
    setFeedback({ type: '', message: '' });
    try {
      const next = await client.upload(pendingFile);
      cancelPending();
      afterChange(next, text.saved);
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'The logo could not be saved.' });
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy('remove');
    setFeedback({ type: '', message: '' });
    try {
      const next = await client.remove();
      setConfirmRemove(false);
      afterChange(next, text.removed);
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'The logo could not be removed.' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5" data-testid={`portal-logo-manager-${mode}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="max-w-2xl">
          <h2 className="text-base font-bold text-slate-900">{text.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{text.description}</p>
        </div>
        {!loading && !loadError && (
          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${toneClass}`} data-testid="logo-status">
            <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
            {status.label}
          </span>
        )}
      </div>

      {feedback.message && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-semibold ${
            feedback.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {feedback.type === 'error' ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{feedback.message}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-slate-500 py-6">
          <RefreshCw className="w-4 h-4 animate-spin text-[#753C8D]" /> Loading logo settings…
        </div>
      ) : loadError ? (
        <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-800 flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button type="button" onClick={load} className="font-bold underline cursor-pointer">Retry</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          {/* What the login page shows */}
          <div className="space-y-2">
            <div className="font-semibold text-slate-700">{pendingFile ? 'Preview (not saved yet)' : isOwner ? 'Hierarchies without their own logo show' : 'Your portal shows'}</div>
            <div className={`rounded-2xl border p-5 bg-white ${pendingFile ? 'border-[#753C8D]/40 ring-2 ring-[#753C8D]/10' : 'border-slate-200'}`}>
              <BrandLogo
                src={pendingFile ? previewUrl : effectiveSrc}
                alt="Portal logo preview"
                boxClassName="h-10 w-[180px]"
                testId="logo-preview"
              />
              <div className="mt-4 h-2 w-40 rounded bg-slate-100" />
              <div className="mt-2 h-2 w-28 rounded bg-slate-100" />
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-center">
              <BrandLogo
                src={pendingFile ? previewUrl : effectiveSrc}
                alt="Large logo preview"
                boxClassName="h-24 w-full max-w-[360px]"
                align="center"
                testId="logo-preview-large"
              />
            </div>
            {!pendingFile && current && (
              <p className="text-[11px] text-slate-400">
                {current.width} × {current.height}px · {formatBytes(current.sizeBytes)} · {String(current.contentType || '').replace('image/', '').toUpperCase()}
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="space-y-4">
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT}
              onChange={pickFile}
              className="hidden"
              data-testid="logo-file-input"
              aria-label="Choose logo file"
            />

            {pendingFile ? (
              <div className="p-4 rounded-xl border border-[#753C8D]/25 bg-[#753C8D]/5 space-y-3">
                <div className="font-semibold text-slate-800 break-all">{pendingFile.name} · {formatBytes(pendingFile.size)}</div>
                <p className="text-slate-600">Check the preview, then save to apply it{isOwner ? '' : ' to your whole hierarchy'}.</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={save}
                    disabled={busy !== null}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#633377] disabled:bg-slate-300 text-white font-bold cursor-pointer"
                  >
                    {busy === 'save' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    {busy === 'save' ? 'Saving…' : 'Save logo'}
                  </button>
                  <button
                    type="button"
                    onClick={cancelPending}
                    disabled={busy !== null}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" /> Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  disabled={busy !== null}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#633377] disabled:bg-slate-300 text-white font-bold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" /> {current ? 'Replace logo' : 'Upload logo'}
                </button>
                {current && !confirmRemove && (
                  <button
                    type="button"
                    onClick={() => setConfirmRemove(true)}
                    disabled={busy !== null}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 font-semibold cursor-pointer"
                  >
                    {isOwner ? <Trash2 className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
                    {text.remove}
                  </button>
                )}
              </div>
            )}

            {confirmRemove && (
              <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 space-y-3" role="alertdialog" aria-label="Confirm logo removal">
                <p className="text-rose-900 font-semibold">{text.removeConfirm}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={remove}
                    disabled={busy !== null}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 text-white font-bold cursor-pointer"
                  >
                    {busy === 'remove' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                    {isOwner ? 'Remove platform default' : 'Reset to default'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRemove(false)}
                    disabled={busy !== null}
                    className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold cursor-pointer"
                  >
                    Keep logo
                  </button>
                </div>
              </div>
            )}

            <p className="text-[11px] text-slate-500 leading-relaxed">
              PNG, JPG/JPEG or WebP, up to 2 MB. Images are checked, cleaned of metadata and scaled down to fit 1200 × 400px
              with the aspect ratio kept. A wide, transparent PNG looks best.
            </p>

            {!isOwner && (
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 w-28 shrink-0">Default</span>
                  <BrandLogo src={resolveApiUrl(ownerDefault?.url) || defaultTaxzillaLogo} alt="Default logo" boxClassName="h-7 w-[120px]" testId="owner-default-logo" />
                </div>
                <p className="text-[11px] text-slate-500">Used by your hierarchy whenever you have no custom logo (after a reset too).</p>
              </div>
            )}

            {isOwner && view && (
              <div className="p-3.5 rounded-xl border border-purple-100 bg-purple-50/60 flex items-start gap-2 text-purple-950">
                <Info className="w-4 h-4 text-[#753C8D] shrink-0 mt-0.5" />
                <p className="text-slate-600 leading-relaxed">
                  {view.superAdminsWithCustomLogo > 0
                    ? `${view.superAdminsWithCustomLogo} Super Admin hierarch${view.superAdminsWithCustomLogo === 1 ? 'y uses its' : 'ies use their'} own logo and ${view.superAdminsWithCustomLogo === 1 ? 'is' : 'are'} not affected by this default.`
                    : 'No Super Admin has a custom logo yet, so every hierarchy shows this default.'}
                </p>
              </div>
            )}

          </div>
        </div>
      )}
    </section>
  );
}
