import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Download,
  Eye,
  Hourglass,
  Info,
  Pause,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Siren,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api, { authStore } from '../../../services/api';
import {
  ApproveDialog,
  JobControls,
  JobDrawer,
  ReasonDialog,
  RequestDrawer,
  Timeline,
  schedulerApi,
} from './SchedulerPanels';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Notice,
  POLICY_LABELS,
  RiskBadge,
  SchedulerThemeContext,
  Section,
  Stat,
  StatusBadge,
  Tag,
  errorMessage,
  fmtBytes,
  fmtDateTime,
  fmtDuration,
  fmtRelative,
  themeFor,
  useTheme,
} from './schedulerUi';
import PageSectionHeader from '../../common/PageSectionHeader';

/**
 * Scheduler console for the Owner panel ("Scheduled Jobs", variant="owner") and the Developer panel
 * ("Background Jobs", variant="developer"). Every action is authorized again on the server; this component only hides
 * buttons the server says the viewer cannot use.
 */
export default function SchedulerConsole({ variant = 'owner' }) {
  const theme = themeFor(variant);
  const qc = useQueryClient();
  const isDev = variant === 'developer';
  const [params, setParams] = useSearchParams();
  const tabs = isDev
    ? [
        ['dashboard', 'Dashboard'],
        ['approvals', 'Approval requests'],
        ['jobs', 'Job registry'],
        ['history', 'Execution history'],
        ['config', 'Configuration'],
        ['emergency', 'Emergency controls'],
      ]
    : [
        ['dashboard', 'Overview'],
        ['approvals', 'Pending approval'],
        ['jobs', 'Job management'],
        ['history', 'Execution history'],
      ];
  const tab = params.get('tab') || 'dashboard';
  const openRequest = params.get('request');
  const openJob = params.get('job');
  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const navigateTo = (nextTab, extra = {}) => {
    const next = new URLSearchParams();
    if (nextTab && nextTab !== 'dashboard') next.set('tab', nextTab);
    Object.entries(extra).forEach(([k, v]) => {
      if (v) next.set(k, v);
    });
    setParams(next, { replace: true });
  };

  const sched = schedulerApi(variant);
  const overview = useQuery({
    queryKey: ['scheduler', variant, 'overview'],
    queryFn: () => sched.overview(),
    refetchInterval: 30_000,
  });
  const pending = overview.data?.pendingApprovals ?? 0;

  const handleRefreshAll = () => {
    overview.refetch();
    qc.invalidateQueries({ queryKey: ['scheduler', variant] });
  };

  return (
    <SchedulerThemeContext.Provider value={theme}>
      <div className="space-y-6">
        <PageSectionHeader
          icon={CalendarClock}
          title={isDev ? 'Background Jobs' : 'Scheduled Jobs'}
          description={isDev
            ? 'Platform-wide scheduler: job registry, approval requests, execution plans, configuration and emergency controls.'
            : 'Every background job Taxzilla runs, what it does to your data, and the runs that are waiting for your approval. Nothing that needs approval runs without it.'}
          tone={isDev ? 'dark' : 'light'}
          actions={<>
          <Button onClick={handleRefreshAll} disabled={overview.isFetching}>
            <RefreshCw className={`w-4 h-4 ${overview.isFetching ? 'animate-spin' : ''}`} /> Refresh
          </Button>
          </>}
        />

        {overview.data?.executionsHalted ? (
          <Notice tone="bad">
            New executions are halted{overview.data.haltedReason ? `: ${overview.data.haltedReason}` : ''}. Approved runs wait until a Developer resumes them.
          </Notice>
        ) : null}
        {overview.data?.globalJobsPaused ? <Notice tone="warn">All non-critical jobs are paused (Emergency Controls).</Notice> : null}
        {overview.data?.readOnlyMode ? <Notice tone="warn">Read-only mode is on: approved runs that change data are held back.</Notice> : null}

        <nav className={`flex flex-wrap gap-1 p-1 rounded-xl ${theme.tabs} text-xs w-fit`} aria-label="Scheduler sections">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => navigateTo(key)}
              aria-current={tab === key ? 'page' : undefined}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer flex items-center gap-1.5 ${tab === key ? theme.tabActive : theme.tabIdle}`}
            >
              {label}
              {key === 'approvals' && pending > 0 ? (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-black flex items-center justify-center">
                  {pending}
                </span>
              ) : null}
            </button>
          ))}
        </nav>

        {overview.error ? <Notice tone="bad">{errorMessage(overview.error, 'Could not load the scheduler.')}</Notice> : null}

        {tab === 'dashboard' ? (
          <Dashboard
            variant={variant}
            data={overview.data}
            loading={overview.isLoading}
            onOpenJob={(c) => setParam('job', c)}
            onNavigate={navigateTo}
          />
        ) : null}
        {tab === 'approvals' ? <Approvals variant={variant} onOpenRequest={(id) => setParam('request', id)} /> : null}
        {tab === 'jobs' ? <Jobs variant={variant} onOpenJob={(c) => setParam('job', c)} onOpenRequest={(id) => setParam('request', id)} initialStatus={params.get('status') || 'ALL'} /> : null}
        {tab === 'history' ? <History variant={variant} onOpenRequest={(id) => setParam('request', id)} initialStatus={params.get('status') || ''} /> : null}
        {isDev && tab === 'config' ? <Configuration data={overview.data} /> : null}
        {isDev && tab === 'emergency' ? <Emergency data={overview.data} onOpenJobs={() => navigateTo('jobs')} /> : null}

        {openJob ? (
          <JobDrawer code={openJob} variant={variant} onClose={() => setParam('job', null)} onOpenRequest={(id) => setParam('request', id)} />
        ) : null}
        {openRequest ? <RequestDrawer requestId={openRequest} variant={variant} onClose={() => setParam('request', null)} /> : null}
      </div>
    </SchedulerThemeContext.Provider>
  );
}

// ---------------------------------------------------------------- overview / dashboard -----------------------

function Dashboard({ variant, data, loading, onOpenJob, onNavigate }) {
  const t = useTheme();
  const qc = useQueryClient();
  const sched = schedulerApi(variant);
  const isDev = variant === 'developer';
  const [retryingCode, setRetryingCode] = useState(null);
  const [retryFeedback, setRetryFeedback] = useState(null);

  if (loading && !data) return <p className={`text-xs ${t.muted}`}>Loading…</p>;
  if (!data) return null;
  const d = data.dispatcher;
  const db = data.database;
  const rt = data.runtime;

  const handleRetryFailure = async (f) => {
    if (!f?.jobCode || retryingCode) return;
    setRetryingCode(f.jobCode);
    setRetryFeedback(null);
    try {
      const res = await (sched.runNow ? sched.runNow(f.jobCode) : api.dev.jobs.runNow(f.jobCode));
      setRetryFeedback({
        tone: res?.status === 'SUCCESS' || res?.status === 'STARTED' ? 'good' : 'warn',
        text: `Retry of ${f.jobName}: ${res?.status || 'done'}${res?.error ? ` — ${res.error}` : ''}`,
      });
      qc.invalidateQueries({ queryKey: ['scheduler', variant] });
    } catch (e) {
      setRetryFeedback({ tone: 'bad', text: errorMessage(e) });
    } finally {
      setRetryingCode(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Scheduled jobs" value={data.totalJobs} icon={CalendarClock} hint={`${data.approvalRequiredJobs ?? 0} need approval`}
          onClick={() => onNavigate('jobs', { status: 'ALL' })} />
        <Stat label="Active" value={data.activeJobs} icon={PlayCircle} tone="good"
          onClick={() => onNavigate('jobs', { status: 'ACTIVE' })} />
        <Stat label="Paused" value={data.pausedJobs} icon={Pause} tone={data.pausedJobs ? 'warn' : undefined}
          onClick={() => onNavigate('jobs', { status: 'PAUSED' })} />
        <Stat label="Pending approvals" value={data.pendingApprovals} icon={Hourglass} tone={data.pendingApprovals ? 'warn' : undefined}
          hint={data.infoRequested ? `${data.infoRequested} waiting for information` : undefined}
          onClick={() => onNavigate('approvals')} />
        <Stat label="Running now" value={data.runningJobs} icon={Activity} hint={`${data.runningApprovedExecutions ?? 0} approved run(s)`}
          onClick={() => onNavigate('history', { status: 'RUNNING' })} />
        <Stat label="Successful (24 h)" value={data.successfulExecutions24h} icon={CheckCircle2} tone="good"
          onClick={() => onNavigate('history', { status: 'SUCCESS' })} />
        <Stat label="Failed (24 h)" value={data.failedExecutions24h} icon={XCircle} tone={data.failedExecutions24h ? 'bad' : undefined}
          onClick={() => onNavigate('history', { status: 'FAILED' })} />
        <Stat label="Approved, waiting" value={data.approvedWaiting} icon={Clock}
          onClick={() => onNavigate('history', { status: 'APPROVED' })} />
      </div>

      {isDev ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Card className="p-4 space-y-2">
            <div className={`flex items-center justify-between text-xs font-bold ${t.muted}`}>
              <span>Scheduler health</span>
              <StatusBadge status={d?.status} />
            </div>
            <div className={`text-xs ${t.text} space-y-1`}>
              <div>Workers: {d?.activeWorkers ?? 0} active / {d?.workerPoolSize ?? 0} · queue {d?.queuedExecutions ?? 0}</div>
              <div>Last dispatcher tick: {d?.lastTickAt ? fmtRelative(d.lastTickAt) : 'not yet'}</div>
              <div className={`${t.faint} break-all`}>Instance {d?.instanceId || '—'}</div>
              {d?.lastTickError ? <div className="text-rose-500">{d.lastTickError}</div> : null}
              <div>Average run (24 h): {fmtDuration(data.avgExecutionMs24h)}</div>
            </div>
          </Card>
          <Card className="p-4 space-y-2">
            <div className={`flex items-center justify-between text-xs font-bold ${t.muted}`}>
              <span>Database connections</span>
              <Database className="w-4 h-4" aria-hidden="true" />
            </div>
            {db?.available ? (
              <div className={`text-xs ${t.text} space-y-1`}>
                <div className={`text-2xl font-black ${t.title}`}>
                  {db.active}
                  <span className={`text-sm ${t.muted}`}> / {db.max} in use</span>
                </div>
                <div>Idle {db.idle} · total {db.total} · waiting {db.waiting}</div>
              </div>
            ) : (
              <p className={`text-xs ${t.muted}`}>Pool metrics unavailable.</p>
            )}
          </Card>
          <Card className="p-4 space-y-2">
            <div className={`flex items-center justify-between text-xs font-bold ${t.muted}`}>
              <span>Backend process</span>
              <Cpu className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className={`text-xs ${t.text} space-y-1`}>
              <div className={`text-2xl font-black ${t.title}`}>{rt?.processCpuLoad ?? '—'}%<span className={`text-sm ${t.muted}`}> CPU</span></div>
              <div>Heap {fmtBytes(rt?.heapUsedBytes)} / {fmtBytes(rt?.heapMaxBytes)} · {rt?.availableProcessors ?? '—'} cores</div>
              {rt?.totalMemoryBytes ? (
                <div>Host RAM {fmtBytes(rt?.usedMemoryBytes)} / {fmtBytes(rt?.totalMemoryBytes)}</div>
              ) : null}
              <div className={t.faint}>{rt?.note}</div>
            </div>
          </Card>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Section title="Upcoming executions" description="Next fire times from the job triggers. Fixed-delay jobs are estimates.">
          {data.upcoming?.length ? (
            <Card className={`divide-y ${t.divide}`}>
              {data.upcoming.map((u) => (
                <button
                  key={u.code}
                  type="button"
                  onClick={() => onOpenJob(u.code)}
                  className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left ${t.rowHover} cursor-pointer`}
                >
                  <div>
                    <div className={`text-xs font-bold ${t.title}`}>{u.name}</div>
                    <div className={`text-[11px] ${t.muted}`}>
                      {fmtDateTime(u.nextRunAt)} · {fmtRelative(u.nextRunAt)}
                      {u.estimated ? ' (est.)' : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {u.status ? <StatusBadge status={u.status} /> : null}
                    {u.needsApproval ? <Tag tone="warn">Needs approval</Tag> : null}
                    <RiskBadge risk={u.risk} />
                  </div>
                </button>
              ))}
            </Card>
          ) : (
            <EmptyState>No upcoming runs.</EmptyState>
          )}
        </Section>
        {isDev ? (
          <Section title="Recent failures" description="Failed job runs in the last 7 days.">
            {retryFeedback ? <Notice tone={retryFeedback.tone}>{retryFeedback.text}</Notice> : null}
            {data.recentFailures?.length ? (
              <Card className={`divide-y ${t.divide}`}>
                {data.recentFailures.map((f, i) => (
                  <div key={f.runId || i} className="px-4 py-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-bold ${t.title}`}>{f.jobName}</span>
                      <span className={`text-[11px] ${t.faint}`}>{fmtDateTime(f.at)}</span>
                    </div>
                    <div className="text-[11px] text-rose-500 break-words">{f.error}</div>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <Tag tone={f.retryAvailable ? 'good' : 'neutral'}>
                        {f.retryAvailable ? 'Retry available' : 'Manual review required'}
                      </Tag>
                      {f.retryAvailable && f.jobCode ? (
                        <Button onClick={() => handleRetryFailure(f)} disabled={retryingCode === f.jobCode} className="py-1 px-2 text-[11px]">
                          <RotateCcw className="w-3 h-3" /> {retryingCode === f.jobCode ? 'Retrying…' : 'Retry'}
                        </Button>
                      ) : null}
                      {f.jobCode ? (
                        <Button onClick={() => onOpenJob(f.jobCode)} className="py-1 px-2 text-[11px]">
                          <Eye className="w-3 h-3" /> View details
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </Card>
            ) : (
              <EmptyState>No failures in the last 7 days.</EmptyState>
            )}
            {data.discoveredUnregistered ? (
              <Notice tone="warn">{data.discoveredUnregistered} scheduled method(s) are not in the catalog. See the job registry.</Notice>
            ) : null}
          </Section>
        ) : (
          <Section title="How approvals work">
            <Card className={`p-4 text-xs ${t.text} space-y-2`}>
              <p><b>Automatic</b> jobs run on their schedule. Essential jobs (e-mail delivery, alerting, backups) always stay automatic.</p>
              <p><b>Approve every run</b>: each scheduled run waits for an approval and expires if nobody decides before the next run.</p>
              <p><b>Recurring approval</b>: one approval covers scheduled runs for a fixed number of days. Only for low-risk jobs.</p>
              <p><b>One-time</b>: the job runs only when someone requests it and it is approved.</p>
              <p className={t.muted}>High-risk and destructive jobs always need a second person: nobody can approve their own request.</p>
            </Card>
          </Section>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- approvals ----------------------------------

function Approvals({ variant, onOpenRequest }) {
  const t = useTheme();
  const qc = useQueryClient();
  const sched = schedulerApi(variant);
  const isDev = variant === 'developer';
  const [viewFilter, setViewFilter] = useState('OPEN'); // OPEN | DECIDED | ALL
  const [dialog, setDialog] = useState(null);
  const { data, isLoading, error } = useQuery({
    queryKey: ['scheduler', variant, 'requests', viewFilter],
    queryFn: () => sched.requests({ status: viewFilter, size: 50 }),
    refetchInterval: 30_000,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['scheduler', variant] });
  const items = data?.content || [];
  return (
    <Section
      title={isDev ? 'Approval requests' : 'Pending approval'}
      description="Each card explains what the run will do. Approving requires a reason, a confirmation and your password; rejecting requires a reason."
      actions={
        <div className={`flex items-center gap-1 p-1 rounded-xl ${t.tabs} text-xs`}>
          {[
            ['OPEN', 'Pending'],
            ['DECIDED', 'Approval history'],
            ['ALL', 'All'],
          ].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setViewFilter(k)}
              className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${viewFilter === k ? t.tabActive : t.tabIdle}`}
            >
              {lbl}
            </button>
          ))}
        </div>
      }
    >
      {isLoading ? <p className={`text-xs ${t.muted}`}>Loading…</p> : null}
      {error ? <Notice tone="bad">{errorMessage(error)}</Notice> : null}
      {!isLoading && !items.length ? (
        <EmptyState>{viewFilter === 'OPEN' ? 'Nothing is waiting for approval.' : 'No approval records found.'}</EmptyState>
      ) : null}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {items.map((r) => (
          <ApprovalCard key={r.id} r={r} isDev={isDev} onOpen={() => onOpenRequest(r.id)} onAction={(kind) => setDialog({ kind, r })} />
        ))}
      </div>
      {dialog?.kind === 'approve' ? <ApproveDialog request={dialog.r} variant={variant} onDone={refresh} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === 'reject' ? (
        <ReasonDialog
          title={`Reject: ${dialog.r.jobName}`}
          description="The request is closed and the job will not run for it."
          confirmLabel="Reject"
          danger
          onSubmit={async (reason) => {
            await sched.reject(dialog.r.id, reason);
            refresh();
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'info' ? (
        <ReasonDialog
          title="Request more information"
          label="Question for the requester"
          confirmLabel="Send question"
          onSubmit={async (q) => {
            await sched.requestInfo(dialog.r.id, q);
            refresh();
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </Section>
  );
}

function ApprovalCard({ r, isDev, onOpen, onAction }) {
  const t = useTheme();
  const plan = r.plan || {};
  const a = r.actions || {};
  const duration = plan.duration || {};
  const expiresSoon = r.approvalExpiresAt && new Date(r.approvalExpiresAt).getTime() - Date.now() < 3_600_000;
  return (
    <Card className="p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className={`text-sm font-black ${t.title}`}>{r.jobName}</h3>
          <p className={`text-xs ${t.muted} mt-0.5`}>{r.jobSummary}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <StatusBadge status={r.status} />
          <RiskBadge risk={r.risk} />
        </div>
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
        <Row label="Requested by">{r.requestedByRole === 'SYSTEM' ? 'The job’s schedule' : `${r.requestedByEmail} (${r.requestedByRole})`}</Row>
        <Row label="Requested">{fmtDateTime(r.createdAt)}</Row>
        <Row label="Run at">{fmtDateTime(r.scheduledFor)}</Row>
        <Row label="Decide before">
          <span className={expiresSoon ? 'text-amber-500 font-bold' : ''}>{fmtDateTime(r.approvalExpiresAt)} ({fmtRelative(r.approvalExpiresAt)})</span>
        </Row>
        <Row label="Reason" wide>{r.reason}</Row>
        <Row label="Approval type">{r.requestType === 'RECURRING_AUTHORIZATION' ? 'Recurring' : 'One execution'}</Row>
        <Row label="Duration">{duration.available ? `~${fmtDuration(duration.averageMs)} (p95 ${fmtDuration(duration.p95Ms)})` : 'Unavailable'}</Row>
        <Row label="Data affected" wide>{(plan.affectedResources || []).map((x) => x.resource).join(', ') || '—'}</Row>
        <Row label="Impact" wide>
          <span className="inline-flex flex-wrap gap-1">
            {plan.deletesData ? <Tag tone="bad">Deletes data</Tag> : null}
            {plan.modifiesData ? <Tag tone="warn">Changes data</Tag> : <Tag tone="good">Read-only</Tag>}
            {plan.externalEffects ? <Tag tone="warn">Sends e-mail / external</Tag> : null}
          </span>
        </Row>
        <Row label="Reversible?" wide>{plan.reversibility}</Row>
        <Row label="If it fails" wide>{plan.failureBehaviour}</Row>
        <Row label="CPU / memory" wide>{plan.resourceUsage || 'Not measured'}</Row>
        {isDev && r.parameters ? (
          <Row label="Parameters" wide>
            <code className={`text-[11px] ${t.faint} break-all`}>{JSON.stringify(r.parameters)}</code>
          </Row>
        ) : null}
        {r.infoRequest ? <Row label="Question asked" wide>{r.infoRequest}</Row> : null}
        {r.decision ? (
          <Row label="Decision" wide>
            {r.decision.decision} by {r.decision.approverEmail} ({r.decision.approverRole}) on {fmtDateTime(r.decision.decidedAt)} — “{r.decision.reason}”
          </Row>
        ) : null}
      </dl>

      {a.selfApprovalBlocked ? <Notice tone="warn">You opened this request; a second person must approve it.</Notice> : null}
      {a.developerApprovalRequired && !isDev ? <Notice tone="info">Only a Developer can approve this job.</Notice> : null}

      <div className="flex flex-wrap gap-2 pt-1">
        {a.canApprove ? (
          <Button kind="primary" onClick={() => onAction('approve')}>
            <CheckCircle2 className="w-4 h-4" /> Approve
          </Button>
        ) : null}
        {a.canReject ? (
          <Button kind="danger" onClick={() => onAction('reject')}>
            <XCircle className="w-4 h-4" /> Reject
          </Button>
        ) : null}
        {a.canRequestInfo ? (
          <Button onClick={() => onAction('info')}>
            <Info className="w-4 h-4" /> Request more information
          </Button>
        ) : null}
        <Button onClick={onOpen}>
          <Eye className="w-4 h-4" /> View full execution plan
        </Button>
      </div>
    </Card>
  );
}

function Row({ label, children, wide }) {
  const t = useTheme();
  return (
    <div className={wide ? 'sm:col-span-2' : ''}>
      <dt className={`inline font-bold ${t.muted}`}>{label}: </dt>
      <dd className={`inline ${t.text}`}>{children}</dd>
    </div>
  );
}

// ---------------------------------------------------------------- jobs ---------------------------------------

function Jobs({ variant, onOpenJob, onOpenRequest, initialStatus = 'ALL' }) {
  const t = useTheme();
  const sched = schedulerApi(variant);
  const isDev = variant === 'developer';
  const [q, setQ] = useState('');
  const [status, setStatus] = useState(initialStatus || 'ALL');
  const [category, setCategory] = useState('ALL');
  const [policy, setPolicy] = useState('ALL');

  useEffect(() => {
    setStatus(initialStatus || 'ALL');
  }, [initialStatus]);

  const { data: jobs = [], isLoading, error } = useQuery({
    queryKey: ['scheduler', variant, 'jobs'],
    queryFn: () => sched.jobs(),
    refetchInterval: (query) => (query.state.data?.some((j) => j.currentlyRunning) ? 3_000 : 60_000),
  });
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ['scheduler', variant] });
  const columns = isDev ? 8 : 7;
  const categories = useMemo(() => [...new Set(jobs.map((j) => j.categoryLabel).filter(Boolean))].sort(), [jobs]);
  const filtered = jobs.filter((j) => {
    const text = `${j.name} ${j.code} ${j.summary || ''}`.toLowerCase();
    if (q && !text.includes(q.toLowerCase().trim())) return false;
    if (status !== 'ALL' && j.status !== status) return false;
    if (category !== 'ALL' && j.categoryLabel !== category) return false;
    if (policy !== 'ALL' && j.approvalPolicy !== policy) return false;
    return true;
  });
  return (
    <Section
      title={isDev ? 'Job registry' : 'Job management'}
      description={
        isDev
          ? 'Run, stop, pause or reschedule any job here. Open a job for its plan, limits, history and the enable or disable switch.'
          : 'Open a job to see its full plan, pause or resume it, change its approval policy or request a run.'
      }
    >
      <div className="flex flex-col md:flex-row gap-2">
        <div className="relative flex-1">
          <Search className={`absolute left-3 top-2.5 w-4 h-4 ${t.faint}`} aria-hidden="true" />
          <input aria-label="Search jobs" placeholder="Search jobs" className={`${t.input} pl-9`} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select aria-label="Status filter" className={`${t.input} md:w-40`} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="ALL">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PAUSED">Paused</option>
          {isDev ? <option value="DISABLED">Disabled</option> : null}
          {isDev ? <option value="INFRASTRUCTURE">Infrastructure</option> : null}
          {isDev ? <option value="DISCOVERED">Discovered</option> : null}
          {isDev ? <option value="ORPHANED">Orphaned</option> : null}
        </select>
        <select aria-label="Category filter" className={`${t.input} md:w-52`} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="ALL">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select aria-label="Policy filter" className={`${t.input} md:w-48`} value={policy} onChange={(e) => setPolicy(e.target.value)}>
          <option value="ALL">All policies</option>
          {Object.entries(POLICY_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </div>
      {error ? <Notice tone="bad">{errorMessage(error)}</Notice> : null}
      <Card className="overflow-x-auto">
        <table className="w-full text-xs min-w-[880px]">
          <thead className={t.th}>
            <tr>
              <th className="px-4 py-2.5 text-left font-bold">Job</th>
              <th className="px-3 py-2.5 text-left font-bold">Schedule</th>
              <th className="px-3 py-2.5 text-left font-bold">Policy</th>
              <th className="px-3 py-2.5 text-left font-bold">Risk</th>
              <th className="px-3 py-2.5 text-left font-bold">Last run</th>
              <th className="px-3 py-2.5 text-left font-bold">Next run</th>
              <th className="px-3 py-2.5 text-right font-bold">Fails 24 h</th>
              {isDev ? <th className="px-3 py-2.5 text-left font-bold">Actions</th> : null}
            </tr>
          </thead>
          <tbody className={`divide-y ${t.divide}`}>
            {isLoading ? (
              <tr><td colSpan={columns} className={`px-4 py-6 text-center ${t.muted}`}>Loading…</td></tr>
            ) : null}
            {filtered.map((j) => {
              const clickable = !['DISCOVERED', 'ORPHANED', 'INFRASTRUCTURE'].includes(j.status);
              return (
                <tr
                  key={j.code}
                  className={`${clickable ? `${t.rowHover} cursor-pointer` : ''}`}
                  onClick={() => clickable && onOpenJob(j.code)}
                  tabIndex={clickable ? 0 : -1}
                  onKeyDown={(e) => clickable && (e.key === 'Enter' || e.key === ' ') && onOpenJob(j.code)}
                >
                  <td className="px-4 py-3 align-top">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`font-bold ${t.title}`}>{j.name}</span>
                      <StatusBadge status={j.status} />
                      {j.currentlyRunning ? <Tag tone="info">{j.stopping ? 'Stopping' : 'Running'}</Tag> : null}
                      {j.openRequests ? <Tag tone="warn">{j.openRequests} pending</Tag> : null}
                    </div>
                    <div className={`mt-0.5 ${t.muted} line-clamp-2 max-w-md`}>{j.summary}</div>
                    <div className={`mt-0.5 text-[11px] ${t.faint}`}>{j.categoryLabel}{isDev ? ` · ${j.code}` : ''}</div>
                  </td>
                  <td className={`px-3 py-3 align-top ${t.text} max-w-[200px]`}>{j.schedule || '—'}</td>
                  <td className="px-3 py-3 align-top">
                    {j.approvalPolicy ? <Tag tone={j.approvalPolicy === 'AUTOMATIC' ? 'neutral' : 'info'}>{POLICY_LABELS[j.approvalPolicy]}</Tag> : '—'}
                    {j.recommendedPolicy && j.recommendedPolicy !== j.approvalPolicy ? (
                      <div className={`mt-1 text-[10px] ${t.faint}`}>Recommended: {POLICY_LABELS[j.recommendedPolicy]}</div>
                    ) : null}
                  </td>
                  <td className="px-3 py-3 align-top"><RiskBadge risk={j.risk} /></td>
                  <td className="px-3 py-3 align-top">
                    <StatusBadge status={j.lastStatus} />
                    <div className={`mt-1 text-[11px] ${t.faint}`}>{j.lastRunAt ? fmtRelative(j.lastRunAt) : ''}</div>
                  </td>
                  <td className={`px-3 py-3 align-top ${t.text}`}>
                    {j.nextRunAt ? fmtRelative(j.nextRunAt) : '—'}
                    {j.nextRunNeedsApproval && j.nextRunAt ? <div className="text-[10px] text-amber-500">needs approval</div> : null}
                  </td>
                  <td className={`px-3 py-3 align-top text-right font-bold ${j.failures24h ? 'text-rose-500' : t.muted}`}>{j.failures24h ?? '—'}</td>
                  {isDev ? (
                    <td className="px-3 py-3 align-top min-w-[250px]">
                      {j.tracked
                        ? <JobControls job={j} variant={variant} onChanged={refresh} onOpenRequest={onOpenRequest} compact />
                        : <span className={t.faint}>{j.status === 'INFRASTRUCTURE' ? 'Always on' : '—'}</span>}
                    </td>
                  ) : null}
                </tr>
              );
            })}
            {!isLoading && !filtered.length ? (
              <tr><td colSpan={columns} className={`px-4 py-6 text-center ${t.muted}`}>No jobs match the filters.</td></tr>
            ) : null}
          </tbody>
        </table>
      </Card>
    </Section>
  );
}

// ---------------------------------------------------------------- history ------------------------------------

function History({ variant, onOpenRequest, initialStatus = '' }) {
  const t = useTheme();
  const sched = schedulerApi(variant);
  const isDev = variant === 'developer';
  const [mode, setMode] = useState('requests'); // requests | runs
  const [status, setStatus] = useState(initialStatus || '');
  const [jobCode, setJobCode] = useState('ALL');
  const [q, setQ] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(0);
  const [exportError, setExportError] = useState(null);

  useEffect(() => {
    setStatus(initialStatus || '');
    setPage(0);
  }, [initialStatus]);

  const { data: jobsList = [] } = useQuery({
    queryKey: ['scheduler', variant, 'jobs'],
    queryFn: () => sched.jobs(),
  });

  const queryParams = {
    status: status || undefined,
    jobCode: jobCode !== 'ALL' ? jobCode : undefined,
    q: q.trim() || undefined,
    from: fromDate ? new Date(`${fromDate}T00:00:00Z`).toISOString() : undefined,
    to: toDate ? new Date(`${toDate}T23:59:59Z`).toISOString() : undefined,
    sort,
    page,
    size: 25,
  };

  const { data, isLoading, error } = useQuery({
    queryKey: ['scheduler', variant, mode, status, jobCode, q, fromDate, toDate, sort, page],
    queryFn: () => (mode === 'runs' && sched.runs ? sched.runs(queryParams) : sched.requests(queryParams)),
    placeholderData: (prev) => prev,
  });

  const rows = data?.content || [];

  const handleExport = async () => {
    if (!sched.exportUrl) return;
    setExportError(null);
    try {
      const url = sched.exportUrl({ ...queryParams, mode });
      const token = authStore.getToken();
      const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `scheduler_${mode}_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (e) {
      setExportError(errorMessage(e));
    }
  };

  return (
    <Section
      title="Execution history"
      description="Filterable audit of approval requests and background job runs with CSV export."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className={`flex items-center gap-1 p-1 rounded-xl ${t.tabs} text-xs`}>
            <button
              type="button"
              onClick={() => { setMode('requests'); setPage(0); }}
              className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${mode === 'requests' ? t.tabActive : t.tabIdle}`}
            >
              Approval requests
            </button>
            <button
              type="button"
              onClick={() => { setMode('runs'); setPage(0); }}
              className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${mode === 'runs' ? t.tabActive : t.tabIdle}`}
            >
              All job runs
            </button>
          </div>
          {sched.exportUrl ? (
            <Button onClick={handleExport}>
              <Download className="w-4 h-4" /> Export CSV
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
        <div className="relative lg:col-span-2">
          <Search className={`absolute left-3 top-2.5 w-4 h-4 ${t.faint}`} aria-hidden="true" />
          <input aria-label="Search executions" placeholder="Search job, reason, email, error..." className={`${t.input} pl-9`} value={q}
            onChange={(e) => { setQ(e.target.value); setPage(0); }} />
        </div>
        <select aria-label="Filter by job" className={t.input} value={jobCode} onChange={(e) => { setJobCode(e.target.value); setPage(0); }}>
          <option value="ALL">All jobs</option>
          {jobsList.filter((j) => j.tracked !== false).map((j) => (
            <option key={j.code} value={j.code}>{j.name}</option>
          ))}
        </select>
        <select aria-label="Filter by status" className={t.input} value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}>
          <option value="">All statuses</option>
          {mode === 'requests' ? (
            <>
              <option value="OPEN">Waiting for decision</option>
              <option value="ACTIVE">Approved or running</option>
              <option value="APPROVED">Approved (waiting)</option>
              <option value="RUNNING">Running</option>
              <option value="FINISHED">Finished</option>
              <option value="SUCCESS">Succeeded</option>
              <option value="FAILED">Failed</option>
              <option value="REJECTED">Rejected</option>
              <option value="EXPIRED">Expired</option>
              <option value="INVALIDATED">Invalidated</option>
              <option value="TIMED_OUT">Timed out</option>
              <option value="CANCELLED">Cancelled</option>
            </>
          ) : (
            <>
              <option value="RUNNING">Running</option>
              <option value="SUCCESS">Succeeded</option>
              <option value="FAILED">Failed</option>
            </>
          )}
        </select>
        <input aria-label="From date" type="date" className={t.input} value={fromDate} onChange={(e) => { setFromDate(e.target.value); setPage(0); }} />
        <div className="flex gap-2">
          <input aria-label="To date" type="date" className={t.input} value={toDate} onChange={(e) => { setToDate(e.target.value); setPage(0); }} />
          <select aria-label="Sort order" className={`${t.input} w-28`} value={sort} onChange={(e) => { setSort(e.target.value); setPage(0); }}>
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
          </select>
        </div>
      </div>

      {error ? <Notice tone="bad">{errorMessage(error)}</Notice> : null}
      {exportError ? <Notice tone="bad">{exportError}</Notice> : null}

      <Card className="overflow-x-auto">
        {mode === 'requests' ? (
          <table className="w-full text-xs min-w-[760px]">
            <thead className={t.th}>
              <tr>
                <th className="px-4 py-2.5 text-left font-bold">Job</th>
                <th className="px-3 py-2.5 text-left font-bold">Status</th>
                <th className="px-3 py-2.5 text-left font-bold">Requested</th>
                <th className="px-3 py-2.5 text-left font-bold">Decision</th>
                <th className="px-3 py-2.5 text-left font-bold">Finished</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${t.divide}`}>
              {isLoading ? <tr><td colSpan={5} className={`px-4 py-6 text-center ${t.muted}`}>Loading…</td></tr> : null}
              {rows.map((r) => (
                <tr key={r.id} className={`${t.rowHover} cursor-pointer`} onClick={() => onOpenRequest(r.id)} tabIndex={0}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onOpenRequest(r.id)}>
                  <td className="px-4 py-2.5">
                    <div className={`font-bold ${t.title}`}>{r.jobName}</div>
                    <div className={`text-[11px] ${t.faint}`}>
                      {r.requestType === 'RECURRING_AUTHORIZATION' ? 'Recurring authorization' : r.source === 'SCHEDULE' ? 'Scheduled run' : 'Manual request'}
                      {r.attempts ? ` · ${r.attempts} attempt(s)` : ''}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusBadge status={r.status} />
                    {r.errorMessage && isDev ? <div className="mt-1 text-[11px] text-rose-500 max-w-xs truncate">{r.errorMessage}</div> : null}
                  </td>
                  <td className={`px-3 py-2.5 ${t.text}`}>
                    {fmtDateTime(r.createdAt)}
                    <div className={`text-[11px] ${t.faint}`}>{r.requestedByRole === 'SYSTEM' ? 'Schedule' : r.requestedByEmail}</div>
                  </td>
                  <td className={`px-3 py-2.5 ${t.text}`}>
                    {r.decision ? `${r.decision.decision.toLowerCase()} by ${r.decision.approverRole}` : '—'}
                  </td>
                  <td className={`px-3 py-2.5 ${t.text}`}>{fmtDateTime(r.finishedAt)}</td>
                </tr>
              ))}
              {!isLoading && !rows.length ? <tr><td colSpan={5} className={`px-4 py-6 text-center ${t.muted}`}>No requests match the filters.</td></tr> : null}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-xs min-w-[760px]">
            <thead className={t.th}>
              <tr>
                <th className="px-4 py-2.5 text-left font-bold">Job</th>
                <th className="px-3 py-2.5 text-left font-bold">Status</th>
                <th className="px-3 py-2.5 text-left font-bold">Trigger</th>
                <th className="px-3 py-2.5 text-left font-bold">Started</th>
                <th className="px-3 py-2.5 text-left font-bold">Finished</th>
                <th className="px-3 py-2.5 text-right font-bold">Duration</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${t.divide}`}>
              {isLoading ? <tr><td colSpan={6} className={`px-4 py-6 text-center ${t.muted}`}>Loading…</td></tr> : null}
              {rows.map((run) => (
                <tr key={run.id} className={t.rowHover}>
                  <td className="px-4 py-2.5">
                    <div className={`font-bold ${t.title}`}>{run.jobName}</div>
                    <div className={`text-[11px] ${t.faint}`}>{run.jobCode}</div>
                    {run.error && isDev ? <div className="mt-1 text-[11px] text-rose-500 break-words max-w-md">{run.error}</div> : null}
                  </td>
                  <td className="px-3 py-2.5"><StatusBadge status={run.status} /></td>
                  <td className={`px-3 py-2.5 ${t.muted}`}>{String(run.trigger || 'schedule').replace(/_/g, ' ')}</td>
                  <td className={`px-3 py-2.5 ${t.text}`}>{fmtDateTime(run.startedAt)}</td>
                  <td className={`px-3 py-2.5 ${t.text}`}>{fmtDateTime(run.finishedAt)}</td>
                  <td className={`px-3 py-2.5 text-right ${t.text}`}>{fmtDuration(run.durationMs)}</td>
                </tr>
              ))}
              {!isLoading && !rows.length ? <tr><td colSpan={6} className={`px-4 py-6 text-center ${t.muted}`}>No job runs match the filters.</td></tr> : null}
            </tbody>
          </table>
        )}
      </Card>
      {data && data.totalPages > 1 ? (
        <div className="flex items-center justify-end gap-2 text-xs">
          <Button onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}>Previous</Button>
          <span className={t.muted}>Page {page + 1} of {data.totalPages}</span>
          <Button onClick={() => setPage((p) => p + 1)} disabled={page + 1 >= data.totalPages}>Next</Button>
        </div>
      ) : null}
    </Section>
  );
}

// ---------------------------------------------------------------- developer: configuration ------------------

const DEFAULT_CONFIG = {
  schedulerEnabled: true,
  approvalTtlMinutes: 1440,
  recurringMaxDays: 30,
  workerConcurrency: 2,
  maxConcurrentJobs: 8,
  queueCapacity: 100,
  defaultTimeoutSeconds: 300,
  defaultMaxRetries: 1,
  defaultRetryBackoffSeconds: 60,
  schedulerTimezone: 'Asia/Kolkata',
  allowSelfApprovalHighRisk: false,
};

function Configuration({ data }) {
  const t = useTheme();
  const qc = useQueryClient();
  const s = data?.settings;
  const [form, setForm] = useState(null);
  const [dialog, setDialog] = useState(false);
  const [validationError, setValidationError] = useState(null);
  if (!s) return <p className={`text-xs ${t.muted}`}>Loading…</p>;
  const values = form || {
    schedulerEnabled: s.schedulerEnabled !== false,
    approvalTtlMinutes: s.approvalTtlMinutes ?? 1440,
    recurringMaxDays: s.recurringMaxDays ?? 30,
    workerConcurrency: s.workerConcurrency ?? 2,
    maxConcurrentJobs: s.maxConcurrentJobs ?? 8,
    queueCapacity: s.queueCapacity ?? 100,
    defaultTimeoutSeconds: s.defaultTimeoutSeconds ?? 300,
    defaultMaxRetries: s.defaultMaxRetries ?? 1,
    defaultRetryBackoffSeconds: s.defaultRetryBackoffSeconds ?? 60,
    schedulerTimezone: s.schedulerTimezone || 'Asia/Kolkata',
    allowSelfApprovalHighRisk: Boolean(s.allowSelfApprovalHighRisk),
  };
  const set = (k, v) => {
    setValidationError(null);
    setForm({ ...values, [k]: v });
  };
  const validateAndOpenSave = () => {
    if (values.approvalTtlMinutes < 5 || values.approvalTtlMinutes > 10080) return setValidationError('Approval deadline must be between 5 and 10080 minutes.');
    if (values.recurringMaxDays < 1 || values.recurringMaxDays > 90) return setValidationError('Recurring approval max must be between 1 and 90 days.');
    if (values.workerConcurrency < 1 || values.workerConcurrency > 8) return setValidationError('Worker concurrency must be between 1 and 8.');
    if (values.maxConcurrentJobs < 1 || values.maxConcurrentJobs > 32) return setValidationError('Max concurrent jobs must be between 1 and 32.');
    if (values.queueCapacity < 10 || values.queueCapacity > 1000) return setValidationError('Queue capacity must be between 10 and 1000.');
    if (values.defaultTimeoutSeconds < 10 || values.defaultTimeoutSeconds > 86400) return setValidationError('Default timeout must be between 10 and 86400 seconds.');
    if (values.defaultMaxRetries < 0 || values.defaultMaxRetries > 5) return setValidationError('Default max retries must be between 0 and 5.');
    if (values.defaultRetryBackoffSeconds < 10 || values.defaultRetryBackoffSeconds > 3600) return setValidationError('Default retry interval must be between 10 and 3600 seconds.');
    setDialog(true);
  };
  return (
    <Section title="Scheduler configuration" description="Applies platform-wide. Changes are validated, require step-up verification, and are audited.">
      <Card className="p-5 space-y-4 max-w-3xl">
        <label className={`flex items-center gap-2 text-xs font-bold ${t.text} cursor-pointer`}>
          <input type="checkbox" className="accent-[#753C8D]" checked={values.schedulerEnabled} onChange={(e) => set('schedulerEnabled', e.target.checked)} />
          <span>Scheduler Dispatcher Enabled (uncheck to halt dispatching approved runs)</span>
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field label="Worker concurrency" htmlFor="cfg-workers" hint="1 – 8 workers per instance">
            <input id="cfg-workers" type="number" min={1} max={8} className={t.input} value={values.workerConcurrency} onChange={(e) => set('workerConcurrency', Number(e.target.value))} />
          </Field>
          <Field label="Max concurrent jobs" htmlFor="cfg-maxjobs" hint="1 – 32 cluster-wide">
            <input id="cfg-maxjobs" type="number" min={1} max={32} className={t.input} value={values.maxConcurrentJobs} onChange={(e) => set('maxConcurrentJobs', Number(e.target.value))} />
          </Field>
          <Field label="Queue capacity" htmlFor="cfg-queue" hint="10 – 1000 pending runs">
            <input id="cfg-queue" type="number" min={10} max={1000} className={t.input} value={values.queueCapacity} onChange={(e) => set('queueCapacity', Number(e.target.value))} />
          </Field>
          <Field label="Approval deadline (minutes)" htmlFor="cfg-ttl" hint="5 – 10080">
            <input id="cfg-ttl" type="number" min={5} max={10080} className={t.input} value={values.approvalTtlMinutes} onChange={(e) => set('approvalTtlMinutes', Number(e.target.value))} />
          </Field>
          <Field label="Recurring approval max (days)" htmlFor="cfg-rec" hint="1 – 90">
            <input id="cfg-rec" type="number" min={1} max={90} className={t.input} value={values.recurringMaxDays} onChange={(e) => set('recurringMaxDays', Number(e.target.value))} />
          </Field>
          <Field label="Scheduler timezone" htmlFor="cfg-tz" hint="Used for cron calculations">
            <select id="cfg-tz" className={t.input} value={values.schedulerTimezone} onChange={(e) => set('schedulerTimezone', e.target.value)}>
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="UTC">UTC</option>
              <option value="America/New_York">America/New_York</option>
              <option value="Europe/London">Europe/London</option>
              <option value="Asia/Singapore">Asia/Singapore</option>
            </select>
          </Field>
          <Field label="Default timeout (seconds)" htmlFor="cfg-timeout" hint="10 – 86400">
            <input id="cfg-timeout" type="number" min={10} max={86400} className={t.input} value={values.defaultTimeoutSeconds} onChange={(e) => set('defaultTimeoutSeconds', Number(e.target.value))} />
          </Field>
          <Field label="Default max retries" htmlFor="cfg-retries" hint="0 – 5">
            <input id="cfg-retries" type="number" min={0} max={5} className={t.input} value={values.defaultMaxRetries} onChange={(e) => set('defaultMaxRetries', Number(e.target.value))} />
          </Field>
          <Field label="Default retry interval (s)" htmlFor="cfg-backoff" hint="10 – 3600">
            <input id="cfg-backoff" type="number" min={10} max={3600} className={t.input} value={values.defaultRetryBackoffSeconds} onChange={(e) => set('defaultRetryBackoffSeconds', Number(e.target.value))} />
          </Field>
        </div>

        <label className={`flex items-start gap-2 text-xs ${t.text} cursor-pointer`}>
          <input type="checkbox" className="mt-0.5 accent-[#753C8D]" checked={values.allowSelfApprovalHighRisk} onChange={(e) => set('allowSelfApprovalHighRisk', e.target.checked)} />
          <span>Allow requesters to approve their own <b>high-risk</b> requests. Destructive jobs always need a second person.</span>
        </label>
        {validationError ? <Notice tone="bad">{validationError}</Notice> : null}
        <div className={`text-[11px] ${t.faint}`}>Last changed {fmtDateTime(s.updatedAt)} · version {s.version ?? 0}</div>
        <div className="flex flex-wrap gap-2">
          <Button kind="primary" disabled={!form} onClick={validateAndOpenSave}>Save settings</Button>
          <Button onClick={() => { setValidationError(null); setForm({ ...DEFAULT_CONFIG }); }}>Reset to defaults</Button>
          {form ? <Button onClick={() => { setValidationError(null); setForm(null); }}>Discard changes</Button> : null}
        </div>
      </Card>

      <Section title="Configuration change history" description="Recent audited scheduler configuration updates.">
        <Card className="p-4">
          <Timeline events={data?.configHistory || []} />
        </Card>
      </Section>

      {dialog ? (
        <ReasonDialog
          title="Save scheduler settings"
          confirmLabel="Save"
          needsStepUp
          onSubmit={async (reason, token) => {
            await schedulerApi('developer').updateSettings({ ...values, expectedVersion: s.version, reason }, token);
            setForm(null);
            qc.invalidateQueries({ queryKey: ['scheduler', 'developer'] });
          }}
          onClose={() => setDialog(false)}
        />
      ) : null}
    </Section>
  );
}

// ---------------------------------------------------------------- developer: emergency ----------------------

function Emergency({ data, onOpenJobs }) {
  const t = useTheme();
  const qc = useQueryClient();
  const sched = schedulerApi('developer');
  const [dialog, setDialog] = useState(null);
  const [result, setResult] = useState(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['scheduler', 'developer'] });
  const halted = Boolean(data?.executionsHalted);
  const paused = Boolean(data?.globalJobsPaused);
  const activeList = data?.activeExecutions || [];
  const pendingList = data?.pendingQueue || [];

  const controls = [
    {
      key: 'halt',
      icon: ShieldAlert,
      title: halted ? 'Resume dispatcher executions' : 'Disable scheduler dispatching',
      text: 'Approved runs do not start while disabled. Runs already in progress finish normally; nothing is interrupted mid-transaction.',
      action: halted ? 'Resume dispatching' : 'Disable dispatching',
      danger: !halted,
      run: (reason, token) => sched.haltExecutions(!halted, reason, token),
    },
    {
      key: 'pause',
      icon: Pause,
      title: paused ? 'Resume all background jobs' : 'Pause all background jobs',
      text: 'Global pause: every tracked non-critical job (excluding health checks & backups) is skipped until resumed.',
      action: paused ? 'Resume jobs' : 'Pause all jobs',
      danger: !paused,
      run: (reason, token) => sched.pauseNonCritical(!paused, reason, token),
    },
    {
      key: 'cancel',
      icon: XCircle,
      title: 'Cancel pending jobs',
      text: 'Cancels every request waiting for approval or approved but not started, and revokes recurring approvals.',
      action: 'Cancel all pending',
      danger: true,
      run: async (reason, token) => {
        const res = await sched.cancelPending(reason, token);
        setResult(`${res?.cancelled ?? 0} pending request(s) cancelled.`);
      },
    },
    {
      key: 'stop',
      icon: Siren,
      title: 'Stop eligible running jobs',
      text: 'Sends a safe cooperative interrupt signal to running worker threads without forcibly terminating database transactions.',
      action: 'Stop running jobs',
      danger: true,
      run: async (reason, token) => {
        const res = await sched.stopRunning(reason, token);
        setResult(`Signalled safe cooperative stop to ${res?.stopped ?? 0} active worker(s).`);
      },
    },
    {
      key: 'recover',
      icon: RotateCcw,
      title: 'Emergency recovery',
      text: 'Clears orphaned RUNNING states left after a crash, resumes dispatching, and clears the global job pause.',
      action: 'Run emergency recovery',
      danger: false,
      run: async (reason, token) => {
        const res = await sched.recoverEmergency(reason, token);
        setResult(`Recovered ${res?.recovered ?? 0} orphaned run(s) and restored normal dispatching.`);
      },
    },
  ];
  const active = controls.find((c) => c.key === dialog);
  return (
    <Section title="Emergency controls" description="All controls explain impact before execution, require a reason and step-up verification, and notify Owners via the audit trail.">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {controls.map((c) => (
          <Card key={c.key} className="p-4 flex flex-col gap-3">
            <div className={`flex items-center gap-2 text-sm font-black ${t.title}`}>
              <c.icon className="w-4 h-4 text-[#753C8D]" aria-hidden="true" /> {c.title}
            </div>
            <div className={`text-xs ${t.muted} flex-1`}>{c.text}</div>
            <Button kind={c.danger ? 'danger' : 'primary'} onClick={() => setDialog(c.key)}>
              <Siren className="w-4 h-4" /> {c.action}
            </Button>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 space-y-2">
          <div className={`flex items-center justify-between text-xs font-black ${t.title}`}>
            <span>Active jobs ({activeList.length})</span>
            <StatusBadge status={data?.dispatcher?.status} />
          </div>
          {activeList.length ? (
            <div className={`divide-y ${t.divide} text-xs`}>
              {activeList.map((a) => (
                <div key={a.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className={`font-bold ${t.title}`}>{a.jobCode}</div>
                    <div className={`text-[11px] ${t.faint}`}>{a.type} · {a.claimedBy}</div>
                  </div>
                  <span className={t.muted}>{fmtRelative(a.startedAt)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className={`text-xs ${t.muted}`}>No jobs currently executing.</p>
          )}
        </Card>

        <Card className="p-4 space-y-2">
          <div className={`flex items-center justify-between text-xs font-black ${t.title}`}>
            <span>Pending jobs ({pendingList.length})</span>
            <Button onClick={onOpenJobs} className="py-1 px-2 text-[11px]">Open job registry</Button>
          </div>
          {pendingList.length ? (
            <div className={`divide-y ${t.divide} text-xs max-h-48 overflow-y-auto`}>
              {pendingList.map((p) => (
                <div key={p.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className={`font-bold ${t.title}`}>{p.jobCode}</div>
                    <div className={`text-[11px] ${t.faint}`}>{p.requesterEmail || 'Schedule'} · {fmtDateTime(p.scheduledFor)}</div>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
              ))}
            </div>
          ) : (
            <p className={`text-xs ${t.muted}`}>No pending or queued requests.</p>
          )}
        </Card>
      </div>

      <Card className="p-4 text-xs space-y-1">
        <div className={`flex items-center gap-2 font-black ${t.title}`}>
          <Activity className="w-4 h-4" aria-hidden="true" /> Scheduler health
        </div>
        <div className={t.text}>
          Status <StatusBadge status={data?.dispatcher?.status} /> · last tick {data?.dispatcher?.lastTickAt ? fmtRelative(data.dispatcher.lastTickAt) : 'not yet'} · workers {data?.dispatcher?.activeWorkers}/{data?.dispatcher?.workerPoolSize}
        </div>
        {data?.dispatcher?.lastTickError ? <div className="text-rose-500">{data.dispatcher.lastTickError}</div> : null}
      </Card>

      <Section title="Emergency action history" description="Immutable audit trail of platform-wide scheduler emergency actions.">
        <Card className="p-4">
          <Timeline events={data?.emergencyHistory || []} />
        </Card>
      </Section>

      {result ? <Notice tone="good">{result}</Notice> : null}
      {!data ? <Notice tone="warn"><AlertTriangle className="inline w-3.5 h-3.5" /> Status unavailable.</Notice> : null}
      {active ? (
        <ReasonDialog
          title={active.title}
          description={active.text}
          confirmLabel={active.action}
          danger={active.danger}
          needsStepUp
          onSubmit={async (reason, token) => {
            await active.run(reason, token);
            refresh();
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </Section>
  );
}
