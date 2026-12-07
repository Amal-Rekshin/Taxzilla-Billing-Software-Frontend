import {
  Check,
  ChevronDown,
  Filter,
  Search
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useIsSharedViewOnly } from '../../../features/reports/ReportAccessContext';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, getLiveDatePresets } from '../../../utils/dateUtils';
import partiesStorage from '../../../utils/partiesStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import TableColumnFilterPopover from '../../common/TableColumnFilterPopover';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function AllPartiesReportView() {
  const isSharedViewOnly = useIsSharedViewOnly();
  const defaultDates = useMemo(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] || { startDisplay: formatDateDisplay(new Date()), endDisplay: formatDateDisplay(new Date()) };
  }, []);

  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => defaultDates.startDisplay);
  const [toDate, setToDate] = useState(() => defaultDates.endDisplay);

  const handlePeriodChange = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets();
    if (presets[val]) {
      setFromDate(presets[val].startDisplay);
      setToDate(presets[val].endDisplay);
    }
  };
  const [partyStatusFilter, setPartyStatusFilter] = useState('All parties');
  const [groupFilter, setGroupFilter] = useState('All Groups');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRowIds, setSelectedRowIds] = useState([]);
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const [rawParties, setRawParties] = useState(() => partiesStorage.getParties());

  useEffect(() => {
    const unsubscribe = partiesStorage.subscribe((updated) => {
      setRawParties(updated || []);
    });
    return unsubscribe;
  }, []);

  const partiesList = useMemo(() => {
    return (rawParties || []).map((p, idx) => {
      const curBal = Number(p.currentBalance ?? p.balance ?? 0);
      return {
        id: p.id || idx + 1,
        partyName: p.name || 'Unnamed Party',
        email: p.email && p.email !== '-' ? p.email : '—',
        phone: p.phone && p.phone !== '-' ? p.phone : '—',
        receivableBalance: curBal > 0 ? curBal : null,
        payableBalance: curBal < 0 ? Math.abs(curBal) : null,
        creditLimit: p.creditLimit ? Number(p.creditLimit) : null,
        group: p.partyGroup || p.group || 'General',
      };
    });
  }, [rawParties]);

  // Filtering
  const filteredData = useMemo(() => {
    return partiesList.filter((p) => {
      // Group filter
      if (groupFilter !== 'All Groups' && p.group !== groupFilter) {
        return false;
      }
      // Status filter
      if (partyStatusFilter === 'Receivable' && !p.receivableBalance) return false;
      if (partyStatusFilter === 'Payable' && !p.payableBalance) return false;
      if (partyStatusFilter === 'Zero Balance' && (p.receivableBalance || p.payableBalance)) return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const mName = p.partyName.toLowerCase().includes(q);
        const mEmail = (p.email || '').toLowerCase().includes(q);
        const mPhone = (p.phone || '').toLowerCase().includes(q);
        if (!mName && !mEmail && !mPhone) return false;
      }

      // Column filters
      for (const [key, filterVal] of Object.entries(colFilters)) {
        if (!filterVal || filterVal.type === 'none') continue;
        const val = p[key];
        if (filterVal.type === 'text') {
          const str = String(val ?? '').toLowerCase();
          const target = String(filterVal.value ?? '').toLowerCase();
          if (filterVal.op === 'equals' && str !== target) return false;
          if (filterVal.op === 'contains' && !str.includes(target)) return false;
          if (filterVal.op === 'starts_with' && !str.startsWith(target)) return false;
        }
        if (filterVal.type === 'number') {
          const num = Number(val);
          const target = Number(filterVal.value);
          if (isNaN(num) || isNaN(target)) continue;
          if (filterVal.op === 'equals' && num !== target) return false;
          if (filterVal.op === 'greater' && num <= target) return false;
          if (filterVal.op === 'less' && num >= target) return false;
        }
      }

      return true;
    });
  }, [partiesList, groupFilter, partyStatusFilter, searchQuery, colFilters]);

  // Sorting
  const { sortConfig, handleSort, sortItems } = useTableSort('partyName', 'asc');
  const sortedData = useMemo(() => {
    return sortItems(filteredData || []);
  }, [filteredData, sortItems]);

  // Table resize
  const { colWidths, handleResizeStart } = useTableResize(
    {
      check: 40,
      idx: 50,
      partyName: 240,
      email: 200,
      phone: 180,
      receivableBalance: 180,
      payableBalance: 180,
      creditLimit: 160,
    },
    'all_parties_report_widths'
  );

  // Totals
  const totals = useMemo(() => {
    let receivable = 0;
    let payable = 0;
    (sortedData || []).forEach((row) => {
      receivable += Number(row.receivableBalance || 0);
      payable += Number(row.payableBalance || 0);
    });
    return { receivable, payable };
  }, [sortedData]);

  // Checkbox handling
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedRowIds(sortedData.map((d) => d.id));
    } else {
      setSelectedRowIds([]);
    }
  };

  const handleToggleRow = (id) => {
    setSelectedRowIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const fmt = (val) => {
    if (val === null || val === undefined) return '—';
    return `₹ ${Number(val).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const handleExportExcel = () => {
    const rows = [
      ['ALL PARTIES REPORT'],
      [`Group: ${groupFilter} | Status: ${partyStatusFilter}`],
      [],
      ['#', 'PARTY NAME', 'EMAIL', 'PHONE NO.', 'RECEIVABLE BALANCE', 'PAYABLE BALANCE', 'CREDIT LIMIT'],
      ...sortedData.map((row, idx) => [
        idx + 1,
        row.partyName,
        row.email,
        row.phone,
        row.receivableBalance || 0,
        row.payableBalance || 0,
        row.creditLimit || 0,
      ]),
      [],
      ['Total Receivable', totals.receivable, 'Total Payable', totals.payable],
    ];

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      rows
        .map((e) =>
          e
            .map((cell) => {
              const str = String(cell ?? '');
              return str.includes(',') || str.includes('"') ? `"${str.replace(/"/g, '""')}"` : str;
            })
            .join(',')
        )
        .join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `All_Parties_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported All Parties report to Excel!');
  };

  const handlePrint = () => {
    showToast('Preparing All Parties report for print...');
    printPageReport();
  };

  return (
    <div className="flex-1 flex flex-col bg-white overflow-hidden font-sans text-slate-800">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl flex items-center gap-2 animate-in fade-in duration-150">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* TOP FILTERS BAR */}
      <ReportTopBarFilters
        period={period}
        onPeriodChange={handlePeriodChange}
        fromDate={fromDate}
        onFromDateChange={setFromDate}
        toDate={toDate}
        onToDateChange={setToDate}
        onRefresh={() => {
          setRawParties(partiesStorage.getParties());
          showToast('Refreshed Parties list');
        }}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      >
        {/* All parties dropdown */}
        <div className="relative inline-block">
          <select
            value={partyStatusFilter}
            onChange={(e) => setPartyStatusFilter(e.target.value)}
            className="appearance-none bg-white border border-slate-300 rounded-full px-3 py-1 pr-7 text-xs font-semibold text-slate-700 outline-none hover:border-slate-400 shadow-2xs cursor-pointer"
          >
            <option value="All parties">All parties</option>
            <option value="Receivable">Receivable</option>
            <option value="Payable">Payable</option>
            <option value="Zero Balance">Zero Balance</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        {/* All Groups dropdown */}
        <div className="relative inline-block">
          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="appearance-none bg-white border border-slate-300 rounded-full px-3 py-1 pr-7 text-xs font-semibold text-slate-700 outline-none hover:border-slate-400 shadow-2xs cursor-pointer"
          >
            <option value="All Groups">All Groups</option>
            <option value="General">General</option>
            <option value="Retail">Retail</option>
            <option value="Wholesale">Wholesale</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </ReportTopBarFilters>

      {/* SEARCH BAR ROW */}
      <div className="px-6 py-2.5 bg-white border-b border-slate-100 flex items-center">
        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder=""
            className="w-full pl-8 pr-2 py-1 text-xs bg-white border border-slate-200 rounded outline-none focus:border-blue-400 text-slate-700"
          />
        </div>
      </div>

      {/* TABLE SECTION */}
      <div className="flex-1 overflow-x-auto overflow-y-auto bg-white">
        <table className="min-w-full w-max text-left text-xs border-collapse">
          <thead className="sticky top-0 z-20 bg-white border-b border-slate-200 text-slate-500 font-bold text-[11px] uppercase tracking-wider select-none shadow-2xs">
            <tr>
              {/* Master Checkbox */}
              {!isSharedViewOnly && (
                <th
                  style={{
                    width: colWidths.check ? `${colWidths.check}px` : undefined,
                    minWidth: colWidths.check ? `${colWidths.check}px` : '40px',
                  }}
                  className="py-2.5 px-3 border-r border-slate-200 text-center relative group"
                >
                  <input
                    type="checkbox"
                    onChange={handleSelectAll}
                    checked={sortedData.length > 0 && selectedRowIds.length === sortedData.length}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <ResizeHandle onMouseDown={(e) => handleResizeStart('check', e, 30)} />
                </th>
              )}

              {/* Index */}
              <th
                style={{
                  width: colWidths.idx ? `${colWidths.idx}px` : undefined,
                  minWidth: colWidths.idx ? `${colWidths.idx}px` : '50px',
                }}
                className="py-2.5 px-3 border-r border-slate-200 text-center relative group"
              >
                #
                <ResizeHandle onMouseDown={(e) => handleResizeStart('idx', e, 40)} />
              </th>

              {[
                { key: 'partyName', label: 'PARTY NAME', type: 'text', minWidth: 200 },
                { key: 'email', label: 'EMAIL', type: 'text', minWidth: 160 },
                { key: 'phone', label: 'PHONE NO.', type: 'text', minWidth: 150 },
                { key: 'receivableBalance', label: 'RECEIVABLE BALANCE', type: 'number', minWidth: 160, align: 'text-right' },
                { key: 'payableBalance', label: 'PAYABLE BALANCE', type: 'number', minWidth: 160, align: 'text-right' },
                { key: 'creditLimit', label: 'CREDIT LIMIT', type: 'number', minWidth: 140, align: 'text-right' },
              ].map((col) => (
                <th
                  key={col.key}
                  style={{
                    width: colWidths[col.key] ? `${colWidths[col.key]}px` : undefined,
                    minWidth: colWidths[col.key] ? `${colWidths[col.key]}px` : `${col.minWidth}px`,
                  }}
                  className={`py-2.5 px-3 border-r border-slate-200 relative group ${col.align || 'text-left'}`}
                >
                  <div className={`flex items-center gap-1 ${col.align === 'text-right' ? 'justify-end' : 'justify-between'}`}>
                    <span
                      className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1"
                      onClick={() => handleSort(col.key)}
                    >
                      {col.label}
                      <TableSortIcon sortConfig={sortConfig} colKey={col.key} />
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveFilterCol(activeFilterCol === col.key ? null : col.key);
                      }}
                      className={`p-1 rounded hover:bg-slate-100 transition cursor-pointer ${colFilters[col.key] ? 'text-blue-600 font-bold' : 'text-slate-400'
                        }`}
                    >
                      <Filter className="w-3 h-3" />
                    </button>
                  </div>

                  {activeFilterCol === col.key && (
                    <TableColumnFilterPopover
                      column={col}
                      currentFilter={colFilters[col.key]}
                      onApply={(filterVal) => {
                        setColFilters((prev) => ({ ...prev, [col.key]: filterVal }));
                        setActiveFilterCol(null);
                      }}
                      onClear={() => {
                        setColFilters((prev) => {
                          const updated = { ...prev };
                          delete updated[col.key];
                          return updated;
                        });
                        setActiveFilterCol(null);
                      }}
                      onClose={() => setActiveFilterCol(null)}
                    />
                  )}

                  <ResizeHandle onMouseDown={(e) => handleResizeStart(col.key, e, col.minWidth)} />
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-slate-700">
            {sortedData.length === 0 ? (
              <tr>
                <td colSpan={isSharedViewOnly ? 7 : 8} className="py-24 text-center text-slate-500 font-medium">
                  No parties found
                </td>
              </tr>
            ) : (
              sortedData.map((row, idx) => (
                <tr key={row.id} className="hover:bg-slate-50/80 transition text-xs">
                  {!isSharedViewOnly && (
                    <td className="py-2.5 px-3 text-center border-r border-slate-100">
                      <input
                        type="checkbox"
                        checked={selectedRowIds.includes(row.id)}
                        onChange={() => handleToggleRow(row.id)}
                        className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                    </td>
                  )}
                  <td className="py-2.5 px-3 text-center border-r border-slate-100 text-slate-600 font-medium">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-900">
                    {row.partyName}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-600">
                    {row.email}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-600">
                    {row.phone}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-emerald-600 border-r border-slate-100">
                    {fmt(row.receivableBalance)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-600 border-r border-slate-100">
                    {fmt(row.payableBalance)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-600">
                    {fmt(row.creditLimit)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* FOOTER SUMMARY ROW */}
      <div className="border-t border-slate-200 bg-white px-6 py-3 flex items-center justify-between text-xs font-medium">
        <div className="text-slate-800">
          Total Receivable:{' '}
          <span className="font-mono font-bold text-emerald-600">
            {fmt(totals.receivable)}
          </span>
        </div>
        <div className="text-slate-800">
          Total Payable:{' '}
          <span className="font-mono font-bold text-emerald-600">
            {fmt(totals.payable)}
          </span>
        </div>
      </div>
    </div>
  );
}
