import {
  AlertTriangle,
  CheckCircle2,
  Heading2,
  ImagePlus,
  Info,
  Link2,
  List,
  ListOrdered,
  Save,
  Send,
  Table2,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import {
  normalizeSafeUrl,
  RUNBOOK_CATEGORIES,
  TAXZILLA_APP_MODULES,
} from './runbookConstants';

function slugifyTitle(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-+|-+$)/g, '')
    .slice(0, 120);
}

export default function RunbookEditorModal({
  isOpen,
  isEditingExisting,
  initialRunbook,
  permissions,
  isDark = false,
  isSaving,
  error,
  onClose,
  onSave,
}) {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [referenceId, setReferenceId] = useState('');
  const [category, setCategory] = useState('ORGANIZATION_MANAGEMENT');
  const [applicationModule, setApplicationModule] = useState('Organization & Admins');
  const [purpose, setPurpose] = useState('');
  const [whenToUse, setWhenToUse] = useState('');
  const [whoCanPerform, setWhoCanPerform] = useState('Authorized Super Admin / Owner');
  const [requiredPermissions, setRequiredPermissions] = useState('');
  const [prerequisites, setPrerequisites] = useState('');
  const [bodyMarkdown, setBodyMarkdown] = useState('');
  const [expectedResult, setExpectedResult] = useState('');
  const [importantWarnings, setImportantWarnings] = useState('');
  const [commonIssues, setCommonIssues] = useState('');
  const [resolutionSteps, setResolutionSteps] = useState('');
  const [relatedModules, setRelatedModules] = useState('');
  const [tags, setTags] = useState('');
  const [changeSummary, setChangeSummary] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [newScreenshotTitle, setNewScreenshotTitle] = useState('');
  const [newScreenshotUrl, setNewScreenshotUrl] = useState('');
  const [newScreenshotCaption, setNewScreenshotCaption] = useState('');
  const [attachmentNotice, setAttachmentNotice] = useState(null);

  const textareaRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    if (isEditingExisting && initialRunbook) {
      setTitle(initialRunbook.title || '');
      setSlug(initialRunbook.slug || '');
      setReferenceId(initialRunbook.referenceId || '');
      setCategory(initialRunbook.category || 'ORGANIZATION_MANAGEMENT');
      setApplicationModule(initialRunbook.applicationModule || '');
      setPurpose(initialRunbook.purpose || '');
      setWhenToUse(initialRunbook.whenToUse || '');
      setWhoCanPerform(initialRunbook.whoCanPerform || '');
      setRequiredPermissions(initialRunbook.requiredPermissions || '');
      setPrerequisites(initialRunbook.prerequisites || '');
      setBodyMarkdown(initialRunbook.bodyMarkdown || '');
      setExpectedResult(initialRunbook.expectedResult || '');
      setImportantWarnings(initialRunbook.importantWarnings || '');
      setCommonIssues(initialRunbook.commonIssues || '');
      setResolutionSteps(initialRunbook.resolutionSteps || '');
      setRelatedModules(initialRunbook.relatedModules || '');
      setTags(initialRunbook.tags || '');
      setChangeSummary('');
      try {
        const parsed = initialRunbook.attachmentsJson ? JSON.parse(initialRunbook.attachmentsJson) : [];
        setAttachments(Array.isArray(parsed) ? parsed : []);
      } catch {
        setAttachments([]);
      }
    } else {
      setTitle('');
      setSlug('');
      setReferenceId('');
      setCategory('ORGANIZATION_MANAGEMENT');
      setApplicationModule('Organization & Admins');
      setPurpose('');
      setWhenToUse('');
      setWhoCanPerform('Owner, Authorized Super Admin');
      setRequiredPermissions('org.view');
      setPrerequisites('');
      setBodyMarkdown(
        '## Procedure Summary\n\nDescribe the business goal clearly.\n\n### Step-by-Step Application Instructions\n\n1. Open **Super Admin Config** from the left sidebar.\n2. Navigate to the relevant screen.\n3. Enter the required business details and click **Save**.\n\n> **Note:** Confirm expected status updates in the table before closing.'
      );
      setExpectedResult('');
      setImportantWarnings('');
      setCommonIssues('');
      setResolutionSteps('');
      setRelatedModules('Organization & Admins (/super-admin/admins)');
      setTags('');
      setChangeSummary('Initial application operations procedure');
      setAttachments([]);
    }
    setAttachmentNotice(null);
  }, [isOpen, isEditingExisting, initialRunbook]);

  if (!isOpen) return null;

  const insertSnippet = (snippet) => {
    const el = textareaRef.current;
    if (!el) {
      setBodyMarkdown((prev) => `${prev}\n${snippet}`);
      return;
    }
    const start = el.selectionStart ?? bodyMarkdown.length;
    const end = el.selectionEnd ?? bodyMarkdown.length;
    const next = `${bodyMarkdown.slice(0, start)}${snippet}${bodyMarkdown.slice(end)}`;
    setBodyMarkdown(next);
  };

  const handleTitleChange = (val) => {
    setTitle(val);
    if (!isEditingExisting) {
      setSlug(slugifyTitle(val));
    }
  };

  const handleCategoryChange = (val) => {
    setCategory(val);
    const meta = RUNBOOK_CATEGORIES.find((c) => c.id === val);
    if (meta && !isEditingExisting) {
      setApplicationModule(meta.defaultModule);
    }
  };

  const handleAddScreenshot = () => {
    setAttachmentNotice(null);
    const safeUrl = normalizeSafeUrl(newScreenshotUrl);
    if (!safeUrl) {
      setAttachmentNotice('Provide a valid https://, http://, /assets/..., or image URL.');
      return;
    }
    setAttachments((prev) => [
      ...prev,
      {
        title: newScreenshotTitle.trim() || 'Application Screenshot',
        url: safeUrl,
        caption: newScreenshotCaption.trim(),
      },
    ]);
    setNewScreenshotTitle('');
    setNewScreenshotUrl('');
    setNewScreenshotCaption('');
  };

  const handleAddRelatedModuleLink = (mod) => {
    if (!mod) return;
    const formatted = `${mod.label} (${mod.route})`;
    setRelatedModules((prev) => {
      const existing = prev ? prev.split(',').map((s) => s.trim()).filter(Boolean) : [];
      if (existing.includes(formatted)) return prev;
      return [...existing, formatted].join(', ');
    });
  };

  const submitWithStatus = (targetStatus) => {
    const resolvedSlug = (slug || slugifyTitle(title) || `runbook-${Date.now()}`).trim().toLowerCase();
    onSave?.({
      slug: resolvedSlug,
      referenceId: referenceId.trim().toUpperCase() || undefined,
      title: title.trim(),
      category,
      applicationModule: applicationModule.trim(),
      purpose: purpose.trim(),
      whenToUse: whenToUse.trim(),
      whoCanPerform: whoCanPerform.trim(),
      requiredPermissions: requiredPermissions.trim(),
      prerequisites: prerequisites.trim(),
      bodyMarkdown,
      expectedResult: expectedResult.trim(),
      importantWarnings: importantWarnings.trim(),
      commonIssues: commonIssues.trim(),
      resolutionSteps: resolutionSteps.trim(),
      relatedModules: relatedModules.trim(),
      tags: tags.trim(),
      attachmentsJson: attachments.length > 0 ? JSON.stringify(attachments) : undefined,
      status: targetStatus,
      published: targetStatus === 'PUBLISHED',
      changeSummary: changeSummary.trim() || `${isEditingExisting ? 'Updated' : 'Created'} as ${targetStatus}`,
    });
  };

  const modalCardClass = isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900';
  const modalHeaderClass = isDark ? 'border-slate-800 bg-slate-950/70' : 'border-slate-100 bg-slate-50/70';
  const labelClass = `block text-xs font-bold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`;
  const inputClass = isDark
    ? 'w-full text-xs rounded-xl border border-slate-700 px-3 py-2 bg-slate-950 focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-purple-500/30 text-slate-100 placeholder-slate-500'
    : 'w-full text-xs rounded-xl border border-slate-200 px-3 py-2 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-500/20 text-slate-900';
  const disabledInputClass = `${inputClass} disabled:opacity-60`;
  const snippetBtnClass = isDark
    ? 'inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer'
    : 'inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer';

  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center backdrop-blur-xs p-4 overflow-y-auto ${isDark ? 'bg-slate-950/70' : 'bg-slate-900/45'}`}>
      <div className={`rounded-2xl border shadow-xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden ${modalCardClass}`}>
        {/* Modal Header */}
        <div className={`px-6 py-4 border-b flex items-center justify-between ${modalHeaderClass}`}>
          <div>
            <h2 className={`text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {isEditingExisting ? 'Edit Application Runbook' : 'Create Application Runbook'}
            </h2>
            <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Document plain-language Taxzilla business workflows, screens, buttons, and operational checks.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-lg cursor-pointer ${isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-400 hover:text-slate-600'}`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitWithStatus('DRAFT');
          }}
          className="p-6 space-y-5 overflow-y-auto flex-1"
        >
          {error && (
            <div
              className={`p-3 rounded-xl border text-xs font-semibold ${
                isDark ? 'bg-rose-950/60 border-rose-500/40 text-rose-200' : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              {error}
            </div>
          )}

          {/* Basic Identification */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className={labelClass}>Runbook Title *</label>
              <input
                type="text"
                required
                placeholder="e.g. Onboard a New Customer Organization"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Reference ID (Auto if blank)</label>
              <input
                type="text"
                disabled={isEditingExisting}
                placeholder="e.g. RB-ORG-004"
                value={referenceId}
                onChange={(e) => setReferenceId(e.target.value)}
                className={`${disabledInputClass} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>Application Category *</label>
              <select
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className={inputClass}
              >
                {RUNBOOK_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClass}>Application Module</label>
              <input
                type="text"
                placeholder="e.g. Organization & Admins"
                value={applicationModule}
                onChange={(e) => setApplicationModule(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>URL Identifier (Slug)</label>
              <input
                type="text"
                required
                disabled={isEditingExisting}
                placeholder="e.g. onboard-new-organization"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className={`${disabledInputClass} font-mono`}
              />
            </div>
          </div>

          {/* Operational Context Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Purpose *</label>
              <textarea
                rows={2}
                required
                placeholder="Why this application procedure exists..."
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>When to Use This Procedure</label>
              <textarea
                rows={2}
                placeholder="Business triggers or situations when operators follow this SOP..."
                value={whenToUse}
                onChange={(e) => setWhenToUse(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Who Can Perform This Operation</label>
              <input
                type="text"
                placeholder="e.g. Owner, Authorized Super Admin"
                value={whoCanPerform}
                onChange={(e) => setWhoCanPerform(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Required Permissions</label>
              <input
                type="text"
                placeholder="e.g. org.view, support.manage"
                value={requiredPermissions}
                onChange={(e) => setRequiredPermissions(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Prerequisites</label>
            <input
              type="text"
              placeholder="Account state, customer confirmation, or documents required before starting..."
              value={prerequisites}
              onChange={(e) => setPrerequisites(e.target.value)}
              className={inputClass}
            />
          </div>

          {/* Application-Focused Editor with Formatting Helpers (NO code/terminal/SQL tools) */}
          <div className="space-y-1.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className={`text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                Step-by-Step Application Instructions *
              </label>
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => insertSnippet('\n## Section Heading\n')}
                  className={snippetBtnClass}
                  title="Insert heading"
                >
                  <Heading2 className="w-3 h-3" /> Heading
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet('\n1. First step\n2. Second step\n')}
                  className={snippetBtnClass}
                  title="Insert numbered steps"
                >
                  <ListOrdered className="w-3 h-3" /> Steps
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet('\n- Key point\n- Key point\n')}
                  className={snippetBtnClass}
                  title="Insert bullet list"
                >
                  <List className="w-3 h-3" /> Bullets
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertSnippet('\n| Screen / Step | Field / Action | Expected State |\n| :--- | :--- | :--- |\n| Step 1 | Enter details | Saved cleanly |\n')
                  }
                  className={snippetBtnClass}
                  title="Insert table"
                >
                  <Table2 className="w-3 h-3" /> Table
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet('\n> **Warning:** Verify tenant scope before confirming this action.\n')}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    isDark
                      ? 'bg-amber-950/60 hover:bg-amber-900/60 text-amber-300 border-amber-500/40'
                      : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                  }`}
                  title="Insert warning callout"
                >
                  <AlertTriangle className="w-3 h-3" /> Warning
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet('\n> **Note:** Remind the customer to refresh their workspace.\n')}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    isDark
                      ? 'bg-[#753C8D]/25 hover:bg-[#753C8D]/40 text-purple-200 border-[#753C8D]/50'
                      : 'bg-purple-50 hover:bg-purple-100 text-[#753C8D] border-purple-200'
                  }`}
                  title="Insert information note"
                >
                  <Info className="w-3 h-3" /> Note
                </button>
              </div>
            </div>
            <textarea
              ref={textareaRef}
              required
              rows={8}
              value={bodyMarkdown}
              onChange={(e) => setBodyMarkdown(e.target.value)}
              className={`${inputClass} p-3 leading-relaxed`}
            />
          </div>

          {/* Outcome, Warnings, Issues & Resolution */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Expected Result</label>
              <textarea
                rows={2}
                placeholder="What confirms the procedure succeeded inside Taxzilla..."
                value={expectedResult}
                onChange={(e) => setExpectedResult(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Important Warnings</label>
              <textarea
                rows={2}
                placeholder="Precautions or business rules operators must follow..."
                value={importantWarnings}
                onChange={(e) => setImportantWarnings(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Common Application-Related Issues</label>
              <textarea
                rows={2}
                placeholder="Common user questions or screen states..."
                value={commonIssues}
                onChange={(e) => setCommonIssues(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Resolution Instructions</label>
              <textarea
                rows={2}
                placeholder="How to resolve those application issues..."
                value={resolutionSteps}
                onChange={(e) => setResolutionSteps(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          {/* Screenshots / Images Attachment Builder */}
          <div
            className={`p-3.5 rounded-xl border space-y-2.5 ${
              isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className={`flex items-center gap-1.5 text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              <ImagePlus className={`w-3.5 h-3.5 ${isDark ? 'text-purple-400' : 'text-[#753C8D]'}`} />
              <span>Screenshots &amp; Visual Images (Optional)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                placeholder="Screenshot title"
                value={newScreenshotTitle}
                onChange={(e) => setNewScreenshotTitle(e.target.value)}
                className={`text-xs rounded-lg border px-2.5 py-1.5 ${
                  isDark ? 'border-slate-700 bg-slate-900 text-slate-100 placeholder-slate-500' : 'border-slate-200 bg-white text-slate-900'
                }`}
              />
              <input
                type="text"
                placeholder="Image URL (https://... or /assets/...)"
                value={newScreenshotUrl}
                onChange={(e) => setNewScreenshotUrl(e.target.value)}
                className={`text-xs rounded-lg border px-2.5 py-1.5 ${
                  isDark ? 'border-slate-700 bg-slate-900 text-slate-100 placeholder-slate-500' : 'border-slate-200 bg-white text-slate-900'
                }`}
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Short caption"
                  value={newScreenshotCaption}
                  onChange={(e) => setNewScreenshotCaption(e.target.value)}
                  className={`flex-1 text-xs rounded-lg border px-2.5 py-1.5 ${
                    isDark ? 'border-slate-700 bg-slate-900 text-slate-100 placeholder-slate-500' : 'border-slate-200 bg-white text-slate-900'
                  }`}
                />
                <button
                  type="button"
                  onClick={handleAddScreenshot}
                  className="px-3 py-1.5 rounded-lg bg-[#753C8D] text-white text-xs font-bold cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
            {attachmentNotice && <p className={`text-[11px] ${isDark ? 'text-rose-400' : 'text-rose-600'}`}>{attachmentNotice}</p>}
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {attachments.map((att, idx) => (
                  <span
                    key={idx}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium ${
                      isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    <span>{att.title}</span>
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-rose-500 hover:text-rose-700 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Related Application Links, Tags & Change Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className={`block text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                Related Application Modules (Label (/route), comma separated)
              </label>
              <input
                type="text"
                placeholder="Organization & Admins (/super-admin/admins)"
                value={relatedModules}
                onChange={(e) => setRelatedModules(e.target.value)}
                className={inputClass}
              />
              <div className="flex items-center gap-1.5 flex-wrap">
                <Link2 className={`w-3 h-3 ${isDark ? 'text-slate-500' : 'text-slate-400'}`} />
                {TAXZILLA_APP_MODULES.slice(0, 6).map((mod) => (
                  <button
                    key={mod.route}
                    type="button"
                    onClick={() => handleAddRelatedModuleLink(mod)}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                      isDark
                        ? 'bg-slate-800 hover:bg-[#753C8D]/30 text-slate-300 hover:text-purple-200'
                        : 'bg-slate-100 hover:bg-purple-50 text-slate-600 hover:text-[#753C8D]'
                    }`}
                  >
                    + {mod.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className={labelClass}>Search Tags (comma separated)</label>
                <input
                  type="text"
                  placeholder="organization,onboarding,permissions"
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Version Change Summary</label>
                <input
                  type="text"
                  placeholder="Describe what was added or updated in this version..."
                  value={changeSummary}
                  onChange={(e) => setChangeSummary(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          {/* Lifecycle Action Footer */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 pt-4 border-t ${
              isDark ? 'border-slate-800' : 'border-slate-100'
            }`}
          >
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-2 rounded-xl border font-semibold text-xs transition cursor-pointer ${
                isDark
                  ? 'border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Cancel
            </button>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="submit"
                disabled={isSaving}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-xl border font-bold text-xs transition cursor-pointer disabled:opacity-50 ${
                  isDark
                    ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
                    : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Draft</span>
              </button>

              <button
                type="button"
                disabled={isSaving}
                onClick={() => submitWithStatus('IN_REVIEW')}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs transition cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Submit for Review</span>
              </button>

              {permissions?.canApproveAndPublish && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => submitWithStatus('PUBLISHED')}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white font-bold text-xs shadow-xs transition cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isEditingExisting ? 'Publish Update' : 'Publish Runbook'}</span>
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
