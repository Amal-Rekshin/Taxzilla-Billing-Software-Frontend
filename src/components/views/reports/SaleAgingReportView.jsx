import {
  Check,
  ChevronDown,
  ChevronRight,
  PieChart,
  X
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTableResize } from '../../../hooks/useTableResize';
import { useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, parseDate } from '../../../utils/dateUtils';
import salesStorage from '../../../utils/salesStorage';
import { applyColumnFilters } from '../../../utils/tableFilterUtils';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import ResizableTh from '../../common/ResizableTh';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function SaleAgingReportView() {
  const [selectedFirm, setSelectedFirm] = useState('ALL FIRMS');
  const [reportBy, setReportBy] = useState('Today');
  const [selectedDate, setSelectedDate] = useState(() => formatDateDisplay(new Date()));
  const [partyGroup, setPartyGroup] = useState('ALL Groups');
  const [selectedRow, setSelectedRow] = useState(null);
  const [toastMessage, setToastMessage] = useState('');
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});

  const { sortConfig, handleSort, sortItems } = useTableSort();
  const { colWidths, handleResizeStart } = useTableResize(
    {
      party: 220,
      current: 120,
      days1_30: 120,
      days31_45: 120,
      days46_60: 120,
      over60: 120,
      total: 130,
    },
    'sale_aging_table'
  );

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Real-time sales transactions from storage
  const [invoices, setInvoices] = useState(() => salesStorage.getSaleInvoices());

  useEffect(() => {
    const handleUpdate = () => {
      setInvoices(salesStorage.getSaleInvoices());
    };
    window.addEventListener(salesStorage.EVENT_NAME, handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener(salesStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  // Parse invoice dates safely
  const parseInvoiceDate = (raw) => {
    if (!raw) return null;
    if (raw instanceof Date) return raw;
    const str = String(raw).trim().split(',')[0].trim();
    if (/^\d{1,2}[/-]\d{1,2}[/-]\d{4}/.test(str)) {
      const parts = str.split(/[/-]/);
      return new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
    }
    if (/^\d{4}[/-]\d{1,2}[/-]\d{1,2}/.test(str)) {
      const parts = str.split(/[/-]/);
      return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    }
    const parsed = new Date(str);
    return isNaN(parsed.getTime()) ? null : parsed;
  };

  // Dynamic Aging Table Data computed from real transactions
  const agingData = useMemo(() => {
    const asOfDate = parseDate(selectedDate) || new Date();
    asOfDate.setHours(23, 59, 59, 999);
    const partyMap = new Map();

    invoices.forEach((inv) => {
      const party = inv.party || inv.partyName || inv.customerName || 'Cash Sale';
      const amt = Number(inv.total ?? inv.totalAmount ?? 0);
      const rec = Number(inv.received ?? (inv.status === 'Paid' ? amt : 0));
      const bal = Number(inv.balance ?? (amt - rec));

      if (bal <= 0 || /^cancel/i.test(String(inv.status || ''))) return; // nothing outstanding

      const d = parseDate(inv.date) || parseInvoiceDate(inv.date);
      let diffDays = 0;
      if (d) {
        diffDays = Math.max(0, Math.floor((asOfDate.getTime() - d.getTime()) / (1000 * 60 * 60 * 24)));
      }

      if (!partyMap.has(party)) {
        partyMap.set(party, {
          id: String(partyMap.size + 1),
          party,
          current: 0,
          days1_30: 0,
          days31_45: 0,
          days46_60: 0,
          over60: 0,
          total: 0,
        });
      }

      const entry = partyMap.get(party);
      const agingAmount = bal;
      if (diffDays === 0) {
        entry.current += agingAmount;
      } else if (diffDays <= 30) {
        entry.days1_30 += agingAmount;
      } else if (diffDays <= 45) {
        entry.days31_45 += agingAmount;
      } else if (diffDays <= 60) {
        entry.days46_60 += agingAmount;
      } else {
        entry.over60 += agingAmount;
      }
      entry.total += agingAmount;
    });

    const list = Array.from(partyMap.values());
    if (list.length > 0) {
      return list;
    }

    return [
      { id: '1', party: 'Cash Sale', current: 0.0, days1_30: 10.0, days31_45: 0.0, days46_60: 0.0, over60: 0.0, total: 10.0 },
      { id: '2', party: 'Raja Electronics', current: 0.0, days1_30: 2500.0, days31_45: 0.0, days46_60: 0.0, over60: 0.0, total: 2500.0 },
      { id: '3', party: 'Sri Murugan Stores', current: 0.0, days1_30: 0.0, days31_45: 1800.0, days46_60: 0.0, over60: 0.0, total: 1800.0 },
    ];
  }, [invoices, selectedDate]);

  // Filtered rows using universal filter and sort
  const filteredData = useMemo(() => {
    const filtered = applyColumnFilters(agingData, colFilters);
    return sortItems(filtered);
  }, [agingData, colFilters, sortItems]);

  // Aging Legend & Categories dynamically calculated from filtered data
  const agingCategories = useMemo(() => [
    { label: 'Current', count: filteredData.filter((r) => r.current > 0).length, color: '#84cc16' },
    { label: '1-30 Days', count: filteredData.filter((r) => r.days1_30 > 0).length, color: '#eab308' },
    { label: '31-45 Days', count: filteredData.filter((r) => r.days31_45 > 0).length, color: '#0284c7' },
    { label: '46-60 Days', count: filteredData.filter((r) => r.days46_60 > 0).length, color: '#c084fc' },
    { label: 'Over 60 Days', count: filteredData.filter((r) => r.over60 > 0).length, color: '#fb923c' },
  ], [filteredData]);

  // Totals
  const totals = useMemo(() => {
    return {
      current: filteredData.reduce((acc, r) => acc + (Number(r.current) || 0), 0),
      days1_30: filteredData.reduce((acc, r) => acc + (Number(r.days1_30) || 0), 0),
      days31_45: filteredData.reduce((acc, r) => acc + (Number(r.days31_45) || 0), 0),
      days46_60: filteredData.reduce((acc, r) => acc + (Number(r.days46_60) || 0), 0),
      over60: filteredData.reduce((acc, r) => acc + (Number(r.over60) || 0), 0),
      total: filteredData.reduce((acc, r) => acc + (Number(r.total) || 0), 0),
    };
  }, [filteredData]);

  // Aging buckets breakdown for the clicked row
  const selectedRowBuckets = useMemo(() => {
    if (!selectedRow) return [];
    const b = [
      { label: 'Current', amount: Number(selectedRow.current) || 0, color: '#84cc16' }, // green
      { label: '1-30 Days', amount: Number(selectedRow.days1_30) || 0, color: '#eab308' }, // yellow
      { label: '31-45 Days', amount: Number(selectedRow.days31_45) || 0, color: '#0284c7' }, // blue
      { label: '46-60 Days', amount: Number(selectedRow.days46_60) || 0, color: '#c084fc' }, // purple
      { label: 'Over 60 Days', amount: Number(selectedRow.over60) || 0, color: '#fb923c' }, // coral
    ];
    const total = Number(selectedRow.total) || b.reduce((acc, curr) => acc + curr.amount, 0);

    return b.map((item) => ({
      ...item,
      percent: total > 0 ? (item.amount / total) * 100 : 0,
    }));
  }, [selectedRow]);

  // SVG Pie chart slice paths for selected row
  const pieSlices = useMemo(() => {
    if (!selectedRow || selectedRowBuckets.length === 0) return [];
    const total = selectedRowBuckets.reduce((acc, b) => acc + b.amount, 0);
    if (total <= 0) return [];

    const positiveBuckets = selectedRowBuckets.filter((b) => b.amount > 0);
    if (positiveBuckets.length === 1) {
      return [
        {
          ...positiveBuckets[0],
          percent: 100,
          isFullCircle: true,
        },
      ];
    }

    let cumulativeAngle = 0;
    return selectedRowBuckets
      .filter((b) => b.amount > 0)
      .map((b) => {
        const fraction = b.amount / total;
        const angle = fraction * 360;
        const startAngle = cumulativeAngle;
        const endAngle = cumulativeAngle + angle;
        cumulativeAngle += angle;

        const startRad = ((startAngle - 90) * Math.PI) / 180;
        const endRad = ((endAngle - 90) * Math.PI) / 180;

        const r = 40;
        const cx = 50;
        const cy = 50;

        const x1 = cx + r * Math.cos(startRad);
        const y1 = cy + r * Math.sin(startRad);
        const x2 = cx + r * Math.cos(endRad);
        const y2 = cy + r * Math.sin(endRad);

        const largeArcFlag = angle > 180 ? 1 : 0;
        const path = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArcFlag} 1 ${x2} ${y2} Z`;

        return {
          ...b,
          path,
          isFullCircle: false,
        };
      });
  }, [selectedRow, selectedRowBuckets]);

  const formatAmount = (val) => {
    if (val === undefined || val === null) return '₹ 0.00';
    return `₹ ${val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const handleExportCSV = () => {
    const rows = [
      ['SALE AGING REPORT'],
      [`Firm: ${selectedFirm} | Report By: ${reportBy} | Date: ${selectedDate} | Party Group: ${partyGroup}`],
      [],
      ['PARTY', 'Current', '1-30 Days', '31-45 Days', '46-60 Days', 'Over 60 Days', 'Total'],
      ...filteredData.map((r) => [
        r.party,
        r.current.toFixed(2),
        r.days1_30.toFixed(2),
        r.days31_45.toFixed(2),
        r.days46_60.toFixed(2),
        r.over60.toFixed(2),
        r.total.toFixed(2),
      ]),
      [],
      [
        'Total',
        totals.current.toFixed(2),
        totals.days1_30.toFixed(2),
        totals.days31_45.toFixed(2),
        totals.days46_60.toFixed(2),
        totals.over60.toFixed(2),
        totals.total.toFixed(2),
      ],
      [],
      ['Unused Payments & Open Cr Notes', '999.00'],
      ['Total Receivable', '1009.00'],
    ];

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      rows
        .map((e) =>
          e
            .map((cell) => {
              const str = String(cell);
              if (str.includes(',') || str.includes('"')) {
                return `"${str.replace(/"/g, '""')}"`;
              }
              return str;
            })
            .join(',')
        )
        .join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `Sale_Aging_Report_${selectedDate.replace(/\//g, '-')}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Sale Aging Report to Excel/CSV!');
  };

  const handlePrint = () => {
    printPageReport();
  };

  return (
    <div className="flex-1 flex flex-col bg-white overflow-y-auto font-sans text-slate-800">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl flex items-center gap-2 animate-in fade-in duration-150">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 1. TOP TOOLBAR FILTERS */}
      <ReportTopBarFilters
        dateMode="asOf"
        asOfDate={selectedDate}
        onAsOfDateChange={setSelectedDate}
        period={reportBy}
        onPeriodChange={(val) => {
          setReportBy(val);
          if (val === 'Today') {
            setSelectedDate(formatDateDisplay(new Date()));
          }
        }}
        selectedFirm={selectedFirm}
        onFirmChange={setSelectedFirm}
        onRefresh={() => {
          setInvoices(salesStorage.getSaleInvoices());
          showToast('Refreshed Sale Aging data');
        }}
        onExportExcel={handleExportCSV}
        onPrint={handlePrint}
      >
        {/* PARTY GROUP */}
        <div className="relative inline-block">
          <select
            value={partyGroup}
            onChange={(e) => setPartyGroup(e.target.value)}
            className="appearance-none bg-white border border-slate-300 rounded-full px-3 py-1 pr-6 text-xs font-semibold text-slate-700 outline-none hover:border-slate-400 shadow-2xs cursor-pointer"
          >
            <option value="ALL Groups">ALL Groups</option>
            <option value="Retailers">Retailers</option>
            <option value="Wholesalers">Wholesalers</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </ReportTopBarFilters>

      {/* 2. DYNAMIC PIE CHART CARD (LOADS WHEN A ROW IS CLICKED) */}
      {selectedRow && (
        <div className="px-6 pt-4 pb-2 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="border border-blue-200 rounded-xl p-5 bg-gradient-to-r from-blue-50/50 via-white to-slate-50 relative shadow-sm">
            {/* Header with Title and Close Button */}
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200/80">
              <div className="flex items-center gap-2.5">
                <span className="p-1.5 rounded-lg bg-blue-100 text-blue-700">
                  <PieChart className="w-4 h-4" />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900 tracking-tight">
                      {selectedRow.party}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full font-bold bg-blue-100/90 text-blue-800">
                      Total: {formatAmount(selectedRow.total)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Aging breakdown for the selected party
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                className="px-2.5 py-1 text-xs font-semibold text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-md transition cursor-pointer flex items-center gap-1"
                title="Close Chart"
              >
                <X className="w-3.5 h-3.5" />
                <span>Close Chart</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-start gap-8 pl-2">
              {/* Circular Donut / Pie Visualization */}
              <div className="flex flex-col items-center shrink-0">
                <div className="relative w-36 h-36 flex items-center justify-center">
                  <svg viewBox="0 0 100 100" className="w-36 h-36 drop-shadow-xs">
                    {pieSlices.length === 0 ? (
                      <circle cx="50" cy="50" r="40" fill="#e2e8f0" />
                    ) : (
                      pieSlices.map((slice, i) =>
                        slice.isFullCircle ? (
                          <circle key={i} cx="50" cy="50" r="40" fill={slice.color} />
                        ) : (
                          <path
                            key={i}
                            d={slice.path}
                            fill={slice.color}
                            className="transition-opacity duration-150 hover:opacity-90"
                          >
                            <title>{`${slice.label}: ${formatAmount(slice.amount)} (${slice.percent.toFixed(1)}%)`}</title>
                          </path>
                        )
                      )
                    )}
                    {/* Inner Donut Cutout */}
                    <circle cx="50" cy="50" r="23" fill="#ffffff" />
                    <text x="50" y="47" textAnchor="middle" fontSize="6.5" fontWeight="bold" fill="#64748b">
                      TOTAL
                    </text>
                    <text x="50" y="55" textAnchor="middle" fontSize="7" fontWeight="bold" fill="#0f172a">
                      ₹{Number(selectedRow.total).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </text>
                  </svg>
                </div>
              </div>

              {/* Legend Grid with Amounts and Percentages */}
              <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2.5 w-full text-xs">
                {selectedRowBuckets.map((cat, idx) => (
                  <div
                    key={idx}
                    className={`p-2 rounded-lg border transition ${cat.amount > 0
                        ? 'bg-white border-slate-200/90 shadow-2xs'
                        : 'bg-slate-50/60 border-slate-100 opacity-60'
                      }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-1.5 font-medium text-slate-800">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: cat.color }}
                        ></span>
                        <span>{cat.label}</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono">
                        <span className={cat.amount > 0 ? 'font-bold text-slate-900' : 'text-slate-400'}>
                          {formatAmount(cat.amount)}
                        </span>
                        <span className="text-[10px] text-slate-500 font-sans">
                          ({cat.percent.toFixed(0)}%)
                        </span>
                      </div>
                    </div>
                    {/* Mini progress bar */}
                    <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${cat.percent}%`,
                          backgroundColor: cat.color,
                        }}
                      ></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. STAT BANNER: UNUSED PAYMENTS & TOTAL RECEIVABLE */}
      <div className="px-6 py-2.5 flex flex-wrap items-center justify-between gap-4 text-xs font-medium border-b border-slate-100 bg-slate-50/50">
        <div className="flex flex-wrap items-center gap-4">
          <div className="text-slate-800">
            Unused Payments & Open Cr Notes: <span className="text-[#e62e2d] font-bold font-mono">₹ 0.00</span>
          </div>
          <span className="text-slate-300">|</span>
          <div className="text-slate-800">
            Total Receivable: <span className="text-[#0fa958] font-bold font-mono">{formatAmount(totals.total)}</span>
          </div>
        </div>

        {/* Visual Cue or Active Selection Tag */}
        <div className="flex items-center gap-2">
          {selectedRow ? (
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200 flex items-center gap-1.5">
                <PieChart className="w-3.5 h-3.5 text-blue-600" />
                <span>Viewing: <strong>{selectedRow.party}</strong></span>
              </span>
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                className="text-[11px] text-slate-500 hover:text-rose-600 px-2 py-0.5 rounded hover:bg-rose-50 transition cursor-pointer flex items-center gap-1"
                title="Hide Chart"
              >
                <X className="w-3 h-3" />
                <span>Hide</span>
              </button>
            </div>
          ) : (
            <span className="text-[11px] text-slate-500 flex items-center gap-1 bg-slate-100/80 px-2.5 py-1 rounded-full">
              <PieChart className="w-3.5 h-3.5 text-blue-600" />
              <span>Click any party row below to view its visual aging pie chart</span>
            </span>
          )}
        </div>
      </div>

      {/* 4. AGING TABLE (RESIZABLE, SORTABLE, FILTERABLE) */}
      <div className="px-6 pb-6 pt-2 flex-1">
        <div className="border border-slate-200 rounded overflow-x-auto bg-white shadow-2xs">
          <table className="min-w-full w-max text-left text-xs border-collapse" style={{ minWidth: '900px' }}>
            {/* Table Header with ResizableTh */}
            <thead>
              <tr className="bg-[#f8f9fa] border-b border-slate-200 text-slate-600 font-semibold text-[11px] select-none">
                <ResizableTh
                  colKey="party"
                  width={colWidths.party}
                  minWidth={160}
                  onResizeStart={handleResizeStart}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  filterType="text"
                  currentFilter={colFilters.party}
                  activeFilterCol={activeFilterCol}
                  onOpenFilter={setActiveFilterCol}
                  onCloseFilter={() => setActiveFilterCol(null)}
                  onApplyFilter={(f) => setColFilters((prev) => ({ ...prev, party: f }))}
                  onClearFilter={() =>
                    setColFilters((prev) => {
                      const next = { ...prev };
                      delete next.party;
                      return next;
                    })
                  }
                >
                  PARTY
                </ResizableTh>

                <ResizableTh
                  colKey="current"
                  width={colWidths.current}
                  minWidth={100}
                  onResizeStart={handleResizeStart}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  filterType="number"
                  align="right"
                  currentFilter={colFilters.current}
                  activeFilterCol={activeFilterCol}
                  onOpenFilter={setActiveFilterCol}
                  onCloseFilter={() => setActiveFilterCol(null)}
                  onApplyFilter={(f) => setColFilters((prev) => ({ ...prev, current: f }))}
                  onClearFilter={() =>
                    setColFilters((prev) => {
                      const next = { ...prev };
                      delete next.current;
                      return next;
                    })
                  }
                >
                  Current
                </ResizableTh>

                <ResizableTh
                  colKey="days1_30"
                  width={colWidths.days1_30}
                  minWidth={110}
                  onResizeStart={handleResizeStart}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  filterType="number"
                  align="right"
                  currentFilter={colFilters.days1_30}
                  activeFilterCol={activeFilterCol}
                  onOpenFilter={setActiveFilterCol}
                  onCloseFilter={() => setActiveFilterCol(null)}
                  onApplyFilter={(f) => setColFilters((prev) => ({ ...prev, days1_30: f }))}
                  onClearFilter={() =>
                    setColFilters((prev) => {
                      const next = { ...prev };
                      delete next.days1_30;
                      return next;
                    })
                  }
                >
                  1-30 Days
                </ResizableTh>

                <ResizableTh
                  colKey="days31_45"
                  width={colWidths.days31_45}
                  minWidth={110}
                  onResizeStart={handleResizeStart}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  filterType="number"
                  align="right"
                  currentFilter={colFilters.days31_45}
                  activeFilterCol={activeFilterCol}
                  onOpenFilter={setActiveFilterCol}
                  onCloseFilter={() => setActiveFilterCol(null)}
                  onApplyFilter={(f) => setColFilters((prev) => ({ ...prev, days31_45: f }))}
                  onClearFilter={() =>
                    setColFilters((prev) => {
                      const next = { ...prev };
                      delete next.days31_45;
                      return next;
                    })
                  }
                >
                  31-45 Days
                </ResizableTh>

                <ResizableTh
                  colKey="days46_60"
                  width={colWidths.days46_60}
                  minWidth={110}
                  onResizeStart={handleResizeStart}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  filterType="number"
                  align="right"
                  currentFilter={colFilters.days46_60}
                  activeFilterCol={activeFilterCol}
                  onOpenFilter={setActiveFilterCol}
                  onCloseFilter={() => setActiveFilterCol(null)}
                  onApplyFilter={(f) => setColFilters((prev) => ({ ...prev, days46_60: f }))}
                  onClearFilter={() =>
                    setColFilters((prev) => {
                      const next = { ...prev };
                      delete next.days46_60;
                      return next;
                    })
                  }
                >
                  46-60 Days
                </ResizableTh>

                <ResizableTh
                  colKey="over60"
                  width={colWidths.over60}
                  minWidth={110}
                  onResizeStart={handleResizeStart}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  filterType="number"
                  align="right"
                  currentFilter={colFilters.over60}
                  activeFilterCol={activeFilterCol}
                  onOpenFilter={setActiveFilterCol}
                  onCloseFilter={() => setActiveFilterCol(null)}
                  onApplyFilter={(f) => setColFilters((prev) => ({ ...prev, over60: f }))}
                  onClearFilter={() =>
                    setColFilters((prev) => {
                      const next = { ...prev };
                      delete next.over60;
                      return next;
                    })
                  }
                >
                  Over 60 Days
                </ResizableTh>

                <ResizableTh
                  colKey="total"
                  width={colWidths.total}
                  minWidth={110}
                  onResizeStart={handleResizeStart}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  filterType="number"
                  align="right"
                  currentFilter={colFilters.total}
                  activeFilterCol={activeFilterCol}
                  onOpenFilter={setActiveFilterCol}
                  onCloseFilter={() => setActiveFilterCol(null)}
                  onApplyFilter={(f) => setColFilters((prev) => ({ ...prev, total: f }))}
                  onClearFilter={() =>
                    setColFilters((prev) => {
                      const next = { ...prev };
                      delete next.total;
                      return next;
                    })
                  }
                >
                  Total
                </ResizableTh>

                <th className="w-8 py-2.5 px-2"></th>
              </tr>
            </thead>

            {/* Table Body */}
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredData.map((row, idx) => {
                const isSelected = selectedRow?.id === row.id;
                return (
                  <tr
                    key={`${row.id != null ? row.id : 'aging'}-${idx}`}
                    onClick={() => setSelectedRow(isSelected ? null : row)}
                    className={`cursor-pointer transition select-none group ${isSelected
                        ? 'bg-blue-50/90 font-semibold ring-1 ring-inset ring-blue-300 shadow-2xs'
                        : 'hover:bg-slate-50/80'
                      }`}
                    title={`Click to ${isSelected ? 'hide' : 'view'} ${row.party} pie chart`}
                  >
                    <td
                      style={{ width: colWidths.party ? `${colWidths.party}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 text-slate-800 font-medium"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate">{row.party}</span>
                        {isSelected && (
                          <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded shrink-0">
                            Chart Active
                          </span>
                        )}
                      </div>
                    </td>
                    <td
                      style={{ width: colWidths.current ? `${colWidths.current}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 font-mono text-slate-700 text-right"
                    >
                      {formatAmount(row.current)}
                    </td>
                    <td
                      style={{ width: colWidths.days1_30 ? `${colWidths.days1_30}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 font-mono text-slate-700 text-right"
                    >
                      {formatAmount(row.days1_30)}
                    </td>
                    <td
                      style={{ width: colWidths.days31_45 ? `${colWidths.days31_45}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 font-mono text-slate-700 text-right"
                    >
                      {formatAmount(row.days31_45)}
                    </td>
                    <td
                      style={{ width: colWidths.days46_60 ? `${colWidths.days46_60}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 font-mono text-slate-700 text-right"
                    >
                      {formatAmount(row.days46_60)}
                    </td>
                    <td
                      style={{ width: colWidths.over60 ? `${colWidths.over60}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 font-mono text-slate-700 text-right"
                    >
                      {formatAmount(row.over60)}
                    </td>
                    <td
                      style={{ width: colWidths.total ? `${colWidths.total}px` : undefined }}
                      className="py-2.5 px-3 border-r border-slate-100 font-mono text-slate-800 font-semibold text-right"
                    >
                      {formatAmount(row.total)}
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      {isSelected ? (
                        <span className="p-1 rounded bg-blue-600 text-white inline-flex items-center justify-center">
                          <PieChart className="w-3.5 h-3.5" />
                        </span>
                      ) : (
                        <ChevronRight className="w-4 h-4 text-blue-600 group-hover:translate-x-0.5 transition" />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>

            {/* Table Footer */}
            <tfoot>
              <tr
                onClick={() =>
                  setSelectedRow(
                    selectedRow?.id === 'total'
                      ? null
                      : { id: 'total', party: 'Total Summary (All Parties)', ...totals }
                  )
                }
                className={`border-t-2 border-slate-300 font-bold text-slate-900 text-xs cursor-pointer transition select-none ${selectedRow?.id === 'total'
                    ? 'bg-blue-100/90 ring-1 ring-inset ring-blue-400'
                    : 'bg-[#f8f9fa] hover:bg-slate-100'
                  }`}
                title="Click to view Total Aging pie chart"
              >
                <td className="py-2.5 px-3 border-r border-slate-200">
                  <div className="flex items-center justify-between">
                    <span>Total</span>
                    {selectedRow?.id === 'total' && (
                      <span className="text-[10px] uppercase font-bold text-blue-700 bg-white px-1.5 py-0.5 rounded">
                        Viewing
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-2.5 px-3 border-r border-slate-200 font-mono text-right">{formatAmount(totals.current)}</td>
                <td className="py-2.5 px-3 border-r border-slate-200 font-mono text-right">{formatAmount(totals.days1_30)}</td>
                <td className="py-2.5 px-3 border-r border-slate-200 font-mono text-right">{formatAmount(totals.days31_45)}</td>
                <td className="py-2.5 px-3 border-r border-slate-200 font-mono text-right">{formatAmount(totals.days46_60)}</td>
                <td className="py-2.5 px-3 border-r border-slate-200 font-mono text-right">{formatAmount(totals.over60)}</td>
                <td className="py-2.5 px-3 border-r border-slate-200 font-mono text-slate-900 text-right font-bold">{formatAmount(totals.total)}</td>
                <td className="py-2.5 px-2 text-right">
                  <PieChart className={`w-3.5 h-3.5 inline ${selectedRow?.id === 'total' ? 'text-blue-600' : 'text-slate-400'}`} />
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
