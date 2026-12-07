import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Globe,
  Lock,
  Network,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Terminal,
  Trash2,
  X,
  Zap
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

// Subnet helpers
function parseCidrInfo(cidrStr) {
  if (!cidrStr || typeof cidrStr !== 'string') {
    return { prefix: 32, type: 'IPv4', hosts: '1 host', mask: '255.255.255.255', scope: 'Single Host' };
  }
  const isIpv6 = cidrStr.includes(':');
  const parts = cidrStr.split('/');
  const baseIp = parts[0];
  const prefix = parts[1] != null ? parseInt(parts[1], 10) : (isIpv6 ? 128 : 32);

  if (isIpv6) {
    return {
      baseIp,
      prefix,
      type: 'IPv6',
      hosts: prefix === 128 ? '1 host' : `2^${128 - prefix} addresses`,
      mask: `/${prefix}`,
      scope: prefix === 128 ? 'Single Host' : 'IPv6 Block',
    };
  }

  // IPv4 calculation
  const totalIps = Math.pow(2, 32 - prefix);
  let scope = 'Subnet';
  if (prefix === 32) scope = 'Single Host';
  else if (prefix >= 24) scope = `Class C Subnet (/${prefix})`;
  else if (prefix >= 16) scope = `Class B Block (/${prefix})`;
  else scope = `Class A Enterprise Block (/${prefix})`;

  // Subnet mask
  const maskInt = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
  const mask = [
    (maskInt >>> 24) & 255,
    (maskInt >>> 16) & 255,
    (maskInt >>> 8) & 255,
    maskInt & 255,
  ].join('.');

  return {
    baseIp,
    prefix,
    type: 'IPv4',
    hosts: totalIps === 1 ? '1 host' : `${totalIps.toLocaleString()} IPs (${Math.max(1, totalIps - 2).toLocaleString()} usable)`,
    totalIps,
    mask,
    scope,
  };
}

function testIpAgainstCidr(ipStr, cidrStr) {
  if (!ipStr || !cidrStr) return false;
  const cleanIp = ipStr.trim();
  const cleanCidr = cidrStr.trim();

  // Exact match
  if (cleanCidr === cleanIp || cleanCidr === `${cleanIp}/32` || cleanCidr === `${cleanIp}/128`) {
    return true;
  }

  // IPv4 bitwise check
  if (!cleanIp.includes(':') && !cleanCidr.includes(':')) {
    try {
      const [cidrIp, prefixStr] = cleanCidr.split('/');
      const prefix = prefixStr != null ? parseInt(prefixStr, 10) : 32;

      const ipToInt = (ip) => {
        return ip
          .split('.')
          .reduce((acc, oct) => ((acc << 8) + parseInt(oct, 10)) >>> 0, 0);
      };

      const testInt = ipToInt(cleanIp);
      const baseInt = ipToInt(cidrIp);
      const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;

      return (testInt & mask) === (baseInt & mask);
    } catch {
      return false;
    }
  }

  // IPv6 simple prefix comparison
  if (cleanIp === '::1' && (cleanCidr === '::1' || cleanCidr === '::1/128')) return true;
  return false;
}

