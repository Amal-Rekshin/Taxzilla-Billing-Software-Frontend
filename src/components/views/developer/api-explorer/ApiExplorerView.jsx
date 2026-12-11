import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Play,
  Terminal,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useInRouterContext, useLocation } from 'react-router-dom';
import api from '../../../../services/api';
import { usePermission } from '../../../auth/PermissionGuards';

import ApiExplorerStatsCards from './ApiExplorerStatsCards';
import EndpointDocumentationTab from './EndpointDocumentationTab';
import EndpointSidebar from './EndpointSidebar';
import EnvironmentManagerModal from './EnvironmentManagerModal';
import ProductionWriteConfirmModal from './ProductionWriteConfirmModal';
import RequestBuilder from './RequestBuilder';
import RequestHistoryDrawer from './RequestHistoryDrawer';
import ResponseViewer from './ResponseViewer';
import PageSectionHeader from '../../../common/PageSectionHeader';

// Router-aware wrapper chosen once per mount (see ErrorPageView), so the body's hook order never changes.
export default function ApiExplorerView(props) {
  return useInRouterContext() ? <ApiExplorerViewInRouter {...props} /> : <ApiExplorerViewBody {...props} location={null} />;
}

function ApiExplorerViewInRouter(props) {
  const location = useLocation();
  return <ApiExplorerViewBody {...props} location={location} />;
}

