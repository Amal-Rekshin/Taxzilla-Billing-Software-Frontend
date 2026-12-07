import { AlertTriangle, History, KeySquare, Landmark, Loader2, RefreshCw } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import api from '../../../services/api';
import GatewayConfigPanel, {
  AuditList,
  GatewayActiveEnvBadge,
  GatewayEnvControls,
  GatewayStatusBadge,
  SectionCard,
  resolveDefaultGatewayEnv,
} from '../../paymentgateway/GatewayConfigPanel';
import { gatewayErrorMessage } from '../../../utils/razorpayCheckout';
import PageSectionHeader from '../../common/PageSectionHeader';

/**
 * /owner/payment-gateway — Taxzilla's own Razorpay account, used only for subscription collections.
 * Super Admins and firms have no access to it; secrets are write-only like everywhere else.
 */
export default function OwnerPlatformPaymentGatewayView() {
  const gw = api.paymentGateway.owner;
  const [view, setView] = useState(null);
  const [audit, setAudit] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [resealing, setResealing] = useState(false);
  const [resealResult, setResealResult] = useState(null);
  const [selectedEnv, setSelectedEnv] = useState('TEST');
  const [viewMode, setViewMode] = useState('single');
  const initializedEnvRef = useRef(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [v, a] = await Promise.all([gw.get(), gw.audit(0, 20)]);
      setView(v);
      if (!initializedEnvRef.current) {
        initializedEnvRef.current = true;
        setSelectedEnv(resolveDefaultGatewayEnv(v));
      }
      setAudit(a?.content || []);
    } catch (err) {
      setError(gatewayErrorMessage(err, 'Could not load the platform gateway.'));
    } finally {
      setLoading(false);
    }
  }, [gw]);

  useEffect(() => {
    load();
  }, [load]);

  const reseal = async () => {
    if (resealing) return;
    if (!window.confirm('Re-encrypt every stored gateway secret with the active PAYMENT_ENCRYPTION_ACTIVE_KEY_VERSION?')) return;
    setResealing(true);
    try {
      const res = await gw.reseal();
      setResealResult(`${res?.resealed ?? 0} configuration(s) moved to the active key.`);
    } catch (err) {
      setError(gatewayErrorMessage(err));
    } finally {
      setResealing(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-xs text-slate-500 flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading…
      </div>
    );
  }

  const activeEnv = view?.activeEnvironment || view?.effectiveEnvironment;

  return (
    <div className="w-full min-h-full space-y-6 font-sans" data-testid="owner-platform-gateway">
      <PageSectionHeader
        icon={Landmark}
        title="Taxzilla Payment Gateway"
        badge={(
          <>
            {view && <GatewayStatusBadge status={view.overallStatus} />}
            <GatewayActiveEnvBadge activeEnv={activeEnv} />
          </>
        )}
        description="Taxzilla's own Razorpay account for subscription payments. Never used for firm invoices."
        actions={(
          <>
            {view && (
              <GatewayEnvControls
                view={view}
                selectedEnv={selectedEnv}
                onSelectEnv={setSelectedEnv}
                viewMode={viewMode}
                onToggleViewMode={() => setViewMode((m) => (m === 'single' ? 'split' : 'single'))}
              />
            )}
            <button type="button" onClick={load} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold hover:bg-slate-50 cursor-pointer self-start sm:self-auto">
              <RefreshCw className="w-4 h-4" /> Refresh
            </button>
          </>
        )}
      />

      {error && (
        <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {view && (
        <GatewayConfigPanel
          view={view}
          actions={{ save: gw.save, test: gw.test, enable: gw.enable, disable: gw.disable }}
          onChanged={load}
          selectedEnv={selectedEnv}
          onSelectEnv={setSelectedEnv}
          viewMode={viewMode}
          onToggleViewMode={() => setViewMode((m) => (m === 'single' ? 'split' : 'single'))}
          hideHeader
        />
      )}

      <SectionCard icon={KeySquare} title="Encryption key rotation" subtitle="After adding a new key version to PAYMENT_ENCRYPTION_KEYS and switching PAYMENT_ENCRYPTION_ACTIVE_KEY_VERSION, re-seal stored secrets, then remove the old key.">
        <button type="button" onClick={reseal} disabled={resealing} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 font-bold hover:bg-slate-50 disabled:opacity-60 cursor-pointer">
          {resealing && <Loader2 className="w-4 h-4 animate-spin" />} Re-seal all gateway secrets
        </button>
        {resealResult && <p className="text-[#4f7a1f]">{resealResult}</p>}
      </SectionCard>

      <SectionCard icon={History} title="Configuration history">
        <AuditList entries={audit} />
      </SectionCard>
    </div>
  );
}
