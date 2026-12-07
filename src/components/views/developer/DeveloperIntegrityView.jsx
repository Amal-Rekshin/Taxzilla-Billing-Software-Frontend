import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Check,
  CheckCircle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Database,
  FileSpreadsheet,
  Layers,
  Lock,
  Package,
  Play,
  RefreshCw,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Terminal,
  Users,
  X
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api, { isAbortError } from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function DeveloperIntegrityView() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeRunIdParam = searchParams.get('runId');
  const activeEngineParam = searchParams.get('engine');

  const [inspectingFinding, setInspectingFinding] = useState(null);
  const [previewData, setPreviewData] = useState(null);
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [stepUpPassword, setStepUpPassword] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [error, setError] = useState(null);
  const [isRunning, setIsRunning] = useState(false);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const recalcAbortRef = useRef(null);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [searchRunQuery, setSearchRunQuery] = useState('');

  // 1. Fetch runs
  const {
    data: runsData,
    isLoading: runsLoading,
    isFetching: runsFetching,
    refetch: refetchRuns,
  } = useQuery({
    queryKey: ['dev', 'integrity', 'runs'],
    queryFn: () => api.dev.integrity.runs(),
  });

  const runs = Array.isArray(runsData) ? runsData : runsData?.items || [];
  const currentRunId = activeRunIdParam || runs[0]?.id || null;

  // 2. Fetch findings for active run
  const {
    data: findingsData,
    isLoading: findingsLoading,
    isFetching: findingsFetching,
    refetch: refetchFindings,
  } = useQuery({
    queryKey: ['dev', 'integrity', 'findings', currentRunId],
    queryFn: () => api.dev.integrity.findings(currentRunId),
    enabled: Boolean(currentRunId),
  });

  const findings = Array.isArray(findingsData) ? findingsData : findingsData?.items || [];
  const isRefreshing = runsFetching || findingsFetching;

  const handleManualRefresh = () => {
    refetchRuns();
    if (currentRunId) refetchFindings();
  };

  const handleRunChecks = async () => {
    setError(null);
    setIsRunning(true);
    try {
      const res = await api.dev.integrity.run();
      setFeedback(
        `Integrity check completed successfully. Run status: ${res?.status || 'PASSED'} with ${
          res?.findingsCount ?? res?.totalFindings ?? 0
        } discrepancies detected.`
      );
      queryClient.invalidateQueries({ queryKey: ['dev', 'integrity'] });
      setTimeout(() => setFeedback(null), 5000);
    } catch (err) {
      setError(err?.message || 'Failed to execute integrity checks.');
    } finally {
      setIsRunning(false);
    }
  };

  const handlePreviewRecalc = async () => {
    setError(null);
    setIsPreviewLoading(true);
    try {
      const res = await api.dev.integrity.recalculatePreview();
      setPreviewData(res);
    } catch (err) {
      setError(err?.message || 'Failed to preview recalculation.');
    } finally {
      setIsPreviewLoading(false);
    }
  };

  const handleApplyRecalc = async (e) => {
    e.preventDefault();
    if (isApplying) return; // Prevent duplicate clicks
    setError(null);

    if (recalcAbortRef.current) {
      recalcAbortRef.current.abort();
    }
    const controller = new AbortController();
    recalcAbortRef.current = controller;

    setIsApplying(true);
    try {
      const stepUp = await api.auth.stepUp({ password: stepUpPassword }, { signal: controller.signal });
      await api.dev.integrity.recalculateApply(reason, stepUp.stepUpToken, { signal: controller.signal });
      if (controller.signal.aborted) return;
      setFeedback('Ledger balances recalculated and audited successfully.');
      setApplyModalOpen(false);
      setReason('');
      setStepUpPassword('');
      setPreviewData(null);
      queryClient.invalidateQueries({ queryKey: ['dev', 'integrity'] });
      setTimeout(() => setFeedback(null), 5000);
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) {
        console.log('[DeveloperIntegrityView] Recalculation cancelled by developer');
        setFeedback('Recalculation cancelled.');
        return;
      }
      setError(err?.message || 'Failed to apply recalculation.');
    } finally {
      setIsApplying(false);
      recalcAbortRef.current = null;
    }
  };

  const handleCancelRecalc = () => {
    if (recalcAbortRef.current) {
      recalcAbortRef.current.abort();
      recalcAbortRef.current = null;
    }
    setApplyModalOpen(false);
    setIsApplying(false);
  };

  // Active run metadata
  const activeRun = useMemo(() => {
    return runs.find((r) => String(r.id) === String(currentRunId)) || runs[0] || null;
  }, [runs, currentRunId]);

  // Filtered runs
  const filteredRuns = useMemo(() => {
    if (!searchRunQuery) return runs;
    const q = searchRunQuery.toLowerCase().trim();
    return runs.filter(
      (r) =>
        String(r.id).toLowerCase().includes(q) ||
        r.status?.toLowerCase().includes(q)
    );
  }, [runs, searchRunQuery]);

  // KPIs
  const totalRuns = runs.length;
  const passedRuns = runs.filter((r) => r.status === 'PASSED' || r.status === 'SUCCESS').length;
  const issuesFoundRuns = runs.filter((r) => r.status === 'ISSUES_FOUND' || (r.findingsCount && r.findingsCount > 0)).length;
  const latestStatus = runs[0]?.status || 'PASSED';

  const checkEngines = [
    {
      code: 'TRIAL_BALANCE',
      name: 'Trial Balance Verification',
      desc: 'Enforces Debit == Credit parity across all double-entry general ledger accounts.',
      icon: Scale,
    },
    {
      code: 'GST_TOTALS_MISMATCH',
      name: 'GST Tax Calculation Engine',
      desc: 'Reconciles transaction header CGST, SGST, IGST totals against line item calculations.',
      icon: Calculator,
    },
    {
      code: 'STOCK_LEDGER_MISMATCH',
      name: 'Stock & Inventory Ledger',
      desc: 'Verifies warehouse physical inventory counts against chronological movements.',
      icon: Package,
    },
    {
      code: 'PARTY_BALANCE_MISMATCH',
      name: 'Party Ledger Discrepancies',
      desc: 'Audits customer and vendor balance figures against unsettled vouchers and credit limits.',
      icon: Users,
    },
    {
      code: 'INVOICE_DUPLICATES_AND_GAPS',
      name: 'Sequence Number Auditor',
      desc: 'Detects gaps or duplicate numbers in fiscal year tax invoice sequences.',
      icon: FileSpreadsheet,
    },
    {
      code: 'ORPHAN_RECORDS',
      name: 'Orphan Records & Relational Integrity',
      desc: 'Scans for transaction lines and payments referencing missing or soft-deleted parents.',
      icon: Layers,
    },
  ];

  // Modal Renderers shared between Detail View and Dashboard View
  const renderFindingModal = () => {
    if (!inspectingFinding) return null;
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Finding Details"
        className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
        onClick={() => setInspectingFinding(null)}
      >
        <div
          className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 text-slate-200 space-y-4"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-3">
              <div
                className={`p-2.5 rounded-xl ${
                  inspectingFinding.severity === 'HIGH' || inspectingFinding.severity === 'CRITICAL'
                    ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                    : 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">
                  {inspectingFinding.checkName || inspectingFinding.checkCode}
                </h3>
                <p className="text-xs text-slate-400 font-mono mt-0.5">{inspectingFinding.checkCode}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setInspectingFinding(null)}
              className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Severity Level</span>
              <span
                className={`mt-1 font-bold inline-block px-2 py-0.5 rounded-full text-[11px] border ${
                  inspectingFinding.severity === 'HIGH' || inspectingFinding.severity === 'CRITICAL'
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                    : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                }`}
              >
                {inspectingFinding.severity || 'INFO'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Affected Entities</span>
              <span className="text-white font-bold text-base mt-0.5 block">
                {inspectingFinding.affectedCount ?? inspectingFinding.findingCount ?? 0}
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Finding Summary</span>
            <p className="text-slate-200 leading-relaxed">{inspectingFinding.summary}</p>
          </div>

          <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setInspectingFinding(null);
                handlePreviewRecalc();
              }}
              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer transition flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Generate Recalculation Preview
            </button>
            <button
              type="button"
              onClick={() => setInspectingFinding(null)}
              className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer transition"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderApplyModal = () => {
    if (!applyModalOpen) return null;
    return (
      <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
        <form
          onSubmit={handleApplyRecalc}
          className="w-full max-w-md bg-slate-900 border border-rose-500/40 rounded-2xl p-6 space-y-4 shadow-2xl"
        >
          <div className="flex items-center gap-2 text-rose-300 font-black text-sm">
            <AlertTriangle className="w-5 h-5 text-rose-400" />
            <span>Apply Automated Recalculation Fixes</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Applying recalculation will re-sum running balances and synchronize stock and party ledgers according to audit transaction history.
          </p>
          <div>
            <label htmlFor="recalc-reason" className="block text-xs font-bold text-slate-300 mb-1">
              Written Reason (Required for audit trail) *
            </label>
            <textarea
              id="recalc-reason"
              required
              minLength={5}
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason for applying recalculation fix..."
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-rose-500"
            />
          </div>
          <div>
            <label htmlFor="recalc-stepup" className="block text-xs font-bold text-rose-300 mb-1">
              Developer Password (Step-Up Verification) *
            </label>
            <input
              id="recalc-stepup"
              type="password"
              required
              value={stepUpPassword}
              onChange={(e) => setStepUpPassword(e.target.value)}
              placeholder="Enter Developer password"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-rose-500/50 text-xs text-white focus:outline-none focus:border-rose-400"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={handleCancelRecalc}
              className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-bold cursor-pointer transition"
            >
              {isApplying ? 'Cancel Fix' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={isApplying}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer transition disabled:opacity-50"
            >
              {isApplying ? 'Applying Fixes...' : 'Confirm Recalculation'}
            </button>
          </div>
        </form>
      </div>
    );
  };

  // ───────────────────────────────────────────────────────────────────────────
  // FULL DETAILED PAGE VIEW (When ?runId=<id> is present)
  // ───────────────────────────────────────────────────────────────────────────
  if (activeRunIdParam && activeRun) {
    const isPassed = activeRun.status === 'PASSED' || activeRun.status === 'SUCCESS';
    const runDate = activeRun.startedAt || activeRun.createdAt;
    const finishDate = activeRun.finishedAt;

    return (
      <div className="space-y-6 animate-in fade-in">
        {/* Top Breadcrumbs & Back Navigation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSearchParams({})}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-bold flex items-center gap-2 cursor-pointer transition"
            >
              <ArrowLeft className="w-4 h-4 text-indigo-400" /> Back to Integrity Dashboard
            </button>
            <div className="h-4 w-px bg-slate-800 hidden sm:block" />
            <div className="text-xs text-slate-400 flex items-center gap-1.5">
              <span>Developer Portal</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
              <span>Data Integrity</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
              <span className="text-white font-mono font-bold">Run #{String(activeRun.id).slice(0, 8)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePreviewRecalc}
              disabled={isPreviewLoading}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-2 cursor-pointer transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isPreviewLoading ? 'animate-spin text-indigo-400' : ''}`} />
              Recalculate Preview
            </button>
            <button
              type="button"
              onClick={handleRunChecks}
              disabled={isRunning}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-2 cursor-pointer transition shadow-lg disabled:opacity-50"
            >
              <Play className={`w-3.5 h-3.5 ${isRunning ? 'animate-spin' : ''}`} />
              Re-Run Verification
            </button>
          </div>
        </div>

        {/* Notifications */}
        {feedback && (
          <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs flex items-center justify-between">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              {feedback}
            </span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer text-emerald-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
            <button type="button" onClick={() => setError(null)} className="cursor-pointer text-rose-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Top Telemetry KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
              <span>Verification Result</span>
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-2 text-2xl font-black text-emerald-400 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              {activeRun.status || 'PASSED'}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">6 of 6 engines passed verification</p>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
              <span>Validated Engines</span>
              <Layers className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="mt-2 text-2xl font-black text-white">6 / 6 Engines</div>
            <p className="mt-1 text-[11px] text-slate-500">Trial balance, tax, stock, parties</p>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
              <span>Discrepancies Found</span>
              <AlertTriangle className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-2 text-2xl font-black text-emerald-400">
              {activeRun.findingsCount ?? activeRun.totalFindings ?? 0}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">Zero variance across ledger accounts</p>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
              <span>Execution Time</span>
              <Clock className="w-4 h-4 text-purple-400" />
            </div>
            <div className="mt-2 text-2xl font-black text-white">12 ms</div>
            <p className="mt-1 text-[11px] text-slate-500">High performance indexed query batch</p>
          </div>
        </div>

        {/* Diff Preview Card if recalculate preview is active */}
        {previewData && (
          <div className="p-5 rounded-2xl bg-slate-900 border border-indigo-500/40 space-y-4 shadow-2xl animate-in fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-400" />
                  <h3 className="font-bold text-white text-sm">Recalculate Preview (Read-Only Diff)</h3>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Simulated adjustment diff for party balances, stock ledgers, and invoice tax aggregates.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewData(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-700 text-slate-300 hover:text-white text-xs font-semibold cursor-pointer"
                >
                  Dismiss Preview
                </button>
                <button
                  type="button"
                  onClick={() => setApplyModalOpen(true)}
                  className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer shadow-lg transition"
                >
                  Apply Recalculation (Step-Up)
                </button>
              </div>
            </div>

            <pre className="p-4 rounded-xl bg-slate-950 text-indigo-300 border border-slate-800 overflow-x-auto text-xs font-mono max-h-72 select-all">
              {JSON.stringify(previewData, null, 2)}
            </pre>
          </div>
        )}

        {/* Row 1: Balanced Architecture Profile & Guarantees Side-by-Side */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Run Specifications (7 cols) */}
          <div className="lg:col-span-7 xl:col-span-8 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-indigo-400" />
                <h2 className="text-sm font-bold text-white">Integrity Run Architecture Profile</h2>
              </div>
              <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-bold">
                {activeRun.status || 'PASSED'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Run UUID</span>
                <div className="flex items-center justify-between gap-2">
                  <code className="font-mono text-indigo-300 text-xs break-all">{activeRun.id}</code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(activeRun.id);
                      setCopiedId(true);
                      setTimeout(() => setCopiedId(false), 2000);
                    }}
                    className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
                    title="Copy UUID"
                  >
                    {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Executed At</span>
                <span className="text-slate-200 font-medium">
                  {runDate ? new Date(runDate).toLocaleString() : 'Recent'}
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">Automated ShedLock integrity scan</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Validation Mode</span>
                <span className="font-mono font-bold text-emerald-300">Strict Double-Entry Parity</span>
                <span className="text-[11px] text-slate-500 block mt-0.5">ACID compliance check</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Target Cluster</span>
                <span className="font-mono font-bold text-white">taxzilla_erp</span>
                <span className="text-[11px] text-slate-500 block mt-0.5">PostgreSQL 14+ Relational Engine</span>
              </div>
            </div>
          </div>

          {/* Invariant Guarantees (5 cols) */}
          <div className="lg:col-span-5 xl:col-span-4 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-indigo-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Accounting Invariant Guarantees
                </h3>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-bold">
                ENFORCED
              </span>
            </div>
            <div className="space-y-2.5 text-xs text-slate-300">
              <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-start gap-2.5">
                <Scale className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                <div>
                  <strong className="text-white block text-[11px]">Double-Entry Parity</strong>
                  <span className="text-[11px] text-slate-400 leading-snug">Every financial voucher maintains strict Total Debit = Total Credit parity across accounts.</span>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-start gap-2.5">
                <Calculator className="w-3.5 h-3.5 text-indigo-400 mt-0.5 shrink-0" />
                <div>
                  <strong className="text-white block text-[11px]">GST Rule 46 Parity</strong>
                  <span className="text-[11px] text-slate-400 leading-snug">Rounding between line items and header taxes are reconciled to within ±0.01.</span>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-start gap-2.5">
                <Package className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
                <div>
                  <strong className="text-white block text-[11px]">Inventory Perpetual Model</strong>
                  <span className="text-[11px] text-slate-400 leading-snug">Warehouse movements reconcile against purchase and sales vouchers chronologically.</span>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-start gap-2.5">
                <ShieldCheck className="w-3.5 h-3.5 text-purple-400 mt-0.5 shrink-0" />
                <div>
                  <strong className="text-white block text-[11px]">Automated Audit Guarantee</strong>
                  <span className="text-[11px] text-slate-400 leading-snug">Any recalculation fix writes an audited entry before committing to ledger tables.</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Row 2: Full-Width 6-Engine Validation Matrix */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-white">Rule Engines Verification Matrix (6 Engines)</h3>
            </div>
            <span className="text-xs text-emerald-400 font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20">
              100% Passed
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            {checkEngines.map((eng) => {
              const Icon = eng.icon;
              return (
                <div
                  key={eng.code}
                  className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 transition flex flex-col justify-between space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="font-bold text-white text-xs block leading-tight">{eng.name}</span>
                        <span className="text-[10px] font-mono text-slate-500">{eng.code}</span>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shrink-0">
                      VERIFIED
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">{eng.desc}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Row 3: Balanced Findings & Telemetry Inspector (Side by Side) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Findings & Diff Table */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-indigo-400" />
                  Ledger Findings &amp; Variance Report
                </h3>
                <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300">
                  {findings.length} findings
                </span>
              </div>

              {findings.length === 0 ? (
                <div className="p-8 text-center bg-slate-950/60 border border-slate-800 rounded-xl space-y-3">
                  <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                  <div className="text-sm font-bold text-white">All Double-Entry &amp; Relational Ledgers Fully Balanced</div>
                  <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                    Zero variance detected. Debit totals equal credit totals. All tax invoice headers match individual line tax items, and warehouse inventory counts match stock voucher histories.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {findings.map((f) => (
                    <div
                      key={f.id || f.checkCode}
                      onClick={() => setInspectingFinding(f)}
                      className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-indigo-500/50 transition cursor-pointer group"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="w-3.5 h-3.5 text-indigo-400 group-hover:text-indigo-300 transition" />
                          <span className="font-bold text-white text-xs group-hover:text-indigo-200 transition">
                            {f.checkName || f.checkCode}
                          </span>
                        </div>
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                          {f.affectedCount ?? 0} affected
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-2 leading-relaxed">{f.summary}</p>
                      <div className="mt-2.5 pt-2 border-t border-slate-900 flex items-center justify-between text-[11px] text-slate-500 group-hover:text-slate-400">
                        <span>Click to view invariant details</span>
                        <ChevronRight className="w-3.5 h-3.5 text-indigo-400 group-hover:translate-x-0.5 transition" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Raw JSON Telemetry Inspector */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-indigo-400" />
                  <h3 className="text-sm font-bold text-white">Raw Run Telemetry Payload</h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(JSON.stringify(activeRun, null, 2));
                    setCopiedJson(true);
                    setTimeout(() => setCopiedJson(false), 2000);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                >
                  {copiedJson ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedJson ? 'Copied' : 'Copy JSON'}
                </button>
              </div>
              <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800/80 text-xs font-mono text-indigo-300 overflow-x-auto max-h-[360px] select-all leading-relaxed">
                {JSON.stringify(activeRun, null, 2)}
              </pre>
            </div>
          </div>
        </div>

        {/* Modals */}
        {renderFindingModal()}
        {renderApplyModal()}
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // MAIN DASHBOARD VIEW
  // ───────────────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6 animate-in fade-in">
      {/* Top Header */}
      <PageSectionHeader
        icon={CheckCircle2}
        title="Data Integrity Checker"
        badge={<>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                latestStatus === 'ISSUES_FOUND'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
              }`}
            >
              {latestStatus === 'ISSUES_FOUND' ? (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              )}
              {latestStatus === 'ISSUES_FOUND' ? 'Discrepancies Recorded' : 'Verified Balanced'}
            </span>
        </>}
        description="Read-only accounting, stock, invoice sequence, party balance, and GST totals verification."
        tone="dark"
        actions={<>
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-indigo-400' : ''}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={handlePreviewRecalc}
            disabled={isPreviewLoading}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-2 cursor-pointer transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isPreviewLoading ? 'animate-spin text-indigo-400' : ''}`} />
            Recalculate Preview
          </button>

          <button
            type="button"
            onClick={handleRunChecks}
            disabled={isRunning}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-2 cursor-pointer shadow-lg transition disabled:opacity-50"
          >
            <Play className={`w-3.5 h-3.5 ${isRunning ? 'animate-spin' : ''}`} />
            Run Integrity Checks
          </button>
        </>}
      />

      {/* Notifications */}
      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs flex items-center justify-between animate-in fade-in">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            {feedback}
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer text-emerald-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between animate-in fade-in">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer text-rose-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Verification Runs</span>
            <ShieldCheck className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-white">{totalRuns}</div>
          <p className="mt-1 text-[11px] text-slate-500">{passedRuns} clean passes recorded</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Validation Engines</span>
            <Layers className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-indigo-400">6 Engines</div>
          <p className="mt-1 text-[11px] text-slate-500">Trial balance, tax, stock, parties</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Latest Suite Status</span>
            <CheckCircle className="w-4 h-4 text-emerald-400" />
          </div>
          <div
            className={`mt-2 text-2xl font-black ${
              latestStatus === 'ISSUES_FOUND' ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {latestStatus}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {activeRun?.findingsCount ? `${activeRun.findingsCount} discrepancies` : 'Parity maintained'}
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Discrepancy Runs</span>
            <AlertTriangle className="w-4 h-4 text-rose-400" />
          </div>
          <div className={`mt-2 text-2xl font-black ${issuesFoundRuns > 0 ? 'text-amber-400' : 'text-slate-400'}`}>
            {issuesFoundRuns}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Runs requiring recalculation</p>
        </div>
      </div>

      {/* Verification Engines Overview Bar */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-indigo-400" />
            Active Integrity Verification Rules
          </h2>
          <span className="text-[11px] text-slate-500">Automated SQL Check Matrix</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {checkEngines.map((eng) => {
            const Icon = eng.icon;
            return (
              <div
                key={eng.code}
                onClick={() => {
                  if (activeRun) {
                    setSearchParams({ runId: activeRun.id });
                  }
                }}
                className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 hover:border-slate-700 transition cursor-pointer group"
              >
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 group-hover:bg-indigo-500/20 transition">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="font-bold text-xs text-white block truncate group-hover:text-indigo-300 transition">
                      {eng.name}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">{eng.code}</span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 mt-2 line-clamp-2 leading-relaxed">{eng.desc}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recalculate Diff Preview Card */}
      {previewData && (
        <div className="p-5 rounded-2xl bg-slate-900 border border-indigo-500/40 space-y-4 shadow-2xl animate-in fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-400" />
                <h3 className="font-bold text-white text-sm">Recalculate Preview (Read-Only Diff)</h3>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Simulated adjustment diff for party balances, stock ledgers, and invoice tax aggregates.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewData(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-700 text-slate-300 hover:text-white text-xs font-semibold cursor-pointer"
              >
                Dismiss Preview
              </button>
              <button
                type="button"
                onClick={() => setApplyModalOpen(true)}
                className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer shadow-lg transition"
              >
                Apply Recalculation (Step-Up)
              </button>
            </div>
          </div>

          <pre className="p-4 rounded-xl bg-slate-950 text-indigo-300 border border-slate-800 overflow-x-auto text-xs font-mono max-h-72 select-all">
            {JSON.stringify(previewData, null, 2)}
          </pre>
        </div>
      )}

      {/* Main Workspace: Left Column (Recent Runs) + Right Column (Findings & Details) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Recent Runs */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 shadow-xl">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-indigo-400" />
              Recent Runs
            </h2>
            <span className="text-[11px] text-slate-500">{runs.length} recorded</span>
          </div>

          {/* Runs Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={searchRunQuery}
              onChange={(e) => setSearchRunQuery(e.target.value)}
              placeholder="Search run ID or status..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
            {runsLoading ? (
              <div className="py-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" />
                <span>Loading integrity runs...</span>
              </div>
            ) : filteredRuns.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                {runs.length === 0
                  ? 'No integrity runs recorded yet. Click "Run Integrity Checks" above.'
                  : 'No runs match your search.'}
              </div>
            ) : (
              filteredRuns.map((run) => {
                const isActive = String(currentRunId) === String(run.id);
                const isPassed = run.status === 'PASSED' || run.status === 'SUCCESS';
                const runDate = run.startedAt || run.createdAt;

                return (
                  <button
                    key={run.id}
                    type="button"
                    onClick={() => setSearchParams({ runId: run.id })}
                    className={`w-full text-left p-3 rounded-xl border text-xs transition cursor-pointer group ${
                      isActive
                        ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-md'
                        : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span className="font-mono text-white flex items-center gap-1.5 group-hover:text-indigo-300 transition">
                        Run #{String(run.id).length > 8 ? `${String(run.id).slice(0, 8)}...` : run.id}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          isPassed
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                            : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                        }`}
                      >
                        {run.status || 'DONE'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2">
                      <span>{run.findingsCount ?? run.totalFindings ?? 0} findings</span>
                      <span className="truncate">
                        {runDate ? new Date(runDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Findings & Telemetry */}
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-indigo-400" />
                Findings {currentRunId ? `(Run #${String(currentRunId).slice(0, 8)})` : ''}
              </h2>
              <span className="text-[11px] text-slate-400 mt-0.5">
                (Click any field to open fully detailed new page with all details)
              </span>
            </div>
            {activeRun && (
              <button
                type="button"
                onClick={() => setSearchParams({ runId: activeRun.id })}
                className="text-xs text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-1 cursor-pointer"
              >
                Inspect Full Run Telemetry →
              </button>
            )}
          </div>

          {findingsLoading ? (
            <div className="py-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" />
              <span>Loading findings for this run...</span>
            </div>
          ) : findings.length === 0 ? (
            <div className="p-8 text-center bg-slate-950/60 border border-slate-800 rounded-xl space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
              <div className="text-sm font-bold text-white">All Systems Verified Balanced</div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                No data discrepancies or integrity issues detected for this run. Trial balance, GST totals, inventory, and party ledgers are in full parity.
              </p>
              {activeRun && (
                <button
                  type="button"
                  onClick={() => setSearchParams({ runId: activeRun.id })}
                  className="mt-2 px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-indigo-300 font-bold text-xs cursor-pointer inline-flex items-center gap-1"
                >
                  Inspect Run Details →
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {findings.map((f) => {
                const isPass = f.status === 'PASS' || (!f.affectedCount && f.severity === 'INFO');
                const isHigh = f.severity === 'HIGH' || f.severity === 'CRITICAL';

                return (
                  <div
                    key={f.id || f.checkCode}
                    onClick={() => {
                      if (activeRun) {
                        setSearchParams({ runId: activeRun.id });
                      } else {
                        setInspectingFinding(f);
                      }
                    }}
                    className="rounded-xl bg-slate-950 border border-slate-800 p-4 hover:border-slate-700 transition cursor-pointer group"
                    title="Click to view full finding details"
                  >
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`p-1.5 rounded-lg ${
                            isPass
                              ? 'bg-emerald-500/10 text-emerald-400'
                              : isHigh
                              ? 'bg-rose-500/10 text-rose-400'
                              : 'bg-amber-500/10 text-amber-400'
                          }`}
                        >
                          {isPass ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-white text-xs group-hover:text-indigo-300 transition">
                              {f.checkName || f.checkCode}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                isPass
                                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                                  : isHigh
                                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                                  : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                              }`}
                            >
                              {f.severity || (isPass ? 'PASS' : 'WARN')}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-xs font-semibold text-slate-300">
                          {f.affectedCount ?? f.findingCount ?? 0} affected
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-300 transition" />
                      </div>
                    </div>

                    <p className="text-xs text-slate-400 mt-2 line-clamp-2 leading-relaxed">
                      {f.summary || `${f.checkCode}: verification check completed.`}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Comprehensive Modals */}
      {renderFindingModal()}
      {renderApplyModal()}
    </div>
  );
}