function ApiExplorerViewBody({ isDark: propIsDark, location }) {
  // Adaptive theming: light theme inside /owner/*, dark console inside /developer/*
  const isDark = propIsDark !== undefined ? propIsDark : (location?.pathname ? !location.pathname.startsWith('/owner') : true);
  const queryClient = useQueryClient();

  // Permission Checks (D7)
  const canExecute = usePermission('api_explorer:execute');
  const canManageEnv = usePermission('api_explorer:manage_environments');
  const canExecuteProdWrite = usePermission('api_explorer:execute_production_write');

  // Navigation State
  const [activeMainTab, setActiveMainTab] = useState('runner'); // runner, docs, history
  const [statsScope, setStatsScope] = useState('REAL'); // REAL, DEMO, ALL

  // Toast Notification State
  const [toast, setToast] = useState(null); // { message, type: 'success' | 'error' | 'info' }
  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 4000);
  }, []);

  // Modals
  const [isEnvModalOpen, setIsEnvModalOpen] = useState(false);
  const [isProdModalOpen, setIsProdModalOpen] = useState(false);

  // Request Builder State (held in memory only)
  const [selectedEndpointId, setSelectedEndpointId] = useState(null);
  const [selectedEnvId, setSelectedEnvId] = useState(null);
  const [method, setMethod] = useState('GET');
  const [path, setPath] = useState('');
  const [pathParams, setPathParams] = useState({});
  const [queryParams, setQueryParams] = useState({});
  const [headers, setHeaders] = useState({});
  const [body, setBody] = useState('');
  const [authMode, setAuthMode] = useState('NONE'); // NONE, BEARER, JWT
  const [bearerToken, setBearerToken] = useState(''); // held strictly in memory (D1, D4)

  // Execution Response State
  const [lastResponse, setLastResponse] = useState(null);
  const [isExecuting, setIsExecuting] = useState(false);

  // 1. Fetch Registry (Categories & Endpoints)
  const { data: registryData, isLoading: registryLoading } = useQuery({
    queryKey: ['apiExplorer', 'registry'],
    queryFn: () => api.dev.apiExplorer.getRegistry(),
  });

  const categories = useMemo(() => registryData?.categories || [], [registryData]);
  const endpoints = useMemo(() => registryData?.endpoints || [], [registryData]);

  // 2. Fetch Environments
  const { data: environments = [], isLoading: _envsLoading } = useQuery({
    queryKey: ['apiExplorer', 'environments'],
    queryFn: () => api.dev.apiExplorer.getEnvironments(),
  });

  const effectiveEnvId = useMemo(() => {
    if (selectedEnvId) return selectedEnvId;
    if (environments.length === 0) return null;
    const defaultEnv =
      environments.find((e) => e.type === 'LOCAL') ||
      environments.find((e) => e.type === 'DEMO') ||
      environments[0];
    return defaultEnv?.id || null;
  }, [environments, selectedEnvId]);

  // 3. Fetch Documentation for Selected Endpoint
  const { data: endpointDocumentation, isLoading: docLoading } = useQuery({
    queryKey: ['apiExplorer', 'doc', selectedEndpointId],
    queryFn: () => (selectedEndpointId ? api.dev.apiExplorer.getEndpointDetail(selectedEndpointId) : null),
    enabled: Boolean(selectedEndpointId),
  });

  // Selected endpoint summary metadata from the registry
  const selectedEndpointSummary = useMemo(() => {
    return endpoints.find((e) => e.id === selectedEndpointId) || null;
  }, [endpoints, selectedEndpointId]);

  // Combined documentation: uses loaded full schema or falls back immediately to registry summary metadata
  const effectiveDocumentation = useMemo(() => {
    if (endpointDocumentation) return endpointDocumentation;
    if (!selectedEndpointSummary) return null;
    return {
      id: selectedEndpointSummary.id,
      name: selectedEndpointSummary.name,
      description: selectedEndpointSummary.description,
      category: selectedEndpointSummary.category,
      method: selectedEndpointSummary.method,
      path: selectedEndpointSummary.path,
      authRequired: selectedEndpointSummary.authRequired,
      requiredPermissions: selectedEndpointSummary.requiredPermissions || [],
      pathParams: [],
      queryParams: [],
      headers: selectedEndpointSummary.authRequired
        ? [{ name: 'Authorization', required: true, description: 'Bearer JWT session token or API Key', sampleValue: 'Bearer <JWT_TOKEN>' }]
        : [],
      sampleRequest: null,
      sampleResponse: null,
      possibleErrorResponses: [],
    };
  }, [endpointDocumentation, selectedEndpointSummary]);

  // Auto-select first endpoint if none is selected
  useEffect(() => {
    if (!selectedEndpointId && endpoints.length > 0) {
      handleSelectEndpoint(endpoints[0]);
    }
  }, [endpoints, selectedEndpointId]);

  // 4. Fetch Aggregate Stats (D3)
  const {
    data: stats,
    isLoading: statsLoading,
    isError: statsError,
    refetch: refetchStats,
  } = useQuery({
    queryKey: ['apiExplorer', 'stats', statsScope],
    queryFn: () => api.dev.apiExplorer.getStats(statsScope),
  });

  // 5. Fetch Request History (D3, D4)
  const {
    data: historyData,
    isLoading: historyLoading,
    refetch: refetchHistory,
  } = useQuery({
    queryKey: ['apiExplorer', 'history'],
    queryFn: () => api.dev.apiExplorer.getHistory({ page: 0, size: 50 }),
  });

  const historyItems = useMemo(() => historyData?.content || [], [historyData]);

  // Select an endpoint from sidebar
  const handleSelectEndpoint = (ep) => {
    setSelectedEndpointId(ep.id);
    setMethod(ep.method);
    setPath(ep.path);
    setPathParams({});
    setQueryParams({});
    setBody('');
    if (ep.authRequired && authMode === 'NONE') {
      setAuthMode('JWT');
    }
  };

  // Populate sample body when doc loads or when user clicks load sample
  const sampleRequestPayload = endpointDocumentation?.sampleRequest || '';

  // Active Environment Object
  const activeEnvironment = useMemo(() => {
    return environments.find((e) => e.id === effectiveEnvId) || null;
  }, [environments, effectiveEnvId]);

  // ─── Execution Handler ───────────────────────────────────────────────────────

  const executeCall = async (confirmedFlag = false) => {
    if (!canExecute) {
      showToast('You lack permission to execute API requests.', 'error');
      return;
    }

    if (!effectiveEnvId) {
      showToast('Please select a target environment first.', 'error');
      return;
    }

    setIsExecuting(true);
    setLastResponse(null);

    try {
      const payload = {
        environmentId: effectiveEnvId,
        method,
        path,
        pathParams,
        query: queryParams,
        headers,
        body: ['POST', 'PUT', 'PATCH'].includes(method) ? body : undefined,
        // Backend enum is NONE | BEARER_TOKEN | JWT_ACCESS_TOKEN and the field is authToken.
        authMode: authMode === 'BEARER' ? 'BEARER_TOKEN' : authMode === 'JWT' ? 'JWT_ACCESS_TOKEN' : 'NONE',
        authToken: authMode === 'BEARER' ? bearerToken : undefined,
        confirmed: confirmedFlag,
      };

      const result = await api.dev.apiExplorer.execute(payload);
      setLastResponse(result);

      if (result.isError) {
        showToast(`Request failed with status ${result.status}`, 'error');
      } else {
        showToast(`Request completed: ${result.status} OK (${result.durationMs}ms)`, 'success');
      }

      // Refresh telemetry & history
      queryClient.invalidateQueries({ queryKey: ['apiExplorer', 'stats'] });
      queryClient.invalidateQueries({ queryKey: ['apiExplorer', 'history'] });
    } catch (err) {
      const errMsg = err?.message || 'Gateway connection error';
      setLastResponse({
        status: 500,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'GATEWAY_ERROR', message: errMsg }, null, 2),
        durationMs: 0,
        sizeBytes: errMsg.length,
        isError: true,
      });
      showToast(errMsg, 'error');
    } finally {
      setIsExecuting(false);
    }
  };

  // Pre-execution validation check & Production write guard
  const handleInitiateSend = () => {
    // Validate JSON if present
    if (body && ['POST', 'PUT', 'PATCH'].includes(method)) {
      try {
        JSON.parse(body);
      } catch {
        showToast('Invalid JSON in request body. Please fix syntax errors first.', 'error');
        return;
      }
    }

    // Check production write guard (D6)
    const isProd = activeEnvironment?.type === 'PRODUCTION';
    const isWrite = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);

    if (isProd && isWrite) {
      if (!canExecuteProdWrite) {
        showToast('Permission api_explorer:execute_production_write is required for production writes.', 'error');
        return;
      }
      setIsProdModalOpen(true);
      return;
    }

    // Otherwise execute immediately
    executeCall(false);
  };

  // Inspect past request from history
  const handleInspectHistory = (historyItem) => {
    setMethod(historyItem.method);
    setPath(historyItem.path);
    if (historyItem.environmentId) {
      setSelectedEnvId(historyItem.environmentId);
    }
    if (historyItem.requestBody) {
      setBody(historyItem.requestBody);
    }
    if (historyItem.queryParams) {
      setQueryParams(historyItem.queryParams);
    }
    if (historyItem.requestHeaders) {
      setHeaders(historyItem.requestHeaders);
    }
    setLastResponse({
      status: historyItem.responseStatus,
      headers: historyItem.responseHeaders,
      body: historyItem.responseBody,
      durationMs: historyItem.durationMs,
      sizeBytes: historyItem.responseSizeBytes,
      isError: historyItem.responseStatus >= 400,
    });
    setActiveMainTab('runner');
    showToast(`Loaded ${historyItem.method} ${historyItem.path} from history`, 'info');
  };

  // Re-run past request from history
  const handleRerunHistory = (historyItem) => {
    handleInspectHistory(historyItem);
    // D4: "Re-run prompts for the token again; it is never recalled from storage."
    if (authMode === 'BEARER' && !bearerToken) {
      showToast('Bearer token is never recalled from storage. Please paste the bearer token in the Auth tab to re-run.', 'info');
      return;
    }
    setTimeout(() => {
      handleInitiateSend();
    }, 200);
  };

  // Reset Demo State (D5)
  const handleResetDemoState = async () => {
    try {
      await api.dev.apiExplorer.resetDemoState();
      showToast('Demo environment in-memory state reset to default fixtures.', 'success');
      refetchStats();
      refetchHistory();
    } catch (err) {
      showToast('Failed to reset demo state: ' + err.message, 'error');
    }
  };

  // Clear History (D3, D4)
  const handleClearHistory = async () => {
    if (!window.confirm('Clear request history? (Aggregate statistics will be preserved)')) return;
    try {
      await api.dev.apiExplorer.clearHistory();
      showToast('Request history cleared.', 'success');
      refetchHistory();
    } catch (err) {
      showToast('Failed to clear history: ' + err.message, 'error');
    }
  };

  // Save / Update Environment
  const handleSaveEnvironment = async (envData) => {
    if (envData.id) {
      await api.dev.apiExplorer.updateEnvironment(envData.id, envData);
      showToast(`Updated environment: ${envData.name}`, 'success');
    } else {
      await api.dev.apiExplorer.createEnvironment(envData);
      showToast(`Created environment: ${envData.name}`, 'success');
    }
    queryClient.invalidateQueries({ queryKey: ['apiExplorer', 'environments'] });
  };

  const handleDeleteEnvironment = async (id) => {
    if (!window.confirm('Delete this environment record?')) return;
    try {
      await api.dev.apiExplorer.deleteEnvironment(id);
      showToast('Environment deleted.', 'success');
      queryClient.invalidateQueries({ queryKey: ['apiExplorer', 'environments'] });
    } catch (err) {
      showToast('Failed to delete environment: ' + err.message, 'error');
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in pb-12">
      {/* Toast Notification */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl border shadow-2xl text-xs animate-in slide-in-from-top ${
          isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900 shadow-xl'
        }`}>
          {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
          {toast.type === 'error' && <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />}
          {toast.type === 'info' && <Terminal className="w-4 h-4 text-emerald-500 shrink-0" />}
          <span className="font-medium">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className={`p-1 rounded ml-2 ${isDark ? 'text-slate-400 hover:text-white' : 'text-slate-400 hover:text-slate-700'}`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Page Header */}
      <PageSectionHeader
        icon={Terminal}
        title="Interactive API Explorer & Gateway Console"
        badge={<>
          <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
              isDark
                ? 'bg-emerald-950/80 border border-emerald-500/40 text-emerald-300'
                : 'bg-emerald-50 border border-emerald-300 text-emerald-800'
            }`}>
              Backend-Mediated (SSRF-Protected)
            </span>
        </>}
        description="Live endpoint registry with interactive request runner, immutable telemetry, and verified production safety."
        tone={isDark ? 'dark' : 'light'}
        actions={<>
          <button
            type="button"
            onClick={() => setActiveMainTab('runner')}
            className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition ${
              activeMainTab === 'runner'
                ? 'bg-emerald-600 text-white shadow-xs'
                : isDark
                ? 'text-slate-400 hover:text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Play className="w-3.5 h-3.5" />
            <span className='text-xs'>Interactive Runner</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveMainTab('docs')}
            className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition ${
              activeMainTab === 'docs'
                ? 'bg-emerald-600 text-white shadow-xs'
                : isDark
                ? 'text-slate-400 hover:text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span className='text-xs'>Documentation</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveMainTab('history')}
            className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition ${
              activeMainTab === 'history'
                ? 'bg-emerald-600 text-white shadow-xs'
                : isDark
                ? 'text-slate-400 hover:text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span className='text-xs'>History</span>
          </button>
        </>}
      />

      {/* Top Telemetry KPI Cards (Section 4) */}
      <ApiExplorerStatsCards
        stats={stats}
        isLoading={statsLoading}
        isError={statsError}
        onRetry={refetchStats}
        scope={statsScope}
        onScopeChange={setStatsScope}
        isDark={isDark}
      />

      {/* Main Workspace Layout */}
      {activeMainTab === 'runner' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Panel: Searchable Category & Endpoint Sidebar (4 cols) */}
          <div className="lg:col-span-4 h-[780px]">
            <EndpointSidebar
              categories={categories}
              endpoints={endpoints}
              selectedEndpointId={selectedEndpointId}
              onSelectEndpoint={handleSelectEndpoint}
              isLoading={registryLoading}
              isDark={isDark}
            />
          </div>

          {/* Right Panel: Request Builder (Top) + Response Viewer (Bottom) (8 cols) */}
          <div className="lg:col-span-8 min-w-0 space-y-4">
            <RequestBuilder
              environments={environments}
              selectedEnvId={effectiveEnvId}
              onSelectEnv={setSelectedEnvId}
              onResetDemo={handleResetDemoState}
              onOpenEnvManager={() => setIsEnvModalOpen(true)}
              canManageEnv={canManageEnv}
              method={method}
              onChangeMethod={setMethod}
              path={path}
              onChangePath={setPath}
              pathParams={pathParams}
              onChangePathParams={setPathParams}
              queryParams={queryParams}
              onChangeQueryParams={setQueryParams}
              headers={headers}
              onChangeHeaders={setHeaders}
              body={body}
              onChangeBody={setBody}
              authMode={authMode}
              onChangeAuthMode={setAuthMode}
              bearerToken={bearerToken}
              onChangeBearerToken={setBearerToken}
              sampleRequest={sampleRequestPayload}
              onSend={handleInitiateSend}
              isExecuting={isExecuting}
              isDark={isDark}
            />

            <div className="h-[360px] min-w-0">
              <ResponseViewer response={lastResponse} isExecuting={isExecuting} isDark={isDark} />
            </div>
          </div>
        </div>
      )}

      {/* Documentation View Tab */}
      {activeMainTab === 'docs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-4 h-[750px]">
            <EndpointSidebar
              categories={categories}
              endpoints={endpoints}
              selectedEndpointId={selectedEndpointId}
              onSelectEndpoint={handleSelectEndpoint}
              isLoading={registryLoading}
              isDark={isDark}
            />
          </div>
          <div className="lg:col-span-8 min-w-0">
            <EndpointDocumentationTab
              documentation={effectiveDocumentation}
              isLoading={docLoading && !effectiveDocumentation}
              onLoadSampleIntoRunner={(sample) => {
                setBody(sample);
                setActiveMainTab('runner');
                showToast('Loaded sample into Request Builder', 'info');
              }}
              isDark={isDark}
            />
          </div>
        </div>
      )}

      {/* History View Tab */}
      {activeMainTab === 'history' && (
        <RequestHistoryDrawer
          historyItems={historyItems}
          isLoading={historyLoading}
          onInspect={handleInspectHistory}
          onRerun={handleRerunHistory}
          onClearHistory={handleClearHistory}
          onRefresh={refetchHistory}
          isDark={isDark}
        />
      )}

      {/* Environment Management Modal */}
      <EnvironmentManagerModal
        isOpen={isEnvModalOpen}
        onClose={() => setIsEnvModalOpen(false)}
        environments={environments}
        onSaveEnvironment={handleSaveEnvironment}
        onDeleteEnvironment={handleDeleteEnvironment}
        isDark={isDark}
      />

      {/* Production Write Confirmation Modal (D6) */}
      <ProductionWriteConfirmModal
        isOpen={isProdModalOpen}
        onClose={() => setIsProdModalOpen(false)}
        onConfirm={() => executeCall(true)}
        method={method}
        fullUrl={`${activeEnvironment?.baseUrl || ''}${path}`}
        isDark={isDark}
      />
    </div>
  );
}
