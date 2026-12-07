import { AlertTriangle, CheckCircle2, Columns2, Copy, KeyRound, Link2, Loader2, Plug, Power, PowerOff, RefreshCw, Save, ShieldCheck, SlidersHorizontal, Square } from 'lucide-react';
import React, { useState } from 'react';
import { gatewayErrorMessage } from '../../utils/razorpayCheckout';

// Shared Razorpay configuration UI (Super Admin, firm and Taxzilla platform pages).
// Secrets are write-only: inputs start empty, are cleared after every save, and are never read back from the API.

const STATUS_STYLES = {
  NOT_CONFIGURED: ['Not Configured', 'bg-slate-100 text-slate-600 border-slate-200'],
  CONFIGURATION_INCOMPLETE: ['Configuration Incomplete', 'bg-amber-50 text-amber-700 border-amber-200'],
  PENDING_VERIFICATION: ['Pending Verification', 'bg-amber-50 text-amber-700 border-amber-200'],
  CONNECTED: ['Connected', 'bg-sky-50 text-sky-700 border-sky-200'],
  ACTIVE: ['Active', 'bg-[#85C041]/15 text-[#4f7a1f] border-[#85C041]/40'],
  DISABLED: ['Disabled', 'bg-slate-100 text-slate-600 border-slate-200'],
  VERIFICATION_FAILED: ['Verification Failed', 'bg-rose-50 text-rose-700 border-rose-200'],
  CREDENTIALS_EXPIRED: ['Credentials Expired', 'bg-rose-50 text-rose-700 border-rose-200'],
  WEBHOOK_NOT_CONFIGURED: ['Webhook Not Configured', 'bg-amber-50 text-amber-700 border-amber-200'],
};

