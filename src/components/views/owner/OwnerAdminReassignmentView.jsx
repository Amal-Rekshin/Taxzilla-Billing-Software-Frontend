import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight } from 'lucide-react';
import { useState } from 'react';
import api from '../../../services/api';
import { fetchAllPages, unwrapListResponse } from '../../../utils/paginationUtils';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function OwnerAdminReassignmentView() {
  const queryClient = useQueryClient();
  const [selectedAdminIds, setSelectedAdminIds] = useState([]);
  const [toSuperAdminId, setToSuperAdminId] = useState('');
  const [reason, setReason] = useState('');
  const [stepUpPassword, setStepUpPassword] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [error, setError] = useState(null);

  const { data: adminsData, isLoading } = useQuery({
    queryKey: ['owner', 'admins'],
    queryFn: () => fetchAllPages((q) => api.owner.admins.list(q)),
  });

  const { data: superAdminsData } = useQuery({
    queryKey: ['owner', 'super-admins'],
    queryFn: () => fetchAllPages((q) => api.owner.superAdmins.list(q), { unpaged: true }),
  });

  const admins = unwrapListResponse(adminsData);
  const superAdmins = unwrapListResponse(superAdminsData);

  const toggleAdmin = (id) => {
    setSelectedAdminIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleReassign = async (e) => {
    e.preventDefault();
    setError(null);
    if (selectedAdminIds.length === 0) {
      setError('Select at least one Admin.');
      return;
    }
    if (!toSuperAdminId) {
      setError('Select a destination Super Admin.');
      return;
    }
    try {
      const stepUp = await api.auth.stepUp({ password: stepUpPassword });
      const res = await api.owner.admins.reassign(
        { adminIds: selectedAdminIds, toSuperAdminId, reason },
        stepUp.stepUpToken
      );
      setFeedback(`Reassigned ${res.reassignedCount ?? selectedAdminIds.length} Admin(s) and notified both Super Admins.`);
      setSelectedAdminIds([]);
      setReason('');
      setStepUpPassword('');
      queryClient.invalidateQueries({ queryKey: ['owner', 'admins'] });
      queryClient.invalidateQueries({ queryKey: ['owner', 'super-admins'] });
    } catch (err) {
      setError(err?.message || 'Reassignment failed.');
    }
  };

  return (
    <div className="space-y-6">
      <PageSectionHeader
        icon={ArrowLeftRight}
        title="Admin Reassignment"
        description="Move Admin organizations between Super Admins. Updates ownership immediately, writes an audit entry, and emails both Super Admins."
      />

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">{feedback}</div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>
      )}

      <form onSubmit={handleReassign} className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end shadow-xs">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Destination Super Admin *</label>
          <select
            value={toSuperAdminId}
            onChange={(e) => setToSuperAdminId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            required
          >
            <option value="">Select Super Admin...</option>
            {superAdmins.map((sa) => (
              <option key={sa.id} value={sa.id}>
                {sa.name} ({sa.email})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Reason *</label>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Territory rebalance..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            required
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Step-Up Password *</label>
          <input
            type="password"
            value={stepUpPassword}
            onChange={(e) => setStepUpPassword(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            required
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold cursor-pointer transition shadow-xs"
        >
          Reassign Selected ({selectedAdminIds.length})
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
            <tr>
              <th className="px-4 py-3 w-10">Pick</th>
              <th className="px-4 py-3">Admin</th>
              <th className="px-4 py-3">Current Super Admin</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">Loading Admins...</td></tr>
            ) : admins.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">No Admin accounts found.</td></tr>
            ) : (
              admins.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedAdminIds.includes(a.id)}
                      onChange={() => toggleAdmin(a.id)}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-bold text-slate-900">{a.name}</div>
                    <div className="text-[11px] text-slate-500">{a.email}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{a.superAdminName || 'Unassigned'}</td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                      {a.status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

