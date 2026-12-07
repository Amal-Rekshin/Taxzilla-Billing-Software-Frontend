import { AlertTriangle, Check, Edit2, Plus, Server, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { env as appEnv } from '../../../../config/env';

export default function EnvironmentManagerModal({
  isOpen,
  onClose,
  environments = [],
  onSaveEnvironment,
  onDeleteEnvironment,
  isLoading = false,
  isDark = true,
}) {
  const [editingEnv, setEditingEnv] = useState(null); // null or { id, name, type, baseUrl }
  const [name, setName] = useState('');
  const [type, setType] = useState('LOCAL');
  const [baseUrl, setBaseUrl] = useState('');
  const [formError, setFormError] = useState('');

  if (!isOpen) return null;

  const handleStartEdit = (env) => {
    setEditingEnv(env);
    setName(env.name);
    setType(env.type);
    setBaseUrl(env.baseUrl || '');
    setFormError('');
  };

  const handleStartCreate = () => {
    setEditingEnv({ isNew: true });
    setName('');
    setType('LOCAL');
    setBaseUrl(appEnv.backendUrl);
    setFormError('');
  };

  const handleCancelForm = () => {
    setEditingEnv(null);
    setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!name.trim()) {
      setFormError('Environment name is required');
      return;
    }

    if (type !== 'DEMO') {
      if (!baseUrl.trim()) {
        setFormError('Base URL is required for live environments');
        return;
      }
      try {
        const u = new URL(baseUrl.trim());
        if (!['http:', 'https:'].includes(u.protocol)) {
          setFormError('Base URL must begin with http:// or https://');
          return;
        }
      } catch {
        setFormError('Base URL is not a valid URL');
        return;
      }
    }

    try {
      if (editingEnv.isNew) {
        await onSaveEnvironment?.({
          name: name.trim(),
          type,
          baseUrl: type === 'DEMO' ? 'demo://in-memory' : baseUrl.trim(),
        });
      } else {
        await onSaveEnvironment?.({
          id: editingEnv.id,
          name: name.trim(),
          type,
          baseUrl: type === 'DEMO' ? 'demo://in-memory' : baseUrl.trim(),
        });
      }
      setEditingEnv(null);
    } catch (err) {
      setFormError(err?.message || 'Failed to save environment');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className={`w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] border ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 text-slate-800'
      }`}>
        {/* Header */}
        <div className={`px-5 py-4 border-b flex items-center justify-between ${
          isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}>
          <div className={`flex items-center gap-2.5 font-bold text-sm ${isDark ? 'text-white' : 'text-slate-900'}`}>
            <Server className="w-4 h-4 text-emerald-500" />
            <span>Environment Base URL Management</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-1 rounded-lg transition ${
              isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Surface */}
        <div className={`p-5 overflow-y-auto space-y-4 text-xs ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
          <p className={`leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            Configure destination base URLs for each environment. The server resolves target addresses through these records to protect against SSRF and cross-origin leakage.
          </p>

          {/* Form when adding/editing */}
          {editingEnv ? (
            <form onSubmit={handleSubmit} className={`p-4 rounded-xl border space-y-3 ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}>
              <div className={`flex items-center justify-between pb-2 border-b font-bold ${
                isDark ? 'border-slate-800 text-white' : 'border-slate-200 text-slate-900'
              }`}>
                <span>{editingEnv.isNew ? 'New Environment' : `Edit: ${editingEnv.name}`}</span>
                <span className="text-[10px] font-mono text-slate-400 uppercase">{type}</span>
              </div>

              {formError && (
                <div className="p-2.5 rounded-lg bg-rose-950/80 border border-rose-800 text-rose-300 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className={`font-semibold text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Environment Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Staging VPC"
                    className={`w-full px-3 py-1.5 rounded-lg border focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                      isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}
                  />
                </div>

                <div className="space-y-1">
                  <label className={`font-semibold text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Environment Type</label>
                  <select
                    value={type}
                    disabled={!editingEnv.isNew}
                    onChange={(e) => setType(e.target.value)}
                    className={`w-full px-3 py-1.5 rounded-lg border focus:outline-none focus:ring-1 focus:ring-emerald-500 disabled:opacity-60 ${
                      isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}
                  >
                    <option value="LOCAL">LOCAL</option>
                    <option value="PRODUCTION">PRODUCTION</option>
                    <option value="DEMO">DEMO</option>
                  </select>
                </div>
              </div>

              {type !== 'DEMO' ? (
                <div className="space-y-1">
                  <label className={`font-semibold text-[11px] flex items-center justify-between ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    <span>Base URL (Resolved Server-Side)</span>
                    <span className="text-slate-400 text-[10px]">Cloud metadata addresses are blocked</span>
                  </label>
                  <input
                    type="text"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    placeholder="https://api.yourdomain.com"
                    className={`w-full px-3 py-1.5 rounded-lg border font-mono text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                      isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}
                  />
                </div>
              ) : (
                <div className={`p-2.5 rounded-lg border text-xs ${
                  isDark ? 'bg-amber-950/40 border-amber-800/40 text-amber-300' : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}>
                  Demo environments route automatically to in-memory fixtures without outbound network requests.
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleCancelForm}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                    isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-300' : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 shadow-xs"
                >
                  <Check className="w-3.5 h-3.5" /> Save Environment
                </button>
              </div>
            </form>
          ) : (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleStartCreate}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 transition shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" /> Add Environment
              </button>
            </div>
          )}

          {/* Environments Table */}
          <div className={`rounded-xl overflow-hidden border font-mono text-xs ${
            isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-white'
          }`}>
            <table className="w-full text-left">
              <thead className={`text-[11px] border-b ${
                isDark ? 'bg-slate-900 text-slate-400 border-slate-800' : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}>
                <tr>
                  <th className="px-3 py-2 font-bold">Name</th>
                  <th className="px-3 py-2 font-bold">Type</th>
                  <th className="px-3 py-2 font-bold">Base URL</th>
                  <th className="px-3 py-2 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className={`divide-y font-sans ${isDark ? 'divide-slate-800/60' : 'divide-slate-200'}`}>
                {environments.map((env) => (
                  <tr key={env.id} className={`font-mono text-xs ${isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50'}`}>
                    <td className={`px-3 py-2.5 font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>{env.name}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`text-[10px] font-black px-1.5 py-0.5 rounded border uppercase ${
                          env.type === 'PRODUCTION'
                            ? isDark ? 'bg-rose-950 text-rose-400 border-rose-600/30' : 'bg-rose-50 text-rose-700 border-rose-200'
                            : env.type === 'DEMO'
                            ? isDark ? 'bg-amber-950 text-amber-400 border-amber-600/30' : 'bg-amber-50 text-amber-700 border-amber-200'
                            // : env.type === 'STAGING'
                            // ? isDark ? 'bg-blue-950 text-blue-400 border-blue-600/30' : 'bg-blue-50 text-blue-700 border-blue-200'
                            : isDark ? 'bg-emerald-950 text-emerald-400 border-emerald-600/30' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {env.type}
                      </span>
                    </td>
                    <td className={`px-3 py-2.5 truncate max-w-xs ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>{env.baseUrl}</td>
                    <td className="px-3 py-2.5 text-right font-sans">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(env)}
                          className={`p-1 rounded transition ${
                            isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                          }`}
                          title="Edit"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {env.type !== 'DEMO' && env.type !== 'PRODUCTION' && (
                          <button
                            type="button"
                            onClick={() => onDeleteEnvironment?.(env.id)}
                            className={`p-1 rounded transition ${
                              isDark ? 'text-slate-400 hover:text-rose-400 hover:bg-slate-800' : 'text-slate-400 hover:text-rose-600 hover:bg-slate-100'
                            }`}
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className={`px-5 py-3 border-t flex justify-end ${
          isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}>
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-1.5 rounded-xl font-semibold text-xs transition ${
              isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-300' : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
            }`}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
