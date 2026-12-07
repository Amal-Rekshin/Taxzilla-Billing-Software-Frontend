import {
  Check,
  ChevronDown,
  Filter,
  Search
} from 'lucide-react';
import { useMemo, useState } from 'react';
import useStorageVersion from '../../../hooks/useStorageVersion';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import useDocumentsWithLines from '../../../utils/documentLines';
import { documentTax } from '../../../utils/documentTax';
import itemsStorage from '../../../utils/itemsStorage';
import partiesStorage from '../../../utils/partiesStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import TableColumnFilterPopover from '../../common/TableColumnFilterPopover';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function PartyWiseProfitLossReportView() {
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].endDisplay : formatDateDisplay(new Date());
  });
  const [selectedParty, setSelectedParty] = useState('All Parties');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handlePeriodChange = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets();
    const p = presets[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
    }
  };

  // Live party P&L computed from live invoices and parties
  const { invoices } = useDocumentsWithLines(['invoices']);
  const dataVersion = useStorageVersion(partiesStorage, itemsStorage);
  const livePartyPnL = useMemo(() => {
    const parties = partiesStorage.getParties() || [];
    const partyPhoneMap = {};
    parties.forEach(p => {
      if (p.name) partyPhoneMap[p.name.trim().toLowerCase()] = p.phone || '—';
    });

    const partyMap = {};
    const purchasePrices = new Map();
    (itemsStorage.getProducts() || []).forEach((p) => {
      const price = Number(p.purchasePrice || 0);
      if (p.id) purchasePrices.set(String(p.id), price);
      if (p.name) purchasePrices.set(p.name.trim().toLowerCase(), price);
    });

    invoices.forEach(inv => {
      if (fromDate && toDate && !isDateInRange(inv.date || inv.invoiceDate || inv.createdAt, fromDate, toDate)) {
        return;
      }
      const pName = (inv.partyName || inv.party || 'Cash Sale').trim();
      const pKey = pName.toLowerCase();
      if (!partyMap[pKey]) {
        partyMap[pKey] = {
          id: Object.keys(partyMap).length + 1,
          partyName: pName,
          phone: partyPhoneMap[pKey] || inv.phoneNo || inv.phone || '—',
          totalSaleAmount: 0.0,
          profit: 0.0,
        };
      }
      const invTotal = Number(inv.total || inv.grandTotal || 0);
      partyMap[pKey].totalSaleAmount += invTotal;

      // Profit = value before tax minus what the items cost (the purchase price saved on each item).
      const cost = (inv.items || inv.rows || []).reduce((sum, r) => {
        const unit = Number(r.purchasePrice || 0)
          || purchasePrices.get(String(r.itemId || ''))
          || purchasePrices.get(String(r.name || r.item || '').trim().toLowerCase())
          || 0;
        return sum + Number(r.quantity || r.qty || 0) * unit;
      }, 0);
      partyMap[pKey].profit += documentTax(inv).taxable - cost;
    });
    return Object.values(partyMap);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoices, dataVersion, fromDate, toDate]);

  // Filter by party dropdown & search query
  const filteredData = useMemo(() => {
    return livePartyPnL.filter((item) => {
      if (selectedParty !== 'All Parties' && item.partyName !== selectedParty) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = item.partyName.toLowerCase().includes(q);
        const matchesPhone = item.phone.toLowerCase().includes(q);
        if (!matchesName && !matchesPhone) return false;
      }

      // Column filters
      for (const [key, filterVal] of Object.entries(colFilters)) {
        if (!filterVal || filterVal.type === 'none') continue;
        const val = item[key];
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
  }, [livePartyPnL, selectedParty, searchQuery, colFilters]);

  // Sorting hook
  const { sortConfig, handleSort, sortItems } = useTableSort('partyName', 'asc');
  const sortedData = useMemo(() => {
    return sortItems(filteredData || []);
  }, [filteredData, sortItems]);

  // Resizable columns hook
  const { colWidths, handleResizeStart } = useTableResize(
    {
      idx: 50,
      partyName: 280,
      phone: 220,
      totalSaleAmount: 240,
      profit: 240,
    },
    'party_wise_profit_loss_widths'
  );

  // Totals
  const totals = useMemo(() => {
    let totalSale = 0;
    let totalProfit = 0;
    (sortedData || []).forEach((row) => {
      totalSale += Number(row.totalSaleAmount || 0);
      totalProfit += Number(row.profit || 0);
    });
    return { totalSale, totalProfit };
  }, [sortedData]);

  const fmt = (val) => {
    const num = Number(val || 0);
    return `₹ ${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const handleExportExcel = () => {
    const rows = [
      ['PARTY WISE PROFIT & LOSS REPORT'],
      [`Period: ${fromDate} To ${toDate} | Party: ${selectedParty}`],
      [],
      ['#', 'PARTY NAME', 'PHONE NO.', 'TOTAL SALE AMOUNT', 'PROFIT (+) / LOSS (-)'],
      ...sortedData.map((row, idx) => [
        idx + 1,
        row.partyName,
        row.phone,
        row.totalSaleAmount,
        row.profit,
      ]),
      [],
      ['Total Sale Amount', totals.totalSale, 'Total Profit (+) / Loss (-)', totals.totalProfit],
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
    link.setAttribute('download', `Party_Wise_Profit_Loss_${toDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Party wise Profit & Loss to Excel!');
  };

  const handlePrint = () => {
    showToast('Preparing Party wise Profit & Loss for printing...');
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
          showToast('Refreshed Party Wise Profit & Loss');
        }}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      >
        {/* Party Dropdown (All Parties ▾) */}
        <div className="relative inline-block">
          <select
            value={selectedParty}
            onChange={(e) => setSelectedParty(e.target.value)}
            className="appearance-none bg-white border border-slate-300 rounded-full px-3 py-1 pr-7 text-xs font-semibold text-slate-700 outline-none hover:border-slate-400 shadow-2xs cursor-pointer"
          >
            <option value="All Parties">All Parties</option>
            <option value="Cash Sale">Cash Sale</option>
            <option value="Taxzilla Accounts">Taxzilla Accounts</option>
            <option value="Raja Electronics">Raja Electronics</option>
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
                { key: 'phone', label: 'PHONE NO.', type: 'text', minWidth: 150 },
                { key: 'totalSaleAmount', label: 'TOTAL SALE AMOUNT', type: 'number', minWidth: 180, align: 'text-right' },
                { key: 'profit', label: 'PROFIT (+) / LOSS (-)', type: 'number', minWidth: 180, align: 'text-right' },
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
                <td colSpan={5} className="py-24 text-center text-slate-500 font-medium">
                  No records to display
                </td>
              </tr>
            ) : (
              sortedData.map((row, idx) => (
                <tr key={row.id} className="hover:bg-slate-50/80 transition text-xs">
                  <td className="py-2.5 px-3 text-center border-r border-slate-100 text-slate-600 font-medium">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-900">
                    {row.partyName}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-600">
                    {row.phone}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-900 border-r border-slate-100">
                    {fmt(row.totalSaleAmount)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-emerald-600">
                    {fmt(row.profit)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* FOOTER SUMMARY ROW (MATCHING   1) */}
      <div className="border-t border-slate-200 bg-white px-6 py-3 flex items-center justify-between text-xs font-medium">
        <div className="text-slate-800">
          Total Sale Amount: <span className="font-mono font-bold text-slate-900">{fmt(totals.totalSale)}</span>
        </div>
        <div className="text-slate-800">
          Total Profit(+) / Loss (-):{' '}
          <span className="font-mono font-bold text-emerald-600">{fmt(totals.totalProfit)}</span>
        </div>
      </div>
    </div>
  );
}
