import React, { useEffect, useState } from 'react';
import api from '../../../services/api';

const when = (value) => (value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Never');

const JOB_LABELS = {
  'process-email-outbox': 'Send queued emails, retry failures, recover stuck emails',
  'process-scheduled-announcements': 'Planned announcements',
  'validity-reminders': 'Plan expiry reminders',
  alertEvaluationJob: 'System alerts',
  'database-backup': 'Nightly backup (emails on failure)',
  'backup-freshness-check': 'Backup age check (one email a day)',
};

function Badge({ tone, children }) {
  const tones = {
    good: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    off: 'bg-slate-100 text-slate-600 border-slate-200',
    bad: 'bg-rose-50 text-rose-700 border-rose-200',
  };
  return <span className={`inline-block px-2 py-0.5 rounded-full border text-[11px] font-semibold ${tones[tone]}`}>{children}</span>;
}

/** What Taxzilla may email, which jobs are running and how delivery is doing. Read only. */
export default function EmailHealthPanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.emailManagement
      .getOverview()
      .then((res) => active && setData(res))
      .catch((err) => active && setError(err?.message || 'Email status could not be loaded.'));
    return () => {
      active = false;
    };
  }, []);

  if (error) return <div role="alert" className="p-4 rounded-2xl border border-rose-200 bg-rose-50 text-sm text-rose-700">{error}</div>;
  if (!data) return <div className="p-6 text-sm text-slate-500">Loading email status…</div>;

  const types = data.approvedTypes || [];
  const enabled = types.filter((t) => t.enabled).length;
  const figures = [
    ['Approved types', types.length],
    ['Enabled', enabled],
    ['Disabled', types.length - enabled],
    ['Waiting to send', data.pending],
    ['Waiting to retry', data.waitingForRetry],
    ['Failed', data.failed],
    ['Not sent (skipped)', data.skipped],
  ];
  const card = 'p-4 rounded-2xl bg-white border border-slate-200';

  return (
    <div className="space-y-4">
      {data.paused && (
        <div role="status" className="p-4 rounded-2xl border border-amber-200 bg-amber-50 text-sm text-amber-800">
          Sending is paused. Emails wait in the queue.
        </div>
      )}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
        {figures.map(([label, value]) => (
          <div key={label} className={card}>
            <div className="text-[11px] font-bold uppercase text-slate-500">{label}</div>
            <div className="text-2xl font-black text-slate-800">{value ?? 0}</div>
          </div>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-3 text-sm">
        <div className={card}>
          <div className="font-bold text-slate-800">Last email sent</div>
          <div className="text-slate-600">{when(data.lastSuccessAt)}{data.lastSuccessType ? ` · ${data.lastSuccessType}` : ''}</div>
        </div>
        <div className={card}>
          <div className="font-bold text-slate-800">Last failure</div>
          <div className="text-slate-600">{when(data.lastFailureAt)}{data.lastFailureType ? ` · ${data.lastFailureType}` : ''}</div>
          {data.lastFailureReason && <div className="text-rose-700 mt-1">{data.lastFailureReason}</div>}
        </div>
      </div>
      <div className={card}>
        <h3 className="font-bold text-slate-800">Email jobs</h3>
        <p className="text-xs text-slate-500 mb-2">Retries: {data.retryPolicy}.</p>
        <ul className="divide-y divide-slate-100 text-sm">
          {(data.jobs || []).map((job) => (
            <li key={job.name} className="py-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-700">{JOB_LABELS[job.name] || job.name}</span>
              <span className="flex items-center gap-2 text-xs text-slate-500">
                Last run: {when(job.lastRunAt)}
                {job.lastRunStatus === 'FAILED' && <Badge tone="bad">Failed</Badge>}
                <Badge tone={job.active ? 'good' : 'off'}>{job.active ? 'Active' : 'Off'}</Badge>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className={card}>
        <h3 className="font-bold text-slate-800 mb-2">Approved email types</h3>
        <div className="md:hidden divide-y divide-slate-100">
          {types.map((t) => (
            <div key={t.featureKey} className="py-3 first:pt-1 last:pb-1 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800 break-words">{t.name}</div>
                  <div className="text-[11px] font-mono text-slate-400 break-all">{t.featureKey}</div>
                </div>
                <span className="shrink-0">
                  <Badge tone={t.enabled ? 'good' : 'off'}>{t.mandatory ? 'Always on' : t.enabled ? 'Enabled' : 'Disabled'}</Badge>
                </span>
              </div>
              <div className="text-xs text-slate-600"><span className="font-semibold text-slate-500">Sent when:</span> {t.trigger}</div>
              <div className="text-xs text-slate-600"><span className="font-semibold text-slate-500">Sent to:</span> {t.recipients}</div>
            </div>
          ))}
        </div>
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-slate-500">
              <tr><th className="py-2 pr-4">Email</th><th className="py-2 pr-4">Sent when</th><th className="py-2 pr-4">Sent to</th><th className="py-2">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {types.map((t) => (
                <tr key={t.featureKey}>
                  <td className="py-2 pr-4 text-slate-800">{t.name}<div className="text-[11px] text-slate-400">{t.featureKey}</div></td>
                  <td className="py-2 pr-4 text-slate-600">{t.trigger}</td>
                  <td className="py-2 pr-4 text-slate-600">{t.recipients}</td>
                  <td className="py-2 whitespace-nowrap"><Badge tone={t.enabled ? 'good' : 'off'}>{t.mandatory ? 'Always on' : t.enabled ? 'Enabled' : 'Disabled'}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data.notApprovedTypes?.length > 0 && (
          <p className="mt-3 text-xs text-slate-500">Registered but not approved (never sent): {data.notApprovedTypes.join(', ')}</p>
        )}
      </div>
    </div>
  );
}
