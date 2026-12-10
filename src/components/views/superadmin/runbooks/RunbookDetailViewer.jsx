import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  History,
  Info,
  Printer,
  Send,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import React from 'react';
import ReactMarkdown from 'react-markdown';
import { Link } from 'react-router-dom';
import {
  getCategoryLabel,
  getEffectiveStatus,
  getStatusMeta,
  normalizeSafeUrl,
  parseAttachments,
  parseRelatedModules,
} from './runbookConstants';

function splitMarkdownWithTables(markdownText) {
  const clean = String(markdownText || '').replace(/<[^>]*>?/gm, '');
  const lines = clean.split('\n');
  const blocks = [];
  let textBuffer = [];
  let i = 0;

  const flushText = () => {
    const joined = textBuffer.join('\n').trim();
    if (joined) blocks.push({ type: 'markdown', content: joined });
    textBuffer = [];
  };

  while (i < lines.length) {
    const line = lines[i];
    const next = lines[i + 1];
    const isTableHeader = line.trim().startsWith('|') && next && /^\|[\s:-]+\|/.test(next.trim());

    if (isTableHeader) {
      flushText();
      const headers = line
        .trim()
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim());
      i += 2; // Skip header & separator
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const cols = lines[i]
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
        rows.push(cols);
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
    } else {
      textBuffer.push(line);
      i++;
    }
  }
  flushText();
  return blocks;
}

function buildMarkdownComponents(isDark) {
  return {
    h1: ({ node: _node, ...props }) => (
      <h2
        className={`text-base sm:text-lg font-black mt-4 mb-2 pb-1 border-b ${
          isDark ? 'text-white border-slate-800' : 'text-slate-900 border-slate-200'
        }`}
        {...props}
      />
    ),
    h2: ({ node: _node, ...props }) => (
      <h3 className={`text-sm sm:text-base font-bold mt-4 mb-1.5 ${isDark ? 'text-white' : 'text-slate-900'}`} {...props} />
    ),
    h3: ({ node: _node, ...props }) => (
      <h4 className={`text-xs sm:text-sm font-bold mt-3 mb-1 ${isDark ? 'text-purple-300' : 'text-[#753C8D]'}`} {...props} />
    ),
    h4: ({ node: _node, ...props }) => (
      <h5 className={`text-xs font-bold mt-2 mb-1 ${isDark ? 'text-slate-200' : 'text-slate-800'}`} {...props} />
    ),
    ul: ({ node: _node, ...props }) => (
      <ul className={`list-disc pl-5 space-y-1.5 my-2 ${isDark ? 'text-slate-300' : 'text-slate-700'}`} {...props} />
    ),
    ol: ({ node: _node, ...props }) => (
      <ol className={`list-decimal pl-5 space-y-1.5 my-2 ${isDark ? 'text-slate-300' : 'text-slate-700'}`} {...props} />
    ),
    li: ({ node: _node, ...props }) => <li className="leading-relaxed" {...props} />,
    p: ({ node: _node, ...props }) => <p className={`leading-relaxed my-2 ${isDark ? 'text-slate-300' : 'text-slate-700'}`} {...props} />,
    code: ({ node: _node, children, ...props }) => (
      <span
        className={`font-semibold px-1.5 py-0.5 rounded text-[11px] ${
          isDark ? 'text-purple-200 bg-[#753C8D]/25' : 'text-[#753C8D] bg-purple-50'
        }`}
        {...props}
      >
        {children}
      </span>
    ),
    blockquote: ({ node: _node, children, ...props }) => {
      const raw = String(children || '');
      const isWarn = /warning|caution|important/i.test(raw);
      return (
        <blockquote
          className={`border-l-4 pl-4 py-2 pr-3 my-3 rounded-r-xl text-xs leading-relaxed ${
            isWarn
              ? isDark
                ? 'border-amber-500 bg-amber-950/40 text-amber-200'
                : 'border-amber-500 bg-amber-50/70 text-amber-900'
              : isDark
                ? 'border-purple-400 bg-[#753C8D]/15 text-slate-200'
                : 'border-[#753C8D] bg-purple-50/50 text-slate-700'
          }`}
          {...props}
        >
          {children}
        </blockquote>
      );
    },
    img: ({ node: _node, src, alt, ...props }) => {
      const safeSrc = normalizeSafeUrl(src);
      if (!safeSrc) return null;
      return (
        <figure
          className={`my-3 border rounded-xl overflow-hidden p-2 ${
            isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <img src={safeSrc} alt={alt || 'Application screenshot'} className="max-w-full rounded-lg mx-auto" {...props} />
          {alt && (
            <figcaption className={`text-[11px] text-center mt-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {alt}
            </figcaption>
          )}
        </figure>
      );
    },
  };
}

