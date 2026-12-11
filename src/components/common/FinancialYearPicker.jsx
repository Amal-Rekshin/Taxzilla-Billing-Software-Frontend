import { AlertTriangle, CalendarRange, Check, ChevronDown, Lock } from 'lucide-react';
import React, { useRef, useState } from 'react';
import useClickOutside from '../../hooks/useClickOutside';
import { useFinancialYear } from '../../utils/financialYearStore';

const STATUS_BADGE = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CLOSING_IN_PROGRESS: 'bg-amber-50 text-amber-800 border-amber-200',
  CLOSED: 'bg-slate-100 text-slate-700 border-slate-300',
  ARCHIVED: 'bg-slate-100 text-slate-600 border-slate-300',
  REOPENED: 'bg-purple-50 text-[#753c8d] border-purple-200',
  UPCOMING: 'bg-sky-50 text-sky-700 border-sky-200',
  PENDING_REVIEW: 'bg-amber-50 text-amber-700 border-amber-200',
};

const STATUS_TEXT = {
  ACTIVE: 'Active',
  CLOSING_IN_PROGRESS: 'Closing Pending',
  CLOSED: 'Closed',
  ARCHIVED: 'Archived',
  REOPENED: 'Reopened',
  UPCOMING: 'Upcoming',
  PENDING_REVIEW: 'Pending Review',
};

export default function FinancialYearPicker({ onNavigate }) {
  const {
    firmId,
    financialYears,
    selectedFinancialYear,
    expiredPendingClosing,
    isHistoricalReadOnly,
    selectFinancialYear,
  } = useFinancialYear();

  const [open, setOpen] = useState(false);
  const dropdownRef = useRef(null);
  useClickOutside(dropdownRef, () => setOpen(false));

  if (!firmId || !selectedFinancialYear) {
    return null;
  }

  const hasPendingClosing = expiredPendingClosing.length > 0;

  return (
    <div className="relative" ref={dropdownRef} data-testid="financial-year-picker">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition cursor-pointer ${
          isHistoricalReadOnly
            ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
        }`}
        title={`Selected Financial Year: ${selectedFinancialYear.label} (${selectedFinancialYear.status})`}
      >
        {isHistoricalReadOnly ? (
          <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
        ) : (
          <CalendarRange className="w-3.5 h-3.5 text-[#753c8d] shrink-0" />
        )}
        <span className="max-w-[120px] truncate">{selectedFinancialYear.label}</span>
        {isHistoricalReadOnly && (
          <span className="hidden sm:inline px-1.5 py-0.2 rounded bg-amber-200/70 text-amber-900 text-[10px] font-bold">
            Read-Only
          </span>
        )}
        {hasPendingClosing && !isHistoricalReadOnly && (
          <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" title="Previous Financial Year closing pending" />
        )}
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-72 bg-white rounded-xl border border-slate-200 shadow-xl py-2 z-50 text-xs">
          <div className="px-3 pb-2 border-b border-slate-100 flex items-center justify-between">
            <span className="font-bold text-slate-800 uppercase tracking-wider text-[10px]">Financial Years</span>
            {typeof onNavigate === 'function' && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onNavigate('/close-financial-year');
                }}
                className="text-[11px] font-bold text-[#753c8d] hover:underline cursor-pointer"
              >
                Manage / Close FY
              </button>
            )}
          </div>

          {hasPendingClosing && (
            <div className="mx-2 mt-2 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <span>
                {expiredPendingClosing[0].label} has ended and awaits closing.
              </span>
            </div>
          )}

          <div className="max-h-64 overflow-y-auto py-1">
            {financialYears.map((fy) => {
              const isSelected = String(fy.id) === String(selectedFinancialYear.id);
              const badgeCls = STATUS_BADGE[fy.status] || STATUS_BADGE.ACTIVE;
              const statusText = STATUS_TEXT[fy.status] || fy.status;
              return (
                <button
                  key={fy.id}
                  type="button"
                  onClick={() => {
                    selectFinancialYear(fy);
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2 flex items-center justify-between text-left hover:bg-slate-50 transition cursor-pointer ${
                    isSelected ? 'bg-purple-50/70' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`font-bold ${isSelected ? 'text-[#753c8d]' : 'text-slate-800'}`}>
                        {fy.label}
                      </span>
                      {fy.isCurrent && (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1 rounded">
                          Current
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {fy.startDate} to {fy.endDate}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${badgeCls}`}>
                      {statusText}
                    </span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#753c8d]" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
