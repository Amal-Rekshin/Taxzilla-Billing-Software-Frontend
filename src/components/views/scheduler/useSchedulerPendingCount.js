import { useEffect, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import api, { authStore } from '../../../services/api';

/**
 * Number of scheduler requests waiting for approval, for the navigation badge.
 * Returns 0 when the viewer cannot read the scheduler or when not in pending state.
 */
export default function useSchedulerPendingCount(variant) {
  const auth = useAuth();
  const [pendingCount, setPendingCount] = useState(0);

  const sched = variant === 'developer' ? api.dev?.scheduler : api.owner?.scheduler;
  const isOwnerOrDev = Boolean(
    auth?.isOwner ||
    authStore.isOwner?.() ||
    authStore.getAccountType?.() === 'OWNER' ||
    authStore.getUser()?.accountType === 'OWNER' ||
    auth?.isDeveloper ||
    authStore.isDeveloper?.()
  );
  const user = auth?.user || authStore?.getUser?.();
  const accType = user?.accountType || authStore?.getAccountType?.();
  const isBlocked = !isOwnerOrDev && (accType === 'SUPER_ADMIN' || accType === 'ADMIN' || accType === 'USER' || auth?.isSuperAdmin);

  useEffect(() => {
    if (!sched || isBlocked || typeof sched.overview !== 'function') return;
    let isMounted = true;

    const fetchPending = () => {
      sched.overview()
        .then((data) => {
          if (isMounted && data?.pendingApprovals != null) {
            setPendingCount(Number(data.pendingApprovals));
          }
        })
        .catch(() => {});
    };

    fetchPending();
    const interval = setInterval(() => {
      if (!document.hidden) fetchPending();
    }, 60_000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [sched, isBlocked]);

  return pendingCount;
}
