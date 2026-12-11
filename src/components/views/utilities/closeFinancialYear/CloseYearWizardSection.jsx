import {
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileBarChart2,
  Lock,
  Scale,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import React, { useState } from 'react';
import api from '../../../../services/api';
import ClosingReportsViewer from './ClosingReportsViewer';
import { formatMoney, FyStatusBadge, triggerBlobDownload } from './fyUiHelpers';

const PROGRESS_STAGES = [
  { id: 1, key: 'validation', label: '1. Validation' },
  { id: 2, key: 'reports', label: '2. Reports' },
  { id: 3, key: 'backup', label: '3. Backup' },
  { id: 4, key: 'opening', label: '4. Opening Balances' },
  { id: 5, key: 'approval', label: '5. Final Approval' },
  { id: 6, key: 'closed', label: '6. Financial Year Closed' },
];

export default function CloseYearWizardSection({
  financialYears = [],
  selectedFy,
  onSelectFy,
  closingDate,
  onClosingDateChange,
  summary,
  capabilities,
  onCompletedClose,
  onRefreshSummary,
}) {
  const [step, setStep] = useState(1);
  const [validationResult, setValidationResult] = useState(null);
  const [reports, setReports] = useState(null);
  const [backup, setBackup] = useState(null);
  const [openingSummary, setOpeningSummary] = useState(null);
  const [busyStep, setBusyStep] = useState('');
  const [error, setError] = useState('');
  const [confirmationText, setConfirmationText] = useState('');
  const [resetSequences, setResetSequences] = useState(true);
  const [showFinalConfirmModal, setShowFinalConfirmModal] = useState(false);
  const [closeResult, setCloseResult] = useState(null);

  const eligibleYears = financialYears.filter(
    (y) => y.status === 'ACTIVE' || y.status === 'CLOSING_IN_PROGRESS' || y.status === 'REOPENED' || y.status === 'PENDING_REVIEW'
  );
  const targetFy = selectedFy || eligibleYears[0] || financialYears[0];
  const isClosed = targetFy?.status === 'CLOSED' || targetFy?.status === 'ARCHIVED';
  const latestVerifiedBackup = backup?.verified
    ? backup
    : summary?.latestBackup?.verified
      ? summary.latestBackup
      : null;

  const effectiveStage = (() => {
    if (closeResult || isClosed) return 6;
    if (showFinalConfirmModal) return 5;
    if (openingSummary?.balanced || summary?.openingBalanceSummary?.balanced) return 4;
    if (latestVerifiedBackup) return 3;
    if (reports) return 2;
    if (validationResult || summary?.validationPassed) return 1;
    return 1;
  })();

  const handleRunValidation = async () => {
    if (!targetFy?.id) return;
    setError('');
    if (closingDate < targetFy.startDate || closingDate > targetFy.endDate) {
      setError(`Closing date (${closingDate}) must lie inside ${targetFy.startDate} to ${targetFy.endDate}.`);
      return;
    }
    setBusyStep('validate');
    try {
      const res = await api.financialYears.validate(targetFy.id, closingDate);
      setValidationResult(res);
      setStep(2);
      onRefreshSummary?.();
    } catch (err) {
      setError(err?.message || 'Validation failed');
    } finally {
      setBusyStep('');
    }
  };

  const handleGenerateReports = async () => {
    if (!targetFy?.id) return;
    setError('');
    setBusyStep('reports');
    try {
      const res = await api.financialYears.closingReports(targetFy.id, closingDate);
      setReports(res);
      setStep(3);
    } catch (err) {
      setError(err?.message || 'Failed to generate closing reports');
    } finally {
      setBusyStep('');
    }
  };

  const handleGenerateBackup = async () => {
    if (!targetFy?.id) return;
    setError('');
    setBusyStep('backup');
    try {
      const res = await api.financialYears.backup(targetFy.id, {});
      setBackup(res);
      if (!res?.verified) {
        setError(res?.errorMessage || 'Backup verification failed! Closure cannot proceed without a verified backup.');
      } else {
        setStep(4);
      }
      onRefreshSummary?.();
    } catch (err) {
      setError(err?.message || 'Backup generation failed');
    } finally {
      setBusyStep('');
    }
  };

  const handleDownloadBackup = async (backupId, fileName) => {
    if (!targetFy?.id || !backupId) return;
    try {
      const blob = await api.financialYears.downloadBackup(targetFy.id, backupId);
      triggerBlobDownload(blob, fileName || `taxzilla_backup_${targetFy.fyCode}.json`);
    } catch (err) {
      setError(err?.message || 'Failed to download backup');
    }
  };

  const handleCalculateOpening = async () => {
    if (!targetFy?.id) return;
    setError('');
    setBusyStep('opening');
    try {
      const res = await api.financialYears.calculateOpeningBalances(targetFy.id, { closingDate });
      setOpeningSummary(res);
      setStep(5);
      onRefreshSummary?.();
    } catch (err) {
      setError(err?.message || 'Failed to calculate opening balances');
    } finally {
      setBusyStep('');
    }
  };

  const handleCompleteClose = async () => {
    if (!targetFy?.id) return;
    setError('');
    setBusyStep('close');
    try {
      const res = await api.financialYears.close(targetFy.id, {
        closingDate,
        nextFyCode: summary?.nextFyCode,
        confirmationText: confirmationText.trim(),
        idempotencyKey: `close-${targetFy.id}-${closingDate}-${Date.now()}`,
        resetNumbersOnNewFy: resetSequences,
      });
      setCloseResult(res);
      setShowFinalConfirmModal(false);
      setStep(7);
      onCompletedClose?.(res);
    } catch (err) {
      setError(err?.message || 'Failed to close Financial Year');
    } finally {
      setBusyStep('');
    }
  };

  const valChecks = validationResult?.checks || summary?.validations || [];
  const valHasBlockers = validationResult?.hasBlockers ?? summary?.validationHasBlockers ?? false;
  const effectiveOpening = openingSummary || summary?.openingBalanceSummary;

  return (
    <div className="space-y-5">
      {/* 6-Stage Progress Indicator */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {PROGRESS_STAGES.map((st) => {
            const done = effectiveStage > st.id || (st.id === 6 && isClosed);
            const active = effectiveStage === st.id;
            return (
              <div
                key={st.key}
                className={`px-3 py-2 rounded-lg border text-[11px] font-bold flex items-center gap-2 ${
                  done
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : active
                      ? 'bg-purple-50 border-[#753c8d]/40 text-[#753c8d]'
                      : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full text-[10px] flex items-center justify-center shrink-0 ${
                    done ? 'bg-[#85c041] text-white' : active ? 'bg-[#753c8d] text-white' : 'bg-slate-300 text-white'
                  }`}
                >
                  {done ? '✓' : st.id}
                </span>
                <span className="truncate">{st.label.replace(/^\d+\.\s*/, '')}</span>
              </div>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
          <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {closeResult && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2 text-xs text-emerald-900">
          <div className="flex items-center gap-2 font-bold text-sm text-emerald-800">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <span>{closeResult.closedFinancialYear?.label} Closed Successfully</span>
          </div>
          <p>{closeResult.auditMessage}</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            <div className="p-2 rounded bg-white border border-emerald-200">
              <div className="text-[10px] text-slate-500">Closed FY</div>
              <div className="font-bold">{closeResult.closedFinancialYear?.label}</div>
            </div>
            <div className="p-2 rounded bg-white border border-emerald-200">
              <div className="text-[10px] text-slate-500">Activated Next FY</div>
              <div className="font-bold text-emerald-700">{closeResult.nextFinancialYear?.label}</div>
            </div>
            <div className="p-2 rounded bg-white border border-emerald-200">
              <div className="text-[10px] text-slate-500">Transactions Preserved</div>
              <div className="font-bold">{closeResult.closing?.transactionsAffectedCount}</div>
            </div>
            <div className="p-2 rounded bg-white border border-emerald-200">
              <div className="text-[10px] text-slate-500">Retained Net Profit</div>
              <div className="font-bold">{formatMoney(closeResult.closing?.netProfitOrLoss)}</div>
            </div>
          </div>
        </div>
      )}

      {/* Step 1: Select Financial Year */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Step 1 — Select Financial Year & Closing Date</h3>
            <p className="text-[11px] text-slate-500">Historical transactions are preserved and never deleted during closing.</p>
          </div>
          {targetFy && <FyStatusBadge status={targetFy.status} />}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-bold text-slate-600 mb-1">Financial Year</label>
            <select
              value={targetFy?.id || ''}
              onChange={(e) => {
                const picked = financialYears.find((y) => String(y.id) === e.target.value);
                onSelectFy?.(picked);
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold text-slate-800 bg-slate-50"
            >
              {financialYears.map((fy) => (
                <option key={fy.id} value={fy.id}>
                  {fy.label} ({fy.status})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-600 mb-1">Start Date</label>
            <input type="text" readOnly value={targetFy?.startDate || ''} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 font-mono text-slate-700" />
          </div>
          <div>
            <label className="block font-bold text-slate-600 mb-1">End Date</label>
            <input type="text" readOnly value={targetFy?.endDate || ''} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 font-mono text-slate-700" />
          </div>
          <div>
            <label className="block font-bold text-slate-600 mb-1">Closing Date</label>
            <input
              type="date"
              disabled={isClosed}
              min={targetFy?.startDate}
              max={targetFy?.endDate}
              value={closingDate || targetFy?.endDate || ''}
              onChange={(e) => onClosingDateChange?.(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold text-slate-800 disabled:bg-slate-100"
            />
          </div>
        </div>
      </div>

      {/* Step 2: Validate Financial Data */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Step 2 — Validate Financial, Inventory & GST Data</h3>
            <p className="text-[11px] text-slate-500">Checks invoices, parties, cash/bank, stock valuation, negative stock, journal entries, ledger balance, and GST.</p>
          </div>
          <button
            type="button"
            disabled={isClosed || !capabilities?.canValidateAndReport || busyStep === 'validate'}
            onClick={handleRunValidation}
            className="px-4 py-2 rounded-lg bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs shadow-xs disabled:opacity-50 cursor-pointer"
          >
            {busyStep === 'validate' ? 'Validating...' : 'Run 12-Point Data Validation'}
          </button>
        </div>

        {valChecks.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
            {valChecks.map((chk) => {
              const badgeCls =
                chk.severity === 'BLOCKER'
                  ? 'bg-rose-100 text-rose-800 border-rose-200'
                  : chk.severity === 'WARNING'
                    ? 'bg-amber-100 text-amber-800 border-amber-200'
                    : 'bg-emerald-100 text-emerald-800 border-emerald-200';
              return (
                <div key={chk.checkCode} className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800">{chk.checkName}</span>
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${badgeCls}`}>
                      {chk.severity}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">{chk.summary}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Step 3: Closing Reports */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Step 3 — Generate Closing Reports (9 Statements)</h3>
            <p className="text-[11px] text-slate-500">Uses actual closing records for Trial Balance, P&L, Balance Sheet, Cash Flow, Stock, Outstanding, GL & GST.</p>
          </div>
          <button
            type="button"
            disabled={!targetFy?.id || busyStep === 'reports'}
            onClick={handleGenerateReports}
            className="px-4 py-2 rounded-lg border border-[#753c8d]/40 bg-purple-50 hover:bg-purple-100 text-[#753c8d] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileBarChart2 className="w-4 h-4" />
            {busyStep === 'reports' ? 'Generating...' : 'Generate Closing Reports'}
          </button>
        </div>

        {(reports || step >= 3) && <ClosingReportsViewer reports={reports} />}
      </div>

      {/* Step 4: Firm Backup & Verification */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Step 4 — Generate & Verify Firm Backup</h3>
            <p className="text-[11px] text-slate-500">Mandatory SHA-256 verified full firm snapshot before closing is permitted.</p>
          </div>
          <div className="flex items-center gap-2">
            {latestVerifiedBackup && (
              <button
                type="button"
                onClick={() => handleDownloadBackup(latestVerifiedBackup.id, latestVerifiedBackup.fileName)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Verified Backup
              </button>
            )}
            <button
              type="button"
              disabled={isClosed || !capabilities?.canBackup || busyStep === 'backup'}
              onClick={handleGenerateBackup}
              className="px-4 py-2 rounded-lg bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <DatabaseBackup className="w-4 h-4" />
              {busyStep === 'backup' ? 'Creating & Verifying...' : 'Generate & Verify Backup'}
            </button>
          </div>
        </div>

        {(backup || summary?.latestBackup) && (
          <div className={`p-3 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
            (backup || summary?.latestBackup)?.verified ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}>
            <div>
              <strong>Status:</strong> {(backup || summary?.latestBackup)?.status} •{' '}
              <strong>File:</strong> {(backup || summary?.latestBackup)?.fileName} •{' '}
              <span className="font-mono text-[10px]">SHA-256: {(backup || summary?.latestBackup)?.checksumSha256?.slice(0, 18)}...</span>
            </div>
            {(backup || summary?.latestBackup)?.verified && (
              <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                <ShieldCheck className="w-4 h-4" /> Integrity Verified
              </span>
            )}
          </div>
        )}
      </div>

      {/* Step 5: Calculate Opening Balances */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Step 5 — Calculate Next-Year Opening Balances</h3>
            <p className="text-[11px] text-slate-500">Closes Revenue & Expenses to Retained Earnings and carries forward Cash, Bank, Parties, Stock & Balance Sheet accounts.</p>
          </div>
          <button
            type="button"
            disabled={isClosed || !capabilities?.canValidateAndReport || busyStep === 'opening'}
            onClick={handleCalculateOpening}
            className="px-4 py-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Scale className="w-4 h-4" />
            {busyStep === 'opening' ? 'Calculating...' : 'Calculate & Verify Opening Balances'}
          </button>
        </div>

        {effectiveOpening && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500">Target Next FY</div>
              <div className="font-bold text-slate-900 mt-1">{effectiveOpening.targetFyLabel}</div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500">Opening Dr = Cr</div>
              <div className="font-bold text-slate-900 mt-1">{formatMoney(effectiveOpening.totalDebit)}</div>
            </div>
            <div className="p-3 rounded-lg bg-purple-50 border border-purple-200">
              <div className="text-[11px] text-[#753c8d]">Net Profit Transferred</div>
              <div className="font-bold text-[#753c8d] mt-1">{formatMoney(effectiveOpening.netProfitTransferred)}</div>
            </div>
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
              <div className="text-[11px] text-emerald-700">Balance Check</div>
              <div className="font-bold text-emerald-800 mt-1">
                {effectiveOpening.balanced ? 'Balanced' : `Mismatch ${formatMoney(effectiveOpening.balanceDifference)}`}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Step 6 & 7 Trigger */}
      {!isClosed && (
        <div className="bg-gradient-to-r from-[#753c8d]/5 to-[#85c041]/10 border border-[#753c8d]/25 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900">Step 6 & 7 — Final Owner Approval & Close Financial Year</h3>
            <p className="text-xs text-slate-600">
              Locks <strong>{targetFy?.label}</strong>, preserves all historical records read-only, posts Year-End Closing into Retained Earnings, activates{' '}
              <strong>{summary?.nextFyLabel || 'Next Financial Year'}</strong>, and initializes numbering sequences.
            </p>
          </div>
          <button
            type="button"
            disabled={!capabilities?.canClose || !latestVerifiedBackup || valHasBlockers}
            onClick={() => {
              setConfirmationText('');
              setShowFinalConfirmModal(true);
            }}
            className="px-6 py-2.5 rounded-full bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs shadow-md disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            Review & Complete Closing
          </button>
        </div>
      )}

      {/* Step 6 Confirmation Dialog */}
      {showFinalConfirmModal && (
        <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Final Confirmation — Close {targetFy?.label}</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  This atomic action closes {targetFy?.label}, posts Year-End Closing entries, and activates {summary?.nextFyLabel}. Historical invoices & reports remain intact and read-only.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <div><span className="text-slate-500">Firm:</span> <strong>{summary?.firmName}</strong></div>
              <div><span className="text-slate-500">Closing Year:</span> <strong>{targetFy?.label}</strong></div>
              <div><span className="text-slate-500">Closing Date:</span> <strong>{closingDate}</strong></div>
              <div><span className="text-slate-500">Backup Verified:</span> <strong className="text-emerald-700">{latestVerifiedBackup ? 'YES' : 'NO'}</strong></div>
              <div><span className="text-slate-500">Validation:</span> <strong>{valHasBlockers ? 'Blockers Present' : 'Passed'}</strong></div>
              <div><span className="text-slate-500">Transactions:</span> <strong>{summary?.transactionCount}</strong></div>
              <div><span className="text-slate-500">Opening Balance:</span> <strong>{effectiveOpening?.balanced ? `Balanced (${formatMoney(effectiveOpening.totalDebit)})` : 'Auto-Calculated on Close'}</strong></div>
              <div><span className="text-slate-500">Next FY:</span> <strong className="text-[#753c8d]">{summary?.nextFyLabel}</strong></div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={resetSequences}
                onChange={(e) => setResetSequences(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Initialize & reset {summary?.nextFyLabel} invoice/transaction numbering sequences from 1</span>
            </label>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 mb-1">
                Type <code className="px-1.5 py-0.5 bg-slate-100 rounded text-[#753c8d]">CLOSE FY {targetFy?.fyCode}</code> to confirm
              </label>
              <input
                type="text"
                value={confirmationText}
                onChange={(e) => setConfirmationText(e.target.value)}
                placeholder={`CLOSE FY ${targetFy?.fyCode}`}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold text-slate-900"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowFinalConfirmModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyStep === 'close' || confirmationText.trim().toUpperCase() !== `CLOSE FY ${targetFy?.fyCode}`.toUpperCase()}
                onClick={handleCompleteClose}
                className="px-5 py-2 rounded-lg bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {busyStep === 'close' ? 'Closing Books...' : 'Confirm & Complete Closing'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
