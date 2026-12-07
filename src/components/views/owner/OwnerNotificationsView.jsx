import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, CheckCheck, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function OwnerNotificationsView() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(0);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['owner', 'notifications', unreadOnly, page],
    queryFn: () =>
      api.owner.notifications.list({
        unread: unreadOnly ? true : undefined,
        page,
        size: 20,
      }),
  });

  const markReadMutation = useMutation({
    mutationFn: (id) => api.owner.notifications.markRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['owner', 'notifications'] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => api.owner.notifications.markAllRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['owner', 'notifications'] });
    },
  });

  const notifications = data?.content || data?.items || (Array.isArray(data) ? data : []);
  const totalElements = data?.totalElements || notifications.length;
  const totalPages = data?.totalPages || 1;

  const handleItemClick = (n) => {
    if (!n.read) {
      markReadMutation.mutate(n.id);
    }
    if (n.link) {
      navigate(n.link);
    }
  };

  return (
    <div className="space-y-6">
      <PageSectionHeader
        icon={Bell}
        title="Owner Notification Centre"
        description="Real-time security and operational alerts for View-as sessions, restores, emergency controls, lockouts, refunds, and governance events."
        actions={<>
          <button
            type="button"
            onClick={() => markAllReadMutation.mutate()}
            disabled={markAllReadMutation.isPending}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition"
          >
            <CheckCheck className="w-4 h-4 text-[#85C041]" />
            Mark all as read
          </button>
        </>}
      />

      {/* Filter Bar */}
      <div className="flex items-center gap-2 bg-white p-2 rounded-2xl border border-slate-200 shadow-xs w-fit">
        <button
          type="button"
          onClick={() => {
            setUnreadOnly(false);
            setPage(0);
          }}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
            !unreadOnly ? 'bg-[#753C8D] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          All Notifications
        </button>
        <button
          type="button"
          onClick={() => {
            setUnreadOnly(true);
            setPage(0);
          }}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
            unreadOnly ? 'bg-[#753C8D] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Unread Only
        </button>
      </div>

      {/* Notifications List */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-xs text-slate-400">Loading notifications...</div>
        ) : notifications.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-400">
            {unreadOnly ? 'No unread notifications.' : 'No notifications found.'}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {notifications.map((n) => (
              <li
                key={n.id}
                onClick={() => handleItemClick(n)}
                className={`p-4 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer ${
                  !n.read ? 'bg-amber-50/40 hover:bg-amber-50/70 border-l-4 border-l-amber-500' : 'hover:bg-slate-50'
                }`}
              >
                <div className="space-y-1 max-w-3xl">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-slate-900">{n.title}</span>
                    {n.type && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-mono text-[10px] font-semibold">
                        {n.type}
                      </span>
                    )}
                    {!n.read && (
                      <span className="px-1.5 py-0.2 bg-amber-500 text-white font-bold rounded text-[9px] uppercase tracking-wider">
                        New
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">{n.body || n.message}</p>
                  <div className="text-[11px] text-slate-400">
                    {n.createdAt ? new Date(n.createdAt).toLocaleString() : '—'}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                  {n.link && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!n.read) markReadMutation.mutate(n.id);
                        navigate(n.link);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                    >
                      <span>View</span>
                      <ExternalLink className="w-3 h-3 text-slate-500" />
                    </button>
                  )}
                  {!n.read && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        markReadMutation.mutate(n.id);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 hover:bg-amber-50 text-amber-800 text-xs font-bold flex items-center gap-1 cursor-pointer transition shadow-2xs"
                    >
                      <Check className="w-3 h-3" />
                      Mark read
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Pagination if multiple pages */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-500 px-2">
          <span>Showing page {page + 1} of {totalPages}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white disabled:opacity-40 cursor-pointer font-semibold"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages - 1}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white disabled:opacity-40 cursor-pointer font-semibold"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