export function GatewayStatusBadge({ status }) {
  const [label, cls] = STATUS_STYLES[status] || [status || 'Unknown', 'bg-slate-100 text-slate-600 border-slate-200'];
  return (
    <span data-testid="gateway-status" className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold ${cls}`}>
      {status === 'ACTIVE' && <CheckCircle2 className="w-3 h-3" />}
      {label}
    </span>
  );
}

function formatTime(t) {
  if (!t) return '—';
  try {
    return new Date(t).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  } catch (_) {
    return String(t);
  }
}

function Fact({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 border-b border-slate-100 last:border-0">
      <span className="text-slate-500">{label}</span>
      <span className="font-semibold text-slate-800 text-right break-all">{children}</span>
    </div>
  );
}

function OneTimeWebhookUrl({ url, onDismiss }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch (_) {
      setCopied(false);
    }
  };
  return (
    <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-2">
      <p className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
        <Link2 className="w-4 h-4" /> Webhook URL (shown only once)
      </p>
      <p className="text-[11px] text-amber-800">
        Paste it in Razorpay Dashboard → Settings → Webhooks with the same webhook secret. Taxzilla stores only a hash of it;
        if you lose it, generate a new URL.
      </p>
      <div className="flex items-stretch gap-2">
        <code className="flex-1 text-[11px] bg-white border border-amber-200 rounded-lg px-2 py-1.5 break-all select-all">{url}</code>
        <button type="button" onClick={copy} className="px-2.5 rounded-lg border border-amber-300 bg-white text-amber-800 text-xs font-bold hover:bg-amber-100 cursor-pointer inline-flex items-center gap-1">
          <Copy className="w-3.5 h-3.5" /> {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <button type="button" onClick={onDismiss} className="text-[11px] font-semibold text-amber-800 underline cursor-pointer">
        I have saved it
      </button>
    </div>
  );
}

function EnvironmentCard({ env, config, readOnly, encryptionReady, actions, onChanged, isActiveEnv }) {
  const [keyId, setKeyId] = useState('');
  const [keySecret, setKeySecret] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [regenerate, setRegenerate] = useState(false);
  const [busy, setBusy] = useState(null); // 'save' | 'test' | 'toggle'
  const [message, setMessage] = useState(null); // { kind: 'ok' | 'error', text }
  const [webhookUrl, setWebhookUrl] = useState(null);

  const configured = Boolean(config?.id);
  const status = config?.status || 'NOT_CONFIGURED';
  const prefix = env === 'LIVE' ? 'rzp_live_' : 'rzp_test_';

  const run = async (kind, fn) => {
    if (busy) return; // no duplicate submissions
    setBusy(kind);
    setMessage(null);
    try {
      await fn();
    } catch (err) {
      setMessage({ kind: 'error', text: gatewayErrorMessage(err) });
    } finally {
      setBusy(null);
    }
  };

  const save = (e) => {
    e.preventDefault();
    run('save', async () => {
      const payload = { environment: env, regenerateWebhookUrl: regenerate };
      if (keyId.trim()) payload.keyId = keyId.trim();
      if (keySecret.trim()) payload.keySecret = keySecret.trim();
      if (webhookSecret.trim()) payload.webhookSecret = webhookSecret.trim();
      const res = await actions.save(payload);
      setKeyId('');
      setKeySecret('');
      setWebhookSecret('');
      setRegenerate(false);
      if (res?.webhookUrl) setWebhookUrl(res.webhookUrl);
      setMessage({ kind: 'ok', text: res?.message || 'Saved.' });
      await onChanged?.();
    });
  };

  const test = () =>
    run('test', async () => {
      const res = await actions.test(env);
      setMessage({ kind: res?.success ? 'ok' : 'error', text: res?.message || (res?.success ? 'Connected.' : 'Verification failed.') });
      await onChanged?.();
    });

  const toggle = () =>
    run('toggle', async () => {
      if (config?.active) {
        if (!window.confirm(`Disable the ${env === 'LIVE' ? 'Live' : 'Test'} gateway? New online payments will stop using it.`)) return;
        await actions.disable(env);
        setMessage({ kind: 'ok', text: 'Disabled.' });
      } else {
        let confirmLive = false;
        if (env === 'LIVE') {
          confirmLive = window.confirm(
            'Enable LIVE payments?\n\nCustomers will be charged real money through this Razorpay account. The Test environment will be switched off.'
          );
          if (!confirmLive) return;
        }
        await actions.enable(env, confirmLive);
        setMessage({ kind: 'ok', text: env === 'LIVE' ? 'Live payments are now enabled.' : 'Test mode is now active.' });
      }
      await onChanged?.();
    });

  return (
    <section data-testid={`gateway-env-${env}`} className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4 text-xs">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#753C8D]" /> {env === 'LIVE' ? 'Live credentials' : 'Test credentials'}
            {isActiveEnv && <span className="text-[10px] font-black uppercase tracking-wide text-[#4f7a1f]">In use</span>}
          </h3>
          <p className="text-slate-500 mt-0.5">
            {env === 'LIVE' ? 'Real payments. Key ids start with rzp_live_.' : 'Sandbox payments, no real money. Key ids start with rzp_test_.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <GatewayStatusBadge status={status} />
          {!readOnly && configured && (
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(config?.active)}
              title={config?.active ? `Disable ${env === 'LIVE' ? 'Live' : 'Test'} gateway` : `Enable ${env === 'LIVE' ? 'Live' : 'Test'} gateway`}
              onClick={toggle}
              disabled={Boolean(busy)}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#85C041]/40 disabled:opacity-50 ${
                config?.active ? 'bg-[#85C041]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out mt-0.5 ml-0.5 ${
                  config?.active ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          )}
        </div>
      </header>

      <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-1">
        <Fact label="Key ID">{config?.keyIdMasked || '—'}</Fact>
        <Fact label="Key secret">{config?.keySecretSaved ? 'Saved (encrypted)' : 'Not saved'}</Fact>
        <Fact label="Webhook">
          {config?.webhookSecretSaved && config?.webhookUrlIssued ? 'Secret saved, URL issued' : config?.webhookSecretSaved ? 'Secret saved' : 'Not configured'}
        </Fact>
        <Fact label="Verified">{config?.verifiedAt ? formatTime(config.verifiedAt) : 'Never'}</Fact>
        <Fact label="Last webhook received">{formatTime(config?.webhookLastReceivedAt)}</Fact>
        {config?.credentialsRotatedAt && <Fact label="Credentials rotated">{formatTime(config.credentialsRotatedAt)}</Fact>}
      </div>

      {config?.lastVerificationError && (
        <p className="flex items-start gap-1.5 text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2">
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {config.lastVerificationError}
        </p>
      )}

      {webhookUrl && <OneTimeWebhookUrl url={webhookUrl} onDismiss={() => setWebhookUrl(null)} />}

      {!readOnly && (
        <form onSubmit={save} className="space-y-3" autoComplete="off">
          {!encryptionReady && (
            <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
              Credential encryption is not configured on the server (PAYMENT_ENCRYPTION_KEYS). Saving is disabled.
            </p>
          )}
          <div className="grid grid-cols-1 gap-3">
            <label className="block">
              <span className="block font-semibold text-slate-700 mb-1">Key ID</span>
              <input
                value={keyId}
                onChange={(e) => setKeyId(e.target.value)}
                placeholder={configured ? `Leave blank to keep ${config?.keyIdMasked || 'the saved key'}` : `${prefix}…`}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-[#753C8D]/40"
                spellCheck={false}
                autoComplete="off"
              />
            </label>
            <label className="block">
              <span className="block font-semibold text-slate-700 mb-1">Key secret</span>
              <input
                type="password"
                value={keySecret}
                onChange={(e) => setKeySecret(e.target.value)}
                placeholder={config?.keySecretSaved ? 'Leave blank to keep the saved secret' : 'From Razorpay Dashboard → API Keys'}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-[#753C8D]/40"
                autoComplete="new-password"
              />
            </label>
            <label className="block">
              <span className="block font-semibold text-slate-700 mb-1">Webhook secret</span>
              <input
                type="password"
                value={webhookSecret}
                onChange={(e) => setWebhookSecret(e.target.value)}
                placeholder={config?.webhookSecretSaved ? 'Leave blank to keep the saved secret' : 'The secret you set on the Razorpay webhook'}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-[#753C8D]/40"
                autoComplete="new-password"
              />
            </label>
            {configured && (
              <label className="inline-flex items-center gap-2 text-slate-600">
                <input type="checkbox" checked={regenerate} onChange={(e) => setRegenerate(e.target.checked)} />
                Generate a new webhook URL (the old one stops working)
              </label>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={Boolean(busy) || !encryptionReady}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] disabled:bg-slate-300 text-white font-bold cursor-pointer disabled:cursor-not-allowed"
            >
              {busy === 'save' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {configured ? 'Update credentials' : 'Connect Razorpay'}
            </button>
            <button
              type="button"
              onClick={test}
              disabled={Boolean(busy) || !configured}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-50 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              {busy === 'test' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plug className="w-4 h-4" />}
              Test connection
            </button>
            <button
              type="button"
              onClick={toggle}
              disabled={Boolean(busy) || !configured}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed ${
                config?.active ? 'border border-rose-200 text-rose-700 hover:bg-rose-50' : 'bg-[#85C041] hover:bg-[#74ab36] text-white'
              }`}
            >
              {busy === 'toggle' ? <Loader2 className="w-4 h-4 animate-spin" /> : config?.active ? <PowerOff className="w-4 h-4" /> : <Power className="w-4 h-4" />}
              {config?.active ? 'Disable' : 'Enable'}
            </button>
          </div>
        </form>
      )}

      {message && (
        <p
          role="status"
          className={`flex items-start gap-1.5 rounded-lg p-2 ${
            message.kind === 'ok' ? 'text-[#4f7a1f] bg-[#85C041]/10 border border-[#85C041]/30' : 'text-rose-700 bg-rose-50 border border-rose-200'
          }`}
        >
          {message.kind === 'ok' ? <ShieldCheck className="w-3.5 h-3.5 mt-0.5 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />}
          {message.text}
        </p>
      )}
    </section>
  );
}

