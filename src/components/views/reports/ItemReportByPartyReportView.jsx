import {
  Check,
  Filter
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import api from '../../../services/api';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import partiesStorage from '../../../utils/partiesStorage';
import { fetchAllPages } from '../../../utils/paginationUtils';
import salesStorage, { mapBackendTransactionToFrontend } from '../../../utils/salesStorage';
import { ReportSubtitleFilters, ReportTopBarFilters } from '../../common/CommonReportFilters';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function ItemReportByPartyReportView() {
  const defaultDates = useMemo(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] || { startDisplay: formatDateDisplay(new Date()), endDisplay: formatDateDisplay(new Date()) };
  }, []);

  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => defaultDates.startDisplay);
  const [toDate, setToDate] = useState(() => defaultDates.endDisplay);
  const [partyFilter, setPartyFilter] = useState('');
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

  const [dbInvoices, setDbInvoices] = useState([]);
  const [dbBills, setDbBills] = useState([]);
  const [storageTick, setStorageTick] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  // Sync with live changes in salesStorage & partiesStorage
  useEffect(() => {
    const handleUpdate = () => setStorageTick((t) => t + 1);
    window.addEventListener(salesStorage.EVENT_NAME, handleUpdate);
    window.addEventListener(partiesStorage.EVENT_NAME, handleUpdate);
    return () => {
      window.removeEventListener(salesStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener(partiesStorage.EVENT_NAME, handleUpdate);
    };
  }, []);

  // Fetch real database records from backend
  useEffect(() => {
    let active = true;
    const fetchBackendData = async () => {
      try {
        setIsLoading(true);
        const [invRes, billRes] = await Promise.allSettled([
          fetchAllPages((q) => api.sales.listInvoices(q), { includeLines: true }),
          fetchAllPages((q) => api.purchases.listBills(q), { includeLines: true }),
        ]);
        if (active) {
          if (invRes.status === 'fulfilled' && Array.isArray(invRes.value)) {
            setDbInvoices(invRes.value.map(mapBackendTransactionToFrontend).filter(Boolean));
          }
          if (billRes.status === 'fulfilled' && Array.isArray(billRes.value)) {
            setDbBills(billRes.value.map(mapBackendTransactionToFrontend).filter(Boolean));
          }
        }
      } catch (e) {
        // Fallback to local storage
      } finally {
        if (active) setIsLoading(false);
      }
    };
    fetchBackendData();
    return () => { active = false; };
  }, [storageTick]);

  // Live Item Data by Party computed from live invoices and bills filtered by date range
  const liveItemPartyData = useMemo(() => {
    const itemMap = {};

    // 1. Invoices
    const localInvoices = salesStorage.getSaleInvoices ? salesStorage.getSaleInvoices() : [];
    const invMap = new Map();
    localInvoices.forEach((inv) => invMap.set(String(inv.invoiceNo || inv.id), inv));
    dbInvoices.forEach((inv) => {
      const key = String(inv.invoiceNo || inv.id);
      invMap.set(key, { ...invMap.get(key), ...inv }); // the loaded copy carries the item lines
    });

    Array.from(invMap.values()).forEach((inv) => {
      const d = inv.date || inv.invoiceDate || inv.createdAt;
      if (!isDateInRange(d, fromDate, toDate)) return;

      const pName = inv.partyName || inv.party || inv.customerName || 'Cash Sale';
      const rows = inv.rows || inv.items || inv.lines || [];
      if (rows.length > 0) {
        rows.forEach((r) => {
          const iName = r.name || r.item || r.itemName || 'Product';
          if (!itemMap[iName]) {
            itemMap[iName] = {
              id: iName,
              itemName: iName,
              parties: new Set(),
              saleQty: 0,
              saleAmount: 0,
              purchaseQty: 0,
              purchaseAmount: 0,
            };
          }
          itemMap[iName].parties.add(pName);
          itemMap[iName].saleQty += Number(r.quantity || r.qty || 1);
          itemMap[iName].saleAmount += Number(r.total || r.amount || (Number(r.qty || 1) * Number(r.pricePerUnit || r.rate || 0)) || 0);
        });
      }
    });

    // 2. Bills
    const localBills = salesStorage.getPurchaseBills ? salesStorage.getPurchaseBills() : [];
    const billMap = new Map();
    localBills.forEach((b) => billMap.set(String(b.billNo || b.id), b));
    dbBills.forEach((b) => {
      const key = String(b.billNo || b.id);
      billMap.set(key, { ...billMap.get(key), ...b });
    });

    Array.from(billMap.values()).forEach((bill) => {
      const d = bill.date || bill.billDate || bill.createdAt;
      if (!isDateInRange(d, fromDate, toDate)) return;

      const pName = bill.partyName || bill.party || bill.supplierName || 'Cash Purchase';
      const rows = bill.rows || bill.items || bill.lines || [];
      if (rows.length > 0) {
        rows.forEach((r) => {
          const iName = r.name || r.item || r.itemName || 'Product';
          if (!itemMap[iName]) {
            itemMap[iName] = {
              id: iName,
              itemName: iName,
              parties: new Set(),
              saleQty: 0,
              saleAmount: 0,
              purchaseQty: 0,
              purchaseAmount: 0,
            };
          }
          itemMap[iName].parties.add(pName);
          itemMap[iName].purchaseQty += Number(r.quantity || r.qty || 1);
          itemMap[iName].purchaseAmount += Number(r.total || r.amount || (Number(r.qty || 1) * Number(r.pricePerUnit || r.rate || 0)) || 0);
        });
      }
    });

    return Object.values(itemMap).map((item, idx) => ({
      ...item,
      id: idx + 1,
      parties: Array.from(item.parties),
    }));
  }, [dbInvoices, dbBills, fromDate, toDate, storageTick]);

  // Available unique parties list
  const availableParties = useMemo(() => {
    const set = new Set();
    liveItemPartyData.forEach((row) => {
      (row.parties || []).forEach((p) => set.add(p));
    });
    const stored = partiesStorage.getParties ? partiesStorage.getParties() : [];
    stored.forEach((p) => {
      if (p.name) set.add(p.name);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [liveItemPartyData]);

  // Filtering
  const filteredData = useMemo(() => {
    return liveItemPartyData.filter((row) => {
      if (partyFilter.trim()) {
        const q = partyFilter.toLowerCase();
        const matchesParty = row.parties?.some((p) => p.toLowerCase().includes(q));
        if (!matchesParty) return false;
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
  }, [liveItemPartyData, partyFilter, colFilters]);

  // Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('itemName', 'asc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      itemName: 480,
      saleQty: 180,
      saleAmount: 200,
      purchaseQty: 180,
      purchaseAmount: 200,
    },
    'item_report_by_party_widths'
  );

  // Totals
  const totals = useMemo(() => {
    return sortedData.reduce(
      (acc, r) => ({
        saleQty: acc.saleQty + r.saleQty,
        saleAmount: acc.saleAmount + r.saleAmount,
        purchaseQty: acc.purchaseQty + r.purchaseQty,
        purchaseAmount: acc.purchaseAmount + r.purchaseAmount,
      }),
      { saleQty: 0, saleAmount: 0, purchaseQty: 0, purchaseAmount: 0 }
    );
  }, [sortedData]);

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'Item Report By Party\n';
    csv += `From: ${fromDate} To: ${toDate}, Party Filter: ${partyFilter || 'All'}\n\n`;
    csv += 'Item Name,Sale Quantity,Sale Amount,Purchase Quantity,Purchase Amount\n';

    sortedData.forEach((row) => {
      csv += `"${row.itemName}",${row.saleQty},${row.saleAmount},${row.purchaseQty},${row.purchaseAmount}\n`;
    });

    csv += `Total,${totals.saleQty},${totals.saleAmount},${totals.purchaseQty},${totals.purchaseAmount}\n`;

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Item_Report_By_Party_${toDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Item Report By Party to Excel/CSV!');
  };

  const handlePrint = () => {
    showToast('Preparing Item Report By Party for print...');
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
      {/* TOP FILTERS BAR */}
      <ReportTopBarFilters
        period={period}
        onPeriodChange={handlePeriodChange}
        fromDate={fromDate}
        onFromDateChange={setFromDate}
        toDate={toDate}
        onToDateChange={setToDate}
        dateMode="fromTo"
        onRefresh={() => {
          setStorageTick((t) => t + 1);
          showToast('Refreshed live item data');
        }}
        isLoading={isLoading}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      />

      {/* SUB-HEADER: TITLE & FILTERS */}
      <ReportSubtitleFilters
        title="DETAILS"
        subtitle={`Between ${fromDate} and ${toDate}`}
        partyFilter={partyFilter}
        onPartyFilterChange={setPartyFilter}
        partyOptions={availableParties}
        hasActiveFilters={Boolean(partyFilter)}
        onResetFilters={() => setPartyFilter('')}
        showingCount={sortedData.length}
        totalCount={liveItemPartyData.length}
        countLabel="items"
      />

      {/* TABLE SECTION - UNBOUNDED RESIZING (min-w-full w-max) */}
      <div className="flex-1 overflow-x-auto overflow-y-auto bg-white flex flex-col">
        <table className="min-w-full w-max text-left text-xs border-collapse">
          <thead className="sticky top-0 z-20 bg-white border-b border-slate-200 text-slate-600 font-semibold text-[11px] select-none shadow-2xs">
            <tr>
              {[
                { key: 'itemName', label: 'Item Name', minWidth: 480 },
                { key: 'saleQty', label: 'Sale Quantity', type: 'number', minWidth: 180, align: 'text-right' },
                { key: 'saleAmount', label: 'Sale Amount', type: 'number', minWidth: 200, align: 'text-right' },
                { key: 'purchaseQty', label: 'Purchase Quantity', type: 'number', minWidth: 180, align: 'text-right' },
                { key: 'purchaseAmount', label: 'Purchase Amount', type: 'number', minWidth: 200, align: 'text-right' },
              ].map((col) => (
                <th
                  key={col.key}
                  style={{
                    width: colWidths[col.key] ? `${colWidths[col.key]}px` : undefined,
                    minWidth: colWidths[col.key] ? `${colWidths[col.key]}px` : `${col.minWidth}px`,
                  }}
                  className={`py-2.5 px-3 border-r border-slate-200 relative group ${col.align || 'text-left'}`}
                >
                  <div className={`flex items-center gap-1.5 ${col.align === 'text-right' ? 'justify-end' : 'justify-between'}`}>
                    <span
                      className="cursor-pointer hover:text-slate-900 transition flex items-center gap-1 font-semibold"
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
                      className={`p-0.5 rounded hover:bg-slate-100 transition cursor-pointer ${
                        colFilters[col.key] ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                      title="Filter Column"
                    >
                      <Filter className="w-3 h-3" />
                    </button>
                  </div>

                  {activeFilterCol === col.key && (
                    <CommonTableColumnFilter
                      columnKey={col.key}
                      title={col.label}
                      filterType={col.type || 'text'}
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
                <td colSpan={5} className="py-24 text-center text-slate-400 font-medium">
                  No records to display
                </td>
              </tr>
            ) : (
              sortedData.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/80 transition text-xs">
                  {/* Item Name */}
                  <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-900">
                    {row.itemName}
                  </td>

                  {/* Sale Quantity */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                    {row.saleQty}
                  </td>

                  {/* Sale Amount */}
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-900 font-medium">
                    ₹ {row.saleAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>

                  {/* Purchase Quantity */}
                  <td className={`py-2.5 px-3 text-right border-r border-slate-100 font-mono ${row.purchaseQty < 0 ? 'text-rose-600' : 'text-slate-800'}`}>
                    {row.purchaseQty}
                  </td>

                  {/* Purchase Amount */}
                  <td className={`py-2.5 px-3 text-right border-r border-slate-100 font-mono ${row.purchaseAmount < 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                    {row.purchaseAmount < 0 ? `- ₹ ${Math.abs(row.purchaseAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : `₹ ${row.purchaseAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
                  </td>
                </tr>
              ))
            )}
          </tbody>

          {/* TOTAL FOOTER */}
          {sortedData.length > 0 && (
            <tfoot className="sticky bottom-0 z-10 bg-white border-t border-slate-300 font-semibold text-xs text-slate-900 shadow-sm">
              <tr>
                <td className="py-2.5 px-3 border-r border-slate-200 font-bold">Total</td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold">
                  {totals.saleQty}
                </td>
                <td className="py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold">
                  ₹ {totals.saleAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                <td className={`py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold ${totals.purchaseQty < 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                  {totals.purchaseQty}
                </td>
                <td className={`py-2.5 px-3 text-right border-r border-slate-200 font-mono font-bold ${totals.purchaseAmount < 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                  {totals.purchaseAmount < 0 ? `- ₹ ${Math.abs(totals.purchaseAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : `₹ ${totals.purchaseAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
