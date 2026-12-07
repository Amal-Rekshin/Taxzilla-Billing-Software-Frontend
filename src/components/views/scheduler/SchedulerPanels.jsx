import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CalendarClock, CheckCircle2, Clock, Database, Eye, Info, Lock, Pause, Play, PlayCircle, RefreshCw, ShieldAlert, Square, XCircle } from 'lucide-react';
import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../../services/api';
import {
  Button,
  Drawer,
  EmptyState,
  Field,
  Modal,
  Notice,
  POLICY_LABELS,
  RiskBadge,
  StatusBadge,
  Tag,
  errorMessage,
  fmtDateTime,
  fmtDuration,
  fmtRelative,
  useTheme,
} from './schedulerUi';

/* Dialogs and detail drawers shared by the Owner and Developer scheduler consoles. */

export const schedulerApi = (variant) => (variant === 'developer' ? api.dev.scheduler : api.owner.scheduler);

async function stepUpToken(password) {
  const res = await api.auth.stepUp({ password });
  const token = res?.stepUpToken || res?.token;
  if (!token) throw new Error('Step-up verification failed.');
  return token;
}

// ---------------------------------------------------------------- execution plan -----------------------------

const OPS_TONE = { READ: 'neutral', INSERT: 'info', UPDATE: 'warn', UPSERT: 'warn', DELETE: 'bad', DDL: 'bad', EXTERNAL_SEND: 'warn', FILE_WRITE: 'info' };

function Yes({ value, danger }) {
  return value ? <Tag tone={danger ? 'bad' : 'warn'}>Yes</Tag> : <Tag tone="good">No</Tag>;
}

