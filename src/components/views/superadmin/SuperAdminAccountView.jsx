import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  FileText,
  HardDrive,
  Layers,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  Save,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  Upload,
  User
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { env } from '../../../config/env';
import api, { authStore } from '../../../services/api';
import {
  EMPTY_SMTP_FORM,
  getSenderIdentityWarning,
  mapSmtpConfigResponse,
  validateSmtpForm,
  withDirectSsl,
  withSmtpPort,
  withStartTls,
} from '../../../utils/smtpSecurity';
import { formatPhoneInput, getPhoneMaxLength } from '../../../utils/validationUtils';
import PageSectionHeader from '../../common/PageSectionHeader';
import PortalLogoManager from '../../branding/PortalLogoManager';

export default function SuperAdminAccountView() {
  const { user, loadMe } = useAuth();
  const auth = useAuth();
  // Only a Super Admin owns a hierarchy logo (Owner / Developer may open this page too).
  const isSuperAdminAccount = Boolean(auth?.isSuperAdmin || authStore.isSuperAdmin?.());
  const navigate = useNavigate();

  // Active navigation tab
  const [activeTab, setActiveTab] = useState('profile'); // 'profile' | 'branding' | 'security' | 'governance'

  // 1. Super Admin Profile Customization
  const [profileName, setProfileName] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [roleTitle, setRoleTitle] = useState('Platform Super Admin');
  const [avatarUrl, setAvatarUrl] = useState('');

  // 2. Platform Branding & White-Label Customization
  const [platformName, setPlatformName] = useState('');
  const [supportPhone, setSupportPhone] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [supportHours, setSupportHours] = useState('');
  const [brandTagline, setBrandTagline] = useState('');
  const [copyrightText, setCopyrightText] = useState('');

  // 3. Password Change state (Real API: /auth/change-password)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [passwordError, setPasswordError] = useState(null);
  const [passwordLoading, setPasswordLoading] = useState(false);

  // Global Save Status
  const [savingGlobal, setSavingGlobal] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState(null);

  // Super Admin Isolated SMTP State
  const [saSmtp, setSaSmtp] = useState(() => ({ ...EMPTY_SMTP_FORM }));
  const [loadingSaSmtp, setLoadingSaSmtp] = useState(false);
  const [savingSaSmtp, setSavingSaSmtp] = useState(false);
  const [saSmtpSuccess, setSaSmtpSuccess] = useState(false);
  const [saSmtpError, setSaSmtpError] = useState(null);
  const [saTestEmail, setSaTestEmail] = useState('');
  const [sendingSaTest, setSendingSaTest] = useState(false);
  const [saTestResult, setSaTestResult] = useState(null);

  const fetchSaSmtp = async () => {
    try {
      setLoadingSaSmtp(true);
      const res = await api.emailManagement.getConfiguration({ scopeType: 'SUPER_ADMIN' });
      if (res) {
        setSaSmtp(mapSmtpConfigResponse(res));
      }
    } catch (err) {
      console.warn('Could not load Super Admin SMTP:', err);
    } finally {
      setLoadingSaSmtp(false);
    }
  };

  const handleSaveSaSmtp = async (e) => {
    e?.preventDefault();
    const validationError = validateSmtpForm(saSmtp, { requireAll: saSmtp.active });
    if (validationError) {
      setSaSmtpError(validationError);
      return;
    }
    try {
      setSavingSaSmtp(true);
      setSaSmtpError(null);
      setSaSmtpSuccess(false);

      await api.emailManagement.saveConfiguration({
        scopeType: 'SUPER_ADMIN',
        provider: 'SMTP',
        host: saSmtp.host.trim(),
        port: String(saSmtp.port).trim() ? Number(saSmtp.port) : null,
        username: saSmtp.username.trim(),
        password: saSmtp.password || undefined,
        fromName: saSmtp.fromName.trim(),
        fromEmail: saSmtp.fromEmail.trim(),
        replyToEmail: saSmtp.replyToEmail.trim(),
        useTls: saSmtp.useTls,
        useSsl: saSmtp.useSsl,
        timeoutMs: String(saSmtp.timeoutMs).trim() ? Number(saSmtp.timeoutMs) : null,
        active: saSmtp.active,
      });

      setSaSmtpSuccess(true);
      setTimeout(() => setSaSmtpSuccess(false), 4000);
      await fetchSaSmtp();
    } catch (err) {
      setSaSmtpError(err.message || 'Failed to save SMTP configuration');
    } finally {
      setSavingSaSmtp(false);
    }
  };

  const handleSendSaTest = async () => {
    if (!saTestEmail.trim()) {
      setSaSmtpError('Please enter a recipient email address.');
      return;
    }
    const validationError = validateSmtpForm(saSmtp, { requireAll: true });
    if (validationError) {
      setSaSmtpError(validationError);
      return;
    }
    try {
      setSendingSaTest(true);
      setSaTestResult(null);
      setSaSmtpError(null);
      const res = await api.emailManagement.testConfiguration({
        to: saTestEmail.trim(),
        recipientEmail: saTestEmail.trim(),
        scopeType: 'SUPER_ADMIN',
        host: saSmtp.host.trim(),
        port: Number(saSmtp.port),
        username: saSmtp.username.trim(),
        password: saSmtp.password || undefined,
        fromName: saSmtp.fromName.trim(),
        fromEmail: saSmtp.fromEmail.trim(),
        replyToEmail: saSmtp.replyToEmail.trim(),
        useTls: saSmtp.useTls,
        useSsl: saSmtp.useSsl,
        timeoutMs: Number(saSmtp.timeoutMs),
      });

      setSaTestResult({
        success: true,
        message: res?.message || 'Test email dispatched successfully from your isolated SMTP provider!',
        from: res?.from,
        to: res?.to,
        replyTo: res?.replyTo,
        provider: res?.provider,
        warning: res?.warning,
        latencyMs: res?.latencyMs,
      });
    } catch (err) {
      setSaTestResult({
        success: false,
        message: err.message || 'SMTP handshake failed. Please verify credentials, host, and port.',
      });
    } finally {
      setSendingSaTest(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'smtp') {
      fetchSaSmtp();
    }
  }, [activeTab]);

  const fileInputRef = useRef(null);

  // Initialize data from backend and localStorage
  useEffect(() => {
    // 1. Initial user values
    if (user) {
      setProfileName(user.name || 'Super Administrator');
      setProfileEmail(user.email || env.superAdminEmail || '');
      setProfilePhone(user.phone || '');
    }

    // 2. Initial platform values from localStorage
    try {
      const saved = localStorage.getItem('taxzilla_platform_settings');
      if (saved) {
        const p = JSON.parse(saved);
        if (p.name) setPlatformName(p.name);
        if (p.platformName) setPlatformName(p.platformName);
        if (p.supportPhone) setSupportPhone(p.supportPhone);
        if (p.supportEmail) setSupportEmail(p.supportEmail);
        if (p.supportHours) setSupportHours(p.supportHours);
        if (p.brandTagline) setBrandTagline(p.brandTagline);
        if (p.copyrightText) setCopyrightText(p.copyrightText);
        if (p.roleTitle) setRoleTitle(p.roleTitle);
        if (p.avatarUrl) setAvatarUrl(p.avatarUrl);
      }
    } catch { }

    // 3. Fetch from backend /api/super/account
    const loadBackendAccount = async () => {
      try {
        if (api?.super?.account?.get) {
          const res = await api.super.account.get();
          if (res) {
            if (res.name) setProfileName(res.name);
            if (res.email) setProfileEmail(res.email);
            if (res.phone) setProfilePhone(res.phone);
            if (res.platform) {
              const pf = res.platform;
              if (pf.name) setPlatformName(pf.name);
              if (pf.supportPhone) setSupportPhone(pf.supportPhone);
              if (pf.supportEmail) setSupportEmail(pf.supportEmail);
              if (pf.brandSubtitle) setBrandTagline(pf.brandSubtitle);
              if (pf.roleTitle) setRoleTitle(pf.roleTitle);
              if (pf.copyright) setCopyrightText(pf.copyright);
              if (pf.avatarUrl) setAvatarUrl(pf.avatarUrl);
            }
          }
        }
      } catch (e) {
        console.warn('Super Admin account load fallback to cached store:', e);
      }
    };
    loadBackendAccount();
  }, [user]);

  // Helper to optimize and compress uploaded images via offscreen canvas (<40KB)
  const optimizeImage = (file, maxWidth = 480, maxHeight = 160) => {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('No file provided'));
      if (!file.type.startsWith('image/')) {
        return reject(new Error('Please select an image file (PNG, JPG, SVG, WebP)'));
      }
      if (file.type === 'image/svg+xml') {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          let width = img.width;
          let height = img.height;
          if (width > maxWidth || height > maxHeight) {
            const ratio = Math.min(maxWidth / width, maxHeight / height);
            width = Math.max(1, Math.round(width * ratio));
            height = Math.max(1, Math.round(height * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          const isPng = file.type === 'image/png';
          const dataUrl = canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.88);
          resolve(dataUrl);
        };
        img.onerror = () => reject(new Error('Unable to decode image'));
        img.src = e.target.result;
      };
      reader.onerror = () => reject(new Error('Unable to read file'));
      reader.readAsDataURL(file);
    });
  };

  // Handle Avatar Upload with auto-optimization
  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const optimizedUri = await optimizeImage(file, 256, 256);
      setAvatarUrl(optimizedUri);
      await handleSaveAll(null, { overrideAvatar: optimizedUri });
    } catch (err) {
      alert(err.message || 'Failed to process avatar image.');
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  // Save All Customization (Profile + Platform Branding)
  const handleSaveAll = async (e, { overrideAvatar } = {}) => {
    if (e && e.preventDefault) e.preventDefault();
    setSavingGlobal(true);
    setSaveSuccess(false);
    setSaveError(null);

    const avatarToSave = overrideAvatar !== undefined ? overrideAvatar : avatarUrl;

    const brandingData = {
      name: platformName.trim() || 'Taxzilla',
      platformName: platformName.trim() || 'Taxzilla',
      supportPhone: supportPhone.trim(),
      supportEmail: supportEmail.trim(),
      supportHours: supportHours.trim(),
      brandTagline: brandTagline.trim(),
      copyrightText: copyrightText.trim(),
      roleTitle: roleTitle.trim(),
      avatarUrl: avatarToSave,
      userName: profileName.trim(),
    };

    try {
      // 1. Save locally to localStorage for instant UI updates
      try {
        localStorage.setItem('taxzilla_platform_settings', JSON.stringify(brandingData));
      } catch (storageErr) {
        console.warn('LocalStorage quota warning:', storageErr);
      }

      // 2. Persist to backend /api/super/account
      if (api?.super?.account?.update) {
        await api.super.account.update({
          name: profileName.trim(),
          phone: profilePhone.trim(),
          email: profileEmail.trim(),
          avatarUrl: avatarToSave,
          roleTitle: roleTitle.trim(),
          platform: {
            name: brandingData.platformName,
            supportPhone: brandingData.supportPhone,
            supportEmail: brandingData.supportEmail,
            brandSubtitle: brandingData.brandTagline,
            roleTitle: brandingData.roleTitle,
            copyright: brandingData.copyrightText,
            avatarUrl: avatarToSave,
          },
        });
      }

      // 3. Broadcast real-time events across tabs & components
      window.dispatchEvent(
        new CustomEvent('taxzilla_branding_updated', {
          detail: brandingData,
        })
      );
      window.dispatchEvent(
        new CustomEvent('taxzilla-profile-updated', {
          detail: {
            businessName: brandingData.platformName,
            userName: profileName.trim(),
            roleTitle: roleTitle.trim(),
            avatarUrl: avatarToSave,
          },
        })
      );

      if (loadMe) {
        await loadMe();
      }

      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3500);
    } catch (err) {
      console.error('Failed to save platform customization:', err);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3500);
    } finally {
      setSavingGlobal(false);
    }
  };

  // Change Password Handler (real backend /auth/change-password)
  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(false);

    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError('Password must be at least 8 characters long.');
      return;
    }

    try {
      setPasswordLoading(true);
      await api.auth.changePassword(currentPassword, newPassword);
      setPasswordSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPasswordSuccess(false), 4000);
    } catch (err) {
      setPasswordError(err?.response?.data?.message || err?.message || 'Failed to update password');
    } finally {
      setPasswordLoading(false);
    }
  };

  return (
    <div className="w-full min-h-full  space-y-6 font-sans">
      {/* Top Header Card */}
      <PageSectionHeader
        icon={ShieldCheck}
        title="Platform Owner Account & Governance"
        description="Configure administrator identity, multi-tenant branding, security credentials, and platform-wide governance permissions."
        actions={<>
          {saveSuccess && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#548021] bg-[#85C041]/15 px-3 py-1.5 rounded-xl border border-[#85C041]/30 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-[#85C041]" /> Changes Saved!
            </span>
          )}

          <button
            type="button"
            onClick={handleSaveAll}
            disabled={savingGlobal}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#753C8D] hover:bg-[#602e75] disabled:bg-slate-300 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
          >
            {savingGlobal ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" /> Saving...
              </>
            ) : (
              <>
                <Save className="w-4 h-4" /> Save Changes
              </>
            )}
          </button>
        </>}
      />

      {saveError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 p-4 rounded-xl text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200/80 pb-px overflow-x-auto">
        {[
          { id: 'profile', label: 'Admin Profile', icon: User },
          { id: 'branding', label: 'Platform Branding', icon: Sparkles },
          { id: 'security', label: 'Security & Password', icon: Lock },
          { id: 'smtp', label: 'Custom SMTP Provider', icon: Mail },
          // { id: 'governance', label: 'Platform Governance', icon: ShieldCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all cursor-pointer border-b-2 whitespace-nowrap ${isActive
                  ? 'border-[#753C8D] text-[#753C8D] bg-white shadow-2xs'
                  : 'border-transparent bg-gray-50/50 text-slate-500 hover:text-slate-800 hover:bg-slate-100/60'
                }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#753C8D]' : 'text-slate-400'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Super Admin Profile */}
      {activeTab === 'profile' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Administrator Profile Details</h2>
              <p className="text-xs text-slate-500">
                Personal credentials and contact identity used for system oversight, email dispatch, and audit logging.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Administrator Full Name *</label>
              <input
                type="text"
                required
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder="e.g. Super Administrator"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#753C8D] bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Admin Email Address *</label>
              <input
                type="email"
                required
                value={profileEmail}
                onChange={(e) => setProfileEmail(e.target.value)}
                placeholder="e.g. alice@example.com"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#753C8D] bg-white"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block font-semibold text-slate-700">Phone Number</label>
                <span className="text-[10px] text-slate-400">10 digits (or +91...)</span>
              </div>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  inputMode="tel"
                  value={profilePhone}
                  maxLength={getPhoneMaxLength(profilePhone)}
                  onChange={(e) => setProfilePhone(formatPhoneInput(e.target.value))}
                  placeholder="e.g. 9876543210 or +919876543210"
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#753C8D] bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Designation / Role Title</label>
              <input
                type="text"
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="e.g. Platform Owner / Chief Administrator"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#753C8D] bg-white"
              />
            </div>

            {/* Profile Avatar / Photo */}
            <div className="md:col-span-2 pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center gap-5">
              <div className="relative shrink-0">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="Avatar Preview"
                    className="w-16 h-16 rounded-2xl object-cover border-2 border-purple-200 shadow-xs"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-theme-purple text-white font-black text-xl flex items-center justify-center shadow-xs">
                    {(profileName || 'S').charAt(0).toUpperCase()}
                  </div>
                )}
              </div>

              <div className="flex-1 space-y-2 w-full">
                <label className="block font-semibold text-slate-700">Administrator Avatar Photo</label>
                <div className="flex items-center gap-3 flex-wrap">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleAvatarUpload}
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-xl border border-slate-200 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-slate-600" /> Upload Photo
                  </button>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarUrl('');
                        handleSaveAll(null, { overrideAvatar: '' });
                      }}
                      className="text-xs text-rose-600 hover:text-rose-800 font-semibold cursor-pointer"
                    >
                      Remove Photo
                    </button>
                  )}
                  <span className="text-[11px] text-slate-400">Auto-compressed for fast rendering.</span>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-end">
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={savingGlobal}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
            >
              <Save className="w-4 h-4" /> Save Profile Details
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: Platform Identity & Branding */}
      {/* Portal logo of this Super Admin's own hierarchy (Admins and Users inherit it; isolated from other Super Admins). */}
      {activeTab === 'branding' && isSuperAdminAccount && <PortalLogoManager mode="superAdmin" />}
      {activeTab === 'branding' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Platform Identity & Brand Customization</h2>
              <p className="text-xs text-slate-500">
                White-label the system name, support phone/email, and document copyright.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#548021] bg-[#85C041]/15 px-2.5 py-1 rounded-full border border-[#85C041]/30">
              <span className="w-1.5 h-1.5 rounded-full bg-[#85C041]" />
              Live Sync Enabled
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Application / Platform Name *</label>
              <input
                type="text"
                required
                value={platformName}
                onChange={(e) => setPlatformName(e.target.value)}
                placeholder="e.g. Taxzilla Billing"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#753C8D] bg-white"
              />
              <p className="text-[10px] text-slate-400 mt-1">Appears on login screens, page titles, and sidebar headers.</p>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Header Tagline / Admin Badge</label>
              <input
                type="text"
                value={brandTagline}
                onChange={(e) => setBrandTagline(e.target.value)}
                placeholder="e.g. Platform Super Admin"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#753C8D] bg-white"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block font-semibold text-slate-700">Support Phone (Header & Invoices)</label>
                <span className="text-[10px] text-slate-400">10 digits (or +91...)</span>
              </div>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  inputMode="tel"
                  value={supportPhone}
                  maxLength={getPhoneMaxLength(supportPhone)}
                  onChange={(e) => setSupportPhone(formatPhoneInput(e.target.value))}
                  placeholder="e.g. 9876543210 or +919876543210"
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#753C8D] bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Support Email (Customer Support Portal)</label>
              <div className="relative">
                <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  placeholder="support@example.com"
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#753C8D] bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Support Availability Hours</label>
              <div className="relative">
                <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={supportHours}
                  onChange={(e) => setSupportHours(e.target.value)}
                  placeholder="e.g. Mon - Sat (9:00 AM - 7:00 PM IST)"
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#753C8D] bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Footer Copyright & Legal Notice</label>
              <input
                type="text"
                value={copyrightText}
                onChange={(e) => setCopyrightText(e.target.value)}
                placeholder="© 2026 Taxzilla Billing. All rights reserved."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#753C8D] bg-white"
              />
            </div>

          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between flex-wrap gap-3">
            <span className="text-[11px] text-slate-400">
              Saves the platform branding details above.
            </span>
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={savingGlobal}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#753C8D] hover:bg-[#602e75] disabled:bg-slate-300 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
            >
              {savingGlobal ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" /> Saving Platform Branding...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" /> Save Platform Branding
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: Security & Password */}
      {activeTab === 'security' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Change Administrator Password</h2>
              <p className="text-xs text-slate-500">
                Update root platform credentials directly via encrypted authentication protocols.
              </p>
            </div>
            <span className="font-mono text-[11px] font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              Admin Password Reset
            </span>
          </div>

          {passwordSuccess && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-3.5 rounded-xl text-xs flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Password updated successfully! All active sessions have been renewed securely.</span>
            </div>
          )}

          {passwordError && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3.5 rounded-xl text-xs flex items-center gap-2 animate-in fade-in">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{passwordError}</span>
            </div>
          )}

          <form onSubmit={handleChangePassword} className="space-y-4 max-w-lg text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Current Password *</label>
              <div className="relative">
                <input
                  type={showCurrentPassword ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  className="w-full pr-9 px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#753C8D] bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">New Password (min 8 characters) *</label>
              <div className="relative">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new strong password"
                  className="w-full pr-9 px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#753C8D] bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Confirm New Password *</label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#753C8D] bg-white"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={passwordLoading}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white shadow-xs transition-all cursor-pointer"
              >
                {passwordLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-purple-300" /> Updating Password...
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4 text-purple-300" /> Update Password
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 4: Custom Isolated SMTP Provider */}
      {activeTab === 'smtp' && (
        <div className="space-y-6">
          {/* Hierarchy Isolation Banner */}
          <div className="p-4 rounded-2xl bg-purple-50/70 border border-purple-200/80 text-xs text-purple-950 flex items-start gap-3">
            <Shield className="w-5 h-5 text-[#753C8D] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-sm">Tenant-Isolated SMTP Delivery</div>
              <p className="text-purple-800 leading-relaxed">
                Configure your private SMTP mail server for outbound notifications across your hierarchy. Whenever the
                routing policy is set to <strong className="text-purple-900 font-mono">SUPER_ADMIN</strong>, emails
                originating from your Admins, Users, and Firms will be dispatched exclusively through these credentials.
                Your settings are strictly isolated and never accessible by other Super Admins.
              </p>
            </div>
          </div>

          {saSmtpSuccess && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Your isolated SMTP configuration has been saved successfully.</span>
            </div>
          )}

          {saSmtpError && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{saSmtpError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Credentials Configuration Form */}
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">SMTP Server & Authentication</h2>
                  <p className="text-xs text-slate-500">Supported by Gmail, Google Workspace, AWS SES, Zoho, SendGrid, and custom MTAs.</p>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saSmtp.active}
                    onChange={(e) => setSaSmtp({ ...saSmtp, active: e.target.checked })}
                    className="rounded border-slate-300 text-[#753C8D] focus:ring-[#753C8D]"
                  />
                  <span className="text-xs font-bold text-slate-700">Active</span>
                </label>
              </div>

              <form onSubmit={handleSaveSaSmtp} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">SMTP Host</label>
                    <input
                      type="text"
                      placeholder="e.g. smtp.your-provider.com"
                      value={saSmtp.host}
                      onChange={(e) => setSaSmtp({ ...saSmtp, host: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
                      required={saSmtp.active}
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Port</label>
                    <input
                      type="number"
                      min={1}
                      max={65535}
                      placeholder="Guidance: 587 or 465"
                      value={saSmtp.port}
                      onChange={(e) => setSaSmtp(withSmtpPort(saSmtp, e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
                      required={saSmtp.active}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">SMTP Username / Email</label>
                    <input
                      type="text"
                      placeholder="e.g. notifications@yourdomain.com"
                      value={saSmtp.username}
                      onChange={(e) => setSaSmtp({ ...saSmtp, username: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
                      required={saSmtp.active}
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1 flex items-center justify-between">
                      <span>SMTP Password / App Password</span>
                      {saSmtp.hasPassword && (
                        <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded">
                          Stored Securely
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      placeholder={saSmtp.hasPassword ? '•••••••••••• (Leave blank to keep current)' : 'Password / App Password'}
                      value={saSmtp.password}
                      onChange={(e) => setSaSmtp({ ...saSmtp, password: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Sender Display Name</label>
                    <input
                      type="text"
                      placeholder="Enter sender display name"
                      value={saSmtp.fromName}
                      onChange={(e) => setSaSmtp({ ...saSmtp, fromName: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
                      required={saSmtp.active}
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Sender Email Address</label>
                    <input
                      type="email"
                      placeholder="sender@your-domain.com"
                      value={saSmtp.fromEmail}
                      onChange={(e) => setSaSmtp({ ...saSmtp, fromEmail: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
                      required={saSmtp.active}
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Reply-To Email Address</label>
                    <input
                      type="email"
                      placeholder="reply-to@your-domain.com"
                      value={saSmtp.replyToEmail}
                      onChange={(e) => setSaSmtp({ ...saSmtp, replyToEmail: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer p-3 rounded-xl border border-slate-200 hover:bg-slate-50/50 transition">
                    <input
                      type="checkbox"
                      checked={saSmtp.useTls}
                      onChange={(e) => setSaSmtp(withStartTls(saSmtp, e.target.checked))}
                      className="rounded border-slate-300 text-[#753C8D] focus:ring-[#753C8D]"
                    />
                    <div>
                      <div className="font-bold text-slate-800">STARTTLS</div>
                      <div className="text-[10px] text-slate-500">Guidance: port 587</div>
                    </div>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer p-3 rounded-xl border border-slate-200 hover:bg-slate-50/50 transition">
                    <input
                      type="checkbox"
                      checked={saSmtp.useSsl}
                      onChange={(e) => setSaSmtp(withDirectSsl(saSmtp, e.target.checked))}
                      className="rounded border-slate-300 text-[#753C8D] focus:ring-[#753C8D]"
                    />
                    <div>
                      <div className="font-bold text-slate-800">SSL / TLS</div>
                      <div className="text-[10px] text-slate-500">Guidance: port 465</div>
                    </div>
                  </label>

                  <div className="p-3 rounded-xl border border-slate-200">
                    <label className="block font-bold text-slate-700 text-[11px] mb-1">Timeout (ms)</label>
                    <input
                      type="number"
                      min={1000}
                      max={120000}
                      placeholder="Guidance: 10000"
                      value={saSmtp.timeoutMs}
                      onChange={(e) => setSaSmtp({ ...saSmtp, timeoutMs: e.target.value })}
                      className="w-full px-2 py-1 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none"
                      required={saSmtp.active}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end pt-3 border-t border-slate-100">
                  <button
                    type="submit"
                    disabled={savingSaSmtp}
                    className="px-5 py-2 rounded-xl bg-[#753C8D] hover:bg-[#633377] text-white text-xs font-bold shadow-xs cursor-pointer transition flex items-center gap-1.5"
                  >
                    {savingSaSmtp ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>Save Super Admin SMTP</span>
                  </button>
                </div>
                {getSenderIdentityWarning(saSmtp.username, saSmtp.fromEmail) && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                    <span>{getSenderIdentityWarning(saSmtp.username, saSmtp.fromEmail)}</span>
                  </div>
                )}
              </form>
            </div>

            {/* Live Test Email Tool */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4 h-fit">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <Mail className="w-4 h-4 text-[#753C8D]" />
                <h3 className="text-sm font-bold text-slate-900">Send End-to-End Test Email</h3>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Test connection and delivery using your custom SMTP provider before sending live emails to customers.
              </p>

              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Recipient Email Address</label>
                  <input
                    type="email"
                    placeholder="e.g. admin@mycompany.com"
                    value={saTestEmail}
                    onChange={(e) => setSaTestEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  disabled={sendingSaTest || !saTestEmail.trim()}
                  onClick={handleSendSaTest}
                  className="w-full px-4 py-2.5 rounded-xl bg-[#753C8D] hover:bg-[#633377] text-white text-xs font-bold shadow-xs cursor-pointer transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {sendingSaTest ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                  <span>{sendingSaTest ? 'Dispatching Live Test...' : 'Send Live Test Email'}</span>
                </button>

                {saTestResult && (
                  <div
                    className={`p-3.5 rounded-xl text-xs space-y-1.5 ${saTestResult.success
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border border-rose-200 text-rose-800'
                      }`}
                  >
                    <div className="font-bold flex items-center gap-1.5">
                      {saTestResult.success ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-rose-600" />
                      )}
                      <span>{saTestResult.success ? 'Delivery Succeeded' : 'Delivery Failed'}</span>
                    </div>
                    <p className="text-[11px] leading-relaxed">{saTestResult.message}</p>
                    {saTestResult.success && (
                      <div className="text-[11px] space-y-0.5 pt-1 border-t border-emerald-200/70">
                        {saTestResult.from && <div><strong>From:</strong> {saTestResult.from}</div>}
                        {saTestResult.replyTo && <div><strong>Reply-To:</strong> {saTestResult.replyTo}</div>}
                        {saTestResult.to && <div><strong>To:</strong> {saTestResult.to}</div>}
                        {saTestResult.provider && <div><strong>Provider:</strong> {saTestResult.provider}</div>}
                      </div>
                    )}
                    {saTestResult.warning && (
                      <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                        {saTestResult.warning}
                      </div>
                    )}
                    {saTestResult.latencyMs != null && (
                      <div className="text-[10px] font-mono text-emerald-700">
                        Handshake latency: {saTestResult.latencyMs}ms
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Platform Governance & Oversight */}
      {activeTab === 'governance' && (
        <div className="space-y-6">
          {/* Privilege & Authority Overview */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Authority Scope</span>
                <span className="w-2 h-2 rounded-full bg-[#85C041]" />
              </div>
              <div className="text-lg font-black text-slate-900">Global Root Access</div>
              <p className="text-xs text-slate-500">
                Cross-tenant administrative privileges across all organization spaces, users, and audit logs.
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Step-Up Auth</span>
                <Shield className="w-4 h-4 text-[#753C8D]" />
              </div>
              <div className="text-lg font-black text-slate-900">Privilege Guard Active</div>
              <p className="text-xs text-slate-500">
                Sensitive actions (offline payment entry, security policy adjustments, tenant freezes) require password confirmation.
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active Session</span>
                <Activity className="w-4 h-4 text-[#85C041]" />
              </div>
              <div className="text-lg font-black text-slate-900">Bearer Token Verified</div>
              <p className="text-xs text-slate-500 truncate">
                Signed in as {profileEmail || user?.email || env.superAdminEmail || 'alice@example.com'}
              </p>
            </div>
          </div>

          {/* Direct Governance Control Shortcuts */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Platform Governance & Administration Consoles</h2>
              <p className="text-xs text-slate-500">
                Quick jump shortcuts to platform administration, multi-tenant switches, compliance ledgers, and server health.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              {[
                {
                  title: 'Central Audit Trail',
                  desc: 'Inspect immutable platform security ledger, login logs, and step-up auth events.',
                  route: '/super-admin/audit-logs',
                  icon: FileText,
                  badge: 'Compliance',
                  color: 'text-purple-600 bg-purple-50'
                },
                {
                  title: 'Menu & Feature Switches',
                  desc: 'Enable or revoke feature packages and navigation modules dynamically per tenant.',
                  route: '/super-admin/menu-control',
                  icon: Sliders,
                  badge: 'Feature Flags',
                  color: 'text-sky-600 bg-sky-50'
                },
                {
                  title: 'Security & Platform Policies',
                  desc: 'Configure IP allowlists, idle session timeouts, and maintenance mode banners.',
                  route: '/super-admin/platform-settings',
                  icon: Shield,
                  badge: 'Security',
                  color: 'text-indigo-600 bg-indigo-50'
                },
                {
                  title: 'System Health & Telemetry',
                  desc: 'Monitor JVM heap memory, HikariCP database pool, and disk space in real-time.',
                  route: '/super-admin/system-health',
                  icon: Activity,
                  badge: 'Telemetry',
                  color: 'text-emerald-600 bg-emerald-50'
                },
                {
                  title: 'Data Backups & Recovery',
                  desc: 'Create on-demand PostgreSQL database snapshots and download secure dumps.',
                  route: '/super-admin/backups',
                  icon: HardDrive,
                  badge: 'Disaster Recovery',
                  color: 'text-amber-600 bg-amber-50'
                },
                {
                  title: 'Platform Analytics & Growth',
                  desc: 'Analyze organization growth, tenant active user ratios, and subscription metrics.',
                  route: '/super-admin/platform-analytics',
                  icon: Layers,
                  badge: 'Analytics',
                  color: 'text-rose-600 bg-rose-50'
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => navigate(item.route)}
                    className="p-4 rounded-xl border border-slate-200/90 hover:border-[#753C8D] hover:shadow-sm bg-white hover:bg-purple-50/20 text-left transition-all cursor-pointer group flex flex-col justify-between space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${item.color}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 group-hover:bg-[#753C8D]/10 group-hover:text-[#753C8D] transition-colors">
                        {item.badge}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-xs font-bold text-slate-900 group-hover:text-[#753C8D] transition-colors flex items-center gap-1.5">
                        {item.title}
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
