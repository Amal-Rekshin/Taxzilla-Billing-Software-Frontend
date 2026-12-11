import {
  AlertTriangle,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileBarChart2,
  History,
  Info,
  Lock,
  Plus,
  RotateCcw,
  Scale,
  ShieldAlert,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import api from '../../../services/api';
import { useFinancialYear } from '../../../utils/financialYearStore';
import PageSectionHeader from '../../common/PageSectionHeader';
import TopNavbar from '../../common/TopNavbar';
import CloseYearWizardSection from './closeFinancialYear/CloseYearWizardSection';
import ClosingReportsViewer from './closeFinancialYear/ClosingReportsViewer';
import { formatMoney, FyStatusBadge, triggerBlobDownload } from './closeFinancialYear/fyUiHelpers';
import OpeningBalancesPanel from './closeFinancialYear/OpeningBalancesPanel';
import SequencesResetModal from './closeFinancialYear/SequencesResetModal';

const TABS = [
  { id: 'closing', label: 'Closing Workflow', icon: ShieldAlert },
  { id: 'opening', label: 'Opening Balances', icon: Scale },
  { id: 'reports', label: 'Closing Reports', icon: FileBarChart2 },
  { id: 'backups', label: 'Backups & Restore', icon: DatabaseBackup },
  { id: 'audit', label: 'Audit & Reopen', icon: History },
];

export default function CloseFinancialYearView({ onNavigateToCreateSale, onNavigateToCreatePurchase }) {
  const {
    firmId,
    financialYears,
    currentFinancialYear,
    selectedFinancialYear,
    expiredPendingClosing,
    transitionMessage,
    selectFinancialYear,
    refresh: refreshGlobalFy,
  } = useFinancialYear();

  const [managedFyId, setManagedFyId] = useState(null);
  const [closingDate, setClosingDate] = useState('');
  const [summary, setSummary] = useState(null);
  const [reports, setReports] = useState(null);
  const [backups, setBackups] = useState([]);
  const [openingSummary, setOpeningSummary] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [activeTab, setActiveTab] = useState('closing');

  const [loadingSummary, setLoadingSummary] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [showPrefixModal, setShowPrefixModal] = useState(false);
  const [showCreateFyModal, setShowCreateFyModal] = useState(false);
  const [showReopenModal, setShowReopenModal] = useState(false);
  const [showRestoreModal, setShowRestoreModal] = useState(null);
  const [showFaqModal, setShowFaqModal] = useState(false);

  const [newFyCode, setNewFyCode] = useState('');
  const [newFyStart, setNewFyStart] = useState('');
  const [newFyEnd, setNewFyEnd] = useState('');
  const [newFyActivate, setNewFyActivate] = useState(false);

  const [reopenReason, setReopenReason] = useState('');
  const [restoreConfirm, setRestoreConfirm] = useState('');
  const [restoreReason, setRestoreReason] = useState('');

  useEffect(() => {
    const fallbackFy = selectedFinancialYear || currentFinancialYear || financialYears[0];
    if (fallbackFy?.id && (!managedFyId || !financialYears.some((y) => String(y.id) === String(managedFyId)))) {
      setManagedFyId(fallbackFy.id);
      setClosingDate(fallbackFy.endDate || '');
    }
  }, [financialYears, selectedFinancialYear, currentFinancialYear, managedFyId]);

  const activeManagedFy =
    financialYears.find((y) => String(y.id) === String(managedFyId)) || selectedFinancialYear || currentFinancialYear || null;

  const loadManagedDetails = useCallback(async (fy) => {
    if (!fy?.id) return;
    setLoadingSummary(true);
    setErrorMsg('');
    try {
      const [sumRes, bkpRes, auditRes] = await Promise.all([
        api.financialYears.summary(fy.id),
        api.financialYears.backupStatus(fy.id),
        api.financialYears.auditLogs(fy.id),
      ]);
      setSummary(sumRes);
      setBackups(Array.isArray(bkpRes) ? bkpRes : []);
      setAuditLogs(Array.isArray(auditRes) ? auditRes : []);
      setOpeningSummary(sumRes?.openingBalanceSummary || null);
      setClosingDate((prev) => {
        if (prev && prev >= fy.startDate && prev <= fy.endDate) return prev;
        return fy.endDate || '';
      });
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to load Financial Year details');
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  useEffect(() => {
    if (activeManagedFy?.id) {
      loadManagedDetails(activeManagedFy);
    }
  }, [activeManagedFy, loadManagedDetails]);

  const handleSelectManagedFy = (fy) => {
    if (!fy) return;
    setManagedFyId(fy.id);
    setClosingDate(fy.endDate || '');
    setReports(null);
  };

  const handleLoadReportsTab = async () => {
    setActiveTab('reports');
    if (!activeManagedFy?.id || reports?.financialYearId === activeManagedFy.id) return;
    setBusyAction(true);
    try {
      const res = await api.financialYears.closingReports(activeManagedFy.id, closingDate);
      setReports(res);
    } catch (err) {
      setErrorMsg(err?.message || 'Could not load closing reports');
    } finally {
      setBusyAction(false);
    }
  };

  const handleLoadOpeningTab = async () => {
    setActiveTab('opening');
    if (!activeManagedFy?.id) return;
    try {
      const res = await api.financialYears.getOpeningBalances(activeManagedFy.id);
      if (res?.entries?.length > 0) {
        setOpeningSummary(res);
      } else if (summary?.openingBalanceSummary) {
        setOpeningSummary(summary.openingBalanceSummary);
      }
    } catch {}
  };

  const handleCalculateOpeningForView = async () => {
    if (!activeManagedFy?.id) return;
    setBusyAction(true);
    setErrorMsg('');
    try {
      const res = await api.financialYears.calculateOpeningBalances(activeManagedFy.id, { closingDate });
      setOpeningSummary(res);
      await loadManagedDetails(activeManagedFy);
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to calculate opening balances');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateFinancialYear = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setBusyAction(true);
    try {
      const created = await api.financialYears.create({
        fyCode: newFyCode.trim(),
        startDate: newFyStart || null,
        endDate: newFyEnd || null,
        makeActive: newFyActivate,
      });
      setShowCreateFyModal(false);
      setNewFyCode('');
      setNewFyStart('');
      setNewFyEnd('');
      await refreshGlobalFy();
      if (created?.id) setManagedFyId(created.id);
      setNotice(`Financial Year ${created?.label || newFyCode} created cleanly.`);
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to create Financial Year');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSwitchActiveFy = async (fy) => {
    if (!fy?.id) return;
    setBusyAction(true);
    setErrorMsg('');
    try {
      const updated = await api.financialYears.activate(fy.id);
      await refreshGlobalFy();
      selectFinancialYear(updated);
      await loadManagedDetails(updated);
      setNotice(`Switched active Financial Year to ${updated.label}.`);
    } catch (err) {
      setErrorMsg(err?.message || 'Could not activate Financial Year');
    } finally {
      setBusyAction(false);
    }
  };

  const handleReopenFy = async (e) => {
    e.preventDefault();
    if (!activeManagedFy?.id) return;
    setErrorMsg('');
    setBusyAction(true);
    try {
      const updated = await api.financialYears.reopen(activeManagedFy.id, {
        reason: reopenReason.trim(),
        confirmationText: `REOPEN ${activeManagedFy.fyCode}`,
      });
      setShowReopenModal(false);
      setReopenReason('');
      await refreshGlobalFy();
      await loadManagedDetails(updated);
      setNotice(`${updated.label} reopened with audit trail recorded.`);
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to reopen Financial Year');
    } finally {
      setBusyAction(false);
    }
  };

  const handleRestoreBackup = async (e) => {
    e.preventDefault();
    if (!activeManagedFy?.id || !showRestoreModal?.id) return;
    setErrorMsg('');
    setBusyAction(true);
    try {
      const res = await api.financialYears.restoreBackup(activeManagedFy.id, showRestoreModal.id, {
        confirmation: restoreConfirm.trim(),
        reason: restoreReason.trim(),
      });
      setShowRestoreModal(null);
      setRestoreConfirm('');
      setRestoreReason('');
      await loadManagedDetails(activeManagedFy);
      setNotice(res?.message || 'Backup integrity verified & restore recorded.');
    } catch (err) {
      setErrorMsg(err?.message || 'Restore verification failed');
    } finally {
      setBusyAction(false);
    }
  };

  const capabilities = summary?.capabilities || {
    canView: true,
    canManageSequences: true,
    canValidateAndReport: true,
    canBackup: true,
    canRestore: true,
    canApproveOpeningBalances: true,
    canAdjustOpeningBalances: true,
    canClose: true,
    canReopen: true,
  };

  return (
    <div className="flex-1 bg-slate-50/70 flex flex-col font-sans min-h-screen">
      <TopNavbar onNavigateToSale={onNavigateToCreateSale} onNavigateToPurchase={onNavigateToCreatePurchase} />

      <div className="px-3 sm:px-8 pt-3 shrink-0">
        <PageSectionHeader
          icon={CalendarCheck}
          title="Close Books & Financial Year Management"
          description={
            <>
              Manage Indian Financial Years (1 Apr – 31 Mar), restart transaction numbers cleanly, verify backups, review opening balances, and close books safely.
            </>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const nextYear = new Date().getFullYear() + 1;
                  setNewFyCode(`${nextYear}-${nextYear + 1}`);
                  setNewFyStart(`${nextYear}-04-01`);
                  setNewFyEnd(`${nextYear + 1}-03-31`);
                  setShowCreateFyModal(true);
                }}
                disabled={!capabilities.canManageSequences || !firmId}
                className="px-3.5 py-2 rounded-lg bg-[#85c041] hover:bg-[#74ac35] text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-2xs disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                New Financial Year
              </button>
            </div>
          }
        />
      </div>

      {/* Notices */}
      {notice && (
        <div className="mx-4 sm:mx-8 mt-2 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs rounded-lg flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice('')} className="text-emerald-600 hover:text-emerald-900 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="mx-4 sm:mx-8 mt-2 p-3 bg-rose-50 border border-rose-200 text-rose-800 font-semibold text-xs rounded-lg flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg('')} className="text-rose-600 hover:text-rose-900 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {(transitionMessage || expiredPendingClosing.length > 0) && (
        <div className="mx-4 sm:mx-8 mt-2 p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-lg flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Financial Year Closing Pending:</strong>{' '}
              {transitionMessage ||
                `${expiredPendingClosing[0].label} ended on ${expiredPendingClosing[0].endDate}. Business continues normally while you complete the controlled closing checklist.`}
            </span>
          </div>
          {expiredPendingClosing[0] && (
            <button
              type="button"
              onClick={() => handleSelectManagedFy(expiredPendingClosing[0])}
              className="px-3 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer"
            >
              Inspect {expiredPendingClosing[0].label}
            </button>
          )}
        </div>
      )}

      <div className="p-4 sm:p-8 space-y-6 max-w-6xl">
        {/* Financial Year Switcher & KPI Bar */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {financialYears.map((fy) => {
                const isSelected = activeManagedFy && String(fy.id) === String(activeManagedFy.id);
                return (
                  <button
                    key={fy.id}
                    type="button"
                    onClick={() => handleSelectManagedFy(fy)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#753c8d] text-white border-[#753c8d] shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span>{fy.label}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded text-[10px] ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-white text-slate-600 border border-slate-200'
                      }`}
                    >
                      {fy.status}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeManagedFy && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => selectFinancialYear(activeManagedFy)}
                  className="px-3 py-1.5 rounded-lg border border-purple-200 bg-purple-50 text-[#753c8d] font-bold text-xs hover:bg-purple-100 cursor-pointer"
                >
                  Inspect Globally ({activeManagedFy.readOnly ? 'Read-Only' : 'View in App'})
                </button>
                {!activeManagedFy.isCurrent &&
                  activeManagedFy.status !== 'CLOSED' &&
                  activeManagedFy.status !== 'ARCHIVED' &&
                  capabilities.canManageSequences && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleSwitchActiveFy(activeManagedFy)}
                      className="px-3 py-1.5 rounded-lg bg-[#85c041] hover:bg-[#74ac35] text-white font-bold text-xs cursor-pointer"
                    >
                      Set as Active FY
                    </button>
                  )}
              </div>
            )}
          </div>

          {summary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 pt-2 border-t border-slate-100 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <div className="text-[10px] text-slate-500 font-semibold">Sales ({summary.financialYear?.label})</div>
                <div className="font-extrabold text-slate-900 mt-0.5">{formatMoney(summary.totalSales)}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <div className="text-[10px] text-slate-500 font-semibold">Purchases</div>
                <div className="font-extrabold text-slate-900 mt-0.5">{formatMoney(summary.totalPurchases)}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-purple-50/60 border border-purple-100">
                <div className="text-[10px] text-[#753c8d] font-semibold">Net Profit / (Loss)</div>
                <div className="font-extrabold text-[#753c8d] mt-0.5">{formatMoney(summary.netProfitOrLoss)}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <div className="text-[10px] text-slate-500 font-semibold">Receivables / Payables</div>
                <div className="font-bold text-slate-800 mt-0.5">
                  {formatMoney(summary.receivablesOutstanding)} / {formatMoney(summary.payablesOutstanding)}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <div className="text-[10px] text-slate-500 font-semibold">Cash & Bank</div>
                <div className="font-extrabold text-emerald-700 mt-0.5">{formatMoney(summary.cashAndBankBalance)}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <div className="text-[10px] text-slate-500 font-semibold">Stock Valuation</div>
                <div className="font-extrabold text-slate-900 mt-0.5">{formatMoney(summary.stockValuation)}</div>
              </div>
            </div>
          )}
        </div>

        {/* Preserved Two Primary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Card A: Restart Transaction Numbers */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Restart Transaction Numbers</h2>
                <span className="px-2 py-0.5 rounded bg-purple-50 text-[#753c8d] text-[10px] font-bold">Card A</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Configure prefixes, starting sequence numbers, and digit padding across Sales Invoices, Purchase Bills, Estimates, Proforma, Receipts, Payments, Credit/Debit Notes &mdash; preserving all previous Financial Year numbers.
              </p>

              <div className="bg-slate-100/90 border border-slate-200 p-3 rounded-md text-[11px] text-slate-700 leading-normal flex items-start gap-2">
                <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <span>
                  Invoice prefixes cannot start from 0 and special characters (*, #, @, !, &amp;, % etc.) are not allowed. Live conflict checking prevents duplicate numbers before saving.
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowPrefixModal(true)}
                className="px-6 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-full shadow-md transition cursor-pointer active:scale-95"
              >
                Change Prefixes & Sequences
              </button>
            </div>
          </div>

          {/* Card B: Controlled Closing Workflow */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Backup all data and start fresh.</h2>
                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">Card B</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Controlled 7-step Financial Year closing: validates ledgers & stock, generates 9 closing statements, verifies firm backup integrity, carries forward balanced opening balances, and keeps all historical data accessible in read-only mode.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Select Closing Date</label>
                  <div className="relative w-48">
                    <input
                      type="date"
                      value={closingDate}
                      min={activeManagedFy?.startDate}
                      max={activeManagedFy?.endDate}
                      onChange={(e) => setClosingDate(e.target.value)}
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded text-xs font-bold text-slate-800 focus:outline-none focus:border-[#753c8d]"
                    />
                    <Calendar className="w-3.5 h-3.5 absolute right-2.5 top-2.5 text-slate-400 pointer-events-none" />
                  </div>
                </div>
                {activeManagedFy && (
                  <div className="pt-4">
                    <FyStatusBadge status={activeManagedFy.status} />
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('closing')}
                className="px-6 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-full shadow-md transition cursor-pointer active:scale-95"
              >
                Start Controlled Closing
              </button>
              <button
                type="button"
                onClick={handleLoadOpeningTab}
                className="px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-full cursor-pointer"
              >
                Review Opening Balances
              </button>
            </div>
          </div>
        </div>

        {/* Workspace Navigation Tabs */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="flex flex-wrap border-b border-slate-200 bg-slate-50 px-3 pt-2 gap-1">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    if (t.id === 'reports') {
                      handleLoadReportsTab();
                    } else if (t.id === 'opening') {
                      handleLoadOpeningTab();
                    } else {
                      setActiveTab(t.id);
                    }
                  }}
                  className={`px-4 py-2.5 rounded-t-lg text-xs font-bold inline-flex items-center gap-1.5 border-b-2 transition cursor-pointer ${
                    active
                      ? 'border-[#753c8d] text-[#753c8d] bg-white'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="p-5">
            {loadingSummary && !summary ? (
              <div className="py-12 text-center text-xs text-slate-500">Loading Financial Year ledger state...</div>
            ) : (
              <>
                {activeTab === 'closing' && (
                  <CloseYearWizardSection
                    financialYears={financialYears}
                    selectedFy={activeManagedFy}
                    onSelectFy={handleSelectManagedFy}
                    closingDate={closingDate}
                    onClosingDateChange={setClosingDate}
                    summary={summary}
                    capabilities={capabilities}
                    onRefreshSummary={() => loadManagedDetails(activeManagedFy)}
                    onCompletedClose={async (res) => {
                      await refreshGlobalFy();
                      if (res?.closedFinancialYear) {
                        await loadManagedDetails(res.closedFinancialYear);
                      }
                      setNotice(res?.auditMessage || 'Financial Year closed cleanly.');
                    }}
                  />
                )}

                {activeTab === 'opening' && (
                  <OpeningBalancesPanel
                    targetFy={
                      openingSummary?.financialYearId
                        ? financialYears.find((y) => String(y.id) === String(openingSummary.financialYearId)) || activeManagedFy
                        : activeManagedFy
                    }
                    summary={openingSummary}
                    canAdjust={capabilities.canAdjustOpeningBalances}
                    canApprove={capabilities.canApproveOpeningBalances}
                    busy={busyAction}
                    onCalculate={handleCalculateOpeningForView}
                    onUpdated={(updated) => {
                      setOpeningSummary(updated);
                      loadManagedDetails(activeManagedFy);
                    }}
                  />
                )}

                {activeTab === 'reports' && (
                  <ClosingReportsViewer reports={reports} />
                )}

                {activeTab === 'backups' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Firm Backups & Verification ({activeManagedFy?.label})</h3>
                        <p className="text-[11px] text-slate-500">Every closing requires a SHA-256 verified backup scoped exclusively to this firm.</p>
                      </div>
                      <button
                        type="button"
                        disabled={!capabilities.canBackup || busyAction}
                        onClick={async () => {
                          setBusyAction(true);
                          try {
                            const created = await api.financialYears.backup(activeManagedFy.id, {});
                            await loadManagedDetails(activeManagedFy);
                            setNotice(`Backup ${created.fileName} created & ${created.status}.`);
                          } catch (err) {
                            setErrorMsg(err?.message || 'Backup creation failed');
                          } finally {
                            setBusyAction(false);
                          }
                        }}
                        className="px-4 py-2 rounded-lg bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                      >
                        Create & Verify Firm Backup
                      </button>
                    </div>

                    {backups.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                        No backups recorded yet for {activeManagedFy?.label}.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-xs">
                        {backups.map((b) => (
                          <div key={b.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3 bg-white">
                            <div>
                              <div className="font-bold text-slate-900 flex items-center gap-2">
                                <span>{b.fileName}</span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    b.verified ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                                  }`}
                                >
                                  {b.status}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                                SHA-256: {b.checksumSha256 || 'N/A'} • Size: {Math.round((b.sizeBytes || 0) / 1024)} KB
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              {b.verified && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const blob = await api.financialYears.downloadBackup(activeManagedFy.id, b.id);
                                    triggerBlobDownload(blob, b.fileName);
                                  }}
                                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold inline-flex items-center gap-1 hover:bg-slate-50 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" /> Download
                                </button>
                              )}
                              {b.verified && capabilities.canRestore && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRestoreConfirm('');
                                    setRestoreReason('');
                                    setShowRestoreModal(b);
                                  }}
                                  className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 font-bold inline-flex items-center gap-1 hover:bg-amber-100 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" /> Restore
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'audit' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          Controlled Financial Year Reopening & Audit History
                        </h3>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          Only an authorized Owner may reopen a closed year with a mandatory audit reason. Historical closing postings are safely reversed without deleting transactions.
                        </p>
                      </div>
                      {(activeManagedFy?.status === 'CLOSED' || activeManagedFy?.status === 'ARCHIVED') && capabilities.canReopen && (
                        <button
                          type="button"
                          onClick={() => {
                            setReopenReason('');
                            setShowReopenModal(true);
                          }}
                          className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          Request Controlled Reopen
                        </button>
                      )}
                    </div>

                    {auditLogs.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                        No audit events recorded yet for {activeManagedFy?.label}.
                      </div>
                    ) : (
                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600">
                            <tr>
                              <th className="py-2 px-3">Timestamp</th>
                              <th className="py-2 px-3">Action</th>
                              <th className="py-2 px-3">Actor</th>
                              <th className="py-2 px-3">Reason / Summary</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {auditLogs.map((log) => (
                              <tr key={log.id}>
                                <td className="py-2 px-3 font-mono text-[11px] text-slate-500">
                                  {log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}
                                </td>
                                <td className="py-2 px-3 font-bold text-[#753c8d]">{log.action}</td>
                                <td className="py-2 px-3">
                                  {log.actorEmail || 'system'} <span className="text-[10px] text-slate-400">({log.actorRole})</span>
                                </td>
                                <td className="py-2 px-3 text-slate-700">{log.reason || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Footer FAQ Trigger */}
        <div className="text-center pt-2 pb-6">
          <button
            type="button"
            onClick={() => setShowFaqModal(true)}
            className="text-xs font-bold text-sky-600 hover:text-sky-700 hover:underline cursor-pointer"
          >
            Not sure how to close your books? <span className="font-semibold text-slate-700">View Frequent Asked Questions</span>
          </button>
        </div>
      </div>

      {/* Card A Modal: Restart Transaction Numbers */}
      <SequencesResetModal
        open={showPrefixModal}
        onClose={() => setShowPrefixModal(false)}
        financialYears={financialYears}
        defaultFy={activeManagedFy}
        canManageSequences={capabilities.canManageSequences}
        onSaved={(msg) => setNotice(msg)}
      />

      {/* Create New Financial Year Modal */}
      {showCreateFyModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Create New Financial Year</h3>
              <button type="button" onClick={() => setShowCreateFyModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateFinancialYear} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Financial Year Code</label>
                <input
                  type="text"
                  value={newFyCode}
                  onChange={(e) => setNewFyCode(e.target.value)}
                  placeholder="2027-2028"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Start Date</label>
                  <input
                    type="date"
                    value={newFyStart}
                    onChange={(e) => setNewFyStart(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">End Date</label>
                  <input
                    type="date"
                    value={newFyEnd}
                    onChange={(e) => setNewFyEnd(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                <input type="checkbox" checked={newFyActivate} onChange={(e) => setNewFyActivate(e.target.checked)} />
                Activate immediately for new billing transactions
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreateFyModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 bg-white font-bold">
                  Cancel
                </button>
                <button type="submit" disabled={busyAction} className="px-4 py-2 rounded-lg bg-[#85c041] hover:bg-[#74ac35] text-white font-bold">
                  Create Financial Year
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Controlled Reopen Modal */}
      {showReopenModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Controlled Reopen — {activeManagedFy?.label}</h3>
              <button type="button" onClick={() => setShowReopenModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleReopenFy} className="space-y-3 text-xs">
              <p className="text-slate-600">
                Reopening reverses year-end closing postings cleanly while preserving historical records and unlocks edits for authorized adjustments.
              </p>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Reopening Justification (min 10 characters) *</label>
                <textarea
                  rows={3}
                  minLength={10}
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                  placeholder="e.g. Statutory tax audit adjustment for depreciation entry before GST annual return."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowReopenModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 bg-white font-bold">
                  Cancel
                </button>
                <button type="submit" disabled={busyAction} className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold">
                  Confirm Controlled Reopen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Backup Restore Verification Modal */}
      {showRestoreModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Verify & Restore Backup</h3>
              <button type="button" onClick={() => setShowRestoreModal(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleRestoreBackup} className="space-y-3 text-xs">
              <p className="text-slate-600">
                Verifies SHA-256 integrity of <strong>{showRestoreModal.fileName}</strong>, checks tenant Firm ownership, and records controlled restore state.
              </p>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Type <code className="bg-slate-100 px-1 rounded">RESTORE</code> to confirm</label>
                <input
                  type="text"
                  value={restoreConfirm}
                  onChange={(e) => setRestoreConfirm(e.target.value)}
                  placeholder="RESTORE"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold"
                  required
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Restore Reason *</label>
                <input
                  type="text"
                  value={restoreReason}
                  onChange={(e) => setRestoreReason(e.target.value)}
                  placeholder="e.g. Integrity verification drill prior to audit"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowRestoreModal(null)} className="px-4 py-2 rounded-lg border border-slate-300 bg-white font-bold">
                  Cancel
                </button>
                <button type="submit" disabled={busyAction} className="px-4 py-2 rounded-lg bg-[#753c8d] hover:bg-[#632d78] text-white font-bold">
                  Verify & Execute Restore
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FAQ Modal */}
      {showFaqModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-800">Frequently Asked Questions</h3>
              <button type="button" onClick={() => setShowFaqModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs text-slate-600 max-h-80 overflow-y-auto pr-1">
              <div>
                <h4 className="font-bold text-slate-800">Q: Will closing delete my previous Financial Year invoices?</h4>
                <p>No. Closing a Financial Year marks historical periods read-only and preserves every invoice, payment, GST record, and stock movement. Use the top Financial Year switcher anytime to view and export past records.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800">Q: What happens to Revenue, Expenses, Stock & Party balances?</h4>
                <p>Revenue and expenses close strictly into Retained Earnings, while Cash, Bank, Customer Receivables (with open invoice refs), Supplier Payables, and Stock quantities & valuations carry forward into the next Financial Year&apos;s opening balances.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800">Q: Can invoice numbers restart at INV000001 in the new Financial Year?</h4>
                <p>Yes. Use Restart Transaction Numbers to configure prefixes, padding, and starting numbers per Financial Year after conflict checks, without altering prior year numbers.</p>
              </div>
            </div>
            <div className="text-right pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowFaqModal(false)}
                className="px-4 py-1.5 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
