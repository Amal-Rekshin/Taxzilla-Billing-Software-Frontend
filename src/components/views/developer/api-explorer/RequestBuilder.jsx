import {
  Eye,
  EyeOff,
  Play,
  Plus,
  RotateCcw,
  Server,
  Settings,
  Shield,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import JsonCodeEditor from './JsonCodeEditor';

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'];

export default function RequestBuilder({
  environments = [],
  selectedEnvId,
  onSelectEnv,
  onResetDemo,
  onOpenEnvManager,
  canManageEnv = false,
  method = 'GET',
  onChangeMethod,
  path = '',
  onChangePath,
  pathParams = {},
  onChangePathParams,
  queryParams = {},
  onChangeQueryParams,
  headers = {},
  onChangeHeaders,
  body = '',
  onChangeBody,
  authMode = 'NONE', // NONE, BEARER, JWT
  onChangeAuthMode,
  bearerToken = '',
  onChangeBearerToken,
  sampleRequest = '',
  onSend,
  isExecuting = false,
  isDark = true,
}) {
  const [activeTab, setActiveTab] = useState('body'); // body, query, headers, path, auth
  const [showBearer, setShowBearer] = useState(false);

  // Active environment object
  const activeEnv = useMemo(() => {
    return environments.find((e) => e.id === selectedEnvId) || environments[0] || null;
  }, [environments, selectedEnvId]);

  const isDemoEnv = activeEnv?.type === 'DEMO';
  const isProdEnv = activeEnv?.type === 'PRODUCTION';

  // Automatically detect path parameters like /api/items/{id} or :id
  const detectedParamNames = useMemo(() => {
    const matches = [];
    const braceRegex = /\{([a-zA-Z0-9_-]+)\}/g;
    let match;
    while ((match = braceRegex.exec(path)) !== null) {
      matches.push(match[1]);
    }
    const colonRegex = /:([a-zA-Z0-9_-]+)/g;
    while ((match = colonRegex.exec(path)) !== null) {
      if (!matches.includes(match[1])) {
        matches.push(match[1]);
      }
    }
    return matches;
  }, [path]);

  const effectiveActiveTab = (method === 'GET' && activeTab === 'body') ? 'query' : activeTab;

  // Key-Value row helper for headers, query params
  const handleKvChange = (setter, obj, key, val, oldKey = null) => {
    const copy = { ...obj };
    if (oldKey && oldKey !== key) {
      delete copy[oldKey];
    }
    if (key || val) {
      copy[key] = val;
    }
    setter(copy);
  };

  const handleKvRemove = (setter, obj, key) => {
    const copy = { ...obj };
    delete copy[key];
    setter(copy);
  };

  const handleKvAdd = (setter, obj) => {
    const copy = { ...obj, '': '' };
    setter(copy);
  };

  const getMethodSelectClass = () => {
    if (isDark) {
      switch (method) {
        case 'GET': return 'bg-blue-950/80 text-blue-400 border-blue-500/40';
        case 'POST': return 'bg-emerald-950/80 text-emerald-400 border-emerald-500/40';
        case 'PUT': return 'bg-amber-950/80 text-amber-400 border-amber-500/40';
        case 'DELETE': return 'bg-rose-950/80 text-rose-400 border-rose-500/40';
        default: return 'bg-purple-950/80 text-purple-400 border-purple-500/40';
      }
    } else {
      switch (method) {
        case 'GET': return 'bg-blue-50 text-blue-700 border-blue-200';
        case 'POST': return 'bg-emerald-50 text-emerald-700 border-emerald-200';
        case 'PUT': return 'bg-amber-50 text-amber-700 border-amber-200';
        case 'DELETE': return 'bg-rose-50 text-rose-700 border-rose-200';
        default: return 'bg-purple-50 text-purple-700 border-purple-200';
      }
    }
  };

  return (
    <div className="space-y-3">
      {/* 1. Environment Banner & Selector Bar */}
      <div className={`rounded-2xl border p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
      }`}>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className={`text-xs font-bold flex items-center gap-1.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            <Server className="w-3.5 h-3.5 text-emerald-500" /> Target Environment:
          </span>

          <select
            value={selectedEnvId || ''}
            onChange={(e) => onSelectEnv?.(e.target.value)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
              isDark
                ? 'bg-slate-950 border-slate-700 text-white'
                : 'bg-white border-slate-200 text-slate-900 focus:border-emerald-500'
            }`}
          >
            {environments.map((env) => (
              <option key={env.id} value={env.id}>
                {env.name} ({env.type}) — {env.baseUrl}
              </option>
            ))}
          </select>

          {canManageEnv && onOpenEnvManager && (
            <button
              type="button"
              onClick={onOpenEnvManager}
              className={`p-1.5 rounded-lg transition ${
                isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white' : 'bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900'
              }`}
              title="Manage Environment Base URLs"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          )}

          {isProdEnv && (
            <span className="px-2.5 py-1 rounded-lg bg-rose-950 border border-rose-600/40 text-rose-400 text-[11px] font-bold flex items-center gap-1 animate-pulse">
              <ShieldAlert className="w-3.5 h-3.5" /> Production Write Guard Active
            </span>
          )}
        </div>

        {isDemoEnv && (
          <div className="flex items-center gap-2">
            <span className={`text-[11px] font-medium ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>In-Memory Fixtures</span>
            <button
              type="button"
              onClick={onResetDemo}
              className="px-2.5 py-1 rounded-xl bg-amber-950/80 hover:bg-amber-900/80 border border-amber-600/50 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <RotateCcw className="w-3 h-3 text-amber-400" /> Reset Demo State
            </button>
          </div>
        )}
      </div>

      {/* Persistent DEMO Banner (D5) */}
      {isDemoEnv && (
        <div className={`px-4 py-2.5 rounded-xl border flex items-center justify-between text-xs animate-in fade-in ${
          isDark
            ? 'bg-gradient-to-r from-amber-950/90 via-amber-900/40 to-slate-900 border-amber-500/40 text-amber-200'
            : 'bg-amber-50 border-amber-300 text-amber-900 shadow-xs'
        }`}>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
            <div>
              <strong className={isDark ? 'text-white font-bold' : 'text-amber-950 font-bold'}>DEMO MODE ACTIVE:</strong>{' '}
              All calls are served from isolated in-memory fixtures. No changes touch the live database. Responses carry{' '}
              <code className={`px-1.5 py-0.5 rounded border font-mono text-[11px] ${
                isDark ? 'bg-amber-950 border-amber-800 text-amber-300' : 'bg-amber-100 border-amber-300 text-amber-900 font-bold'
              }`}>
                X-Demo-Mode: true
              </code>
              .
            </div>
          </div>
        </div>
      )}

      {/* 2. Method, URL Bar & Send Action */}
      <div className={`rounded-2xl border p-2.5 flex flex-col md:flex-row items-stretch md:items-center gap-2 ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
      }`}>
        {/* Method Selector */}
        <select
          value={method}
          onChange={(e) => onChangeMethod?.(e.target.value)}
          className={`px-3 py-2 rounded-xl text-xs font-black uppercase font-mono border focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer ${getMethodSelectClass()}`}
        >
          {HTTP_METHODS.map((m) => (
            <option key={m} value={m} className={isDark ? 'bg-slate-950 text-white font-mono' : 'bg-white text-slate-900 font-mono'}>
              {m}
            </option>
          ))}
        </select>

        {/* URL Input */}
        <div className="flex-1 relative">
          <input
            type="text"
            value={path}
            onChange={(e) => onChangePath?.(e.target.value)}
            placeholder="/api/sales/invoices or /items/{id}"
            className={`w-full px-3 py-2 rounded-xl border text-xs font-mono focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
              isDark
                ? 'bg-slate-950 border-slate-800 text-white placeholder-slate-600'
                : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400 focus:border-emerald-500'
            }`}
          />
        </div>

        {/* Send Button */}
        <button
          type="button"
          disabled={isExecuting || !path.trim()}
          onClick={onSend}
          className={`px-5 py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer shadow-xs ${
            isProdEnv && ['POST', 'PUT', 'DELETE', 'PATCH'].includes(method)
              ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-900/30'
              : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-900/20'
          } disabled:opacity-50 disabled:cursor-not-allowed`}
        >
          {isExecuting ? (
            <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current" />
          )}
          <span>Send Request</span>
        </button>
      </div>

      {/* 3. Parameter Tabs Bar */}
      <div className={`rounded-2xl border overflow-hidden ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
      }`}>
        <div className={`flex flex-wrap items-center justify-between px-3 py-2 border-b text-xs ${
          isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50/70 border-slate-200'
        }`}>
          <div className="flex items-center gap-1">
            {['POST', 'PUT', 'PATCH'].includes(method) && (
              <button
                type="button"
                onClick={() => setActiveTab('body')}
                className={`px-3 py-1.5 rounded-lg font-bold transition ${
                  effectiveActiveTab === 'body'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : isDark
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                Body {body && <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 ml-1" />}
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('query')}
              className={`px-3 py-1.5 rounded-lg font-bold transition ${
                effectiveActiveTab === 'query'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              Query Params ({Object.keys(queryParams).filter(Boolean).length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('headers')}
              className={`px-3 py-1.5 rounded-lg font-bold transition ${
                effectiveActiveTab === 'headers'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              Headers ({Object.keys(headers).filter(Boolean).length})
            </button>

            {detectedParamNames.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('path')}
                className={`px-3 py-1.5 rounded-lg font-bold transition ${
                  effectiveActiveTab === 'path'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : isDark
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                Path Params ({detectedParamNames.length})
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('auth')}
              className={`px-3 py-1.5 rounded-lg font-bold transition ${
                effectiveActiveTab === 'auth'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              Auth ({authMode === 'NONE' ? 'None' : authMode === 'JWT' ? 'JWT' : 'Bearer'})
            </button>
          </div>
        </div>

        {/* Tab Contents Surface */}
        <div className="p-3">
          {/* BODY TAB */}
          {effectiveActiveTab === 'body' && (
            <JsonCodeEditor
              value={body}
              onChange={onChangeBody}
              sampleAvailable={Boolean(sampleRequest)}
              onLoadSample={() => onChangeBody?.(sampleRequest)}
              isDark={isDark}
            />
          )}

          {/* QUERY PARAMS TAB */}
          {effectiveActiveTab === 'query' && (
            <div className="space-y-2">
              <div className={`flex items-center justify-between text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                <span>URL Query Parameters</span>
                <button
                  type="button"
                  onClick={() => handleKvAdd(onChangeQueryParams, queryParams)}
                  className={`px-2 py-1 rounded text-xs font-semibold flex items-center gap-1 transition ${
                    isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-300' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  <Plus className="w-3 h-3 text-emerald-500" /> Add Parameter
                </button>
              </div>

              <div className={`rounded-xl overflow-hidden border font-mono text-xs ${
                isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50/50'
              }`}>
                {Object.entries(queryParams).map(([k, v], idx) => (
                  <div key={idx} className={`flex items-center p-1.5 gap-2 border-b ${
                    isDark ? 'border-slate-800/60' : 'border-slate-200'
                  }`}>
                    <input
                      type="text"
                      placeholder="key"
                      value={k}
                      onChange={(e) => handleKvChange(onChangeQueryParams, queryParams, e.target.value, v, k)}
                      className={`flex-1 px-2.5 py-1 rounded-lg border focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                        isDark ? 'bg-slate-900 border-slate-800 text-slate-200 placeholder-slate-600' : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400'
                      }`}
                    />
                    <input
                      type="text"
                      placeholder="value"
                      value={v}
                      onChange={(e) => handleKvChange(onChangeQueryParams, queryParams, k, e.target.value)}
                      className={`flex-1 px-2.5 py-1 rounded-lg border focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                        isDark ? 'bg-slate-900 border-slate-800 text-slate-200 placeholder-slate-600' : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => handleKvRemove(onChangeQueryParams, queryParams, k)}
                      className="p-1 rounded text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                {Object.keys(queryParams).length === 0 && (
                  <div className={`p-4 text-center text-xs ${isDark ? 'text-slate-600' : 'text-slate-500'}`}>
                    No query parameters configured.{' '}
                    <button
                      type="button"
                      onClick={() => handleKvAdd(onChangeQueryParams, queryParams)}
                      className="text-emerald-500 hover:text-emerald-600 underline font-semibold"
                    >
                      Add one
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* HEADERS TAB */}
          {effectiveActiveTab === 'headers' && (
            <div className="space-y-2">
              <div className={`flex items-center justify-between text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                <span>Request Headers</span>
                <button
                  type="button"
                  onClick={() => handleKvAdd(onChangeHeaders, headers)}
                  className={`px-2 py-1 rounded text-xs font-semibold flex items-center gap-1 transition ${
                    isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-300' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  <Plus className="w-3 h-3 text-emerald-500" /> Add Header
                </button>
              </div>

              <div className={`rounded-xl overflow-hidden border font-mono text-xs ${
                isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50/50'
              }`}>
                {Object.entries(headers).map(([k, v], idx) => (
                  <div key={idx} className={`flex items-center p-1.5 gap-2 border-b ${
                    isDark ? 'border-slate-800/60' : 'border-slate-200'
                  }`}>
                    <input
                      type="text"
                      placeholder="Header-Name"
                      value={k}
                      onChange={(e) => handleKvChange(onChangeHeaders, headers, e.target.value, v, k)}
                      className={`flex-1 px-2.5 py-1 rounded-lg border focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                        isDark ? 'bg-slate-900 border-slate-800 text-slate-200 placeholder-slate-600' : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400'
                      }`}
                    />
                    <input
                      type="text"
                      placeholder="Value"
                      value={v}
                      onChange={(e) => handleKvChange(onChangeHeaders, headers, k, e.target.value)}
                      className={`flex-1 px-2.5 py-1 rounded-lg border focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                        isDark ? 'bg-slate-900 border-slate-800 text-slate-200 placeholder-slate-600' : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => handleKvRemove(onChangeHeaders, headers, k)}
                      className="p-1 rounded text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                {Object.keys(headers).length === 0 && (
                  <div className={`p-4 text-center text-xs ${isDark ? 'text-slate-600' : 'text-slate-500'}`}>
                    No custom headers configured.{' '}
                    <button
                      type="button"
                      onClick={() => handleKvAdd(onChangeHeaders, headers)}
                      className="text-emerald-500 hover:text-emerald-600 underline font-semibold"
                    >
                      Add header
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* PATH PARAMS TAB */}
          {effectiveActiveTab === 'path' && (
            <div className="space-y-2">
              <div className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Path Variable Substitutions (e.g. <code className="text-emerald-500 font-bold">/items/&#123;id&#125;</code>)
              </div>

              <div className={`rounded-xl overflow-hidden border font-mono text-xs ${
                isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50/50'
              }`}>
                {detectedParamNames.map((paramName) => (
                  <div key={paramName} className={`flex items-center p-2 gap-3 border-b ${
                    isDark ? 'border-slate-800/60' : 'border-slate-200'
                  }`}>
                    <div className={`w-1/3 font-bold px-2 py-1 rounded border ${
                      isDark ? 'text-emerald-400 bg-slate-900 border-slate-800' : 'text-emerald-800 bg-emerald-50 border-emerald-200'
                    }`}>
                      &#123;{paramName}&#125;
                    </div>
                    <input
                      type="text"
                      placeholder={`Value for ${paramName}`}
                      value={pathParams[paramName] || ''}
                      onChange={(e) => {
                        const updated = { ...pathParams, [paramName]: e.target.value };
                        onChangePathParams?.(updated);
                      }}
                      className={`flex-1 px-3 py-1.5 rounded-lg border focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                        isDark ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-900'
                      }`}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* AUTH TAB */}
          {effectiveActiveTab === 'auth' && (
            <div className="space-y-4 max-w-lg">
              <div className="space-y-2">
                <label className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Authentication Mode</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'NONE', label: 'None' },
                    { id: 'BEARER', label: 'Bearer Token' },
                    { id: 'JWT', label: 'JWT (Auto Forward)' },
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => onChangeAuthMode?.(mode.id)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
                        authMode === mode.id
                          ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
                          : isDark
                          ? 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              {authMode === 'BEARER' && (
                <div className="space-y-1.5 animate-in fade-in">
                  <label className={`text-xs font-bold flex items-center justify-between ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    <span>Bearer Token (Forwarded in-memory only)</span>
                    <span className="text-[10px] text-amber-500 font-semibold">Never persisted to disk</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showBearer ? 'text' : 'password'}
                      value={bearerToken}
                      onChange={(e) => onChangeBearerToken?.(e.target.value)}
                      placeholder="eyJhbGciOiJIUzI1NiIs..."
                      className={`w-full pl-3 pr-10 py-2 rounded-xl border text-xs font-mono focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                        isDark ? 'bg-slate-950 border-slate-800 text-white placeholder-slate-600' : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowBearer(!showBearer)}
                      className={`absolute right-2.5 top-2.5 ${isDark ? 'text-slate-400 hover:text-white' : 'text-slate-400 hover:text-slate-700'}`}
                    >
                      {showBearer ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {authMode === 'JWT' && (
                <div className={`p-3 rounded-xl border text-xs leading-relaxed animate-in fade-in flex items-start gap-2.5 ${
                  isDark ? 'bg-emerald-950/40 border-emerald-800/40 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                }`}>
                  <Shield className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className={`block font-semibold mb-0.5 ${isDark ? 'text-white' : 'text-emerald-900'}`}>Secure JWT Session Forwarding</strong>
                    The backend execution gateway will forward your current authenticated session JWT directly to the
                    resolved target environment. The token is never exposed to UI client logs or storage.
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
