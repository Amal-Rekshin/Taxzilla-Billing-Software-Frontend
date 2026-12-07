import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Code,
  Copy,
  Eye,
  FileCode,
  History,
  Mail,
  Megaphone,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Users,
  X
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../services/api';
import { usePermission } from '../../auth/PermissionGuards';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function CommunicationCenterView() {
  const { user, isOwner: authIsOwner } = useAuth();
  const isOwner = Boolean(
    authIsOwner ||
    user?.role === 'OWNER' ||
    user?.role === 'DEVELOPER' ||
    user?.accountType === 'OWNER' ||
    user?.accountType === 'DEVELOPER' ||
    (typeof window !== 'undefined' && window.location.pathname.startsWith('/owner'))
  );
  const canSendAnnouncements = usePermission('announcement.send');
  const [activeTab, setActiveTab] = useState('announcements');

  // Filter & sub-audience lists
  const [plansList, setPlansList] = useState([]);
  const [superAdminsList, setSuperAdminsList] = useState([]);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [selectedSuperAdminId, setSelectedSuperAdminId] = useState('');
  const [selectedAdminIdsText, setSelectedAdminIdsText] = useState('');

  // Announcements State
  const [announcements, setAnnouncements] = useState([]);
  const [announcementsLoading, setAnnouncementsLoading] = useState(false);
  const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);
  const [modalError, setModalError] = useState(null);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState(null);
  const [selectedEmail, setSelectedEmail] = useState(null);
  const [copiedField, setCopiedField] = useState(null);
  const [showRawJson, setShowRawJson] = useState(false);

  const handleCopy = (text, fieldName) => {
    if (!text) return;
    try {
      if (navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(String(text));
      }
    } catch { }
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const parseChannels = (channels) => {
    if (!channels) return [];
    if (Array.isArray(channels)) return channels;
    try {
      const parsed = JSON.parse(channels);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [String(channels)];
    }
  };

  const formatAudienceType = (audienceType) => {
    switch (audienceType) {
      case 'EVERYONE':
        return 'Everyone (All Admins & Users across Platform)';
      case 'ALL_ADMINS':
        return 'All Organization Administrators';
      case 'ALL_USERS':
        return 'All Platform Users (Admins & Staff)';
      case 'SELECTED_ADMINS':
        return 'Selected Administrators';
      case 'ADMIN_STATUS':
        return 'Administrators by Account Status';
      default:
        return audienceType || 'All Admins';
    }
  };

  const formatDate = (val) => {
    if (!val) return '—';
    try {
      const d = new Date(val);
      if (isNaN(d.getTime())) return String(val);
      return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      });
    } catch {
      return String(val);
    }
  };

  const getInitialAnnouncementForm = () => ({
    type: 'ANNOUNCEMENT',
    title: '',
    body: '',
    audienceType: isOwner ? 'EVERYONE' : 'ALL_ADMINS',
    audienceFilter: null,
    includeUsers: false,
    channels: ['IN_APP_BANNER', 'IN_APP'],
    scheduledAt: '',
    startsAt: '',
    endsAt: '',
  });

  const [announcementForm, setAnnouncementForm] = useState(getInitialAnnouncementForm);
  const [audiencePreview, setAudiencePreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [submittingAnnouncement, setSubmittingAnnouncement] = useState(false);

  useEffect(() => {
    setAnnouncementForm((prev) => ({
      ...prev,
      audienceType: isOwner ? (prev.audienceType || 'EVERYONE') : (prev.audienceType === 'EVERYONE' ? 'ALL_ADMINS' : prev.audienceType || 'ALL_ADMINS'),
    }));
  }, [isOwner]);

  // Templates State
  const [templates, setTemplates] = useState([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [templateEditSubject, setTemplateEditSubject] = useState('');
  const [templateEditBody, setTemplateEditBody] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Email Queue State
  const [emailOutbox, setEmailOutbox] = useState([]);
  const [emailStatusFilter, setEmailStatusFilter] = useState('ALL');
  const [emailLoading, setEmailLoading] = useState(false);
  const [retryingEmailId, setRetryingEmailId] = useState(null);
  const [retryingAll, setRetryingAll] = useState(false);

  // Reminders Dry Run State
  const [remindersDryRun, setRemindersDryRun] = useState([]);
  const [remindersLoading, setRemindersLoading] = useState(false);

  // Status notifications
  const [successNotice, setSuccessNotice] = useState(null);
  const [errorNotice, setErrorNotice] = useState(null);

  useEffect(() => {
    if (isOwner) {
      if (api.owner?.plans?.list) {
        api.owner.plans.list().then((res) => setPlansList(Array.isArray(res) ? res : res?.content || [])).catch(() => { });
      } else if (api.super?.billing?.plans?.list) {
        api.super.billing.plans.list().then((res) => setPlansList(Array.isArray(res) ? res : res?.content || [])).catch(() => { });
      }
      if (api.owner?.superAdmins?.list) {
        api.owner.superAdmins.list({ size: 100 }).then((res) => setSuperAdminsList(res?.content || [])).catch(() => { });
      }
    }
  }, [isOwner]);

  const getComputedAudienceFilter = () => {
    if (announcementForm.audienceType === 'ADMINS_ON_PLAN') {
      return selectedPlanId ? { planId: selectedPlanId } : null;
    }
    if (announcementForm.audienceType === 'SUPER_ADMIN_ADMINS') {
      return selectedSuperAdminId ? { superAdminId: selectedSuperAdminId } : null;
    }
    if (announcementForm.audienceType === 'SELECTED_ADMINS') {
      const ids = selectedAdminIdsText.split(',').map((s) => s.trim()).filter(Boolean);
      return ids.length > 0 ? { adminIds: ids } : null;
    }
    return null;
  };

  useEffect(() => {
    if (activeTab === 'announcements' || activeTab === 'history') {
      loadAnnouncements();
    } else if (activeTab === 'templates') {
      loadTemplates();
    } else if (activeTab === 'outbox') {
      loadEmailOutbox();
    } else if (activeTab === 'reminders') {
      loadRemindersDryRun();
    }
  }, [activeTab]);

  const showSuccess = (msg) => {
    setSuccessNotice(msg);
    setTimeout(() => setSuccessNotice(null), 4000);
  };

  const showError = (msg) => {
    setErrorNotice(msg);
    setTimeout(() => setErrorNotice(null), 5000);
  };

  // --- ANNOUNCEMENTS ---

  const getSuperApi = () => api.superAdmin || api.super;

  const loadAnnouncements = async () => {
    setAnnouncementsLoading(true);
    try {
      const res = await getSuperApi().announcements.list({ page: 0, size: 50 });
      setAnnouncements(res?.content || []);
    } catch (err) {
      showError(err.message || 'Failed to load announcements');
    } finally {
      setAnnouncementsLoading(false);
    }
  };

  const handlePreviewAudience = async () => {
    setPreviewLoading(true);
    try {
      const filter = getComputedAudienceFilter();
      const res = await getSuperApi().announcements.previewAudience({
        audienceType: announcementForm.audienceType || (isOwner ? 'EVERYONE' : 'ALL_ADMINS'),
        audienceFilter: filter,
        includeUsers: Boolean(announcementForm.includeUsers),
      });
      setAudiencePreview(res);
    } catch (err) {
      showError(err.message || 'Failed to preview audience');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleCreateAnnouncement = async (sendImmediately = false) => {
    setModalError(null);

    const trimmedTitle = announcementForm.title?.trim() || '';
    const trimmedBody = announcementForm.body?.trim() || '';

    if (!trimmedTitle) {
      setModalError('Title is required');
      showError('Title is required');
      return;
    }
    if (!trimmedBody) {
      setModalError('Body is required');
      showError('Body is required');
      return;
    }
    if (!announcementForm.channels || announcementForm.channels.length === 0) {
      setModalError('Please select at least one delivery channel (e.g. In-App Banner, In-App Notification, or Email Outbox)');
      showError('At least one delivery channel must be selected');
      return;
    }

    setSubmittingAnnouncement(true);
    try {
      const filter = getComputedAudienceFilter();
      const safeIso = (dateStr) => {
        if (!dateStr || typeof dateStr !== 'string' || !dateStr.trim()) return null;
        const d = new Date(dateStr);
        return isNaN(d.getTime()) ? null : d.toISOString();
      };

      const payload = {
        ...announcementForm,
        type: announcementForm.type || 'ANNOUNCEMENT',
        title: trimmedTitle,
        body: trimmedBody,
        audienceType: announcementForm.audienceType || (isOwner ? 'EVERYONE' : 'ALL_ADMINS'),
        channels: announcementForm.channels && announcementForm.channels.length > 0
          ? announcementForm.channels
          : ['IN_APP_BANNER', 'IN_APP'],
        audienceFilter: filter,
        scheduledAt: safeIso(announcementForm.scheduledAt),
        startsAt: safeIso(announcementForm.startsAt),
        endsAt: safeIso(announcementForm.endsAt),
      };

      const created = await getSuperApi().announcements.create(payload);

      if (sendImmediately) {
        await getSuperApi().announcements.send(created.id);
        showSuccess('Announcement dispatched successfully');
      } else {
        showSuccess('Announcement saved as ' + (created?.status || 'DRAFT'));
      }

      setAnnouncementModalOpen(false);
      setAnnouncementForm(getInitialAnnouncementForm());
      setAudiencePreview(null);
      setModalError(null);
      loadAnnouncements();
    } catch (err) {
      const fieldErrors = err.data?.fieldErrors || [];
      const errorMsg = fieldErrors.length > 0
        ? fieldErrors.map((f) => `${f.field ? f.field + ': ' : ''}${f.message}`).join(', ')
        : err.data?.message || err.message || 'Failed to create announcement';
      setModalError(errorMsg);
      showError(errorMsg);
    } finally {
      setSubmittingAnnouncement(false);
    }
  };

  const handleSendExisting = async (id) => {
    try {
      await getSuperApi().announcements.send(id);
      showSuccess('Announcement sent successfully');
      loadAnnouncements();
    } catch (err) {
      showError(err.message || 'Failed to send announcement');
    }
  };

  const handleCancelAnnouncement = async (id) => {
    try {
      await getSuperApi().announcements.cancel(id);
      showSuccess('Announcement cancelled');
      loadAnnouncements();
    } catch (err) {
      showError(err.message || 'Failed to cancel announcement');
    }
  };

  // --- TEMPLATES ---

  const loadTemplates = async () => {
    setTemplatesLoading(true);
    try {
      const list = await getSuperApi().templates.list();
      setTemplates(list || []);
      if (list && list.length > 0 && !selectedTemplate) {
        selectTemplate(list[0]);
      }
    } catch (err) {
      showError(err.message || 'Failed to load notification templates');
    } finally {
      setTemplatesLoading(false);
    }
  };

  const selectTemplate = (tmpl) => {
    setSelectedTemplate(tmpl);
    setTemplateEditSubject(tmpl.subject || '');
    setTemplateEditBody(tmpl.body || '');
  };

  const handleSaveTemplate = async () => {
    if (!selectedTemplate) return;
    setSavingTemplate(true);
    try {
      const updated = await getSuperApi().templates.update(selectedTemplate.key, {
        subject: templateEditSubject,
        body: templateEditBody,
      });
      setSelectedTemplate(updated);
      setTemplates((prev) => prev.map((t) => (t.key === updated.key ? updated : t)));
      showSuccess(`Template '${updated.key}' saved successfully`);
    } catch (err) {
      showError(err.message || 'Failed to save template');
    } finally {
      setSavingTemplate(false);
    }
  };

  // --- EMAIL OUTBOX ---

  const loadEmailOutbox = async () => {
    setEmailLoading(true);
    try {
      const res = await getSuperApi().emailOutbox.list({ status: emailStatusFilter, page: 0, size: 50 });
      setEmailOutbox(res?.content || []);
    } catch (err) {
      showError(err.message || 'Failed to load email outbox');
    } finally {
      setEmailLoading(false);
    }
  };

  const handleRetryEmail = async (id) => {
    setRetryingEmailId(id);
    try {
      await getSuperApi().emailOutbox.retry(id);
      showSuccess('Email dispatched for immediate retry');
      loadEmailOutbox();
    } catch (err) {
      showError(err.message || 'Failed to retry email');
    } finally {
      setRetryingEmailId(null);
    }
  };

  const handleRetryAllFailed = async () => {
    setRetryingAll(true);
    try {
      const res = await getSuperApi().emailOutbox.retryAll();
      showSuccess(res?.message || 'Retried all failed emails');
      loadEmailOutbox();
    } catch (err) {
      showError(err.message || 'Failed to retry failed emails');
    } finally {
      setRetryingAll(false);
    }
  };

  // --- REMINDERS DRY RUN ---

  const loadRemindersDryRun = async () => {
    setRemindersLoading(true);
    try {
      const res = await getSuperApi().reminders.dryRun();
      setRemindersDryRun(res || []);
    } catch (err) {
      showError(err.message || 'Failed to run reminders dry run');
    } finally {
      setRemindersLoading(false);
    }
  };

  const tabs = [
    { id: 'announcements', label: 'Announcements', icon: Megaphone },
    { id: 'history', label: 'Announcement History', icon: History },
    ...(isOwner
      ? [
        { id: 'templates', label: 'Email & Notification Templates', icon: FileCode },
        { id: 'outbox', label: 'Email Outbox Queue', icon: Mail },
        { id: 'reminders', label: 'Validity Reminders Dry Run', icon: Clock },
      ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageSectionHeader
        icon={Megaphone}
        title="Communication Center"
        description="Broadcast platform banners, transactional email queues, templates, and subscription reminders."
        actions={<>
          {activeTab === 'announcements' && canSendAnnouncements && (
            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setAudiencePreview(null);
                setAnnouncementForm(getInitialAnnouncementForm());
                setAnnouncementModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Announcement</span>
            </button>
          )}
        </>}
      />

      {/* Notifications */}
      {successNotice && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3 text-emerald-800 text-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
          <span>{successNotice}</span>
        </div>
      )}

      {errorNotice && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-3 text-rose-800 text-sm">
          <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />
          <span>{errorNotice}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 gap-1 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden pb-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg text-sm font-semibold transition border-b-2 whitespace-nowrap ${isActive
                ? 'border-purple-600 text-purple-700 bg-white shadow-sm'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* --- TAB 1 & 2: ANNOUNCEMENTS & HISTORY --- */}
      {(activeTab === 'announcements' || activeTab === 'history') && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-800">
              {activeTab === 'announcements' ? 'Active & Scheduled Announcements' : 'Announcement History'}
            </h2>
            <button
              type="button"
              onClick={loadAnnouncements}
              className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
            >
              <RefreshCw className={`w-4 h-4 ${announcementsLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {announcements.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">No announcements found</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b bg-slate-50 text-slate-600 uppercase font-bold text-[10px] tracking-wider">
                    <th className="py-3 px-3">Title</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-3">Audience</th>
                    <th className="py-3 px-3">Channels</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Recipients</th>
                    <th className="py-3 px-3">Scheduled / Sent At</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {announcements.map((a) => {
                    let channelsArr = [];
                    try {
                      channelsArr = JSON.parse(a.channels || '[]');
                    } catch { }

                    return (
                      <tr
                        key={a.id}
                        onClick={() => {
                          setSelectedAnnouncement(a);
                          setShowRawJson(false);
                        }}
                        className="hover:bg-purple-50/50 cursor-pointer transition group"
                        title="Click to view full announcement details"
                      >
                        <td className="py-3 px-3 font-semibold text-slate-800">
                          <div className="flex items-center gap-1.5">
                            <span className="text-slate-900 group-hover:text-purple-700 transition font-bold">{a.title}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 font-normal line-clamp-1">{a.body}</div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[10px] ${a.type === 'MAINTENANCE'
                              ? 'bg-amber-100 text-amber-800'
                              : a.type === 'PRODUCT_UPDATE'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-purple-100 text-purple-800'
                              }`}
                          >
                            {a.type}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-600">
                          {a.audienceType}
                          {a.includeUsers && <span className="text-[10px] text-slate-400 block">+ Users</span>}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex gap-1 flex-wrap">
                            {channelsArr.map((c) => (
                              <span key={c} className="bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded text-[9px]">
                                {c.replace('IN_APP_', '')}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${a.status === 'SENT'
                              ? 'bg-emerald-100 text-emerald-800'
                              : a.status === 'SCHEDULED'
                                ? 'bg-amber-100 text-amber-800'
                                : a.status === 'CANCELLED'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                          >
                            {a.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-700 font-bold">{a.recipientCount || 0}</td>
                        <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                          {a.sentAt ? (
                            <span>{new Date(a.sentAt).toLocaleString('en-IN')}</span>
                          ) : a.scheduledAt ? (
                            <span>Sched: {new Date(a.scheduledAt).toLocaleString('en-IN')}</span>
                          ) : (
                            <span>Draft</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedAnnouncement(a);
                                setShowRawJson(false);
                              }}
                              className="px-2 py-1 bg-purple-50 text-purple-700 border border-purple-200 rounded text-[11px] font-semibold hover:bg-purple-100 flex items-center gap-1 transition cursor-pointer"
                              title="View full announcement field data"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Details</span>
                            </button>
                            {a.status === 'DRAFT' && (
                              <button
                                type="button"
                                onClick={() => handleSendExisting(a.id)}
                                className="px-2 py-1 bg-purple-600 text-white rounded text-[11px] font-semibold hover:bg-purple-700 cursor-pointer"
                              >
                                Send
                              </button>
                            )}
                            {(a.status === 'DRAFT' || a.status === 'SCHEDULED') && (
                              <button
                                type="button"
                                onClick={() => handleCancelAnnouncement(a.id)}
                                className="px-2 py-1 bg-rose-50 text-rose-600 border border-rose-200 rounded text-[11px] font-semibold hover:bg-rose-100 cursor-pointer"
                              >
                                Cancel
                              </button>
                            )}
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

      {/* --- TAB 3: NOTIFICATION & EMAIL TEMPLATES --- */}
      {activeTab === 'templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Templates List Sidebar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2">
            <h3 className="text-xs font-bold uppercase text-slate-400 tracking-wider mb-2">Available Templates</h3>
            <div className="space-y-1">
              {templates.map((tmpl) => (
                <button
                  key={tmpl.key}
                  type="button"
                  onClick={() => selectTemplate(tmpl)}
                  className={`w-full text-left p-2.5 rounded-lg text-xs font-semibold transition ${selectedTemplate?.key === tmpl.key
                    ? 'bg-purple-50 text-purple-700 border border-purple-200'
                    : 'text-slate-700 hover:bg-slate-50'
                    }`}
                >
                  <div className="truncate">{tmpl.key}</div>
                  <div className="text-[10px] text-slate-400 font-normal truncate">{tmpl.subject}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Template Editor */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
            {selectedTemplate ? (
              <>
                <div className="flex items-center justify-between border-b pb-3">
                  <div>
                    <h3 className="font-bold text-slate-800 text-base">{selectedTemplate.key}</h3>
                    <span className="text-xs text-slate-400">
                      Last updated: {new Date(selectedTemplate.updatedAt || Date.now()).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveTemplate}
                    disabled={savingTemplate}
                    className="px-4 py-2 bg-purple-600 text-white rounded-lg text-xs font-bold hover:bg-purple-700 transition flex items-center gap-1.5"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save Template</span>
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Email Subject</label>
                  <input
                    type="text"
                    value={templateEditSubject}
                    onChange={(e) => setTemplateEditSubject(e.target.value)}
                    className="w-full px-3.5 py-2 border rounded-lg text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                    Template Body (HTML + Placeholders)
                  </label>
                  <textarea
                    rows="8"
                    value={templateEditBody}
                    onChange={(e) => setTemplateEditBody(e.target.value)}
                    className="w-full font-mono text-xs px-3.5 py-2.5 border rounded-lg focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                {/* Placeholder Cheat-Sheet */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600">
                  <div className="font-bold text-slate-700 mb-1">Supported Placeholders (HTML Escaped on Render):</div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'name',
                      'organizationName',
                      'setupLink',
                      'validUntil',
                      'daysLeft',
                      'firmName',
                      'reason',
                      'supportEmail',
                    ].map((p) => (
                      <code key={p} className="bg-white px-1.5 py-0.5 rounded border border-slate-200 text-purple-700 font-bold">
                        {`{{${p}}}`}
                      </code>
                    ))}
                  </div>
                </div>

                {/* Live Preview Box */}
                <div className="border-t pt-4">
                  <h4 className="text-xs font-bold uppercase text-slate-400 mb-2">Live Render Preview</h4>
                  <div
                    className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-sm leading-relaxed"
                    dangerouslySetInnerHTML={{
                      __html: templateEditBody
                        .replace(/\{\{name\}\}/g, 'John Doe')
                        .replace(/\{\{organizationName\}\}/g, 'Taxzilla Org')
                        // .replace(/\{\{setupLink\}\}/g, window.location.origin + '/setup?token=demo')
                        .replace(/\{\{validUntil\}\}/g, '2027-11-03')
                        .replace(/\{\{daysLeft\}\}/g, '30')
                        .replace(/\{\{firmName\}\}/g, 'Acme Retailers')
                        .replace(/\{\{reason\}\}/g, 'Scheduled platform maintenance')
                        .replace(/\{\{supportEmail\}\}/g, 'info@taxzilla.in'),
                    }}
                  />
                </div>
              </>
            ) : (
              <div className="text-center py-16 text-slate-400 text-sm">Select a template to view and edit</div>
            )}
          </div>
        </div>
      )}

      {/* --- TAB 4: EMAIL OUTBOX QUEUE --- */}
      {activeTab === 'outbox' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
            <div className="flex items-center gap-2">
              {['ALL', 'PENDING', 'SENT', 'FAILED'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setEmailStatusFilter(st);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${emailStatusFilter === st
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 self-start">
              {emailOutbox.some((e) => e.status === 'FAILED') && (
                <button
                  type="button"
                  onClick={handleRetryAllFailed}
                  disabled={retryingAll}
                  className="px-3 py-1.5 bg-[#753C8D] hover:bg-[#5e2d72] text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-2xs transition cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${retryingAll ? 'animate-spin' : ''}`} />
                  <span>{retryingAll ? 'Retrying All...' : 'Retry All Failed'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={loadEmailOutbox}
                className="px-3 py-1.5 border rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${emailLoading ? 'animate-spin' : ''}`} />
                <span>Refresh Queue</span>
              </button>
            </div>
          </div>

          {emailOutbox.length === 0 ? (
            <div className="text-center py-16 text-slate-400 text-sm">No emails in queue matching filter</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b bg-slate-50 text-slate-600 uppercase font-bold text-[10px]">
                    <th className="py-2.5 px-3">Recipient</th>
                    <th className="py-2.5 px-3">Subject</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Attempts</th>
                    <th className="py-2.5 px-3">Next Attempt / Sent At</th>
                    <th className="py-2.5 px-3">Last Error</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {emailOutbox.map((e) => (
                    <tr
                      key={e.id}
                      onClick={() => setSelectedEmail(e)}
                      className="hover:bg-purple-50/40 cursor-pointer transition"
                      title="Click to view email details"
                    >
                      <td className="py-2.5 px-3 font-semibold text-slate-800">{e.toEmail}</td>
                      <td className="py-2.5 px-3 text-slate-700 max-w-xs truncate">{e.subject}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${e.status === 'SENT'
                            ? 'bg-emerald-100 text-emerald-800'
                            : e.status === 'FAILED'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                            }`}
                        >
                          {e.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{e.attempts || 0}</td>
                      <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                        {e.sentAt
                          ? new Date(e.sentAt).toLocaleString('en-IN')
                          : e.nextAttemptAt
                            ? new Date(e.nextAttemptAt).toLocaleString('en-IN')
                            : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-rose-600 max-w-xs truncate" title={e.lastError || ''}>{e.lastError || '-'}</td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5" onClick={(ev) => ev.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => setSelectedEmail(e)}
                            className="px-2 py-1 bg-purple-50 text-purple-700 border border-purple-200 rounded text-[11px] font-semibold hover:bg-purple-100 flex items-center gap-1 transition cursor-pointer"
                            title="View email details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Details</span>
                          </button>
                          {e.status === 'FAILED' && (
                            <button
                              type="button"
                              onClick={() => handleRetryEmail(e.id)}
                              disabled={retryingEmailId === e.id}
                              className="px-2.5 py-1 bg-purple-50 text-purple-700 border border-purple-200 rounded font-semibold text-[11px] hover:bg-purple-100 flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className={`w-3 h-3 ${retryingEmailId === e.id ? 'animate-spin' : ''}`} />
                              <span>Retry</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* --- TAB 5: REMINDERS DRY RUN --- */}
      {activeTab === 'reminders' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between border-b pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-800">Subscription Validity Reminders (Live Inspection)</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Inspects expiring and expired organizations according to schedule (7d, 3d, 1d, expired 1d).
              </p>
            </div>
            <button
              type="button"
              onClick={loadRemindersDryRun}
              className="px-4 py-2 bg-purple-600 text-white rounded-lg text-xs font-bold hover:bg-purple-700 transition flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${remindersLoading ? 'animate-spin' : ''}`} />
              <span>Evaluate Today's Reminders</span>
            </button>
          </div>

          {remindersDryRun.length === 0 ? (
            <div className="text-center py-16 text-slate-400 text-sm">
              No organization subscription reminders are pending today.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b bg-slate-50 text-slate-600 uppercase font-bold text-[10px]">
                    <th className="py-2.5 px-3">Organization</th>
                    <th className="py-2.5 px-3">Admin</th>
                    <th className="py-2.5 px-3">Valid Until</th>
                    <th className="py-2.5 px-3">Days Left</th>
                    <th className="py-2.5 px-3">Reminder Trigger</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {remindersDryRun.map((r) => (
                    <tr key={r.organizationId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-semibold text-slate-800">{r.organizationName}</td>
                      <td className="py-2.5 px-3 text-slate-600">
                        <div>{r.adminName}</div>
                        <div className="text-[10px] text-slate-400">{r.adminEmail}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono">{r.validUntil}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`font-bold ${r.daysLeft < 0 ? 'text-rose-600' : r.daysLeft <= 3 ? 'text-amber-600' : 'text-slate-700'
                            }`}
                        >
                          {r.daysLeft} days
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded font-bold text-[10px]">
                          {r.reminderType}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* --- CREATE ANNOUNCEMENT DRAWER / MODAL --- */}
      {announcementModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full p-6 border border-slate-100 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-purple-600" />
                <span>Compose Announcement</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setAnnouncementModalOpen(false);
                  setModalError(null);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-rose-800 text-xs font-medium">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{modalError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setModalError(null)}
                  className="text-rose-500 hover:text-rose-800 ml-2 font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Announcement Type</label>
              <select
                value={announcementForm.type}
                onChange={(e) => setAnnouncementForm({ ...announcementForm, type: e.target.value })}
                className="w-full px-3.5 py-2 border rounded-lg text-sm"
              >
                <option value="ANNOUNCEMENT">Standard Announcement</option>
                <option value="MAINTENANCE">Maintenance Notice</option>
                <option value="PRODUCT_UPDATE">Product Update</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={announcementForm.title}
                onChange={(e) => {
                  setAnnouncementForm({ ...announcementForm, title: e.target.value });
                  if (modalError?.toLowerCase().includes('title')) setModalError(null);
                }}
                placeholder="Notice heading"
                className="w-full px-3.5 py-2 border rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Message Body <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows="4"
                value={announcementForm.body}
                onChange={(e) => {
                  setAnnouncementForm({ ...announcementForm, body: e.target.value });
                  if (modalError?.toLowerCase().includes('body')) setModalError(null);
                }}
                placeholder="Detailed message"
                className="w-full px-3.5 py-2.5 border rounded-lg text-sm"
              />
            </div>

            <div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Target Audience</label>
                  <select
                    value={announcementForm.audienceType}
                    onChange={(e) => {
                      setAnnouncementForm({ ...announcementForm, audienceType: e.target.value });
                      setAudiencePreview(null);
                    }}
                    className="w-full px-3.5 py-2 border rounded-lg text-sm"
                  >
                    {isOwner ? (
                      <>
                        <option value="EVERYONE">Everyone (All Admins & Users)</option>
                        <option value="ALL_ADMINS">All Admins</option>
                        <option value="ADMINS_ON_PLAN">Admins on a Plan</option>
                        <option value="SUPER_ADMIN_ADMINS">Admins of a Super Admin</option>
                        <option value="SELECTED_ADMINS">Hand-picked Admins (by ID)</option>
                        <option value="ALL_USERS">All End Users</option>
                      </>
                    ) : (
                      <>
                        <option value="ALL_ADMINS">My Admins</option>
                        <option value="ALL_USERS">My Admins & Their Users</option>
                      </>
                    )}
                  </select>
                </div>

                <div className="flex items-center pt-6">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={announcementForm.includeUsers}
                      onChange={(e) => {
                        setAnnouncementForm({ ...announcementForm, includeUsers: e.target.checked });
                        setAudiencePreview(null);
                      }}
                      className="w-4 h-4 text-purple-600 rounded"
                    />
                    <span>Include organization users</span>
                  </label>
                </div>
              </div>

              {!isOwner && (
                <p className="text-[11px] text-purple-700 mt-2 bg-purple-50 p-2 rounded-lg border border-purple-100">
                  Notice: Your announcement is strictly scoped by server policy to reach only Admins created by your account.
                </p>
              )}

              {/* Sub-audience filter inputs for OWNER */}
              {isOwner && announcementForm.audienceType === 'ADMINS_ON_PLAN' && (
                <div className="mt-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Select Target Plan</label>
                  <select
                    value={selectedPlanId}
                    onChange={(e) => {
                      setSelectedPlanId(e.target.value);
                      setAudiencePreview(null);
                    }}
                    className="w-full px-3 py-1.5 border rounded-lg text-xs bg-white"
                  >
                    <option value="">-- Choose a Plan --</option>
                    {plansList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} {p.code ? `(${p.code})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {isOwner && announcementForm.audienceType === 'SUPER_ADMIN_ADMINS' && (
                <div className="mt-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Select Super Admin</label>
                  <select
                    value={selectedSuperAdminId}
                    onChange={(e) => {
                      setSelectedSuperAdminId(e.target.value);
                      setAudiencePreview(null);
                    }}
                    className="w-full px-3 py-1.5 border rounded-lg text-xs bg-white"
                  >
                    <option value="">-- Choose a Super Admin --</option>
                    {superAdminsList.map((sa) => (
                      <option key={sa.id} value={sa.id}>
                        {sa.name} ({sa.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {isOwner && announcementForm.audienceType === 'SELECTED_ADMINS' && (
                <div className="mt-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Selected Admin IDs (comma-separated UUIDs)
                  </label>
                  <input
                    type="text"
                    value={selectedAdminIdsText}
                    onChange={(e) => {
                      setSelectedAdminIdsText(e.target.value);
                      setAudiencePreview(null);
                    }}
                    placeholder="e.g. 84155b11-..., 9c011e42-..."
                    className="w-full px-3 py-1.5 border rounded-lg text-xs bg-white font-mono"
                  />
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs font-bold text-slate-600 uppercase">
                  Delivery Channels <span className="text-rose-500">*</span>
                </label>
                {announcementForm.channels.length === 0 && (
                  <span className="text-[11px] text-rose-600 font-semibold">Select at least one channel</span>
                )}
              </div>
              <div className="flex items-center gap-4">
                {[
                  { id: 'IN_APP_BANNER', label: 'In-App Banner' },
                  { id: 'IN_APP', label: 'In-App Notification' },
                  { id: 'EMAIL', label: 'Email Outbox' },
                ].map((c) => (
                  <label key={c.id} className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={announcementForm.channels.includes(c.id)}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...announcementForm.channels, c.id]
                          : announcementForm.channels.filter((x) => x !== c.id);
                        setAnnouncementForm({ ...announcementForm, channels: next });
                        if (next.length > 0 && modalError?.toLowerCase().includes('channel')) {
                          setModalError(null);
                        }
                      }}
                      className="w-4 h-4 text-purple-600 rounded"
                    />
                    <span>{c.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Schedule For (Optional)</label>
                <input
                  type="datetime-local"
                  value={announcementForm.scheduledAt}
                  onChange={(e) => setAnnouncementForm({ ...announcementForm, scheduledAt: e.target.value })}
                  className="w-full px-3.5 py-2 border rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Banner Expiry (Optional)</label>
                <input
                  type="datetime-local"
                  value={announcementForm.endsAt}
                  onChange={(e) => setAnnouncementForm({ ...announcementForm, endsAt: e.target.value })}
                  className="w-full px-3.5 py-2 border rounded-lg text-xs"
                />
              </div>
            </div>

            {/* Audience Preview */}
            <div className="border-t pt-3 flex items-center justify-between">
              <button
                type="button"
                onClick={handlePreviewAudience}
                disabled={previewLoading}
                className="text-xs text-purple-700 font-bold hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Preview Recipient Count</span>
              </button>

              {audiencePreview && (
                <div className="text-xs text-slate-700 font-semibold">
                  Audience matches: <span className="text-purple-700 font-bold">{audiencePreview.count}</span> recipients
                </div>
              )}
            </div>

            <div className="pt-2 flex justify-end gap-2 border-t">
              <button
                type="button"
                onClick={() => {
                  setAnnouncementModalOpen(false);
                  setModalError(null);
                }}
                className="px-4 py-2 border rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleCreateAnnouncement(false)}
                disabled={submittingAnnouncement}
                className="px-4 py-2 bg-slate-800 text-white rounded-lg text-xs font-bold hover:bg-slate-900 disabled:opacity-50 cursor-pointer"
              >
                {submittingAnnouncement ? 'Saving...' : 'Save Draft'}
              </button>
              <button
                type="button"
                onClick={() => handleCreateAnnouncement(true)}
                disabled={submittingAnnouncement}
                className="px-5 py-2 bg-purple-600 text-white rounded-lg text-xs font-bold hover:bg-purple-700 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submittingAnnouncement ? 'Sending...' : 'Send Now'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- ANNOUNCEMENT DETAIL MODAL (SHOW ALL FIELD DATA) --- */}
      {selectedAnnouncement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 border border-slate-100 max-h-[90vh] overflow-y-auto space-y-5 my-8">
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shadow-xs">
                  <Megaphone className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-slate-900 text-base">Announcement Details</h3>
                    <span
                      className={`px-2 py-0.5 rounded font-bold text-[10px] ${selectedAnnouncement.type === 'MAINTENANCE'
                          ? 'bg-amber-100 text-amber-800'
                          : selectedAnnouncement.type === 'PRODUCT_UPDATE'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-purple-100 text-purple-800'
                        }`}
                    >
                      {selectedAnnouncement.type}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${selectedAnnouncement.status === 'SENT'
                          ? 'bg-emerald-100 text-emerald-800'
                          : selectedAnnouncement.status === 'SCHEDULED'
                            ? 'bg-amber-100 text-amber-800'
                            : selectedAnnouncement.status === 'CANCELLED'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-700'
                        }`}
                    >
                      {selectedAnnouncement.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Complete field specifications, audience parameters, and delivery configuration.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAnnouncement(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content & Body */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Notice Heading & Message Content</div>
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2">
                <h4 className="font-bold text-slate-900 text-base">{selectedAnnouncement.title}</h4>
                <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed font-sans">
                  {selectedAnnouncement.body || <span className="italic text-slate-400">No body text provided</span>}
                </div>
              </div>
            </div>

            {/* Field Breakdown 2-Column Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Audience & Scope */}
              <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-2.5 shadow-2xs">
                <div className="flex items-center gap-2 text-xs font-bold text-purple-700 uppercase tracking-wider">
                  <Users className="w-3.5 h-3.5" />
                  <span>Target Audience & Scope</span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between items-center py-1 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Audience Type</span>
                    <span className="font-bold text-slate-800 text-right max-w-[60%]">
                      {formatAudienceType(selectedAnnouncement.audienceType)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-1 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Include Staff Users</span>
                    <span className={`font-bold ${selectedAnnouncement.includeUsers ? 'text-emerald-700' : 'text-slate-600'}`}>
                      {selectedAnnouncement.includeUsers ? 'Yes (Admins + Users)' : 'No (Admins Only)'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-1 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Recipient Count</span>
                    <span className="font-bold text-purple-700">
                      {selectedAnnouncement.recipientCount || 0} recipient{selectedAnnouncement.recipientCount === 1 ? '' : 's'}
                    </span>
                  </div>
                  {selectedAnnouncement.audienceFilter && (
                    <div className="py-1">
                      <span className="text-slate-500 font-medium block mb-1">Audience Filter Criteria</span>
                      <pre className="text-[10px] bg-slate-50 p-2 rounded border border-slate-200 text-slate-700 overflow-x-auto font-mono">
                        {typeof selectedAnnouncement.audienceFilter === 'string'
                          ? selectedAnnouncement.audienceFilter
                          : JSON.stringify(selectedAnnouncement.audienceFilter, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              </div>

              {/* Delivery Channels & Timing */}
              <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-2.5 shadow-2xs">
                <div className="flex items-center gap-2 text-xs font-bold text-purple-700 uppercase tracking-wider">
                  <Bell className="w-3.5 h-3.5" />
                  <span>Delivery Channels & Schedule</span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1 border-b border-slate-100 items-center">
                    <span className="text-slate-500 font-medium">Channels</span>
                    <div className="flex gap-1 flex-wrap justify-end">
                      {parseChannels(selectedAnnouncement.channels).map((ch) => (
                        <span key={ch} className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 font-bold text-[10px]">
                          {ch.replace('IN_APP_', '')}
                        </span>
                      ))}
                      {parseChannels(selectedAnnouncement.channels).length === 0 && (
                        <span className="text-slate-400">None</span>
                      )}
                    </div>
                  </div>
                  <div className="flex justify-between items-center py-1 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Banner Starts At</span>
                    <span className="font-semibold text-slate-800">
                      {selectedAnnouncement.startsAt ? formatDate(selectedAnnouncement.startsAt) : 'Immediate upon broadcast'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-1 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Banner Ends At</span>
                    <span className="font-semibold text-slate-800">
                      {selectedAnnouncement.endsAt ? formatDate(selectedAnnouncement.endsAt) : 'Permanent / Until dismissed'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-1 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Scheduled For</span>
                    <span className="font-semibold text-slate-800">
                      {selectedAnnouncement.scheduledAt ? formatDate(selectedAnnouncement.scheduledAt) : 'None (Sent immediately)'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-1">
                    <span className="text-slate-500 font-medium">Sent / Dispatched At</span>
                    <span className="font-bold text-emerald-700">
                      {selectedAnnouncement.sentAt ? formatDate(selectedAnnouncement.sentAt) : '—'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Technical Identifiers & Timestamps */}
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2.5 text-xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                <span>Record Identifiers & Audit Log</span>
                <button
                  type="button"
                  onClick={() => setShowRawJson(!showRawJson)}
                  className="text-purple-600 hover:text-purple-800 font-semibold flex items-center gap-1 cursor-pointer normal-case"
                >
                  <Code className="w-3.5 h-3.5" />
                  <span>{showRawJson ? 'Hide Raw JSON' : 'View Complete Raw JSON'}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-600">
                <div className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-200">
                  <span className="text-slate-400 font-medium">Announcement ID:</span>
                  <div className="flex items-center gap-1 font-mono text-[10px] text-slate-800">
                    <span className="max-w-[140px] truncate">{selectedAnnouncement.id}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(selectedAnnouncement.id, 'id')}
                      className="p-1 text-slate-400 hover:text-slate-700 transition cursor-pointer"
                      title="Copy ID"
                    >
                      {copiedField === 'id' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-200">
                  <span className="text-slate-400 font-medium">Created By:</span>
                  <div className="flex items-center gap-1 font-mono text-[10px] text-slate-800">
                    <span className="max-w-[140px] truncate">{selectedAnnouncement.createdBy || 'System'}</span>
                    {selectedAnnouncement.createdBy && (
                      <button
                        type="button"
                        onClick={() => handleCopy(selectedAnnouncement.createdBy, 'createdBy')}
                        className="p-1 text-slate-400 hover:text-slate-700 transition cursor-pointer"
                        title="Copy Creator ID"
                      >
                        {copiedField === 'createdBy' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-200">
                  <span className="text-slate-400 font-medium">Created Timestamp:</span>
                  <span className="font-semibold text-slate-800">{formatDate(selectedAnnouncement.createdAt)}</span>
                </div>
                <div className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-200">
                  <span className="text-slate-400 font-medium">Current Status:</span>
                  <span className="font-bold text-slate-900">{selectedAnnouncement.status}</span>
                </div>
              </div>

              {/* Collapsible Raw JSON Data Block */}
              {showRawJson && (
                <div className="mt-2 pt-2 border-t border-slate-200 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-500 uppercase">Complete Entity JSON</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(JSON.stringify(selectedAnnouncement, null, 2), 'rawJson')}
                      className="text-[11px] text-purple-600 hover:text-purple-800 flex items-center gap-1 font-semibold cursor-pointer"
                    >
                      {copiedField === 'rawJson' ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span className="text-emerald-600">Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy JSON</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="text-[11px] bg-slate-900 text-slate-100 p-3 rounded-xl overflow-x-auto font-mono max-h-56 leading-relaxed">
                    {JSON.stringify(selectedAnnouncement, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {selectedAnnouncement.status === 'DRAFT' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await handleSendExisting(selectedAnnouncement.id);
                      setSelectedAnnouncement(null);
                    }}
                    className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Announcement Now</span>
                  </button>
                )}
                {(selectedAnnouncement.status === 'DRAFT' || selectedAnnouncement.status === 'SCHEDULED') && (
                  <button
                    type="button"
                    onClick={async () => {
                      await handleCancelAnnouncement(selectedAnnouncement.id);
                      setSelectedAnnouncement(null);
                    }}
                    className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg text-xs font-bold transition cursor-pointer"
                  >
                    Cancel Announcement
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedAnnouncement(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition cursor-pointer ml-auto"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- EMAIL OUTBOX DETAIL MODAL --- */}
      {selectedEmail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full p-6 border border-slate-100 max-h-[90vh] overflow-y-auto space-y-4 my-8">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-base">Outbox Email Details</h3>
                  <p className="text-xs text-slate-400">Recipient, dispatch state, error log and delivery attempts</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEmail(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2">
                <div className="flex justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-500 font-medium">To Recipient:</span>
                  <span className="font-bold text-slate-900 font-mono">{selectedEmail.toEmail}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-500 font-medium">Subject:</span>
                  <span className="font-bold text-slate-900">{selectedEmail.subject}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-500 font-medium">Status:</span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${selectedEmail.status === 'SENT'
                        ? 'bg-emerald-100 text-emerald-800'
                        : selectedEmail.status === 'FAILED'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                  >
                    {selectedEmail.status}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-500 font-medium">Delivery Attempts:</span>
                  <span className="font-bold text-slate-800">{selectedEmail.attempts || 0}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-500 font-medium">Sent At:</span>
                  <span className="font-semibold text-slate-800">{formatDate(selectedEmail.sentAt)}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-500 font-medium">Created At:</span>
                  <span className="font-semibold text-slate-800">{formatDate(selectedEmail.createdAt)}</span>
                </div>
              </div>

              {selectedEmail.lastError && (
                <div className="p-3 bg-rose-50 rounded-xl border border-rose-200 space-y-1">
                  <span className="font-bold text-rose-700 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Last Error Details</span>
                  </span>
                  <p className="text-rose-600 text-xs font-mono break-words">{selectedEmail.lastError}</p>
                </div>
              )}

              {selectedEmail.body && (
                <div className="space-y-1">
                  <span className="font-bold text-slate-600 block">Email Body Content:</span>
                  <div className="p-3 bg-white border border-slate-200 rounded-xl text-slate-700 text-xs max-h-48 overflow-y-auto whitespace-pre-wrap font-mono">
                    {selectedEmail.body}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-3 border-t flex justify-end gap-2">
              {selectedEmail.status === 'FAILED' && (
                <button
                  type="button"
                  onClick={async () => {
                    await handleRetryEmail(selectedEmail.id);
                    setSelectedEmail(null);
                  }}
                  className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry Delivery Now</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedEmail(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition cursor-pointer"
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

