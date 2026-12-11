import { Bell, CheckCheck, ExternalLink, ShieldAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import useVisibleInterval from '../../../hooks/useVisibleInterval';
import api, { authStore } from '../../../services/api';
import { warnUnlessExpected } from '../../../utils/logger';

export default function OwnerNotificationBell() {
  const auth = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const dropdownRef = useRef(null);
  const notificationsRef = useRef([]);
  const navigate = useNavigate();

  notificationsRef.current = notifications;

  const isOwnerOrDev = Boolean(
    auth?.isOwner ||
    authStore.isOwner?.() ||
    authStore.getAccountType?.() === 'OWNER' ||
    authStore.getUser()?.accountType === 'OWNER' ||
    auth?.isDeveloper ||
    authStore.isDeveloper?.()
  );

  const isBlocked = () => {
    if (isOwnerOrDev) return false;
    const user = auth?.user || authStore?.getUser?.();
    const accType = user?.accountType || authStore?.getAccountType?.();
    return accType === 'SUPER_ADMIN' || accType === 'ADMIN' || accType === 'USER' || auth?.isSuperAdmin;
  };

  const fetchUnreadCount = useCallback(async () => {
    if (isBlocked()) return 0;
    try {
      const res = await api.owner.notifications.unreadCount();
      const count = typeof res?.unreadCount === 'number' ? res.unreadCount : 0;
      setUnreadCount(count);
      return count;
    } catch (err) {
      warnUnlessExpected('[OwnerNotificationBell] Failed to fetch unread count:', err);
      return 0;
    }
  }, []);

  const fetchTopNotifications = useCallback(async (showLoading = false) => {
    if (isBlocked()) return [];
    try {
      if (showLoading && notificationsRef.current.length === 0) {
        setLoading(true);
      }
      const res = await api.owner.notifications.list({ page: 0, size: 20 });
      const items = res?.content || res?.items || (Array.isArray(res) ? res : []);
      setNotifications(items);
      return items;
    } catch (err) {
      warnUnlessExpected('[OwnerNotificationBell] Failed to fetch notifications:', err);
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchAll = useCallback(async (showLoading = false) => {
    try {
      await Promise.allSettled([
        fetchUnreadCount(),
        fetchTopNotifications(showLoading),
      ]);
    } catch (err) {
      console.warn('[OwnerNotificationBell] fetchAll failed:', err);
    }
  }, [fetchUnreadCount, fetchTopNotifications]);

  // Immediately load unread count and notifications on mount, and keep refreshed every 30 seconds
  useEffect(() => {
    fetchAll(true);
  }, [fetchAll]);
  useVisibleInterval(() => fetchAll(false), 60_000);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleOpen = () => {
    const nextState = !isOpen;
    setIsOpen(nextState);
    if (nextState) {
      // Revalidate in background without blocking with a loading spinner if data already exists
      fetchAll(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.owner.notifications.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (err) {
      console.warn('[OwnerNotificationBell] Failed to mark all as read:', err);
    }
  };

  const handleMarkAsRead = async (id, e) => {
    e?.stopPropagation();
    try {
      await api.owner.notifications.markRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err) {
      console.warn('Failed to mark notification as read:', err);
    }
  };

  const handleItemClick = (notif) => {
    setIsOpen(false);
    if (!notif.read) {
      handleMarkAsRead(notif.id);
    }
    if (notif.link) {
      navigate(notif.link);
    } else {
      navigate('/owner/notifications');
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        aria-label="Notifications"
        title="Owner Notifications"
        onClick={toggleOpen}
        className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 relative cursor-pointer transition"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span
            data-testid="notification-badge"
            className="absolute top-1 right-1 px-1.5 py-0.2 bg-rose-600 text-white text-[10px] font-black rounded-full min-w-[18px] text-center shadow-xs"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-84 sm:w-96 bg-white rounded-2xl shadow-xl border border-slate-200 z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#753C8D]" />
              <span className="font-bold text-xs text-slate-800">Owner Notifications</span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 bg-rose-100 text-rose-700 font-bold rounded text-[10px]">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="flex items-center gap-1 text-[11px] font-semibold text-[#753C8D] hover:text-[#602e75] transition cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {loading && notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">Loading notifications...</div>
            ) : notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">No recent notifications.</div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => handleItemClick(n)}
                  className={`p-3 text-xs cursor-pointer hover:bg-slate-50 transition flex flex-col gap-1 ${
                    !n.read ? 'bg-purple-50/40' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-slate-900 leading-tight">{n.title}</span>
                    <span className="text-[10px] text-slate-400 whitespace-nowrap shrink-0">
                      {n.createdAt ? new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                    </span>
                  </div>
                  <p className="text-slate-600 text-[11px] line-clamp-2">{n.body || n.message}</p>
                  <div className="flex items-center justify-between mt-1 text-[10px]">
                    {n.link ? (
                      <span className="text-[#753C8D] font-bold inline-flex items-center gap-1">
                        View details <ExternalLink className="w-2.5 h-2.5" />
                      </span>
                    ) : (
                      <span />
                    )}
                    {!n.read && (
                      <button
                        type="button"
                        onClick={(e) => handleMarkAsRead(n.id, e)}
                        className="text-[#753C8D] hover:underline font-semibold"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-2.5 bg-slate-50 border-t border-slate-100 text-center">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                navigate('/owner/notifications');
              }}
              className="text-xs font-bold text-[#753C8D] hover:text-[#602e75] transition cursor-pointer"
            >
              View all notifications &rarr;
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

