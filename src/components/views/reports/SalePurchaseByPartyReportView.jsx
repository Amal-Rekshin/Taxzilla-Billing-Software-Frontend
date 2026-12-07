import {
  Check,
  Filter,
  Search
} from 'lucide-react';
import { useMemo, useState } from 'react';
import useGodowns from '../../../hooks/useGodowns';
import useStorageVersion from '../../../hooks/useStorageVersion';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import partiesStorage from '../../../utils/partiesStorage';
import salesStorage from '../../../utils/salesStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import TableColumnFilterPopover from '../../common/TableColumnFilterPopover';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function SalePurchaseByPartyReportView() {
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].endDisplay : formatDateDisplay(new Date());
  });
  const [selectedFirm, setSelectedFirm] = useState('All Firms');
  const { godownNames } = useGodowns();
  const [selectedGodown, setSelectedGodown] = useState('All Godown');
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

  // Live party data computed from live invoices and purchase bills
  const dataVersion = useStorageVersion(salesStorage, partiesStorage);
  const livePartyData = useMemo(() => {
    const parties = partiesStorage.getParties() || [];
    const partyMap = {};
    parties.forEach((p, idx) => {
      if (p.name) {
        partyMap[p.name.trim()] = {
          id: p.id || idx + 1,
          partyName: p.name.trim(),
          saleAmount: 0.0,
          purchaseAmount: 0.0,
        };
      }
    });

    const invoices = salesStorage.getSaleInvoices() || [];
    const bills = salesStorage.getPurchaseBills() || [];

    invoices.forEach(inv => {
      if (fromDate && toDate && !isDateInRange(inv.date || inv.invoiceDate || inv.createdAt, fromDate, toDate)) {
        return;
      }
      const pName = (inv.partyName || inv.party || 'Cash Sale').trim();
      if (!partyMap[pName]) {
        partyMap[pName] = { id: Object.keys(partyMap).length + 1, partyName: pName, saleAmount: 0.0, purchaseAmount: 0.0 };
      }
      partyMap[pName].saleAmount += Number(inv.total || inv.grandTotal || 0);
    });

    bills.forEach(bill => {
      if (fromDate && toDate && !isDateInRange(bill.date || bill.billDate || bill.createdAt, fromDate, toDate)) {
        return;
      }
      const pName = (bill.partyName || bill.party || 'Cash Purchase').trim();
      if (!partyMap[pName]) {
        partyMap[pName] = { id: Object.keys(partyMap).length + 1, partyName: pName, saleAmount: 0.0, purchaseAmount: 0.0 };
      }
      partyMap[pName].purchaseAmount += Number(bill.total || bill.grandTotal || 0);
    });

    return Object.values(partyMap);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromDate, toDate, dataVersion]);

  // Filtering
  const filteredData = useMemo(() => {
    return livePartyData.filter((row) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!row.partyName.toLowerCase().includes(q)) return false;
      }

      // Column filters
      for (const [key, filterVal] of Object.entries(colFilters)) {
        if (!filterVal || filterVal.type === 'none') continue;
        const val = row[key];
        if (filterVal.type === 'text') {
          const str = String(val ?? '').toLowerCase();
          const target = String(filterVal.value ?? '').toLowerCase();
          if (filterVal.op === 'equals' && str !== target) return false;
          if (filterVal.op === 'contains' && !str.includes(target)) return false;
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
  }, [livePartyData, searchQuery, colFilters]);

  // Sorting
  const { sortConfig, handleSort, sortItems } = useTableSort('partyName', 'asc');
  const sortedData = useMemo(() => {
    return sortItems(filteredData || []);
  }, [filteredData, sortItems]);

  // Resizable columns
  const { colWidths, handleResizeStart } = useTableResize(
    {
      idx: 50,
      partyName: 350,
      saleAmount: 260,
      purchaseAmount: 260,
    },
    'sale_purchase_by_party_widths'
  );

  // Totals
  const totals = useMemo(() => {
    let sale = 0;
    let purchase = 0;
    (sortedData || []).forEach((row) => {
      sale += Number(row.saleAmount || 0);
      purchase += Number(row.purchaseAmount || 0);
    });
    return { sale, purchase };
  }, [sortedData]);

  const fmt = (val) => {
    const num = Number(val || 0);
    const isNeg = num < 0;
    const absStr = Math.abs(num).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return isNeg ? `- ₹ ${absStr}` : `₹ ${absStr}`;
  };

  const handleExportExcel = () => {
    const rows = [
      ['SALE PURCHASE BY PARTY REPORT'],
      [`Period: ${fromDate} To ${toDate} | Firm: ${selectedFirm} | Godown: ${selectedGodown}`],
      [],
      ['#', 'PARTY NAME', 'SALE AMOUNT', 'PURCHASE AMOUNT'],
      ...sortedData.map((row, idx) => [
        idx + 1,
        row.partyName,
        row.saleAmount,
        row.purchaseAmount,
      ]),
      [],
      ['Total', '', totals.sale, totals.purchase],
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
    link.setAttribute('download', `Sale_Purchase_By_Party_${toDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Sale Purchase By Party to Excel!');
  };

  const handlePrint = () => {
    showToast('Preparing Sale Purchase By Party report for print...');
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

      {/* TOP FILTERS BAR  */}
      <ReportTopBarFilters
        period={period}
        onPeriodChange={handlePeriodChange}
        fromDate={fromDate}
        onFromDateChange={setFromDate}
        toDate={toDate}
        onToDateChange={setToDate}
        selectedFirm={selectedFirm}
        onFirmChange={setSelectedFirm}
        selectedGodown={selectedGodown}
        onGodownChange={setSelectedGodown}
        godownOptions={['All Godown', ...godownNames]}
        onRefresh={() => {
          showToast('Refreshed Sale Purchase By Party');
        }}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      />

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
                { key: 'partyName', label: 'PARTY NAME', type: 'text', minWidth: 260 },
                { key: 'saleAmount', label: 'SALE AMOUNT', type: 'number', minWidth: 200, align: 'text-right' },
                { key: 'purchaseAmount', label: 'PURCHASE AMOUNT', type: 'number', minWidth: 200, align: 'text-right' },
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
                <td colSpan={4} className="py-24 text-center text-slate-500 font-medium">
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
                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-emerald-600 border-r border-slate-100">
                    {fmt(row.saleAmount)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-700">
                    {fmt(row.purchaseAmount)}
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
          Total Sale Amount:{' '}
          <span className="font-mono font-bold text-emerald-600">{fmt(totals.sale)}</span>
        </div>
        <div className="text-slate-800">
          Total Purchase Amount:{' '}
          <span className="font-mono font-bold text-rose-600">{fmt(totals.purchase)}</span>
        </div>
      </div>
    </div>
  );
}
