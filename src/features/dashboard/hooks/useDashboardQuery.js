import { useQuery } from '@tanstack/react-query';
import { useTenantStore } from '../../../store/tenantStore';
import { authStore } from '../../../services/api';

/**
 * Generic TanStack Query hook for dashboard widgets.
 * Enforces 45s stale time, refetch on window focus & reconnect.
 * Keeps previous range numbers visible while loading, but forces skeleton on firm switch.
 */
export function useDashboardQuery(options = {}) {
  const {
    widget,
    queryKey: customQueryKey,
    queryFn,
    range = '',
    from = '',
    to = '',
    enabled = true,
  } = options;
  const activeFirmId = useTenantStore((s) => s.activeFirmId) || authStore.getBusinessId();

  const finalQueryKey = customQueryKey
    ? (Array.isArray(customQueryKey) ? [...customQueryKey, activeFirmId] : [customQueryKey, activeFirmId])
    : ['dashboard', widget, activeFirmId, range, from, to];

  return useQuery({
    queryKey: finalQueryKey,
    queryFn: () => queryFn({ range, from, to }),
    enabled: Boolean(activeFirmId && enabled),
    staleTime: widget === 'onboarding' ? 0 : 2 * 60 * 1000,
    refetchOnMount: widget === 'onboarding' ? 'always' : false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
    placeholderData: (previousData, previousQuery) => {
      // If firm changed, discard previous data to show skeleton (no cross-firm leak)
      const prevKey = previousQuery?.queryKey;
      const prevFirmId = Array.isArray(prevKey)
        ? (customQueryKey ? prevKey[prevKey.length - 1] : prevKey[2])
        : null;
      if (!prevFirmId || prevFirmId !== activeFirmId) {
        return undefined;
      }
      return previousData;
    },
  });
}
