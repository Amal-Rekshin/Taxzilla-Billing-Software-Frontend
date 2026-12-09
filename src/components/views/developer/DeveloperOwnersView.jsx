import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Ban, Check, CheckCircle2, Copy, ExternalLink, Eye, EyeOff, KeyRound, LogOut, Mail, RefreshCw, ShieldCheck, UserPlus, X, Crown } from 'lucide-react';
import { useState } from 'react';
import { resolveFrontendLink } from '../../../config/env';
import api from '../../../services/api';
import { BACKEND_ENV_USERS } from '../../../utils/envUsers';
import { formatPhoneInput, getPhoneMaxLength, isValidPhone } from '../../../utils/validationUtils';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function DeveloperOwnersView() {
  const defaultDevPassword = ''; // typed by the developer for step-up; never pre-filled
  const queryClient = useQueryClient();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', stepUpPassword: defaultDevPassword });
  const [showStepUpPassword, setShowStepUpPassword] = useState(false);
  const [showSuspendStepUpPassword, setShowSuspendStepUpPassword] = useState(false);
  const [createResult, setCreateResult] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [actionModal, setActionModal] = useState(null); // { type: 'suspend', target }
  const [feedbackModal, setFeedbackModal] = useState(null); // { title, message, link }
  const [reason, setReason] = useState('');
  const [stepUpPassword, setStepUpPassword] = useState(defaultDevPassword);
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['dev', 'owners'],
    queryFn: () => api.dev.owners.list({ size: 50 }),
  });

  const handleCreateOwner = async (e) => {
    e.preventDefault();
    setError(null);
    if (!form.stepUpPassword) {
      setError('Developer password confirmation is required for step-up verification.');
      return;
    }
    if (form.phone && !isValidPhone(form.phone)) {
      setError('Please enter a valid 10-digit phone number (or +91 followed by 10 digits)');
      return;
    }
    setIsSubmitting(true);
    try {
      const stepUpFn = api.dev?.auth?.stepUp || api.auth.stepUp;
      const stepUp = await stepUpFn({ password: form.stepUpPassword });
      if (!stepUp?.stepUpToken) {
        throw new Error('Failed to obtain step-up verification token. Please verify your password.');
      }
      const res = await api.dev.owners.create(
        {
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || undefined,
          password: form.password || undefined,
        },
        stepUp.stepUpToken
      );
      setCreateResult(res);
      queryClient.invalidateQueries({ queryKey: ['dev', 'owners'] });
      queryClient.invalidateQueries({ queryKey: ['dev', 'dashboard'] });
    } catch (err) {
      const msg = err?.data?.message || err?.message || 'Failed to create OWNER';
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSuspendOwner = async (e) => {
    e.preventDefault();
    setError(null);
    if (!stepUpPassword) {
      setError('Developer password confirmation is required for step-up verification.');
      return;
    }
    setIsSubmitting(true);
    try {
      const stepUpFn = api.dev?.auth?.stepUp || api.auth.stepUp;
      const stepUp = await stepUpFn({ password: stepUpPassword });
      if (!stepUp?.stepUpToken) {
        throw new Error('Failed to obtain step-up verification token. Please verify your password.');
      }
      await api.dev.owners.suspend(actionModal.target.id, reason, stepUp.stepUpToken);
      setActionModal(null);
      queryClient.invalidateQueries({ queryKey: ['dev', 'owners'] });
      setFeedbackModal({
        title: 'Owner Suspended',
        message: `Owner account ${actionModal.target.email} has been suspended successfully.`,
      });
    } catch (err) {
      const msg = err?.data?.message || err?.message || 'Failed to suspend OWNER';
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReactivateOwner = async (owner) => {
    try {
      await api.dev.owners.reactivate(owner.id);
      refetch();
      setFeedbackModal({
        title: 'Owner Reactivated',
        message: `Owner account ${owner.email} has been reactivated.`,
      });
    } catch (err) {
      setFeedbackModal({
        title: 'Action Failed',
        message: err?.data?.message || err?.message || 'Failed to reactivate OWNER',
      });
    }
  };

  const handleResetPassword = async (owner) => {
    try {
      const res = await api.dev.owners.resetPassword(owner.id);
      setFeedbackModal({
        title: 'Password Reset Setup Link',
        message: `A setup link has been generated for ${owner.name} (${owner.email}):`,
        link: res?.setupLink ? resolveFrontendLink(res.setupLink) : null,
      });
    } catch (err) {
      setFeedbackModal({
        title: 'Action Failed',
        message: err?.data?.message || err?.message || 'Failed to reset password',
      });
    }
  };

  const handleForceLogout = async (owner) => {
    try {
      await api.dev.owners.forceLogout(owner.id);
      refetch();
      setFeedbackModal({
        title: 'Forced Logout Completed',
        message: `All active sessions and refresh tokens for ${owner.name} (${owner.email}) have been revoked.`,
      });
    } catch (err) {
      setFeedbackModal({
        title: 'Action Failed',
        message: err?.data?.message || err?.message || 'Failed to force logout',
      });
    }
  };

  const owners = data?.content || [];

  return (
    <div className="space-y-4">
      <PageSectionHeader
        icon={Crown}
        title="Owners (Super Super Admins)"
        description="Create and govern Level 2 OWNER accounts. Last active OWNER cannot be suspended."
        tone="dark"
        actions={<>
          <button
            type="button"
            onClick={() => refetch()}
            aria-label="Refresh owners"
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setCreateResult(null);
              setError(null);
              setForm({ name: '', email: '', phone: '', password: '', stepUpPassword: defaultDevPassword });
              setDrawerOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition"
          >
            <UserPlus className="w-4 h-4" />
            Create OWNER
          </button>
        </>}
      />

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] font-bold border-b border-slate-800">
            <tr>
              <th className="py-3 px-4">Owner</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Last Login</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {isLoading ? (
              <tr><td colSpan={4} className="py-8 text-center text-slate-500">Loading owners...</td></tr>
            ) : owners.length === 0 ? (
              <tr><td colSpan={4} className="py-8 text-center text-slate-500">No OWNER accounts found.</td></tr>
            ) : (
              owners.map((o) => (
                <tr key={o.id} className="hover:bg-slate-800/40">
                  <td className="py-3 px-4">
                    <div className="font-bold text-white">{o.name}</div>
                    <div className="text-[11px] text-slate-400">{o.email}</div>
                  </td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      o.status === 'ACTIVE' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                    }`}>
                      {o.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-400">
                    {o.lastLoginAt ? new Date(o.lastLoginAt).toLocaleString() : 'Never'}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-end gap-1.5 flex-wrap">
                      {o.status === 'SUSPENDED' ? (
                        <button
                          type="button"
                          onClick={() => handleReactivateOwner(o)}
                          className="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Reactivate
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setReason('');
                            setStepUpPassword('');
                            setError(null);
                            setActionModal({ type: 'suspend', target: o });
                          }}
                          className="px-2 py-1 rounded-lg bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" /> Suspend
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleResetPassword(o)}
                        className="px-2 py-1 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" /> Reset Password
                      </button>
                      <button
                        type="button"
                        onClick={() => handleForceLogout(o)}
                        className="px-2 py-1 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" /> Force Logout
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create Owner Drawer */}
      {drawerOpen && (
        <div role="dialog" aria-modal="true" aria-label="Create OWNER" className="fixed inset-0 z-50 bg-black/60 flex justify-end">
          <div className="bg-slate-900 border-l border-slate-800 w-full max-w-md p-6 space-y-4 overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#85C041]" />
                <h2 className="text-base font-black text-white">Create Level 2 OWNER</h2>
              </div>
              <button type="button" aria-label="Close drawer" onClick={() => setDrawerOpen(false)} className="p-1.5 text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {createResult ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#85C041] shrink-0" />
                  <span>OWNER account successfully created!</span>
                </div>
                {createResult.setupLink && (
                  <div className="space-y-2">
                    <label className="block text-[11px] font-bold text-slate-300">Activation / Setup Link</label>
                    <div className="flex items-center gap-2">
                      <code className="block flex-1 p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-purple-300 break-all select-all font-mono">
                        {resolveFrontendLink(createResult.setupLink)}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(resolveFrontendLink(createResult.setupLink));
                          setCopiedLink(true);
                          setTimeout(() => setCopiedLink(false), 2000);
                        }}
                        className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                        title="Copy setup link"
                      >
                        {copiedLink ? <Check className="w-4 h-4 text-[#85C041]" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <a
                        href={resolveFrontendLink(createResult.setupLink)}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 py-2 px-3 rounded-xl bg-[#753C8D]/25 hover:bg-[#753C8D]/40 text-purple-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition border border-[#753C8D]/40"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open Setup Page Directly
                      </a>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-800/60 border border-slate-700 text-[11px] text-slate-300 space-y-1">
                      <div className="flex items-center gap-1.5 text-[#85C041] font-semibold">
                        <Mail className="w-3.5 h-3.5" />
                        <span>Email Notification:</span>
                      </div>
                      <p className="text-slate-400 leading-normal">
                        An invite was queued for {form.email}. With active Gmail API or SMTP credentials configured in .env, it delivers straight to their inbox. You can also send or open the setup link directly.
                      </p>
                    </div>
                  </div>
                )}
                <button type="button" onClick={() => setDrawerOpen(false)} className="w-full py-2.5 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold cursor-pointer transition">
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreateOwner} className="space-y-3.5">
                {error && (
                  <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                    <span>{error}</span>
                  </div>
                )}
                <div>
                  <label htmlFor="owner-name" className="block text-xs font-bold text-slate-300 mb-1">Full Name</label>
                  <input
                    id="owner-name"
                    required
                    placeholder="e.g. Platform Owner"
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-[#753C8D]"
                  />
                </div>
                <div>
                  <label htmlFor="owner-email" className="block text-xs font-bold text-slate-300 mb-1">Email</label>
                  <input
                    id="owner-email"
                    type="email"
                    required
                    placeholder="e.g. bob@example.com"
                    value={form.email}
                    onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-[#753C8D]"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="owner-phone" className="block text-xs font-bold text-slate-300">Phone Number (Optional)</label>
                    <span className="text-[10px] text-slate-400">
                      {form.phone ? `${form.phone.replace(/\D/g, '').slice(0, 10).length}/10 digits` : '10 digits limit'}
                    </span>
                  </div>
                  <input
                    id="owner-phone"
                    type="tel"
                    inputMode="tel"
                    maxLength={getPhoneMaxLength(form.phone)}
                    placeholder="e.g. 9876543210 or +919876543210"
                    value={form.phone}
                    onChange={(e) => setForm((p) => ({ ...p, phone: formatPhoneInput(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-[#753C8D]"
                  />
                </div>
                <div>
                  <label htmlFor="owner-password" className="block text-xs font-bold text-slate-300 mb-1">
                    Direct Password (Optional)
                  </label>
                  <input
                    id="owner-password"
                    type="password"
                    placeholder="Leave blank to generate an invitation link"
                    value={form.password}
                    onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-[#753C8D]"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">If specified, the owner can log in immediately with this password.</p>
                </div>
                <div className="pt-2 border-t border-slate-800">
                  <label htmlFor="owner-stepup" className="block text-xs font-bold text-[#85C041] mb-1">
                    Confirm Your Password (Step-Up Verification)
                  </label>
                  <div className="relative">
                    <input
                      id="owner-stepup"
                      type={showStepUpPassword ? 'text' : 'password'}
                      required
                      placeholder="Enter your Developer password"
                      value={form.stepUpPassword}
                      onChange={(e) => setForm((p) => ({ ...p, stepUpPassword: e.target.value }))}
                      className="w-full pl-3 pr-10 py-2 rounded-xl bg-slate-950 border border-[#753C8D]/50 text-white text-xs focus:outline-none focus:border-[#753C8D]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowStepUpPassword((p) => !p)}
                      aria-label={showStepUpPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1 rounded-lg"
                    >
                      {showStepUpPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">Privileged operation: Developer password confirmation is required.</p>
                </div>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold cursor-pointer transition disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4 text-[#85C041]" />
                  <span>{isSubmitting ? 'Creating OWNER...' : 'Create OWNER'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Suspend Owner Modal */}
      {actionModal && (
        <div role="dialog" aria-modal="true" aria-label="Suspend OWNER" className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleSuspendOwner} className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-3">
            <h2 className="text-base font-black text-white">Suspend {actionModal.target.name}</h2>
            {error && <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs">{error}</div>}
            <div>
              <label htmlFor="suspend-reason" className="block text-xs font-bold text-slate-300 mb-1">Written Reason</label>
              <textarea
                id="suspend-reason"
                required
                minLength={5}
                rows={2}
                placeholder="Reason for suspension (logged to immutable audit trail)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label htmlFor="suspend-stepup" className="block text-xs font-bold text-amber-300 mb-1">Confirm Your Password (Step-Up)</label>
              <div className="relative">
                <input
                  id="suspend-stepup"
                  type={showSuspendStepUpPassword ? 'text' : 'password'}
                  required
                  placeholder="Enter your Developer password"
                  value={stepUpPassword}
                  onChange={(e) => setStepUpPassword(e.target.value)}
                  className="w-full pl-3 pr-10 py-2 rounded-xl bg-slate-950 border border-amber-500/50 text-white text-xs focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={() => setShowSuspendStepUpPassword((p) => !p)}
                  aria-label={showSuspendStepUpPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1 rounded-lg"
                >
                  {showSuspendStepUpPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? 'Suspending...' : 'Suspend'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Feedback / Link Modal */}
      {feedbackModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h3 className="text-sm font-black text-white">{feedbackModal.title}</h3>
              <button
                type="button"
                onClick={() => setFeedbackModal(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{feedbackModal.message}</p>
            {feedbackModal.link && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <code className="block flex-1 p-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-purple-300 break-all select-all font-mono">
                    {feedbackModal.link}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(feedbackModal.link);
                      setFeedbackModal((prev) => prev ? { ...prev, copied: true } : prev);
                    }}
                    className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                    title="Copy setup link"
                  >
                    {feedbackModal.copied ? <span className="text-[10px] font-bold text-[#85C041]">Copied</span> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={feedbackModal.link}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 py-2 px-3 rounded-xl bg-[#753C8D]/25 hover:bg-[#753C8D]/40 text-purple-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition border border-[#753C8D]/40"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Setup Page Directly
                  </a>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-800/60 border border-slate-700 text-[11px] text-slate-300 space-y-1">
                  <div className="flex items-center gap-1.5 text-[#85C041] font-semibold">
                    <Mail className="w-3.5 h-3.5" />
                    <span>Email Dispatch Notice:</span>
                  </div>
                  <p className="text-slate-400 leading-normal">
                    This password reset link was automatically enqueued to the user's Gmail. If an active Google App Password is set in <code className="text-[#85C041]">.env</code>, it delivers to their inbox. You can also open the setup page directly using the button above.
                  </p>
                </div>
              </div>
            )}
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setFeedbackModal(null)}
                className="px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold cursor-pointer transition shadow-xs"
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
