import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle,
  Edit2,
  PauseCircle,
  PlayCircle,
  Plus,
  Receipt,
  TicketPercent,
  X
} from 'lucide-react';
import { useState } from 'react';
import api from '../../../services/api';
import { usePermission } from '../../auth/PermissionGuards';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function OwnerCouponsView() {
  const queryClient = useQueryClient();
  const canManageCoupons = usePermission('coupon.manage');

  const [activeTab, setActiveTab] = useState('coupons'); // 'coupons' | 'redemptions'

  // Drawer / Modal states
  const [createDrawer, setCreateDrawer] = useState(false);
  const [editDrawer, setEditDrawer] = useState({ open: false, coupon: null });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  // Form states
  const [form, setForm] = useState({
    code: '',
    type: 'PERCENT',
    value: 20,
    maxRedemptions: 100,
    perAdminLimit: 1,
    validFrom: '',
    validTo: '',
    planIds: '',
  });

  const [editForm, setEditForm] = useState({
    code: '',
    type: 'PERCENT',
    value: 20,
    maxRedemptions: 100,
    perAdminLimit: 1,
    validFrom: '',
    validTo: '',
    planIds: '',
  });

  // Query coupons
  const { data: coupons = [], isLoading: loadingCoupons } = useQuery({
    queryKey: ['owner', 'coupons'],
    queryFn: () => api.owner.coupons.list(),
  });

  // Query redemptions
  const { data: redemptions = [], isLoading: loadingRedemptions } = useQuery({
    queryKey: ['owner', 'coupon-redemptions'],
    queryFn: () => api.owner.coupons.redemptions(),
    enabled: activeTab === 'redemptions',
  });

  const handleCreate = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await api.owner.coupons.create({
        code: form.code.trim().toUpperCase(),
        type: form.type,
        value: Number(form.value),
        maxRedemptions: form.maxRedemptions ? Number(form.maxRedemptions) : null,
        perAdminLimit: form.perAdminLimit ? Number(form.perAdminLimit) : 1,
        validFrom: form.validFrom || null,
        validTo: form.validTo || null,
        planIds: form.planIds.trim() || null,
      });
      setSuccessMsg('Coupon created successfully!');
      setCreateDrawer(false);
      setForm({
        code: '',
        type: 'PERCENT',
        value: 20,
        maxRedemptions: 100,
        perAdminLimit: 1,
        validFrom: '',
        validTo: '',
        planIds: '',
      });
      queryClient.invalidateQueries({ queryKey: ['owner', 'coupons'] });
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to create coupon.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenEdit = (c) => {
    setError(null);
    setSuccessMsg(null);
    setEditForm({
      code: c.code || '',
      type: c.type || 'PERCENT',
      value: c.value != null ? Number(c.value) : 0,
      maxRedemptions: c.maxRedemptions != null ? Number(c.maxRedemptions) : '',
      perAdminLimit: c.perAdminLimit != null ? Number(c.perAdminLimit) : 1,
      validFrom: c.validFrom || '',
      validTo: c.validTo || '',
      planIds: c.planIds || '',
    });
    setEditDrawer({ open: true, coupon: c });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const c = editDrawer.coupon;
    if (!c) return;

    setSubmitting(true);
    try {
      await api.owner.coupons.update(c.id, {
        code: editForm.code.trim().toUpperCase(),
        type: editForm.type,
        value: Number(editForm.value),
        maxRedemptions: editForm.maxRedemptions ? Number(editForm.maxRedemptions) : null,
        perAdminLimit: editForm.perAdminLimit ? Number(editForm.perAdminLimit) : 1,
        validFrom: editForm.validFrom || null,
        validTo: editForm.validTo || null,
        planIds: editForm.planIds.trim() || null,
      });
      setSuccessMsg('Coupon updated successfully!');
      setEditDrawer({ open: false, coupon: null });
      queryClient.invalidateQueries({ queryKey: ['owner', 'coupons'] });
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to update coupon.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePause = async (coupon) => {
    setError(null);
    try {
      if (coupon.active) {
        await api.owner.coupons.pause(coupon.id);
        setSuccessMsg(`Coupon ${coupon.code} paused.`);
      } else {
        await api.owner.coupons.resume(coupon.id);
        setSuccessMsg(`Coupon ${coupon.code} resumed.`);
      }
      queryClient.invalidateQueries({ queryKey: ['owner', 'coupons'] });
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Action failed.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageSectionHeader
        icon={TicketPercent}
        title="Coupons & Promotions Control"
        description="Create promotional discount coupons, set limits, pause/resume, and inspect redemption audits."
        actions={<>
          {canManageCoupons && (
            <button
              type="button"
              onClick={() => setCreateDrawer(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#753C8D] hover:bg-[#602e75] text-white font-bold text-xs rounded-xl shadow-xs transition"
            >
              <Plus className="w-4 h-4" />
              Create Coupon
            </button>
          )}
        </>}
      />

      {/* Tabs */}
      <div className="flex border-b border-slate-200 gap-6">
        <button
          onClick={() => setActiveTab('coupons')}
          className={`pb-3 text-xs font-bold border-b-2 flex items-center gap-2 transition ${
            activeTab === 'coupons'
              ? 'border-[#753C8D] text-[#753C8D]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <TicketPercent className="w-4 h-4" />
          Active & Paused Coupons ({coupons.length})
        </button>
        <button
          onClick={() => setActiveTab('redemptions')}
          className={`pb-3 text-xs font-bold border-b-2 flex items-center gap-2 transition ${
            activeTab === 'redemptions'
              ? 'border-[#753C8D] text-[#753C8D]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Receipt className="w-4 h-4" />
          Redemptions Log
        </button>
      </div>

      {/* Notifications */}
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-rose-500 hover:text-rose-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <CheckCircle className="w-4 h-4 text-emerald-600" />
            {successMsg}
          </span>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-500 hover:text-emerald-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ─── TAB 1: COUPONS TABLE ────────────────────────────────────────── */}
      {activeTab === 'coupons' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          {loadingCoupons ? (
            <div className="text-center py-12 text-slate-400 text-xs">Loading coupons...</div>
          ) : coupons.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs">
              No coupons created yet. Click "Create Coupon" above to add one.
            </div>
          ) : (
            <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-270px)] min-h-[350px]">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 shadow-2xs">
                  <tr className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase">
                    <th className="py-3 px-4 bg-slate-50 sticky top-0">Code</th>
                    <th className="py-3 px-4 bg-slate-50 sticky top-0">Type</th>
                    <th className="py-3 px-4 bg-slate-50 sticky top-0">Discount Value</th>
                    <th className="py-3 px-4 bg-slate-50 sticky top-0">Used / Limit</th>
                    <th className="py-3 px-4 bg-slate-50 sticky top-0">Valid Dates</th>
                    <th className="py-3 px-4 bg-slate-50 sticky top-0">Status</th>
                    <th className="py-3 px-4 bg-slate-50 sticky top-0 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {coupons.map((c) => {
                    const isExpired = c.validTo && new Date(c.validTo) < new Date();
                    const statusText = !c.active ? 'Paused' : isExpired ? 'Expired' : 'Active';
                    const statusClass = !c.active
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : isExpired
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200';

                    return (
                      <tr key={c.id} className="hover:bg-slate-50/75 transition">
                        <td className="py-3 px-4">
                          <span className="font-mono font-bold text-[#753C8D] uppercase bg-purple-50/80 px-2.5 py-1 rounded-md border border-purple-100">
                            {c.code}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-700">{c.type}</td>
                        <td className="py-3 px-4 font-black font-mono text-slate-900">
                          {c.type === 'PERCENT' ? `${c.value}%` : `₹${c.value}`}
                        </td>
                        <td className="py-3 px-4">
                          <div className="space-y-0.5">
                            <span className="font-bold text-slate-800">
                              {c.redemptionCount ?? c.usedCount ?? 0}
                              <span className="text-slate-400 font-normal"> / {c.maxRedemptions ?? c.maxUses ?? '∞'}</span>
                            </span>
                            <div className="text-[10px] text-slate-400">
                              Limit: {c.perAdminLimit ?? 1}/admin
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {c.validFrom || c.validTo || c.validUntil ? (
                            <span className="font-mono text-[11px]">
                              {c.validFrom ? c.validFrom : 'Now'} to {c.validTo || c.validUntil || 'Forever'}
                            </span>
                          ) : (
                            <span className="text-slate-400">Always valid</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusClass}`}>
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                !c.active ? 'bg-amber-500' : isExpired ? 'bg-rose-500' : 'bg-emerald-500'
                              }`}
                            />
                            {statusText}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleTogglePause(c)}
                              className={`p-1.5 rounded-lg border text-xs font-bold transition flex items-center gap-1 ${
                                c.active
                                  ? 'border-amber-200 text-amber-700 hover:bg-amber-50'
                                  : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                              }`}
                              title={c.active ? 'Pause Coupon' : 'Resume Coupon'}
                            >
                              {c.active ? (
                                <>
                                  <PauseCircle className="w-3.5 h-3.5" />
                                  Pause
                                </>
                              ) : (
                                <>
                                  <PlayCircle className="w-3.5 h-3.5" />
                                  Resume
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(c)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 transition"
                              title="Edit Coupon"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─── TAB 2: REDEMPTIONS TABLE ─────────────────────────────────────── */}
      {activeTab === 'redemptions' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          {loadingRedemptions ? (
            <div className="text-center py-12 text-slate-400 text-xs">Loading redemptions...</div>
          ) : redemptions.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs">
              No coupon redemptions recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-270px)] min-h-[350px]">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 shadow-2xs">
                  <tr className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase">
                    <th className="py-3 px-4 bg-slate-50 sticky top-0">Coupon Code</th>
                    <th className="py-3 px-4 bg-slate-50 sticky top-0">Admin Customer</th>
                    <th className="py-3 px-4 bg-slate-50 sticky top-0">Applied By</th>
                    <th className="py-3 px-4 bg-slate-50 sticky top-0">Plan Name</th>
                    <th className="py-3 px-4 bg-slate-50 sticky top-0">Discount</th>
                    <th className="py-3 px-4 bg-slate-50 sticky top-0">Applied At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {redemptions.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/75 transition">
                      <td className="py-3 px-4 font-mono font-bold text-[#753C8D] uppercase">
                        {r.couponCode}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{r.adminName || r.adminEmail || 'Admin'}</div>
                        {r.adminEmail && <div className="text-[11px] text-slate-400 font-mono">{r.adminEmail}</div>}
                      </td>
                      <td className="py-3 px-4 text-slate-600 font-medium">
                        {r.appliedByName || (r.appliedBy ? 'Super Admin' : 'System / Online')}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-700">
                        {r.planName || 'Platform Plan'}
                      </td>
                      <td className="py-3 px-4 font-black font-mono text-emerald-700">
                        ₹{r.discountAmount ?? 0}
                      </td>
                      <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                        {r.appliedAt ? new Date(r.appliedAt).toLocaleString() : 'N/A'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─── CREATE COUPON DRAWER ─────────────────────────────────────────── */}
      {createDrawer && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col justify-between overflow-y-auto">
            <div>
              <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Create New Coupon</h2>
                  <p className="text-[11px] text-slate-500">Configure promotional discount codes and limits.</p>
                </div>
                <button onClick={() => setCreateDrawer(false)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form id="create-coupon-form" onSubmit={handleCreate} className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Coupon Code *</label>
                  <input
                    type="text"
                    value={form.code}
                    onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                    placeholder="e.g. FESTIVE50"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono uppercase font-bold"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Type *</label>
                    <select
                      value={form.type}
                      onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium"
                    >
                      <option value="PERCENT">PERCENT (%)</option>
                      <option value="FLAT">FLAT (₹)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Discount Value * {form.type === 'PERCENT' ? '(1-100%)' : '(₹)'}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={form.type === 'PERCENT' ? '1' : '0.01'}
                      max={form.type === 'PERCENT' ? '100' : undefined}
                      value={form.value}
                      onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Max Redemptions</label>
                    <input
                      type="number"
                      min="1"
                      value={form.maxRedemptions}
                      onChange={(e) => setForm((f) => ({ ...f, maxRedemptions: e.target.value }))}
                      placeholder="Unlimited if empty"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Per-Admin Limit *</label>
                    <input
                      type="number"
                      min="1"
                      value={form.perAdminLimit}
                      onChange={(e) => setForm((f) => ({ ...f, perAdminLimit: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Valid From</label>
                    <input
                      type="date"
                      value={form.validFrom}
                      onChange={(e) => setForm((f) => ({ ...f, validFrom: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Valid To</label>
                    <input
                      type="date"
                      value={form.validTo}
                      onChange={(e) => setForm((f) => ({ ...f, validTo: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Applicable Plan IDs</label>
                  <input
                    type="text"
                    value={form.planIds}
                    onChange={(e) => setForm((f) => ({ ...f, planIds: e.target.value }))}
                    placeholder="Leave blank for all plans"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Comma-separated plan UUIDs or leave empty for all plans.</p>
                </div>
              </form>
            </div>

            <div className="p-4 border-t border-slate-200 flex items-center justify-end gap-2 bg-slate-50">
              <button
                type="button"
                onClick={() => setCreateDrawer(false)}
                className="px-4 py-2 border border-slate-200 text-slate-600 font-bold text-xs rounded-xl hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="create-coupon-form"
                disabled={submitting}
                className="px-4 py-2 bg-[#753C8D] hover:bg-[#602e75] text-white font-bold text-xs rounded-xl shadow-xs transition"
              >
                {submitting ? 'Creating...' : 'Create Coupon'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── EDIT COUPON DRAWER ───────────────────────────────────────────── */}
      {editDrawer.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col justify-between overflow-y-auto">
            <div>
              <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Edit Coupon: {editDrawer.coupon?.code}</h2>
                  <p className="text-[11px] text-slate-500">
                    Redemptions: {editDrawer.coupon?.redemptionCount ?? editDrawer.coupon?.usedCount ?? 0}
                  </p>
                </div>
                <button
                  onClick={() => setEditDrawer({ open: false, coupon: null })}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form id="edit-coupon-form" onSubmit={handleSaveEdit} className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Coupon Code</label>
                  <input
                    type="text"
                    value={editForm.code}
                    disabled={(editDrawer.coupon?.redemptionCount ?? editDrawer.coupon?.usedCount ?? 0) > 0}
                    onChange={(e) => setEditForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                    className={`w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono uppercase font-bold ${
                      (editDrawer.coupon?.redemptionCount ?? editDrawer.coupon?.usedCount ?? 0) > 0
                        ? 'bg-slate-100 text-slate-500 cursor-not-allowed'
                        : ''
                    }`}
                    required
                  />
                  {(editDrawer.coupon?.redemptionCount ?? editDrawer.coupon?.usedCount ?? 0) > 0 && (
                    <p className="text-[10px] text-amber-600 mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Code cannot be changed after the first redemption.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Type *</label>
                    <select
                      value={editForm.type}
                      onChange={(e) => setEditForm((f) => ({ ...f, type: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium"
                    >
                      <option value="PERCENT">PERCENT (%)</option>
                      <option value="FLAT">FLAT (₹)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Discount Value * {editForm.type === 'PERCENT' ? '(1-100%)' : '(₹)'}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={editForm.type === 'PERCENT' ? '1' : '0.01'}
                      max={editForm.type === 'PERCENT' ? '100' : undefined}
                      value={editForm.value}
                      onChange={(e) => setEditForm((f) => ({ ...f, value: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Max Redemptions</label>
                    <input
                      type="number"
                      min="1"
                      value={editForm.maxRedemptions}
                      onChange={(e) => setEditForm((f) => ({ ...f, maxRedemptions: e.target.value }))}
                      placeholder="Unlimited if empty"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Per-Admin Limit *</label>
                    <input
                      type="number"
                      min="1"
                      value={editForm.perAdminLimit}
                      onChange={(e) => setEditForm((f) => ({ ...f, perAdminLimit: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Valid From</label>
                    <input
                      type="date"
                      value={editForm.validFrom}
                      onChange={(e) => setEditForm((f) => ({ ...f, validFrom: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Valid To</label>
                    <input
                      type="date"
                      value={editForm.validTo}
                      onChange={(e) => setEditForm((f) => ({ ...f, validTo: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Applicable Plan IDs</label>
                  <input
                    type="text"
                    value={editForm.planIds}
                    onChange={(e) => setEditForm((f) => ({ ...f, planIds: e.target.value }))}
                    placeholder="Leave blank for all plans"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </form>
            </div>

            <div className="p-4 border-t border-slate-200 flex items-center justify-end gap-2 bg-slate-50">
              <button
                type="button"
                onClick={() => setEditDrawer({ open: false, coupon: null })}
                className="px-4 py-2 border border-slate-200 text-slate-600 font-bold text-xs rounded-xl hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="edit-coupon-form"
                disabled={submitting}
                className="px-4 py-2 bg-[#753C8D] hover:bg-[#602e75] text-white font-bold text-xs rounded-xl shadow-xs transition"
              >
                {submitting ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
