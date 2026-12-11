import {
  ArrowRight,
  Check,
  Code,
  Copy,
  Lock,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';

export default function EndpointDocumentationTab({
  documentation,
  isLoading = false,
  onLoadSampleIntoRunner,
  isDark = true,
}) {
  const [copiedSample, setCopiedSample] = useState(false);
  const [copiedResponse, setCopiedResponse] = useState(false);

  if (isLoading) {
    return (
      <div className="p-8 text-center text-slate-500 text-xs animate-pulse">
        Loading endpoint schema and documentation...
      </div>
    );
  }

  if (!documentation) {
    return (
      <div className="p-8 text-center text-slate-500 text-xs">
        Select an endpoint from the left registry sidebar to view its interactive schema and documentation.
      </div>
    );
  }

  const {
    name,
    category,
    method,
    path,
    description,
    authRequired,
    requiredPermissions = [],
    sampleRequest,
    sampleResponse,
  } = documentation;

  const pathParameters = documentation.pathParams || documentation.pathParameters || [];
  const queryParameters = documentation.queryParams || documentation.queryParameters || [];
  const headersList = documentation.headers || [];
  const errorResponsesList = documentation.possibleErrorResponses || documentation.errorResponses || [];

  const copyText = (text, setFn) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setFn(true);
    setTimeout(() => setFn(false), 2000);
  };

  return (
    <div className={`rounded-2xl border p-5 space-y-6 text-xs ${
      isDark ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-white border-slate-200 text-slate-700 shadow-xs'
    }`}>
      {/* Title & Metadata Header */}
      <div className={`flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b ${
        isDark ? 'border-slate-800' : 'border-slate-200'
      }`}>
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
              isDark ? 'bg-slate-800 text-slate-400 border-slate-700' : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}>
              {category || 'General'}
            </span>
            <span
              className={`text-[10px] font-black uppercase font-mono px-2 py-0.5 rounded border ${
                method === 'GET'
                  ? isDark ? 'bg-blue-950 text-blue-400 border-blue-600/30' : 'bg-blue-50 text-blue-700 border-blue-200'
                  : method === 'POST'
                  ? isDark ? 'bg-emerald-950 text-emerald-400 border-emerald-600/30' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : method === 'PUT'
                  ? isDark ? 'bg-amber-950 text-amber-400 border-amber-600/30' : 'bg-amber-50 text-amber-700 border-amber-200'
                  : method === 'DELETE'
                  ? isDark ? 'bg-rose-950 text-rose-400 border-rose-600/30' : 'bg-rose-50 text-rose-700 border-rose-200'
                  : isDark ? 'bg-purple-950 text-purple-400 border-purple-600/30' : 'bg-purple-50 text-purple-700 border-purple-200'
              }`}
            >
              {method}
            </span>
          </div>
          <h2 className={`text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>{name || path}</h2>
          <div className="font-mono text-xs text-emerald-500 font-bold mt-1 select-all">{path}</div>
          {description && <p className={`text-xs mt-2 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>{description}</p>}
        </div>

        {/* Security Summary Pills */}
        <div className="flex flex-col items-start sm:items-end gap-1.5 shrink-0">
          <div className="flex items-center gap-1.5 text-[11px] font-bold">
            {authRequired ? (
              <span className={`px-2 py-0.5 rounded border flex items-center gap-1 ${
                isDark ? 'bg-amber-950/60 border-amber-500/30 text-amber-400' : 'bg-amber-50 border-amber-300 text-amber-800'
              }`}>
                <Lock className="w-3 h-3" /> Auth Required
              </span>
            ) : (
              <span className={`px-2 py-0.5 rounded border ${
                isDark ? 'bg-emerald-950/60 border-emerald-500/30 text-emerald-400' : 'bg-emerald-50 border-emerald-300 text-emerald-800 font-bold'
              }`}>
                Public Access
              </span>
            )}
          </div>

          {requiredPermissions.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {requiredPermissions.map((perm) => (
                <span
                  key={perm}
                  className={`px-2 py-0.5 rounded border font-mono text-[10px] ${
                    isDark ? 'bg-emerald-950/80 border-emerald-500/30 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-800 font-bold'
                  }`}
                >
                  {perm}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Expected Request Headers */}
      {headersList.length > 0 && (
        <div className="space-y-3">
          <h3 className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            Expected Request Headers
          </h3>

          <div className={`rounded-xl overflow-hidden border text-xs font-mono ${
            isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50/50'
          }`}>
            <table className="w-full text-left">
              <thead className={`text-[11px] border-b ${
                isDark ? 'bg-slate-900 text-slate-400 border-slate-800' : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}>
                <tr>
                  <th className="px-3 py-2 font-bold">Header</th>
                  <th className="px-3 py-2 font-bold">Required</th>
                  <th className="px-3 py-2 font-bold">Sample Value</th>
                  <th className="px-3 py-2 font-bold">Description</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDark ? 'divide-slate-800/60' : 'divide-slate-200'}`}>
                {headersList.map((hdr) => (
                  <tr key={`hdr-${hdr.name}`} className={isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-100/50'}>
                    <td className="px-3 py-2 text-indigo-400 font-bold">{hdr.name}</td>
                    <td className="px-3 py-2 font-bold">{hdr.required ? <span className="text-rose-400">Yes</span> : <span className="text-slate-500">No</span>}</td>
                    <td className="px-3 py-2 text-amber-300 font-mono text-[11px]">{hdr.sampleValue || '—'}</td>
                    <td className={`px-3 py-2 font-sans ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{hdr.description || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Path & Query Parameters */}
      {(pathParameters.length > 0 || queryParameters.length > 0) && (
        <div className="space-y-4">
          <h3 className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Parameters</h3>

          <div className={`rounded-xl overflow-hidden border text-xs font-mono ${
            isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50/50'
          }`}>
            <table className="w-full text-left">
              <thead className={`text-[11px] border-b ${
                isDark ? 'bg-slate-900 text-slate-400 border-slate-800' : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}>
                <tr>
                  <th className="px-3 py-2 font-bold">Parameter</th>
                  <th className="px-3 py-2 font-bold">In</th>
                  <th className="px-3 py-2 font-bold">Type</th>
                  <th className="px-3 py-2 font-bold">Required</th>
                  <th className="px-3 py-2 font-bold">Description</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDark ? 'divide-slate-800/60' : 'divide-slate-200'}`}>
                {pathParameters.map((param) => (
                  <tr key={`path-${param.name}`} className={isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-100/50'}>
                    <td className="px-3 py-2 text-emerald-500 font-bold">{param.name}</td>
                    <td className="px-3 py-2 text-slate-400">path</td>
                    <td className="px-3 py-2 text-amber-500">{param.type || 'string'}</td>
                    <td className="px-3 py-2 text-rose-500 font-bold">Yes</td>
                    <td className={`px-3 py-2 font-sans ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{param.description || '-'}</td>
                  </tr>
                ))}
                {queryParameters.map((param) => (
                  <tr key={`query-${param.name}`} className={isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-100/50'}>
                    <td className="px-3 py-2 text-emerald-500 font-bold">{param.name}</td>
                    <td className="px-3 py-2 text-slate-400">query</td>
                    <td className="px-3 py-2 text-amber-500">{param.type || 'string'}</td>
                    <td className="px-3 py-2 text-slate-500">{param.required ? 'Yes' : 'No'}</td>
                    <td className={`px-3 py-2 font-sans ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{param.description || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sample Request Payload */}
      {sampleRequest && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              <Code className="w-3.5 h-3.5 text-emerald-500" /> Sample Request Body
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => copyText(sampleRequest, setCopiedSample)}
                className={`px-2 py-1 rounded text-xs font-semibold flex items-center gap-1 transition ${
                  isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-300' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                }`}
              >
                {copiedSample ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                Copy Sample
              </button>
              {onLoadSampleIntoRunner && (
                <button
                  type="button"
                  onClick={() => onLoadSampleIntoRunner(sampleRequest)}
                  className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1 transition shadow-xs"
                >
                  <ArrowRight className="w-3 h-3" /> Load in Runner
                </button>
              )}
            </div>
          </div>

          <pre className={`p-3 rounded-xl border font-mono text-xs overflow-x-auto ${
            isDark ? 'bg-slate-950 border-slate-800 text-emerald-300' : 'bg-slate-50 border-slate-200 text-slate-800'
          }`}>
            {sampleRequest}
          </pre>
        </div>
      )}

      {/* Sample Response Payload */}
      {sampleResponse && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              <Sparkles className="w-3.5 h-3.5 text-emerald-500" /> Sample Response (200 OK)
            </span>
            <button
              type="button"
              onClick={() => copyText(sampleResponse, setCopiedResponse)}
              className={`px-2 py-1 rounded text-xs font-semibold flex items-center gap-1 transition ${
                isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-300' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
              }`}
            >
              {copiedResponse ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
              Copy Response
            </button>
          </div>

          <pre className={`p-3 rounded-xl border font-mono text-xs overflow-x-auto ${
            isDark ? 'bg-slate-950 border-slate-800 text-emerald-300/90' : 'bg-slate-50 border-slate-200 text-slate-800'
          }`}>
            {sampleResponse}
          </pre>
        </div>
      )}

      {/* Standard Error Responses */}
      <div className="space-y-2">
        <h3 className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Possible Error Codes</h3>
        <div className={`rounded-xl overflow-hidden border text-xs font-mono ${
          isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50/50'
        }`}>
          <table className="w-full text-left">
            <thead className={`text-[11px] border-b ${
              isDark ? 'bg-slate-900 text-slate-400 border-slate-800' : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}>
              <tr>
                <th className="px-3 py-2 font-bold w-20">Code</th>
                <th className="px-3 py-2 font-bold">Error Type</th>
                <th className="px-3 py-2 font-bold">Reason</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-slate-800/60' : 'divide-slate-200'}`}>
              {errorResponsesList.length > 0 ? (
                errorResponsesList.map((err) => (
                  <tr key={`err-${err.status}-${err.code}`} className={isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-100/50'}>
                    <td className={`px-3 py-2 font-bold ${err.status >= 500 ? 'text-rose-500' : 'text-amber-500'}`}>{err.status}</td>
                    <td className={isDark ? 'px-3 py-2 text-slate-300' : 'px-3 py-2 text-slate-700'}>{err.code}</td>
                    <td className="px-3 py-2 text-slate-400 font-sans">{err.description}</td>
                  </tr>
                ))
              ) : (
                <>
                  <tr className={isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-100/50'}>
                    <td className="px-3 py-2 text-amber-500 font-bold">400</td>
                    <td className={isDark ? 'px-3 py-2 text-slate-300' : 'px-3 py-2 text-slate-700'}>INVALID_JSON / VALIDATION_FAILED</td>
                    <td className="px-3 py-2 text-slate-500 font-sans">Malformed JSON payload or missing required fields</td>
                  </tr>
                  <tr className={isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-100/50'}>
                    <td className="px-3 py-2 text-amber-500 font-bold">401</td>
                    <td className={isDark ? 'px-3 py-2 text-slate-300' : 'px-3 py-2 text-slate-700'}>UNAUTHORIZED</td>
                    <td className="px-3 py-2 text-slate-500 font-sans">Missing or expired authentication token</td>
                  </tr>
                  <tr className={isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-100/50'}>
                    <td className="px-3 py-2 text-rose-500 font-bold">403</td>
                    <td className={isDark ? 'px-3 py-2 text-slate-300' : 'px-3 py-2 text-slate-700'}>FORBIDDEN / SSRF_BLOCKED</td>
                    <td className="px-3 py-2 text-slate-500 font-sans">Insufficient role permissions or blocked cloud metadata IP</td>
                  </tr>
                  <tr className={isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-100/50'}>
                    <td className="px-3 py-2 text-rose-500 font-bold">404</td>
                    <td className={isDark ? 'px-3 py-2 text-slate-300' : 'px-3 py-2 text-slate-700'}>NOT_FOUND</td>
                    <td className="px-3 py-2 text-slate-500 font-sans">Resource ID does not exist in tenant database</td>
                  </tr>
                  <tr className={isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-100/50'}>
                    <td className="px-3 py-2 text-rose-500 font-bold">502</td>
                    <td className={isDark ? 'px-3 py-2 text-slate-300' : 'px-3 py-2 text-slate-700'}>UNREACHABLE_HOST</td>
                    <td className="px-3 py-2 text-slate-500 font-sans">Target environment host is unreachable or connection refused</td>
                  </tr>
                  <tr className={isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-100/50'}>
                    <td className="px-3 py-2 text-rose-500 font-bold">504</td>
                    <td className={isDark ? 'px-3 py-2 text-slate-300' : 'px-3 py-2 text-slate-700'}>GATEWAY_TIMEOUT</td>
                    <td className="px-3 py-2 text-slate-500 font-sans">Target environment failed to respond within 15 seconds</td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
