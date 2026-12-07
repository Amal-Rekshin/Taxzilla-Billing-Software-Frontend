import { Activity, Building2, Edit2, KeyRound, UserCheck, UserX, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import api from '../../../services/api';
import { describePermission } from '../../../utils/firmPermissions';

const fmt = (v) => (v ? new Date(v).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

/** Read-only view of a user: profile, assigned Admin, firms with per-firm permissions, and recent activity. */
export default function UserDetailsDrawer({ isOpen, user, onClose, onEdit, onToggleStatus, onResetPassword }) {
  const [activity, setActivity] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadActivity = useCallback(async (before = null) => {
    if (!user?.id) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.org.auditLogs.list({ actorId: user.id, before: before || undefined, limit: 20 });
      const rows = res?.content || [];
      setActivity((prev) => (before ? [...prev, ...rows] : rows));
      setCursor(res?.nextCursor || null);
      setHasMore(Boolean(res?.hasMore));
    } catch (err) {
      setError(err?.message || 'Could not load activity');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (isOpen) {
      setActivity([]);
      loadActivity();
    }
  }, [isOpen, loadActivity]);

  if (!isOpen || !user) return null;
  const isAdminAccount = user.accountType === 'ADMIN';
  const suspended = user.status === 'SUSPENDED';

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
      <div role="dialog" aria-modal="true" aria-label={`User ${user.name}`} className="bg-white w-full max-w-2xl h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
        <div className="flex items-start justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
          <div>
            <h3 className="font-bold text-sm text-slate-800">{user.name}</h3>
            <p className="text-[11px] text-slate-500 font-mono">{user.email}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs text-slate-600">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
            <div><dt className="text-[10px] font-bold uppercase text-slate-400">Role</dt><dd className="font-semibold text-slate-800">{user.role || user.accountType}</dd></div>
            <div><dt className="text-[10px] font-bold uppercase text-slate-400">Status</dt><dd className="font-semibold text-slate-800">{user.status}</dd></div>
            <div><dt className="text-[10px] font-bold uppercase text-slate-400">Phone</dt><dd>{user.phone || '—'}</dd></div>
            <div><dt className="text-[10px] font-bold uppercase text-slate-400">Assigned Admin</dt><dd>{user.assignedAdmin ? `${user.assignedAdmin.name} (${user.assignedAdmin.email})` : isAdminAccount ? '—' : '—'}</dd></div>
            <div><dt className="text-[10px] font-bold uppercase text-slate-400">Created</dt><dd>{fmt(user.createdAt)}</dd></div>
            <div><dt className="text-[10px] font-bold uppercase text-slate-400">Last login</dt><dd>{fmt(user.lastLoginAt)}</dd></div>
          </dl>

          {!isAdminAccount && (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => onEdit?.(user)} className="flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-xl border border-slate-200 hover:bg-slate-50">
                <Edit2 className="w-3.5 h-3.5" /> Edit user & permissions
              </button>
              <button type="button" onClick={() => onResetPassword?.(user)} className="flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-xl border border-slate-200 hover:bg-slate-50">
                <KeyRound className="w-3.5 h-3.5" /> Reset password
              </button>
              <button type="button" onClick={() => onToggleStatus?.(user)} className={`flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-xl border ${suspended ? 'border-emerald-200 text-emerald-700 hover:bg-emerald-50' : 'border-amber-200 text-amber-700 hover:bg-amber-50'}`}>
                {suspended ? <UserCheck className="w-3.5 h-3.5" /> : <UserX className="w-3.5 h-3.5" />}
                {suspended ? 'Activate' : 'Deactivate'}
              </button>
            </div>
          )}

          <section className="space-y-2">
            <h4 className="text-xs font-bold text-slate-800">Firms and permissions</h4>
            {isAdminAccount ? (
              <p className="italic">All firms of the organization, full permissions.</p>
            ) : (user.firms || []).length === 0 ? (
              <p className="italic">No firm assigned — the user cannot open any firm.</p>
            ) : (
              (user.firms || []).map((f) => (
                <div key={f.firmId} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                    <Building2 className="w-3.5 h-3.5 text-slate-400" />
                    {f.firmName}
                    {f.firmStatus === 'INACTIVE' && <span className="text-[10px] text-slate-400">(inactive)</span>}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {(f.permissions || []).map((p) => (
                      <span key={p} className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-semibold text-slate-700">{describePermission(p)}</span>
                    ))}
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="space-y-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-800"><Activity className="w-3.5 h-3.5" /> Recent activity</h4>
            {error && <p role="alert" className="text-red-600">{error}</p>}
            {!loading && !error && activity.length === 0 && <p className="italic">No recorded activity yet.</p>}
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {activity.map((a, idx) => (
                <li key={a.id || `${a.occurredAt}-${idx}`} className="px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">{a.action}</span>
                    <span className="text-[10px] text-slate-400">{fmt(a.occurredAt)}</span>
                  </div>
                  {a.summary && <div className="text-[11px] text-slate-500">{a.summary}</div>}
                </li>
              ))}
            </ul>
            {hasMore && (
              <button type="button" disabled={loading} onClick={() => loadActivity(cursor)} className="px-3 py-1.5 font-semibold rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-60">
                {loading ? 'Loading…' : 'Load more'}
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
