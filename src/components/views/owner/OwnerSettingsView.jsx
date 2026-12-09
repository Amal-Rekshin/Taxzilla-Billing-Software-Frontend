import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Building,
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Info,
  Key,
  Lock,
  Mail,
  Network,
  Plus,
  Printer,
  RefreshCw,
  Scale,
  Send,
  Server,
  Settings,
  Shield,
  Trash2
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';
import PrintSettingsTab from '../settings/PrintSettingsTab';
import '../settings/ui/settings-ui.css';
import OwnerEmailManagementView from './OwnerEmailManagementView';

export default function OwnerSettingsView({ initialTab = null }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState(() => {
    if (initialTab) return initialTab;
    try {
      const q = new URLSearchParams(window.location.search).get('tab');
      if (q && ['email', 'defaults', 'legal', 'ip-allowlist', 'print'].includes(q.toLowerCase())) {
        return q.toLowerCase();
      }
    } catch {}
    return 'email';
  }); // 'email' | 'defaults' | 'legal' | 'ip-allowlist' | 'print'

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  // Secret visibility toggles
  const [showSecrets, setShowSecrets] = useState({});

  // Step-Up Modal state
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const [stepUpPassword, setStepUpPassword] = useState('');
  const [stepUpVerifying, setStepUpVerifying] = useState(false);
  const [stepUpError, setStepUpError] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);

  // Add IP Modal state
  const [addIpOpen, setAddIpOpen] = useState(false);
  const [ipForm, setIpForm] = useState({ cidr: '', label: '' });

  const [defaultsForm, setDefaultsForm] = useState({
    maxFirms: 1,
    maxUsers: 10,
    validityDays: 1,
    setupLinkHours: 12,
  });

  const [legalForm, setLegalForm] = useState({
    termsUrl: '/terms',
    privacyUrl: '/privacy',
  });

  // 1. Fetch settings from /api/owner/settings
  const { data: settingsData, isLoading: settingsLoading, refetch: refetchSettings } = useQuery({
    queryKey: ['owner-settings'],
    queryFn: async () => {
      const res = await api.owner.settings.get();
      return res || {};
    },
  });

  // Populate forms when data loads
  useEffect(() => {
    if (settingsData) {
      if (settingsData.defaults) {
        setDefaultsForm((prev) => ({ ...prev, ...settingsData.defaults }));
      }
      if (settingsData.legal) {
        setLegalForm((prev) => ({ ...prev, ...settingsData.legal }));
      }
    }
  }, [settingsData]);

  // 2. Fetch Owner IP allowlist from /api/owner/ip-allowlist
  const { data: allowlist = [], isLoading: allowlistLoading } = useQuery({
    queryKey: ['owner-ip-allowlist'],
    queryFn: async () => {
      const res = await api.owner.ipAllowlist.list();
      return Array.isArray(res) ? res : [];
    },
  });

  // Helper to check if a secret is already configured in backend
  const isSecretSet = (group, key) => {
    const val = settingsData?.[group]?.[key];
    return val && typeof val === 'object' && val.isSet === true;
  };

  // Execute action with verified Step-Up Token
  const executePendingWithToken = async (stepUpToken) => {
    if (!pendingAction) return;

    try {
      if (pendingAction.type === 'saveGroup') {
        await api.owner.settings.updateGroup(pendingAction.group, pendingAction.updates, stepUpToken);
        const groupLabel =
          pendingAction.group === 'defaults'
            ? 'Organization Defaults'
            : pendingAction.group === 'legal'
            ? 'Legal & Compliance'
            : pendingAction.group === 'email'
            ? 'Email Delivery'
            : pendingAction.group;
        setFeedback({
          type: 'success',
          message: `${groupLabel} updated successfully and reflected across the application.`,
        });
        queryClient.invalidateQueries({ queryKey: ['owner-settings'] });
      } else if (pendingAction.type === 'addIp') {
        await api.owner.ipAllowlist.add(pendingAction.payload, stepUpToken);
        setFeedback({ type: 'success', message: 'Owner IP allowlist entry added successfully.' });
        queryClient.invalidateQueries({ queryKey: ['owner-ip-allowlist'] });
        setAddIpOpen(false);
      } else if (pendingAction.type === 'removeIp') {
        await api.owner.ipAllowlist.remove(pendingAction.id, stepUpToken);
        setFeedback({ type: 'success', message: 'Owner IP allowlist entry removed successfully.' });
        queryClient.invalidateQueries({ queryKey: ['owner-ip-allowlist'] });
      }
      setTimeout(() => setFeedback({ type: '', message: '' }), 5000);
      setStepUpOpen(false);
      setPendingAction(null);
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Operation failed.' });
      setStepUpOpen(false);
      setPendingAction(null);
    }
  };

  // Direct save with fallback to step-up if backend requires verification
  const handleSaveGroup = async (group, updates) => {
    try {
      await api.owner.settings.updateGroup(group, updates);
      const groupLabel =
        group === 'defaults'
          ? 'Organization Defaults'
          : group === 'legal'
          ? 'Legal & Compliance'
          : group === 'email'
          ? 'Email Delivery'
          : group;
      setFeedback({
        type: 'success',
        message: `${groupLabel} updated successfully and reflected across the application.`,
      });
      queryClient.invalidateQueries({ queryKey: ['owner-settings'] });
      setTimeout(() => setFeedback({ type: '', message: '' }), 5000);
    } catch (err) {
      if (err?.message === 'STEP_UP_REQUIRED' || err?.status === 403) {
        promptStepUp({ type: 'saveGroup', group, updates });
      } else {
        setFeedback({ type: 'error', message: err?.message || 'Operation failed.' });
        setTimeout(() => setFeedback({ type: '', message: '' }), 5000);
      }
    }
  };

  const handleStepUpSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!stepUpPassword) {
      setStepUpError('Password is required');
      return;
    }
    setStepUpVerifying(true);
    setStepUpError(null);
    try {
      const res = await api.auth.stepUp({ password: stepUpPassword });
      const token = res?.stepUpToken || res?.token;
      if (!token) throw new Error('No step-up token returned');
      await executePendingWithToken(token);
    } catch (err) {
      setStepUpError(err?.message || 'Step-up verification failed. Invalid password.');
    } finally {
      setStepUpVerifying(false);
    }
  };

  const promptStepUp = (action) => {
    setPendingAction(action);
    setStepUpPassword('');
    setStepUpError(null);
    setStepUpOpen(true);
  };

  return (
    <div className="mx-auto space-y-6">
      {/* Header */}
      <PageSectionHeader
        icon={Settings}
        title="Platform Settings & Delivery"
        description="Global delivery, system ceilings, legal compliance, and dedicated Owner CIDR IP allowlisting. Maintenance mode is Controlled exclusively by the Developer."
      />

      {/* Feedback banner */}
      {feedback.message && (
        <div
          className={`p-4 rounded-xl border flex items-center gap-3 text-sm animate-in fade-in duration-200 ${
            feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertTriangle className="w-5 h-5 shrink-0 text-rose-600" />
          ) : (
            <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
          )}
          <span className="font-semibold">{feedback.message}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto">
        {[
          { id: 'email', label: 'Email Delivery', icon: Mail },
          { id: 'print', label: 'Print', icon: Printer },
          { id: 'defaults', label: 'Organization Defaults', icon: Building },
          { id: 'legal', label: 'Legal & Compliance', icon: Scale },
          { id: 'ip-allowlist', label: 'Owner IP Allowlist', icon: Network },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-5 py-3 text-xs font-bold border-b-2 -mb-px transition-all cursor-pointer whitespace-nowrap ${
                active
                  ? 'border-[#753C8D] text-[#753C8D] bg-[#753C8D]/5'
                  : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Email Delivery & Centralized Management */}
      {activeTab === 'email' && (
        <OwnerEmailManagementView />
      )}

      {/* Tab: Print Settings (Level 2 Owner & Firm Defaults) */}
      {activeTab === 'print' && (
        <div className="tz-settings rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5 text-slate-900">
          <PrintSettingsTab
            roleScope="OWNER"
            showNotification={(msg) => {
              setFeedback({ type: 'success', message: msg });
              setTimeout(() => setFeedback({ type: '', message: '' }), 5000);
            }}
          />
        </div>
      )}

      {/* Tab 2: Defaults */}
      {activeTab === 'defaults' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">Organization & Account Defaults</h2>
              <p className="text-xs text-slate-500">Ceilings applied when new Admin accounts are created.</p>
            </div>
            <button
              type="button"
              onClick={() => handleSaveGroup('defaults', defaultsForm)}
              className="px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#633377] text-white font-bold text-xs shadow-xs cursor-pointer transition"
            >
              Save Defaults
            </button>
          </div>

          <div className="p-3.5 bg-purple-50/60 rounded-xl border border-purple-100 flex items-start gap-2.5 text-xs text-purple-950">
            <Info className="w-4 h-4 text-[#753C8D] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <span className="font-bold">Live Application Provisioning Ceilings:</span>
              <p className="text-slate-600 leading-relaxed">
                These defaults automatically govern new tenant creation: new organizations are provisioned with unlimited firms, {defaultsForm.maxUsers} user seat{defaultsForm.maxUsers > 1 ? 's' : ''}, {defaultsForm.validityDays} days initial validity, and {defaultsForm.setupLinkHours} hours onboarding setup token lifespan.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 bg-slate-50/60 rounded-xl border border-slate-200/80 space-y-1.5">
              <label className="block font-bold text-slate-700">Firms per Admin</label>
              <p className="text-[11px] text-slate-400">Users and Admins create firms themselves; there is no firm limit.</p>
              <div className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-100 font-bold text-slate-700">Unlimited</div>
            </div>

            <div className="p-4 bg-slate-50/60 rounded-xl border border-slate-200/80 space-y-1.5">
              <label className="block font-bold text-slate-700">Max Default Users per Organization</label>
              <p className="text-[11px] text-slate-400">Default employee user seats available before plan upgrade.</p>
              <input
                type="number"
                value={defaultsForm.maxUsers}
                onChange={(e) => setDefaultsForm({ ...defaultsForm, maxUsers: parseInt(e.target.value, 10) || 5 })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
              />
            </div>

            <div className="p-4 bg-slate-50/60 rounded-xl border border-slate-200/80 space-y-1.5">
              <label className="block font-bold text-slate-700">Default Subscription Validity (Days)</label>
              <p className="text-[11px] text-slate-400">Duration granted to new tenant organizations upon creation.</p>
              <input
                type="number"
                value={defaultsForm.validityDays}
                onChange={(e) => setDefaultsForm({ ...defaultsForm, validityDays: parseInt(e.target.value, 10) || 1 })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
              />
            </div>

            <div className="p-4 bg-slate-50/60 rounded-xl border border-slate-200/80 space-y-1.5">
              <label className="block font-bold text-slate-700">Setup Link Expiration (Hours)</label>
              <p className="text-[11px] text-slate-400">Lifetime of the initial onboarding password setup token.</p>
              <input
                type="number"
                value={defaultsForm.setupLinkHours}
                onChange={(e) => setDefaultsForm({ ...defaultsForm, setupLinkHours: parseInt(e.target.value, 10) || 48 })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Legal URLs */}
      {activeTab === 'legal' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">Legal Compliance & Terms URLs</h2>
              <p className="text-xs text-slate-500">Public compliance and policy links surfaced on tenant registration.</p>
            </div>
            <button
              type="button"
              onClick={() => handleSaveGroup('legal', legalForm)}
              className="px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#633377] text-white font-bold text-xs shadow-xs cursor-pointer transition"
            >
              Save Legal URLs
            </button>
          </div>

          <div className="p-3.5 bg-purple-50/60 rounded-xl border border-purple-100 flex items-start gap-2.5 text-xs text-purple-950">
            <Info className="w-4 h-4 text-[#753C8D] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <span className="font-bold">Public Compliance & App Reflection:</span>
              <p className="text-slate-600 leading-relaxed">
                These URLs are published dynamically to the public platform status API and immediately reflected in the application login screen, account activation forms, and user onboarding disclosures.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 bg-slate-50/60 rounded-xl border border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-bold text-slate-700">Terms of Service URL</label>
                {legalForm.termsUrl && (
                  <a
                    href={legalForm.termsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-[#753C8D] hover:underline flex items-center gap-0.5"
                  >
                    <span>Preview Link</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <input
                type="text"
                value={legalForm.termsUrl}
                onChange={(e) => setLegalForm({ ...legalForm, termsUrl: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-mono focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
              />
            </div>

            <div className="p-4 bg-slate-50/60 rounded-xl border border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-bold text-slate-700">Privacy Policy URL</label>
                {legalForm.privacyUrl && (
                  <a
                    href={legalForm.privacyUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-[#753C8D] hover:underline flex items-center gap-0.5"
                  >
                    <span>Preview Link</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <input
                type="text"
                value={legalForm.privacyUrl}
                onChange={(e) => setLegalForm({ ...legalForm, privacyUrl: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-mono focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: IP Allowlist */}
      {activeTab === 'ip-allowlist' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div>
                <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Active Allowlisted CIDR Ranges</h2>
                <p className="text-[11px] text-slate-400">Total active rules: {allowlist.length}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIpForm({ cidr: '', label: '' });
                  setAddIpOpen(true);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#753C8D] hover:bg-[#633377] text-white font-bold text-xs cursor-pointer shadow-xs transition"
              >
                <Plus className="w-4 h-4" />
                Add CIDR Entry
              </button>
            </div>

            {allowlistLoading ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading allowlist rules...</div>
            ) : allowlist.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs">
                No IP restrictions configured. Owner portal is accessible from any authorized IP.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-3">CIDR / Address</th>
                    <th className="px-6 py-3">Label</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3">Created</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {allowlist.map((rule) => (
                    <tr key={rule.id} className="hover:bg-slate-50/80">
                      <td className="px-6 py-3 font-mono font-bold text-purple-900">{rule.cidr}</td>
                      <td className="px-6 py-3 text-slate-700">{rule.label}</td>
                      <td className="px-6 py-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          Active
                        </span>
                      </td>
                      <td className="px-6 py-3 text-slate-400">
                        {rule.createdAt ? new Date(rule.createdAt).toLocaleDateString() : '—'}
                      </td>
                      <td className="px-6 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => promptStepUp({ type: 'removeIp', id: rule.id })}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Add IP Modal */}
      {addIpOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Add Owner IP Allowlist Rule</h3>
            <div className="space-y-3 text-xs">
              {allowlist.length === 0 && (
                <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 text-[11px] leading-relaxed">
                  <span className="font-bold">Initial Rule Lockout Protection:</span> When configuring the first allowlist rule, your current IP/host must be included to avoid locking yourself out of the Platform Owner Console.
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">CIDR / IP Address</label>
                <input
                  type="text"
                  placeholder="e.g. 127.0.0.1/32 or 192.168.1.0/24"
                  value={ipForm.cidr}
                  onChange={(e) => setIpForm({ ...ipForm, cidr: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-xs focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
                />
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-[10px] text-slate-400 font-medium">Quick presets:</span>
                  <button
                    type="button"
                    onClick={() => setIpForm({ cidr: '127.0.0.1/32', label: 'Localhost / Self (127.0.0.1)' })}
                    className="px-2 py-0.5 rounded bg-purple-50 text-[#753C8D] hover:bg-purple-100 text-[10px] font-bold border border-purple-200 cursor-pointer"
                  >
                    127.0.0.1/32 (Localhost)
                  </button>
                  <button
                    type="button"
                    onClick={() => setIpForm({ cidr: '0.0.0.0/0', label: 'Open Access (0.0.0.0/0)' })}
                    className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 hover:bg-slate-200 text-[10px] font-bold border border-slate-200 cursor-pointer"
                  >
                    0.0.0.0/0 (All IPs)
                  </button>
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Label</label>
                <input
                  type="text"
                  placeholder="e.g. Primary Headquarters Office"
                  value={ipForm.label}
                  onChange={(e) => setIpForm({ ...ipForm, label: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setAddIpOpen(false)}
                className="px-4 py-2 rounded-xl text-slate-600 font-semibold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!ipForm.cidr.trim()}
                onClick={() => {
                  setAddIpOpen(false);
                  promptStepUp({ type: 'addIp', payload: ipForm });
                }}
                className="px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#633377] text-white font-bold text-xs shadow-xs cursor-pointer disabled:opacity-50"
              >
                Proceed to Step-Up
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Step-Up Verification Modal */}
      {stepUpOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleStepUpSubmit}
            className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#753C8D]/10 text-[#753C8D] flex items-center justify-center font-bold">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Step-Up Verification</h3>
                <p className="text-[11px] text-slate-500">Confirm your Owner password to apply sensitive changes</p>
              </div>
            </div>

            {stepUpError && (
              <div className="p-3 rounded-xl bg-rose-50 text-rose-800 border border-rose-200 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{stepUpError}</span>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-700">Account Password</label>
              </div>
              <input
                type="password"
                placeholder="Enter password"
                value={stepUpPassword}
                onChange={(e) => setStepUpPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
                autoFocus
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setStepUpOpen(false);
                  setPendingAction(null);
                }}
                className="px-3 py-2 rounded-xl text-slate-600 font-semibold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={stepUpVerifying || !stepUpPassword}
                className="px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#633377] text-white font-bold text-xs shadow-xs cursor-pointer disabled:opacity-50 transition"
              >
                {stepUpVerifying ? 'Verifying...' : 'Confirm & Apply'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
