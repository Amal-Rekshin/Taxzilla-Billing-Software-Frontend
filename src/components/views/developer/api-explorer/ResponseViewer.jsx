import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Code,
  Copy,
  HardDrive,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';

export default function ResponseViewer({ response, isExecuting = false, isDark = true }) {
  const [activeTab, setActiveTab] = useState('pretty'); // pretty, raw, preview, headers
  const [copied, setCopied] = useState(false);

  const status = response?.status;
  const isError = response?.isError || (status != null && status >= 400);
  const isDemo = response?.headers && (response.headers['X-Demo-Mode'] === 'true' || response.headers['x-demo-mode'] === 'true');
  const durationMs = response?.durationMs ?? 0;
  const sizeBytes = response?.sizeBytes ?? (response?.body ? response.body.length : 0);
  const formattedSize = sizeBytes > 1024 ? `${(sizeBytes / 1024).toFixed(2)} KB` : `${sizeBytes} B`;

  const copyToClipboard = () => {
    if (!response?.body) return;
    navigator.clipboard.writeText(response.body);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Helper to determine status color
  const getStatusColor = (s) => {
    if (!s) return isDark ? 'bg-slate-800 text-slate-400 border-slate-700' : 'bg-slate-100 text-slate-600 border-slate-200';
    if (s >= 200 && s < 300) return isDark ? 'bg-emerald-950/80 text-emerald-400 border-emerald-500/40' : 'bg-emerald-50 text-emerald-800 border-emerald-300 font-bold';
    if (s >= 300 && s < 400) return isDark ? 'bg-blue-950/80 text-blue-400 border-blue-500/40' : 'bg-blue-50 text-blue-800 border-blue-300 font-bold';
    if (s >= 400 && s < 500) return isDark ? 'bg-amber-950/80 text-amber-400 border-amber-500/40' : 'bg-amber-50 text-amber-800 border-amber-300 font-bold';
    return isDark ? 'bg-rose-950/80 text-rose-400 border-rose-500/40' : 'bg-rose-50 text-rose-800 border-rose-300 font-bold';
  };

  // Helper to format JSON nicely
  const getFormattedJson = () => {
    if (!response?.body) return '';
    try {
      const parsed = JSON.parse(response.body);
      return JSON.stringify(parsed, null, 2);
    } catch {
      return response.body;
    }
  };

  return (
    <div className={`flex flex-col h-full min-w-0 w-full rounded-2xl overflow-hidden border ${
      isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
    }`}>
      {/* Response Header Bar */}
      <div className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${
        isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50/70 border-slate-200'
      }`}>
        <div className="flex items-center gap-3">
          <span className={`text-xs font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>Response</span>

          {status != null && (
            <span
              className={`text-xs font-mono font-bold px-2 py-0.5 rounded-lg border flex items-center gap-1.5 ${getStatusColor(
                status
              )}`}
            >
              {isError ? <AlertCircle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              {status} {status === 200 ? 'OK' : status === 201 ? 'CREATED' : isError ? 'ERROR' : ''}
            </span>
          )}

          {isDemo && (
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 ${
              isDark ? 'bg-amber-950/80 border-amber-500/40 text-amber-400' : 'bg-amber-50 border-amber-300 text-amber-800 font-bold'
            }`}>
              <Sparkles className="w-3 h-3 text-amber-500" /> Demo Response
            </span>
          )}

          {response && (
            <>
              <span className={`text-xs flex items-center gap-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                <Clock className="w-3 h-3 text-slate-400" /> {durationMs} ms
              </span>
              <span className={`text-xs flex items-center gap-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                <HardDrive className="w-3 h-3 text-slate-400" /> {formattedSize}
              </span>
            </>
          )}
        </div>

        {/* Tab Controls & Copy Action */}
        <div className="flex items-center gap-2">
          {response && (
            <div className={`flex rounded-lg p-0.5 text-xs ${
              isDark ? 'bg-slate-900 border border-slate-800' : 'bg-slate-100 border border-slate-200'
            }`}>
              <button
                type="button"
                onClick={() => setActiveTab('pretty')}
                className={`px-2.5 py-1 rounded-md font-semibold transition ${
                  activeTab === 'pretty'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : isDark
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pretty
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('raw')}
                className={`px-2.5 py-1 rounded-md font-semibold transition ${
                  activeTab === 'raw'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : isDark
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Raw
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('preview')}
                className={`px-2.5 py-1 rounded-md font-semibold transition ${
                  activeTab === 'preview'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : isDark
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Preview
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('headers')}
                className={`px-2.5 py-1 rounded-md font-semibold transition ${
                  activeTab === 'headers'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : isDark
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Headers ({response.headers ? Object.keys(response.headers).length : 0})
              </button>
            </div>
          )}

          {response?.body && (
            <button
              type="button"
              onClick={copyToClipboard}
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 shadow-xs'
              }`}
              title="Copy Response Body"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Main Response Content Surface */}
      <div className={`flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-4 font-mono text-xs ${
        isDark ? 'bg-slate-950 text-slate-200' : 'bg-slate-50/70 text-slate-800'
      }`}>
        {isExecuting && (
          <div className={`h-full min-h-[160px] flex flex-col items-center justify-center gap-2 ${
            isDark ? 'text-slate-400' : 'text-slate-600'
          }`}>
            <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-semibold">Executing request through gateway...</span>
          </div>
        )}

        {!isExecuting && !response && (
          <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center gap-1.5">
            <Code className={`w-8 h-8 ${isDark ? 'text-slate-500' : 'text-slate-400'}`} />
            <div className={`text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Ready to Send</div>
            <div className={`text-[11px] max-w-sm ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Configure parameters or load a sample above, then click Send Request to inspect real response status, headers, and payload.
            </div>
          </div>
        )}

        {!isExecuting && response && (
          <>
            {activeTab === 'pretty' && (
              <pre
                style={{ overflowWrap: 'anywhere', wordBreak: 'break-all' }}
                className={`w-full max-w-full min-w-0 whitespace-pre-wrap break-all [overflow-wrap:anywhere] text-left leading-relaxed rounded-xl p-3 ${
                  isDark
                    ? 'text-emerald-300 selection:bg-emerald-900 selection:text-white'
                    : 'bg-white border border-slate-200 text-emerald-800 selection:bg-emerald-100 selection:text-emerald-950'
                }`}
              >
                {getFormattedJson()}
              </pre>
            )}

            {activeTab === 'raw' && (
              <pre
                style={{ overflowWrap: 'anywhere', wordBreak: 'break-all' }}
                className={`w-full max-w-full min-w-0 whitespace-pre-wrap break-all [overflow-wrap:anywhere] text-left leading-relaxed rounded-xl p-3 ${
                  isDark
                    ? 'text-slate-300 selection:bg-slate-800 selection:text-white'
                    : 'bg-white border border-slate-200 text-slate-800 selection:bg-slate-200 selection:text-slate-950'
                }`}
              >
                {response.body || '(Empty body)'}
              </pre>
            )}

            {activeTab === 'preview' && (
              <div className={`w-full h-full min-h-[240px] bg-white rounded-lg overflow-hidden border ${
                isDark ? 'border-slate-700' : 'border-slate-200'
              }`}>
                {/* HTML Sandboxed inside an iframe to prevent XSS */}
                <iframe
                  title="Response Preview"
                  sandbox="allow-scripts"
                  srcDoc={response.body || '<p style="color:#666;font-family:sans-serif;">No content to preview.</p>'}
                  className="w-full h-full border-none min-h-[240px]"
                />
              </div>
            )}

            {activeTab === 'headers' && (
              <div className={`rounded-xl overflow-hidden border font-mono text-xs ${
                isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-white'
              }`}>
                <table className="w-full text-left">
                  <thead className={`text-[11px] border-b ${
                    isDark ? 'bg-slate-900 text-slate-400 border-slate-800' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}>
                    <tr>
                      <th className="px-3 py-2 font-bold w-1/3">Header</th>
                      <th className="px-3 py-2 font-bold">Value</th>
                    </tr>
                  </thead>
                  <tbody className={isDark ? 'divide-y divide-slate-800/60' : 'divide-y divide-slate-100'}>
                    {response.headers &&
                      Object.entries(response.headers).map(([k, v]) => (
                        <tr key={k} className={isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50'}>
                          <td className={`px-3 py-2 font-bold break-all ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>{k}</td>
                          <td className={`px-3 py-2 break-all ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{String(v)}</td>
                        </tr>
                      ))}
                    {(!response.headers || Object.keys(response.headers).length === 0) && (
                      <tr>
                        <td colSpan={2} className={`px-3 py-4 text-center ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          No headers returned.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
