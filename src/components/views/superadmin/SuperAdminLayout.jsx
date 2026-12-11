import { AlertTriangle, ArrowRight, Eye, ShieldAlert, X } from 'lucide-react';
import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { Navigate, Outlet, useNavigate } from 'react-router-dom';
import PageErrorBoundary from '../../common/PageErrorBoundary';
import TaxzillaLoader from '../../loading/TaxzillaLoader';
import { useAuth } from '../../../context/AuthContext';
import api, { authStore } from '../../../services/api';
import { isSubDayExpiry, parseExpiryTargetMs } from '../../../utils/expiryCountdown';
import LiveExpiryCountdown from '../../common/LiveExpiryCountdown';

export default function SuperAdminLayout() {
  const auth = useAuth();
  const isSuperAdmin = Boolean(auth?.isPlatformRole || auth?.isSuperAdmin || authStore.isPlatformRole?.() || authStore.isSuperAdmin?.());
  const navigate = useNavigate();
  const [viewAsSession, setViewAsSession] = useState(null);
  // Platform mode from GET /api/system/status; null until it answers, UNKNOWN if it fails (never assumed UP).
  const [, setHealthStatus] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [, setSubLoading] = useState(true);

  const loadSubscription = useCallback(async (isMountedCheck = () => typeof window !== 'undefined') => {
    if (!isSuperAdmin || !authStore.getToken()) return;
    try {
      if (isMountedCheck()) setSubLoading(true);
      const sub = await api.super.account.subscription.get();
      if (isMountedCheck()) setSubscription(sub || null);
    } catch (err) {
      // If 402, user subscription is expired!
      if (err?.response?.status === 402 || err?.status === 402) {
        if (isMountedCheck()) setSubscription({ isExpired: true, status: 'EXPIRED' });
      }
    } finally {
      if (isMountedCheck()) setSubLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    let mounted = true;
    const isMounted = () => mounted && typeof window !== 'undefined';
    const loadActiveViewAs = async () => {
      if (!isSuperAdmin || !authStore.getToken()) return;
      try {
        const res = await api.hierarchy.viewAs.active();
        if (mounted) {
          setViewAsSession(res || null);
          if (res?.sessionId) {
            authStore.setViewAsSessionId(res.sessionId);
          }
        }
      } catch {
        if (mounted) setViewAsSession(null);
      }
      try {
        const health = await api.systemStatus.get();
        if (mounted) {
          setHealthStatus(!health ? 'UNKNOWN' : health.maintenance ? 'MAINTENANCE' : health.readOnly ? 'READ-ONLY' : 'UP');
        }
      } catch  {
        if (mounted) setHealthStatus('UNKNOWN');
      }
    };
    loadActiveViewAs();
    loadSubscription(isMounted);
    const onChanged = () => {
      loadActiveViewAs();
      loadSubscription(isMounted);
    };
    window.addEventListener('taxzilla_view_as_changed', onChanged);
    return () => {
      mounted = false;
      window.removeEventListener('taxzilla_view_as_changed', onChanged);
    };
  }, [isSuperAdmin, loadSubscription]);

  const handleExitViewAs = async () => {
    try {
      await api.hierarchy.viewAs.stop(viewAsSession?.sessionId);
      setViewAsSession(null);
    } catch {}
  };

  if (auth?.isLoading && !authStore.getToken()) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-3 border-purple-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-slate-500">Loading Super Admin Console...</p>
        </div>
      </div>
    );
  }

  if (!isSuperAdmin) {
    if (!auth?.isAuthenticated && !authStore.getToken()) {
      return <Navigate to="/login" replace />;
    }
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-rose-200 p-8 text-center shadow-lg space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-100 shadow-sm">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">Platform Super Admin Required</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            This console is reserved exclusively for Taxzilla Platform Super Administrators.
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/home')}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-sm cursor-pointer"
            >
              Go to Workspace Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  const hasAnyPermission = Boolean(
    auth?.isOwner ||
      authStore.isOwner?.() ||
      (auth?.permissionCodes && auth.permissionCodes.size > 0) ||
      (authStore.getUser?.()?.permissionCodes?.length > 0)
  );

  if (!hasAnyPermission) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 p-6" data-testid="no-access-assigned">
        <div className="max-w-md w-full bg-white rounded-2xl border border-amber-200 p-8 text-center shadow-lg space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-100 shadow-sm">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">No Access Assigned</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            No permission templates are currently assigned to your Super Admin account. Please contact the Owner to assign a template.
          </p>
          <div className="pt-2 flex justify-center items-center gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white font-bold text-xs shadow-sm cursor-pointer"
            >
              Refresh Access
            </button>
            <button
              type="button"
              onClick={() => navigate('/home')}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs shadow-sm cursor-pointer border border-slate-200"
            >
              Return Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isPlatformSuperExempt = Boolean(
    auth?.isOwner ||
    authStore.isOwner?.() ||
    auth?.accountType === 'OWNER' ||
    auth?.user?.accountType === 'OWNER' ||
    auth?.isDeveloper ||
    authStore.isDeveloper?.() ||
    auth?.accountType === 'DEVELOPER' ||
    auth?.user?.accountType === 'DEVELOPER'
  );

  const subExpiryTarget = subscription?.currentPeriodEnd || subscription?.expiresAt || subscription?.validUntil;
  const subExpiryMs = parseExpiryTargetMs(subExpiryTarget, subscription?.daysRemaining);
  const isSubExpired = !isPlatformSuperExempt && Boolean(
    subscription?.isExpired ||
    subscription?.status === 'EXPIRED' ||
    subscription?.status === 'PAYMENT_REQUIRED' ||
    subscription?.accessMode === 'VIEW_ONLY' ||
    auth?.isPlanExpired ||
    auth?.isReadOnlyMode ||
    (subExpiryMs !== null && subExpiryMs <= Date.now())
  );

  return (
    <div className="h-full min-h-full flex-1 bg-slate-100/80 flex flex-col antialiased min-h-0 overflow-hidden">
      {/* Top Read-Only Subscription Expiry Banner for Super Admin */}
      {isSubExpired && (
        <div
          role="alert"
          data-testid="sa-subscription-expired-banner"
          className="bg-slate-900 border-b border-slate-800 text-slate-100 text-xs font-medium px-4 py-2.5 flex items-center justify-between gap-3 shadow-sm shrink-0 z-30"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Your subscription plan has expired. Your account is currently in <strong className="text-amber-300 font-bold">Read-Only Mode</strong>. Renew your plan to restore full access.
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/super-admin/plans')}
            className="px-3 py-1 rounded-lg bg-theme-purple hover:bg-theme-purple-dark text-white font-bold text-xs shadow-xs transition cursor-pointer shrink-0 inline-flex items-center gap-1"
          >
            <span>Renew Plan</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      )}
      {/* Breadcrumbs Navigation Sub-Header + License & System Status Badges */}
       
      {/* Expiry Warning Notice if <= 7 days (suppressed while TrialStatusBanner is already shown) */}
      {subscription && !isSubExpired && !auth?.isTrialActive && subscription.daysRemaining <= 7 && (
        <div
          role="alert"
          className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs text-amber-900"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Super Admin License Notice:</strong> Your portal access subscription expires in{' '}
              {isSubDayExpiry(subExpiryTarget, subscription.daysRemaining) ? (
                <LiveExpiryCountdown
                  target={subExpiryTarget}
                  daysRemaining={subscription.daysRemaining}
                  expiredLabel="Expired"
                  className="font-bold text-amber-950"
                />
              ) : (
                `${subscription.daysRemaining} day${subscription.daysRemaining === 1 ? '' : 's'}`
              )}{' '}
              (valid until {subscription.validUntil}). Renew now to maintain uninterrupted access to manage your separate accounts.
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/super-admin/plans')}
            className="px-2.5 py-1 rounded-lg bg-[#753C8D] hover:bg-[#602e75] text-white font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <span>Renew License</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Active Audited View-As Banner */}
      {viewAsSession?.active && (
        <div
          role="status"
          className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs text-amber-900"
        >
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Viewing as:</strong> {viewAsSession.targetName || viewAsSession.targetEmail} ({viewAsSession.targetRole})
              {viewAsSession.targetOrgName ? ` · ${viewAsSession.targetOrgName}` : ''} —{' '}
              <em>Reason: {viewAsSession.reason}</em>
            </span>
          </div>
          <button
            type="button"
            onClick={handleExitViewAs}
            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            Exit View-As
          </button>
        </div>
      )}

      {/* Nested Workspace Container */}
      <main className="flex-1 w-full min-w-0 mx-auto p-3.5 sm:p-4 lg:p-6 flex flex-col min-h-0 overflow-y-auto">
        <PageErrorBoundary homePath="/super-admin">
          <Suspense
            fallback={
              <div className="flex-1 w-full h-full min-h-[300px] flex items-center justify-center p-6">
                <TaxzillaLoader message="Loading view..." fullScreen={false} />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </PageErrorBoundary>
      </main>
    </div>
  );
}
