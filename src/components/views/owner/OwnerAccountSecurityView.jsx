import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Globe,
  History,
  Laptop,
  Lock,
  LogOut,
  Radio,
  Shield,
  Smartphone,
  User,
  XCircle
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../services/api';
import { formatPhoneInput, getPhoneMaxLength, isValidPhone } from '../../../utils/validationUtils';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function OwnerAccountSecurityView() {
  const { user, logout } = useAuth();
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  // 1. Profile state
  const [profileForm, setProfileForm] = useState({
    name: user?.name || 'Platform Owner',
    email: user?.email || '',
    phone: user?.phone || '',
  });

  // Fetch fresh profile from /api/me/profile
  const { data: profileData } = useQuery({
    queryKey: ['me-profile'],
    queryFn: async () => {
      const res = await api.me.getProfile();
      return res || {};
    },
  });

  useEffect(() => {
    if (profileData) {
      setProfileForm({
        name: profileData.name || user?.name || 'Platform Owner',
        email: profileData.email || user?.email || '',
        phone: profileData.phone || user?.phone || '',
      });
    }
  }, [profileData, user?.name, user?.email, user?.phone]);

  // Save profile mutation
  const profileMutation = useMutation({
    mutationFn: async (payload) => {
      return api.me.updateProfile(payload);
    },
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Profile details updated successfully.' });
      queryClient.invalidateQueries({ queryKey: ['me-profile'] });
      setTimeout(() => setFeedback({ type: '', message: '' }), 4000);
    },
    onError: (err) => {
      setFeedback({ type: 'error', message: err?.message || 'Failed to update profile.' });
    },
  });

  const handleSaveProfile = () => {
    const rawPhone = profileForm.phone ? String(profileForm.phone).trim() : '';
    if (rawPhone && !isValidPhone(rawPhone, true)) {
      setFeedback({
        type: 'error',
        message: 'Phone number must be a valid 10-digit mobile number (e.g. 9876543210 or +919876543210).',
      });
      return;
    }
    profileMutation.mutate({
      name: profileForm.name?.trim(),
      phone: rawPhone ? formatPhoneInput(rawPhone) : null,
    });
  };

  // 2. Change Password state
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordLoading, setPasswordLoading] = useState(false);

  // Password strength calculation
  const strengthInfo = useMemo(() => {
    const pwd = passwordForm.newPassword || '';
    const hasLen = pwd.length >= 10;
    const hasUpper = /[A-Z]/.test(pwd);
    const hasLower = /[a-z]/.test(pwd);
    const hasNum = /[0-9]/.test(pwd);
    const hasSpecial = /[^A-Za-z0-9]/.test(pwd);

    let score = 0;
    if (hasLen) score += 20;
    if (hasUpper) score += 20;
    if (hasLower) score += 20;
    if (hasNum) score += 20;
    if (hasSpecial) score += 20;

    let label = 'Very Weak';
    let color = 'bg-rose-500';
    if (score >= 80) {
      label = 'Strong';
      color = 'bg-emerald-500';
    } else if (score >= 60) {
      label = 'Moderate';
      color = 'bg-amber-500';
    } else if (score >= 40) {
      label = 'Weak';
      color = 'bg-orange-500';
    }

    return { score, label, color, hasLen, hasUpper, hasLower, hasNum, hasSpecial };
  }, [passwordForm.newPassword]);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!passwordForm.currentPassword) {
      setFeedback({ type: 'error', message: 'Current password is required.' });
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setFeedback({ type: 'error', message: 'New passwords do not match.' });
      return;
    }
    if (strengthInfo.score < 60) {
      setFeedback({ type: 'error', message: 'New password is too weak. Please include at least 10 characters, upper & lower case, and numbers.' });
      return;
    }

    setPasswordLoading(true);
    try {
      const res = await api.me.changePassword(passwordForm.currentPassword, passwordForm.newPassword);
      const revoked = res?.revokedOtherSessions ?? 0;
      setFeedback({
        type: 'success',
        message: `Password changed successfully. ${revoked} other active session${revoked === 1 ? '' : 's'} signed out.`,
      });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      queryClient.invalidateQueries({ queryKey: ['user-sessions'] });
      queryClient.invalidateQueries({ queryKey: ['me-login-history'] });
      setTimeout(() => setFeedback({ type: '', message: '' }), 5000);
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to change password. Current password may be incorrect.' });
    } finally {
      setPasswordLoading(false);
    }
  };

  // 3. Fetch user sessions
  const {
    data: sessions = [],
    isLoading: sessionsLoading,
    refetch: refetchSessions,
  } = useQuery({
    queryKey: ['user-sessions'],
    queryFn: async () => {
      const res = await api.sessions.list();
      return Array.isArray(res) ? res : [];
    },
    refetchInterval: false,
  });

  // 4. Fetch last 10 logins
  const { data: loginHistory = [], isLoading: historyLoading } = useQuery({
    queryKey: ['me-login-history'],
    queryFn: async () => {
      const res = await api.me.getLoginHistory();
      return Array.isArray(res) ? res : [];
    },
  });

  // Revoke single session mutation
  const revokeMutation = useMutation({
    mutationFn: async (sessionId) => {
      return api.sessions.revoke(sessionId);
    },
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Session successfully revoked.' });
      queryClient.invalidateQueries({ queryKey: ['user-sessions'] });
      setTimeout(() => setFeedback({ type: '', message: '' }), 4000);
    },
    onError: (err) => {
      setFeedback({ type: 'error', message: err?.message || 'Failed to revoke session.' });
    },
  });

  // Revoke all other sessions mutation
  const revokeOthersMutation = useMutation({
    mutationFn: async () => {
      return api.sessions.revokeOthers();
    },
    onSuccess: (data) => {
      const count = data?.revokedCount ?? 0;
      setFeedback({
        type: 'success',
        message: `Successfully signed out ${count} other device${count === 1 ? '' : 's'}.`,
      });
      queryClient.invalidateQueries({ queryKey: ['user-sessions'] });
      setTimeout(() => setFeedback({ type: '', message: '' }), 4000);
    },
    onError: (err) => {
      setFeedback({ type: 'error', message: err?.message || 'Failed to sign out other devices.' });
    },
  });

  const handleRevoke = (session) => {
    if (session.isCurrent) {
      if (window.confirm('This is your current session. Revoking it will log you out immediately. Proceed?')) {
        revokeMutation.mutate(session.id, {
          onSuccess: () => {
            logout?.();
          },
        });
      }
    } else {
      if (window.confirm(`Revoke session for ${session.device || 'this device'} (${session.ip})?`)) {
        revokeMutation.mutate(session.id);
      }
    }
  };

  const getDeviceIcon = (deviceStr = '') => {
    const s = deviceStr.toLowerCase();
    if (s.includes('phone') || s.includes('android') || s.includes('ios')) {
      return <Smartphone className="w-5 h-5 text-purple-600" />;
    }
    if (s.includes('mac') || s.includes('windows') || s.includes('linux')) {
      return <Laptop className="w-5 h-5 text-purple-600" />;
    }
    return <Globe className="w-5 h-5 text-purple-600" />;
  };

  const formatTimestamp = (isoString) => {
    if (!isoString) return 'Unknown';
    try {
      const date = new Date(isoString);
      return date.toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="px-1 mx-auto space-y-4">
      {/* Header */}
      <PageSectionHeader
        icon={Shield}
        title="My Account & Security"
        description="Manage your personal profile, credential security, active hardware sessions, and login audit trail."
      />

      {/* Feedback banner */}
      {feedback.message && (
        <div
          className={`p-4 rounded-xl border flex items-center gap-3 text-sm ${
            feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {feedback.type === 'error' ? <AlertCircle className="w-5 h-5 shrink-0" /> : <CheckCircle2 className="w-5 h-5 shrink-0" />}
          <span className="font-medium">{feedback.message}</span>
        </div>
      )}

      {/* Row 1: Profile & Password Change */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Personal Profile</h2>
              <p className="text-xs text-slate-500">Contact details associated with your Owner identity</p>
            </div>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                value={profileForm.name}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Email Address (Sign-In Identity)</label>
              <input
                type="email"
                disabled
                value={profileForm.email}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-500 text-xs cursor-not-allowed font-mono"
              />
              <p className="text-[11px] text-slate-400 mt-1">Email is the primary identity key and cannot be changed here.</p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block font-bold text-slate-700">Contact Phone</label>
                <span className="text-[11px] text-slate-400 font-mono">
                  {profileForm.phone ? `${profileForm.phone.replace(/\D/g, '').slice(0, 10).length}/10 digits` : '10 digits limit'}
                </span>
              </div>
              <input
                type="tel"
                inputMode="tel"
                maxLength={getPhoneMaxLength(profileForm.phone)}
                placeholder="e.g. 9876543210 or +919876543210"
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: formatPhoneInput(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none font-mono"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Enter a 10-digit mobile number (or with +91 country code). Maximum 10 digits.
              </p>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              disabled={profileMutation.isPending}
              onClick={handleSaveProfile}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-sm cursor-pointer disabled:opacity-50"
            >
              {profileMutation.isPending ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </div>

        {/* Password Change Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-[#753C8D] flex items-center justify-center font-bold border border-purple-100">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Change Password</h2>
              <p className="text-xs text-slate-500">Sign out all other devices upon changing password</p>
            </div>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Current Password</label>
              <input
                type="password"
                value={passwordForm.currentPassword}
                onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">New Password</label>
              <input
                type="password"
                value={passwordForm.newPassword}
                onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none"
              />

              {/* Strength Meter Bar */}
              {passwordForm.newPassword && (
                <div className="mt-2 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-500">Strength:</span>
                    <span className="font-bold text-slate-800">{strengthInfo.label}</span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${strengthInfo.color} transition-all duration-300`}
                      style={{ width: `${strengthInfo.score}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2 text-[10px] text-slate-400 pt-1">
                    <span className={strengthInfo.hasLen ? 'text-emerald-600 font-bold' : ''}>• 10+ chars</span>
                    <span className={strengthInfo.hasUpper ? 'text-emerald-600 font-bold' : ''}>• Uppercase</span>
                    <span className={strengthInfo.hasLower ? 'text-emerald-600 font-bold' : ''}>• Lowercase</span>
                    <span className={strengthInfo.hasNum ? 'text-emerald-600 font-bold' : ''}>• Number</span>
                    <span className={strengthInfo.hasSpecial ? 'text-emerald-600 font-bold' : ''}>• Special char</span>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Confirm New Password</label>
              <input
                type="password"
                value={passwordForm.confirmPassword}
                onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none"
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={passwordLoading || !passwordForm.currentPassword || !passwordForm.newPassword}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-sm cursor-pointer disabled:opacity-50"
              >
                {passwordLoading ? 'Updating...' : 'Change Password & Revoke Others'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Row 2: Active Sessions */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50/50">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Radio className="w-5 h-5 text-purple-600" />
              Active Login Sessions
            </h2>
            <p className="text-xs text-slate-500">
              Real-time connected sessions. Revoked sessions stop working immediately on their next request.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Sign out of all other devices? All other active sessions will be invalidated immediately.')) {
                revokeOthersMutation.mutate();
              }
            }}
            disabled={revokeOthersMutation.isPending || sessions.length <= 1}
            className="flex items-center gap-2 px-4 py-2 rounded-xl border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <LogOut className="w-4 h-4" />
            Sign out other devices
          </button>
        </div>

        {sessionsLoading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading active sessions...</div>
        ) : sessions.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">No active sessions found.</div>
        ) : (   
          <div className="divide-y divide-slate-100">
            {sessions.map((session) => (
              <div
                key={session.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors"
              >
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                    {getDeviceIcon(session.device)}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 text-sm">{session.device || 'Unknown Client'}</span>
                      {session.isCurrent && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          Current Device
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-slate-500 flex-wrap">
                      <span className="font-mono">{session.ip}</span>
                      <span>•</span>
                      <span>Last active: {formatTimestamp(session.lastUsedAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 sm:self-center">
                  <button
                    type="button"
                    onClick={() => handleRevoke(session)}
                    disabled={revokeMutation.isPending}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      session.isCurrent
                        ? 'border border-slate-200 text-slate-600 hover:bg-slate-100'
                        : 'border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100'
                    }`}
                  >
                    {session.isCurrent ? 'Log Out' : 'Revoke'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Row 3: Last 10 Logins Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 bg-slate-50/50">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <History className="w-5 h-5 text-purple-600" />
            Last 10 Sign-In Attempts
          </h2>
          <p className="text-xs text-slate-500">Security history of authenticated and failed sign-in requests for this account</p>
        </div>

        {historyLoading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading sign-in history...</div>
        ) : loginHistory.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">No login records found.</div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-100">
              <tr>
                <th className="px-6 py-3">Timestamp</th>
                <th className="px-6 py-3">IP Address</th>
                <th className="px-6 py-3">Device / User Agent</th>
                <th className="px-6 py-3">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loginHistory.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/80">
                  <td className="px-6 py-3 text-slate-600">{formatTimestamp(log.createdAt)}</td>
                  <td className="px-6 py-3 font-mono font-semibold text-slate-800">{log.ip}</td>
                  <td className="px-6 py-3 text-slate-500 max-w-xs truncate" title={log.userAgent}>
                    {log.userAgent || 'Unknown'}
                  </td>
                  <td className="px-6 py-3">
                    {log.success ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        <CheckCircle2 className="w-3 h-3" /> SUCCESS
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                        <XCircle className="w-3 h-3" /> {log.failureReason || 'FAILED'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
