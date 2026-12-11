import { useCallback, useRef, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { dashboardApi } from '../api/dashboardApi';

const CHART_WIDGET_IDS = ['salesPurchaseTrend', 'topItems', 'topCustomers', 'paymentModes', 'categorySales'];

/**
 * Older preferences hid every chart with one "charts" id. Replace it with the individual chart ids so each chart
 * can be shown or hidden on its own from the Customize menu.
 */
export function normalizeHiddenWidgets(list) {
  const ids = new Set(Array.isArray(list) ? list : []);
  if (ids.has('charts')) {
    ids.delete('charts');
    CHART_WIDGET_IDS.forEach((id) => ids.add(id));
  }
  return Array.from(ids);
}

export function useDashboardRange() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const debounceTimerRef = useRef(null);
  const abortControllerRef = useRef(null);
  const pendingHiddenRef = useRef(null);

  const { data: preferences } = useQuery({
    queryKey: ['dashboard', 'preferences'],
    queryFn: () => dashboardApi.getPreferences(),
    staleTime: 5 * 60 * 1000,
  });

  const urlRange = searchParams.get('range');
  const urlFrom = searchParams.get('from');
  const urlTo = searchParams.get('to');

  // Fallback order: URL param -> saved preference -> 'THIS_MONTH'
  const activeRange = urlRange || preferences?.defaultRange || 'THIS_MONTH';
  const customFrom = urlFrom || '';
  const customTo = urlTo || '';
  const hiddenWidgets = normalizeHiddenWidgets(preferences?.hiddenWidgets);

  const _prefMutation = useMutation({
    mutationFn: (payload) => dashboardApi.updatePreferences(payload),
    onSuccess: (data) => {
      // A widget toggle may still be on its way to the server: keep it instead of the list this response carries.
      queryClient.setQueryData(['dashboard', 'preferences'], (old) => ({
        ...(old || {}),
        ...(data || {}),
        hiddenWidgets: pendingHiddenRef.current ?? data?.hiddenWidgets ?? old?.hiddenWidgets ?? [],
      }));
    },
  });

  const setRange = useCallback(
    (newRange, newFrom = null, newTo = null) => {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set('range', newRange);
      if (newRange === 'CUSTOM' && newFrom && newTo) {
        nextParams.set('from', newFrom);
        nextParams.set('to', newTo);
      } else {
        nextParams.delete('from');
        nextParams.delete('to');
      }
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const toggleWidget = useCallback(
    (widgetId) => {
      // 1. Resolve latest hidden list: prefer pending changes, then cached preferences
      const cached = queryClient.getQueryData(['dashboard', 'preferences']);
      const currentList =
        pendingHiddenRef.current !== null
          ? pendingHiddenRef.current
          : cached?.hiddenWidgets ?? preferences?.hiddenWidgets ?? [];

      const current = new Set(normalizeHiddenWidgets(currentList));
      if (current.has(widgetId)) {
        current.delete(widgetId);
      } else {
        current.add(widgetId);
      }
      const nextHidden = Array.from(current);
      pendingHiddenRef.current = nextHidden;

      // 2. Synchronous optimistic cache update so UI checkboxes toggle instantly
      queryClient.setQueryData(['dashboard', 'preferences'], (old) => ({
        ...(old || {}),
        hiddenWidgets: nextHidden,
      }));

      // 3. Clear any pending debounce timer to prevent sending intermediate requests
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      // 4. Debounce sending to backend (400ms); terminate previous in-flight request before sending
      debounceTimerRef.current = setTimeout(async () => {
        // If a previous request is still in-flight, terminate it before sending the current one
        if (abortControllerRef.current) {
          abortControllerRef.current.abort();
          abortControllerRef.current = null;
        }

        const controller = new AbortController();
        abortControllerRef.current = controller;
        const payloadToSend = pendingHiddenRef.current;

        try {
          const res = await dashboardApi.updatePreferences(
            { hiddenWidgets: payloadToSend },
            { signal: controller.signal }
          );

          // If no newer changes occurred while in-flight, commit response and clear pending ref
          if (pendingHiddenRef.current === payloadToSend) {
            pendingHiddenRef.current = null;
            queryClient.setQueryData(['dashboard', 'preferences'], res);
          }
        } catch (err) {
          if (
            axios.isCancel(err) ||
            err?.name === 'CanceledError' ||
            err?.code === 'ERR_CANCELED' ||
            controller.signal.aborted
          ) {
            return; // Terminated intentionally; ignore error
          }
          console.warn('Failed to update dashboard preferences:', err);
        } finally {
          if (abortControllerRef.current === controller) {
            abortControllerRef.current = null;
          }
        }
      }, 400);
    },
    [preferences, queryClient]
  );

  const flushHiddenWidgets = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    if (pendingHiddenRef.current !== null) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      const payloadToSend = pendingHiddenRef.current;

      dashboardApi
        .updatePreferences({ hiddenWidgets: payloadToSend }, { signal: controller.signal })
        .then((res) => {
          if (pendingHiddenRef.current === payloadToSend) {
            pendingHiddenRef.current = null;
            queryClient.setQueryData(['dashboard', 'preferences'], res);
          }
        })
        .catch((err) => {
          if (
            axios.isCancel(err) ||
            err?.name === 'CanceledError' ||
            err?.code === 'ERR_CANCELED' ||
            controller.signal.aborted
          ) {
            return;
          }
          console.warn('Failed to flush dashboard preferences:', err);
        })
        .finally(() => {
          if (abortControllerRef.current === controller) {
            abortControllerRef.current = null;
          }
        });
    }
  }, [queryClient]);

  // Clean up timer and abort in-flight on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  return {
    range: activeRange,
    from: customFrom,
    to: customTo,
    setRange,
    hiddenWidgets,
    toggleWidget,
    flushHiddenWidgets,
    resetWidgets: useCallback(() => {
      pendingHiddenRef.current = [];
      queryClient.setQueryData(['dashboard', 'preferences'], (old) => ({
        ...(old || {}),
        hiddenWidgets: [],
      }));
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      dashboardApi
        .updatePreferences({ hiddenWidgets: [] })
        .then((res) => {
          pendingHiddenRef.current = null;
          queryClient.setQueryData(['dashboard', 'preferences'], res);
        })
        .catch((err) => console.warn('Failed to reset dashboard preferences:', err));
    }, [queryClient]),
    preferences,
  };
}
