import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Info,
  KeyRound,
  Layers,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  Unlock,
  Users,
  GitBranch
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

function TreeNode({
  node,
  depth = 0,
  onEmergencyAction,
  onSelectDetails,
  searchQuery = '',
  expandedMap,
  toggleExpand,
}) {
  const isExpanded = !!expandedMap[node.id];

  const { data: childrenPage, isLoading } = useQuery({
    queryKey: ['dev', 'accountTree', node.id],
    queryFn: () => api.dev.accountTree.list({ parentId: node.id, size: 50 }),
    enabled: isExpanded && node.hasChildren,
  });

  const children = childrenPage?.content || [];

  const matchesSearch =
    !searchQuery ||
    node.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    node.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    node.accountType?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (node.organizationName && node.organizationName.toLowerCase().includes(searchQuery.toLowerCase()));

  return (
    <div className={`border-b border-slate-800/80 last:border-b-0 ${matchesSearch ? '' : 'opacity-40'}`}>
      <div
        className="flex items-center justify-between gap-3 py-3 px-4 hover:bg-slate-800/60 transition group"
        style={{ paddingLeft: `${16 + depth * 24}px` }}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {node.hasChildren ? (
            <button
              type="button"
              onClick={() => toggleExpand(node.id)}
              aria-label={isExpanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
              className="p-1 rounded-lg bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 cursor-pointer transition shrink-0"
            >
              {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          ) : (
            <span className="w-5 shrink-0" />
          )}

          {/* Clicking row opens full detail page */}
          <div
            onClick={() => onSelectDetails(node.id)}
            className="cursor-pointer flex-1 min-w-0 py-1"
            title="Click to view full account details in new page"
          >
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-white text-xs group-hover:text-indigo-300 transition">
                {node.name}
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                L{node.level} · {node.accountType}
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  node.status === 'ACTIVE'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                }`}
              >
                {node.status}
              </span>
              {node.childCount > 0 && (
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-800 text-slate-400">
                  {node.childCount} sub-account{node.childCount > 1 ? 's' : ''}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-400 truncate mt-0.5">
              {node.email}
              {node.organizationName ? ` · ${node.organizationName}` : ''}
              {node.accountType === 'ADMIN' && (
                <span className="ml-2 inline-flex items-center gap-1 text-slate-300 font-semibold">
                  <Users className="w-3 h-3 text-indigo-400" /> {node.userCount} users
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onSelectDetails(node.id)}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-semibold cursor-pointer transition inline-flex items-center gap-1"
            title="View Full Detailed Page"
          >
            <Info className="w-3.5 h-3.5 text-indigo-400" />
            <span className="hidden sm:inline">Details</span>
          </button>
          <button
            type="button"
            onClick={() => onEmergencyAction(node)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
              node.status === 'SUSPENDED'
                ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 border border-emerald-500/30'
                : 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 border border-rose-500/30'
            }`}
          >
            {node.status === 'SUSPENDED' ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>{node.status === 'SUSPENDED' ? 'Emergency Unlock' : 'Emergency Lock'}</span>
          </button>
        </div>
      </div>

      {isExpanded && (
        <div>
          {isLoading ? (
            <div
              className="py-2.5 text-xs text-slate-500 flex items-center gap-2"
              style={{ paddingLeft: `${40 + depth * 24}px` }}
            >
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-slate-500" />
              <span>Loading hierarchy subordinates...</span>
            </div>
          ) : children.length === 0 ? (
            <div
              className="py-2 text-xs text-slate-500 italic"
              style={{ paddingLeft: `${40 + depth * 24}px` }}
            >
              No direct subordinate accounts registered.
            </div>
          ) : (
            children.map((child) => (
              <TreeNode
                key={child.id}
                node={child}
                depth={depth + 1}
                onEmergencyAction={onEmergencyAction}
                onSelectDetails={onSelectDetails}
                searchQuery={searchQuery}
                expandedMap={expandedMap}
                toggleExpand={toggleExpand}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default function DeveloperAccountTreeView() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  // Selected account for Full Detailed Page
  const accountIdParam = searchParams.get('accountId');
  const [selectedAccountId, setSelectedAccountId] = useState(accountIdParam);

  useEffect(() => {
    setSelectedAccountId(searchParams.get('accountId'));
  }, [searchParams]);

  const [expandedMap, setExpandedMap] = useState({});
  const [target, setTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [stepUpPassword, setStepUpPassword] = useState('');
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successBanner, setSuccessBanner] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState(false);

  // Load root nodes
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['dev', 'accountTree', 'root'],
    queryFn: () => api.dev.accountTree.list({ size: 50 }),
  });

  // Load account detail if selected
  const {
    data: accountDetail,
    isLoading: detailLoading,
    refetch: refetchDetail,
    isFetching: detailFetching,
  } = useQuery({
    queryKey: ['dev', 'accountDetail', selectedAccountId],
    queryFn: () => api.dev.accounts.get(selectedAccountId),
    enabled: !!selectedAccountId,
  });

  const roots = data?.content || [];

  const handleSelectAccount = (id) => {
    setSelectedAccountId(id);
    setSearchParams(id ? { accountId: id } : {});
  };

  const handleBackToTree = () => {
    setSelectedAccountId(null);
    setSearchParams({});
  };

  const toggleExpand = (id) => {
    setExpandedMap((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleExpandAll = () => {
    const next = {};
    roots.forEach((r) => {
      next[r.id] = true;
    });
    setExpandedMap(next);
  };

  const handleCollapseAll = () => {
    setExpandedMap({});
  };

  const handleEmergencySubmit = async (e) => {
    e.preventDefault();
    if (!target) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const stepUp = await api.auth.stepUp({ password: stepUpPassword });
      if (target.status === 'SUSPENDED') {
        await api.dev.accounts.emergencyUnlock(target.id, reason, stepUp.stepUpToken);
        setSuccessBanner(`Account "${target.name}" (${target.email}) emergency unlocked successfully.`);
      } else {
        await api.dev.accounts.emergencyLock(target.id, reason, stepUp.stepUpToken);
        setSuccessBanner(`Account "${target.name}" (${target.email}) emergency locked and sessions revoked.`);
      }
      setTarget(null);
      queryClient.invalidateQueries({ queryKey: ['dev', 'accountTree'] });
      queryClient.invalidateQueries({ queryKey: ['dev', 'accountDetail', target.id] });
    } catch (err) {
      setError(err?.message || 'Emergency action failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Top KPIs
  const totalRoots = roots.length;
  const activeRoots = roots.filter((r) => r.status === 'ACTIVE').length;
  const suspendedRoots = roots.filter((r) => r.status === 'SUSPENDED').length;
  const totalSubordinates = roots.reduce((acc, r) => acc + (r.childCount || 0), 0);

  /* ========================================================================
     1. FULL DETAILED PAGE VIEW (When an account is selected)
     ======================================================================== */
  if (selectedAccountId) {
    const acc = accountDetail;

    return (
      <div className="space-y-6 animate-in fade-in">
        {/* Navigation Breadcrumbs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleBackToTree}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Account Tree
            </button>
            <span className="text-slate-600">/</span>
            <span className="text-xs font-bold text-slate-400">Account Details</span>
            <span className="text-slate-600">/</span>
            <span className="text-xs font-bold text-white">{acc?.name || selectedAccountId}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => refetchDetail()}
              disabled={detailFetching}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${detailFetching ? 'animate-spin text-indigo-400' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Success Banner */}
        {successBanner && (
          <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{successBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessBanner(null)}
              className="text-emerald-400 hover:text-white text-xs cursor-pointer font-bold"
            >
              ✕
            </button>
          </div>
        )}

        {detailLoading && !acc ? (
          <div className="p-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <RefreshCw className="w-5 h-5 animate-spin text-indigo-400" />
            <span>Loading full account details...</span>
          </div>
        ) : !acc ? (
          <div className="p-8 text-center bg-slate-900 border border-slate-800 rounded-2xl text-slate-400">
            Account not found or access restricted.
          </div>
        ) : (
          <>
            {/* Detailed Account Hero Banner */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 relative overflow-hidden shadow-2xl">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div
                    className={`p-3.5 rounded-2xl ${
                      acc.status === 'ACTIVE'
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                        : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                    }`}
                  >
                    <Shield className="w-7 h-7" />
                  </div>
                  <div>
                    <div className="flex items-center gap-3 flex-wrap">
                      <h2 className="text-xl font-black text-white">{acc.name}</h2>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-black tracking-wide border bg-indigo-500/20 text-indigo-300 border-indigo-500/30">
                        Level {acc.level} · {acc.accountType}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-bold text-xs tracking-wide border ${
                          acc.status === 'ACTIVE'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                            : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            acc.status === 'ACTIVE' ? 'bg-emerald-400' : 'bg-rose-400'
                          }`}
                        />
                        {acc.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-slate-500" />
                      <span>{acc.email}</span>
                      {acc.organizationName && (
                        <>
                          <span className="text-slate-600">·</span>
                          <Building2 className="w-3.5 h-3.5 text-indigo-400" />
                          <span className="text-slate-300 font-semibold">{acc.organizationName}</span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                {/* Emergency Controls Header Trigger */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTarget(acc);
                      setReason('');
                      setStepUpPassword('');
                      setError(null);
                    }}
                    className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition shadow-lg ${
                      acc.status === 'SUSPENDED'
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        : 'bg-rose-600 hover:bg-rose-500 text-white'
                    }`}
                  >
                    {acc.status === 'SUSPENDED' ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    <span>{acc.status === 'SUSPENDED' ? 'Emergency Unlock Account' : 'Emergency Lock Account'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
                  <span>Role Hierarchy</span>
                  <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
                    <Layers className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-2 text-2xl font-black text-white">L{acc.level}</div>
                <p className="mt-1 text-[11px] text-slate-500">{acc.accountType} tier in RBAC tree</p>
              </div>

              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
                  <span>Subordinates</span>
                  <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
                    <Users className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-2 text-2xl font-black text-emerald-400">{acc.childCount}</div>
                <p className="mt-1 text-[11px] text-slate-500">Direct subordinate account{acc.childCount > 1 ? 's' : ''}</p>
              </div>

              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
                  <span>Account State</span>
                  <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
                    <ShieldAlert className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-2 text-2xl font-black text-white">{acc.status}</div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {acc.status === 'ACTIVE' ? 'Normal authentication permitted' : 'Sessions revoked, locked'}
                </p>
              </div>

              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
                  <span>Organization Context</span>
                  <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
                    <Building2 className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-2 text-base font-black text-white truncate">
                  {acc.organizationName || 'Platform Scope'}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {acc.organizationId ? `Org ID: ${acc.organizationId.slice(0, 8)}...` : 'Unbound / Global authority'}
                </p>
              </div>
            </div>

            {/* Detailed Technical Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Technical Identity & Security */}
              <div className="space-y-6">
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl">
                  <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                    <Shield className="w-4 h-4 text-indigo-400" />
                    Technical Identity &amp; Auth Telemetry
                  </h3>

                  <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-400">Full Account UUID</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(acc.id);
                          setCopiedId(true);
                          setTimeout(() => setCopiedId(false), 2000);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] text-indigo-400 hover:text-indigo-300 font-mono cursor-pointer"
                      >
                        {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedId ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <code className="text-xs font-mono text-indigo-300 break-all select-all block">{acc.id}</code>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between py-2 border-b border-slate-800/80">
                      <span className="text-slate-400 flex items-center gap-2">
                        <Mail className="w-3.5 h-3.5 text-slate-500" /> Email Address
                      </span>
                      <span className="font-semibold text-white select-all">{acc.email}</span>
                    </div>

                    <div className="flex items-center justify-between py-2 border-b border-slate-800/80">
                      <span className="text-slate-400 flex items-center gap-2">
                        <Phone className="w-3.5 h-3.5 text-slate-500" /> Phone Number
                      </span>
                      <span className="font-semibold text-slate-300">{acc.phone || 'Not configured'}</span>
                    </div>

                    <div className="flex items-center justify-between py-2 border-b border-slate-800/80">
                      <span className="text-slate-400 flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-slate-500" /> Account Created
                      </span>
                      <span className="font-semibold text-slate-300">
                        {acc.createdAt ? new Date(acc.createdAt).toLocaleString() : '—'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between py-2 border-b border-slate-800/80">
                      <span className="text-slate-400 flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-slate-500" /> Last Active Login
                      </span>
                      <span className="font-semibold text-slate-300">
                        {acc.lastLoginAt ? new Date(acc.lastLoginAt).toLocaleString() : 'Never logged in'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between py-2 border-b border-slate-800/80">
                      <span className="text-slate-400 flex items-center gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 text-slate-500" /> Failed Login Attempts
                      </span>
                      <span className={`font-semibold ${acc.failedLoginAttempts > 0 ? 'text-amber-400' : 'text-slate-300'}`}>
                        {acc.failedLoginAttempts ?? 0}
                      </span>
                    </div>

                    <div className="flex items-center justify-between py-2">
                      <span className="text-slate-400 flex items-center gap-2">
                        <KeyRound className="w-3.5 h-3.5 text-slate-500" /> Multi-Factor TOTP
                      </span>
                      <span className={`font-semibold ${acc.mfaEnabled ? 'text-emerald-400' : 'text-slate-400'}`}>
                        {acc.mfaEnabled ? 'Enforced' : 'Not configured'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Permissions & Module Scope */}
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl">
                  <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                    <Layers className="w-4 h-4 text-indigo-400" />
                    Allowed Modules &amp; Permission Codes
                  </h3>

                  <div>
                    <span className="text-[11px] font-bold text-slate-400 mb-2 block">Allowed Pages / Navigation Keys</span>
                    {acc.allowedPages && acc.allowedPages.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {acc.allowedPages.map((page) => (
                          <span
                            key={page}
                            className="px-2 py-0.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300"
                          >
                            {page}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500 italic">Inherits default role page matrix</span>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-800">
                    <span className="text-[11px] font-bold text-slate-400 mb-2 block">Granted Permissions</span>
                    {acc.permissions && acc.permissions.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto">
                        {acc.permissions.map((perm) => (
                          <span
                            key={perm}
                            className="px-2 py-0.5 rounded-lg bg-indigo-950/40 border border-indigo-500/30 text-[10px] font-mono text-indigo-300"
                          >
                            {perm}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500 italic">Role level default permissions applied</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Subordinates & Descendants Column */}
              <div className="space-y-6">
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                      <Users className="w-4 h-4 text-indigo-400" />
                      Direct Subordinates in Hierarchy ({acc.children?.length ?? 0})
                    </h3>
                  </div>

                  {acc.children && acc.children.length > 0 ? (
                    <div className="divide-y divide-slate-800/80">
                      {acc.children.map((child) => (
                        <div
                          key={child.id}
                          className="py-3 flex items-center justify-between gap-3 hover:bg-slate-800/40 px-2 rounded-xl transition"
                        >
                          <div
                            onClick={() => handleSelectAccount(child.id)}
                            className="cursor-pointer flex-1 min-w-0"
                            title="Click to view child account details"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs text-white hover:text-indigo-300 transition">
                                {child.name}
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300">
                                L{child.level} · {child.accountType}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  child.status === 'ACTIVE'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-rose-500/20 text-rose-300'
                                }`}
                              >
                                {child.status}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
                              {child.email}
                              {child.childCount > 0 && ` · ${child.childCount} sub-accounts`}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleSelectAccount(child.id)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
                            title="Inspect Subordinate"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-8 text-center bg-slate-950/60 border border-slate-800 rounded-xl text-slate-500 text-xs">
                      No subordinate accounts reporting directly to this node.
                    </div>
                  )}
                </div>

                {/* Audit & Compliance Disclaimer Card */}
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
                  <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-400" />
                    Developer Portal Support Policy
                  </h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Under the 5-role governance model, Level 1 Developer accounts have technical infrastructure access.
                    Customer business data remains strictly isolated. Any emergency action taken (Lock/Unlock) is
                    logged permanently to the immutable central audit trail.
                  </p>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Emergency Action Modal */}
        {target && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Emergency Lock Action"
            className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 animate-in fade-in"
          >
            <form
              onSubmit={handleEmergencySubmit}
              className="bg-slate-900 border border-rose-500/40 rounded-2xl max-w-md w-full p-5 space-y-3.5 shadow-2xl"
            >
              <div className="flex items-center gap-2 text-rose-300 font-black text-sm">
                <ShieldAlert className="w-5 h-5 text-rose-400" />
                <span>{target.status === 'SUSPENDED' ? 'Emergency Unlock Account' : 'Emergency Lock Account'}</span>
              </div>
              <div className="text-xs text-slate-300 bg-slate-950 p-3 rounded-xl border border-slate-800">
                Target: <strong className="text-white">{target.name}</strong> ({target.email} · {target.accountType})
              </div>
              {error && (
                <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs">
                  {error}
                </div>
              )}
              <div>
                <label htmlFor="emg-reason" className="block text-xs font-bold text-slate-300 mb-1">
                  Written Reason (Required)
                </label>
                <textarea
                  id="emg-reason"
                  required
                  minLength={5}
                  rows={2}
                  placeholder="Reason for emergency action (logged to immutable audit trail)"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-rose-500"
                />
              </div>
              <div>
                <label htmlFor="emg-stepup" className="block text-xs font-bold text-rose-300 mb-1">
                  Confirm Your Password (Step-Up Verification)
                </label>
                <input
                  id="emg-stepup"
                  type="password"
                  required
                  placeholder="Enter Developer password"
                  value={stepUpPassword}
                  onChange={(e) => setStepUpPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-rose-500/50 text-white text-xs focus:outline-none focus:border-rose-400"
                />
                <p className="text-[10px] text-slate-400 mt-1">Privileged operation: Requires developer password confirmation.</p>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 hover:text-white cursor-pointer transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer transition disabled:opacity-50"
                >
                  {isSubmitting ? 'Confirming...' : 'Confirm Emergency Action'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  /* ========================================================================
     2. TREE VIEW (Hierarchy Overview)
     ======================================================================== */
  return (
    <div className="space-y-6">
      {/* Top Header */}
      <PageSectionHeader
        icon={GitBranch}
        title="Read-Only Account Tree"
        badge={<>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              <Shield className="w-3.5 h-3.5" />
              {totalRoots} Root Owners
            </span>
        </>}
        description="Lazy-loaded hierarchy: OWNER &rarr; SUPER_ADMIN &rarr; ADMIN &rarr; USER. Click any account to open its full detailed page."
        tone="dark"
        actions={<>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search tree by name or email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 w-44 sm:w-60"
            />
          </div>

          <button
            type="button"
            onClick={handleExpandAll}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 transition cursor-pointer"
          >
            Expand All
          </button>

          <button
            type="button"
            onClick={handleCollapseAll}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 transition cursor-pointer"
          >
            Collapse All
          </button>

          <button
            type="button"
            onClick={() => {
              queryClient.invalidateQueries({ queryKey: ['dev', 'accountTree'] });
              refetch();
            }}
            disabled={isFetching}
            aria-label="Refresh account tree"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition cursor-pointer disabled:opacity-50"
            title="Refresh Tree"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-indigo-400' : ''}`} />
            Refresh
          </button>
        </>}
      />

      {/* Success Notification */}
      {successBanner && (
        <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center justify-between gap-2 animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            className="text-emerald-400 hover:text-white text-xs cursor-pointer font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Root Accounts</span>
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
              <Shield className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-white">{totalRoots}</div>
          <p className="mt-1 text-[11px] text-slate-500">Top-level OWNER accounts</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Active Roots</span>
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-400">{activeRoots}</div>
          <p className="mt-1 text-[11px] text-slate-500">Unrestricted operational accounts</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Emergency Locked</span>
            <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400">
              <Lock className="w-4 h-4" />
            </div>
          </div>
          <div className={`mt-2 text-2xl font-black ${suspendedRoots > 0 ? 'text-rose-400' : 'text-slate-400'}`}>
            {suspendedRoots}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Halted with step-up verification</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Subordinates Depth</span>
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-indigo-400">{totalSubordinates}</div>
          <p className="mt-1 text-[11px] text-slate-500">Subordinates under root owners</p>
        </div>
      </div>

      {/* Main Tree Container */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-bold text-white">Platform Hierarchy Tree</h2>
            <span className="text-[11px] text-slate-500 font-medium ml-1">
              (Click any account row to open full detailed page)
            </span>
          </div>
        </div>

        {isLoading ? (
          <div className="py-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" />
            <span>Loading account hierarchy...</span>
          </div>
        ) : roots.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">No OWNER accounts found.</div>
        ) : (
          roots.map((node) => (
            <TreeNode
              key={node.id}
              node={node}
              searchQuery={searchQuery}
              expandedMap={expandedMap}
              toggleExpand={toggleExpand}
              onSelectDetails={(id) => handleSelectAccount(id)}
              onEmergencyAction={(n) => {
                setReason('');
                setStepUpPassword('');
                setError(null);
                setSuccessBanner(null);
                setTarget(n);
              }}
            />
          ))
        )}
      </div>

      {/* Emergency Action Modal */}
      {target && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Emergency Lock Action"
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 animate-in fade-in"
        >
          <form
            onSubmit={handleEmergencySubmit}
            className="bg-slate-900 border border-rose-500/40 rounded-2xl max-w-md w-full p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center gap-2 text-rose-300 font-black text-sm">
              <ShieldAlert className="w-5 h-5 text-rose-400" />
              <span>{target.status === 'SUSPENDED' ? 'Emergency Unlock Account' : 'Emergency Lock Account'}</span>
            </div>
            <div className="text-xs text-slate-300 bg-slate-950 p-3 rounded-xl border border-slate-800">
              Target: <strong className="text-white">{target.name}</strong> ({target.email} · {target.accountType})
            </div>
            {error && (
              <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs">
                {error}
              </div>
            )}
            <div>
              <label htmlFor="emg-reason" className="block text-xs font-bold text-slate-300 mb-1">
                Written Reason (Required)
              </label>
              <textarea
                id="emg-reason"
                required
                minLength={5}
                rows={2}
                placeholder="Reason for emergency action (logged to immutable audit trail)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-rose-500"
              />
            </div>
            <div>
              <label htmlFor="emg-stepup" className="block text-xs font-bold text-rose-300 mb-1">
                Confirm Your Password (Step-Up Verification)
              </label>
              <input
                id="emg-stepup"
                type="password"
                required
                placeholder="Enter Developer password"
                value={stepUpPassword}
                onChange={(e) => setStepUpPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-rose-500/50 text-white text-xs focus:outline-none focus:border-rose-400"
              />
              <p className="text-[10px] text-slate-400 mt-1">Privileged operation: Requires developer password confirmation.</p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 hover:text-white cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer transition disabled:opacity-50"
              >
                {isSubmitting ? 'Confirming...' : 'Confirm Emergency Action'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
