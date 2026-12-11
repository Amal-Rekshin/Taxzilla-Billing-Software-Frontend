import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import api from '../../services/api';

export default function SystemStatusBanner() {
  const { data } = useQuery({
    queryKey: ['system', 'status'],
    queryFn: () => api.systemStatus.get(),
    refetchInterval: (query) => (query.state.error ? false : 60_000),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
    retry: false,
  });

  if (!data || (!data.maintenance && !data.readOnly && !data.bannerMessage)) {
    return null;
  }

  const isMaintenance = Boolean(data.maintenance);
  const message =
    data.bannerMessage ||
    (isMaintenance
      ? data.maintenanceMessage || 'System is currently undergoing scheduled maintenance.'
      : 'System is currently in Read-Only Mode. Saving changes is temporarily disabled.');

  return (
    <div
      role="alert"
      data-testid="system-status-banner"
      className={`w-full px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 border-b ${
        isMaintenance
          ? 'bg-rose-600 text-white border-rose-700'
          : 'bg-amber-500 text-slate-950 border-amber-600'
      }`}
    >
      {isMaintenance ? (
        <ShieldAlert className="w-4 h-4 shrink-0" />
      ) : (
        <AlertTriangle className="w-4 h-4 shrink-0" />
      )}
      <span>{message}</span>
    </div>
  );
}

