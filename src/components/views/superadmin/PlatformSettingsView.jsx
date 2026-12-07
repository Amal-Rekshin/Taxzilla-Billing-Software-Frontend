import {
  AlertCircle,
  AlertTriangle,
  Building,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck,
  Info,
  Key,
  Lock,
  Mail,
  RefreshCw,
  Save,
  Send,
  Settings,
  Shield,
  ShieldAlert,
  Sliders,
  Sparkles,
  Users,
  X
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import defaultBrandLogo from '../../../assets/login_brand_logo.png';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

const DEFAULT_PLATFORM_SETTINGS = {
  platform: {
    name: 'Taxzilla Billing',
    logoUrl: defaultBrandLogo,
    supportEmail: 'support@example.com',
    supportPhone: 'xxxx',
  },
  email: {
    provider: 'AUTO',
    gmailClientId: '',
    gmailClientSecret: '',
    gmailRefreshToken: '',
    host: 'smtp.gmail.com',
    port: 587,
    username: '',
    password: '',
    fromName: 'Taxzilla Billing',
    fromAddress: '',
    useTls: true,
    brevoApiKey: '',
  },
  security: {
    minPasswordLength: 10,
    sessionTimeoutMinutes: 1440,
    maxFailedLogins: 5,
    lockoutMinutes: 15,
    superAdminIpAllowlist: [],
  },
  maintenance: {
    enabled: false,
    message: 'Taxzilla Billing is currently undergoing scheduled maintenance. Please check back shortly.',
  },
  defaults: {
    maxFirms: 1,
    maxUsers: 5,
    validityDays: 365,
    setupLinkHours: 48,
  },
  legal: {
    termsUrl: '/terms',
    privacyUrl: '/privacy',
  },
};

export default function PlatformSettingsView() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('security');
  const [settings, setSettings] = useState(DEFAULT_PLATFORM_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);
  const [statusError, setStatusError] = useState(null);

  // Form states per group
  const [formData, setFormData] = useState(DEFAULT_PLATFORM_SETTINGS);

  // Step-Up Modal
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const [stepUpPassword, setStepUpPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [stepUpCode, setStepUpCode] = useState('');
  const [stepUpError, setStepUpError] = useState(null);
  const [stepUpVerifying, setStepUpVerifying] = useState(false);
  const [pendingSaveGroup, setPendingSaveGroup] = useState(null);

  // IP Allowlist Raw Text
  const [ipAllowlistText, setIpAllowlistText] = useState('');

  // Email Test & Visibility States
  const [testEmailRecipient, setTestEmailRecipient] = useState('');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [testEmailResult, setTestEmailResult] = useState(null);
  const [showEmailPassword, setShowEmailPassword] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [showGmailSecret, setShowGmailSecret] = useState(false);
  const [showGmailRefresh, setShowGmailRefresh] = useState(false);

  const getSecretInputVal = (val) => (val && typeof val === 'object' ? '' : val || '');
  const getSecretPlaceholder = (val, fallback) =>
    val && typeof val === 'object' && val.isSet
      ? '•••••••• (Configured in vault — enter new value to replace)'
      : fallback;

  const tabs = [
    {
      id: 'security',
      label: 'Security & Auth',
      icon: Shield,
      badge: 'Step-Up',
      badgeClass: 'bg-purple-100 text-[#753C8D]',
    },
    {
      id: 'email',
      label: 'Email & Gmail API',
      icon: Mail,
      badge: 'Gmail API / SMTP',
      badgeClass: 'bg-emerald-100 text-emerald-800',
    },
    {
      id: 'maintenance',
      label: 'Maintenance Mode',
      icon: AlertTriangle,
      badge: formData.maintenance?.enabled ? 'Active' : 'Off',
      badgeClass: formData.maintenance?.enabled ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-500',
    },
    {
      id: 'defaults',
      label: 'New Org Defaults',
      icon: Sliders,
      badge: null,
    },
    {
      id: 'legal',
      label: 'Legal & Policies',
      icon: FileCheck,
      badge: null,
    },
  ];

  useEffect(() => {
    loadSettings();
  }, []);

  const getSettingsApi = () => api?.superAdmin?.settings || api?.super?.settings || api?.settings;

  const loadSettings = async () => {
    setLoading(true);
    setStatusError(null);
    try {
      const settingsApi = getSettingsApi();
      if (!settingsApi) {
        throw new Error('Settings service is not available on API');
      }
      const data = await settingsApi.get();
      const merged = {
        platform: { ...DEFAULT_PLATFORM_SETTINGS.platform, ...(data?.platform || {}) },
        security: { ...DEFAULT_PLATFORM_SETTINGS.security, ...(data?.security || {}) },
        email: { ...DEFAULT_PLATFORM_SETTINGS.email, ...(data?.email || {}) },
        maintenance: { ...DEFAULT_PLATFORM_SETTINGS.maintenance, ...(data?.maintenance || {}) },
        defaults: { ...DEFAULT_PLATFORM_SETTINGS.defaults, ...(data?.defaults || {}) },
        legal: { ...DEFAULT_PLATFORM_SETTINGS.legal, ...(data?.legal || {}) },
      };
      setSettings(merged);
      setFormData(merged);

      // Initialize IP allowlist text
      if (merged?.security?.superAdminIpAllowlist) {
        setIpAllowlistText(
          Array.isArray(merged.security.superAdminIpAllowlist)
            ? merged.security.superAdminIpAllowlist.join('\n')
            : ''
        );
      }
    } catch (err) {
      console.warn('Failed to load settings, using system defaults:', err.message);
      setStatusError(err.message || 'Failed to load platform settings');
      setSettings(DEFAULT_PLATFORM_SETTINGS);
      setFormData(DEFAULT_PLATFORM_SETTINGS);
    } finally {
      setLoading(false);
    }
  };

  const handleFieldChange = (group, key, value) => {
    setFormData((prev) => ({
      ...prev,
      [group]: {
        ...(prev[group] || {}),
        [key]: value,
      },
    }));
  };

  const handleSaveClick = (group) => {
    setStatusMessage(null);
    setStatusError(null);

    // If sensitive group, require step-up
    if (['security', 'maintenance'].includes(group)) {
      setPendingSaveGroup(group);
      setStepUpPassword('');
      setStepUpCode('');
      setStepUpError(null);
      setStepUpOpen(true);
    } else {
      executeSave(group, null);
    }
  };

  const handleStepUpSubmit = async (e) => {
    e.preventDefault();
    if (!stepUpPassword) {
      setStepUpError('Password is required');
      return;
    }

    try {
      setStepUpVerifying(true);
      setStepUpError(null);
      const res = await api.auth.stepUp({ password: stepUpPassword, code: stepUpCode || undefined });
      const token = res?.stepUpToken;
      if (!token) {
        throw new Error('Failed to obtain step-up verification token');
      }
      setStepUpOpen(false);
      if (pendingSaveGroup) {
        await executeSave(pendingSaveGroup, token);
      }
    } catch (err) {
      setStepUpError(err?.response?.data?.message || err?.message || 'Verification failed');
    } finally {
      setStepUpVerifying(false);
    }
  };

  const executeSave = async (group, stepUpToken) => {
    setSaving(true);
    setStatusError(null);
    try {
      const groupData = {
        ...(DEFAULT_PLATFORM_SETTINGS[group] || {}),
        ...(formData[group] || {}),
      };

      // Format IP allowlist array
      if (group === 'security') {
        const ips = ipAllowlistText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean);
        groupData.superAdminIpAllowlist = ips;
      }

      const settingsApi = getSettingsApi();
      if (!settingsApi) throw new Error('Settings service is unavailable');
      const updated = await settingsApi.updateGroup(group, groupData, stepUpToken);

      const mergedGroup = { ...(DEFAULT_PLATFORM_SETTINGS[group] || {}), ...(updated || groupData) };
      setSettings((prev) => ({ ...prev, [group]: mergedGroup }));
      setFormData((prev) => ({ ...prev, [group]: mergedGroup }));

      setStatusMessage(`Settings for '${group}' updated successfully`);
      setTimeout(() => setStatusMessage(null), 5000);
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || `Failed to update ${group} settings`;
      setStatusError(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestEmail = async () => {
    if (!testEmailRecipient || !testEmailRecipient.trim()) return;
    setSendingTestEmail(true);
    setTestEmailResult(null);
    try {
      const res = await api.super.settings.testEmail(testEmailRecipient.trim());
      setTestEmailResult({
        success: true,
        message: `Test email sent successfully to ${res?.to || testEmailRecipient} via ${res?.provider || 'configured provider'}!`,
      });
    } catch (err) {
      setTestEmailResult({
        success: false,
        message: err?.response?.data?.message || err?.message || 'Failed to dispatch test email',
      });
    } finally {
      setSendingTestEmail(false);
    }
  };

  const addIpPreset = (ip) => {
    const lines = ipAllowlistText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!lines.includes(ip)) {
      lines.push(ip);
      setIpAllowlistText(lines.join('\n'));
    }
  };

  if (loading) {
    return (
      <div className="w-full min-h-[300px] flex flex-col items-center justify-center py-20 space-y-3">
        <RefreshCw className="w-8 h-8 text-[#753C8D] animate-spin" />
        <p className="text-xs font-semibold text-slate-500">Loading platform settings...</p>
      </div>
    );
  }

  return (
    <div className="w-full min-h-full bg-slate-50/50 space-y-6 font-sans">
      {/* Header Banner */}
      <PageSectionHeader
        icon={Settings}
        title="Platform Settings"
        description="Configure system defaults, authentication policies, maintenance mode, and compliance across all tenant spaces."
        actions={<>
          <button
            type="button"
            onClick={loadSettings}
            disabled={loading}
            className="p-2 sm:p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition cursor-pointer shadow-2xs"
            title="Reload Settings from Server"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#753C8D]' : ''}`} />
          </button>
        </>}
      />

      {/* Notifications */}
      {statusMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-200/80 rounded-2xl flex items-center justify-between gap-3 text-emerald-800 text-xs font-semibold shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#548021] shrink-0" />
            <span>{statusMessage}</span>
          </div>
          <button type="button" onClick={() => setStatusMessage(null)} className="text-slate-400 hover:text-slate-600 text-base leading-none">
            ×
          </button>
        </div>
      )}

      {statusError && (
        <div className="p-4 bg-rose-50 border border-rose-200/80 rounded-2xl flex items-center justify-between gap-3 text-rose-800 text-xs font-semibold shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{statusError}</span>
          </div>
          <button type="button" onClick={() => setStatusError(null)} className="text-slate-400 hover:text-slate-600 text-base leading-none">
            ×
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 gap-2 overflow-x-auto pb-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setStatusMessage(null);
                setStatusError(null);
              }}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer shadow-2xs ${isActive
                  ? 'bg-[#753C8D] text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200 hover:border-slate-300'
                }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-500'}`} />
              <span>{tab.label}</span>
              {tab.badge && (
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${isActive ? 'bg-white/20 text-white' : tab.badgeClass
                    }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Panels */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 sm:p-8">
        {/* 1. Security & Auth */}
        {activeTab === 'security' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-slate-900">Security & Authentication Policy</h2>
                <p className="text-xs text-slate-500">
                  Global credential complexity, session expiry, brute-force defense, and IP restriction allowlist.
                </p>
              </div>
              <span className="text-xs font-bold text-[#753C8D] bg-purple-50 px-3 py-1 rounded-full border border-purple-200 shrink-0">
                Step-Up Required
              </span>
            </div>

            {/* 4 Numerical Policy Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Card 1: Password Length */}
              <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Min Password Length</span>
                  <Key className="w-4 h-4 text-[#753C8D]" />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="8"
                    max="64"
                    value={formData.security?.minPasswordLength || 10}
                    onChange={(e) => handleFieldChange('security', 'minPasswordLength', parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold bg-white focus:ring-2 focus:ring-purple-500"
                  />
                  <span className="text-xs text-slate-400 font-bold">chars</span>
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  {[8, 10, 12, 16].map((len) => (
                    <button
                      key={len}
                      type="button"
                      onClick={() => handleFieldChange('security', 'minPasswordLength', len)}
                      className={`text-[10px] px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${(formData.security?.minPasswordLength || 10) === len
                          ? 'bg-[#753C8D] text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                      {len}
                    </button>
                  ))}
                </div>
              </div>

              {/* Card 2: Session Timeout */}
              <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Session Timeout</span>
                  <Clock className="w-4 h-4 text-[#753C8D]" />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="5"
                    max="1440"
                    value={formData.security?.sessionTimeoutMinutes || 1440}
                    onChange={(e) => handleFieldChange('security', 'sessionTimeoutMinutes', parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold bg-white focus:ring-2 focus:ring-purple-500"
                  />
                  <span className="text-xs text-slate-400 font-bold">min</span>
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  {[
                    { mins: 60, label: '1h' },
                    { mins: 360, label: '6h' },
                    { mins: 720, label: '12h' },
                    { mins: 1440, label: '24h' },
                  ].map(({ mins, label }) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => handleFieldChange('security', 'sessionTimeoutMinutes', mins)}
                      className={`text-[10px] px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${(formData.security?.sessionTimeoutMinutes || 1440) === mins
                          ? 'bg-[#753C8D] text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Card 3: Max Failed Logins */}
              <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Max Failed Logins</span>
                  <ShieldAlert className="w-4 h-4 text-amber-600" />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={formData.security?.maxFailedLogins || 5}
                    onChange={(e) => handleFieldChange('security', 'maxFailedLogins', parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold bg-white focus:ring-2 focus:ring-purple-500"
                  />
                  <span className="text-xs text-slate-400 font-bold">tries</span>
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  {[3, 5, 8, 10].map((tries) => (
                    <button
                      key={tries}
                      type="button"
                      onClick={() => handleFieldChange('security', 'maxFailedLogins', tries)}
                      className={`text-[10px] px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${(formData.security?.maxFailedLogins || 5) === tries
                          ? 'bg-[#753C8D] text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                      {tries}
                    </button>
                  ))}
                </div>
              </div>

              {/* Card 4: Lockout Duration */}
              <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Lockout Duration</span>
                  <Lock className="w-4 h-4 text-rose-600" />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    max="1440"
                    value={formData.security?.lockoutMinutes || 15}
                    onChange={(e) => handleFieldChange('security', 'lockoutMinutes', parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold bg-white focus:ring-2 focus:ring-purple-500"
                  />
                  <span className="text-xs text-slate-400 font-bold">min</span>
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  {[10, 15, 30, 60].map((lockM) => (
                    <button
                      key={lockM}
                      type="button"
                      onClick={() => handleFieldChange('security', 'lockoutMinutes', lockM)}
                      className={`text-[10px] px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${(formData.security?.lockoutMinutes || 15) === lockM
                          ? 'bg-[#753C8D] text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                      {lockM}m
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Super Admin IP Allowlist */}
            <div className="bg-slate-50/70 p-5 rounded-2xl border border-slate-200/80 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Super Admin IP Allowlist (One IP or CIDR per line)
                  </label>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Leave empty to permit Super Admin access from any IP. If populated, access to <code className="text-[#753C8D] font-mono">/api/super/*</code> is restricted strictly to matching CIDRs.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => addIpPreset('127.0.0.1')}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                  >
                    + Add 127.0.0.1
                  </button>
                  <button
                    type="button"
                    onClick={() => addIpPreset('192.168.1.0/24')}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                  >
                    + Add 192.168.1.0/24
                  </button>
                  <button
                    type="button"
                    onClick={() => setIpAllowlistText('')}
                    className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-xs font-bold text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                  >
                    Clear All (Allow All)
                  </button>
                </div>
              </div>

              <textarea
                rows="4"
                value={ipAllowlistText}
                onChange={(e) => setIpAllowlistText(e.target.value)}
                placeholder="192.168.1.0/24&#10;10.0.0.1&#10;127.0.0.1"
                className="w-full font-mono text-xs px-3.5 py-2.5 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-purple-500 outline-none"
              />
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-[#753C8D] shrink-0" />
                <span>The backend enforces self-lockout prevention: saving will be rejected if your current IP is excluded from a non-empty list.</span>
              </div>
            </div>

            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleSaveClick('security')}
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Security Policy'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Email & Brevo (Bravo) Settings */}
        {activeTab === 'email' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Mail className="w-5 h-5 text-[#753C8D]" />
                  <span>Google Console Gmail API & SMTP Configuration</span>
                </h2>
                <p className="text-xs text-slate-500">
                  Deliver transactional emails and alerts securely via Google Cloud Console Gmail API (HTTPS OAuth 2.0), Gmail SMTP, or Brevo.
                </p>
              </div>
            </div>

            {/* Google Console Gmail API Quick Setup Guide */}
            <div className="p-4 rounded-xl bg-gradient-to-r from-purple-50/70 to-emerald-50/70 border border-purple-100/80 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#753C8D]">
                <Sparkles className="w-4 h-4 text-[#753C8D]" />
                <span>Google Cloud Console Gmail API Setup Guide</span>
              </div>
              <ul className="text-xs text-slate-600 space-y-1 list-disc list-inside">
                <li>
                  Open <strong>console.cloud.google.com</strong>, enable the <strong>Gmail API</strong>, and create <strong>OAuth 2.0 Client ID</strong> credentials (Web application).
                </li>
                <li>
                  Add <code className="bg-white/80 px-1 py-0.5 rounded text-purple-700 font-mono">https://developers.google.com/oauthplayground</code> as an Authorized Redirect URI.
                </li>
                <li>
                  In <strong>OAuth Playground</strong> (settings gear → Use your own OAuth credentials), authorize scope <code className="bg-white/80 px-1 py-0.5 rounded text-purple-700 font-mono">https://www.googleapis.com/auth/gmail.send</code> and generate your <strong>Refresh Token</strong>.
                </li>
              </ul>
            </div>

            {/* Delivery Provider Mode */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Email Delivery Provider</label>
              <select
                value={formData.email?.provider || 'AUTO'}
                onChange={(e) => handleFieldChange('email', 'provider', e.target.value)}
                className="w-full md:w-1/2 px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-purple-500 outline-none font-semibold text-slate-800"
              >
                <option value="AUTO">Auto (Google Gmail API → Brevo API → SMTP)</option>
                <option value="GMAIL_API">Google Cloud Console Gmail API (OAuth 2.0 HTTPS)</option>
                <option value="SMTP">SMTP Relay (Gmail App Password / Brevo SMTP)</option>
                <option value="BREVO_API">Brevo REST API</option>
              </select>
            </div>

            {/* Google Console Gmail API OAuth Credentials */}
            <div className="p-4 rounded-xl border border-purple-200/80 bg-purple-50/30 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#753C8D] uppercase tracking-wider">
                  Google Console Gmail API (OAuth 2.0)
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">
                  Recommended (HTTPS)
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Gmail OAuth Client ID */}
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-xs font-bold text-slate-700">OAuth Client ID</label>
                  <input
                    type="text"
                    value={formData.email?.gmailClientId || ''}
                    onChange={(e) => handleFieldChange('email', 'gmailClientId', e.target.value)}
                    placeholder="1234567890-abcdefg.apps.googleusercontent.com"
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-purple-500 outline-none font-mono"
                  />
                </div>

                {/* Gmail OAuth Client Secret */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">OAuth Client Secret</label>
                  <div className="relative">
                    <input
                      type={showGmailSecret ? 'text' : 'password'}
                      value={getSecretInputVal(formData.email?.gmailClientSecret)}
                      onChange={(e) => handleFieldChange('email', 'gmailClientSecret', e.target.value)}
                      placeholder={getSecretPlaceholder(formData.email?.gmailClientSecret, 'GOCSPX-...')}
                      className="w-full px-3.5 py-2.5 pr-10 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-purple-500 outline-none font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGmailSecret(!showGmailSecret)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition cursor-pointer"
                    >
                      {showGmailSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Gmail OAuth Refresh Token */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">OAuth Refresh Token</label>
                  <div className="relative">
                    <input
                      type={showGmailRefresh ? 'text' : 'password'}
                      value={getSecretInputVal(formData.email?.gmailRefreshToken)}
                      onChange={(e) => handleFieldChange('email', 'gmailRefreshToken', e.target.value)}
                      placeholder={getSecretPlaceholder(formData.email?.gmailRefreshToken, '1//04...')}
                      className="w-full px-3.5 py-2.5 pr-10 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-purple-500 outline-none font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGmailRefresh(!showGmailRefresh)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition cursor-pointer"
                    >
                      {showGmailRefresh ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* SMTP Host */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">SMTP Host (Fallback / SMTP Mode)</label>
                <input
                  type="text"
                  value={formData.email?.host || 'smtp.gmail.com'}
                  onChange={(e) => handleFieldChange('email', 'host', e.target.value)}
                  placeholder="smtp.gmail.com"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-purple-500 outline-none"
                />
                <p className="text-[11px] text-slate-400">Gmail SMTP: <code className="text-purple-600">smtp.gmail.com</code> (or <code className="text-purple-600">smtp-relay.brevo.com</code>)</p>
              </div>

              {/* SMTP Port */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">SMTP Port</label>
                <input
                  type="number"
                  value={formData.email?.port || 587}
                  onChange={(e) => handleFieldChange('email', 'port', parseInt(e.target.value) || 587)}
                  placeholder="587"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-purple-500 outline-none"
                />
                <p className="text-[11px] text-slate-400">Standard TLS port: 587 (or 465 for SSL)</p>
              </div>

              {/* Username / Gmail */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Username / Gmail Account</label>
                <input
                  type="email"
                  value={formData.email?.username || ''}
                  onChange={(e) => handleFieldChange('email', 'username', e.target.value)}
                  placeholder="alice@example.com"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-purple-500 outline-none"
                />
                <p className="text-[11px] text-slate-400">Your Gmail or Brevo account email</p>
              </div>

              {/* Password / App Password */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Gmail App Password / SMTP Key</label>
                <div className="relative">
                  <input
                    type={showEmailPassword ? 'text' : 'password'}
                    value={getSecretInputVal(formData.email?.password)}
                    onChange={(e) => handleFieldChange('email', 'password', e.target.value)}
                    placeholder={getSecretPlaceholder(formData.email?.password, '16-char Gmail App Password')}
                    className="w-full px-3.5 py-2.5 pr-10 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-purple-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEmailPassword(!showEmailPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition cursor-pointer"
                  >
                    {showEmailPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-400">Gmail App Password or Brevo SMTP Master Key</p>
              </div>

              {/* Sender From Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">From Name</label>
                <input
                  type="text"
                  value={formData.email?.fromName || 'Taxzilla Billing'}
                  onChange={(e) => handleFieldChange('email', 'fromName', e.target.value)}
                  placeholder="Taxzilla Billing"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-purple-500 outline-none"
                />
                <p className="text-[11px] text-slate-400">Displayed sender name in recipient's inbox</p>
              </div>

              {/* Sender From Address */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">From Address (Gmail)</label>
                <input
                  type="email"
                  value={formData.email?.fromAddress || ''}
                  onChange={(e) => handleFieldChange('email', 'fromAddress', e.target.value)}
                  placeholder="alice@example.com"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-purple-500 outline-none"
                />
                <p className="text-[11px] text-slate-400">Authorized sender Gmail address</p>
              </div>

              {/* Brevo REST API Key (Optional) */}
              <div className="space-y-1.5 md:col-span-2">
                <label className="text-xs font-bold text-slate-700">Brevo REST API Key (Optional)</label>
                <div className="relative">
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    value={getSecretInputVal(formData.email?.brevoApiKey)}
                    onChange={(e) => handleFieldChange('email', 'brevoApiKey', e.target.value)}
                    placeholder={getSecretPlaceholder(formData.email?.brevoApiKey, 'xkeysib-...')}
                    className="w-full px-3.5 py-2.5 pr-10 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-purple-500 outline-none font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey(!showApiKey)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition cursor-pointer"
                  >
                    {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-400">
                  Fallback REST API over HTTPS (<code className="text-purple-600">/v3/smtp/email</code>) when Gmail API is not configured.
                </p>
              </div>

              {/* TLS Toggle */}
              <div className="flex items-center gap-3 pt-2 md:col-span-2">
                <input
                  type="checkbox"
                  id="emailUseTls"
                  checked={formData.email?.useTls !== false}
                  onChange={(e) => handleFieldChange('email', 'useTls', e.target.checked)}
                  className="w-4 h-4 text-[#753C8D] rounded border-slate-300 focus:ring-purple-500 cursor-pointer"
                />
                <label htmlFor="emailUseTls" className="text-xs font-bold text-slate-700 cursor-pointer">
                  Enable STARTTLS encryption (recommended)
                </label>
              </div>
            </div>

            {/* Test Email Section */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-slate-800">Send Test Email</h3>
                  <p className="text-[11px] text-slate-500">
                    Verify that Brevo / Gmail credentials are live and can deliver messages.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-3">
                <input
                  type="email"
                  value={testEmailRecipient}
                  onChange={(e) => setTestEmailRecipient(e.target.value)}
                  placeholder="recipient@example.com"
                  className="flex-1 w-full px-3.5 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-purple-500 outline-none"
                />
                <button
                  type="button"
                  onClick={handleSendTestEmail}
                  disabled={sendingTestEmail || !testEmailRecipient}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sendingTestEmail ? 'Sending...' : 'Send Test Email'}</span>
                </button>
              </div>

              {testEmailResult && (
                <div
                  className={`p-3 rounded-lg text-xs font-medium flex items-center gap-2 ${testEmailResult.success
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                    }`}
                >
                  {testEmailResult.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{testEmailResult.message}</span>
                </div>
              )}
            </div>

            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleSaveClick('email')}
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Email Configuration'}</span>
              </button>
            </div>
          </div>
        )}

        {/* 2. Maintenance Mode */}
        {activeTab === 'maintenance' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-slate-900">Platform Maintenance Mode</h2>
                <p className="text-xs text-slate-500">
                  Instantly block tenant space access and display public operational advisory during emergency upgrades.
                </p>
              </div>
              <span className="text-xs font-bold text-[#753C8D] bg-purple-50 px-3 py-1 rounded-full border border-purple-200 shrink-0">
                Step-Up Required
              </span>
            </div>

            {/* Status Hero Card */}
            {formData.maintenance?.enabled ? (
              <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200/80 flex items-start gap-3.5 text-amber-900 shadow-xs">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs leading-relaxed">
                  <strong className="text-sm font-bold block text-amber-950">Maintenance Mode is Currently ACTIVE</strong>
                  <p>
                    Non-Super Admin tenant requests return <code className="bg-amber-100/80 px-1 py-0.5 rounded font-mono">503 SERVICE_UNAVAILABLE</code> with error code <code className="bg-amber-100/80 px-1 py-0.5 rounded font-mono">MAINTENANCE</code>. Tenant browsers redirect to the maintenance blocker screen.
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-5 rounded-2xl bg-emerald-50 border border-[#85C041]/30 flex items-start gap-3.5 text-[#548021] shadow-xs">
                <CheckCircle2 className="w-5 h-5 text-[#85C041] shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs leading-relaxed">
                  <strong className="text-sm font-bold block text-slate-900">Platform Operations Normal</strong>
                  <p>
                    Maintenance mode is deactivated. All tenant spaces, APIs, and portal features are operating with standard response latency.
                  </p>
                </div>
              </div>
            )}

            {/* Interactive Toggle Switch */}
            <div className="bg-slate-50/70 p-5 rounded-2xl border border-slate-200/80 flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-slate-900">Master Maintenance Switch</div>
                <div className="text-xs text-slate-500">Toggle to put the entire platform into maintenance mode.</div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={Boolean(formData.maintenance?.enabled)}
                  onChange={(e) => handleFieldChange('maintenance', 'enabled', e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-12 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#753C8D]"></div>
              </label>
            </div>

            {/* Public Maintenance Message */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Public Maintenance Message for Tenants
                </label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() =>
                      handleFieldChange(
                        'maintenance',
                        'message',
                        'Taxzilla is undergoing scheduled infrastructure upgrades. Services will resume at 03:00 IST.'
                      )
                    }
                    className="text-[10px] px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                  >
                    Scheduled Upgrade
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleFieldChange(
                        'maintenance',
                        'message',
                        'Emergency database maintenance is underway. Point-in-time state is safeguarded.'
                      )
                    }
                    className="text-[10px] px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                  >
                    Emergency DB
                  </button>
                </div>
              </div>
              <textarea
                rows="3"
                value={formData.maintenance?.message || ''}
                onChange={(e) => handleFieldChange('maintenance', 'message', e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-purple-500 outline-none"
              />
            </div>

            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleSaveClick('maintenance')}
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Maintenance Setting'}</span>
              </button>
            </div>
          </div>
        )}

        {/* 3. New Organization Defaults */}
        {activeTab === 'defaults' && (
          <div className="space-y-6">
            <div className="border-b border-slate-100 pb-4 space-y-1">
              <h2 className="text-base font-bold text-slate-900">New Admin & Space Creation Defaults</h2>
              <p className="text-xs text-slate-500">
                Preset parameters applied automatically whenever a new tenant organization space is provisioned.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Firms per Space</span>
                  <Building className="w-4 h-4 text-[#753C8D]" />
                </div>
                <div className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-bold bg-slate-100 text-slate-700">Unlimited</div>
                <p className="text-[10px] text-slate-400">Firms are created without approval and without a limit</p>
              </div>

              <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Default Max Users</span>
                  <Users className="w-4 h-4 text-[#753C8D]" />
                </div>
                <input
                  type="number"
                  min="1"
                  value={formData.defaults?.maxUsers || 5}
                  onChange={(e) => handleFieldChange('defaults', 'maxUsers', parseInt(e.target.value, 10))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold bg-white"
                />
                <p className="text-[10px] text-slate-400">Standard team seat quota</p>
              </div>

              <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Default Validity (Days)</span>
                  <Clock className="w-4 h-4 text-[#753C8D]" />
                </div>
                <input
                  type="number"
                  min="1"
                  value={formData.defaults?.validityDays || 365}
                  onChange={(e) => handleFieldChange('defaults', 'validityDays', parseInt(e.target.value, 10))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold bg-white"
                />
                <p className="text-[10px] text-slate-400">Subscription term (365 = 1 year)</p>
              </div>

              <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Setup Link Expiry (Hours)</span>
                  <Key className="w-4 h-4 text-[#753C8D]" />
                </div>
                <input
                  type="number"
                  min="1"
                  value={formData.defaults?.setupLinkHours || 48}
                  onChange={(e) => handleFieldChange('defaults', 'setupLinkHours', parseInt(e.target.value, 10))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold bg-white"
                />
                <p className="text-[10px] text-slate-400">Lifetime of invitation tokens</p>
              </div>
            </div>

            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleSaveClick('defaults')}
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save New Space Defaults'}</span>
              </button>
            </div>
          </div>
        )}

        {/* 4. Legal & Policies */}
        {activeTab === 'legal' && (
          <div className="space-y-6">
            <div className="border-b border-slate-100 pb-4 space-y-1">
              <h2 className="text-base font-bold text-slate-900">Legal Compliance & Policy URLs</h2>
              <p className="text-xs text-slate-500">
                Official terms of service, privacy policy, and compliance endpoints referenced across login and checkout pages.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="bg-slate-50/70 p-5 rounded-2xl border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Terms of Service URL
                  </label>
                  {formData.legal?.termsUrl && (
                    <a
                      href={formData.legal.termsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-[#753C8D] font-bold hover:underline flex items-center gap-1"
                    >
                      <span>Preview</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <input
                  type="text"
                  value={formData.legal?.termsUrl || '/terms'}
                  onChange={(e) => handleFieldChange('legal', 'termsUrl', e.target.value)}
                  placeholder="/terms or https://taxzilla.in/terms"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-purple-500 outline-none"
                />
                <p className="text-[11px] text-slate-400">Referenced in organization onboarding and tenant signups.</p>
              </div>

              <div className="bg-slate-50/70 p-5 rounded-2xl border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Privacy Policy URL
                  </label>
                  {formData.legal?.privacyUrl && (
                    <a
                      href={formData.legal.privacyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-[#753C8D] font-bold hover:underline flex items-center gap-1"
                    >
                      <span>Preview</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <input
                  type="text"
                  value={formData.legal?.privacyUrl || '/privacy'}
                  onChange={(e) => handleFieldChange('legal', 'privacyUrl', e.target.value)}
                  placeholder="/privacy or https://taxzilla.in/privacy"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-purple-500 outline-none"
                />
                <p className="text-[11px] text-slate-400">Referenced in client data protection disclosures.</p>
              </div>
            </div>

            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleSaveClick('legal')}
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Legal URLs'}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Step-Up Modal */}
      {stepUpOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-100 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5 text-slate-900 font-bold text-base">
                <div className="w-8 h-8 rounded-lg bg-purple-50 text-[#753C8D] flex items-center justify-center">
                  <Lock className="w-4 h-4" />
                </div>
                <span>Super Admin Verification</span>
              </div>
              <button
                type="button"
                onClick={() => setStepUpOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Updating <strong>{pendingSaveGroup}</strong> settings requires Step-Up authorization. Please confirm your
              Super Admin password to apply changes.
            </p>

            {stepUpError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{stepUpError}</span>
              </div>
            )}

            <form onSubmit={handleStepUpSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Master Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={stepUpPassword}
                    onChange={(e) => setStepUpPassword(e.target.value)}
                    placeholder="Enter Super Admin password"
                    autoFocus
                    className="w-full pl-3.5 pr-10 py-2 border border-slate-300 rounded-xl text-xs bg-slate-50 focus:bg-white focus:ring-2 focus:ring-purple-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {user?.mfaEnabled && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Authenticator TOTP Code
                  </label>
                  <input
                    type="text"
                    maxLength="6"
                    value={stepUpCode}
                    onChange={(e) => setStepUpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="6-digit code"
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-xs font-mono tracking-widest text-center focus:ring-2 focus:ring-purple-500 outline-none"
                  />
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setStepUpOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={stepUpVerifying}
                  className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#753C8D] hover:bg-[#602e75] text-white rounded-xl text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
                >
                  {stepUpVerifying && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Verify &amp; Save</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}


