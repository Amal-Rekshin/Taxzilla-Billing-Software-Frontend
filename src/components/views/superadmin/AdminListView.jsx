import {
  Building,
  Check,
  Copy,
  Plus,
  RefreshCw,
  ShieldCheck,
  Users
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../../../services/api';
import { formatPhoneInput, getPhoneMaxLength, isValidPhone } from '../../../utils/validationUtils';
import AdminDetailView from './AdminDetailView';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function AdminListView() {
  const navigate = useNavigate();
  const { orgId: routeOrgId } = useParams();

  const [admins, setAdmins] = useState([]);
  const [selectedOrgId, setSelectedOrgId] = useState(routeOrgId || null);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createdResult, setCreatedResult] = useState(null);
  const [copied, setCopied] = useState(false);

  // Form state for creating Admin
  const [formData, setFormData] = useState({
    orgName: '',
    adminName: '',
    adminEmail: '',
    adminPhone: '',
    validUntil: '',
  });

  // State for creating User
  const [isCreateUserModalOpen, setIsCreateUserModalOpen] = useState(false);
  const [createdUserResult, setCreatedUserResult] = useState(null);
  const [userFormData, setUserFormData] = useState({
    orgId: '',
    name: '',
    email: '',
    phone: '',
    accountType: 'USER',
  });

  const [detailRefreshKey, setDetailRefreshKey] = useState(0);

  const triggerDetailRefresh = useCallback(() => {
    setDetailRefreshKey((k) => k + 1);
  }, []);

  const loadAdmins = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const res = await api.super.admins.list({ status: statusFilter, search });
      const content = res?.content || [];
      setAdmins(content);

      // Automatically select the first (or routed) organization for full-width console view
      if (routeOrgId) {
        setSelectedOrgId(routeOrgId);
      } else if (content.length > 0) {
        setSelectedOrgId((prev) => {
          if (prev && content.some((o) => o.orgId === prev)) return prev;
          return content[0].orgId;
        });
      }
    } catch (err) {
      console.error('Failed to load admins:', err);
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, [statusFilter, search, routeOrgId]);

  useEffect(() => {
    loadAdmins();
  }, [loadAdmins]);

  useEffect(() => {
    const handleUsersUpdated = (e) => {
      loadAdmins(true);
      triggerDetailRefresh();
    };
    window.addEventListener('taxzilla:users-updated', handleUsersUpdated);
    return () => window.removeEventListener('taxzilla:users-updated', handleUsersUpdated);
  }, [loadAdmins, triggerDetailRefresh]);

  const handleSelectOrg = (orgId) => {
    setSelectedOrgId(orgId);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (formData.adminPhone && !isValidPhone(formData.adminPhone)) {
      alert('Please enter a valid 10-digit phone number (or +91 followed by 10 digits)');
      return;
    }
    try {
      const targetOrg = selectedOrgId || admins[0]?.orgId;
      if (!targetOrg) {
        alert('Please select an organization first');
        return;
      }
      const res = await api.super.admins.createUser(targetOrg, {
        name: formData.adminName,
        email: formData.adminEmail,
        phone: formData.adminPhone,
        accountType: 'ADMIN',
      });
      const orgInfo = admins.find((a) => a.orgId === targetOrg) || admins[0];
      setCreatedResult({
        ...res,
        orgCode: orgInfo?.orgCode || 'CURRENT-ORG',
        adminName: res.name || formData.adminName,
        adminEmail: res.email || formData.adminEmail,
        setupLink: res.setupUrl || res.setupLink,
      });
      triggerDetailRefresh();
      await loadAdmins(true);
      window.dispatchEvent(new CustomEvent('taxzilla:users-updated', { detail: { orgId: targetOrg } }));
    } catch (err) {
      alert(err?.message || 'Failed to create admin');
    }
  };

  const handleCreateUserQuick = async (e) => {
    e.preventDefault();
    if (userFormData.phone && !isValidPhone(userFormData.phone)) {
      alert('Please enter a valid 10-digit phone number (or +91 followed by 10 digits)');
      return;
    }
    try {
      const targetOrg = userFormData.orgId || selectedOrgId || admins[0]?.orgId;
      if (!targetOrg) {
        alert('Please select an organization first');
        return;
      }
      const res = await api.super.admins.createUser(targetOrg, {
        name: userFormData.name,
        email: userFormData.email,
        phone: userFormData.phone,
        accountType: userFormData.accountType,
      });
      setCreatedUserResult(res);
      triggerDetailRefresh();
      await loadAdmins(true);
      window.dispatchEvent(new CustomEvent('taxzilla:users-updated', { detail: { orgId: targetOrg } }));
    } catch (err) {
      alert(err?.message || 'Failed to create user');
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 h-full gap-3 sm:gap-4">
      {/* Top Header & Fast Action */}
      <PageSectionHeader
        icon={Building}
        title="Organization Console"
        badge={<>
              <span className="text-[10px] sm:text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border flex items-center gap-1.5 bg-[#85C041]/15 text-[#548021] border-[#85C041]/30">
                <span className="w-2 h-2 rounded-full bg-[#85C041]" />
                <span>PRIMARY TENANT SPACE</span>
              </span>
        </>}
        description="Manage organization limits, administrators, staff users, and registered firms."
        actions={<>
          {/* Organization Switcher Dropdown if multiple organizations exist */}
          {admins.length > 1 && (
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl shadow-2xs text-xs">
              <span className="text-slate-400 font-bold uppercase text-[10px]">Org:</span>
              <select
                value={selectedOrgId || ''}
                onChange={(e) => handleSelectOrg(e.target.value)}
                className="bg-transparent font-bold text-slate-800 outline-none cursor-pointer"
              >
                {admins.map((o) => (
                  <option key={o.orgId} value={o.orgId}>
                    {o.orgName} ({o.orgCode})
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              loadAdmins();
              triggerDetailRefresh();
            }}
            className="p-2 sm:p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition cursor-pointer shadow-2xs"
            title="Refresh organizations list"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-[#753C8D]' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => {
              setCreatedUserResult(null);
              setUserFormData({
                orgId: selectedOrgId || admins[0]?.orgId || '',
                name: '',
                email: '',
                phone: '',
                accountType: 'USER',
              });
              setIsCreateUserModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
          >
            <Users className="w-4 h-4" />
            <span>New User</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCreatedResult(null);
              setFormData({
                orgName: '',
                adminName: '',
                adminEmail: '',
                adminPhone: '',
                validUntil: '',
              });
              setIsCreateModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Admin</span>
          </button>
        </>}
        className="shrink-0"
      />

      {/* Full-Width Organization Workspace */}
      <div className="flex-1 w-full min-w-0 bg-white rounded-2xl border border-slate-200/90 shadow-sm flex flex-col min-h-0 h-full overflow-hidden">
        {isLoading ? (
          <div className="flex-1 flex flex-col items-center justify-center p-12 text-center space-y-3">
            <div className="w-8 h-8 border-3 border-purple-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-slate-400 font-medium">Loading organization console...</p>
          </div>
        ) : selectedOrgId ? (
          <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-300 scrollbar-track-transparent">
            <AdminDetailView
              key={`${selectedOrgId}-${detailRefreshKey}`}
              orgId={selectedOrgId}
              refreshKey={detailRefreshKey}
              isMasterDetail={true}
              hideBack={true}
              onUpdate={() => {
                loadAdmins(true);
                triggerDetailRefresh();
              }}
            />
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-12 text-center space-y-4">
            <div className="w-16 h-16 rounded-3xl bg-purple-50 text-purple-600 flex items-center justify-center border border-purple-100 shadow-sm">
              <Building className="w-8 h-8" />
            </div>
            <div className="max-w-sm">
              <h3 className="text-base font-bold text-slate-900">No Organization Found</h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                No active organization space detected. Click "New Admin" above to initialize your organization workspace.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Creation Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200">
            {createdResult ? (
              <div className="space-y-4">
                <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                  <Check className="w-6 h-6" />
                </div>
                <div className="text-center">
                  <h3 className="text-base font-bold text-slate-900">Admin Created Successfully</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Organization Space: <b>{createdResult.orgCode}</b> | Admin: <b>{createdResult.adminEmail}</b>
                  </p>
                </div>

                <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 text-xs">
                  <div className="font-semibold text-purple-900 mb-1">Invitation Setup Link:</div>
                  <div className="flex items-center gap-2 bg-white p-2 rounded-lg border border-purple-100 text-[11px] font-mono break-all">
                    <span>{window.location.origin}{createdResult.setupLink}</span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(`${window.location.origin}${createdResult.setupLink}`)}
                      className="ml-auto text-purple-600 hover:text-purple-800 flex-shrink-0 cursor-pointer"
                    >
                      {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsCreateModalOpen(false);
                    setCreatedResult(null);
                    triggerDetailRefresh();
                    loadAdmins(true);
                  }}
                  className="w-full py-2 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-xl text-xs cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreate} className="space-y-4">
                <h3 className="text-base font-bold text-slate-900 border-b pb-2">Create New Administrator</h3>
                <p className="text-xs text-slate-500 -mt-2">Add an administrator to your organization space.</p>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Admin Name *</label>
                    <input
                      type="text"
                      required
                      value={formData.adminName}
                      onChange={(e) => setFormData({ ...formData, adminName: e.target.value })}
                      className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none focus:ring-purple-500 focus:border-purple-500"
                      placeholder="e.g. John Doe"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Admin Email *</label>
                    <input
                      type="email"
                      required
                      value={formData.adminEmail}
                      onChange={(e) => setFormData({ ...formData, adminEmail: e.target.value })}
                      className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none focus:ring-purple-500 focus:border-purple-500"
                      placeholder="john@acme.com"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">Admin Phone</label>
                    <span className="text-[10px] text-slate-400">
                      {formData.adminPhone ? `${formData.adminPhone.replace(/\D/g, '').slice(0, 10).length}/10 digits` : '10 digits limit'}
                    </span>
                  </div>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={formData.adminPhone}
                    maxLength={getPhoneMaxLength(formData.adminPhone)}
                    onChange={(e) => setFormData({ ...formData, adminPhone: formatPhoneInput(e.target.value) })}
                    className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none focus:ring-purple-500 focus:border-purple-500"
                    placeholder="e.g. 9876543210 or +919876543210"
                  />
                </div>

                <div className="bg-purple-50/70 border border-purple-200/70 rounded-xl p-3 text-xs text-purple-900 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold">
                    <ShieldCheck className="w-4 h-4 text-[#753C8D]" />
                    <span>Plan-Governed Quotas</span>
                  </div>
                  <p className="text-[11px] text-purple-700">
                    Firm limit and user limit are inherited from your active subscription plan. Quotas cannot be altered by Super Admin and are decided by Platform Owner & Developer.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="px-4 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-semibold shadow-sm cursor-pointer"
                  >
                    Create Admin
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
      {/* Quick Create User Modal */}
      {isCreateUserModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            {createdUserResult ? (
              <div className="space-y-4">
                <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                  <Check className="w-6 h-6" />
                </div>
                <div className="text-center">
                  <h3 className="text-base font-bold text-slate-900">
                    {createdUserResult.accountType === 'ADMIN' ? 'Admin Created' : 'User Created'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    <b>{createdUserResult.name}</b> ({createdUserResult.accountType || 'USER'}) — <span className="font-mono">{createdUserResult.email}</span>
                  </p>
                </div>
                {createdUserResult.setupLink && (
                  <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 text-xs">
                    <div className="font-semibold text-purple-900 mb-1">Invitation Setup Link:</div>
                    <div className="flex items-center gap-2 bg-white p-2 rounded-lg border border-purple-100 text-[11px] font-mono break-all">
                      <span>{window.location.origin}{createdUserResult.setupLink}</span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(`${window.location.origin}${createdUserResult.setupLink}`)}
                        className="ml-auto text-purple-600 hover:text-purple-800 flex-shrink-0 cursor-pointer"
                      >
                        {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsCreateUserModalOpen(false);
                    setCreatedUserResult(null);
                    triggerDetailRefresh();
                    loadAdmins(true);
                  }}
                  className="w-full py-2 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-xl text-xs cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreateUserQuick} className="space-y-4">
                <h3 className="text-base font-bold text-slate-900 border-b pb-2">Add Member</h3>

                {admins.length > 1 && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Target Organization *</label>
                    <select
                      value={userFormData.orgId || selectedOrgId || ''}
                      onChange={(e) => setUserFormData({ ...userFormData, orgId: e.target.value })}
                      required
                      className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none focus:ring-purple-500 focus:border-purple-500 bg-white"
                    >
                      {admins.map((o) => (
                        <option key={o.orgId} value={o.orgId}>
                          {o.orgName} ({o.orgCode})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Account Role *</label>
                  {/* <select
                    value={userFormData.accountType || 'USER'}
                    onChange={(e) => setUserFormData({ ...userFormData, accountType: e.target.value })}
                    className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none focus:ring-purple-500 focus:border-purple-500 bg-white"
                  >
                    <option value="USER">Staff / Regular User</option>
                    <option value="ADMIN">Organization Administrator (Admin)</option>
                  </select> */}

                  <h2 className='text-base font-bold text-slate-900'>User</h2>
                  <p className="text-[10px] text-slate-400 mt-1">
                    {userFormData.accountType === 'ADMIN'
                      ? 'Admins have administrative access over this organization space and its firms.'
                      : 'Staff users access features based on organization entitlements.'}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={userFormData.name}
                    onChange={(e) => setUserFormData({ ...userFormData, name: e.target.value })}
                    className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none focus:ring-purple-500 focus:border-purple-500"
                    placeholder="e.g. John Doe"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={userFormData.email}
                    onChange={(e) => setUserFormData({ ...userFormData, email: e.target.value })}
                    className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none focus:ring-purple-500 focus:border-purple-500"
                    placeholder="john@example.com"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">Phone</label>
                    <span className="text-[10px] text-slate-400">10 digits (or +91...)</span>
                  </div>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={userFormData.phone}
                    maxLength={getPhoneMaxLength(userFormData.phone)}
                    onChange={(e) => setUserFormData({ ...userFormData, phone: formatPhoneInput(e.target.value) })}
                    className="mt-1 w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none focus:ring-purple-500 focus:border-purple-500"
                    placeholder="e.g. 9876543210 or +919876543210"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t">
                  <button
                    type="button"
                    onClick={() => setIsCreateUserModalOpen(false)}
                    className="px-4 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-semibold shadow-sm cursor-pointer"
                  >
                    {userFormData.accountType === 'ADMIN' ? 'Create Admin' : 'Create User'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
