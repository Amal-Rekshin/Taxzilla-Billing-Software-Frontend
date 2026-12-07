import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Check,
  CheckCircle,
  CreditCard,
  Edit2,
  History,
  Lock,
  Plus,
  Sparkles,
  X,
  Zap
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function OwnerPlansView() {
  const queryClient = useQueryClient();
  const location = useLocation();
  const isDev = location.pathname.startsWith('/developer');

  const [editDrawer, setEditDrawer] = useState({ open: false, plan: null });
  const [createDrawer, setCreateDrawer] = useState(false);
  const [versionsModal, setVersionsModal] = useState({ open: false, plan: null, versions: [], loading: false });

  // Price-change dialog
  const [priceChangeModal, setPriceChangeModal] = useState({
    open: false,
    plan: null,
    oldPriceMonthly: 0,
    newPriceMonthly: 0,
    oldPriceYearly: 0,
    newPriceYearly: 0,
    pendingPayload: null,
  });
  const [stepUpPassword, setStepUpPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  // Form states
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    description: '',
    trialDays: 14,
    sortOrder: 1,
    isHighlighted: false,
    priceMonthly: 499,
    priceYearly: 4999,
    maxFirms: 1,
    maxUsers: 5,
  });

  const [createForm, setCreateForm] = useState({
    code: '',
    name: '',
    description: '',
    trialDays: 14,
    sortOrder: 1,
    isHighlighted: false,
    priceMonthly: 499,
    priceYearly: 4999,
    maxFirms: 1,
    maxUsers: 5,
  });

  // Query plans
  const { data: rawPlans = [], isLoading } = useQuery({
    queryKey: ['owner', 'plans'],
    queryFn: () => api.owner.plans.list(),
  });

  // Automatically arrange plans by customize arrange order (sortOrder ASC)
  const plans = useMemo(() => {
    if (!Array.isArray(rawPlans)) return [];
    const hasExplicitSortOrder = rawPlans.some((p) => p.sortOrder != null);
    if (!hasExplicitSortOrder) return [...rawPlans];
    return [...rawPlans].sort((a, b) => {
      const orderA = a.sortOrder != null ? Number(a.sortOrder) : 999999;
      const orderB = b.sortOrder != null ? Number(b.sortOrder) : 999999;
      return orderA - orderB;
    });
  }, [rawPlans]);

  const handleOpenEdit = (plan) => {
    setError(null);
    setSuccessMsg(null);
    const ent = plan?.entitlements || {};
    const firms = typeof ent === 'object' && ent.maxFirms != null ? Number(ent.maxFirms) : 1;
    const users = typeof ent === 'object' && ent.maxUsers != null ? Number(ent.maxUsers) : 5;
    setFormData({
      code: plan.code || '',
      name: plan.name || '',
      description: plan.description || '',
      trialDays: plan.trialDays ?? 14,
      sortOrder: plan.sortOrder ?? 1,
      isHighlighted: Boolean(plan.isHighlighted),
      priceMonthly: plan.priceMonthly != null ? Number(plan.priceMonthly) : 0,
      priceYearly: plan.priceYearly != null ? Number(plan.priceYearly) : 0,
      maxFirms: firms,
      maxUsers: users,
    });
    setEditDrawer({ open: true, plan });
  };

  const handleOpenVersions = async (plan) => {
    setVersionsModal({ open: true, plan, versions: [], loading: true });
    try {
      const vers = await api.owner.plans.versions(plan.id);
      setVersionsModal({ open: true, plan, versions: vers || [], loading: false });
    } catch (err) {
      console.error('Failed to load plan versions', err);
      setVersionsModal({ open: true, plan, versions: [], loading: false });
    }
  };

  const handleReorder = async (plan, delta) => {
    const currentOrder = Number(plan.sortOrder) || 0;
    const newOrder = Math.max(0, currentOrder + delta);
    if (newOrder === currentOrder) return;
    try {
      if (api.owner?.plans?.reorder) {
        await api.owner.plans.reorder(plan.id, newOrder);
      } else {
        await api.owner.plans.update(plan.id, { sortOrder: newOrder });
      }
      queryClient.invalidateQueries({ queryKey: ['owner', 'plans'] });
    } catch (err) {
      console.error('Failed to reorder plan:', err);
    }
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const plan = editDrawer.plan;
    if (!plan) return;

    const oldM = Number(plan.priceMonthly || 0);
    const newM = Math.max(0, Number(formData.priceMonthly || 0));
    const oldY = Number(plan.priceYearly || 0);
    const newY = Math.max(0, Number(formData.priceYearly || 0));

    const payload = {
      code: (formData.code || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_'),
      name: formData.name.trim(),
      description: formData.description.trim(),
      trialDays: Math.max(0, parseInt(formData.trialDays, 10) || 0),
      sortOrder: Math.max(0, parseInt(formData.sortOrder, 10) || 0),
      isHighlighted: Boolean(formData.isHighlighted),
      priceMonthly: newM,
      priceYearly: newY,
      entitlements: {
        maxFirms: Number(formData.maxFirms || 1),
        maxUsers: Number(formData.maxUsers || 5),
      },
    };

    const isPriceChanged = oldM !== newM || oldY !== newY;

    if (isPriceChanged) {
      setStepUpPassword('');
      setPriceChangeModal({
        open: true,
        plan,
        oldPriceMonthly: oldM,
        newPriceMonthly: newM,
        oldPriceYearly: oldY,
        newPriceYearly: newY,
        pendingPayload: payload,
      });
    } else {
      executeSave(plan.id, payload, null);
    }
  };

  const handleConfirmPriceChange = async (e) => {
    e.preventDefault();
    setError(null);
    if (!stepUpPassword) {
      setError('Password is required for step-up verification.');
      return;
    }
    setSubmitting(true);
    try {
      const stepUp = await api.auth.stepUp({ password: stepUpPassword });
      const token = stepUp?.stepUpToken;
      await executeSave(priceChangeModal.plan.id, priceChangeModal.pendingPayload, token);
      setPriceChangeModal({ open: false, plan: null });
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Verification failed');
      setSubmitting(false);
    }
  };

  const executeSave = async (planId, payload, stepUpToken) => {
    setSubmitting(true);
    try {
      await api.owner.plans.update(planId, payload, stepUpToken);
      setSuccessMsg('Plan updated successfully! A new plan version has been created.');
      setEditDrawer({ open: false, plan: null });
      queryClient.invalidateQueries({ queryKey: ['owner', 'plans'] });
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to update plan');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await api.owner.plans.create({
        code: createForm.code.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_'),
        name: createForm.name.trim(),
        description: createForm.description.trim(),
        trialDays: Math.max(0, parseInt(createForm.trialDays, 10) || 0),
        sortOrder: Math.max(0, parseInt(createForm.sortOrder, 10) || 0),
        isHighlighted: Boolean(createForm.isHighlighted),
        priceMonthly: Math.max(0, Number(createForm.priceMonthly) || 0),
        priceYearly: Math.max(0, Number(createForm.priceYearly) || 0),
        entitlements: {
          maxFirms: Number(createForm.maxFirms || 1),
          maxUsers: Number(createForm.maxUsers || 5),
        },
      });
      setSuccessMsg('New plan created successfully!');
      setCreateDrawer(false);
      setCreateForm({
        code: '',
        name: '',
        description: '',
        trialDays: 14,
        sortOrder: (plans.length + 1),
        isHighlighted: false,
        priceMonthly: 499,
        priceYearly: 4999,
        maxFirms: 1,
        maxUsers: 5,
      });
      queryClient.invalidateQueries({ queryKey: ['owner', 'plans'] });
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to create plan');
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchive = async (plan) => {
    if (!window.confirm(`Are you sure you want to archive plan "${plan.name}"?`)) return;
    try {
      await api.owner.plans.archive(plan.id);
      queryClient.invalidateQueries({ queryKey: ['owner', 'plans'] });
    } catch (err) {
      setError(err?.message || 'Failed to archive plan');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageSectionHeader
        tone={isDev ? 'dark' : 'light'}
        icon={CreditCard}
        title="Plans & Pricing Control"
        description="Create, edit, and version subscription plans. Changing a plan price creates a new version and requires step-up verification. Existing subscribers retain their version."
        actions={<>
        <button
          type="button"
          onClick={() => setCreateDrawer(true)}
          className={`inline-flex items-center gap-2 px-4 py-2 font-bold text-xs rounded-xl shadow-xs transition cursor-pointer ${
            isDev
              ? 'bg-[#85C041] hover:bg-[#72a736] text-slate-950 font-black'
              : 'bg-[#753C8D] hover:bg-[#602e75] text-white'
          }`}
        >
          <Plus className="w-4 h-4" />
          Create Plan
        </button>
        </>}
      />

      {/* Notifications */}
      {error && (
        <div className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
          isDev
            ? 'bg-rose-950/70 border-rose-500/40 text-rose-300'
            : 'bg-rose-50 border-rose-200 text-rose-700'
        }`}>
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-rose-400 hover:text-rose-200 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
          isDev
            ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300'
            : 'bg-emerald-50 border-emerald-200 text-emerald-700'
        }`}>
          <span className="flex items-center gap-1.5">
            <CheckCircle className="w-4 h-4 text-emerald-500" />
            {successMsg}
          </span>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-400 hover:text-emerald-200 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Plans List */}
      {isLoading ? (
        <div className="text-center py-12 text-slate-400 text-xs">Loading plans...</div>
      ) : plans.length === 0 ? (
        <div className={`border rounded-2xl p-8 text-center text-xs ${
          isDev ? 'bg-slate-900 border-slate-800 text-slate-400' : 'bg-white border-slate-200 text-slate-500'
        }`}>
          No subscription plans found. Create your first plan above.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {plans.map((p) => (
            <div
              key={p.id}
              className={`border rounded-3xl p-6 transition-all duration-200 flex flex-col justify-between shadow-2xs hover:shadow-lg relative ${
                p.isHighlighted
                  ? isDev
                    ? 'bg-slate-900 border-2 border-[#85C041] ring-4 ring-[#85C041]/10 shadow-md text-white'
                    : 'bg-white border-2 border-[#753C8D] ring-4 ring-[#753C8D]/10 shadow-md text-slate-900'
                  : isDev
                  ? 'bg-slate-900 border-slate-800 hover:border-purple-500/40 text-white'
                  : 'bg-white border-slate-200/80 hover:border-purple-300 text-slate-900'
              }`}
            >
              <div>
                {/* Header Badges */}
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={`text-[10px] font-mono uppercase px-2.5 py-1 rounded-lg font-bold tracking-wider ${
                      isDev ? 'bg-slate-950 text-slate-300 border border-slate-800' : 'bg-purple-50 text-[#753C8D] border border-purple-100'
                    }`}>
                      {p.code}
                    </span>
                    {p.isHighlighted && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-xs">
                        <Sparkles className="w-3 h-3 text-amber-100 fill-amber-100" />
                        Featured
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                      isDev
                        ? 'bg-purple-900/40 text-purple-300 border-purple-500/30'
                        : 'bg-purple-50 text-[#753C8D] border-purple-100'
                    }`}>
                      v{p.version || 1}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                        p.status === 'ACTIVE'
                          ? isDev
                            ? 'bg-[#85C041]/20 text-[#85C041] border border-[#85C041]/40'
                            : 'bg-[#85C041]/15 text-[#466723] border border-[#85C041]/30'
                          : isDev
                          ? 'bg-slate-950 text-slate-500 border border-slate-800'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                </div>

                <h3 className={`text-lg font-black tracking-tight ${isDev ? 'text-white' : 'text-slate-900'}`}>{p.name}</h3>
                <p className={`text-xs mt-1 min-h-[36px] leading-relaxed ${isDev ? 'text-slate-400' : 'text-slate-500'}`}>
                  {p.description || 'Full platform capabilities with unified tenant auto-inheritance.'}
                </p>

                {/* Minimalist Pricing Section */}
                <div className={`mt-4 pt-4 border-t border-dashed ${isDev ? 'border-slate-800' : 'border-slate-200/80'}`}>
                  <div className="flex items-baseline gap-1">
                    <span className={`text-3xl font-black tracking-tight ${isDev ? 'text-white' : 'text-slate-900'}`}>
                      ₹{p.priceMonthly ?? 0}
                    </span>
                    <span className="text-xs font-semibold text-slate-400">/ month</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 mt-1.5">
                    <span>₹{p.priceYearly ?? 0} / year billed annually</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#85C041]/15 text-[#466723] border border-[#85C041]/30">
                      Save Annual
                    </span>
                  </div>
                </div>

                {/* Feature Highlights */}
                <div className="mt-5 space-y-2.5 text-xs">
                  <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                    <div className="w-4 h-4 rounded-full bg-[#85C041]/15 text-[#548021] flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </div>
                    <span className="font-medium">GST Invoicing, B2B Filing &amp; Ledgers</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                    <div className="w-4 h-4 rounded-full bg-[#85C041]/15 text-[#548021] flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </div>
                    <span className="font-medium">Multi-Firm &amp; Branch Cloud Accounting</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                    <div className="w-4 h-4 rounded-full bg-[#85C041]/15 text-[#548021] flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </div>
                    <span className="font-medium">Real-time Auto-Backup &amp; Data Sync</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="w-4 h-4 rounded-full bg-[#753C8D]/10 text-[#753C8D] flex items-center justify-center shrink-0">
                      <Sparkles className="w-2.5 h-2.5" />
                    </div>
                    <span className="font-semibold text-[#753C8D]">Subordinate Auto-Inheritance across all accounts</span>
                  </div>
                </div>

                {/* Validation Extend Count */}
                <div className={`mt-4 pt-3 border-t flex items-center justify-between text-[11px] ${
                  isDev ? 'border-slate-800 text-slate-400' : 'border-slate-100 text-slate-500'
                }`}>
                  <div className="flex items-center gap-1.5">
                    <span className="font-medium">Validation Extend:</span>
                    <span className={`font-bold font-mono px-1.5 py-0.5 rounded ${
                      isDev ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-700'
                    }`}>
                      {p.trialDays ?? 0} days
                    </span>
                  </div>
                </div>
              </div>

              {/* Action buttons */}
              <div className={`mt-5 pt-4 border-t flex items-center justify-between gap-2 ${
                isDev ? 'border-slate-800' : 'border-slate-100'
              }`}>
                <button
                  type="button"
                  onClick={() => handleOpenVersions(p)}
                  className={`inline-flex items-center gap-1.5 text-xs font-bold transition cursor-pointer ${
                    isDev ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-[#753C8D]'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  Price History
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(p)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-bold text-xs rounded-xl transition cursor-pointer shadow-2xs ${
                      isDev
                        ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                        : 'bg-purple-50 hover:bg-purple-100 text-[#753C8D] border border-purple-200/60'
                    }`}
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    Edit Plan
                  </button>
                  <button
                    type="button"
                    onClick={() => handleArchive(p)}
                    className={`p-1.5 rounded-xl transition cursor-pointer ${
                      isDev ? 'text-slate-400 hover:text-rose-400 hover:bg-rose-950/40' : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                    }`}
                    title="Archive Plan"
                  >
                    <Archive className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ─── EDIT PLAN DRAWER ──────────────────────────────────────────────── */}
      {editDrawer.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-end animate-in fade-in duration-150">
          <div className={`w-full max-w-lg h-full shadow-2xl flex flex-col justify-between border-l ${
            isDev ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
          }`}>
            <div className="flex flex-col flex-1 min-h-0">
              <div className={`p-5 border-b flex items-center justify-between ${
                isDev ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50/70'
              }`}>
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-purple-50 text-[#753C8D] flex items-center justify-center font-bold">
                    <Edit2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className={`text-base font-black ${isDev ? 'text-white' : 'text-slate-900'}`}>
                      Edit Plan: {editDrawer.plan?.name}
                    </h2>
                    <p className={`text-[11px] ${isDev ? 'text-slate-400' : 'text-slate-500'}`}>
                      Code: <span className="font-mono font-bold">{editDrawer.plan?.code}</span> (v{editDrawer.plan?.version})
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setEditDrawer({ open: false, plan: null })}
                  className={`p-1 rounded-lg cursor-pointer transition ${isDev ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-100'}`}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form id="edit-plan-form" onSubmit={handleSaveEdit} className="flex-1 overflow-y-auto p-6 space-y-4">
                <div>
                  <label className={`block text-xs font-bold mb-1.5 ${isDev ? 'text-slate-200' : 'text-slate-700'}`}>Plan Code *</label>
                  <input
                    type="text"
                    value={formData.code}
                    onChange={(e) => setFormData((f) => ({ ...f, code: e.target.value }))}
                    placeholder="e.g. ENTERPRISE_PLUS"
                    className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-medium uppercase font-mono outline-none transition focus:ring-2 focus:ring-[#753C8D]/30 focus:border-[#753C8D] ${
                      isDev ? 'bg-slate-950 border border-slate-700 text-white' : 'border border-slate-200 bg-white text-slate-900'
                    }`}
                    required
                  />
                  <span className={`text-[10px] mt-1 block ${isDev ? 'text-slate-400' : 'text-slate-400'}`}>
                    Unique alphanumeric identifier (e.g. PRO, ENTERPRISE_PLUS).
                  </span>
                </div>

                <div>
                  <label className={`block text-xs font-bold mb-1.5 ${isDev ? 'text-slate-200' : 'text-slate-700'}`}>Plan Name *</label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData((f) => ({ ...f, name: e.target.value }))}
                    className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-medium outline-none transition focus:ring-2 focus:ring-[#753C8D]/30 focus:border-[#753C8D] ${
                      isDev ? 'bg-slate-950 border border-slate-700 text-white' : 'border border-slate-200 bg-white text-slate-900'
                    }`}
                    required
                  />
                </div>

                <div>
                  <label className={`block text-xs font-bold mb-1.5 ${isDev ? 'text-slate-200' : 'text-slate-700'}`}>Description</label>
                  <textarea
                    rows={2}
                    value={formData.description}
                    onChange={(e) => setFormData((f) => ({ ...f, description: e.target.value }))}
                    className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-medium outline-none transition focus:ring-2 focus:ring-[#753C8D]/30 focus:border-[#753C8D] ${
                      isDev ? 'bg-slate-950 border border-slate-700 text-white' : 'border border-slate-200 bg-white text-slate-900'
                    }`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className={`block text-xs font-bold mb-1.5 ${isDev ? 'text-slate-200' : 'text-slate-700'}`}>
                      Monthly Price (₹) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      name="priceMonthly"
                      value={formData.priceMonthly}
                      onChange={(e) => setFormData((f) => ({ ...f, priceMonthly: e.target.value }))}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-medium outline-none transition focus:ring-2 focus:ring-[#753C8D]/30 focus:border-[#753C8D] ${
                        isDev ? 'bg-slate-950 border border-slate-700 text-white' : 'border border-slate-200 bg-white text-slate-900'
                      }`}
                      required
                    />
                  </div>
                  <div>
                    <label className={`block text-xs font-bold mb-1.5 ${isDev ? 'text-slate-200' : 'text-slate-700'}`}>
                      Yearly Price (₹) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      name="priceYearly"
                      value={formData.priceYearly}
                      onChange={(e) => setFormData((f) => ({ ...f, priceYearly: e.target.value }))}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-medium outline-none transition focus:ring-2 focus:ring-[#753C8D]/30 focus:border-[#753C8D] ${
                        isDev ? 'bg-slate-950 border border-slate-700 text-white' : 'border border-slate-200 bg-white text-slate-900'
                      }`}
                      required
                    />
                  </div>
                </div>

                <div className={`p-3.5 rounded-2xl text-[11px] flex gap-2.5 border ${
                  isDev ? 'bg-amber-950/40 border-amber-500/30 text-amber-300' : 'bg-amber-50/80 border-amber-200 text-amber-900'
                }`}>
                  <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${isDev ? 'text-amber-400' : 'text-amber-600'}`} />
                  <span className="leading-relaxed">
                    Changing Monthly or Yearly price will trigger a step-up verification dialog and write an audit log entry with both old and new prices. Existing subscribers keep their current version.
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className={`block text-xs font-bold mb-1.5 ${isDev ? 'text-slate-200' : 'text-slate-700'}`}>
                      Validation Extend Count (Days)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={formData.trialDays}
                      onChange={(e) => setFormData((f) => ({ ...f, trialDays: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-medium outline-none transition focus:ring-2 focus:ring-[#753C8D]/30 focus:border-[#753C8D] ${
                        isDev ? 'bg-slate-950 border border-slate-700 text-white' : 'border border-slate-200 bg-white text-slate-900'
                      }`}
                    />
                    <span className={`text-[10px] mt-1 block ${isDev ? 'text-slate-400' : 'text-slate-400'}`}>
                      Exact validity days applied on activation &amp; renewal (0 = billing cycle default).
                    </span>
                  </div>
                  <div>
                    <label className={`block text-xs font-bold mb-1.5 ${isDev ? 'text-slate-200' : 'text-slate-700'}`}>
                      Arrange Order
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={formData.sortOrder}
                      onChange={(e) => setFormData((f) => ({ ...f, sortOrder: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-medium outline-none transition focus:ring-2 focus:ring-[#753C8D]/30 focus:border-[#753C8D] ${
                        isDev ? 'bg-slate-950 border border-slate-700 text-white' : 'border border-slate-200 bg-white text-slate-900'
                      }`}
                    />
                    <span className={`text-[10px] mt-1 block ${isDev ? 'text-slate-400' : 'text-slate-400'}`}>
                      Catalog display sequence (lower numbers first).
                    </span>
                  </div>
                </div>

                {/* Highlight Checkbox */}
                <div>
                  <label className={`flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition ${
                    formData.isHighlighted
                      ? isDev
                        ? 'bg-[#85C041]/10 border-[#85C041]/40'
                        : 'bg-purple-50/80 border-[#753C8D]/40'
                      : isDev
                      ? 'bg-slate-950 border-slate-800 hover:border-slate-700'
                      : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                  }`}>
                    <input
                      type="checkbox"
                      checked={Boolean(formData.isHighlighted)}
                      onChange={(e) => setFormData((f) => ({ ...f, isHighlighted: e.target.checked }))}
                      className="mt-0.5 w-4 h-4 rounded text-[#753C8D] focus:ring-[#753C8D] border-slate-300 accent-[#753C8D] cursor-pointer"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <Sparkles className={`w-3.5 h-3.5 ${formData.isHighlighted ? 'text-amber-500 fill-amber-500' : 'text-slate-400'}`} />
                        <span className={isDev ? 'text-white' : 'text-slate-900'}>Highlight Plan (Most Popular / Featured)</span>
                      </div>
                      <p className={`text-[11px] mt-0.5 ${isDev ? 'text-slate-400' : 'text-slate-500'}`}>
                        Mark this plan tier with a featured border and "Most Popular" badge in all customer and admin catalog views.
                      </p>
                    </div>
                  </label>
                </div>
              </form>
            </div>

            <div className={`p-4 border-t flex items-center justify-end gap-2.5 ${
              isDev ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50/80'
            }`}>
              <button
                type="button"
                onClick={() => setEditDrawer({ open: false, plan: null })}
                className={`px-4 py-2.5 border font-bold text-xs rounded-xl cursor-pointer transition ${
                  isDev ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="edit-plan-form"
                disabled={submitting}
                className={`px-5 py-2.5 font-bold text-xs rounded-xl shadow-xs transition cursor-pointer ${
                  isDev
                    ? 'bg-[#85C041] hover:bg-[#72a736] text-slate-950 font-black'
                    : 'bg-[#753C8D] hover:bg-[#602e75] text-white'
                }`}
              >
                {submitting ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── CREATE PLAN DRAWER ────────────────────────────────────────────── */}
      {createDrawer && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-end animate-in fade-in duration-150">
          <div className={`w-full max-w-lg h-full shadow-2xl flex flex-col justify-between border-l ${
            isDev ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
          }`}>
            <div className="flex flex-col flex-1 min-h-0">
              <div className={`p-5 border-b flex items-center justify-between ${
                isDev ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50/70'
              }`}>
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-purple-50 text-[#753C8D] flex items-center justify-center font-bold">
                    <Plus className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className={`text-base font-black ${isDev ? 'text-white' : 'text-slate-900'}`}>Create New Plan</h2>
                    <p className={`text-[11px] ${isDev ? 'text-slate-400' : 'text-slate-500'}`}>Add a new plan tier with pricing and entitlements.</p>
                  </div>
                </div>
                <button
                  onClick={() => setCreateDrawer(false)}
                  className={`p-1 rounded-lg cursor-pointer transition ${isDev ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-100'}`}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form id="create-plan-form" onSubmit={handleCreateSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
                <div>
                  <label className={`block text-xs font-bold mb-1.5 ${isDev ? 'text-slate-200' : 'text-slate-700'}`}>Plan Code *</label>
                  <input
                    type="text"
                    value={createForm.code}
                    onChange={(e) => setCreateForm((f) => ({ ...f, code: e.target.value }))}
                    placeholder="e.g. enterprise_plus"
                    className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-medium uppercase font-mono outline-none transition focus:ring-2 focus:ring-[#753C8D]/30 focus:border-[#753C8D] ${
                      isDev ? 'bg-slate-950 border border-slate-700 text-white placeholder-slate-500' : 'border border-slate-200 bg-white text-slate-900'
                    }`}
                    required
                  />
                </div>

                <div>
                  <label className={`block text-xs font-bold mb-1.5 ${isDev ? 'text-slate-200' : 'text-slate-700'}`}>Plan Name *</label>
                  <input
                    type="text"
                    value={createForm.name}
                    onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Enterprise Plus"
                    className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-medium outline-none transition focus:ring-2 focus:ring-[#753C8D]/30 focus:border-[#753C8D] ${
                      isDev ? 'bg-slate-950 border border-slate-700 text-white placeholder-slate-500' : 'border border-slate-200 bg-white text-slate-900'
                    }`}
                    required
                  />
                </div>

                <div>
                  <label className={`block text-xs font-bold mb-1.5 ${isDev ? 'text-slate-200' : 'text-slate-700'}`}>Description</label>
                  <textarea
                    rows={2}
                    value={createForm.description}
                    onChange={(e) => setCreateForm((f) => ({ ...f, description: e.target.value }))}
                    placeholder="Brief description of who this plan is best suited for."
                    className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-medium outline-none transition focus:ring-2 focus:ring-[#753C8D]/30 focus:border-[#753C8D] ${
                      isDev ? 'bg-slate-950 border border-slate-700 text-white placeholder-slate-500' : 'border border-slate-200 bg-white text-slate-900'
                    }`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className={`block text-xs font-bold mb-1.5 ${isDev ? 'text-slate-200' : 'text-slate-700'}`}>Monthly Price (₹) *</label>
                    <input
                      type="number"
                      step="0.01"
                      name="priceMonthly"
                      value={createForm.priceMonthly}
                      onChange={(e) => setCreateForm((f) => ({ ...f, priceMonthly: e.target.value }))}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-medium outline-none transition focus:ring-2 focus:ring-[#753C8D]/30 focus:border-[#753C8D] ${
                        isDev ? 'bg-slate-950 border border-slate-700 text-white' : 'border border-slate-200 bg-white text-slate-900'
                      }`}
                      required
                    />
                  </div>
                  <div>
                    <label className={`block text-xs font-bold mb-1.5 ${isDev ? 'text-slate-200' : 'text-slate-700'}`}>Yearly Price (₹) *</label>
                    <input
                      type="number"
                      step="0.01"
                      name="priceYearly"
                      value={createForm.priceYearly}
                      onChange={(e) => setCreateForm((f) => ({ ...f, priceYearly: e.target.value }))}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-medium outline-none transition focus:ring-2 focus:ring-[#753C8D]/30 focus:border-[#753C8D] ${
                        isDev ? 'bg-slate-950 border border-slate-700 text-white' : 'border border-slate-200 bg-white text-slate-900'
                      }`}
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className={`block text-xs font-bold mb-1.5 ${isDev ? 'text-slate-200' : 'text-slate-700'}`}>
                      Validation Extend Count (Days)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={createForm.trialDays}
                      onChange={(e) => setCreateForm((f) => ({ ...f, trialDays: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-medium outline-none transition focus:ring-2 focus:ring-[#753C8D]/30 focus:border-[#753C8D] ${
                        isDev ? 'bg-slate-950 border border-slate-700 text-white' : 'border border-slate-200 bg-white text-slate-900'
                      }`}
                    />
                    <span className={`text-[10px] mt-1 block ${isDev ? 'text-slate-400' : 'text-slate-400'}`}>
                      Exact validity days applied on activation &amp; renewal (0 = billing cycle default).
                    </span>
                  </div>
                  <div>
                    <label className={`block text-xs font-bold mb-1.5 ${isDev ? 'text-slate-200' : 'text-slate-700'}`}>
                      Arrange Order
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={createForm.sortOrder}
                      onChange={(e) => setCreateForm((f) => ({ ...f, sortOrder: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-medium outline-none transition focus:ring-2 focus:ring-[#753C8D]/30 focus:border-[#753C8D] ${
                        isDev ? 'bg-slate-950 border border-slate-700 text-white' : 'border border-slate-200 bg-white text-slate-900'
                      }`}
                    />
                    <span className={`text-[10px] mt-1 block ${isDev ? 'text-slate-400' : 'text-slate-400'}`}>
                      Catalog display sequence (lower numbers first).
                    </span>
                  </div>
                </div>

                {/* Highlight Checkbox */}
                <div>
                  <label className={`flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition ${
                    createForm.isHighlighted
                      ? isDev
                        ? 'bg-[#85C041]/10 border-[#85C041]/40'
                        : 'bg-purple-50/80 border-[#753C8D]/40'
                      : isDev
                      ? 'bg-slate-950 border-slate-800 hover:border-slate-700'
                      : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                  }`}>
                    <input
                      type="checkbox"
                      checked={Boolean(createForm.isHighlighted)}
                      onChange={(e) => setCreateForm((f) => ({ ...f, isHighlighted: e.target.checked }))}
                      className="mt-0.5 w-4 h-4 rounded text-[#753C8D] focus:ring-[#753C8D] border-slate-300 accent-[#753C8D] cursor-pointer"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <Sparkles className={`w-3.5 h-3.5 ${createForm.isHighlighted ? 'text-amber-500 fill-amber-500' : 'text-slate-400'}`} />
                        <span className={isDev ? 'text-white' : 'text-slate-900'}>Highlight Plan (Most Popular / Featured)</span>
                      </div>
                      <p className={`text-[11px] mt-0.5 ${isDev ? 'text-slate-400' : 'text-slate-500'}`}>
                        Mark this plan tier with a featured border and "Most Popular" badge in all customer and admin catalog views.
                      </p>
                    </div>
                  </label>
                </div>
              </form>
            </div>

            <div className={`p-4 border-t flex items-center justify-end gap-2.5 ${
              isDev ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50/80'
            }`}>
              <button
                type="button"
                onClick={() => setCreateDrawer(false)}
                className={`px-4 py-2.5 border font-bold text-xs rounded-xl cursor-pointer transition ${
                  isDev ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="create-plan-form"
                disabled={submitting}
                className={`px-5 py-2.5 font-bold text-xs rounded-xl shadow-xs transition cursor-pointer ${
                  isDev
                    ? 'bg-[#85C041] hover:bg-[#72a736] text-slate-950 font-black'
                    : 'bg-[#753C8D] hover:bg-[#602e75] text-white'
                }`}
              >
                {submitting ? 'Creating...' : 'Create Plan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── PRICE CHANGE CONFIRMATION / STEP-UP DIALOG ────────────────────── */}
      {priceChangeModal.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className={`rounded-2xl max-w-md w-full p-6 shadow-2xl border space-y-4 ${
            isDev ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
          }`}>
            <div className="flex items-start gap-3">
              <div className={`p-2.5 rounded-xl shrink-0 ${
                isDev ? 'bg-amber-950/40 text-amber-400 border border-amber-500/30' : 'bg-amber-50 text-amber-600'
              }`}>
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className={`text-base font-bold ${isDev ? 'text-white' : 'text-slate-900'}`}>Confirm Price Change & Step-Up</h3>
                <p className={`text-xs mt-0.5 ${isDev ? 'text-slate-400' : 'text-slate-500'}`}>
                  Plan: <span className={`font-bold ${isDev ? 'text-white' : 'text-slate-800'}`}>{priceChangeModal.plan?.name}</span>
                </p>
              </div>
            </div>

            {/* Old vs New Comparison */}
            <div className={`border rounded-xl p-3.5 space-y-2.5 text-xs ${
              isDev ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}>
              <div className="flex items-center justify-between">
                <span className={`${isDev ? 'text-slate-400' : 'text-slate-500'} font-medium`}>Monthly Price:</span>
                <div className="flex items-center gap-2 font-bold font-mono">
                  <span className="text-slate-400 line-through">₹{priceChangeModal.oldPriceMonthly}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#753C8D]" />
                  <span className="text-[#85C041] bg-[#85C041]/15 border border-[#85C041]/30 px-2 py-0.5 rounded">
                    ₹{priceChangeModal.newPriceMonthly}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className={`${isDev ? 'text-slate-400' : 'text-slate-500'} font-medium`}>Yearly Price:</span>
                <div className="flex items-center gap-2 font-bold font-mono">
                  <span className="text-slate-400 line-through">₹{priceChangeModal.oldPriceYearly}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#753C8D]" />
                  <span className="text-[#85C041] bg-[#85C041]/15 border border-[#85C041]/30 px-2 py-0.5 rounded">
                    ₹{priceChangeModal.newPriceYearly}
                  </span>
                </div>
              </div>
            </div>

            <form onSubmit={handleConfirmPriceChange} className="space-y-4">
              <div>
                <label className={`block text-xs font-bold mb-1 ${isDev ? 'text-slate-200' : 'text-slate-700'}`}>
                  Owner Password for Step-Up Verification *
                </label>
                <input
                  type="password"
                  value={stepUpPassword}
                  onChange={(e) => setStepUpPassword(e.target.value)}
                  placeholder="Enter your account password"
                  className={`w-full px-3 py-2 rounded-xl text-xs font-medium outline-none focus:ring-1 focus:ring-[#753C8D] ${
                    isDev ? 'bg-slate-950 border border-slate-700 text-white placeholder-slate-500' : 'border border-slate-200 bg-white text-slate-900'
                  }`}
                  required
                  autoFocus
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPriceChangeModal({ open: false, plan: null })}
                  className={`px-4 py-2 border font-bold text-xs rounded-xl cursor-pointer ${
                    isDev ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`px-4 py-2 font-bold text-xs rounded-xl shadow-xs transition cursor-pointer ${
                    isDev ? 'bg-[#85C041] hover:bg-[#72a736] text-slate-950 font-black' : 'bg-[#753C8D] hover:bg-[#602e75] text-white'
                  }`}
                >
                  {submitting ? 'Verifying...' : 'Confirm & Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── VERSIONS & PRICE HISTORY MODAL ─────────────────────────────────── */}
      {versionsModal.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className={`rounded-2xl max-w-2xl w-full p-6 shadow-2xl border space-y-4 max-h-[85vh] flex flex-col justify-between ${
            isDev ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
          }`}>
            <div>
              <div className={`flex items-center justify-between pb-3 border-b ${
                isDev ? 'border-slate-800' : 'border-slate-200'
              }`}>
                <div className="flex items-center gap-2">
                  <History className={`w-5 h-5 ${isDev ? 'text-[#85C041]' : 'text-[#753C8D]'}`} />
                  <div>
                    <h3 className={`text-base font-bold ${isDev ? 'text-white' : 'text-slate-900'}`}>
                      Version & Price History: {versionsModal.plan?.name}
                    </h3>
                    <p className={`text-[11px] font-mono ${isDev ? 'text-slate-400' : 'text-slate-500'}`}>Code: {versionsModal.plan?.code}</p>
                  </div>
                </div>
                <button
                  onClick={() => setVersionsModal({ open: false, plan: null, versions: [], loading: false })}
                  className={`cursor-pointer ${isDev ? 'text-slate-400 hover:text-white' : 'text-slate-400 hover:text-slate-600'}`}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-4 overflow-y-auto max-h-[50vh]">
                {versionsModal.loading ? (
                  <div className="text-center py-8 text-slate-400 text-xs">Loading versions...</div>
                ) : versionsModal.versions.length === 0 ? (
                  <div className="text-center py-8 text-slate-400 text-xs">No version history found.</div>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className={`border-b text-[11px] font-bold uppercase ${
                        isDev ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'
                      }`}>
                        <th className="py-2.5 px-3">Version</th>
                        <th className="py-2.5 px-3">Monthly</th>
                        <th className="py-2.5 px-3">Yearly</th>
                        <th className="py-2.5 px-3">Effective From</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y text-xs ${isDev ? 'divide-slate-800' : 'divide-slate-100'}`}>
                      {versionsModal.versions.map((v, idx) => (
                        <tr key={v.id || idx} className={isDev ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'}>
                          <td className={`py-2.5 px-3 font-bold font-mono ${isDev ? 'text-[#85C041]' : 'text-[#753C8D]'}`}>
                            v{v.version}
                            {idx === 0 && (
                              <span className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                isDev ? 'bg-[#85C041]/20 text-[#85C041] border border-[#85C041]/40' : 'bg-[#85C041]/15 text-[#466723] border border-[#85C041]/30'
                              }`}>
                                Current
                              </span>
                            )}
                          </td>
                          <td className={`py-2.5 px-3 font-mono font-bold ${isDev ? 'text-white' : 'text-slate-900'}`}>₹{v.priceMonthly ?? 0}</td>
                          <td className={`py-2.5 px-3 font-mono font-bold ${isDev ? 'text-white' : 'text-slate-900'}`}>₹{v.priceYearly ?? 0}</td>
                          <td className={`py-2.5 px-3 ${isDev ? 'text-slate-400' : 'text-slate-500'}`}>
                            {v.effectiveFrom ? new Date(v.effectiveFrom).toLocaleDateString() : 'Initial'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            <div className={`pt-3 border-t flex justify-end ${isDev ? 'border-slate-800' : 'border-slate-200'}`}>
              <button
                type="button"
                onClick={() => setVersionsModal({ open: false, plan: null, versions: [], loading: false })}
                className={`px-4 py-2 border font-bold text-xs rounded-xl cursor-pointer ${
                  isDev ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

