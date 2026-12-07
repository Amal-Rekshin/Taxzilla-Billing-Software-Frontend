import { Building2, Check, CheckCheck, Copy, Info, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import api from '../../../services/api';
import { normalizePermissions, PERMISSION_MODULES, PERMISSION_PRESETS } from '../../../utils/firmPermissions';
import { formatPhoneInput, getPhoneMaxLength, isValidPhone } from '../../../utils/validationUtils';

const ACTION_LABELS = { view: 'View', create: 'Create', edit: 'Edit', delete: 'Delete', export: 'Export', manage: 'Manage' };

/** Turns the server catalog ({key,label,actions:[{key,label}]}) into the shape used here. */
function useCatalog(catalog) {
  return useMemo(() => {
    if (Array.isArray(catalog) && catalog.length > 0) {
      return catalog.map((m) => ({ key: m.key, label: m.label, description: m.description, actions: (m.actions || []).map((a) => a.key) }));
    }
    return PERMISSION_MODULES;
  }, [catalog]);
}

function presetOf(perms) {
  const sorted = normalizePermissions(perms).join(',');
  const hit = Object.entries(PERMISSION_PRESETS).find(([, p]) => normalizePermissions(p.permissions).join(',') === sorted);
  return hit ? hit[0] : 'custom';
}

/**
 * Create / edit a User of the Admin's organization: details, assigned firms, and what the User may do in each
 * firm. The organization (parent Admin) is always the signed-in Admin's own; the server refuses any firm that
 * is not in it.
 */
export default function UserDrawer({ isOpen, onClose, user, orgFirms = [], permissionCatalog, onSuccess }) {
  const isEdit = !!user;
  const isAdminAccount = user?.accountType === 'ADMIN';
  const modules = useCatalog(permissionCatalog);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  // firmId -> string[] of permissions; a firm is assigned when it has an entry
  const [assignments, setAssignments] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [savedSetupLink, setSavedSetupLink] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (user) {
      setName(user.name || '');
      setEmail(user.email || '');
      setPhone(user.phone || '');
      const next = {};
      (user.firms || []).forEach((f) => {
        next[f.firmId] = normalizePermissions(f.permissions || []);
      });
      setAssignments(next);
    } else {
      setName('');
      setEmail('');
      setPhone('');
      setAssignments({});
    }
    setError('');
    setSavedSetupLink(null);
    // Re-initialize only when the drawer opens or another user is chosen. A background refetch of the user list
    // hands a new `user` object for the same user and must not wipe what is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, isOpen]);

  if (!isOpen) return null;

  const activeFirms = orgFirms.filter((f) => f && f.id);

  const toggleFirm = (firmId) => {
    setAssignments((prev) => {
      const next = { ...prev };
      if (next[firmId]) delete next[firmId];
      else next[firmId] = normalizePermissions(PERMISSION_PRESETS.viewOnly.permissions);
      return next;
    });
  };

  const togglePermission = (firmId, perm) => {
    setAssignments((prev) => {
      const current = new Set(prev[firmId] || []);
      const [mod, action] = perm.split('.');
      if (current.has(perm)) {
        current.delete(perm);
        // Without "view", the other actions of the module are meaningless.
        if (action === 'view') {
          [...current].filter((p) => p.startsWith(`${mod}.`)).forEach((p) => current.delete(p));
        }
      } else {
        current.add(perm);
      }
      return { ...prev, [firmId]: normalizePermissions([...current]) };
    });
  };

  const applyPreset = (firmId, presetKey) => {
    if (!PERMISSION_PRESETS[presetKey]) return;
    setAssignments((prev) => ({ ...prev, [firmId]: normalizePermissions(PERMISSION_PRESETS[presetKey].permissions) }));
  };

  const copyToAllAssigned = (firmId) => {
    setAssignments((prev) => {
      const source = prev[firmId] || [];
      const next = { ...prev };
      Object.keys(next).forEach((id) => {
        next[id] = [...source];
      });
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Name is required');
      return;
    }
    if (!isEdit && !email.trim()) {
      setError('Email is required');
      return;
    }
    if (phone && phone.trim()) {
      const cleanPhone = formatPhoneInput(phone);
      if (!isValidPhone(cleanPhone)) {
        setError('Phone number must be exactly 10 digits (or 13 characters starting with +91)');
        return;
      }
    }
    const firmPermissions = Object.entries(assignments).map(([firmId, permissions]) => ({ firmId, permissions }));
    const empty = firmPermissions.find((fp) => fp.permissions.length === 0);
    if (!isAdminAccount && empty) {
      const firm = activeFirms.find((f) => String(f.id) === String(empty.firmId));
      setError(`Select at least one permission for ${firm?.name || 'every assigned firm'}, or remove the firm.`);
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const payload = {
        name: name.trim(),
        phone: phone ? formatPhoneInput(phone) : isEdit ? '' : undefined,
        ...(isAdminAccount ? {} : { firmPermissions }),
      };
      if (isEdit) {
        await api.org.users.update(user.id, payload);
        onSuccess?.();
        window.dispatchEvent(new CustomEvent('taxzilla:users-updated'));
        onClose();
      } else {
        const res = await api.org.users.create({ ...payload, email: email.trim().toLowerCase() });
        onSuccess?.();
        window.dispatchEvent(new CustomEvent('taxzilla:users-updated'));
        if (res?.setupLink) setSavedSetupLink(res.setupLink);
        else onClose();
      }
    } catch (err) {
      setError(String(err?.message || 'Failed to save user').replace(/^[A-Z_]+:\s*/, ''));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyLink = () => {
    if (!savedSetupLink) return;
    navigator.clipboard?.writeText(window.location.origin + savedSetupLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
      <div role="dialog" aria-modal="true" aria-label={isEdit ? 'Edit user' : 'Create user'} className="bg-white w-full max-w-3xl h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
          <div>
            <h3 className="font-bold text-sm text-slate-800">{isEdit ? 'Edit User' : 'Create User'}</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {isEdit ? user.email : 'The user is created under your Admin account and receives a link to set a password.'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        {savedSetupLink ? (
          <div className="p-6 space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800">
              <p className="font-bold">User created.</p>
              <p className="mt-1">An account setup e-mail was queued. You can also share this one-time link so they can set their password:</p>
            </div>
            <div className="flex items-center gap-2">
              <input type="text" readOnly value={window.location.origin + savedSetupLink} aria-label="Setup link" className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono text-slate-700" />
              <button type="button" onClick={handleCopyLink} className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#753C8D] hover:bg-[#612f75] rounded-xl">
                {copied ? <CheckCheck className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800">Done</button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {error && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>
              )}

              <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="text-xs font-semibold text-slate-600 space-y-1">
                  <span>Full name *</span>
                  <input id="user-name" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D]" />
                </label>
                <label className="text-xs font-semibold text-slate-600 space-y-1">
                  <span>Email *</span>
                  <input id="user-email" type="email" value={email} disabled={isEdit} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg disabled:bg-slate-50 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D]" />
                </label>
                <label className="text-xs font-semibold text-slate-600 space-y-1">
                  <span>Phone</span>
                  <input id="user-phone" type="tel" value={phone} maxLength={getPhoneMaxLength(phone)} onChange={(e) => setPhone(formatPhoneInput(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D]" />
                </label>
                <div className="text-xs font-semibold text-slate-600 space-y-1">
                  <span>Role</span>
                  <div className="px-3 py-2 text-xs border border-slate-100 rounded-lg bg-slate-50 text-slate-700">{isAdminAccount ? 'Admin' : 'User'}</div>
                </div>
              </section>

              {isAdminAccount ? (
                <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800">
                  <Info className="w-4 h-4 shrink-0" />
                  <span>Admin accounts work in every firm of the organization with full permissions.</span>
                </div>
              ) : (
                <section className="space-y-3">
                  <div>
                    <h4 className="text-xs font-bold text-slate-800">Firms and permissions</h4>
                    <p className="text-[11px] text-slate-500">The user can open only the firms selected here, with the permissions set for each firm. Firm ownership does not change.</p>
                  </div>

                  {activeFirms.length === 0 && (
                    <p className="text-xs text-slate-500 italic">Your organization has no firms yet.</p>
                  )}

                  {activeFirms.map((firm) => {
                    const assigned = Boolean(assignments[firm.id]);
                    const perms = new Set(assignments[firm.id] || []);
                    return (
                      <div key={firm.id} className={`rounded-xl border ${assigned ? 'border-[#753C8D]/30 bg-[#753C8D]/[0.03]' : 'border-slate-200'} p-3`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                            <input type="checkbox" checked={assigned} onChange={() => toggleFirm(firm.id)} aria-label={`Assign ${firm.name}`} className="accent-[#753C8D]" />
                            <Building2 className="w-3.5 h-3.5 text-slate-400" />
                            <span>{firm.name}</span>
                            {firm.status === 'INACTIVE' && <span className="text-[10px] font-bold text-slate-400">(inactive)</span>}
                          </label>
                          {assigned && (
                            <div className="flex items-center gap-2">
                              <select
                                value={presetOf([...perms])}
                                onChange={(e) => applyPreset(firm.id, e.target.value)}
                                aria-label={`Preset for ${firm.name}`}
                                className="px-2 py-1 text-[11px] border border-slate-200 rounded-lg text-slate-700"
                              >
                                {Object.entries(PERMISSION_PRESETS).map(([k, p]) => (
                                  <option key={k} value={k}>{p.label}</option>
                                ))}
                                <option value="custom" disabled>Custom</option>
                              </select>
                              {Object.keys(assignments).length > 1 && (
                                <button type="button" onClick={() => copyToAllAssigned(firm.id)} className="text-[11px] font-semibold text-[#753C8D] hover:underline">
                                  Apply to all assigned firms
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {assigned && (
                          <div className="mt-3 overflow-x-auto">
                            <table className="w-full text-[11px] text-slate-600">
                              <thead>
                                <tr className="text-[10px] uppercase tracking-wide text-slate-400">
                                  <th className="text-left font-bold py-1 pr-2">Module</th>
                                  {['view', 'create', 'edit', 'delete', 'export', 'manage'].map((a) => (
                                    <th key={a} className="font-bold py-1 px-1 text-center">{ACTION_LABELS[a]}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {modules.map((m) => (
                                  <tr key={m.key} className="border-t border-slate-100">
                                    <td className="py-1.5 pr-2 font-semibold text-slate-700" title={m.description || ''}>{m.label}</td>
                                    {['view', 'create', 'edit', 'delete', 'export', 'manage'].map((a) => {
                                      const perm = `${m.key}.${a}`;
                                      if (!m.actions.includes(a)) return <td key={a} className="text-center text-slate-200">—</td>;
                                      return (
                                        <td key={a} className="text-center py-1">
                                          <input
                                            type="checkbox"
                                            checked={perms.has(perm)}
                                            onChange={() => togglePermission(firm.id, perm)}
                                            aria-label={`${firm.name} ${m.label} ${ACTION_LABELS[a]}`}
                                            className="accent-[#753C8D]"
                                          />
                                        </td>
                                      );
                                    })}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </section>
              )}
            </div>

            <div className="px-6 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                {isAdminAccount ? '' : `${Object.keys(assignments).length} firm${Object.keys(assignments).length === 1 ? '' : 's'} assigned`}
              </span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800">Cancel</button>
                <button type="submit" disabled={submitting} className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#753C8D] hover:bg-[#612f75] rounded-xl disabled:opacity-60">
                  <Check className="w-3.5 h-3.5" />
                  {submitting ? 'Saving…' : isEdit ? 'Save changes' : 'Create user'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