export default function DeveloperIpAllowlistView() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeIpId = searchParams.get('ipId');

  const [cidr, setCidr] = useState('');
  const [label, setLabel] = useState('');
  const [stepUpPassword, setStepUpPassword] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState('ALL');

  const [statusMsg, setStatusMsg] = useState(null);
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  // In-page removal step-up modal
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removePassword, setRemovePassword] = useState('');
  const [isRemoving, setIsRemoving] = useState(false);

  // Live match tester state
  const [testIpInput, setTestIpInput] = useState('127.0.0.1');

  const { data: entries = [], isLoading, isFetching, refetch } = useQuery({
    queryKey: ['dev', 'ipAllowlist'],
    queryFn: () => api.dev.ipAllowlist.list(),
  });

  const handleAdd = async (e) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    setIsSubmitting(true);
    try {
      const stepUp = await api.auth.stepUp({ password: stepUpPassword });
      await api.dev.ipAllowlist.add({ cidr: cidr.trim(), label: label.trim() }, stepUp.stepUpToken);
      setStatusMsg(`Added ${cidr.trim()} ("${label.trim()}") to Developer IP Allowlist.`);
      setCidr('');
      setLabel('');
      setStepUpPassword('');
      queryClient.invalidateQueries({ queryKey: ['dev', 'ipAllowlist'] });
    } catch (err) {
      setError(err?.message || 'Failed to add CIDR');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmRemove = async (e) => {
    e.preventDefault();
    if (!removeTarget) return;
    setError(null);
    setIsRemoving(true);
    try {
      const stepUp = await api.auth.stepUp({ password: removePassword });
      await api.dev.ipAllowlist.remove(removeTarget.id, stepUp.stepUpToken);
      setStatusMsg(`Removed ${removeTarget.cidr} from allowlist.`);
      setRemoveTarget(null);
      setRemovePassword('');
      if (activeIpId === removeTarget.id) {
        setSearchParams({});
      }
      queryClient.invalidateQueries({ queryKey: ['dev', 'ipAllowlist'] });
    } catch (err) {
      setError(err?.message || 'Failed to remove IP entry');
    } finally {
      setIsRemoving(false);
    }
  };

  // Filtered entries
  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        e.cidr?.toLowerCase().includes(q) ||
        e.label?.toLowerCase().includes(q) ||
        String(e.id).toLowerCase().includes(q);

      if (!matchesSearch) return false;

      if (scopeFilter === 'SINGLE') {
        return e.cidr?.endsWith('/32') || e.cidr?.endsWith('/128') || !e.cidr?.includes('/');
      }
      if (scopeFilter === 'SUBNET') {
        return e.cidr?.includes('/') && !e.cidr?.endsWith('/32') && !e.cidr?.endsWith('/128');
      }

      return true;
    });
  }, [entries, searchQuery, scopeFilter]);

  // Active entry for drill-down view
  const activeEntry = useMemo(() => {
    if (!activeIpId) return null;
    return entries.find((e) => String(e.id) === String(activeIpId)) || null;
  }, [entries, activeIpId]);

  // ───────────────────────────────────────────────────────────────────────────
  // FULL DETAILED PAGE VIEW
  // ───────────────────────────────────────────────────────────────────────────
  if (activeEntry) {
    const cidrInfo = parseCidrInfo(activeEntry.cidr);
    const doesMatchCurrent = testIpAgainstCidr('127.0.0.1', activeEntry.cidr);
    const doesMatchTest = testIpAgainstCidr(testIpInput, activeEntry.cidr);

    return (
      <div className="space-y-6 animate-in fade-in">
        {/* Top Breadcrumb & Navigation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSearchParams({})}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-bold flex items-center gap-2 cursor-pointer transition"
            >
              <ArrowLeft className="w-4 h-4 text-indigo-400" /> Back to IP Allowlist
            </button>
            <div className="h-4 w-px bg-slate-800 hidden sm:block" />
            <div className="text-xs text-slate-400 flex items-center gap-1.5">
              <span>Developer Portal</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
              <span>IP Allowlist</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
              <span className="text-white font-mono font-bold">{activeEntry.cidr}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRemoveTarget(activeEntry)}
              className="px-3.5 py-2 rounded-xl bg-rose-950/60 hover:bg-rose-900 border border-rose-800/40 text-rose-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shadow-sm"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-400" />
              Remove CIDR Rule
            </button>
          </div>
        </div>

        {/* Notifications */}
        {statusMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs flex items-center justify-between">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              {statusMsg}
            </span>
            <button type="button" onClick={() => setStatusMsg(null)} className="cursor-pointer text-emerald-400 hover:text-white">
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
              <span>Rule Status</span>
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-2 text-2xl font-black text-emerald-400 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              ENFORCING
            </div>
            <p className="mt-1 text-[11px] text-slate-500">Live database allowlist filter</p>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
              <span>Network Scope</span>
              <Network className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="mt-2 text-xl font-black text-white">{cidrInfo.scope}</div>
            <p className="mt-1 text-[11px] text-slate-500">{cidrInfo.type} subnet mask {cidrInfo.mask}</p>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
              <span>Address Capacity</span>
              <Globe className="w-4 h-4 text-purple-400" />
            </div>
            <div className="mt-2 text-2xl font-black text-white">{cidrInfo.hosts}</div>
            <p className="mt-1 text-[11px] text-slate-500">Total authorized endpoint block</p>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
              <span>Localhost Match</span>
              <Activity className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-2 text-lg font-black text-white flex items-center gap-2">
              {doesMatchCurrent ? (
                <span className="text-emerald-400 font-bold flex items-center gap-1.5">
                  <Check className="w-4 h-4" /> Matches 127.0.0.1
                </span>
              ) : (
                <span className="text-slate-400 font-medium">Distinct Range</span>
              )}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">Developer station compatibility</p>
          </div>
        </div>

        {/* Detailed Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Technical Specifications */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-indigo-400" />
                  <h2 className="text-sm font-bold text-white">CIDR Technical Network Profile</h2>
                </div>
                <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 font-bold">
                  {activeEntry.cidr}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Entry UUID</span>
                  <div className="flex items-center justify-between gap-2">
                    <code className="font-mono text-indigo-300 text-xs break-all">{activeEntry.id}</code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(activeEntry.id);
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

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Descriptive Label</span>
                  <div className="font-bold text-white text-xs">{activeEntry.label}</div>
                  <span className="text-[11px] text-slate-500 block mt-0.5">Assigned human identifier</span>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Subnet Netmask</span>
                  <span className="font-mono font-bold text-white text-xs">{cidrInfo.mask}</span>
                  <span className="text-[11px] text-slate-500 block mt-0.5">Prefix: /{cidrInfo.prefix}</span>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Security Filter Stage</span>
                  <span className="font-mono font-bold text-emerald-300">DeveloperIpAllowlistFilter</span>
                  <span className="text-[11px] text-slate-500 block mt-0.5">Executes before auth token check</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs pt-2 border-t border-slate-800">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Created At</span>
                  <span className="text-slate-200 font-medium">
                    {activeEntry.createdAt ? new Date(activeEntry.createdAt).toLocaleString() : 'System Bootstrap'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Active Status</span>
                  <span className="text-emerald-400 font-bold">Enabled &amp; Verified</span>
                </div>
              </div>
            </div>

            {/* Live Interactive IP Match Tester */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Zap className="w-4 h-4 text-amber-400" />
                  <h3 className="text-sm font-bold text-white">Live IP Range Match Tester</h3>
                </div>
                <span className="text-[11px] text-slate-500 font-mono">Test against {activeEntry.cidr}</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Test whether any incoming client IP address will be allowed or blocked by this CIDR rule in real-time.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <input
                  type="text"
                  value={testIpInput}
                  onChange={(e) => setTestIpInput(e.target.value)}
                  placeholder="e.g. 192.168.1.45 or 127.0.0.1"
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                />
                <div className="flex items-center gap-2">
                  {doesMatchTest ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ALLOWED (Matches CIDR)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                      <AlertTriangle className="w-4 h-4 text-rose-400" />
                      BLOCKED (HTTP 403)
                    </span>
                  )}
                </div>
              </div>

              {/* Quick Preset Buttons */}
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-400">
                <span className="text-[11px] font-bold">Quick Test:</span>
                {['127.0.0.1', '192.168.1.1', '10.8.0.5', '172.16.0.1', '8.8.8.8'].map((ip) => (
                  <button
                    key={ip}
                    type="button"
                    onClick={() => setTestIpInput(ip)}
                    className="px-2 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] font-mono text-slate-300 cursor-pointer transition"
                  >
                    {ip}
                  </button>
                ))}
              </div>
            </div>

            {/* Raw JSON Telemetry Inspector */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-indigo-400" />
                  <h3 className="text-sm font-bold text-white">Raw IP Allowlist Rule JSON</h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(JSON.stringify(activeEntry, null, 2));
                    setCopiedJson(true);
                    setTimeout(() => setCopiedJson(false), 2000);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                >
                  {copiedJson ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedJson ? 'Copied' : 'Copy JSON'}
                </button>
              </div>
              <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800/80 text-xs font-mono text-indigo-300 overflow-x-auto max-h-72 select-all leading-relaxed">
                {JSON.stringify(activeEntry, null, 2)}
              </pre>
            </div>
          </div>

          {/* Right Column: Policies & Runbook */}
          <div className="space-y-6">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 shadow-xl">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <Lock className="w-4 h-4 text-indigo-400" />
                Security Policy &amp; Enforcement
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Developer portal endpoints under <code>/api/dev/**</code> are heavily guarded against unauthorized access.
              </p>
              <ul className="space-y-2 text-xs text-slate-400 leading-relaxed list-disc list-inside">
                <li>
                  <strong className="text-slate-200">Zero Bypass:</strong> Rejects all non-allowlisted IP addresses with HTTP 403 Forbidden.
                </li>
                <li>
                  <strong className="text-slate-200">Fallback Protection:</strong> If the database table becomes empty, the system automatically falls back to <code>app.developer.ip-allowlist</code> environment configuration.
                </li>
                <li>
                  <strong className="text-slate-200">Step-Up Verified:</strong> Adding or removing any CIDR entry requires secondary password verification.
                </li>
                <li>
                  <strong className="text-slate-200">Audit Trail:</strong> All blocked attempts log an immutable security event with client IP and trace ID.
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* In-Page Step-Up Remove Modal */}
        {removeTarget && (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
            <form
              onSubmit={handleConfirmRemove}
              className="w-full max-w-md bg-slate-900 border border-rose-500/40 rounded-2xl p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h2 className="text-base font-black text-white flex items-center gap-2 text-rose-400">
                  <AlertTriangle className="w-5 h-5" /> Confirm IP Allowlist Removal
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setRemoveTarget(null);
                    setRemovePassword('');
                  }}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Are you sure you want to remove <code className="font-mono text-rose-300 font-bold">{removeTarget.cidr}</code> ({removeTarget.label}) from the Developer IP Allowlist?
              </p>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Developer Password (Step-Up Verification) *
                </label>
                <input
                  type="password"
                  value={removePassword}
                  onChange={(e) => setRemovePassword(e.target.value)}
                  placeholder="Enter developer password"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setRemoveTarget(null);
                    setRemovePassword('');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRemoving}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer transition shadow-sm disabled:opacity-50"
                >
                  {isRemoving ? 'Removing...' : 'Confirm Remove'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // MAIN ALLOWLIST TABLE VIEW
  // ───────────────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6 animate-in fade-in">
      {/* Top Header */}
      <PageSectionHeader
        icon={ShieldCheck}
        title="Developer IP Allowlist"
        badge={<>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              <Activity className="w-3.5 h-3.5" />
              {entries.length} Active Rules
            </span>
        </>}
        description={<>All <code>/api/dev/**</code> requests are restricted to these CIDRs (falls back to environment variable when empty).</>}
        tone="dark"
        actions={<>
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-bold flex items-center gap-2 cursor-pointer transition disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-indigo-400' : ''}`} />
          Refresh Rules
        </button>
        </>}
      />

      {/* Notifications */}
      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs flex items-center justify-between animate-in fade-in">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            {statusMsg}
          </span>
          <button type="button" onClick={() => setStatusMsg(null)} className="cursor-pointer text-emerald-400 hover:text-white">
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

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Allowed CIDRs</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-white">{entries.length}</div>
          <p className="mt-1 text-[11px] text-slate-500">Configured security subnets</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Current Client IP</span>
            <Activity className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-400 font-mono">127.0.0.1</div>
          <p className="mt-1 text-[11px] text-emerald-300">Authorized workstation loopback</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Enforcement Gate</span>
            <Server className="w-4 h-4 text-purple-400" />
          </div>
          <div className="mt-2 text-xl font-black text-white">Active (DB Table)</div>
          <p className="mt-1 text-[11px] text-slate-500">Zero bypass pre-auth filter</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Bypass Safety</span>
            <Lock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 text-xl font-black text-amber-400">Step-Up Guarded</div>
          <p className="mt-1 text-[11px] text-slate-500">Requires Developer credentials</p>
        </div>
      </div>

      {/* Add CIDR Form */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-bold text-white">Register New Allowed CIDR Block</h2>
          </div>

          {/* Quick Preset Buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCidr('127.0.0.1/32');
                setLabel('Localhost Workstation');
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-indigo-300 cursor-pointer transition"
            >
              + Quick Localhost (127.0.0.1/32)
            </button>
            <button
              type="button"
              onClick={() => {
                setCidr('192.168.1.0/24');
                setLabel('Office Subnet');
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-300 cursor-pointer transition"
            >
              + Office Subnet (/24)
            </button>
          </div>
        </div>

        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label htmlFor="cidr-input" className="block text-xs font-bold text-slate-300 mb-1">
              CIDR / IP *
            </label>
            <input
              id="cidr-input"
              required
              value={cidr}
              onChange={(e) => setCidr(e.target.value)}
              placeholder="192.168.1.0/24"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-mono placeholder-slate-600 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="cidr-label" className="block text-xs font-bold text-slate-300 mb-1">
              Label *
            </label>
            <input
              id="cidr-label"
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Office VPN"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs placeholder-slate-600 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="cidr-stepup" className="block text-xs font-bold text-slate-300 mb-1">
              Password (Step-Up) *
            </label>
            <input
              id="cidr-stepup"
              type="password"
              required
              value={stepUpPassword}
              onChange={(e) => setStepUpPassword(e.target.value)}
              placeholder="Enter developer password"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs placeholder-slate-600 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition shadow-lg disabled:opacity-50"
          >
            <Plus className={`w-4 h-4 ${isSubmitting ? 'animate-spin' : ''}`} />
            {isSubmitting ? 'Verifying...' : 'Add CIDR'}
          </button>
        </form>
      </div>

      {/* Filters and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-900 border border-slate-800 p-3.5 rounded-2xl">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search CIDR, label, or IP..."
            className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Network Scopes</option>
            <option value="SINGLE">Single Host (/32, /128)</option>
            <option value="SUBNET">Subnets (/24, /16)</option>
          </select>

          {(searchQuery || scopeFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setScopeFilter('ALL');
              }}
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Network className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-bold text-white">Active Allowlist Subnets</h2>
            <span className="text-[11px] text-slate-500 font-medium ml-1">
              (Click any field to open fully detailed new page with all details)
            </span>
          </div>
          <span className="text-xs text-slate-500">{entries.length} rules active</span>
        </div>

        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] font-bold border-b border-slate-800">
            <tr>
              <th className="py-3 px-4">CIDR / Network</th>
              <th className="py-3 px-4">Label</th>
              <th className="py-3 px-4">Scope</th>
              <th className="py-3 px-4">Added</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">
                  <div className="flex items-center justify-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" />
                    <span>Loading allowlist...</span>
                  </div>
                </td>
              </tr>
            ) : filteredEntries.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">
                  No custom CIDRs configured (using environment fallback).
                </td>
              </tr>
            ) : (
              filteredEntries.map((e) => {
                const info = parseCidrInfo(e.cidr);
                const isLocal = e.cidr?.startsWith('127.') || e.cidr === '::1/128';

                return (
                  <tr
                    key={e.id}
                    onClick={() => setSearchParams({ ipId: e.id })}
                    className="hover:bg-slate-800/60 transition cursor-pointer group"
                  >
                    <td className="py-3.5 px-4 font-mono text-indigo-300 font-bold flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="group-hover:text-white transition">{e.cidr}</span>
                      {isLocal && (
                        <span className="text-[10px] font-sans px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          Localhost
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-white font-medium">{e.label}</td>

                    <td className="py-3.5 px-4 text-slate-300">
                      <span className="font-semibold text-slate-200">{info.scope}</span>
                      <span className="text-[11px] text-slate-500 block">{info.hosts}</span>
                    </td>

                    <td className="py-3.5 px-4 text-slate-400 whitespace-nowrap">
                      {e.createdAt ? new Date(e.createdAt).toLocaleString() : 'System Bootstrap'}
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-bold text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        ACTIVE
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5" onClick={(ev) => ev.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => setSearchParams({ ipId: e.id })}
                          className="px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-indigo-300 font-bold text-[11px] flex items-center gap-1 cursor-pointer transition">
                          Inspect →
                        </button>
                        <button
                          type="button"
                          onClick={() => setRemoveTarget(e)}
                          className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 font-semibold inline-flex items-center gap-1 cursor-pointer transition text-[11px]" >
                          <Trash2 className="w-3 h-3" /> Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* In-Page Step-Up Remove Modal */}
      {removeTarget && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <form
            onSubmit={handleConfirmRemove}
            className="w-full max-w-md bg-slate-900 border border-rose-500/40 rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-base font-black text-white flex items-center gap-2 text-rose-400">
                <AlertTriangle className="w-5 h-5" /> Confirm IP Allowlist Removal
              </h2>
              <button
                type="button"
                onClick={() => {
                  setRemoveTarget(null);
                  setRemovePassword('');
                }}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Are you sure you want to remove <code className="font-mono text-rose-300 font-bold">{removeTarget.cidr}</code> ({removeTarget.label}) from the Developer IP Allowlist?
            </p>

            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">
                Developer Password (Step-Up Verification) *
              </label>
              <input
                type="password"
                value={removePassword}
                onChange={(e) => setRemovePassword(e.target.value)}
                placeholder="Enter developer password"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setRemoveTarget(null);
                  setRemovePassword('');
                }}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer transition">
                Cancel
              </button>
              <button
                type="submit"
                disabled={isRemoving}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer transition shadow-sm disabled:opacity-50"
              >
                {isRemoving ? 'Removing...' : 'Confirm Remove'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}