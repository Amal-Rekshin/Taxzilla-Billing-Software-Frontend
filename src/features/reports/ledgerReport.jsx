/**
 * Item 10: shared pieces of the server-computed accounting reports (Trial Balance, Balance Sheet).
 * The browser only formats what GET /reports/trial-balance and /reports/balance-sheet return: no figure is
 * computed, merged or plugged here. Party accounts (one ledger account per party, thousands on a busy firm) are
 * grouped under Sundry Debtors / Creditors and rendered virtualised when expanded.
 */
import { useVirtualizer } from '@tanstack/react-virtual';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { useRef } from 'react';
import { BASIS_PARTIAL, money, num } from './ledgerReportUtils';

/** What the report covers: shown whenever the firm's older documents are not in the ledger yet. */
export function BasisNote({ basis }) {
  if (basis !== BASIS_PARTIAL) return null;
  return (
    <p data-testid="report-basis-note" className="mx-4 mt-3 px-3 py-2 text-xs rounded-lg border border-amber-200 bg-amber-50 text-amber-800 flex gap-2">
      <Info className="w-4 h-4 shrink-0" />
      <span>
        This firm&apos;s older sales, purchases, payments and expenses are still being moved into the general ledger.
        Until that is verified, this report shows journal vouchers and loans only. Profit &amp; Loss and GST reports
        already include every document.
      </span>
    </p>
  );
}

/** Difference is shown, never hidden: zero means debits equal credits. */
export function DifferenceBadge({ difference, testId = 'report-difference' }) {
  const d = num(difference);
  const ok = Math.abs(d) < 0.005;
  return (
    <span data-testid={testId} className={`inline-flex items-center gap-1 font-bold ${ok ? 'text-emerald-700' : 'text-rose-700'}`}>
      {ok
        ? <><CheckCircle2 className="w-3.5 h-3.5" />Balanced (difference ₹ 0.00)</>
        : <><AlertTriangle className="w-3.5 h-3.5" />Out of balance by ₹ {money(d)}</>}
    </span>
  );
}

const ROW_HEIGHT = 30;

/** Long child lists (thousands of parties) render only the visible rows. */
export function VirtualRows({ rows, renderRow, maxHeight = 360, testId }) {
  const parentRef = useRef(null);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
    initialRect: { width: 800, height: maxHeight },
  });
  const height = Math.min(maxHeight, rows.length * ROW_HEIGHT);
  return (
    <div ref={parentRef} data-testid={testId} style={{ maxHeight, height, overflowY: 'auto', contain: 'strict' }}>
      <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
        {virtualizer.getVirtualItems().map((v) => (
          <div key={v.key} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: ROW_HEIGHT, transform: `translateY(${v.start}px)` }}>
            {renderRow(rows[v.index], v.index)}
          </div>
        ))}
      </div>
    </div>
  );
}
