import { Camera, Download, Eye, FileText, Loader2, Paperclip, RotateCcw, X } from 'lucide-react';
import React, { useEffect } from 'react';
import api from '../../../services/api';

/**
 * Attachments of an expense (receipt images and PDF documents), stored on the server per firm.
 *
 * The expense form keeps a draft per tab: files picked but not uploaded yet (`pending`) and saved attachments marked
 * for removal (`removedIds`). Nothing changes on the server until the expense is saved; then
 * commitExpenseAttachments() deletes the removed ones and uploads the pending ones. Saved attachments are never
 * touched by editing the expense itself.
 */

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // same limit as the server
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const DOC_TYPES = ['application/pdf'];
const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export const emptyAttachmentDraft = () => ({ saved: [], loadedFor: null, loading: false, error: null, pending: [], removedIds: [] });

export function isSavedExpenseId(id) {
  return UUID_RE.test(String(id || ''));
}

/** Why a file cannot be attached, or null. */
export function validateAttachmentFile(file) {
  if (!file) return 'No file selected';
  const type = String(file.type || '').toLowerCase();
  const ext = String(file.name || '').split('.').pop().toLowerCase();
  const okType = [...IMAGE_TYPES, ...DOC_TYPES].includes(type) || ['png', 'jpg', 'jpeg', 'webp', 'pdf'].includes(ext);
  if (!okType) return `${file.name}: only PNG, JPG, WEBP images and PDF documents can be attached`;
  if (file.size > MAX_ATTACHMENT_BYTES) return `${file.name}: larger than 5 MB`;
  if (file.size === 0) return `${file.name}: the file is empty`;
  return null;
}

/**
 * Applies a tab's attachment draft to a saved expense: deletes the attachments marked for removal, uploads the
 * pending files. Returns the files / attachments that failed (the expense itself is already saved).
 */
export async function commitExpenseAttachments(expenseId, draft) {
  const failed = [];
  if (!isSavedExpenseId(expenseId) || !draft) return { failed };
  for (const id of draft.removedIds || []) {
    try {
      await api.expenses.attachments.delete(expenseId, id);
    } catch (err) {
      const name = (draft.saved || []).find((a) => a.id === id)?.fileName || 'attachment';
      failed.push(`${name} (not removed: ${err?.message || 'error'})`);
    }
  }
  for (const file of draft.pending || []) {
    try {
      await api.expenses.attachments.upload(expenseId, file);
    } catch (err) {
      failed.push(`${file.name} (not uploaded: ${err?.message || 'error'})`);
    }
  }
  return { failed };
}