export default function RunbookDetailViewer({
  runbook,
  permissions,
  isDark = false,
  onEdit,
  onDuplicate,
  onOpenVersions,
  onPrint,
  onExportPdf,
  onChangeStatus,
  busyAction,
}) {
  if (!runbook) {
    return (
      <div
        className={`rounded-2xl border p-12 text-center text-xs ${
          isDark
            ? 'bg-slate-900 border-slate-800 text-slate-500'
            : 'bg-white border-slate-200 text-slate-400'
        }`}
      >
        Select an operational runbook from the directory or dashboard to inspect its procedure details.
      </div>
    );
  }

  const effectiveStatus = getEffectiveStatus(runbook);
  const statusMeta = getStatusMeta(effectiveStatus, isDark);
  const canEdit = permissions?.canEditRunbook?.(runbook);
  const canArchive = permissions?.canArchiveRunbook?.(runbook);
  const canPublish = Boolean(permissions?.canApproveAndPublish);
  const relatedLinks = parseRelatedModules(runbook.relatedModules);
  const attachments = parseAttachments(runbook.attachmentsJson);
  const blocks = splitMarkdownWithTables(runbook.bodyMarkdown);
  const isArchived = effectiveStatus === 'ARCHIVED';
  const markdownComponents = buildMarkdownComponents(isDark);
  const toolbarBtnClass = isDark
    ? 'flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-800 text-slate-200 text-xs font-bold transition cursor-pointer'
    : 'flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer';

  return (
    <div
      className={`rounded-2xl border p-5 sm:p-7 space-y-6 ${
        isDark ? 'bg-slate-900 border-slate-800 shadow-none' : 'bg-white border-slate-200 shadow-xs'
      }`}
    >
      {/* Header Metadata & Action Controls */}
      <div
        className={`flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-5 border-b ${
          isDark ? 'border-slate-800' : 'border-slate-100'
        }`}
      >
        <div className="space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`font-mono text-[11px] font-black px-2.5 py-0.5 rounded-md border ${
                isDark
                  ? 'text-purple-300 bg-[#753C8D]/20 border-[#753C8D]/40'
                  : 'text-[#753C8D] bg-purple-50 border-purple-200'
              }`}
            >
              {runbook.referenceId || 'RB-OPS'}
            </span>
            <span
              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md ${
                isDark ? 'text-slate-200 bg-slate-800' : 'text-slate-700 bg-slate-100'
              }`}
            >
              {getCategoryLabel(runbook.category)}
            </span>
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusMeta.badgeClass}`}>
              {statusMeta.label}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                isDark
                  ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                  : 'bg-indigo-50 text-indigo-700 border-indigo-100'
              }`}
            >
              v{runbook.versionNumber || 1}
            </span>
            {runbook.scopeType === 'SUPER_ADMIN' && (
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                  isDark ? 'bg-sky-500/15 text-sky-300 border-sky-500/30' : 'bg-sky-50 text-sky-700 border-sky-200'
                }`}
              >
                My Super Admin Scope
              </span>
            )}
          </div>

          <h2 className={`text-xl font-black leading-snug ${isDark ? 'text-white' : 'text-slate-900'}`}>{runbook.title}</h2>

          <div className={`grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-1 text-[11px] pt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            <div>
              <strong className={isDark ? 'text-slate-200' : 'text-slate-700'}>Author:</strong> {runbook.authorName || 'Platform Operations'}
              {runbook.authorRole ? ` (${runbook.authorRole})` : ''}
            </div>
            <div>
              <strong className={isDark ? 'text-slate-200' : 'text-slate-700'}>Created:</strong>{' '}
              {runbook.createdAt ? new Date(runbook.createdAt).toLocaleDateString() : '—'}
            </div>
            <div>
              <strong className={isDark ? 'text-slate-200' : 'text-slate-700'}>Last Updated:</strong>{' '}
              {runbook.updatedAt ? new Date(runbook.updatedAt).toLocaleString() : '—'}
            </div>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => onPrint?.(runbook)}
            className={toolbarBtnClass}
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>

          <button
            type="button"
            onClick={() => onExportPdf?.(runbook)}
            className={toolbarBtnClass}
          >
            <Download className={`w-3.5 h-3.5 ${isDark ? 'text-purple-300' : 'text-[#753C8D]'}`} />
            <span>Export PDF</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenVersions?.(runbook)}
            className={toolbarBtnClass}
          >
            <History className={`w-3.5 h-3.5 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
            <span>Version History</span>
          </button>

          {permissions?.canCreate && (
            <button
              type="button"
              disabled={busyAction}
              onClick={() => onDuplicate?.(runbook)}
              className={`${toolbarBtnClass} disabled:opacity-50`}
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Duplicate</span>
            </button>
          )}

          {canEdit && (
            <button
              type="button"
              onClick={() => onEdit?.(runbook)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                isDark
                  ? 'border-[#753C8D]/50 bg-[#753C8D]/25 hover:bg-[#753C8D]/40 text-purple-200'
                  : 'border-purple-200 bg-purple-50 hover:bg-purple-100 text-[#753C8D]'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
          )}

          {canEdit && effectiveStatus === 'DRAFT' && !canPublish && (
            <button
              type="button"
              disabled={busyAction}
              onClick={() => onChangeStatus?.(runbook, 'IN_REVIEW')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Submit for Review</span>
            </button>
          )}

          {canPublish && effectiveStatus !== 'PUBLISHED' && !isArchived && (
            <button
              type="button"
              disabled={busyAction}
              onClick={() => onChangeStatus?.(runbook, 'PUBLISHED')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#85C041] hover:bg-[#71a833] text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Approve &amp; Publish</span>
            </button>
          )}

          {canArchive && (
            isArchived ? (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => onChangeStatus?.(runbook, 'DRAFT')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                  isDark
                    ? 'border-emerald-500/40 bg-emerald-950/50 hover:bg-emerald-950/80 text-emerald-300'
                    : 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                }`}
              >
                <ArchiveRestore className="w-3.5 h-3.5" />
                <span>Restore</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => onChangeStatus?.(runbook, 'ARCHIVED')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                  isDark
                    ? 'border-rose-500/40 bg-rose-950/50 hover:bg-rose-950/80 text-rose-300'
                    : 'border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700'
                }`}
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Archive</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* 18-Point Structured Business Context Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          className={`p-4 rounded-xl border space-y-1.5 ${
            isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200/80'
          }`}
        >
          <div className={`text-[11px] font-black uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Purpose
          </div>
          <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
            {runbook.purpose || 'Operational workflow documentation.'}
          </p>
        </div>

        <div
          className={`p-4 rounded-xl border space-y-1.5 ${
            isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200/80'
          }`}
        >
          <div className={`text-[11px] font-black uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            When to Use This Procedure
          </div>
          <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
            {runbook.whenToUse || 'Use during standard business operations.'}
          </p>
        </div>

        <div
          className={`p-4 rounded-xl border space-y-2 md:col-span-2 ${
            isDark ? 'bg-[#753C8D]/10 border-[#753C8D]/30' : 'bg-purple-50/40 border-purple-100'
          }`}
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <div className={`text-[11px] font-black uppercase tracking-wider mb-0.5 ${isDark ? 'text-purple-300' : 'text-[#753C8D]'}`}>
                Who Can Perform
              </div>
              <p className={isDark ? 'text-slate-200' : 'text-slate-700'}>{runbook.whoCanPerform || 'Authorized Owner / Super Admin'}</p>
            </div>
            <div>
              <div className={`text-[11px] font-black uppercase tracking-wider mb-0.5 ${isDark ? 'text-purple-300' : 'text-[#753C8D]'}`}>
                Required Permissions
              </div>
              <p className={isDark ? 'text-slate-200' : 'text-slate-700'}>{runbook.requiredPermissions || 'Authorized platform role permissions'}</p>
            </div>
            <div>
              <div className={`text-[11px] font-black uppercase tracking-wider mb-0.5 ${isDark ? 'text-purple-300' : 'text-[#753C8D]'}`}>
                Application Module
              </div>
              <p className={`font-semibold ${isDark ? 'text-slate-100' : 'text-slate-700'}`}>
                {runbook.applicationModule || getCategoryLabel(runbook.category)}
              </p>
            </div>
          </div>
          {runbook.prerequisites && (
            <div className={`pt-2 border-t text-xs ${isDark ? 'border-[#753C8D]/30' : 'border-purple-100'}`}>
              <div className={`text-[11px] font-black uppercase tracking-wider mb-0.5 ${isDark ? 'text-purple-300' : 'text-[#753C8D]'}`}>
                Prerequisites
              </div>
              <p className={`leading-relaxed ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>{runbook.prerequisites}</p>
            </div>
          )}
        </div>
      </div>

      {/* Step-by-Step Application Instructions */}
      <div className="space-y-3">
        <div
          className={`text-xs font-black uppercase tracking-wider border-b pb-1.5 ${
            isDark ? 'text-slate-400 border-slate-800' : 'text-slate-500 border-slate-100'
          }`}
        >
          Step-by-Step Application Instructions
        </div>

        <article className={`text-xs sm:text-sm space-y-3 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
          {blocks.map((block, idx) =>
            block.type === 'table' ? (
              <div
                key={idx}
                className={`overflow-x-auto my-3 rounded-xl border ${isDark ? 'border-slate-800' : 'border-slate-200'}`}
              >
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className={`border-b ${isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                      {block.headers.map((h, hi) => (
                        <th key={hi} className={`py-2.5 px-3 font-bold ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-100'}`}>
                    {block.rows.map((row, ri) => (
                      <tr key={ri} className={isDark ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50/70'}>
                        {row.map((cell, ci) => (
                          <td key={ci} className={`py-2.5 px-3 align-top ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <ReactMarkdown key={idx} components={markdownComponents}>
                {block.content}
              </ReactMarkdown>
            )
          )}
        </article>
      </div>

      {/* Screenshots & Visual Attachments */}
      {attachments.length > 0 && (
        <div className="space-y-2.5">
          <div className={`text-xs font-black uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Application Screenshots &amp; Visual Guides
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {attachments.map((att, idx) => (
              <div
                key={idx}
                className={`rounded-xl border p-3 space-y-2 ${
                  isDark ? 'border-slate-800 bg-slate-950/70' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className={`text-xs font-bold ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>{att.title}</div>
                <img
                  src={att.url}
                  alt={att.title}
                  className={`rounded-lg border max-h-60 w-full object-contain ${
                    isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
                  }`}
                />
                {att.caption && <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{att.caption}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Expected Result & Important Warnings */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          className={`p-4 rounded-xl border space-y-1.5 ${
            isDark ? 'bg-emerald-950/40 border-emerald-500/30' : 'bg-emerald-50/60 border-emerald-200'
          }`}
        >
          <div
            className={`flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider ${
              isDark ? 'text-emerald-300' : 'text-emerald-800'
            }`}
          >
            <Info className="w-3.5 h-3.5" />
            <span>Expected Result</span>
          </div>
          <p className={`text-xs leading-relaxed ${isDark ? 'text-emerald-100' : 'text-emerald-950'}`}>
            {runbook.expectedResult || 'Procedure completes cleanly inside Taxzilla with verified audit records.'}
          </p>
        </div>

        <div
          className={`p-4 rounded-xl border space-y-1.5 ${
            isDark ? 'bg-amber-950/40 border-amber-500/30' : 'bg-amber-50/70 border-amber-200'
          }`}
        >
          <div
            className={`flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider ${
              isDark ? 'text-amber-300' : 'text-amber-800'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Important Warnings</span>
          </div>
          <p className={`text-xs leading-relaxed ${isDark ? 'text-amber-100' : 'text-amber-950'}`}>
            {runbook.importantWarnings || 'Confirm organization scope and permissions before applying operational changes.'}
          </p>
        </div>
      </div>

      {/* Common Application Issues & Resolution */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          className={`p-4 rounded-xl border space-y-1.5 ${
            isDark ? 'bg-rose-950/40 border-rose-500/30' : 'bg-rose-50/50 border-rose-200/80'
          }`}
        >
          <div
            className={`flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider ${
              isDark ? 'text-rose-300' : 'text-rose-800'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Common Application-Related Issues</span>
          </div>
          <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
            {runbook.commonIssues || 'No recurring operational issues documented for this procedure.'}
          </p>
        </div>

        <div
          className={`p-4 rounded-xl border space-y-1.5 ${
            isDark ? 'bg-sky-950/40 border-sky-500/30' : 'bg-sky-50/60 border-sky-200/80'
          }`}
        >
          <div
            className={`flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider ${
              isDark ? 'text-sky-300' : 'text-sky-800'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Resolution Instructions</span>
          </div>
          <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
            {runbook.resolutionSteps || 'Verify account status, active subscription validity, and permission assignments.'}
          </p>
        </div>
      </div>

      {/* Related Application Modules & Tags */}
      <div
        className={`pt-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          isDark ? 'border-slate-800' : 'border-slate-100'
        }`}
      >
        <div className="space-y-1">
          <div className={`text-[11px] font-black uppercase tracking-wider ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
            Related Application Modules
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {relatedLinks.length > 0 ? (
              relatedLinks.map((mod, idx) =>
                mod.route ? (
                  <Link
                    key={idx}
                    to={mod.route}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                      isDark
                        ? 'bg-[#753C8D]/20 hover:bg-[#753C8D]/30 text-purple-200 border-[#753C8D]/40'
                        : 'bg-purple-50 hover:bg-purple-100 text-[#753C8D] border-purple-200/70'
                    }`}
                  >
                    <span>{mod.label}</span>
                    <ExternalLink className="w-3 h-3 opacity-70" />
                  </Link>
                ) : (
                  <span
                    key={idx}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                      isDark ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {mod.label}
                  </span>
                )
              )
            ) : (
              <span className={`text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>Super Admin Operations Center</span>
            )}
          </div>
        </div>

        {runbook.tags && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {String(runbook.tags)
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
              .map((tag) => (
                <span
                  key={tag}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                    isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  #{tag}
                </span>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
