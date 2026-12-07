import {
  Check,
  Filter
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import CommonTableColumnFilter from '../../common/CommonTableColumnFilter';

import itemsStorage from '../../../utils/itemsStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function ItemSerialReportView() {
  const [selectedItemName, setSelectedItemName] = useState('');
  const [showOnlyInStock, setShowOnlyInStock] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');
  const [catalogVersion, setCatalogVersion] = useState(0);

  useEffect(() => {
    const handleUpdate = () => setCatalogVersion((v) => v + 1);
    window.addEventListener(itemsStorage.EVENT_NAME, handleUpdate);
    window.addEventListener('taxzilla_sales_data_updated', handleUpdate);
    return () => {
      window.removeEventListener(itemsStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener('taxzilla_sales_data_updated', handleUpdate);
    };
  }, []);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Master serial dataset derived dynamically from live products
  const masterSerials = useMemo(() => {
    const prods = itemsStorage.getProducts() || [];
    return prods
      .filter((p) => (p.serialNo && p.serialNo.trim()) || (p.trackingType === 'serial' && p.code))
      .map((p, idx) => ({
        id: p.id || idx + 1,
        serialNo: p.serialNo || p.code || `SN-${idx + 1}`,
        itemName: p.name,
        purchaseDate: p.asOfDate || '-',
        purchaseBillNo: '-',
        saleDate: '-',
        saleInvoiceNo: '-',
        status: Number(p.qty) > 0 ? 'In Stock' : 'Sold',
      }));
  }, [catalogVersion]);

  const availableItems = useMemo(() => {
    const prods = itemsStorage.getProducts() || [];
    return prods.map((p) => p.name);
  }, [catalogVersion]);

  // Filtered Serials
  const filteredData = useMemo(() => {
    // When no item is selected or searched, show empty state or filtered list
    if (!selectedItemName && !searchQuery.trim()) {
      return [];
    }

    return masterSerials.filter((row) => {
      if (selectedItemName && !row.itemName.toLowerCase().includes(selectedItemName.toLowerCase())) {
        return false;
      }

      if (showOnlyInStock && row.status !== 'In Stock') {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesSerial = row.serialNo.toLowerCase().includes(q);
        const matchesItem = row.itemName.toLowerCase().includes(q);
        if (!matchesSerial && !matchesItem) return false;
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
      }

      return true;
    });
  }, [masterSerials, selectedItemName, showOnlyInStock, searchQuery, colFilters]);

  // Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('serialNo', 'asc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      idx: 50,
      serialNo: 150,
      itemName: 360,
      purchaseDate: 130,
      purchaseBillNo: 140,
      saleDate: 130,
      saleInvoiceNo: 140,
      status: 110,
    },
    'item_serial_report_widths'
  );

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'Item Serial Number Report\n';
    csv += `Item: ${selectedItemName || 'All'}, In Stock Only: ${showOnlyInStock ? 'Yes' : 'No'}\n\n`;
    csv += '#,Serial No.,Item Name,Purchase Date,Purchase Bill No.,Sale Date,Sale Invoice No.,Status\n';

    sortedData.forEach((row, idx) => {
      csv += `${idx + 1},"${row.serialNo}","${row.itemName}","${row.purchaseDate}","${row.purchaseBillNo}","${row.saleDate}","${row.saleInvoiceNo}","${row.status}"\n`;
    });

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Item_Serial_Report_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Serial Number Report to Excel/CSV!');
  };

  const handlePrint = () => {
    showToast('Preparing Serial Number report for print...');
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
        onRefresh={() => {
          setCatalogVersion((v) => v + 1);
          showToast('Refreshed Serial Number data');
        }}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      />

      {/* FILTERS ROW */}
      <div className="px-6 py-3 border-b border-slate-200 flex flex-wrap items-center gap-6 bg-white text-xs select-none">
        {/* Item name input with dropdown list */}
        <div className="flex items-center gap-2">
          <span className="text-slate-600 font-medium">Item name</span>
          <div className="relative">
            <input
              type="text"
              value={selectedItemName}
              onChange={(e) => setSelectedItemName(e.target.value)}
              placeholder=""
              className="w-48 px-2.5 py-1 text-xs border border-slate-300 rounded outline-none focus:border-blue-400 text-slate-800"
              list="serialItemsList"
            />
            <datalist id="serialItemsList">
              {availableItems.map((item, idx) => (
                <option key={idx} value={item} />
              ))}
            </datalist>
          </div>
        </div>

        {/* Show only serial numbers in stock Checkbox */}
        <label className="flex items-center gap-2 text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={showOnlyInStock}
            onChange={(e) => setShowOnlyInStock(e.target.checked)}
            className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 cursor-pointer"
          />
          <span>Show only serial numbers in stock</span>
        </label>
      </div>

      {/* TABLE SECTION - UNBOUNDED RESIZING (min-w-full w-max) */}
      <div className="flex-1 overflow-x-auto overflow-y-auto bg-white flex flex-col">
        <table className="min-w-full w-max text-left text-xs border-collapse">
          <thead className="sticky top-0 z-20 bg-white border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase tracking-wider select-none shadow-2xs">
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
                { key: 'serialNo', label: 'Serial No.', minWidth: 150 },
                { key: 'itemName', label: 'Item Name', minWidth: 360 },
                { key: 'purchaseDate', label: 'Purchase Date', minWidth: 130 },
                { key: 'purchaseBillNo', label: 'Purchase Bill No.', minWidth: 140 },
                { key: 'saleDate', label: 'Sale Date', minWidth: 130 },
                { key: 'saleInvoiceNo', label: 'Sale Invoice No.', minWidth: 140 },
                { key: 'status', label: 'Status', minWidth: 110 },
              ].map((col) => (
                <th
                  key={col.key}
                  style={{
                    width: colWidths[col.key] ? `${colWidths[col.key]}px` : undefined,
                    minWidth: colWidths[col.key] ? `${colWidths[col.key]}px` : `${col.minWidth}px`,
                  }}
                  className="py-2.5 px-3 border-r border-slate-200 relative group"
                >
                  <div className="flex items-center justify-between">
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
                      className={`p-0.5 rounded hover:bg-slate-100 transition cursor-pointer ${colFilters[col.key] ? 'text-blue-600 font-bold' : 'text-slate-400'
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
                      filterType="text"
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
              /* Clean blank row space */
              <tr>
                <td colSpan={8} className="py-28 text-center text-slate-400 font-medium">
                  {selectedItemName ? 'No serial numbers found matching filters' : ''}
                </td>
              </tr>
            ) : (
              sortedData.map((row, idx) => (
                <tr key={row.id} className="hover:bg-slate-50/80 transition text-xs">
                  <td className="py-2.5 px-3 text-center border-r border-slate-100 font-mono text-slate-600">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-mono font-medium text-slate-900">
                    {row.serialNo}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-800">
                    {row.itemName}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-600">
                    {row.purchaseDate}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-mono text-slate-700">
                    {row.purchaseBillNo}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-600">
                    {row.saleDate}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-mono text-slate-700">
                    {row.saleInvoiceNo}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${row.status === 'In Stock'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-blue-50 text-blue-700'
                        }`}
                    >
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
