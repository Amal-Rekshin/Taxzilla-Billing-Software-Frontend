import {
  Check,
  Filter,
  Search
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import useGodowns from '../../../hooks/useGodowns';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import api from '../../../services/api';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import itemsStorage, { mapBackendItemToFrontend } from '../../../utils/itemsStorage';
import { fetchAllPages } from '../../../utils/paginationUtils';
import partiesStorage from '../../../utils/partiesStorage';
import salesStorage, { mapBackendTransactionToFrontend } from '../../../utils/salesStorage';
import { ReportSubtitleFilters, ReportTopBarFilters } from '../../common/CommonReportFilters';
import TableColumnFilterPopover from '../../common/TableColumnFilterPopover';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function PartyReportByItemReportView() {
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
  const [selectedParty, setSelectedParty] = useState('All Parties');
  const [selectedCategory, setSelectedCategory] = useState('All Categories');
  const [selectedItem, setSelectedItem] = useState('All Items');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilterCol, setActiveFilterCol] = useState(null);
  const [colFilters, setColFilters] = useState({});
  const [toastMessage, setToastMessage] = useState('');

  // Database & sync states
  const [dbInvoices, setDbInvoices] = useState([]);
  const [dbBills, setDbBills] = useState([]);
  const [dbProducts, setDbProducts] = useState([]);
  const [backendLoaded, setBackendLoaded] = useState(false);
  const [storageTick, setStorageTick] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  const [, setCategories] = useState(() => itemsStorage.getCategories());
  const [, setProducts] = useState(() => itemsStorage.getProducts());

  // Listen to live storage changes
  useEffect(() => {
    const handleUpdate = () => {
      setCategories(itemsStorage.getCategories());
      setProducts(itemsStorage.getProducts());
      setStorageTick((t) => t + 1);
    };
    window.addEventListener(itemsStorage.EVENT_NAME, handleUpdate);
    window.addEventListener(salesStorage.EVENT_NAME, handleUpdate);
    window.addEventListener(partiesStorage.EVENT_NAME, handleUpdate);
    return () => {
      window.removeEventListener(itemsStorage.EVENT_NAME, handleUpdate);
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
        const [invRes, billRes, prodRes] = await Promise.allSettled([
          fetchAllPages((q) => api.sales.listInvoices(q), { includeLines: true }),
          fetchAllPages((q) => api.purchases.listBills(q), { includeLines: true }),
          fetchAllPages((q) => api.items.list(q)),
        ]);

        if (active) {
          if (invRes.status === 'fulfilled' && Array.isArray(invRes.value)) {
            setDbInvoices(invRes.value.map(mapBackendTransactionToFrontend).filter(Boolean));
          }
          if (billRes.status === 'fulfilled' && Array.isArray(billRes.value)) {
            setDbBills(billRes.value.map(mapBackendTransactionToFrontend).filter(Boolean));
          }
          if (prodRes.status === 'fulfilled' && Array.isArray(prodRes.value)) {
            setDbProducts(prodRes.value.map(mapBackendItemToFrontend).filter(Boolean));
          }
          setBackendLoaded(true);
        }
      } catch  {
        if (active) setBackendLoaded(true);
      } finally {
        if (active) setIsLoading(false);
      }
    };
    fetchBackendData();
    return () => { active = false; };
  }, [storageTick]);

  // Dynamic party item aggregation from database invoices, bills, and local storage
  const itemsData = useMemo(() => {
    const prods = itemsStorage.getProducts ? itemsStorage.getProducts() : [];
    const allProducts = [...prods, ...dbProducts];
    const productCategoryMap = new Map();
    allProducts.forEach((p) => {
      const cat = p.category || p.itemCategory || 'General';
      if (p.id) productCategoryMap.set(String(p.id), cat);
      if (p.name) productCategoryMap.set(p.name.trim().toLowerCase(), cat);
      if (p.itemName) productCategoryMap.set(p.itemName.trim().toLowerCase(), cat);
    });

    const partyItemAgg = {};

    const addEntry = (partyName, itemName, category, type, qty, amount) => {
      if (!partyName || !itemName) return;
      const key = `${partyName.trim()}:::${itemName.trim()}`;
      if (!partyItemAgg[key]) {
        partyItemAgg[key] = {
          id: key,
          partyName: partyName.trim(),
          category: category || productCategoryMap.get(itemName.trim().toLowerCase()) || 'General',
          item: itemName.trim(),
          saleQty: 0,
          saleAmount: 0,
          purchaseQty: 0,
          purchaseAmount: 0,
        };
      }
      if (type === 'Sale') {
        partyItemAgg[key].saleQty += qty;
        partyItemAgg[key].saleAmount += amount;
      } else if (type === 'Purchase') {
        partyItemAgg[key].purchaseQty += qty;
        partyItemAgg[key].purchaseAmount += amount;
      }
    };

    // 1. Sales Invoices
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

      const partyName = inv.party || inv.partyName || inv.customerName || 'Cash Sale';
      const items = inv.items || inv.lines || [];
      if (items.length > 0) {
        items.forEach((it) => {
          if (selectedGodown !== 'All Godown') {
            const itemGodown = it.godown || inv.godown || inv.warehouse || 'Main Godown';
            if (itemGodown.toLowerCase() !== selectedGodown.toLowerCase()) return;
          }

          const itemName = it.name || it.item || it.itemName || 'Product';
          const qty = Number(it.qty ?? it.quantity ?? 1);
          const price = Number(it.pricePerUnit ?? it.rate ?? 0);
          const amt = Number(it.amount ?? it.total ?? (qty * price));
          const cat = it.category || it.itemCategory;
          addEntry(partyName, itemName, cat, 'Sale', qty, amt);
        });
      } else if (!isLoading || backendLoaded) {
        if (selectedGodown !== 'All Godown') {
          const invGodown = inv.godown || inv.warehouse || 'Main Godown';
          if (invGodown.toLowerCase() !== selectedGodown.toLowerCase()) return;
        }

        const amt = Number(inv.total ?? inv.grandTotal ?? 0);
        if (amt > 0) {
          addEntry(partyName, 'Invoice Total', 'General', 'Sale', 1, amt);
        }
      }
    });

    // 2. Purchase Bills
    const localBills = salesStorage.getPurchaseBills ? salesStorage.getPurchaseBills() : [];
    const billMap = new Map();
    localBills.forEach((b) => billMap.set(String(b.billNo || b.id), b));
    dbBills.forEach((b) => {
      const key = String(b.billNo || b.id);
      billMap.set(key, { ...billMap.get(key), ...b });
    });

    Array.from(billMap.values()).forEach((b) => {
      const d = b.date || b.billDate || b.createdAt;
      if (!isDateInRange(d, fromDate, toDate)) return;

      const partyName = b.party || b.partyName || b.supplierName || 'Cash Purchase';
      const items = b.items || b.lines || [];
      if (items.length > 0) {
        items.forEach((it) => {
          if (selectedGodown !== 'All Godown') {
            const itemGodown = it.godown || b.godown || b.warehouse || 'Main Godown';
            if (itemGodown.toLowerCase() !== selectedGodown.toLowerCase()) return;
          }

          const itemName = it.name || it.item || it.itemName || 'Product';
          const qty = Number(it.qty ?? it.quantity ?? 1);
          const price = Number(it.pricePerUnit ?? it.rate ?? 0);
          const amt = Number(it.amount ?? it.total ?? (qty * price));
          const cat = it.category || it.itemCategory;
          addEntry(partyName, itemName, cat, 'Purchase', qty, amt);
        });
      } else if (!isLoading || backendLoaded) {
        if (selectedGodown !== 'All Godown') {
          const billGodown = b.godown || b.warehouse || 'Main Godown';
          if (billGodown.toLowerCase() !== selectedGodown.toLowerCase()) return;
        }

        const amt = Number(b.total ?? b.grandTotal ?? 0);
        if (amt > 0) {
          addEntry(partyName, 'Bill Total', 'General', 'Purchase', 1, amt);
        }
      }
    });

    // 3. Items Storage Transactions fallback
    const txMap = itemsStorage.getTransactions ? itemsStorage.getTransactions() : {};
    const prodMap = new Map(prods.map((p) => [p.id, p]));
    Object.entries(txMap).forEach(([prodIdStr, txList]) => {
      const prod = prodMap.get(Number(prodIdStr));
      if (!prod) return;

      txList.forEach((tx) => {
        const d = tx.date || tx.createdAt;
        if (d && !isDateInRange(d, fromDate, toDate)) return;

        if (selectedGodown !== 'All Godown') {
          const txGodown = tx.godown || 'Main Godown';
          if (txGodown.toLowerCase() !== selectedGodown.toLowerCase()) return;
        }

        const partyName = tx.name || 'Cash Sale';
        const priceNum = parseFloat(String(tx.price || '0').replace(/[^0-9.]/g, '')) || 0;
        const qtyNum = Number(tx.qty) || 0;
        const amt = qtyNum * priceNum;
        if (tx.type === 'Sale') {
          addEntry(partyName, prod.name, prod.category, 'Sale', qtyNum, amt);
        } else if (tx.type === 'Purchase') {
          addEntry(partyName, prod.name, prod.category, 'Purchase', qtyNum, amt);
        }
      });
    });

    return Object.values(partyItemAgg);
  }, [dbInvoices, dbBills, dbProducts, fromDate, toDate, selectedGodown, storageTick, isLoading, backendLoaded]);

  // Available filter options dynamically computed from live records
  const availableParties = useMemo(() => {
    const set = new Set();
    itemsData.forEach((row) => {
      if (row.partyName) set.add(row.partyName);
    });
    const storedParties = partiesStorage.getParties ? partiesStorage.getParties() : [];
    storedParties.forEach((p) => {
      if (p.name) set.add(p.name);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [itemsData]);

  const availableCategories = useMemo(() => {
    const set = new Set();
    itemsData.forEach((row) => {
      if (row.category && row.category !== 'General') set.add(row.category);
    });
    const storedCats = itemsStorage.getCategories ? itemsStorage.getCategories() : [];
    storedCats.forEach((c) => {
      const name = typeof c === 'string' ? c : (c.name || c.category);
      if (name) set.add(name);
    });
    const prods = itemsStorage.getProducts ? itemsStorage.getProducts() : [];
    [...prods, ...dbProducts].forEach((p) => {
      const cat = p.category || p.itemCategory;
      if (cat) set.add(cat);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [itemsData, dbProducts, storageTick]);

  const availableItems = useMemo(() => {
    const itemMap = new Map();
    itemsData.forEach((row) => {
      if (row.item) itemMap.set(row.item, row.category);
    });
    const prods = itemsStorage.getProducts ? itemsStorage.getProducts() : [];
    [...prods, ...dbProducts].forEach((p) => {
      const name = p.name || p.itemName;
      const cat = p.category || p.itemCategory || 'General';
      if (name && !itemMap.has(name)) itemMap.set(name, cat);
    });

    let list = Array.from(itemMap.entries()).map(([name, category]) => ({ name, category }));

    if (selectedCategory !== 'All Categories') {
      list = list.filter((i) => i.category.toLowerCase() === selectedCategory.toLowerCase());
    }

    return list.map((i) => i.name).sort((a, b) => a.localeCompare(b));
  }, [itemsData, dbProducts, selectedCategory, storageTick]);

  const hasActiveFilters = Boolean(
    (selectedParty && selectedParty !== 'All Parties') ||
    (selectedCategory && selectedCategory !== 'All Categories') ||
    (selectedItem && selectedItem !== 'All Items') ||
    (selectedGodown && selectedGodown !== 'All Godown') ||
    searchQuery.trim() ||
    Object.keys(colFilters).length > 0
  );

  const resetAllFilters = () => {
    setSelectedParty('All Parties');
    setSelectedCategory('All Categories');
    setSelectedItem('All Items');
    setSelectedFirm('All Firms');
    setSelectedGodown('All Godown');
    setSearchQuery('');
    setColFilters({});
    showToast('All filters have been reset');
  };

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

  // Filtering
  const filteredData = useMemo(() => {
    return itemsData.filter((row) => {
      if (selectedParty !== 'All Parties' && row.partyName.toLowerCase() !== selectedParty.toLowerCase()) {
        return false;
      }
      if (selectedCategory !== 'All Categories' && row.category.toLowerCase() !== selectedCategory.toLowerCase()) {
        return false;
      }
      if (selectedItem !== 'All Items' && row.item.toLowerCase() !== selectedItem.toLowerCase()) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !row.partyName.toLowerCase().includes(q) &&
          !row.item.toLowerCase().includes(q) &&
          !row.category.toLowerCase().includes(q)
        ) {
          return false;
        }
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
  }, [itemsData, selectedParty, selectedCategory, selectedItem, searchQuery, colFilters]);

  // Sorting
  const { sortConfig, handleSort, sortItems } = useTableSort('partyName', 'asc');
  const sortedData = useMemo(() => {
    return sortItems(filteredData || []);
  }, [filteredData, sortItems]);

  // Resizable columns
  const { colWidths, handleResizeStart } = useTableResize(
    {
      idx: 50,
      partyName: 280,
      item: 200,
      saleQty: 140,
      saleAmount: 180,
      purchaseQty: 140,
      purchaseAmount: 180,
    },
    'party_report_by_item_widths'
  );

  // Totals
  const totals = useMemo(() => {
    let saleQty = 0;
    let saleAmount = 0;
    let purchaseQty = 0;
    let purchaseAmount = 0;
    const uniqueParties = new Set();
    (sortedData || []).forEach((row) => {
      uniqueParties.add(row.partyName);
      saleQty += Number(row.saleQty || 0);
      saleAmount += Number(row.saleAmount || 0);
      purchaseQty += Number(row.purchaseQty || 0);
      purchaseAmount += Number(row.purchaseAmount || 0);
    });
    return {
      partiesCount: uniqueParties.size,
      saleQty,
      saleAmount,
      purchaseQty,
      purchaseAmount,
    };
  }, [sortedData]);

  const fmt = (val) => {
    const num = Number(val || 0);
    const isNeg = num < 0;
    const absStr = Math.abs(num).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return isNeg ? `- ₹ ${absStr}` : `₹ ${absStr}`;
  };

  const handleExportExcel = () => {
    const rows = [
      ['PARTY REPORT BY ITEM'],
      [`Period: ${fromDate} To ${toDate} | Party: ${selectedParty} | Category: ${selectedCategory} | Item: ${selectedItem} | Firm: ${selectedFirm} | Godown: ${selectedGodown}`],
      [],
      ['#', 'PARTY NAME', 'ITEM', 'SALE QUANTITY', 'SALE AMOUNT', 'PURCHASE QUANTITY', 'PURCHASE AMOUNT'],
      ...sortedData.map((row, idx) => [
        idx + 1,
        row.partyName,
        row.item,
        row.saleQty,
        row.saleAmount,
        row.purchaseQty,
        row.purchaseAmount,
      ]),
      [],
      ['Total', '', '', totals.saleQty, totals.saleAmount, totals.purchaseQty, totals.purchaseAmount],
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
    link.setAttribute('download', `Party_Report_By_Item_${toDate.replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Party Report By Item to Excel!');
  };

  const handlePrint = () => {
    showToast('Preparing Party Report By Item for print...');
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
        selectedFirm={selectedFirm}
        onFirmChange={setSelectedFirm}
        selectedGodown={selectedGodown}
        onGodownChange={setSelectedGodown}
        godownOptions={godownNames}
        onRefresh={() => {
          setStorageTick((t) => t + 1);
          showToast('Refreshed Party Report By Item data');
        }}
        isLoading={isLoading}
        onExportExcel={handleExportExcel}
        onPrint={handlePrint}
      />

      {/* SUBTITLE & FILTERS BAR */}
      <ReportSubtitleFilters
        title="Party Report by Item"
        subtitle={`Between ${fromDate} and ${toDate}`}
        selectedParty={selectedParty}
        onPartyChange={setSelectedParty}
        partyOptions={availableParties}
        selectedCategory={selectedCategory}
        onCategoryChange={(val) => {
          setSelectedCategory(val);
          setSelectedItem('All Items');
        }}
        categoryOptions={availableCategories}
        selectedItem={selectedItem}
        onItemChange={setSelectedItem}
        itemOptions={availableItems}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={resetAllFilters}
        showingCount={sortedData.length}
        totalCount={itemsData.length}
        countLabel="entries"
      />

      {/* KPI Overview Cards */}
      <div data-report-summary className="px-6 py-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 bg-white border-b border-slate-200">
        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Parties</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-slate-800">
              {totals.partiesCount}
            </span>
            <span className="text-[10px] text-slate-400">
              {sortedData.length} records
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Sale Quantity</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-emerald-700">
              {totals.saleQty.toLocaleString('en-IN')}
            </span>
            <span className="text-[10px] text-slate-400">
              Units sold
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Sale Amount</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-emerald-700">
              {fmt(totals.saleAmount)}
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Purchase Amount</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-rose-700">
              {fmt(totals.purchaseAmount)}
            </span>
            <span className="text-[10px] text-slate-400">
              Qty: {totals.purchaseQty.toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      </div>

      {/* SEARCH BAR ROW */}
      <div className="px-6 py-2.5 bg-white border-b border-slate-100 flex items-center justify-between">
        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search party or item..."
            className="w-full pl-8 pr-2 py-1 text-xs bg-white border border-slate-200 rounded outline-none focus:border-blue-400 text-slate-700"
          />
        </div>
        <span className="text-xs text-slate-400">
          Showing {sortedData.length} entries
        </span>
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
                { key: 'partyName', label: 'PARTY NAME', type: 'text', minWidth: 240 },
                { key: 'item', label: 'ITEM', type: 'text', minWidth: 180 },
                { key: 'saleQty', label: 'SALE QUANTITY', type: 'number', minWidth: 140, align: 'text-right' },
                { key: 'saleAmount', label: 'SALE AMOUNT', type: 'number', minWidth: 160, align: 'text-right' },
                { key: 'purchaseQty', label: 'PURCHASE QUANTITY', type: 'number', minWidth: 140, align: 'text-right' },
                { key: 'purchaseAmount', label: 'PURCHASE AMOUNT', type: 'number', minWidth: 160, align: 'text-right' },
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
                      className={`p-1 rounded hover:bg-slate-100 transition cursor-pointer ${
                        colFilters[col.key] ? 'text-blue-600 font-bold' : 'text-slate-400'
                      }`}
                    >
                      <Filter className="w-3 h-3" />
                    </button>
                  </div>
                  <ResizeHandle onMouseDown={(e) => handleResizeStart(col.key, e, 40)} />
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-slate-700">
            {isLoading && sortedData.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-slate-400 text-xs">
                  Loading party &amp; item breakdown...
                </td>
              </tr>
            ) : sortedData.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-slate-400 text-xs italic">
                  No party item transactions found for the selected period and filters.
                </td>
              </tr>
            ) : (
              sortedData.map((row, idx) => (
                <tr key={row.id || `${row.partyName}-${row.item}-${idx}`} className="hover:bg-slate-50/80 transition">
                  <td className="py-2 px-3 border-r border-slate-100 text-center text-slate-400 font-mono">
                    {idx + 1}
                  </td>
                  <td className="py-2 px-3 border-r border-slate-100 font-medium text-slate-800">
                    {row.partyName}
                  </td>
                  <td className="py-2 px-3 border-r border-slate-100 text-slate-700">
                    <span className="font-medium">{row.item}</span>
                    {row.category && row.category !== 'General' && (
                      <span className="ml-1.5 text-[10px] bg-slate-100 text-slate-500 px-1 py-0.5 rounded">
                        {row.category}
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-3 border-r border-slate-100 text-right font-mono text-slate-800">
                    {row.saleQty || 0}
                  </td>
                  <td className="py-2 px-3 border-r border-slate-100 text-right font-mono font-medium text-emerald-700">
                    {fmt(row.saleAmount)}
                  </td>
                  <td className="py-2 px-3 border-r border-slate-100 text-right font-mono text-slate-800">
                    {row.purchaseQty || 0}
                  </td>
                  <td className="py-2 px-3 border-r border-slate-100 text-right font-mono font-medium text-rose-700">
                    {fmt(row.purchaseAmount)}
                  </td>
                </tr>
              ))
            )}
          </tbody>

          {/* Table Footer */}
          {sortedData.length > 0 && (
            <tfoot className="sticky bottom-0 z-10 bg-[#f8f9fa] border-t-2 border-slate-300 font-bold text-slate-900 text-xs">
              <tr>
                <td className="py-3 px-3 text-center border-r border-slate-200/80"></td>
                <td className="py-3 px-3 text-blue-600 font-bold border-r border-slate-200/80">
                  Total
                </td>
                <td className="py-3 px-3 border-r border-slate-200/80 text-slate-400"></td>
                <td className="py-3 px-3 text-right font-mono border-r border-slate-200/80">
                  {totals.saleQty.toLocaleString('en-IN')}
                </td>
                <td className="py-3 px-3 text-right font-mono text-emerald-700 border-r border-slate-200/80 font-bold">
                  {fmt(totals.saleAmount)}
                </td>
                <td className="py-3 px-3 text-right font-mono border-r border-slate-200/80">
                  {totals.purchaseQty.toLocaleString('en-IN')}
                </td>
                <td className="py-3 px-3 text-right font-mono text-rose-700 font-bold">
                  {fmt(totals.purchaseAmount)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Column Filter Popover */}
      {activeFilterCol && (
        <TableColumnFilterPopover
          columnKey={activeFilterCol}
          filterConfig={colFilters[activeFilterCol]}
          onApply={(filterVal) => {
            setColFilters((prev) => ({ ...prev, [activeFilterCol]: filterVal }));
            setActiveFilterCol(null);
          }}
          onClose={() => setActiveFilterCol(null)}
        />
      )}
    </div>
  );
}
