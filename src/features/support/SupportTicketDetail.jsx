import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, ArrowUpCircle, Check, CheckCheck, Clock, Download, Lock, Paperclip, RefreshCw, Send, ShieldAlert,
  ThumbsDown, ThumbsUp, UserPlus, X,
} from 'lucide-react';
import api from '../../services/api';
import {
  LEVEL_LABEL, PRIORITIES, PRIORITY_META, ROLE_LABEL, STATUS_META, TIMELINE_LABEL, errorText, fmtDateTime, fmtSize,
} from './supportMeta';

function Badge({ meta, value }) {
  const m = meta[value] || { label: value || '—', badge: 'bg-slate-100 text-slate-600 border-slate-200' };
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${m.badge}`}>{m.label}</span>;
}

/** Small modal asking for a text (escalation reason, rejection reason, status note). */
function TextPrompt({ title, label, required, confirmLabel, onCancel, onConfirm, busy }) {
  const [text, setText] = useState('');
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <button type="button" onClick={onCancel} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Close"><X size={16} /></button>
        </div>
        <label className="mb-1 block text-xs font-medium text-slate-600">{label}{required ? ' *' : ''}</label>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          maxLength={2000}
          className="w-full rounded-lg border border-slate-300 p-2 text-sm focus:border-[#753C8D] focus:outline-none focus:ring-1 focus:ring-[#753C8D]"
        />
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">Cancel</button>
          <button
            type="button"
            disabled={busy || (required && !text.trim())}
            onClick={() => onConfirm(text.trim())}
            className="rounded-lg bg-[#753C8D] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#62307a] disabled:opacity-50"
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * One support request: conversation, attachments, actions allowed for the viewer (computed by the server), status
 * timeline, escalation and assignment history. `panel` decides which role endpoint performs actions.
 */
export default function SupportTicketDetail({ id, panel, onClose, onChanged }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [files, setFiles] = useState([]);
  const [mode, setMode] = useState('REPLY'); // REPLY | INTERNAL | DEVELOPER
  const [prompt, setPrompt] = useState(null);
  const [assignees, setAssignees] = useState(null);
  const [assignee, setAssignee] = useState('');
  const [view, setView] = useState('conversation');
  const fileInput = useRef(null);
  const endRef = useRef(null);
  const actingPanel = panel === 'requester' ? null : panel;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.supportDesk.get(id, panel);
      setDetail(data);
    } catch (err) {
      setError(errorText(err, 'Could not load this request.'));
    } finally {
      setLoading(false);
    }
  }, [id, panel]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { endRef.current?.scrollIntoView?.({ block: 'end' }); }, [detail?.messages?.length]);

  const run = async (fn, okText) => {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await fn();
      if (okText) setNotice(okText);
      await load();
      onChanged?.();
      return true;
    } catch (err) {
      setError(errorText(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    if (!message.trim()) return;
    const ok = await run(() => api.supportDesk.reply(id, {
      message: message.trim(),
      internal: mode !== 'REPLY',
      developerNote: mode === 'DEVELOPER',
      files,
    }, actingPanel));
    if (ok) {
      setMessage('');
      setFiles([]);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const download = async (att) => {
    try {
      const blob = await api.supportDesk.downloadAttachment(att.downloadUrl);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = att.fileName || 'attachment';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(errorText(err, 'Could not download the file.'));
    }
  };

  const loadAssignees = async () => {
    if (assignees) return;
    try {
      setAssignees(await api.supportDesk.assignees(id));
    } catch (err) {
      setAssignees([]);
      setError(errorText(err));
    }
  };

  if (loading && !detail) {
    return <div className="flex h-full items-center justify-center p-10 text-sm text-slate-500"><RefreshCw size={16} className="mr-2 animate-spin" />Loading request…</div>;
  }
  if (!detail) {
    return (
      <div className="p-6">
        <p className="mb-3 text-sm text-rose-600">{error || 'Request not found.'}</p>
        <button type="button" onClick={onClose} className="text-sm text-[#753C8D] underline">Back to list</button>
      </div>
    );
  }

  const r = detail.request;
  const a = detail.actions || {};
  const staff = detail.viewerRole !== 'REQUESTER';
  const statusChoices = a.allowedStatuses || [];

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b border-slate-200 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-slate-700">{r.ticketNumber}</span>
              <Badge meta={STATUS_META} value={r.status} />
              <Badge meta={PRIORITY_META} value={r.priority} />
              {r.escalationLevel && (
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px]">With {LEVEL_LABEL[r.escalationLevel]}</span>
              )}
              {r.overdue && <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700"><Clock size={11} />Overdue</span>}
              {staff && r.fallbackRouted && <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] text-amber-700"><AlertTriangle size={11} />Fallback routing</span>}
            </div>
            <h2 className="mt-1 break-words text-lg font-semibold text-slate-900">{r.subject}</h2>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              <span>{r.categoryLabel}</span>
              {staff && <span>Raised by <b className="text-slate-700">{r.requesterName}</b> ({ROLE_LABEL[r.requesterRole] || r.requesterRole})</span>}
              {staff && r.organizationName && <span>Org: {r.organizationName}</span>}
              {r.businessName && <span>Firm: {r.businessName}</span>}
              <span>Assigned: <b className="text-slate-700">{r.assigneeName || '—'}</b>{r.assigneeActive === false ? ' (inactive)' : ''}</span>
              <span>Created {fmtDateTime(r.createdAt)}</span>
              {staff && r.resolutionDueAt && <span>Resolve by {fmtDateTime(r.resolutionDueAt)}</span>}
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Close request"><X size={18} /></button>
        </div>

        {/* Actions */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {a.canAssign && (
            <div className="flex items-center gap-1">
              <select
                value={assignee}
                onFocus={loadAssignees}
                onClick={loadAssignees}
                onChange={(e) => setAssignee(e.target.value)}
                className="max-w-[200px] rounded-lg border border-slate-300 px-2 py-1 text-xs"
                aria-label="Assign to"
              >
                <option value="">Assign to me</option>
                {(assignees || []).map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({ROLE_LABEL[s.role] || s.role})</option>
                ))}
              </select>
              <button type="button" disabled={busy} onClick={() => run(() => api.supportDesk.assign(actingPanel, id, assignee || null), 'Assigned')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50 disabled:opacity-50">
                <UserPlus size={13} />Assign
              </button>
            </div>
          )}
          {a.canEscalate && (
            <button type="button" disabled={busy} onClick={() => setPrompt({ kind: 'escalate' })}
              className="inline-flex items-center gap-1 rounded-lg border border-orange-300 bg-orange-50 px-2 py-1 text-xs font-medium text-orange-700 hover:bg-orange-100 disabled:opacity-50">
              <ArrowUpCircle size={13} />Escalate to {LEVEL_LABEL[a.escalateTo]}
            </button>
          )}
          {a.canChangeStatus && statusChoices.length > 0 && (
            <select
              value=""
              disabled={busy}
              onChange={(e) => e.target.value && setPrompt({ kind: 'status', status: e.target.value })}
              className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
              aria-label="Change status"
            >
              <option value="">Set status…</option>
              {statusChoices.map((s) => <option key={s} value={s}>{STATUS_META[s]?.label || s}</option>)}
            </select>
          )}
          {a.canChangePriority && (
            <select
              value={r.priority}
              disabled={busy}
              onChange={(e) => run(() => api.supportDesk.updateStatus(actingPanel, id, { priority: e.target.value }), 'Priority updated')}
              className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
              aria-label="Priority"
            >
              {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_META[p].label}</option>)}
            </select>
          )}
          {a.canApprove && (
            <button type="button" disabled={busy} onClick={() => setPrompt({ kind: 'approve' })}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50">
              <ThumbsUp size={13} />Approve
            </button>
          )}
          {a.canReject && (
            <button type="button" disabled={busy} onClick={() => setPrompt({ kind: 'reject' })}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2 py-1 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50">
              <ThumbsDown size={13} />Reject
            </button>
          )}
          {a.canReopen && (
            <button type="button" disabled={busy} onClick={() => setPrompt({ kind: 'reopen' })}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50 disabled:opacity-50">
              <RefreshCw size={13} />Reopen
            </button>
          )}
        </div>
        {error && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700" role="alert">{error}</p>}
        {notice && !error && <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{notice}</p>}

        <div className="mt-3 flex gap-4 border-b border-transparent text-sm">
          {['conversation', 'timeline', ...(staff ? ['history'] : [])].map((v) => (
            <button key={v} type="button" onClick={() => setView(v)}
              className={`pb-1 capitalize ${view === v ? 'border-b-2 border-[#753C8D] font-medium text-[#753C8D]' : 'text-slate-500 hover:text-slate-700'}`}>
              {v === 'history' ? 'Escalations & assignments' : v}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto bg-slate-50 p-4">
        {view === 'conversation' && (
          <div className="space-y-3">
            {detail.messages.map((m) => {
              const tone = m.messageType === 'DEVELOPER_NOTE' ? 'border-fuchsia-200 bg-fuchsia-50'
                : m.messageType === 'ESCALATION' ? 'border-orange-200 bg-orange-50'
                  : m.internal ? 'border-amber-200 bg-amber-50'
                    : m.messageType === 'RESOLUTION' ? 'border-emerald-200 bg-emerald-50'
                      : m.mine ? 'border-purple-200 bg-white' : 'border-slate-200 bg-white';
              return (
                <div key={m.id} className={`rounded-xl border p-3 ${tone} ${m.mine ? 'ml-6' : 'mr-6'}`}>
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>
                      <b className="text-slate-700">{m.senderName}</b>
                      {m.senderRole && <> · {ROLE_LABEL[m.senderRole] || m.senderRole}</>}
                      {m.internal && (
                        <span className="ml-2 inline-flex items-center gap-1 font-medium text-amber-700">
                          <Lock size={10} />{m.messageType === 'DEVELOPER_NOTE' ? 'Developer only' : m.messageType === 'ESCALATION' ? 'Escalation' : 'Internal note'}
                        </span>
                      )}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      {fmtDateTime(m.createdAt)}
                      {m.mine && !m.internal && (m.readByRecipient
                        ? <CheckCheck size={12} className="text-[#753C8D]" aria-label="Read" />
                        : <Check size={12} aria-label="Sent" />)}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap break-words text-sm text-slate-800">{m.message}</p>
                  {m.attachments?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {m.attachments.map((att) => (
                        <button key={att.id} type="button" onClick={() => download(att)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 hover:bg-slate-50">
                          <Download size={12} />{att.fileName} <span className="text-slate-400">{fmtSize(att.fileSize)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={endRef} />
          </div>
        )}

        {view === 'timeline' && (
          <ol className="relative ml-2 border-l border-slate-200">
            {(detail.timeline || []).map((e, i) => (
              <li key={`${e.createdAt}-${i}`} className="mb-4 ml-4">
                <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border border-white bg-[#753C8D]" />
                <p className="text-sm font-medium text-slate-800">
                  {TIMELINE_LABEL[e.action] || e.action}
                  {e.newStatus && <span className="ml-2 text-xs font-normal text-slate-500">{STATUS_META[e.oldStatus]?.label || e.oldStatus || '—'} → {STATUS_META[e.newStatus]?.label || e.newStatus}</span>}
                  {e.details?.toLevel && <span className="ml-2 text-xs font-normal text-slate-500">to {LEVEL_LABEL[e.details.toLevel] || e.details.toLevel}</span>}
                </p>
                <p className="text-xs text-slate-500">{e.actorName}{e.actorRole ? ` · ${ROLE_LABEL[e.actorRole] || e.actorRole}` : ''} · {fmtDateTime(e.createdAt)}</p>
                {staff && e.details?.reason && <p className="mt-1 text-xs text-slate-600">“{e.details.reason}”</p>}
                {staff && e.details?.note && <p className="mt-1 text-xs text-slate-600">{e.details.note}</p>}
              </li>
            ))}
          </ol>
        )}

        {view === 'history' && staff && (
          <div className="space-y-5">
            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Escalations</h3>
              {(detail.escalations || []).length === 0 ? <p className="text-sm text-slate-500">Not escalated.</p> : (
                <ul className="space-y-2">
                  {detail.escalations.map((e) => (
                    <li key={`${e.toLevel}-${e.createdAt}`} className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
                      <p className="font-medium text-slate-800">#{e.escalationNumber}: {LEVEL_LABEL[e.fromLevel] || e.fromLevel} → {LEVEL_LABEL[e.toLevel] || e.toLevel}</p>
                      <p className="text-xs text-slate-500">{e.fromUserName} → {e.toUserName} · {fmtDateTime(e.createdAt)}</p>
                      <p className="mt-1 text-xs text-slate-700">{e.reason}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Assignments</h3>
              <ul className="space-y-2">
                {(detail.assignments || []).map((s) => (
                  <li key={`${s.assignedAt}-${s.assignedToUserId}`} className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-600">
                    <b className="text-slate-800">{s.assignedToName}</b> ({LEVEL_LABEL[s.level] || s.level}) by {s.assignedByName} · {fmtDateTime(s.assignedAt)}
                    {s.completedAt ? ` → ${fmtDateTime(s.completedAt)}` : ' · current'}
                    {s.reason && <p className="mt-1 text-slate-500">{s.reason}</p>}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>

      {/* Composer */}
      {a.canReply && (
        <div className="border-t border-slate-200 bg-white p-3">
          {staff && (
            <div className="mb-2 flex flex-wrap gap-2 text-xs">
              {[['REPLY', 'Reply to requester'], ...(a.canAddInternalNote ? [['INTERNAL', 'Internal note']] : []),
                ...(a.canAddDeveloperNote ? [['DEVELOPER', 'Developer note']] : [])].map(([k, label]) => (
                <button key={k} type="button" onClick={() => setMode(k)}
                  className={`rounded-full border px-2 py-0.5 ${mode === k ? 'border-[#753C8D] bg-purple-50 text-[#753C8D]' : 'border-slate-200 text-slate-600'}`}>
                  {k !== 'REPLY' && <Lock size={10} className="mr-1 inline" />}{label}
                </button>
              ))}
            </div>
          )}
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            maxLength={20000}
            placeholder={mode === 'REPLY' ? 'Write a reply…' : 'Visible to support staff only…'}
            className={`w-full rounded-lg border p-2 text-sm focus:outline-none focus:ring-1 ${mode === 'REPLY' ? 'border-slate-300 focus:ring-[#753C8D]' : 'border-amber-300 bg-amber-50/40 focus:ring-amber-400'}`}
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1 text-xs text-slate-600">
              <Paperclip size={13} />
              {files.length ? `${files.length} file(s)` : 'Attach files'}
              <input ref={fileInput} type="file" multiple className="hidden"
                accept="image/*,.pdf,.txt,.csv,.xlsx,.xls,.doc,.docx,.log"
                onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 5))} />
            </label>
            <button type="button" onClick={send} disabled={busy || !message.trim()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#753C8D] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#62307a] disabled:opacity-50">
              <Send size={14} />{busy ? 'Sending…' : 'Send'}
            </button>
          </div>
        </div>
      )}
      {!a.canReply && (
        <div className="border-t border-slate-200 bg-white p-3 text-center text-xs text-slate-500">
          <ShieldAlert size={13} className="mr-1 inline" />This request is {STATUS_META[r.status]?.label?.toLowerCase() || r.status}. {a.canReopen ? 'Reopen it to continue.' : ''}
        </div>
      )}

      {prompt && (
        <TextPrompt
          busy={busy}
          title={{
            escalate: `Escalate to ${LEVEL_LABEL[a.escalateTo]}`,
            status: `Set status: ${STATUS_META[prompt.status]?.label || prompt.status}`,
            approve: 'Approve request',
            reject: 'Reject request',
            reopen: 'Reopen request',
          }[prompt.kind]}
          label={{
            escalate: 'Why does this need the next level? (kept in the history)',
            status: 'Note to the requester (optional)',
            approve: 'Note to the requester (optional)',
            reject: 'Reason for rejection',
            reopen: 'Reason (optional)',
          }[prompt.kind]}
          required={prompt.kind === 'escalate' || prompt.kind === 'reject'}
          confirmLabel={{ escalate: 'Escalate', status: 'Update', approve: 'Approve', reject: 'Reject', reopen: 'Reopen' }[prompt.kind]}
          onCancel={() => setPrompt(null)}
          onConfirm={async (text) => {
            const p = prompt;
            const ok = await run(() => {
              if (p.kind === 'escalate') return api.supportDesk.escalate(actingPanel, id, text);
              if (p.kind === 'status') return api.supportDesk.updateStatus(actingPanel, id, { status: p.status, note: text });
              if (p.kind === 'approve') return api.supportDesk.approve(id, text);
              if (p.kind === 'reject') return api.supportDesk.reject(id, text);
              return api.supportDesk.reopen(actingPanel || 'requester', id, text);
            }, 'Saved');
            if (ok) setPrompt(null);
          }}
        />
      )}
    </div>
  );
}