async function openBlob(expenseId, attachment, { inline }) {
  const blob = await api.expenses.attachments.download(expenseId, attachment.id, { inline });
  const url = URL.createObjectURL(blob instanceof Blob ? blob : new Blob([blob], { type: attachment.contentType }));
  if (inline) {
    const win = window.open(url, '_blank', 'noopener');
    if (!win) window.location.assign(url);
  } else {
    const a = document.createElement('a');
    a.href = url;
    a.download = attachment.fileName || 'attachment';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

const formatSize = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export default function ExpenseAttachmentsPanel({ expenseId, draft, onChange }) {
  const d = draft || emptyAttachmentDraft();
  const saved = isSavedExpenseId(expenseId);

  // Load the saved attachments of an expense being edited.
  useEffect(() => {
    if (!saved || d.loadedFor === expenseId || d.loading) return;
    let cancelled = false;
    onChange((prev) => ({ ...prev, loading: true, error: null }));
    api.expenses.attachments.list(expenseId)
      .then((list) => {
        if (!cancelled) onChange((prev) => ({ ...prev, saved: Array.isArray(list) ? list : [], loadedFor: expenseId, loading: false }));
      })
      .catch((err) => {
        if (!cancelled) onChange((prev) => ({ ...prev, loading: false, loadedFor: expenseId, error: `Could not load attachments: ${err?.message || 'error'}` }));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expenseId, saved]);

  const addFiles = (fileList) => {
    const files = Array.from(fileList || []);
    const errors = files.map(validateAttachmentFile).filter(Boolean);
    const ok = files.filter((f) => !validateAttachmentFile(f));
    onChange((prev) => ({ ...prev, pending: [...(prev.pending || []), ...ok], error: errors.length ? errors.join('; ') : null }));
  };

  const act = (attachment, inline) => openBlob(expenseId, attachment, { inline })
    .catch((err) => onChange((prev) => ({ ...prev, error: `Could not open ${attachment.fileName}: ${err?.message || 'error'}` })));

  const toggleRemoved = (id) => onChange((prev) => {
    const removed = new Set(prev.removedIds || []);
    if (removed.has(id)) removed.delete(id);
    else removed.add(id);
    return { ...prev, removedIds: [...removed] };
  });

  return (
    <div className="space-y-2" data-testid="expense-attachments">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded text-xs text-slate-600 hover:bg-slate-50 transition cursor-pointer">
          <Camera className="w-3.5 h-3.5 text-slate-400" />
          <span>+ ADD RECEIPT IMAGE</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" multiple className="hidden"
            onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
        </label>
        <label className="flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded text-xs text-slate-600 hover:bg-slate-50 transition cursor-pointer">
          <Paperclip className="w-3.5 h-3.5 text-slate-400" />
          <span>+ ADD DOCUMENT (PDF)</span>
          <input type="file" accept="application/pdf,.pdf" multiple className="hidden"
            onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
        </label>
        <span className="text-[10px] text-slate-400">PNG, JPG, WEBP or PDF · max 5 MB each</span>
      </div>

      {d.loading && (
        <div className="flex items-center gap-1.5 text-[11px] text-slate-500" role="status">
          <Loader2 className="w-3 h-3 animate-spin" /> Loading attachments…
        </div>
      )}
      {d.error && <div className="text-[11px] text-rose-600" role="alert">{d.error}</div>}

      {(d.saved.length > 0 || d.pending.length > 0) && (
        <ul className="flex flex-col gap-1.5 text-[11px]">
          {d.saved.map((a) => {
            const removed = (d.removedIds || []).includes(a.id);
            return (
              <li key={a.id} data-testid="expense-attachment-saved"
                className={`flex items-center gap-2 px-2.5 py-1 rounded-md border ${removed ? 'bg-rose-50 border-rose-200 text-rose-400 line-through' : 'bg-slate-50 border-slate-200 text-slate-700'}`}>
                <FileText className="w-3 h-3 shrink-0" />
                <span className="font-medium truncate max-w-[220px]" title={a.fileName}>{a.fileName}</span>
                <span className="text-slate-400 no-underline">{formatSize(a.sizeBytes)}</span>
                {!removed && (
                  <>
                    <button type="button" title="View" aria-label={`View ${a.fileName}`} onClick={() => act(a, true)} className="ml-auto text-slate-500 hover:text-[#753c8d] cursor-pointer"><Eye className="w-3.5 h-3.5" /></button>
                    <button type="button" title="Download" aria-label={`Download ${a.fileName}`} onClick={() => act(a, false)} className="text-slate-500 hover:text-[#753c8d] cursor-pointer"><Download className="w-3.5 h-3.5" /></button>
                  </>
                )}
                <button type="button" title={removed ? 'Keep this attachment' : 'Remove when the expense is saved'}
                  aria-label={removed ? `Keep ${a.fileName}` : `Remove ${a.fileName}`}
                  onClick={() => toggleRemoved(a.id)}
                  className={`${removed ? 'ml-auto' : ''} text-slate-400 hover:text-rose-600 cursor-pointer no-underline`}>
                  {removed ? <RotateCcw className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                </button>
              </li>
            );
          })}
          {d.pending.map((f, i) => (
            <li key={`${f.name}-${i}`} data-testid="expense-attachment-pending" className="flex items-center gap-2 px-2.5 py-1 rounded-md border bg-blue-50 border-blue-200 text-blue-700">
              <Paperclip className="w-3 h-3 shrink-0" />
              <span className="font-medium truncate max-w-[220px]" title={f.name}>{f.name}</span>
              <span className="text-blue-400">{formatSize(f.size)} · uploads on save</span>
              <button type="button" aria-label={`Do not attach ${f.name}`}
                onClick={() => onChange((prev) => ({ ...prev, pending: prev.pending.filter((_, idx) => idx !== i) }))}
                className="ml-auto text-blue-400 hover:text-rose-600 cursor-pointer"><X className="w-3.5 h-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