/** Human-readable execution plan. Shows the same facts to Owners and Developers; developers also see raw parameters. */
export function PlanView({ plan, showParameters }) {
  const t = useTheme();
  if (!plan) return null;
  const duration = plan.duration || {};
  const live = plan.liveImpact || {};
  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className={`text-sm ${t.text}`}>{plan.summary}</p>
        {plan.purpose ? (
          <p className={`text-xs ${t.muted}`}>
            <span className="font-bold">Why it runs: </span>
            {plan.purpose}
          </p>
        ) : null}
      </div>

      {plan.steps?.length ? (
        <div>
          <h4 className={`text-xs font-black uppercase tracking-wide ${t.muted} mb-2`}>What it will do</h4>
          <ol className={`list-decimal pl-5 space-y-1 text-xs ${t.text}`}>
            {plan.steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </div>
      ) : null}

      <div>
        <h4 className={`text-xs font-black uppercase tracking-wide ${t.muted} mb-2`}>Data it touches</h4>
        <div className={`${t.inset} divide-y ${t.divide}`}>
          {(plan.affectedResources || []).map((r) => (
            <div key={r.resource} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 px-3 py-2">
              <div>
                <div className={`text-xs font-bold ${t.title}`}>{r.resource}</div>
                <div className={`text-[11px] ${t.muted}`}>{r.detail}</div>
              </div>
              <div className="flex flex-wrap gap-1">
                {r.operations.map((op) => (
                  <Tag key={op} tone={OPS_TONE[op] || 'neutral'}>
                    {op.replace('_', ' ').toLowerCase()}
                  </Tag>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <Fact label="Changes data">{<Yes value={plan.modifiesData} />}</Fact>
        <Fact label="Deletes data">{<Yes value={plan.deletesData} danger />}</Fact>
        <Fact label="Sends e-mail / external calls">{<Yes value={plan.externalEffects} />}</Fact>
        <Fact label="Approval policy">{POLICY_LABELS[plan.approvalPolicy] || plan.approvalPolicy}</Fact>
        <Fact label="Reversible?" wide>{plan.reversibility}</Fact>
        <Fact label="If it fails" wide>{plan.failureBehaviour}</Fact>
        <Fact label="Database load" wide>{plan.databaseLoad}</Fact>
        <Fact label="CPU / memory" wide>{plan.resourceUsage}</Fact>
        <Fact label="Expected duration" wide>
          {duration.available
            ? `Typically ${fmtDuration(duration.averageMs)} (95% of runs within ${fmtDuration(duration.p95Ms)}, longest ${fmtDuration(duration.maxMs)}). ${duration.note}`
            : duration.note || 'Unavailable'}
        </Fact>
        {plan.schedule ? <Fact label="Schedule" wide>{plan.schedule}</Fact> : null}
      </dl>

      {plan.risks?.length ? (
        <div>
          <h4 className={`text-xs font-black uppercase tracking-wide ${t.muted} mb-2`}>Risks</h4>
          <ul className={`space-y-1 text-xs ${t.text}`}>
            {plan.risks.map((r, i) => (
              <li key={i} className="flex gap-2">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-500" aria-hidden="true" />
                <span>{r}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {plan.dependencies?.length ? (
        <div>
          <h4 className={`text-xs font-black uppercase tracking-wide ${t.muted} mb-2`}>Dependencies</h4>
          <div className="flex flex-wrap gap-1.5">
            {plan.dependencies.map((d) => (
              <Tag key={d} tone="neutral">{d}</Tag>
            ))}
          </div>
        </div>
      ) : null}

      <div>
        <h4 className={`text-xs font-black uppercase tracking-wide ${t.muted} mb-2`}>Live impact</h4>
        {live.available ? (
          <div className={`${t.inset} p-3 space-y-1`}>
            {live.items.map((it) => (
              <div key={it.label} className="flex items-center justify-between gap-3 text-xs">
                <span className={t.text}>{it.label}</span>
                <span className={`font-black ${t.title}`}>{Number(it.value).toLocaleString()}</span>
              </div>
            ))}
            <p className={`text-[11px] ${t.faint} pt-1`}>
              {live.note} Measured {fmtDateTime(live.measuredAt)}.
            </p>
          </div>
        ) : (
          <p className={`text-xs ${t.muted}`}>{live.note || 'Not measured.'}</p>
        )}
      </div>

      {showParameters && plan.parameters ? (
        <div>
          <h4 className={`text-xs font-black uppercase tracking-wide ${t.muted} mb-2`}>Execution parameters</h4>
          <pre className={`${t.code} rounded-xl p-3 text-[11px] overflow-x-auto`}>{JSON.stringify(plan.parameters, null, 2)}</pre>
        </div>
      ) : null}
    </div>
  );
}

function Fact({ label, children, wide }) {
  const t = useTheme();
  return (
    <div className={`${t.inset} px-3 py-2 ${wide ? 'sm:col-span-2' : ''}`}>
      <dt className={`text-[11px] font-bold ${t.muted}`}>{label}</dt>
      <dd className={`mt-0.5 ${t.text}`}>{children}</dd>
    </div>
  );
}

// ---------------------------------------------------------------- dialogs ------------------------------------

/** Reason-only dialog (reject, request info, answer, cancel, pause/resume, emergency controls). */
export function ReasonDialog({ title, description, label = 'Reason', confirmLabel, danger, needsStepUp, onSubmit, onClose }) {
  const t = useTheme();
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const valid = reason.trim().length >= 5 && (!needsStepUp || password);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const token = needsStepUp ? await stepUpToken(password) : undefined;
      await onSubmit(reason.trim(), token);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={title}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button kind={danger ? 'danger' : 'primary'} onClick={submit} disabled={!valid || busy}>
            {busy ? 'Working…' : confirmLabel}
          </Button>
        </>
      }
    >
      {description ? <p className={`text-xs ${t.muted}`}>{description}</p> : null}
      <Field label={label} htmlFor="sched-reason" hint="At least 5 characters. Recorded in the audit trail.">
        <textarea id="sched-reason" rows={3} className={t.input} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {needsStepUp ? <StepUpField value={password} onChange={setPassword} /> : null}
      {error ? <Notice tone="bad">{error}</Notice> : null}
    </Modal>
  );
}

function StepUpField({ value, onChange }) {
  const t = useTheme();
  return (
    <Field label="Confirm with your password" htmlFor="sched-stepup" hint="Sensitive scheduler actions require step-up verification.">
      <input id="sched-stepup" type="password" autoComplete="current-password" className={t.input} value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

/** Approval confirmation: shows what will happen, requires a reason, a confirmation tick and step-up verification. */
export function ApproveDialog({ request, variant, onDone, onClose }) {
  const t = useTheme();
  const sched = schedulerApi(variant);
  const recurring = request.requestType === 'RECURRING_AUTHORIZATION';
  const [reason, setReason] = useState('');
  const [days, setDays] = useState(7);
  const [ack, setAck] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const valid = reason.trim().length >= 5 && ack && password;
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const token = await stepUpToken(password);
      await sched.approve(request.id, { reason: reason.trim(), recurringDays: recurring ? Number(days) : null }, token);
      onDone?.();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Approve: ${request.jobName}`}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button kind="primary" onClick={submit} disabled={!valid || busy}>
            <CheckCircle2 className="w-4 h-4" /> {busy ? 'Approving…' : 'Approve'}
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap gap-2">
        <RiskBadge risk={request.risk} />
        {request.deletesData ? <Tag tone="bad">Deletes data permanently</Tag> : null}
        {recurring ? <Tag tone="info">Recurring authorization</Tag> : <Tag tone="info">One execution</Tag>}
      </div>
      <p className={`text-xs ${t.text}`}>{request.jobSummary}</p>
      <Notice tone={request.deletesData || request.risk === 'HIGH' || request.risk === 'CRITICAL' ? 'bad' : 'warn'}>
        {recurring
          ? 'Scheduled runs of this job will proceed without further approval until the approval expires or the job configuration changes.'
          : `This approves exactly one run with the parameters shown in the plan. It must start before ${fmtDateTime(request.executeBefore || request.approvalExpiresAt)}, otherwise it expires.`}
      </Notice>
      {recurring ? (
        <Field label="Valid for (days)" htmlFor="sched-days" hint="Capped by the scheduler's maximum recurring period.">
          <input id="sched-days" type="number" min={1} max={90} className={t.input} value={days} onChange={(e) => setDays(e.target.value)} />
        </Field>
      ) : null}
      <Field label="Reason for approval" htmlFor="sched-approve-reason" hint="Recorded with your name, role and time.">
        <textarea id="sched-approve-reason" rows={3} className={t.input} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <label className={`flex items-start gap-2 text-xs ${t.text} cursor-pointer`}>
        <input type="checkbox" className="mt-0.5 accent-[#753C8D]" checked={ack} onChange={(e) => setAck(e.target.checked)} />
        <span>I reviewed the execution plan, the affected data and the risks.</span>
      </label>
      <StepUpField value={password} onChange={setPassword} />
      {error ? <Notice tone="bad">{error}</Notice> : null}
    </Modal>
  );
}

export function RequestExecutionDialog({ job, variant, onDone, onClose }) {
  const t = useTheme();
  const sched = schedulerApi(variant);
  const recurringPolicy = job.approvalPolicy === 'RECURRING';
  const [reason, setReason] = useState('');
  const [when, setWhen] = useState('');
  const [recurring, setRecurring] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [idempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
  );
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const scheduledFor = when ? new Date(when).toISOString() : null;
      const created = await sched.requestExecution(job.code, { reason: reason.trim(), scheduledFor, recurring, idempotencyKey });
      onDone?.(created);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Request execution: ${job.name}`}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button kind="primary" onClick={submit} disabled={reason.trim().length < 5 || busy}>
            <PlayCircle className="w-4 h-4" /> {busy ? 'Submitting…' : 'Submit for approval'}
          </Button>
        </>
      }
    >
      <Notice tone="info">
        Nothing runs until an authorized Owner or Developer approves this request.
        {job.strongApproval ? ' This job needs a second person: you cannot approve your own request.' : ''}
      </Notice>
      <Field label="Why does it need to run?" htmlFor="sched-req-reason">
        <textarea id="sched-req-reason" rows={3} className={t.input} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {!recurring ? (
        <Field label="Run at (optional)" htmlFor="sched-req-when" hint="Leave empty to run as soon as it is approved.">
          <input id="sched-req-when" type="datetime-local" className={t.input} value={when} onChange={(e) => setWhen(e.target.value)} />
        </Field>
      ) : null}
      {recurringPolicy ? (
        <label className={`flex items-center gap-2 text-xs ${t.text} cursor-pointer`}>
          <input type="checkbox" className="accent-[#753C8D]" checked={recurring} onChange={(e) => setRecurring(e.target.checked)} />
          Request a recurring approval for scheduled runs instead of a single run
        </label>
      ) : null}
      {error ? <Notice tone="bad">{error}</Notice> : null}
    </Modal>
  );
}

/** Policy (Owner + Developer) and timeout / retry configuration (Developer). */
export function JobConfigDialog({ job, variant, onDone, onClose }) {
  const t = useTheme();
  const sched = schedulerApi(variant);
  const isDev = variant === 'developer';
  const [policy, setPolicy] = useState(job.approvalPolicy);
  const [timeout, setTimeoutValue] = useState(job.timeoutSeconds ?? '');
  const [retries, setRetries] = useState(job.maxRetries ?? 0);
  const [backoff, setBackoff] = useState(job.retryBackoffSeconds ?? 60);
  const [confirmAutomatic, setConfirmAutomatic] = useState(false);
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const toAutomatic = policy === 'AUTOMATIC' && job.approvalPolicy !== 'AUTOMATIC';
  const options = (job.allowedPolicies || []).filter((p) => isDev || p !== 'AUTOMATIC' || job.approvalPolicy === 'AUTOMATIC');
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const token = await stepUpToken(password);
      const payload = { reason: reason.trim(), approvalPolicy: policy, confirmAutomatic };
      if (isDev) {
        if (String(timeout) !== String(job.timeoutSeconds ?? '')) payload.timeoutSeconds = Number(timeout);
        if (Number(retries) !== Number(job.maxRetries)) payload.maxRetries = Number(retries);
        if (Number(backoff) !== Number(job.retryBackoffSeconds)) payload.retryBackoffSeconds = Number(backoff);
      }
      await sched.updateConfig(job.code, payload, token);
      onDone?.();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Configure: ${job.name}`}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button kind="primary" onClick={submit} disabled={reason.trim().length < 5 || !password || (toAutomatic && !confirmAutomatic) || busy}>
            {busy ? 'Saving…' : 'Save configuration'}
          </Button>
        </>
      }
    >
      <Field label="Approval policy" htmlFor="sched-policy" hint={`Recommended: ${POLICY_LABELS[job.recommendedPolicy]}. ${job.policyRationale || ''}`}>
        <select id="sched-policy" className={t.input} value={policy} onChange={(e) => setPolicy(e.target.value)}>
          {options.map((p) => (
            <option key={p} value={p}>
              {POLICY_LABELS[p] || p}
            </option>
          ))}
        </select>
      </Field>
      {toAutomatic ? (
        <label className={`flex items-start gap-2 text-xs ${t.text} cursor-pointer`}>
          <input type="checkbox" className="mt-0.5 accent-[#753C8D]" checked={confirmAutomatic} onChange={(e) => setConfirmAutomatic(e.target.checked)} />
          <span>I understand that switching to Automatic removes the approval step: the job will run unattended on its schedule.</span>
        </label>
      ) : null}
      {isDev ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Timeout (s)" htmlFor="sched-timeout" hint="10 – 86400">
              <input id="sched-timeout" type="number" min={10} max={86400} className={t.input} value={timeout} onChange={(e) => setTimeoutValue(e.target.value)} />
            </Field>
            <Field label="Max retries" htmlFor="sched-retries" hint={job.technical?.retrySafe ? '0 – 5' : 'Not retry-safe'}>
              <input id="sched-retries" type="number" min={0} max={5} disabled={!job.technical?.retrySafe} className={t.input} value={retries} onChange={(e) => setRetries(e.target.value)} />
            </Field>
            <Field label="Retry backoff (s)" htmlFor="sched-backoff" hint="10 – 3600">
              <input id="sched-backoff" type="number" min={10} max={3600} className={t.input} value={backoff} onChange={(e) => setBackoff(e.target.value)} />
            </Field>
          </div>
        </>
      ) : null}
      <Notice tone="warn">Saving a change invalidates open and approved requests for this job and revokes recurring approvals.</Notice>
      <Field label="Reason for the change" htmlFor="sched-config-reason">
        <textarea id="sched-config-reason" rows={2} className={t.input} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <StepUpField value={password} onChange={setPassword} />
      {error ? <Notice tone="bad">{error}</Notice> : null}
    </Modal>
  );
}

// ---------------------------------------------------------------- run, stop and schedule ---------------------

const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const UNIT_SECONDS = { seconds: 1, minutes: 60, hours: 3600 };

/** Turns the form into what the server stores. Cron fields: second minute hour day month weekday. */
export function scheduleFromForm(f) {
  if (f.mode === 'interval') return { type: 'INTERVAL', intervalSeconds: Math.round(Number(f.every) * UNIT_SECONDS[f.unit]) };
  if (f.mode === 'cron') return { type: 'CRON', cron: f.cron.trim() };
  const [hour, minute] = f.time.split(':').map(Number);
  if (f.mode === 'weekly') return { type: 'CRON', cron: `0 ${minute} ${hour} * * ${WEEKDAYS.filter((d) => f.days.includes(d)).join(',')}` };
  if (f.mode === 'monthly') return { type: 'CRON', cron: `0 ${minute} ${hour} ${Number(f.monthDay)} * *` };
  return { type: 'CRON', cron: `0 ${minute} ${hour} * * *` };
}

/** Opens the dialog on the job's present custom schedule. */
export function formFromSchedule(custom) {
  const base = { mode: 'daily', every: 15, unit: 'minutes', time: '02:00', days: ['MON'], monthDay: 1, cron: '' };
  if (custom?.type === 'INTERVAL') {
    const s = custom.intervalSeconds;
    const unit = s % 3600 === 0 ? 'hours' : s % 60 === 0 ? 'minutes' : 'seconds';
    return { ...base, mode: 'interval', unit, every: s / UNIT_SECONDS[unit] };
  }
  if (custom?.type !== 'CRON') return base;
  const m = /^0 (\d{1,2}) (\d{1,2}) (\*|\d{1,2}) \* (\*|[A-Z]{3}(?:,[A-Z]{3})*)$/.exec(custom.cron);
  if (!m || (m[3] !== '*' && m[4] !== '*')) return { ...base, mode: 'cron', cron: custom.cron };
  const time = `${m[2].padStart(2, '0')}:${m[1].padStart(2, '0')}`;
  if (m[4] !== '*') return { ...base, mode: 'weekly', time, days: m[4].split(',') };
  if (m[3] !== '*') return { ...base, mode: 'monthly', time, monthDay: Number(m[3]) };
  return { ...base, time };
}

export function ScheduleDialog({ job, onDone, onClose }) {
  const t = useTheme();
  const sched = schedulerApi('developer');
  const [form, setForm] = useState(() => formFromSchedule(job.customSchedule));
  const [preview, setPreview] = useState(null);
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setPreview(null);
    setError(null);
  };
  const complete = form.mode === 'interval' ? Number(form.every) > 0
    : form.mode === 'cron' ? form.cron.trim().length > 0
      : form.mode === 'weekly' ? Boolean(form.time) && form.days.length > 0
        : Boolean(form.time);
  const run = async (action) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const showNext = () => run(async () => setPreview(await sched.previewSchedule(job.code, scheduleFromForm(form))));
  const save = (reset) => run(async () => {
    const token = await stepUpToken(password);
    if (reset) await sched.resetSchedule(job.code, reason.trim(), token);
    else await sched.updateSchedule(job.code, { ...scheduleFromForm(form), reason: reason.trim() }, token);
    onDone?.(reset ? `${job.name} is back on its default schedule.` : `${job.name} has a new schedule.`);
    onClose();
  });
  const confirmed = reason.trim().length >= 5 && password;
  return (
    <Modal
      title={`Schedule: ${job.name}`}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          {job.customSchedule ? (
            <Button onClick={() => save(true)} disabled={!confirmed || busy}>Use default schedule</Button>
          ) : null}
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button kind="primary" onClick={() => save(false)} disabled={!complete || !confirmed || busy}>
            {busy ? 'Working…' : 'Save schedule'}
          </Button>
        </>
      }
    >
      <p className={`text-xs ${t.muted}`}>Now: <b className={t.text}>{job.schedule}</b></p>
      <Field label="Run this job" htmlFor="sched-mode">
        <select id="sched-mode" className={t.input} value={form.mode} onChange={(e) => set({ mode: e.target.value })}>
          <option value="interval">Again and again (every few minutes or hours)</option>
          <option value="daily">Every day</option>
          <option value="weekly">On chosen days of the week</option>
          <option value="monthly">Once a month</option>
          <option value="cron">Advanced (cron pattern)</option>
        </select>
      </Field>
      {form.mode === 'interval' ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Every" htmlFor="sched-every" hint={job.minIntervalSeconds ? `Shortest for this job: ${fmtDuration(job.minIntervalSeconds * 1000)}` : undefined}>
            <input id="sched-every" type="number" min={1} className={t.input} value={form.every} onChange={(e) => set({ every: e.target.value })} />
          </Field>
          <Field label="Unit" htmlFor="sched-unit">
            <select id="sched-unit" className={t.input} value={form.unit} onChange={(e) => set({ unit: e.target.value })}>
              {Object.keys(UNIT_SECONDS).map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
          </Field>
        </div>
      ) : null}
      {form.mode === 'weekly' ? (
        <fieldset>
          <legend className={`text-xs font-bold mb-1 ${t.text}`}>Days</legend>
          <div className="flex flex-wrap gap-3">
            {WEEKDAYS.map((d) => (
              <label key={d} className={`flex items-center gap-1.5 text-xs ${t.text} cursor-pointer`}>
                <input
                  type="checkbox"
                  className="accent-[#753C8D]"
                  checked={form.days.includes(d)}
                  onChange={(e) => set({ days: e.target.checked ? [...form.days, d] : form.days.filter((x) => x !== d) })}
                />
                {d.charAt(0) + d.slice(1).toLowerCase()}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      {form.mode === 'monthly' ? (
        <Field label="Day of the month" htmlFor="sched-month-day" hint="1 to 28, so that no month is missed.">
          <select id="sched-month-day" className={t.input} value={form.monthDay} onChange={(e) => set({ monthDay: e.target.value })}>
            {Array.from({ length: 28 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
          </select>
        </Field>
      ) : null}
      {['daily', 'weekly', 'monthly'].includes(form.mode) ? (
        <Field label="Time" htmlFor="sched-time" hint="In the scheduler time zone (Configuration tab).">
          <input id="sched-time" type="time" className={t.input} value={form.time} onChange={(e) => set({ time: e.target.value })} />
        </Field>
      ) : null}
      {form.mode === 'cron' ? (
        <Field label="Cron pattern" htmlFor="sched-cron" hint="Second minute hour day month weekday. Example: 0 30 2 * * MON-FRI">
          <input id="sched-cron" className={`${t.input} font-mono`} maxLength={120} value={form.cron} onChange={(e) => set({ cron: e.target.value })} />
        </Field>
      ) : null}
      <Button onClick={showNext} disabled={!complete || busy}><Eye className="w-4 h-4" /> Show next runs</Button>
      {preview ? (
        <Notice tone="info">
          <b>Next runs</b>
          <ul className="mt-1 space-y-0.5">
            {preview.nextRuns.map((r) => <li key={r}>{fmtDateTime(r)}</li>)}
          </ul>
        </Notice>
      ) : null}
      <Field label="Reason for the change" htmlFor="sched-schedule-reason" hint="At least 5 characters. Recorded in the audit trail.">
        <textarea id="sched-schedule-reason" rows={2} className={t.input} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <StepUpField value={password} onChange={setPassword} />
      {error ? <Notice tone="bad">{error}</Notice> : null}
    </Modal>
  );
}

/** Developer buttons for one job: run, stop, pause or resume, schedule. Used in the job list and the job drawer. */
export function JobControls({ job, variant, onChanged, onOpenRequest, compact }) {
  const t = useTheme();
  const sched = schedulerApi(variant);
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  // Stable: the dialogs move focus to their first field whenever this changes, and the list refreshes while one is open.
  const close = useCallback(() => setDialog(null), []);
  if (!job?.tracked) return null;
  const needsApproval = job.approvalPolicy !== 'AUTOMATIC' || job.manualRunRequiresApproval;
  const blocked = job.enabled === false ? 'This job is disabled.' : job.paused ? 'This job is paused.' : null;
  const size = compact ? 'py-1 px-2 text-[11px]' : '';
  const icon = compact ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const runNow = async () => {
    if (busy) return;
    setBusy(true);
    setResult(null);
    try {
      await sched.runNow(job.code);
      setResult({ tone: 'good', text: 'Started.' });
      onChanged?.();
    } catch (e) {
      setResult({ tone: 'bad', text: errorMessage(e) });
    } finally {
      setBusy(false);
      close();
    }
  };
  const clickRun = () => {
    if (needsApproval) setDialog('request');
    else if (job.risk && job.risk !== 'LOW') setDialog('run');
    else runNow();
  };
  return (
    // Clicks inside (and inside the dialogs) must not open the table row behind them.
    <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); }}>
      {job.currentlyRunning ? (
        <Button kind="danger" className={size} disabled={job.stopping} onClick={() => setDialog('stop')}>
          <Square className={icon} /> {job.stopping ? 'Stopping…' : 'Stop'}
        </Button>
      ) : (
        <Button kind="primary" className={size} disabled={busy || Boolean(blocked)} title={blocked || (needsApproval ? 'Needs approval first' : undefined)} onClick={clickRun}>
          <Play className={icon} /> {busy ? 'Starting…' : 'Run'}
        </Button>
      )}
      <Button className={size} onClick={() => setDialog(job.paused ? 'resume' : 'pause')}>
        {job.paused ? <PlayCircle className={icon} /> : <Pause className={icon} />} {job.paused ? 'Resume' : 'Pause'}
      </Button>
      {job.schedulable ? (
        <Button className={size} onClick={() => setDialog('schedule')}>
          <CalendarClock className={icon} /> Schedule
        </Button>
      ) : null}
      {result ? <span role="status" className={`text-[11px] ${result.tone === 'bad' ? 'text-rose-500' : t.muted}`}>{result.text}</span> : null}

      {dialog ? createPortal(
        <>
        {dialog === 'run' ? (
          <Modal
            title={`Run now: ${job.name}`}
            onClose={() => !busy && close()}
            busy={busy}
            footer={
              <>
                <Button onClick={close} disabled={busy}>Cancel</Button>
                <Button kind="primary" onClick={runNow} disabled={busy}>
                  <PlayCircle className="w-4 h-4" /> {busy ? 'Starting…' : 'Run now'}
                </Button>
              </>
            }
          >
            <p className={`text-xs ${t.text}`}><b>{job.name}</b> starts now, outside its schedule. {job.summary}</p>
          </Modal>
        ) : null}
        {dialog === 'request' ? (
          <RequestExecutionDialog job={job} variant={variant} onDone={(created) => { onChanged?.(); if (created?.id) onOpenRequest?.(created.id); }} onClose={close} />
        ) : null}
        {dialog === 'schedule' ? (
          <ScheduleDialog job={job} onDone={(text) => { setResult({ tone: 'good', text }); onChanged?.(); }} onClose={close} />
        ) : null}
        {dialog === 'stop' ? (
          <ReasonDialog
            title={`Stop: ${job.name}`}
            description={job.canStop
              ? 'The job stops at its next safe point. Work already done is kept; nothing is left half done. It runs again on its schedule.'
              : 'This job runs in one short step that cannot be cut in half. It will finish, but it will not retry. Use Pause to prevent later runs.'}
            confirmLabel="Stop job"
            danger
            needsStepUp
            onSubmit={async (reason, token) => {
              const res = await sched.stop(job.code, reason, token);
              setResult({ tone: 'good', text: res?.message || 'Stop requested.' });
              onChanged?.();
            }}
            onClose={close}
          />
        ) : null}
        {dialog === 'pause' || dialog === 'resume' ? (
          <ReasonDialog
            title={`${dialog === 'pause' ? 'Pause' : 'Resume'}: ${job.name}`}
            description={dialog === 'pause' ? 'The job will not run, on its schedule or by hand, until you resume it.' : 'The job runs again on its schedule.'}
            confirmLabel={dialog === 'pause' ? 'Pause job' : 'Resume job'}
            danger={dialog === 'pause'}
            needsStepUp
            onSubmit={async (reason, token) => {
              await (dialog === 'pause' ? sched.pause(job.code, reason, token) : sched.resume(job.code, reason, token));
              onChanged?.();
            }}
            onClose={close}
          />
        ) : null}
        </>,
        document.body,
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- request drawer -----------------------------

const EVENT_ICON = {
  REQUESTED: Clock, APPROVED: CheckCircle2, REJECTED: XCircle, STARTED: PlayCircle, SUCCESS: CheckCircle2,
  FAILED: XCircle, TIMED_OUT: AlertTriangle, RETRY_SCHEDULED: RefreshCw, DEFERRED: Clock, INFO_REQUESTED: Info,
  INFO_PROVIDED: Info, CANCELLED: XCircle, EXPIRED: Clock, INVALIDATED: ShieldAlert,
};

export function Timeline({ events }) {
  const t = useTheme();
  if (!events?.length) return <EmptyState>No events yet.</EmptyState>;
  return (
    <ol className="relative space-y-3 pl-6">
      <span className={`absolute left-2 top-1 bottom-1 w-px ${t.variant === 'owner' ? 'bg-slate-200' : 'bg-slate-800'}`} aria-hidden="true" />
      {events.map((e) => {
        const Icon = EVENT_ICON[e.type] || Info;
        return (
          <li key={e.id} className="relative">
            <Icon className={`absolute -left-6 top-0.5 w-4 h-4 ${t.variant === 'owner' ? 'bg-white' : 'bg-slate-950'} text-[#753C8D]`} aria-hidden="true" />
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={e.type} />
              <span className={`text-[11px] ${t.faint}`}>
                {fmtDateTime(e.at)} · {e.actorRole || 'SYSTEM'}
              </span>
              {e.traceId ? <code className={`text-[10px] ${t.faint}`}>{e.traceId}</code> : null}
            </div>
            {e.message ? <p className={`mt-1 text-xs ${t.text} break-words`}>{e.message}</p> : null}
          </li>
        );
      })}
    </ol>
  );
}

export function RequestDrawer({ requestId, variant, onClose }) {
  const t = useTheme();
  const qc = useQueryClient();
  const sched = schedulerApi(variant);
  const isDev = variant === 'developer';
  const [dialog, setDialog] = useState(null);
  const { data: r, isLoading, error } = useQuery({
    queryKey: ['scheduler', variant, 'request', requestId],
    queryFn: () => sched.request(requestId),
    refetchInterval: (q) => (['RUNNING', 'APPROVED'].includes(q.state.data?.status) ? 5000 : false),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['scheduler', variant] });
  const a = r?.actions || {};
  return (
    <Drawer
      title={r?.jobName || 'Execution request'}
      subtitle={r ? `${r.requestType === 'RECURRING_AUTHORIZATION' ? 'Recurring authorization' : 'Execution'} · requested ${fmtDateTime(r.createdAt)}` : null}
      onClose={onClose}
    >
      {isLoading ? <p className={`text-xs ${t.muted}`}>Loading…</p> : null}
      {error ? <Notice tone="bad">{errorMessage(error)}</Notice> : null}
      {r ? (
        <>
          <div className="flex flex-wrap gap-2">
            <StatusBadge status={r.status} />
            <RiskBadge risk={r.risk} />
            {r.deletesData ? <Tag tone="bad">Deletes data</Tag> : null}
            {r.actions?.developerApprovalRequired ? <Tag tone="info">Developer approval required</Tag> : null}
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <Fact label="Requested by">
              {r.requestedByRole === 'SYSTEM' ? 'The job’s own schedule' : `${r.requestedByEmail || '—'} (${r.requestedByRole})`}
            </Fact>
            <Fact label="Reason">{r.reason}</Fact>
            <Fact label="Scheduled for">{fmtDateTime(r.scheduledFor)}</Fact>
            <Fact label="Decide before">
              {fmtDateTime(r.approvalExpiresAt)} <span className={t.faint}>({fmtRelative(r.approvalExpiresAt)})</span>
            </Fact>
            {r.executeBefore ? <Fact label="Must start before">{fmtDateTime(r.executeBefore)}</Fact> : null}
            <Fact label="Attempts">{r.attempts}</Fact>
            {r.infoRequest ? <Fact label="Information requested" wide>{r.infoRequest}</Fact> : null}
            {r.errorMessage ? <Fact label="Error" wide><span className="text-rose-500">{r.errorMessage}</span></Fact> : null}
            {r.resultMessage ? <Fact label="Result" wide>{r.resultMessage}</Fact> : null}
          </dl>

          {r.decision ? (
            <div className={`${t.inset} p-3 text-xs space-y-1`}>
              <div className={`font-bold ${t.title}`}>
                {r.decision.decision === 'APPROVED' ? 'Approved' : 'Rejected'} by {r.decision.approverEmail} ({r.decision.approverRole}) on {fmtDateTime(r.decision.decidedAt)}
              </div>
              <div className={t.text}>“{r.decision.reason}”</div>
              {r.decision.decision === 'APPROVED' ? (
                <div className={t.muted}>
                  Valid {fmtDateTime(r.decision.validFrom)} – {fmtDateTime(r.decision.validUntil)}
                  {r.decision.recurring ? ' (recurring)' : ''}
                  {r.decision.revokedAt ? ` · revoked ${fmtDateTime(r.decision.revokedAt)}: ${r.decision.revokeReason}` : ''}
                </div>
              ) : null}
            </div>
          ) : null}

          {a.selfApprovalBlocked ? (
            <Notice tone="warn">You opened this request. High-risk and destructive jobs need a second person to approve.</Notice>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {a.canApprove ? (
              <Button kind="primary" onClick={() => setDialog('approve')}>
                <CheckCircle2 className="w-4 h-4" /> Approve
              </Button>
            ) : null}
            {a.canReject ? (
              <Button kind="danger" onClick={() => setDialog('reject')}>
                <XCircle className="w-4 h-4" /> Reject
              </Button>
            ) : null}
            {a.canRequestInfo ? (
              <Button onClick={() => setDialog('info')}>
                <Info className="w-4 h-4" /> Request more information
              </Button>
            ) : null}
            {a.canProvideInfo ? (
              <Button kind="primary" onClick={() => setDialog('respond')}>
                <Info className="w-4 h-4" /> Answer
              </Button>
            ) : null}
            {a.canCancel ? (
              <Button onClick={() => setDialog('cancel')}>
                <XCircle className="w-4 h-4" /> Cancel request
              </Button>
            ) : null}
          </div>

          <div>
            <h4 className={`text-sm font-black ${t.title} mb-3`}>Execution plan (as shown at request time)</h4>
            <PlanView plan={r.plan} showParameters={isDev} />
          </div>

          <div>
            <h4 className={`text-sm font-black ${t.title} mb-3`}>Timeline</h4>
            <Timeline events={r.timeline} />
          </div>

          {r.jobRun ? (
            <div className={`${t.inset} p-3 text-xs`}>
              <div className={`font-bold ${t.title} flex items-center gap-2`}>
                <Database className="w-3.5 h-3.5" aria-hidden="true" /> Job run record
              </div>
              <div className={`mt-1 ${t.text}`}>
                {r.jobRun.status} · {fmtDateTime(r.jobRun.startedAt)} · {fmtDuration(r.jobRun.durationMs)}
                {r.jobRun.error ? <div className="text-rose-500 mt-1 break-words">{r.jobRun.error}</div> : null}
              </div>
              {isDev ? <div className={`mt-1 ${t.faint}`}>trace {r.traceId || '—'} · hash {r.paramsHash?.slice(0, 16)}…</div> : null}
            </div>
          ) : null}
        </>
      ) : null}

      {dialog === 'approve' ? <ApproveDialog request={r} variant={variant} onDone={refresh} onClose={() => setDialog(null)} /> : null}
      {dialog === 'reject' ? (
        <ReasonDialog
          title={`Reject: ${r.jobName}`}
          description="The request is closed and the job will not run for it."
          confirmLabel="Reject"
          danger
          onSubmit={async (reason) => {
            await sched.reject(r.id, reason);
            refresh();
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === 'info' ? (
        <ReasonDialog
          title="Request more information"
          label="Question for the requester"
          confirmLabel="Send question"
          onSubmit={async (q) => {
            await sched.requestInfo(r.id, q);
            refresh();
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === 'respond' ? (
        <ReasonDialog
          title="Answer the approver"
          description={r?.infoRequest}
          label="Your answer"
          confirmLabel="Send answer"
          onSubmit={async (answer) => {
            await sched.respond(r.id, answer);
            refresh();
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === 'cancel' ? (
        <ReasonDialog
          title="Cancel request"
          description="A cancelled request never runs. An active recurring approval is revoked."
          confirmLabel="Cancel request"
          danger
          onSubmit={async (reason) => {
            await sched.cancel(r.id, reason);
            refresh();
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </Drawer>
  );
}

// ---------------------------------------------------------------- job drawer ---------------------------------

export function JobDrawer({ code, variant, onClose, onOpenRequest }) {
  const t = useTheme();
  const qc = useQueryClient();
  const sched = schedulerApi(variant);
  const isDev = variant === 'developer';
  const [dialog, setDialog] = useState(null);
  const [livePlan, setLivePlan] = useState(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewError, setPreviewError] = useState(null);
  const { data: job, isLoading, error } = useQuery({
    queryKey: ['scheduler', variant, 'job', code],
    queryFn: () => sched.job(code),
    refetchInterval: (query) => (query.state.data?.currentlyRunning ? 3_000 : false),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['scheduler', variant] });
  const runPreview = async () => {
    setPreviewBusy(true);
    setPreviewError(null);
    try {
      setLivePlan(await sched.preview(code));
    } catch (e) {
      setPreviewError(errorMessage(e));
    } finally {
      setPreviewBusy(false);
    }
  };
  const canPause = job?.tracked && (isDev || !job?.essential);
  const canToggleEnabled = isDev && job?.tracked;
  const canConfigure = job?.tracked && !job?.essential && (isDev || job?.ownerApprovable);
  return (
    <Drawer title={job?.name || code} subtitle={job ? `${job.categoryLabel} · ${job.schedule}` : null} onClose={onClose}>
      {isLoading ? <p className={`text-xs ${t.muted}`}>Loading…</p> : null}
      {error ? <Notice tone="bad">{errorMessage(error)}</Notice> : null}
      {job ? (
        <>
          <div className="flex flex-wrap gap-2">
            <StatusBadge status={job.status} />
            <RiskBadge risk={job.risk} />
            <Tag tone="info">{POLICY_LABELS[job.approvalPolicy]}</Tag>
            {job.essential ? <Tag tone="neutral" title={job.policyRationale}>Essential</Tag> : null}
            {job.deletesData ? <Tag tone="bad">Destructive</Tag> : null}
          </div>
          {job.approvalPolicy !== job.recommendedPolicy ? (
            <Notice tone="warn">
              Recommended policy: <b>{POLICY_LABELS[job.recommendedPolicy]}</b>. {job.policyRationale}
            </Notice>
          ) : null}

          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <Fact label="Last run">{fmtDateTime(job.lastRunAt)}</Fact>
            <Fact label="Last result"><StatusBadge status={job.lastStatus} /></Fact>
            <Fact label="Next run">
              {job.nextRunAt ? `${fmtDateTime(job.nextRunAt)}${job.nextRunEstimated ? ' (est.)' : ''}` : '—'}
            </Fact>
            <Fact label="Failures (24 h)">{job.failures24h}</Fact>
          </dl>

          <div className="flex flex-wrap gap-2">
            {!isDev && job.tracked && job.enabled !== false ? (
              <Button kind="primary" onClick={() => setDialog('request')}>
                <PlayCircle className="w-4 h-4" /> Request execution
              </Button>
            ) : null}
            {isDev ? <JobControls job={job} variant={variant} onChanged={refresh} onOpenRequest={onOpenRequest} /> : null}
            <Button onClick={runPreview} disabled={previewBusy}>
              <Eye className="w-4 h-4" /> {previewBusy ? 'Measuring…' : 'Preview live impact'}
            </Button>
            {canPause && !isDev ? (
              <Button onClick={() => setDialog(job.paused ? 'resume' : 'pause')}>
                <Lock className="w-4 h-4" /> {job.paused ? 'Resume' : 'Pause'}
              </Button>
            ) : null}
            {canToggleEnabled ? (
              <Button kind={job.enabled === false ? 'primary' : 'secondary'} onClick={() => setDialog(job.enabled === false ? 'enable' : 'disable')}>
                {job.enabled === false ? 'Enable job' : 'Disable job'}
              </Button>
            ) : null}
            {canConfigure ? <Button onClick={() => setDialog('config')}>Configure policy{isDev ? ' / limits' : ''}</Button> : null}
          </div>
          {job.currentlyRunning ? <Notice tone="info">{job.stopping ? 'Stopping. The job ends at its next safe point.' : 'This job is running now. A second run is blocked until it ends.'}</Notice> : null}
          {job.enabled === false && job.disabledReason ? <Notice tone="warn">Disabled: {job.disabledReason}</Notice> : null}
          {previewError ? <Notice tone="bad">{previewError}</Notice> : null}

          <div>
            <h4 className={`text-sm font-black ${t.title} mb-3`}>{livePlan ? 'Execution plan (live)' : 'Execution plan'}</h4>
            <PlanView plan={livePlan || job.plan} showParameters={isDev} />
          </div>

          {isDev && job.technical ? (
            <div>
              <h4 className={`text-sm font-black ${t.title} mb-2`}>Technical</h4>
              <pre className={`${t.code} rounded-xl p-3 text-[11px] overflow-x-auto`}>{JSON.stringify(job.technical, null, 2)}</pre>
              {job.developerNotes?.length ? (
                <ul className={`mt-2 space-y-1 text-xs ${t.muted} list-disc pl-5`}>
                  {job.developerNotes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          <div>
            <h4 className={`text-sm font-black ${t.title} mb-2`}>Recent requests</h4>
            {job.recentRequests?.length ? (
              <div className={`${t.inset} divide-y ${t.divide}`}>
                {job.recentRequests.map((rq) => (
                  <button
                    key={rq.id}
                    type="button"
                    onClick={() => onOpenRequest?.(rq.id)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 text-left text-xs ${t.rowHover} cursor-pointer`}
                  >
                    <span className={t.text}>
                      {fmtDateTime(rq.createdAt)} · {rq.requestedByRole === 'SYSTEM' ? 'Schedule' : rq.requestedByEmail}
                    </span>
                    <StatusBadge status={rq.status} />
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState>No approval requests for this job yet.</EmptyState>
            )}
          </div>

          <div>
            <h4 className={`text-sm font-black ${t.title} mb-2`}>Execution history</h4>
            <RunsTable runs={job.recentRuns} isDev={isDev} />
          </div>

          {job.configHistory?.length ? (
            <div>
              <h4 className={`text-sm font-black ${t.title} mb-3`}>Configuration history</h4>
              <Timeline events={job.configHistory} />
            </div>
          ) : null}
        </>
      ) : null}

      {dialog === 'request' ? (
        <RequestExecutionDialog job={job} variant={variant} onDone={(created) => { refresh(); if (created?.id) onOpenRequest?.(created.id); }} onClose={() => setDialog(null)} />
      ) : null}
      {dialog === 'config' ? <JobConfigDialog job={job} variant={variant} onDone={refresh} onClose={() => setDialog(null)} /> : null}
      {dialog === 'pause' || dialog === 'resume' ? (
        <ReasonDialog
          title={`${dialog === 'pause' ? 'Pause' : 'Resume'}: ${job.name}`}
          description={dialog === 'pause' ? 'Scheduled and approved runs of this job are skipped while it is paused.' : 'The job runs again on its schedule.'}
          confirmLabel={dialog === 'pause' ? 'Pause job' : 'Resume job'}
          danger={dialog === 'pause'}
          needsStepUp
          onSubmit={async (reason, token) => {
            await (dialog === 'pause' ? sched.pause(code, reason, token) : sched.resume(code, reason, token));
            refresh();
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === 'enable' || dialog === 'disable' ? (
        <ReasonDialog
          title={`${dialog === 'enable' ? 'Enable' : 'Disable'}: ${job.name}`}
          description={dialog === 'disable' ? 'Disabling blocks both scheduled triggers and manual executions until re-enabled.' : 'Re-enables this job so it can run on its schedule or manually.'}
          confirmLabel={dialog === 'enable' ? 'Enable job' : 'Disable job'}
          danger={dialog === 'disable'}
          needsStepUp
          onSubmit={async (reason, token) => {
            await (dialog === 'enable' ? sched.enable(code, reason, token) : sched.disable(code, reason, token));
            refresh();
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </Drawer>
  );
}

export function RunsTable({ runs, isDev }) {
  const t = useTheme();
  if (!runs?.length) return <EmptyState>No recorded runs.</EmptyState>;
  return (
    <div className={`${t.inset} overflow-x-auto`}>
      <table className="w-full text-xs">
        <thead className={t.th}>
          <tr>
            <th className="px-3 py-2 text-left font-bold">Started</th>
            <th className="px-3 py-2 text-left font-bold">Result</th>
            <th className="px-3 py-2 text-left font-bold">Duration</th>
            <th className="px-3 py-2 text-left font-bold">Trigger</th>
          </tr>
        </thead>
        <tbody className={`divide-y ${t.divide}`}>
          {runs.map((run) => {
            let trigger = 'schedule';
            if (run.details) {
              try {
                const parsed = JSON.parse(run.details);
                trigger = parsed.trigger || 'schedule';
              } catch {
                trigger = run.details.startsWith('attempts=') ? `schedule (${run.details})` : 'schedule';
              }
            }
            return (
              <tr key={run.id} className={t.rowHover}>
                <td className={`px-3 py-2 ${t.text} whitespace-nowrap`}>{fmtDateTime(run.startedAt)}</td>
                <td className="px-3 py-2">
                  <StatusBadge status={run.status} />
                  {run.error && isDev ? <div className="mt-1 text-[11px] text-rose-500 break-words max-w-md">{run.error}</div> : null}
                </td>
                <td className={`px-3 py-2 ${t.text}`}>{fmtDuration(run.durationMs)}</td>
                <td className={`px-3 py-2 ${t.muted}`}>{String(trigger).replace(/_/g, ' ').toLowerCase()}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
