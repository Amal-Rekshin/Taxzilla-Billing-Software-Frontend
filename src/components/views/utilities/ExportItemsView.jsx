import { CheckCircle2, ChevronDown, Download, FileSpreadsheet, FileText, Filter } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { itemsStorage } from '../../../utils/itemsStorage';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function ExportItemsView({ onNavigateBack, onNavigateToCreateSale, onNavigateToCreatePurchase }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [stockFilter, setStockFilter] = useState('ALL');
  const [taxFilter, setTaxFilter] = useState('ALL');
  const [toastMessage, setToastMessage] = useState('');
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const exportMenuRef = useRef(null);

  // Close export menu on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target)) {
        setIsExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Items data loaded from storage or rich defaults
  const [items, setItems] = useState(() => {
    const stored = itemsStorage.getProducts?.() || itemsStorage.getItems?.() || [];
    if (stored && stored.length > 0) {
      return stored.map((p, idx) => ({
        id: p.id || idx + 1,
        itemName: p.name || 'Sample Item',
        itemCode: p.code || `ITM-00${idx + 1}`,
        description: p.description || '',
        hsn: p.hsn || (p.category === 'Electronics' ? '8517' : p.category === 'Apparel' ? '6203' : '---'),
        category: p.category || 'General',
        defaultMrp: String(p.mrp || (parseFloat(String(p.salesPrice || '0').replace(/[^\d.]/g, '')) * 1.1).toFixed(0)),
        salePrice: String(parseFloat(String(p.salesPrice || '100').replace(/[^\d.]/g, '')) || '100'),
        purchasePrice: String(parseFloat(String(p.purchasePrice || '0').replace(/[^\d.]/g, '')) || '0'),
        onlineStorePrice: String(parseFloat(String(p.salesPrice || '100').replace(/[^\d.]/g, '')) || '100'),
        discountType: 'Discount %',
        saleDiscount: String(p.discount || '0'),
        currentStock: String(p.qty ?? 0),
        minStock: String(p.minStock ?? '5'),
        stockStatus: p.status || (Number(p.qty) <= 0 ? 'Out of Stock' : Number(p.qty) < 5 ? 'Low Stock' : 'In Stock'),
        itemLocation: p.location || 'Main Godown',
        taxRate: String(p.taxRate ?? 'None'),
        taxType: String(p.salesTaxType || p.taxType || 'Without Tax'),
        baseUnit: p.unit || 'Pac',
        secondaryUnit: p.secondaryUnit || '',
        convRate: p.convRate || ''
      }));
    }
    return [];
  });

  useEffect(() => {
    const handleUpdate = () => {
      const stored = itemsStorage.getProducts?.() || itemsStorage.getItems?.() || [];
      if (stored && stored.length > 0) {
        setItems(stored.map((p, idx) => ({
          id: p.id || idx + 1,
          itemName: p.name || 'Sample Item',
          itemCode: p.code || `ITM-00${idx + 1}`,
          description: p.description || '',
          hsn: p.hsn || (p.category === 'Electronics' ? '8517' : p.category === 'Apparel' ? '6203' : '---'),
          category: p.category || 'General',
          defaultMrp: String(p.mrp || (parseFloat(String(p.salesPrice || '0').replace(/[^\d.]/g, '')) * 1.1).toFixed(0)),
          salePrice: String(parseFloat(String(p.salesPrice || '100').replace(/[^\d.]/g, '')) || '100'),
          purchasePrice: String(parseFloat(String(p.purchasePrice || '0').replace(/[^\d.]/g, '')) || '0'),
          onlineStorePrice: String(parseFloat(String(p.salesPrice || '100').replace(/[^\d.]/g, '')) || '100'),
          discountType: 'Discount %',
          saleDiscount: String(p.discount || '0'),
          currentStock: String(p.qty ?? 0),
          minStock: String(p.minStock ?? '5'),
          stockStatus: p.status || (Number(p.qty) <= 0 ? 'Out of Stock' : Number(p.qty) < 5 ? 'Low Stock' : 'In Stock'),
          itemLocation: p.location || 'Main Godown',
          taxRate: String(p.taxRate ?? 'None'),
          taxType: String(p.salesTaxType || p.taxType || 'Without Tax'),
          baseUnit: p.unit || 'Pac',
          secondaryUnit: p.secondaryUnit || '',
          convRate: p.convRate || ''
        })));
      }
    };
    window.addEventListener(itemsStorage.EVENT_NAME, handleUpdate);
    return () => window.removeEventListener(itemsStorage.EVENT_NAME, handleUpdate);
  }, []);

  const categories = useMemo(() => {
    const registered = (itemsStorage.getCategories?.() || []).filter(c => c.id !== 'not_in_any').map(c => c.name);
    const fromItems = items.map(i => i.category).filter(Boolean);
    return ['ALL', ...Array.from(new Set([...registered, ...fromItems]))];
  }, [items]);

  const filteredItems = items.filter(item => {
    // 1. Category Filter
    if (categoryFilter !== 'ALL' && item.category !== categoryFilter) {
      return false;
    }

    // 2. Stock Status Filter
    if (stockFilter !== 'ALL') {
      const stockNum = parseFloat(item.currentStock) || 0;
      if (stockFilter === 'In Stock' && stockNum <= 0) return false;
      if (stockFilter === 'Low Stock' && (stockNum <= 0 || stockNum > 5)) return false;
      if (stockFilter === 'Out of Stock' && stockNum > 0) return false;
    }

    // 3. Tax Filter
    if (taxFilter !== 'ALL') {
      if (String(item.taxRate) !== String(taxFilter)) return false;
    }

    // 4. Search Filter
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      const match =
        (item.itemName && item.itemName.toLowerCase().includes(q)) ||
        (item.itemCode && item.itemCode.toLowerCase().includes(q)) ||
        (item.hsn && item.hsn.toLowerCase().includes(q)) ||
        (item.category && item.category.toLowerCase().includes(q)) ||
        (item.description && item.description.toLowerCase().includes(q));
      if (!match) return false;
    }

    return true;
  });

  const EXPORT_HEADERS = [
    'Item Name',
    'Item Code',
    'Category',
    'Description',
    'HSN',
    'Default Mrp',
    'Sale Price',
    'Purchase Price',
    'Online Store Price',
    'Discount Type',
    'Sale Discount',
    'Current Stock',
    'Min Stock',
    'Item Location',
    'Tax Rate',
    'Tax Type',
    'Base Unit',
    'Secondary Unit',
    'Conv. Rate'
  ];

  const getExportRows = () => {
    return filteredItems.map(item => [
      String(item.itemName ?? ''),
      String(item.itemCode ?? ''),
      String(item.category ?? ''),
      String(item.description ?? ''),
      String(item.hsn ?? ''),
      parseFloat(item.defaultMrp) || item.defaultMrp || '',
      parseFloat(item.salePrice) || item.salePrice || '',
      parseFloat(item.purchasePrice) || item.purchasePrice || '',
      parseFloat(item.onlineStorePrice) || item.onlineStorePrice || '',
      String(item.discountType ?? 'Discount %'),
      parseFloat(item.saleDiscount) || 0,
      parseFloat(item.currentStock) || 0,
      parseFloat(item.minStock) || 0,
      String(item.itemLocation ?? 'Main Godown'),
      String(item.taxRate ?? 'None'),
      String(item.taxType ?? ''),
      String(item.baseUnit ?? 'Pac'),
      String(item.secondaryUnit ?? ''),
      String(item.convRate ?? '')
    ]);
  };

  /**
   * Export to Microsoft Excel (.xlsx) using SheetJS
   */
  const exportToExcel = () => {
    setIsExportMenuOpen(false);
    if (filteredItems.length === 0) {
      setToastMessage('No items match the active filters to export.');
      setTimeout(() => setToastMessage(''), 4000);
      return;
    }

    try {
      const wsData = [EXPORT_HEADERS, ...getExportRows()];
      const ws = XLSX.utils.aoa_to_sheet(wsData);

      // Set clean column widths
      ws['!cols'] = [
        { wch: 25 }, // Item Name
        { wch: 18 }, // Item Code
        { wch: 18 }, // Category
        { wch: 25 }, // Description
        { wch: 12 }, // HSN
        { wch: 14 }, // Default Mrp
        { wch: 14 }, // Sale Price
        { wch: 14 }, // Purchase Price
        { wch: 18 }, // Online Store Price
        { wch: 15 }, // Discount Type
        { wch: 14 }, // Sale Discount
        { wch: 14 }, // Current Stock
        { wch: 12 }, // Min Stock
        { wch: 16 }, // Item Location
        { wch: 12 }, // Tax Rate
        { wch: 14 }, // Tax Type
        { wch: 12 }, // Base Unit
        { wch: 15 }, // Secondary Unit
        { wch: 12 }  // Conv. Rate
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Items');

      const fileName = `Taxzilla_Items_Export_${new Date().toISOString().slice(0, 10)}.xlsx`;
      XLSX.writeFile(wb, fileName);

      setToastMessage(`Exported ${filteredItems.length} item(s) to Excel (.xlsx) successfully!`);
      setTimeout(() => setToastMessage(''), 4000);
    } catch (err) {
      console.error('Excel export error, falling back to CSV:', err);
      exportToCsv();
    }
  };

  /**
   * Export to Comma-Separated Values (.csv) with safe stringification
   */
  const exportToCsv = () => {
    setIsExportMenuOpen(false);
    if (filteredItems.length === 0) {
      setToastMessage('No items match the active filters to export.');
      setTimeout(() => setToastMessage(''), 4000);
      return;
    }

    try {
      const rows = getExportRows();
      const csvContent = [
        EXPORT_HEADERS.join(','),
        ...rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
      ].join('\n');

      const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
      const fileName = `Taxzilla_Items_Export_${new Date().toISOString().slice(0, 10)}.csv`;

      if (window.navigator && window.navigator.msSaveOrOpenBlob) {
        window.navigator.msSaveOrOpenBlob(blob, fileName);
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', fileName);
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        setTimeout(() => {
          document.body.removeChild(link);
          URL.revokeObjectURL(url);
        }, 500);
      }

      setToastMessage(`Exported ${filteredItems.length} item(s) to CSV (.csv) successfully!`);
      setTimeout(() => setToastMessage(''), 4000);
    } catch (err) {
      console.error('CSV export error:', err);
      setToastMessage('Failed to export CSV. Please try again.');
      setTimeout(() => setToastMessage(''), 4000);
    }
  };

  // Primary export handler defaults to native Excel (.xlsx) with fallback
  const handleExport = () => {
    exportToExcel();
  };

  const isFiltered = categoryFilter !== 'ALL' || stockFilter !== 'ALL' || taxFilter !== 'ALL' || searchTerm.trim() !== '';

  return (
    <div className="flex-1 bg-white flex flex-col font-sans min-h-screen relative selection:bg-sky-500 selection:text-white">
      {/* Top Header Navbar */}
      <TopNavbar
        searchValue={searchTerm}
        onSearchChange={(e) => setSearchTerm(e.target.value)}
        searchPlaceholder="Search Items to Export by Name, Code, Category..."
        onNavigateToSale={onNavigateToCreateSale}
        onNavigateToPurchase={onNavigateToCreatePurchase}
      />

      <div className="px-3 sm:px-6 pt-3 shrink-0">
        <PageSectionHeader
          icon={Download}
          title="Export Items"
          description="Filter your item catalogue and export it to Excel."
        />
      </div>

      {/* Filter Toolbar */}
      <div className="bg-slate-50 border-b border-slate-200 px-6 py-2.5 flex flex-wrap items-center gap-3">
        <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5 uppercase tracking-wider">
          <Filter className="w-3.5 h-3.5" /> Filter By:
        </span>

        {/* Category Dropdown */}
        <div className="relative">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="appearance-none bg-white border border-slate-300 font-bold text-slate-800 text-xs py-1.5 pl-3 pr-8 rounded-md focus:outline-none cursor-pointer"
          >
            {categories.map(c => (
              <option key={c} value={c}>{c === 'ALL' ? 'All Categories' : c}</option>
            ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-2.5 text-slate-500 pointer-events-none" />
        </div>

        {/* Stock Status Dropdown */}
        <div className="relative">
          <select
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value)}
            className="appearance-none bg-white border border-slate-300 font-bold text-slate-800 text-xs py-1.5 pl-3 pr-8 rounded-md focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Stock Status</option>
            <option value="In Stock">In Stock (&gt; 0)</option>
            <option value="Low Stock">Low Stock (&le; 5)</option>
            <option value="Out of Stock">Out of Stock (0)</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-2.5 text-slate-500 pointer-events-none" />
        </div>

        {/* Tax Rate Dropdown */}
        <div className="relative">
          <select
            value={taxFilter}
            onChange={(e) => setTaxFilter(e.target.value)}
            className="appearance-none bg-white border border-slate-300 font-bold text-slate-800 text-xs py-1.5 pl-3 pr-8 rounded-md focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Tax Rates</option>
            <option value="None">None (0%)</option>
            <option value="0.25">0.25%</option>
            <option value="5%">5% GST</option>
            <option value="12%">12% GST</option>
            <option value="18%">18% GST</option>
            <option value="28%">28% GST</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-2.5 text-slate-500 pointer-events-none" />
        </div>

        {/* Result Counter */}
        <span className="text-xs font-semibold text-slate-600 bg-white border border-slate-200 px-3 py-1.5 rounded-md">
          Showing <strong className="text-slate-900">{filteredItems.length}</strong> of {items.length} items
        </span>

        {/* Reset Filter Button */}
        {isFiltered && (
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('ALL');
              setStockFilter('ALL');
              setTaxFilter('ALL');
              setSearchTerm('');
            }}
            className="text-xs text-rose-600 hover:text-rose-700 font-bold underline px-1 cursor-pointer"
          >
            Reset Filters
          </button>
        )}

        {/* Header Quick Export Buttons */}
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={exportToExcel}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#85c041] hover:bg-[#74a938] text-white font-bold text-xs rounded shadow-xs transition cursor-pointer"
            title="Export filtered items to Microsoft Excel (.xlsx)"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>
          <button
            type="button"
            onClick={exportToCsv}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs rounded shadow-2xs transition cursor-pointer"
            title="Export filtered items to CSV (.csv)"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {toastMessage && (
        <div className="bg-emerald-50 border-b border-emerald-200 px-6 py-2 text-xs font-bold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Table View */}
      <div className="flex-1 overflow-x-auto overflow-y-auto">
        <table className="w-full text-left text-[11px] border-collapse min-w-[1400px]">
          <thead className="bg-slate-50/80 text-slate-600 font-semibold border-b border-slate-200 sticky top-0">
            <tr>
              <th className="py-2.5 px-3 border-r border-slate-200 font-medium">Item Name</th>
              <th className="py-2.5 px-3 border-r border-slate-200 font-medium">Item Code</th>
              <th className="py-2.5 px-3 border-r border-slate-200 font-medium">Description</th>
              <th className="py-2.5 px-3 border-r border-slate-200 font-medium">HSN</th>
              <th className="py-2.5 px-3 border-r border-slate-200 font-medium">Default Mrp</th>
              <th className="py-2.5 px-3 border-r border-slate-200 font-medium">Sale Price</th>
              <th className="py-2.5 px-3 border-r border-slate-200 font-medium">Purchase Price</th>
              <th className="py-2.5 px-3 border-r border-slate-200 font-medium">Online Store Price</th>
              <th className="py-2.5 px-3 border-r border-slate-200 font-medium">Discount Type</th>
              <th className="py-2.5 px-3 border-r border-slate-200 font-medium">Sale Discount</th>
              <th className="py-2.5 px-3 border-r border-slate-200 font-medium">Current Stock</th>
              <th className="py-2.5 px-3 border-r border-slate-200 font-medium">Min Stock</th>
              <th className="py-2.5 px-3 border-r border-slate-200 font-medium">Item Location</th>
              <th className="py-2.5 px-3 border-r border-slate-200 font-medium">Tax Rate</th>
              <th className="py-2.5 px-3 border-r border-slate-200 font-medium">Tax Type</th>
              <th className="py-2.5 px-3 border-r border-slate-200 font-medium">Base Unit</th>
              <th className="py-2.5 px-3 border-r border-slate-200 font-medium">Secondary Unit</th>
              <th className="py-2.5 px-3 font-medium">Conv. Rate</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-150 bg-white">
            {filteredItems.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50 text-slate-800 font-normal">
                <td className="py-2.5 px-3 border-r border-slate-150 font-medium">{item.itemName}</td>
                <td className="py-2.5 px-3 border-r border-slate-150 font-mono text-[10px]">{item.itemCode}</td>
                <td className="py-2.5 px-3 border-r border-slate-150">{item.description}</td>
                <td className="py-2.5 px-3 border-r border-slate-150">{item.hsn}</td>
                <td className="py-2.5 px-3 border-r border-slate-150">{item.defaultMrp}</td>
                <td className="py-2.5 px-3 border-r border-slate-150">{item.salePrice}</td>
                <td className="py-2.5 px-3 border-r border-slate-150">{item.purchasePrice}</td>
                <td className="py-2.5 px-3 border-r border-slate-150">{item.onlineStorePrice}</td>
                <td className="py-2.5 px-3 border-r border-slate-150">{item.discountType}</td>
                <td className="py-2.5 px-3 border-r border-slate-150">{item.saleDiscount}</td>
                <td className="py-2.5 px-3 border-r border-slate-150">{item.currentStock}</td>
                <td className="py-2.5 px-3 border-r border-slate-150">{item.minStock}</td>
                <td className="py-2.5 px-3 border-r border-slate-150">{item.itemLocation}</td>
                <td className="py-2.5 px-3 border-r border-slate-150">{item.taxRate}</td>
                <td className="py-2.5 px-3 border-r border-slate-150">{item.taxType}</td>
                <td className="py-2.5 px-3 border-r border-slate-150">{item.baseUnit}</td>
                <td className="py-2.5 px-3 border-r border-slate-150">{item.secondaryUnit}</td>
                <td className="py-2.5 px-3">{item.convRate}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Floating Bottom Right EXPORT Button Group */}
      <div className="fixed bottom-6 right-6 z-30 flex items-center shadow-lg rounded" ref={exportMenuRef}>
        <button
          onClick={handleExport}
          className="px-6 py-2.5 bg-[#85c041] hover:bg-[#74a938] text-white font-extrabold text-xs uppercase tracking-wider rounded-l transition-all duration-150 active:scale-95 cursor-pointer flex items-center gap-2"
          title="Export Items to Excel (.xlsx)"
        >
          <Download className="w-4 h-4 stroke-[2.5]" />
          <span>EXPORT</span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setIsExportMenuOpen((prev) => !prev)}
            className="px-2.5 py-2.5 bg-[#74a938] hover:bg-[#65942f] text-white border-l border-[#65942f] rounded-r cursor-pointer transition-colors"
            title="More Export Formats"
          >
            <ChevronDown className="w-4 h-4" />
          </button>

          {isExportMenuOpen && (
            <div className="absolute right-0 bottom-full mb-2 w-48 bg-white border border-slate-200 rounded-lg shadow-xl py-1 z-50 animate-in fade-in slide-in-from-bottom-2 duration-150">
              <button
                type="button"
                onClick={exportToExcel}
                className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>Microsoft Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={exportToCsv}
                className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center gap-2 cursor-pointer border-t border-slate-100"
              >
                <FileText className="w-4 h-4 text-sky-600" />
                <span>CSV File (.csv)</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
