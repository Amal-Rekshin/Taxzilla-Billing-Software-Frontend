import { useQuery } from '@tanstack/react-query';
import React from 'react';
import api from '../../../services/api';

/**
 * Platform health pill driven by the backend health check (GET /api/super/system/health/summary, which pings the
 * database, storage, jobs, email outbox and backups). Shows "checking" while loading and "unavailable" when the check
 * itself fails, so it never claims a status that was not reported.
 */

const COMPONENTS = [
  ['database', 'Database'],
  ['storage', 'Storage'],
  ['jobs', 'Background jobs'],
  ['emailOutbox', 'Email outbox'],
  ['backups', 'Backups'],
];

const TONES = {
  UP: { label: 'All systems operational', short: 'UP', box: 'bg-emerald-50 border-emerald-200 text-emerald-700', dot: 'bg-emerald-500 animate-pulse' },
  DEGRADED: { label: 'Degraded performance', short: 'DEGRADED', box: 'bg-amber-50 border-amber-200 text-amber-800', dot: 'bg-amber-500' },
  DOWN: { label: 'Service disruption', short: 'DOWN', box: 'bg-rose-50 border-rose-200 text-rose-700', dot: 'bg-rose-500' },
  CHECKING: { label: 'Checking status…', short: '…', box: 'bg-slate-50 border-slate-200 text-slate-500', dot: 'bg-slate-300' },
  UNKNOWN: { label: 'Status unavailable', short: 'N/A', box: 'bg-slate-50 border-slate-200 text-slate-500', dot: 'bg-slate-400' },
};

export function usePlatformHealth() {
  return useQuery({
    queryKey: ['superAdminSystemHealth'],
    queryFn: () => api.super.system.getHealth(),
    staleTime: 60000,
    refetchInterval: 120000,
    retry: 1,
  });
}

export default function PlatformStatusPill() {
  const { data, isLoading, isError } = usePlatformHealth();
  const status = isLoading ? 'CHECKING' : isError || !TONES[data?.status] ? 'UNKNOWN' : data.status;
  const tone = TONES[status];

  const details = data
    ? COMPONENTS.filter(([key]) => data[key]).map(([key, name]) => `${name}: ${data[key]}`)
    : [];
  if (data?.timestamp) details.push(`Checked: ${new Date(data.timestamp).toLocaleTimeString()}`);

  return (
    <div
      data-testid="platform-status-pill"
      data-status={status}
      title={details.join('\n') || tone.label}
      className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium ${tone.box}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${tone.dot}`} />
      <span className="hidden sm:inline">{tone.label}</span>
      <span className="sm:hidden">{tone.short}</span>
    </div>
  );
}