/** Default selected environment tab based on active/effective gateway config. */
export function resolveDefaultGatewayEnv(view) {
  if (!view) return 'TEST';
  const activeEnv = view.activeEnvironment || view.effectiveEnvironment;
  if (view.live?.active) return 'LIVE';
  if (view.test?.active) return 'TEST';
  if (activeEnv === 'LIVE') return 'LIVE';
  return 'TEST';
}

/** Active environment pill (Test Active / Live Active) for gateway headers. */
export function GatewayActiveEnvBadge({ activeEnv }) {
  if (!activeEnv) return null;
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wide px-2 py-0.5 rounded-full bg-[#85C041]/15 text-[#4f7a1f] border border-[#85C041]/40">
      <span className="w-1.5 h-1.5 rounded-full bg-[#85C041]" />
      {activeEnv === 'LIVE' ? 'Live Active' : 'Test Active'}
    </span>
  );
}

/** Test / Live environment switch + single/split view toggle for gateway settings headers. */
export function GatewayEnvControls({ view, selectedEnv, onSelectEnv, viewMode, onToggleViewMode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200" role="tablist" aria-label="Credentials Environment">
        <button
          type="button"
          role="tab"
          aria-selected={selectedEnv === 'TEST'}
          onClick={() => onSelectEnv('TEST')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            selectedEnv === 'TEST'
              ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              view?.test?.active ? 'bg-[#85C041]' : view?.test?.id ? 'bg-amber-400' : 'bg-slate-300'
            }`}
          />
          Test credentials
          {view?.test?.active && (
            <span className="text-[9px] font-black uppercase tracking-wider text-[#4f7a1f] bg-[#85C041]/20 px-1 py-0.5 rounded">
              In use
            </span>
          )}
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={selectedEnv === 'LIVE'}
          aria-label="Toggle between Test and Live credentials"
          onClick={() => onSelectEnv(selectedEnv === 'TEST' ? 'LIVE' : 'TEST')}
          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#753C8D]/40 ${
            selectedEnv === 'LIVE' ? 'bg-[#753C8D]' : 'bg-slate-300'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out mt-0.5 ml-0.5 ${
              selectedEnv === 'LIVE' ? 'translate-x-4' : 'translate-x-0'
            }`}
          />
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={selectedEnv === 'LIVE'}
          onClick={() => onSelectEnv('LIVE')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            selectedEnv === 'LIVE'
              ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              view?.live?.active ? 'bg-[#85C041]' : view?.live?.id ? 'bg-amber-400' : 'bg-slate-300'
            }`}
          />
          Live credentials
          {view?.live?.active && (
            <span className="text-[9px] font-black uppercase tracking-wider text-[#4f7a1f] bg-[#85C041]/20 px-1 py-0.5 rounded">
              In use
            </span>
          )}
        </button>
      </div>

      <button
        type="button"
        onClick={onToggleViewMode}
        title={viewMode === 'single' ? 'View both side-by-side' : 'Switch to single toggle view'}
        aria-label={viewMode === 'single' ? 'View both side-by-side' : 'Switch to single toggle view'}
        className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 cursor-pointer transition-colors"
      >
        {viewMode === 'single' ? <Columns2 className="w-4 h-4" /> : <Square className="w-4 h-4" />}
      </button>
    </div>
  );
}

/** Credential settings with interactive toggle switch between TEST and LIVE. `view` is a SuperAdminGatewayView / FirmGatewayView / platform view. */
export default function GatewayConfigPanel(props) {
  if (!props.view) return null;
  return <GatewayConfigPanelBody {...props} />;
}

function GatewayConfigPanelBody({
  view,
  readOnly = false,
  actions,
  onChanged,
  selectedEnv: controlledEnv,
  onSelectEnv,
  viewMode: controlledViewMode,
  onToggleViewMode,
  hideHeader = false,
}) {
  const activeEnv = view.activeEnvironment || view.effectiveEnvironment;
  const [internalEnv, setInternalEnv] = useState(() => resolveDefaultGatewayEnv(view));
  const [internalViewMode, setInternalViewMode] = useState('single'); // 'single' | 'split'

  const selectedEnv = controlledEnv ?? internalEnv;
  const setSelectedEnv = onSelectEnv ?? setInternalEnv;
  const viewMode = controlledViewMode ?? internalViewMode;
  const toggleViewMode = onToggleViewMode ?? (() => setInternalViewMode((m) => (m === 'single' ? 'split' : 'single')));

  return (
    <div className="space-y-4" data-testid="gateway-config-panel">
      {!hideHeader && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-[#753C8D] flex items-center justify-center border border-purple-100 shrink-0">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900">Payment Gateway Credentials</span>
                {activeEnv ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wide px-2 py-0.5 rounded-full bg-[#85C041]/15 text-[#4f7a1f] border border-[#85C041]/40">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#85C041]" />
                    {activeEnv === 'LIVE' ? 'Live Active' : 'Test Active'}
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                    No gateway active
                  </span>
                )}
              </div>
              <p className="text-slate-500 mt-0.5">
                Toggle to switch between Sandbox (Test) and Production (Live) credential values.
              </p>
            </div>
          </div>

          <div className="self-start sm:self-auto">
            <GatewayEnvControls
              view={view}
              selectedEnv={selectedEnv}
              onSelectEnv={setSelectedEnv}
              viewMode={viewMode}
              onToggleViewMode={toggleViewMode}
            />
          </div>
        </div>
      )}

      {/* Cards View */}
      {viewMode === 'split' ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {['TEST', 'LIVE'].map((env) => (
            <EnvironmentCard
              key={env}
              env={env}
              config={env === 'TEST' ? view.test : view.live}
              readOnly={readOnly}
              encryptionReady={view.encryptionReady !== false}
              actions={actions}
              onChanged={onChanged}
              isActiveEnv={activeEnv === env && (env === 'TEST' ? view.test?.active : view.live?.active)}
            />
          ))}
        </div>
      ) : (
        <div>
          {['TEST', 'LIVE'].map((env) => (
            <div key={env} className={selectedEnv === env ? 'block' : 'hidden'}>
              <EnvironmentCard
                env={env}
                config={env === 'TEST' ? view.test : view.live}
                readOnly={readOnly}
                encryptionReady={view.encryptionReady !== false}
                actions={actions}
                onChanged={onChanged}
                isActiveEnv={activeEnv === env && (env === 'TEST' ? view.test?.active : view.live?.active)}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SectionCard({ icon: Icon = RefreshCw, title, subtitle, children, right }) {
  return (
    <section className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4 text-xs">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Icon className="w-4 h-4 text-[#753C8D]" /> {title}
          </h2>
          {subtitle && <p className="text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {right}
      </header>
      {children}
    </section>
  );
}

export function AuditList({ entries, emptyText = 'No changes recorded yet.' }) {
  if (!entries?.length) return <p className="text-slate-500">{emptyText}</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {entries.map((e) => (
        <li key={e.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-slate-800">
            {String(e.action || '').replaceAll('_', ' ').toLowerCase()}
            {e.environment && <span className="ml-1.5 text-[10px] font-bold text-slate-500">{e.environment}</span>}
          </span>
          <span className="text-slate-500">
            {e.actorName || 'System'} · {formatTime(e.createdAt)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export { formatTime };
