import { AlertTriangle, CreditCard, History, Loader2, QrCode, RefreshCw, Unplug } from 'lucide-react';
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
import PaymentTransactionsTable, { money } from '../../paymentgateway/PaymentTransactionsTable';
import { gatewayErrorMessage } from '../../../utils/razorpayCheckout';
import PageSectionHeader from '../../common/PageSectionHeader';

/**
 * /super-admin/settings/payment-gateway
 * The Platform Super Admin's own Razorpay account. It is used for the invoice payment QR codes of every firm in the
 * Super Admin's hierarchy (their own firms, their Admins' and those Admins' Users'). Admins and Users have no gateway
 * settings of their own. The backend decides whose account this is from the session; nothing on this page sends a
 * Super Admin or firm id for authorisation.
 */
export default function SuperAdminPaymentGatewayView() {
  const gw = api.paymentGateway.superAdmin;
  const [view, setView] = useState(null);
  const [firms, setFirms] = useState([]);
  const [summary, setSummary] = useState(null);
  const [txPage, setTxPage] = useState(null);
  const [txFirm, setTxFirm] = useState('');
  const [txLoading, setTxLoading] = useState(false);
  const [audit, setAudit] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedEnv, setSelectedEnv] = useState('TEST');
  const [viewMode, setViewMode] = useState('single');
  const initializedEnvRef = useRef(false);

  const loadTransactions = useCallback(
    async (page = 0, firmId = txFirm) => {
      setTxLoading(true);
      try {
        setTxPage(await gw.transactions({ firmId: firmId || undefined, page, size: 20 }));
      } catch (err) {
        setError(gatewayErrorMessage(err));
      } finally {
        setTxLoading(false);
      }
    },
    [gw, txFirm]
  );

  const load = useCallback(async () => {
    setError(null);
    try {
      const [v, f, s, a] = await Promise.all([gw.get(), gw.firms(), gw.summary(), gw.audit(0, 15)]);
      setView(v);
      if (!initializedEnvRef.current) {
        initializedEnvRef.current = true;
        setSelectedEnv(resolveDefaultGatewayEnv(v));
      }
      setFirms(Array.isArray(f) ? f : []);
      setSummary(s);
      setAudit(a?.content || []);
    } catch (err) {
      setError(gatewayErrorMessage(err, 'Could not load the payment gateway settings.'));
    } finally {
      setLoading(false);
    }
  }, [gw]);

  useEffect(() => {
    load();
    loadTransactions(0, '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const disconnect = async () => {
    if (!window.confirm('Disconnect your Razorpay account (Test and Live)? Your firms, Admins and Users can no longer generate invoice payment QR codes. Existing payments and refunds keep working.')) return;
    try {
      await gw.disconnect();
      await load();
    } catch (err) {
      setError(gatewayErrorMessage(err));
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-xs text-slate-500 flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading payment gateway…
      </div>
    );
  }

  const activeEnv = view?.activeEnvironment || view?.effectiveEnvironment;

  return (
    <div className="w-full min-h-full space-y-6 font-sans" data-testid="super-admin-payment-gateway">
      <PageSectionHeader
        icon={CreditCard}
        title="Payment Gateway"
        badge={(
          <>
            {view && <GatewayStatusBadge status={view.overallStatus} />}
            <GatewayActiveEnvBadge activeEnv={activeEnv} />
          </>
        )}
        description="Your Razorpay account collects invoice payments (payment QR codes) for all your firms."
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
            <button type="button" onClick={load} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold hover:bg-slate-50 cursor-pointer">
              <RefreshCw className="w-4 h-4" /> Refresh
            </button>
            {(view?.test?.id || view?.live?.id) && (
              <button type="button" onClick={disconnect} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-50 cursor-pointer">
                <Unplug className="w-4 h-4" /> Disconnect
              </button>
            )}
          </>
        )}
      />

      {error && (
        <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {view && (
        <>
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

          <p className="text-xs text-slate-500">
            Webhook URLs look like <code className="bg-slate-100 px-1 rounded">{view.webhookPathPrefix}…</code>; each environment gets its own URL when you save it.
          </p>

          <SectionCard icon={QrCode} title="Invoice QR status by firm" subtitle="Every firm of your hierarchy uses your account. QR codes can be generated only while it is active.">
            {firms.length === 0 ? (
              <p className="text-slate-500">No firms yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-slate-200">
                      <th className="py-2 pr-3 font-semibold">Firm</th>
                      <th className="py-2 pr-3 font-semibold">Invoice QR</th>
                      <th className="py-2 pr-3 font-semibold">Environment</th>
                      <th className="py-2 pr-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {firms.map((f) => (
                      <tr key={f.firmId} className="border-b border-slate-100">
                        <td className="py-2 pr-3 font-semibold text-slate-800">{f.firmName}</td>
                        <td className="py-2 pr-3">{f.usable ? 'QR available' : 'Not available'}</td>
                        <td className="py-2 pr-3">{f.environment || '—'}</td>
                        <td className="py-2 pr-3"><GatewayStatusBadge status={f.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <SectionCard
            icon={CreditCard}
            title="Transactions"
            subtitle="Invoice QR payments across your firms. Refunds always go through the account that took the payment."
            right={
              <select
                value={txFirm}
                onChange={(e) => {
                  setTxFirm(e.target.value);
                  loadTransactions(0, e.target.value);
                }}
                className="px-2 py-1.5 border border-slate-300 rounded-lg text-xs"
                aria-label="Filter by firm"
              >
                <option value="">All firms</option>
                {firms.map((f) => (
                  <option key={f.firmId} value={f.firmId}>
                    {f.firmName}
                  </option>
                ))}
              </select>
            }
          >
            {summary && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                  <p className="text-slate-500">Payments</p>
                  <p className="text-lg font-black text-slate-900">{summary.payments}</p>
                </div>
                <div className="rounded-xl bg-[#85C041]/10 border border-[#85C041]/30 p-3">
                  <p className="text-slate-500">Captured</p>
                  <p className="text-lg font-black text-slate-900">{money(summary.capturedAmount)}</p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                  <p className="text-slate-500">Refunded</p>
                  <p className="text-lg font-black text-slate-900">{money(summary.refundedAmount)}</p>
                </div>
              </div>
            )}
            <PaymentTransactionsTable
              page={txPage}
              loading={txLoading}
              showFirm
              onRefund={gw.refund}
              onPageChange={(p) => loadTransactions(p)}
              onRefunded={() => {
                loadTransactions(txPage?.page || 0);
                load();
              }}
            />
          </SectionCard>

          <SectionCard icon={History} title="Configuration history" subtitle="Who changed what and when. Secret values are never recorded.">
            <AuditList entries={audit} />
          </SectionCard>
        </>
      )}
    </div>
  );
}
