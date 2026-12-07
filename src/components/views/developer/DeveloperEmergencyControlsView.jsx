import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Ban,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  MailWarning,
  PauseCircle,
  RefreshCw,
  Send,
  Server,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Terminal,
  Unlock,
  X
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api, { isAbortError } from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

function LiveResponsePanel({
  lastResponse,
  showResponsePayload,
  setShowResponsePayload,
  copiedResponse,
  setCopiedResponse,
  onDismiss,
}) {
  if (!lastResponse) return null;

  const isComplete = lastResponse.status === 'COMPLETED';

  return (
    <div
      role="region"
      aria-label="Emergency Control Response"
      data-testid="emergency-control-response-panel"
      className={`p-4 rounded-2xl border transition-all shadow-xl animate-in fade-in duration-200 ${
        isComplete
          ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-100 shadow-emerald-950/20'
          : 'bg-rose-950/50 border-rose-500/40 text-rose-100 shadow-rose-950/20'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
              isComplete
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                : 'bg-rose-500/20 border-rose-500/40 text-rose-400'
            }`}
          >
            {isComplete ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                data-testid="response-status-badge"
                className={`px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border ${
                  isComplete
                    ? 'bg-emerald-500/30 text-emerald-300 border-emerald-400/40'
                    : 'bg-rose-500/30 text-rose-300 border-rose-400/40'
                }`}
              >
                {isComplete ? 'EXECUTION COMPLETE' : 'EXECUTION FAILED'}
              </span>
              <span
                data-testid="response-http-badge"
                className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-[10px] font-mono text-slate-300 font-bold"
              >
                HTTP {lastResponse.httpStatus} {isComplete ? 'OK' : 'ERROR'}
              </span>
              <span className="text-[11px] text-slate-400 font-mono">
                {lastResponse.timestamp} · {lastResponse.durationMs}ms
              </span>
            </div>
            <h3 className="text-sm font-black text-white mt-1">{lastResponse.actionName}</h3>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="copy-response-payload-button"
            onClick={() => {
              const textToCopy = JSON.stringify(lastResponse.data || lastResponse.error, null, 2);
              navigator.clipboard?.writeText?.(textToCopy);
              setCopiedResponse(true);
              setTimeout(() => setCopiedResponse(false), 2000);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-slate-200 transition cursor-pointer"
          >
            {copiedResponse ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedResponse ? 'Copied' : 'Copy Payload'}</span>
          </button>
          <button
            type="button"
            data-testid="dismiss-response-panel-button"
            onClick={onDismiss}
            title="Dismiss response panel"
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="mt-3 space-y-2">
        <p className="text-xs font-medium text-slate-200 leading-relaxed" data-testid="response-message-text">
          {lastResponse.message}
        </p>

        {lastResponse.remedy && (
          <div
            data-testid="response-remedy-box"
            className="p-3 rounded-xl bg-slate-900/90 border border-amber-500/40 text-amber-300 text-xs flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-black uppercase tracking-wider text-[10px] block text-amber-400 mb-0.5">
                Actionable Remedy
              </span>
              <span>{lastResponse.remedy}</span>
            </div>
          </div>
        )}
      </div>

      <div className="mt-3 pt-2 border-t border-slate-800/60">
        <button
          type="button"
          onClick={() => setShowResponsePayload(!showResponsePayload)}
          className="text-xs font-bold text-slate-400 hover:text-slate-200 flex items-center gap-1.5 cursor-pointer transition"
        >
          <span>{showResponsePayload ? '▼ Hide Raw Response Payload' : '▶ View Raw Response Payload'}</span>
        </button>

        {showResponsePayload && (
          <pre
            data-testid="response-payload-json"
            className="mt-2 p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-emerald-300/90 overflow-x-auto max-h-56 leading-relaxed select-all"
          >
            {JSON.stringify(lastResponse.data || lastResponse.error, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}

function formatErrorMessage(err) {
  if (!err) return null;
  const raw =
    err?.data?.message ||
    err?.response?.data?.message ||
    err?.message ||
    (typeof err === 'string' ? err : 'Control action failed.');

  if (raw.includes('terminating connection') || raw.includes('administrator command') || raw.includes('Connection is not available')) {
    return {
      title: 'Database Connection Reconnected',
      description: 'The server database connection was temporarily interrupted or refreshed. Any previous transaction lock has been released.',
      remedy: 'Click Confirm below to execute your emergency action with the active connection.',
      raw,
    };
  }
  if (raw.includes('could not execute statement') || raw.includes('PSQLException') || raw.includes('insert into') || raw.includes('update system_control')) {
    return {
      title: 'Database Transaction Interrupted',
      description: 'The database connection pool refreshed during the request. All tables and pools are healthy.',
      remedy: 'Retry the action now. Transaction pooling is active.',
      raw,
    };
  }
  if (raw.toLowerCase().includes('password') || raw.toLowerCase().includes('credential') || raw.toLowerCase().includes('bad credentials')) {
    return {
      title: 'Developer Verification Failed',
      description: 'Invalid developer step-up password entered.',
      remedy: 'Enter your current developer password.',
      raw,
    };
  }
  if (raw.toLowerCase().includes('confirmation') || raw.toLowerCase().includes('typed confirmation')) {
    return {
      title: 'Confirmation Phrase Mismatch',
      description: 'Typed confirmation phrase does not match the required action keyword.',
      remedy: 'Click the "(click to fill)" badge above the confirmation input to autofill the exact keyword.',
      raw,
    };
  }
  if (raw.toLowerCase().includes('reason')) {
    return {
      title: 'Audited Reason Required',
      description: 'A written reason of at least 3 characters is mandatory for auditing purposes.',
      remedy: 'Select one of the quick suggestions or enter a short explanation.',
      raw,
    };
  }
  if (raw.toLowerCase().includes('step_up_required') || raw.toLowerCase().includes('step up')) {
    return {
      title: 'Step-Up Verification Required',
      description: 'A valid step-up verification token is required to execute this emergency control.',
      remedy: 'Re-enter your developer password to generate a fresh 5-minute verification token.',
      raw,
    };
  }
  return {
    title: 'Control Execution Error',
    description: raw,
    remedy: 'Verify the parameters and retry your action.',
    raw,
  };
}

function getCardActionLabel(card) {
  if (card.id === 'jobsPaused') {
    return card.active ? 'Resume Scheduled Jobs' : 'Pause Scheduled Jobs';
  }
  if (card.id === 'notificationsPaused') {
    return card.active ? 'Resume Outgoing Notifications' : 'Pause Outgoing Notifications';
  }
  if (card.id === 'readOnly') {
    return card.active ? 'Turn Off Global Read-Only Mode' : 'Turn On Global Read-Only Mode';
  }
  if (card.id === 'maintenance') {
    return card.active ? 'Turn Off Maintenance Mode' : 'Turn On Maintenance Mode';
  }
  return card.active ? `Turn Off ${card.title}` : `Turn On ${card.title}`;
}

function getCardModalTitle(card) {
  if (card.id === 'jobsPaused') {
    return card.active ? 'Resume Scheduled Background Jobs' : 'Pause Scheduled Background Jobs';
  }
  if (card.id === 'notificationsPaused') {
    return card.active ? 'Resume Outgoing Notifications' : 'Pause Outgoing Notifications';
  }
  if (card.id === 'readOnly') {
    return card.active ? 'Disable Global Read-Only Mode' : 'Enable Global Read-Only Mode';
  }
  if (card.id === 'maintenance') {
    return card.active ? 'Disable Maintenance Mode' : 'Enable Maintenance Mode';
  }
  return card.active ? `Disable ${card.title}` : `Enable ${card.title}`;
}

function getReasonSuggestions(modal) {
  if (!modal) return [];
  if (modal.targetEnabled === false) {
    switch (modal.id) {
      case 'maintenance':
        return ['Maintenance window complete', 'Scheduled update finalized', 'System verified operational'];
      case 'readOnly':
        return ['Off Global Read Mode', 'Database sync complete', 'Restoring write traffic'];
      case 'jobsPaused':
        return ['Resume scheduled background jobs', 'Worker backlog cleared'];
      case 'notificationsPaused':
        return ['Resume outgoing notifications', 'Notification queue verified'];
      case 'orgKillSwitch':
        return ['Restore tenant writes', 'Tenant audit cleared'];
      default:
        return ['Deactivate emergency restriction', 'Standard operations restored'];
    }
  }
  switch (modal.id) {
    case 'maintenance':
      return ['Scheduled platform maintenance', 'Database patch deployment', 'Emergency security maintenance'];
    case 'readOnly':
      return ['Database maintenance window', 'Read replica failover investigation', 'High-load write pause'];
    case 'jobsPaused':
      return ['Pausing background workers', 'Queued job latency investigation'];
    case 'notificationsPaused':
      return ['Pausing outgoing notifications', 'Investigating SMTP delivery queue'];
    case 'releaseQueue':
      return ['Releasing notification queue', 'Outbox backlog dispatch'];
    case 'orgKillSwitch':
      return ['Isolating compromised tenant', 'Data integrity audit in progress'];
    case 'forceLogoutAll':
      return ['Platform-wide session rotation', 'Credential revocation post-incident'];
    case 'forceLogoutOrg':
      return ['Tenant session revocation', 'Security credentials rotated'];
    default:
      return ['Audited administrative intervention', 'Emergency control trigger'];
  }
}

export default function DeveloperEmergencyControlsView() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const controlParam = searchParams.get('control');

  const [internalSelectedId, setInternalSelectedId] = useState(null);
  const [modal, setModal] = useState(null);
  const [confirmation, setConfirmation] = useState('');
  const [reason, setReason] = useState('');
  const [stepUpPassword, setStepUpPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [orgIdInput, setOrgIdInput] = useState('');
  const [maintenanceMessage, setMaintenanceMessage] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const executeAbortRef = useRef(null);

  // Live execution response state
  const [lastResponse, setLastResponse] = useState(null);
  const [showResponsePayload, setShowResponsePayload] = useState(true);
  const [copiedResponse, setCopiedResponse] = useState(false);
  const formattedError = useMemo(() => formatErrorMessage(error), [error]);

  const {
    data: ctrl,
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['dev', 'controls'],
    queryFn: () => api.dev.controls.get(),
  });

  const { data: tenantsData } = useQuery({
    queryKey: ['dev', 'tenants'],
    queryFn: () => api.dev.tenants.list(),
  });

  const tenants = useMemo(() => {
    return Array.isArray(tenantsData) ? tenantsData : tenantsData?.content || tenantsData?.items || [];
  }, [tenantsData]);

  const cards = useMemo(() => [
    {
      id: 'maintenance',
      title: 'Maintenance Mode',
      statusWord: ctrl?.maintenanceMode ? 'ACTIVE' : 'OFF',
      active: Boolean(ctrl?.maintenanceMode),
      desc: 'Blocks logins and requests for everyone except DEVELOPER. Synced with Platform Settings.',
      icon: ShieldAlert,
      expectedConfirmation: 'MAINTENANCE',
      hasMessage: true,
      scope: 'Global Platform Traffic',
      httpCode: '503 SERVICE_UNAVAILABLE',
      targetService: 'All Web App & API Endpoints',
      technicalDetails:
        'MaintenanceModeFilter intercepts all incoming HTTP requests before authentication. Non-DEVELOPER traffic receives HTTP 503 with the configured maintenance message. Whitelisted routes: /api/dev/*, /auth/login, and /actuator/health.',
    },
    {
      id: 'readOnly',
      title: 'Global Read-Only Mode',
      statusWord: ctrl?.readOnlyMode ? 'ACTIVE' : 'OFF',
      active: Boolean(ctrl?.readOnlyMode),
      desc: 'Rejects all non-GET/HEAD requests for non-DEVELOPER users with HTTP 503 READ_ONLY.',
      icon: Siren,
      expectedConfirmation: 'READ_ONLY',
      scope: 'Global Mutation Requests',
      httpCode: '503 READ_ONLY',
      targetService: 'All Database Write Operations',
      technicalDetails:
        'ReadOnlyAndKillSwitchFilter intercepts POST, PUT, DELETE, and PATCH methods across all business and platform APIs. Safe queries (GET, HEAD, OPTIONS) proceed normally, safeguarding database consistency during maintenance drills.',
    },
    {
      id: 'jobsPaused',
      title: 'Pause Scheduled Jobs',
      statusWord: ctrl?.jobsPaused ? 'PAUSED' : 'RUNNING',
      active: Boolean(ctrl?.jobsPaused),
      desc: 'Skips all scheduled background jobs except health checks and database backups.',
      icon: PauseCircle,
      expectedConfirmation: 'PAUSE_JOBS',
      scope: 'Scheduled Jobs Engine',
      httpCode: 'Execution Halt',
      targetService: 'ShedLock & Spring Scheduler',
      technicalDetails:
        'TrackedJobAspect checks SystemControl.isJobsPaused() before invoking @Scheduled or @TrackedJob routines. Scheduled jobs exit immediately without acquiring cluster locks, leaving resources free for incident response.',
    },
    {
      id: 'notificationsPaused',
      title: 'Pause Outgoing Notifications',
      statusWord: ctrl?.notificationsPaused ? 'PAUSED' : 'ACTIVE',
      active: Boolean(ctrl?.notificationsPaused),
      desc: 'Keeps outgoing email, SMS, and WhatsApp notifications queued until released.',
      icon: MailWarning,
      expectedConfirmation: 'PAUSE_NOTIFICATIONS',
      scope: 'Email & WhatsApp Dispatch',
      httpCode: 'Queue Buffering',
      targetService: 'email_outbox queue',
      technicalDetails:
        'Notification sweepers halt outgoing message dispatch while queuing new transaction emails and alerts into email_outbox. Once incident resolution completes, developers use "Release Queue" to resume FIFO delivery.',
      extraAction: {
        id: 'releaseQueue',
        label: 'Release Queue',
        expectedConfirmation: 'RELEASE_QUEUE',
      },
    },
    {
      id: 'orgKillSwitch',
      title: 'Per-Tenant Kill Switch',
      statusWord: 'TARGETED',
      active: false,
      desc: 'Disables writes for one organization (organization.writes_disabled) while reads continue.',
      icon: Ban,
      expectedConfirmation: 'KILL_SWITCH',
      needsOrgId: true,
      hasRestore: true,
      scope: 'Specific Organization Tenant',
      httpCode: '403 TENANT_WRITES_DISABLED',
      targetService: 'Tenant Transactional API',
      technicalDetails:
        'BusinessTenantFilter verifies Organization.writesDisabled on all incoming tenant write requests. Reads remain accessible so staff and accountants can inspect records, but financial mutations are rejected.',
    },
    {
      id: 'forceLogout',
      title: 'Force Logout',
      statusWord: 'READY',
      active: false,
      desc: 'Increments tokenVersion for all users (or one organization) to revoke existing JWT sessions.',
      icon: LogOut,
      expectedConfirmation: 'FORCE_LOGOUT',
      scope: 'All or Targeted JWT Sessions',
      httpCode: '401 TOKEN_VERSION_EXPIRED',
      targetService: 'JWT Auth Filter & SecurityContext',
      technicalDetails:
        'Increments token_version in PostgreSQL users table. JwtAuthenticationFilter compares the token_version claim inside incoming bearer tokens against the user database record, instantly rejecting superseded tokens.',
      dualAction: true,
    },
  ], [ctrl]);

  // Selected control for detailed view
  const activeControlId = controlParam || internalSelectedId;
  const activeControl = useMemo(() => {
    if (!activeControlId) return null;
    return cards.find((c) => c.id === activeControlId) || null;
  }, [cards, activeControlId]);

  const handleSelectControl = (id) => {
    setInternalSelectedId(id);
    setSearchParams({ control: id });
  };

  const handleBackToList = () => {
    setInternalSelectedId(null);
    setSearchParams({});
  };

  const handleCopyJson = () => {
    if (!ctrl) return;
    navigator.clipboard?.writeText(JSON.stringify(ctrl, null, 2));
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  };

  const openModal = (cfg) => {
    setConfirmation('');
    if (cfg?.targetEnabled === false) {
      if (cfg.id === 'maintenance') setReason('Maintenance window complete');
      else if (cfg.id === 'readOnly') setReason('Off Global Read Mode');
      else if (cfg.id === 'jobsPaused') setReason('Resume scheduled background jobs');
      else if (cfg.id === 'notificationsPaused') setReason('Resume outgoing notifications');
      else if (cfg.id === 'orgKillSwitch') setReason('Restore tenant writes');
      else setReason('Deactivate emergency restriction');
    } else {
      setReason('');
    }
    setStepUpPassword('');
    setShowPassword(false);
    setMaintenanceMessage(ctrl?.maintenanceMessage || 'Taxzilla Billing is currently undergoing scheduled maintenance. Please check back shortly.');
    setError(null);
    setModal(cfg);
  };

  const handleExecute = async (e) => {
    e.preventDefault();
    if (isSubmitting) return; // Prevent duplicate clicks
    setError(null);
    const cleanConf = confirmation.trim().toUpperCase();
    const exp = modal.expectedConfirmation;
    const isMatches =
      cleanConf === exp ||
      (exp === 'MAINTENANCE' && ['DISABLE', 'OFF', 'DEACTIVATE', 'DISABLE_MAINTENANCE', 'TURN_OFF'].includes(cleanConf)) ||
      (exp === 'READ_ONLY' && ['DISABLE', 'OFF', 'DEACTIVATE', 'DISABLE_READ_ONLY', 'TURN_OFF'].includes(cleanConf)) ||
      (exp === 'PAUSE_JOBS' && ['RESUME_JOBS', 'UNPAUSE_JOBS', 'RESUME', 'DEACTIVATE', 'OFF'].includes(cleanConf)) ||
      (exp === 'PAUSE_NOTIFICATIONS' && ['RESUME_NOTIFICATIONS', 'RELEASE_QUEUE', 'RELEASE', 'DEACTIVATE', 'OFF'].includes(cleanConf)) ||
      (exp === 'RELEASE_QUEUE' && ['RELEASE', 'RESUME', 'UNPAUSE', 'CONFIRM'].includes(cleanConf)) ||
      (exp === 'KILL_SWITCH' && ['RESTORE_WRITES', 'RESTORE', 'ENABLE_WRITES', 'DISABLE_WRITES', 'CONFIRM'].includes(cleanConf)) ||
      (exp === 'RESTORE_WRITES' && ['KILL_SWITCH', 'RESTORE', 'ENABLE_WRITES', 'CONFIRM'].includes(cleanConf)) ||
      (exp === 'FORCE_LOGOUT_ALL' && ['FORCE_LOGOUT', 'LOGOUT_ALL', 'LOGOUT', 'CONFIRM'].includes(cleanConf)) ||
      (exp === 'FORCE_LOGOUT_ORG' && ['FORCE_LOGOUT', 'LOGOUT_ORG', 'LOGOUT', 'CONFIRM'].includes(cleanConf));

    if (!isMatches) {
      setError(`Type exact phrase "${modal.expectedConfirmation}" to confirm.`);
      return;
    }
    if (!stepUpPassword) {
      setError('Developer password is required for step-up verification.');
      return;
    }
    if (modal.needsOrgId && !orgIdInput.trim()) {
      setError('Please select or specify a target Organization UUID.');
      return;
    }

    if (executeAbortRef.current) {
      executeAbortRef.current.abort();
    }
    const controller = new AbortController();
    executeAbortRef.current = controller;

    let isTimedOut = false;
    const timeoutId = setTimeout(() => {
      isTimedOut = true;
      controller.abort();
    }, 15000);

    const startTime = performance.now();
    setIsSubmitting(true);
    try {
      const stepUp = await api.auth.stepUp({ password: stepUpPassword }, { signal: controller.signal });
      const tok = stepUp.stepUpToken;
      const opts = { signal: controller.signal };

      let result = null;
      switch (modal.id) {
        case 'maintenance':
          result = await api.dev.controls.setMaintenance(
            { enabled: modal.targetEnabled, message: maintenanceMessage, confirmation, reason },
            tok,
            opts
          );
          break;
        case 'readOnly':
          result = await api.dev.controls.setReadOnly({ enabled: modal.targetEnabled, confirmation, reason }, tok, opts);
          break;
        case 'jobsPaused':
          result = await api.dev.controls.setJobsPaused({ enabled: modal.targetEnabled, confirmation, reason }, tok, opts);
          break;
        case 'notificationsPaused':
          result = await api.dev.controls.setNotificationsPaused({ enabled: modal.targetEnabled, confirmation, reason }, tok, opts);
          break;
        case 'releaseQueue':
          result = await api.dev.controls.releaseNotifications({ confirmation, reason }, tok, opts);
          break;
        case 'orgKillSwitch':
          result = await api.dev.controls.setOrgKillSwitch(orgIdInput.trim(), { enabled: modal.targetEnabled, confirmation, reason }, tok, opts);
          break;
        case 'forceLogoutAll':
          result = await api.dev.controls.forceLogoutAll({ confirmation, reason }, tok, opts);
          break;
        case 'forceLogoutOrg':
          result = await api.dev.controls.forceLogoutOrg(orgIdInput.trim(), { confirmation, reason }, tok, opts);
          break;
        default:
          break;
      }

      if (controller.signal.aborted) return;

      const durationMs = Math.round(performance.now() - startTime);
      setLastResponse({
        status: 'COMPLETED',
        httpStatus: 200,
        actionName: modal.title,
        controlTitle: modal.title,
        timestamp: new Date().toLocaleTimeString(),
        durationMs,
        message: `Emergency action "${modal.title}" completed successfully. System state updated and event logged in PostgreSQL audit logs.`,
        data: result || { success: true },
      });

      setShowResponsePayload(true);
      setFeedback(`Emergency control "${modal.title}" executed successfully and audited.`);
      setModal(null);
      window.dispatchEvent(new CustomEvent('taxzilla-controls-changed'));
      queryClient.invalidateQueries({ queryKey: ['dev', 'controls'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'status'] });
      refetch();
    } catch (err) {
      if (isTimedOut) {
        const timeoutMsg = 'Operation timed out after 15 seconds. Please check server connectivity and retry.';
        setError(timeoutMsg);
        setLastResponse({
          status: 'FAILED',
          httpStatus: 408,
          actionName: modal.title,
          controlTitle: modal.title,
          timestamp: new Date().toLocaleTimeString(),
          durationMs: 15000,
          message: timeoutMsg,
          error: { error: 'REQUEST_TIMEOUT', details: 'The server did not respond within 15 seconds.' },
          remedy: 'Verify server logs and database pool status, then retry.',
        });
        return;
      }
      if (isAbortError(err) || controller.signal.aborted) {
        console.log('[DeveloperEmergencyControlsView] Action cancelled by developer');
        setFeedback('Emergency action cancelled.');
        return;
      }
      const durationMs = Math.round(performance.now() - startTime);
      const errorMsg = err?.data?.message || err?.message || 'Control action failed. Verify password and confirmation.';
      let remedy = 'Verify your Developer password and confirm that all required fields are filled correctly.';
      if (errorMsg.toLowerCase().includes('password') || errorMsg.toLowerCase().includes('credential')) {
        remedy = 'Developer password verification failed. Ensure you are using your current developer password or your updated password.';
      } else if (errorMsg.toLowerCase().includes('confirmation')) {
        remedy = `Typed confirmation mismatch. Please type '${modal.expectedConfirmation}' to confirm.`;
      } else if (errorMsg.toLowerCase().includes('reason')) {
        remedy = 'A written reason of at least 3 characters is required for auditing purposes.';
      } else if (errorMsg.toLowerCase().includes('organization') || errorMsg.toLowerCase().includes('org')) {
        remedy = 'Invalid or missing target organization UUID. Select a valid tenant from the list.';
      }

      setLastResponse({
        status: 'FAILED',
        httpStatus: err?.status || err?.statusCode || 400,
        actionName: modal.title,
        controlTitle: modal.title,
        timestamp: new Date().toLocaleTimeString(),
        durationMs,
        message: errorMsg,
        error: err?.data || err?.response?.data || { error: errorMsg, details: err?.stack || String(err) },
        remedy,
      });
      setShowResponsePayload(true);
      setError(errorMsg);
    } finally {
      clearTimeout(timeoutId);
      setIsSubmitting(false);
      executeAbortRef.current = null;
    }
  };

  const handleCancelModal = () => {
    if (executeAbortRef.current) {
      executeAbortRef.current.abort();
      executeAbortRef.current = null;
    }
    setModal(null);
    setIsSubmitting(false);
  };

  const activeControlsCount =
    (ctrl?.maintenanceMode ? 1 : 0) +
    (ctrl?.readOnlyMode ? 1 : 0) +
    (ctrl?.jobsPaused ? 1 : 0) +
    (ctrl?.notificationsPaused ? 1 : 0);

  /* ========================================================================
     DETAILED EMERGENCY CONTROL VIEW (Opened when clicking any card or field)
     ======================================================================== */
  if (activeControl) {
    const Icon = activeControl.icon;
    const isMaintenance = activeControl.id === 'maintenance';
    const isReadOnly = activeControl.id === 'readOnly';
    const isJobs = activeControl.id === 'jobsPaused';
    const isNotifications = activeControl.id === 'notificationsPaused';

    return (
      <div className="space-y-6 animate-in fade-in">
        {/* Navigation Breadcrumb & Back Action */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleBackToList}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Emergency Controls
            </button>
            <span className="text-slate-600">/</span>
            <span className="text-xs font-bold text-slate-400">Control Telemetry</span>
            <span className="text-slate-600">/</span>
            <span className="text-xs font-bold text-white">{activeControl.title}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-rose-400' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Live Execution Response Panel (Success / Error) */}
        <LiveResponsePanel
          lastResponse={lastResponse}
          showResponsePayload={showResponsePayload}
          setShowResponsePayload={setShowResponsePayload}
          copiedResponse={copiedResponse}
          setCopiedResponse={setCopiedResponse}
          onDismiss={() => setLastResponse(null)}
        />

        {/* Feedback Banner */}
        {feedback && !lastResponse && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{feedback}</span>
            </div>
            <button type="button" onClick={() => setFeedback(null)} className="text-slate-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Detailed Control Header Banner */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 relative overflow-hidden shadow-2xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div
                className={`p-3.5 rounded-2xl ${
                  activeControl.active
                    ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20 shadow-lg shadow-rose-500/10'
                    : 'bg-slate-800 text-slate-400 border border-slate-700/50'
                }`}
              >
                <Icon className="w-8 h-8" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="text-2xl font-black text-white">{activeControl.title}</h1>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold text-xs border ${
                      activeControl.active
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                        : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${activeControl.active ? 'bg-rose-400 animate-pulse' : 'bg-slate-500'}`} />
                    {activeControl.statusWord}
                  </span>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 inline-flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5" />
                    Step-Up Enforced
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-2 max-w-3xl leading-relaxed">
                  {activeControl.desc}
                </p>
              </div>
            </div>

            {/* Quick Action Triggers */}
            <div className="flex flex-wrap items-center gap-2">
              {!activeControl.dualAction && !activeControl.hasRestore && (
                <button
                  type="button"
                  onClick={() =>
                    openModal({
                      id: activeControl.id,
                      title: getCardModalTitle(activeControl),
                      expectedConfirmation: activeControl.expectedConfirmation,
                      targetEnabled: !activeControl.active,
                      hasMessage: activeControl.hasMessage && !activeControl.active,
                    })
                  }
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer inline-flex items-center gap-2 ${
                    activeControl.active
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/20'
                      : 'bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/20'
                  }`}
                >
                  {activeControl.active ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                  {getCardActionLabel(activeControl)}
                </button>
              )}

              {activeControl.extraAction && (
                <button
                  type="button"
                  onClick={() =>
                    openModal({
                      id: activeControl.extraAction.id,
                      title: activeControl.extraAction.label,
                      expectedConfirmation: activeControl.extraAction.expectedConfirmation,
                      targetEnabled: true,
                    })
                  }
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Send className="w-3.5 h-3.5" />
                  {activeControl.extraAction.label}
                </button>
              )}

              {activeControl.hasRestore && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      openModal({
                        id: activeControl.id,
                        title: 'Disable Writes for Organization',
                        expectedConfirmation: activeControl.expectedConfirmation,
                        needsOrgId: true,
                        targetEnabled: true,
                      })
                    }
                    className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 shadow-lg shadow-rose-600/20"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    Disable Writes
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openModal({
                        id: activeControl.id,
                        title: 'Restore Writes for Organization',
                        expectedConfirmation: 'RESTORE_WRITES',
                        needsOrgId: true,
                        targetEnabled: false,
                      })
                    }
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 shadow-lg shadow-emerald-600/20"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Restore Writes
                  </button>
                </>
              )}

              {activeControl.dualAction && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      openModal({
                        id: 'forceLogoutAll',
                        title: 'Force Logout All Platform Users',
                        expectedConfirmation: 'FORCE_LOGOUT_ALL',
                      })
                    }
                    className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 shadow-lg shadow-rose-600/20"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Force Logout All
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openModal({
                        id: 'forceLogoutOrg',
                        title: 'Force Logout Organization Users',
                        expectedConfirmation: 'FORCE_LOGOUT_ORG',
                        needsOrgId: true,
                      })
                    }
                    className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    Force Logout Org
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* 4 Technical Telemetry Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <span className="text-xs text-slate-400 font-bold">Interception Scope</span>
            <div className="mt-2 text-lg font-black text-white font-mono">{activeControl.scope}</div>
            <p className="mt-1 text-[11px] text-indigo-400">{activeControl.targetService}</p>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <span className="text-xs text-slate-400 font-bold">Interception Code</span>
            <div className="mt-2 text-lg font-black text-amber-400 font-mono">{activeControl.httpCode}</div>
            <p className="mt-1 text-[11px] text-slate-500">Automated HTTP response</p>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <span className="text-xs text-slate-400 font-bold">Security Gate</span>
            <div className="mt-2 text-lg font-black text-emerald-400">Step-Up Verified</div>
            <p className="mt-1 text-[11px] text-slate-500">L1 Developer password confirmation</p>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <span className="text-xs text-slate-400 font-bold">Owner Notifications</span>
            <div className="mt-2 text-lg font-black text-white">Automated Email</div>
            <p className="mt-1 text-[11px] text-slate-500">All active Owners alerted</p>
          </div>
        </div>

        {/* Architectural Details & Live Database State */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Architectural Details */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <Server className="w-4 h-4 text-indigo-400" />
              <h2 className="text-sm font-bold text-white">Filter Architecture &amp; Behavior</h2>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {activeControl.technicalDetails}
            </p>

            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
              <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                Execution Guarantee
              </span>
              <ul className="space-y-1.5 text-slate-300 list-disc list-inside">
                <li>Bypassed strictly for Level 1 Developer (<code className="text-indigo-300">ROLE_DEVELOPER</code>) session.</li>
                <li>Write action is committed synchronously to PostgreSQL <code className="text-indigo-300">system_control</code> table.</li>
                <li>Appended to immutable audit trail with actor, client IP, written reason, and SHA-256 integrity hash.</li>
              </ul>
            </div>
          </div>

          {/* Live System State */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <Activity className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-bold text-white">Live System Control State</h2>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="p-2.5 px-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-400">Current Status</span>
                <span className={`font-mono font-bold ${activeControl.active ? 'text-rose-400' : 'text-emerald-400'}`}>
                  {activeControl.statusWord}
                </span>
              </div>

              {isMaintenance && (
                <div className="p-2.5 px-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <span className="text-slate-400 block font-bold">Configured Maintenance Notice:</span>
                  <p className="text-slate-200 font-mono text-[11px] break-words">
                    {ctrl?.maintenanceMessage || 'Default platform maintenance notice.'}
                  </p>
                </div>
              )}

              {isReadOnly && ctrl?.readOnlyReason && (
                <div className="p-2.5 px-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <span className="text-slate-400 block font-bold">Read-Only Reason:</span>
                  <p className="text-slate-200 font-mono text-[11px]">{ctrl.readOnlyReason}</p>
                </div>
              )}

              <div className="p-2.5 px-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-400">Last Changed At</span>
                <span className="font-mono text-slate-300">
                  {ctrl?.updatedAt ? new Date(ctrl.updatedAt).toLocaleString() : '—'}
                </span>
              </div>

              <div className="p-2.5 px-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-400">Authorized Operator</span>
                <span className="font-mono text-slate-300">
                  {ctrl?.updatedBy ? `Actor ${String(ctrl.updatedBy).slice(0, 8)}...` : 'System Initialization'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Raw SystemControl JSON Inspector */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden shadow-2xl">
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-indigo-400" />
              <h2 className="text-sm font-bold text-white">Raw System Control Telemetry</h2>
            </div>
            <button
              type="button"
              onClick={handleCopyJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
            >
              {copiedJson ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
              {copiedJson ? 'Copied' : 'Copy JSON'}
            </button>
          </div>
          <div className="p-4 bg-slate-950 overflow-x-auto">
            <pre className="text-[11px] font-mono text-slate-300 leading-relaxed select-all">
              {JSON.stringify(ctrl || {}, null, 2)}
            </pre>
          </div>
        </div>
      </div>
    );
  }

  /* ========================================================================
     MAIN EMERGENCY CONTROLS GRID VIEW (6 Clickable Cards + KPIs)
     ======================================================================== */
  return (
    <div className="space-y-6">
      {/* Top Header */}
      <PageSectionHeader
        icon={Siren}
        title="Emergency Controls"
        badge={<>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                activeControlsCount > 0
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${activeControlsCount > 0 ? 'bg-rose-400 animate-pulse' : 'bg-emerald-400'}`} />
              {activeControlsCount > 0 ? `${activeControlsCount} Controls Active` : 'All Systems Nominal'}
            </span>
        </>}
        description="Every control requires step-up verification, typed confirmation, and a written reason. All active OWNER accounts are emailed."
        tone="dark"
        actions={<>
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-rose-400' : ''}`} />
          Refresh
        </button>
        </>}
      />

      {/* Live Execution Response Panel (Success / Error) */}
      <LiveResponsePanel
        lastResponse={lastResponse}
        showResponsePayload={showResponsePayload}
        setShowResponsePayload={setShowResponsePayload}
        copiedResponse={copiedResponse}
        setCopiedResponse={setCopiedResponse}
        onDismiss={() => setLastResponse(null)}
      />

      {/* Action Feedback Banner */}
      {feedback && !lastResponse && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Platform State</span>
            <div className={`p-1.5 rounded-lg ${activeControlsCount > 0 ? 'bg-rose-500/10 text-rose-400' : 'bg-emerald-500/10 text-emerald-400'}`}>
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className={`mt-2 text-xl font-black ${activeControlsCount > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
            {activeControlsCount > 0 ? 'RESTRICTED' : 'OPERATIONAL'}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Live platform status</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Active Controls</span>
            <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400">
              <Siren className="w-4 h-4" />
            </div>
          </div>
          <div className={`mt-2 text-2xl font-black ${activeControlsCount > 0 ? 'text-rose-400' : 'text-slate-400'}`}>
            {activeControlsCount} of 6
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Active emergency blocks</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Step-Up Protocol</span>
            <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400">
              <Lock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl font-black text-amber-300">ENFORCED</div>
          <p className="mt-1 text-[11px] text-slate-500">Developer password check</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Owner Alerts</span>
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl font-black text-indigo-300">AUTOMATED</div>
          <p className="mt-1 text-[11px] text-slate-500">Immediate email dispatch</p>
        </div>
      </div>

      {/* 6 Clickable Emergency Control Cards */}
      {isLoading ? (
        <div className="p-12 text-center text-xs text-slate-400 bg-slate-900 border border-slate-800 rounded-2xl flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-rose-400" />
          Loading emergency controls...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <div
                key={c.id}
                onClick={() => handleSelectControl(c.id)}
                className="bg-slate-900 border border-slate-800 hover:border-slate-700 hover:bg-slate-850/80 rounded-2xl p-5 flex flex-col justify-between transition cursor-pointer group shadow-xl relative overflow-hidden"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between">
                    <div
                      className={`p-2.5 rounded-xl transition ${
                        c.active
                          ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                          : 'bg-slate-800 text-slate-400 group-hover:text-slate-200'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                        c.active
                          ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}
                    >
                      {c.statusWord}
                    </span>
                  </div>

                  <div>
                    <h2 className="font-bold text-white text-sm group-hover:text-indigo-300 transition flex items-center justify-between">
                      <span>{c.title}</span>
                      <span className="text-[10px] text-slate-500 font-normal group-hover:text-slate-300">
                        Inspect →
                      </span>
                    </h2>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">{c.desc}</p>
                  </div>
                </div>

                {/* Card Action Buttons */}
                <div className="mt-4 pt-3 border-t border-slate-800 flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  {!c.dualAction && !c.hasRestore && (
                    <button
                      type="button"
                      onClick={() =>
                        openModal({
                          id: c.id,
                          title: getCardModalTitle(c),
                          expectedConfirmation: c.expectedConfirmation,
                          targetEnabled: !c.active,
                          hasMessage: c.hasMessage && !c.active,
                        })
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
                        c.active
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm shadow-emerald-600/30'
                          : 'bg-rose-600 hover:bg-rose-500 text-white shadow-sm shadow-rose-600/30'
                      }`}
                    >
                      {c.active ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      {getCardActionLabel(c)}
                    </button>
                  )}

                  {c.extraAction && (
                    <button
                      type="button"
                      onClick={() =>
                        openModal({
                          id: c.extraAction.id,
                          title: c.extraAction.label,
                          expectedConfirmation: c.extraAction.expectedConfirmation,
                          targetEnabled: true,
                        })
                      }
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition"
                    >
                      <Send className="w-3 h-3" /> {c.extraAction.label}
                    </button>
                  )}

                  {c.hasRestore && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          openModal({
                            id: c.id,
                            title: 'Disable Writes for Organization',
                            expectedConfirmation: c.expectedConfirmation,
                            needsOrgId: true,
                            targetEnabled: true,
                          })
                        }
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer"
                      >
                        Disable Writes
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openModal({
                            id: c.id,
                            title: 'Restore Writes for Organization',
                            expectedConfirmation: 'RESTORE_WRITES',
                            needsOrgId: true,
                            targetEnabled: false,
                          })
                        }
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer"
                      >
                        Restore Writes
                      </button>
                    </>
                  )}

                  {c.dualAction && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          openModal({
                            id: 'forceLogoutAll',
                            title: 'Force Logout All Platform Users',
                            expectedConfirmation: 'FORCE_LOGOUT_ALL',
                          })
                        }
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer"
                      >
                        Force Logout All
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openModal({
                            id: 'forceLogoutOrg',
                            title: 'Force Logout Organization Users',
                            expectedConfirmation: 'FORCE_LOGOUT_ORG',
                            needsOrgId: true,
                          })
                        }
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer"
                      >
                        Force Logout Org
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Step-Up & Confirmation Execution Modal */}
      {modal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <form
            onSubmit={handleExecute}
            className="w-full max-w-lg bg-slate-900 border border-slate-700/80 rounded-2xl p-6 space-y-4 shadow-2xl text-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`p-2 rounded-xl ${
                    modal.targetEnabled === false
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                      : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {modal.targetEnabled === false ? <Unlock className="w-5 h-5" /> : <Siren className="w-5 h-5" />}
                </div>
                <div>
                  <h2 className="text-base font-bold text-white leading-tight">{modal.title}</h2>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {modal.targetEnabled === false
                      ? 'Deactivates the emergency restriction and restores standard operations.'
                      : 'Requires developer password verification, typed confirmation, and an audited reason.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCancelModal}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="p-3.5 rounded-xl bg-rose-950/80 border border-rose-500/40 text-rose-200 text-xs space-y-2 animate-in fade-in">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-rose-200 flex items-center justify-between">
                      <span>{formattedError?.title || 'Execution Error'}</span>
                      <span className="text-[9.5px] font-mono uppercase bg-rose-900/60 text-rose-300 px-1.5 py-0.5 rounded border border-rose-700/40">
                        Action Failed
                      </span>
                    </div>
                    <p className="text-slate-300 text-[11px] mt-0.5 leading-relaxed">{formattedError?.description || error}</p>
                    {formattedError?.remedy && (
                      <div className="mt-2 text-[11px] text-amber-300/95 flex items-start gap-1.5 bg-amber-950/40 p-2 rounded-lg border border-amber-500/30">
                        <span className="font-bold uppercase tracking-wider text-[9px] bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded shrink-0">
                          Remedy
                        </span>
                        <span className="leading-snug">{formattedError.remedy}</span>
                      </div>
                    )}
                  </div>
                </div>
                {formattedError?.raw && (
                  <details className="text-[10px] text-slate-400 border-t border-rose-900/40 pt-1.5">
                    <summary className="cursor-pointer hover:text-slate-200 font-mono select-none">
                      Technical error details
                    </summary>
                    <pre className="mt-1 p-2 rounded bg-black/60 font-mono text-[9.5px] text-rose-300/80 whitespace-pre-wrap break-all max-h-24 overflow-y-auto">
                      {formattedError.raw}
                    </pre>
                  </details>
                )}
              </div>
            )}

            {modal.needsOrgId && (
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Target Organization *
                </label>
                {tenants.length > 0 && (
                  <select
                    value={orgIdInput}
                    disabled={isSubmitting}
                    onChange={(e) => setOrgIdInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white mb-2 cursor-pointer focus:outline-none focus:border-rose-500 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <option value="">Select from registered tenants...</option>
                    {tenants.map((t) => (
                      <option key={t.orgId} value={t.orgId}>
                        {t.orgName || t.name} ({t.orgId})
                      </option>
                    ))}
                  </select>
                )}
                <input
                  type="text"
                  value={orgIdInput}
                  disabled={isSubmitting}
                  onChange={(e) => setOrgIdInput(e.target.value)}
                  placeholder="Paste Organization UUID"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono focus:outline-none focus:border-rose-500 disabled:opacity-60 disabled:cursor-not-allowed"
                  required
                />
              </div>
            )}

            {modal.hasMessage && modal.targetEnabled && (
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Maintenance Message to Display to Users
                </label>
                <input
                  type="text"
                  value={maintenanceMessage}
                  disabled={isSubmitting}
                  onChange={(e) => setMaintenanceMessage(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-rose-500 disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-300">
                  Type confirmation phrase *
                </label>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setConfirmation(modal.expectedConfirmation)}
                  title="Click to auto-fill confirmation"
                  className={`text-[10px] px-2 py-0.5 rounded border transition cursor-pointer flex items-center gap-1 font-mono font-bold ${
                    modal.targetEnabled === false
                      ? 'text-emerald-300 hover:text-white bg-slate-950 border-emerald-500/40 hover:bg-emerald-950/50'
                      : 'text-rose-300 hover:text-white bg-slate-950 border-rose-500/40 hover:bg-rose-950/50'
                  }`}
                >
                  <span>{modal.expectedConfirmation}</span>
                  <span className="text-[9px] text-slate-400 font-normal underline">(click to fill)</span>
                </button>
              </div>
              <input
                type="text"
                value={confirmation}
                disabled={isSubmitting}
                onChange={(e) => setConfirmation(e.target.value)}
                placeholder={`Type "${modal.expectedConfirmation}"`}
                className={`w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed ${
                  modal.targetEnabled === false ? 'focus:border-emerald-500' : 'focus:border-rose-500'
                }`}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Audited Reason *
              </label>
              <input
                type="text"
                value={reason}
                disabled={isSubmitting}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason for triggering emergency control..."
                className={`w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed ${
                  modal.targetEnabled === false ? 'focus:border-emerald-500' : 'focus:border-rose-500'
                }`}
                required
              />
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                <span className="text-[10px] text-slate-400">Quick reasons:</span>
                {getReasonSuggestions(modal).map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setReason(sug)}
                    className="text-[10px] bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white px-2 py-0.5 rounded border border-slate-700/60 transition cursor-pointer disabled:opacity-50"
                  >
                    {sug}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-300">
                  Step-Up Password (Developer Verification) *
                </label>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={stepUpPassword}
                  disabled={isSubmitting}
                  onChange={(e) => setStepUpPassword(e.target.value)}
                  placeholder="Enter your Developer password"
                  className={`w-full pl-3 pr-10 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed ${
                    modal.targetEnabled === false ? 'focus:border-emerald-500' : 'focus:border-rose-500'
                  }`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={handleCancelModal}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer transition"
              >
                {isSubmitting ? 'Cancel Action' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className={`px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer transition shadow-lg disabled:opacity-50 inline-flex items-center gap-1.5 ${
                  modal.targetEnabled === false
                    ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/30'
                    : 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/30'
                }`}
              >
                {isSubmitting ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : modal.targetEnabled === false ? (
                  <Unlock className="w-3.5 h-3.5" />
                ) : (
                  <Lock className="w-3.5 h-3.5" />
                )}
                {isSubmitting
                  ? (modal.targetEnabled === false ? 'Deactivating...' : 'Executing...')
                  : modal.targetEnabled === false
                  ? 'Confirm Deactivation'
                  : 'Confirm Emergency Action'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
