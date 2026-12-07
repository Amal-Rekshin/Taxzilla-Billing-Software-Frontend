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

export default function ItemBatchReportView() {
  const [selectedItemName, setSelectedItemName] = useState('');
  const [batchNoFilter, setBatchNoFilter] = useState('');
  const [modelNoFilter, setModelNoFilter] = useState('');
  const [sizeFilter, setSizeFilter] = useState('');
  const [mfgDateFilter, setMfgDateFilter] = useState('');
  const [expDateFilter, setExpDateFilter] = useState('');
  const [itemDropdownOpen, setItemDropdownOpen] = useState(false);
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

  // Master batch dataset derived dynamically from live products
  const masterBatches = useMemo(() => {
    const prods = itemsStorage.getProducts() || [];
    return prods
      .filter((p) => p.batchNo && p.batchNo.trim())
      .map((p, idx) => {
        const mrpNum = parseFloat(String(p.mrp || p.salesPrice || 0).replace(/[^0-9.]/g, '')) || 0;
        return {
          id: p.id || idx + 1,
          itemName: p.name,
          mrp: mrpNum,
          batchNo: p.batchNo,
          modelNo: p.modelNo || '-',
          mfgDate: p.mfgDate || '-',
          expDate: p.expDate || '-',
          size: p.size || '-',
          currentQty: Number(p.qty) || 0,
        };
      });
  }, [catalogVersion]);

  const sampleItemsList = useMemo(() => {
    const prods = itemsStorage.getProducts() || [];
    return prods.map((p) => p.name);
  }, [catalogVersion]);

  // Filtered Batches
  const filteredData = useMemo(() => {
    // If no filter selected and none typed, show master batches or filtered
    return masterBatches.filter((row) => {
      if (selectedItemName && !row.itemName.toLowerCase().includes(selectedItemName.toLowerCase())) {
        return false;
      }
      if (batchNoFilter.trim() && !row.batchNo.toLowerCase().includes(batchNoFilter.toLowerCase())) {
        return false;
      }
      if (modelNoFilter.trim() && !row.modelNo.toLowerCase().includes(modelNoFilter.toLowerCase())) {
        return false;
      }
      if (sizeFilter.trim() && !row.size.toLowerCase().includes(sizeFilter.toLowerCase())) {
        return false;
      }
      if (mfgDateFilter.trim() && !row.mfgDate.includes(mfgDateFilter)) {
        return false;
      }
      if (expDateFilter.trim() && !row.expDate.includes(expDateFilter)) {
        return false;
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
  }, [masterBatches, selectedItemName, batchNoFilter, modelNoFilter, sizeFilter, mfgDateFilter, expDateFilter, colFilters]);

  // Sort hook
  const { sortConfig, handleSort, sortItems } = useTableSort('itemName', 'asc');
  const sortedData = useMemo(() => sortItems(filteredData), [filteredData, sortItems]);

  // Table Resize hook - UNBOUNDED RESIZING
  const { colWidths, handleResizeStart } = useTableResize(
    {
      itemName: 400,
      mrp: 140,
      batchNo: 140,
      modelNo: 140,
      mfgDate: 130,
      expDate: 130,
      size: 110,
      currentQty: 140,
    },
    'item_batch_report_widths'
  );

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'Item Batch Report\n';
    csv += `Item: ${selectedItemName || 'All'}, Batch: ${batchNoFilter || 'All'}\n\n`;
    csv += 'Item Name,MRP,Batch No.,Model No.,Mfg. Date,Exp. Date,Size,Current Quantity\n';

    sortedData.forEach((row) => {
      csv += `"${row.itemName}",${row.mrp},"${row.batchNo}","${row.modelNo}","${row.mfgDate}","${row.expDate}","${row.size}",${row.currentQty}\n`;
    });

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Item_Batch_Report_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Item Batch Report to Excel/CSV!');
  };

  const handlePrint = () => {
    showToast('Preparing Item Batch report for print...');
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
          showToast('Refreshed Item Batch data');
        }}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      />

      {/* FILTER INPUTS GRID */}
      <div className="px-6 py-4 border-b border-slate-200 bg-white text-xs space-y-3 select-none">
        {/* Row 1: Item name, Batch No., Model No., Size */}
        <div className="flex flex-wrap items-center gap-6">
          {/* Item Name with Popup Dropdown */}
          <div className="flex items-center gap-2 relative">
            <span className="text-slate-600 font-medium">Item name</span>
            <div className="relative">
              <input
                type="text"
                value={selectedItemName}
                onChange={(e) => setSelectedItemName(e.target.value)}
                onFocus={() => setItemDropdownOpen(true)}
                className="w-44 px-2 py-1 text-xs border border-slate-300 rounded outline-none focus:border-blue-400 text-slate-800"
              />
              {itemDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setItemDropdownOpen(false)}
                  />
                  <div className="absolute left-0 top-full mt-1 w-96 bg-white border border-slate-200 rounded shadow-lg z-40 max-h-48 overflow-y-auto divide-y divide-slate-100 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedItemName('');
                        setItemDropdownOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-blue-50 hover:text-blue-600 text-slate-600 cursor-pointer italic"
                    >
                      -- All Items --
                    </button>
                    {sampleItemsList.map((item, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setSelectedItemName(item);
                          setItemDropdownOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-blue-50 hover:text-blue-600 text-slate-800 transition cursor-pointer font-medium"
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Batch No. */}
          <div className="flex items-center gap-2">
            <span className="text-slate-600 font-medium">Batch No.</span>
            <input
              type="text"
              value={batchNoFilter}
              onChange={(e) => setBatchNoFilter(e.target.value)}
              className="w-32 px-2 py-1 text-xs border border-slate-300 rounded outline-none focus:border-blue-400 text-slate-800"
            />
          </div>

          {/* Model No. */}
          <div className="flex items-center gap-2">
            <span className="text-slate-600 font-medium">Model No.</span>
            <input
              type="text"
              value={modelNoFilter}
              onChange={(e) => setModelNoFilter(e.target.value)}
              className="w-32 px-2 py-1 text-xs border border-slate-300 rounded outline-none focus:border-blue-400 text-slate-800"
            />
          </div>

          {/* Size */}
          <div className="flex items-center gap-2">
            <span className="text-slate-600 font-medium">Size</span>
            <input
              type="text"
              value={sizeFilter}
              onChange={(e) => setSizeFilter(e.target.value)}
              className="w-28 px-2 py-1 text-xs border border-slate-300 rounded outline-none focus:border-blue-400 text-slate-800"
            />
          </div>
        </div>

        {/* Row 2: Mfg. Date, Exp. Date */}
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-2">
            <span className="text-slate-600 font-medium">Mfg. Date</span>
            <input
              type="text"
              value={mfgDateFilter}
              onChange={(e) => setMfgDateFilter(e.target.value)}
              placeholder="dd/mm/yyyy"
              className="w-32 px-2 py-1 text-xs border border-slate-300 rounded outline-none focus:border-blue-400 text-slate-800"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-600 font-medium">Exp. Date</span>
            <input
              type="text"
              value={expDateFilter}
              onChange={(e) => setExpDateFilter(e.target.value)}
              placeholder="dd/mm/yyyy"
              className="w-32 px-2 py-1 text-xs border border-slate-300 rounded outline-none focus:border-blue-400 text-slate-800"
            />
          </div>
        </div>
      </div>

      {/* TABLE SECTION - UNBOUNDED RESIZING (min-w-full w-max) */}
      <div className="flex-1 overflow-x-auto overflow-y-auto bg-white flex flex-col">
        <table className="min-w-full w-max text-left text-xs border-collapse">
          <thead className="sticky top-0 z-20 bg-white border-b border-slate-200 text-slate-600 font-semibold text-[11px] select-none shadow-2xs">
            <tr>
              {[
                { key: 'itemName', label: 'Item Name', minWidth: 400 },
                { key: 'mrp', label: 'MRP', type: 'number', minWidth: 140, align: 'text-right' },
                { key: 'batchNo', label: 'Batch No.', minWidth: 140 },
                { key: 'modelNo', label: 'Model No.', minWidth: 140 },
                { key: 'mfgDate', label: 'Mfg. Date', minWidth: 130 },
                { key: 'expDate', label: 'Exp. Date', minWidth: 130 },
                { key: 'size', label: 'Size', minWidth: 110 },
                { key: 'currentQty', label: 'Current Quantity', type: 'number', minWidth: 140, align: 'text-right' },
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
                <td colSpan={8} className="py-24 text-center text-slate-400 font-medium">
                  No batch records found
                </td>
              </tr>
            ) : (
              sortedData.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/80 transition text-xs">
                  <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-900">
                    {row.itemName}
                  </td>
                  <td className="py-2.5 px-3 text-right border-r border-slate-100 font-mono text-slate-800">
                    ₹ {row.mrp.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-mono text-slate-700">
                    {row.batchNo}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-700">
                    {row.modelNo}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-600">
                    {row.mfgDate}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-600">
                    {row.expDate}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-700">
                    {row.size}
                  </td>
                  <td className={`py-2.5 px-3 text-right border-r border-slate-100 font-mono font-medium ${row.currentQty < 0 ? 'text-rose-600' : 'text-slate-800'}`}>
                    {row.currentQty}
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
