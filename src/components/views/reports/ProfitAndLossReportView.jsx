import {
  Check,
  ChevronDown,
  ChevronUp,
  TrendingDown,
  TrendingUp
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import api from '../../../services/api';
import {
  formatDateDisplay,
  formatDateInput,
  getLiveDatePresets,
  isDateInRange,
} from '../../../utils/dateUtils';
import itemsStorage from '../../../utils/itemsStorage';
import salesStorage from '../../../utils/salesStorage';
import { ReportSubtitleFilters, ReportTopBarFilters } from '../../common/CommonReportFilters';
import { printPageReport } from '../../../features/reports/actions/pageReport';

export default function ProfitAndLossReportView() {
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets();
    return presets['This Month'] ? presets['This Month'].endDisplay : formatDateDisplay(new Date());
  });
  const [viewMode, setViewMode] = useState('taxzilla'); // 'taxzilla' | 'Accounting'
  const [toastMessage, setToastMessage] = useState('');

  const handlePeriodChange = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets();
    const p = presets[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
    }
  };

  // Accounting node expanded states
  const [expandedNodes, setExpandedNodes] = useState({
    incomes: true,
    saleAccounts: true,
    otherIncomesDirect: true,
    otherIncomesIndirect: true,
    expenses: true,
    cogs: true,
    purchaseAccounts: true,
    directExpenses: true,
    indirectExpenses: true,
    costOfFinancing: true,
    otherExpenses: true,
  });

  // Column Resizing for P&L Statement
  const { colWidths, handleResizeStart } = useTableResize(
    {
      particulars: 600,
      amount: 180,
    },
    'pnl_report_table'
  );

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const toggleNode = (nodeKey) => {
    setExpandedNodes((prev) => ({
      ...prev,
      [nodeKey]: !prev[nodeKey],
    }));
  };

  // Determine if accounts are mostly collapsed (accounting view)
  const isAccountsCollapsed = useMemo(() => {
    const innerKeys = [
      'saleAccounts',
      'otherIncomesDirect',
      'otherIncomesIndirect',
      'purchaseAccounts',
      'directExpenses',
      'costOfFinancing',
      'otherExpenses',
    ];
    return innerKeys.every((key) => !expandedNodes[key]);
  }, [expandedNodes]);

  const toggleAllAccounts = () => {
    const willExpand = isAccountsCollapsed;
    setExpandedNodes({
      incomes: true,
      expenses: true,
      cogs: true,
      indirectExpenses: true,
      saleAccounts: willExpand,
      otherIncomesDirect: willExpand,
      otherIncomesIndirect: willExpand,
      purchaseAccounts: willExpand,
      directExpenses: willExpand,
      costOfFinancing: willExpand,
      otherExpenses: willExpand,
    });
  };

  const [storageTick, setStorageTick] = useState(0);
  const [backendReport, setBackendReport] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  // Sync with live in-memory changes across sales, purchases, and expenses
  useEffect(() => {
    const handleUpdate = () => setStorageTick((t) => t + 1);
    window.addEventListener(salesStorage.EVENT_NAME, handleUpdate);
    return () => window.removeEventListener(salesStorage.EVENT_NAME, handleUpdate);
  }, []);

  // Fetch real data from database backend
  useEffect(() => {
    let active = true;
    const fetchBackendPnl = async () => {
      try {
        setIsLoading(true);
        setBackendReport(null);
        const fromStr = formatDateInput(fromDate);
        const toStr = formatDateInput(toDate);
        if (api.reports?.getProfitLoss) {
          const res = await api.reports.getProfitLoss({ fromDate: fromStr, toDate: toStr });
          if (active && res) {
            setBackendReport(res);
          }
        }
      } catch (e) {
        // Fall back gracefully to live local data
      } finally {
        if (active) setIsLoading(false);
      }
    };
    fetchBackendPnl();
    return () => { active = false; };
  }, [fromDate, toDate, storageTick]);

  // Real financial metrics computed from database / storage within date range
  const financialMetrics = useMemo(() => {
    // 1. Sale Invoices within date range
    const allInvoices = salesStorage.getSaleInvoices ? salesStorage.getSaleInvoices() : [];
    const dateFilteredInvoices = allInvoices.filter((inv) =>
      isDateInRange(inv.date || inv.invoiceDate || inv.createdAt, fromDate, toDate)
    );

    let totalSale = 0;
    let taxPayable = 0;
    dateFilteredInvoices.forEach((inv) => {
      const tot = Number(inv.total ?? inv.grandTotal ?? 0);
      const tax = Number(inv.totalTax ?? inv.tax ?? ((Number(inv.cgst) || 0) + (Number(inv.sgst) || 0) + (Number(inv.igst) || 0)));
      totalSale += tot;
      taxPayable += tax;
    });

    // 2. Sale Returns / Credit Notes within date range
    const allReturns = salesStorage.getSaleReturns ? salesStorage.getSaleReturns() : [];
    const dateFilteredReturns = allReturns.filter((r) =>
      isDateInRange(r.date || r.createdAt, fromDate, toDate)
    );
    let totalSaleReturn = dateFilteredReturns.reduce((sum, r) => sum + Number(r.total ?? 0), 0);

    // 3. Purchase Bills within date range
    const allBills = salesStorage.getPurchaseBills ? salesStorage.getPurchaseBills() : [];
    const dateFilteredBills = allBills.filter((b) =>
      isDateInRange(b.date || b.billDate || b.createdAt, fromDate, toDate)
    );

    let totalPurchase = 0;
    let taxReceivable = 0;
    dateFilteredBills.forEach((b) => {
      const tot = Number(b.total ?? b.grandTotal ?? 0);
      const tax = Number(b.totalTax ?? b.tax ?? ((Number(b.cgst) || 0) + (Number(b.sgst) || 0) + (Number(b.igst) || 0)));
      totalPurchase += tot;
      taxReceivable += tax;
    });

    // 4. Purchase Returns / Debit Notes within date range
    const allPurchaseReturns = salesStorage.getPurchaseReturns ? salesStorage.getPurchaseReturns() : [];
    const dateFilteredPurchaseReturns = allPurchaseReturns.filter((pr) =>
      isDateInRange(pr.date || pr.createdAt, fromDate, toDate)
    );
    let totalPurchaseReturn = dateFilteredPurchaseReturns.reduce((sum, pr) => sum + Number(pr.total ?? 0), 0);

    // 5. Stock Valuation from Products
    const products = itemsStorage.getProducts ? itemsStorage.getProducts() : [];
    let openingStock = 0;
    let closingStock = 0;
    products.forEach((p) => {
      if (p.type !== 'Service') {
        const rate = Number(p.purchasePrice || p.pricePerUnit || p.rate || 0);
        const opQty = Number(p.openingStock || 0);
        const curQty = Number(p.stock ?? p.currentStock ?? p.qty ?? 0);
        openingStock += Number(p.openingStockValue || (opQty * rate) || 0);
        closingStock += Number(p.stockValue || (curQty * rate) || 0);
      }
    });

    // 6. Expenses within date range grouped by category
    const allExpenses = salesStorage.getExpenses ? salesStorage.getExpenses() : [];
    const dateFilteredExpenses = allExpenses.filter((e) =>
      isDateInRange(e.date || e.billDate || e.createdAt, fromDate, toDate)
    );

    let directExpenses = 0;
    let indirectExpenses = 0;
    let costOfFinancing = 0;
    const categoryTotals = {};

    dateFilteredExpenses.forEach((e) => {
      const amt = Number(e.amount ?? e.total ?? 0);
      const cat = (e.categoryName || e.category || 'Other Expenses').trim();
      categoryTotals[cat] = (categoryTotals[cat] || 0) + amt;

      const lower = cat.toLowerCase();
      if (
        lower.includes('freight') ||
        lower.includes('transport') ||
        lower.includes('packing') ||
        lower.includes('direct') ||
        lower.includes('manufacturing') ||
        lower.includes('wages')
      ) {
        directExpenses += amt;
      } else if (
        lower.includes('bank') ||
        lower.includes('interest') ||
        lower.includes('loan') ||
        lower.includes('financing')
      ) {
        costOfFinancing += amt;
        indirectExpenses += amt;
      } else {
        indirectExpenses += amt;
      }
    });

    const totalExpense = directExpenses + indirectExpenses;

    // Incorporate backend reports if returned
    if (backendReport) {
      if (backendReport.totalSales !== undefined) totalSale = Math.max(totalSale, Number(backendReport.totalSales));
      if (backendReport.totalPurchases !== undefined) totalPurchase = Math.max(totalPurchase, Number(backendReport.totalPurchases));
      if (backendReport.totalSaleReturns !== undefined) totalSaleReturn = Math.max(totalSaleReturn, Number(backendReport.totalSaleReturns));
      if (backendReport.totalPurchaseReturns !== undefined) totalPurchaseReturn = Math.max(totalPurchaseReturn, Number(backendReport.totalPurchaseReturns));
      // The direct / indirect split stays as worked out above: taking each side's larger figure would count an expense twice.
      if (backendReport.totalExpenses !== undefined) {
        if (Number(backendReport.totalExpenses) > (directExpenses + indirectExpenses)) {
          indirectExpenses = Number(backendReport.totalExpenses) - directExpenses;
        }
      }
      if (Object.keys(categoryTotals).length === 0 && backendReport.expenseCategories && typeof backendReport.expenseCategories === 'object') {
        Object.entries(backendReport.expenseCategories).forEach(([cat, val]) => {
          const amt = Number(val || 0);
          categoryTotals[cat] = Math.max(categoryTotals[cat] || 0, amt);
        });
      }
      if (backendReport.taxPayable !== undefined && Number(backendReport.taxPayable) > 0) {
        taxPayable = Math.max(taxPayable, Number(backendReport.taxPayable)); // the list's figure also has cess
      }
      if (backendReport.taxReceivable !== undefined && Number(backendReport.taxReceivable) > 0) {
        taxReceivable = Math.max(taxReceivable, Number(backendReport.taxReceivable));
      }
      if (backendReport.openingStock !== undefined && Number(backendReport.openingStock) > 0) {
        openingStock = Number(backendReport.openingStock);
      }
      if (backendReport.closingStock !== undefined && Number(backendReport.closingStock) > 0) {
        closingStock = Number(backendReport.closingStock);
      }
    }

    const netSales = totalSale - totalSaleReturn;
    const netPurchases = totalPurchase - totalPurchaseReturn;
    const stockAdjustment = closingStock - openingStock;
    const computedGrossProfit = netSales - netPurchases - directExpenses + (stockAdjustment !== 0 ? stockAdjustment : 0);
    const grossProfit = (backendReport?.grossProfit !== undefined && totalSale === 0 && totalPurchase === 0)
      ? Number(backendReport.grossProfit)
      : computedGrossProfit;
    const computedNetProfit = grossProfit - indirectExpenses;
    const netProfit = (backendReport?.netProfit !== undefined && totalSale === 0 && totalPurchase === 0)
      ? Number(backendReport.netProfit)
      : computedNetProfit;

    return {
      totalSale,
      totalSaleReturn,
      totalPurchase,
      totalPurchaseReturn,
      netSales,
      netPurchases,
      openingStock,
      closingStock,
      taxPayable,
      taxReceivable,
      directExpenses,
      indirectExpenses,
      costOfFinancing,
      totalExpense,
      categoryTotals,
      grossProfit,
      netProfit,
    };
  }, [fromDate, toDate, storageTick, backendReport]);

  // Base Data Model for taxzilla View
  const taxzillaData = useMemo(() => {
    const {
      totalSale,
      totalSaleReturn,
      totalPurchase,
      totalPurchaseReturn,
      openingStock,
      closingStock,
      taxPayable,
      taxReceivable,
      directExpenses,
      indirectExpenses,
      costOfFinancing,
      categoryTotals,
      grossProfit,
      netProfit,
    } = financialMetrics;

    const indirectEntries = Object.entries(categoryTotals).filter(([cat]) => {
      const lower = cat.toLowerCase();
      return (
        !lower.includes('freight') &&
        !lower.includes('transport') &&
        !lower.includes('packing') &&
        !lower.includes('direct') &&
        !lower.includes('manufacturing') &&
        !lower.includes('wages')
      );
    });

    const indirectChildren = indirectEntries.length > 0
      ? indirectEntries.map(([cat, amt], idx) => ({
        id: `exp-${idx}-${cat}`,
        label: cat,
        amount: amt,
        isNegative: true,
      }))
      : [
        { id: 'other-expense', label: 'Other Operating Expenses', amount: Math.max(0, indirectExpenses - costOfFinancing), isNegative: true },
      ];

    return [
      { id: 'sale', label: 'Sale (+)', amount: totalSale, isPositive: true, type: 'item' },
      { id: 'credit-note', label: 'Credit Note (-)', amount: totalSaleReturn, isNegative: true, type: 'item' },
      { id: 'sale-fa', label: 'Sale FA (+)', amount: 0.0, isPositive: true, type: 'item' },
      { id: 'purchase', label: 'Purchase (-)', amount: totalPurchase, isNegative: true, type: 'item' },
      { id: 'debit-note', label: 'Debit Note (+)', amount: totalPurchaseReturn, isPositive: true, type: 'item' },
      { id: 'purchase-fa', label: 'Purchase FA (-)', amount: 0.0, isNegative: true, type: 'item' },
      {
        id: 'direct-expenses',
        label: 'Direct Expenses(-)',
        type: 'header',
        children: [
          { id: 'other-direct', label: 'Direct Production & Freight Costs (-)', amount: directExpenses, isNegative: true },
          { id: 'payment-in-discount', label: 'Payment-In Discount (-)', amount: 0.0, isNegative: true },
        ],
      },
      {
        id: 'tax-payable',
        label: 'Tax Payable (-)',
        type: 'header',
        children: [
          { id: 'gst-payable', label: 'GST Output Tax Payable (-)', amount: taxPayable, isNegative: true },
          { id: 'tcs-payable', label: 'TCS Payable (-)', amount: 0.0, isNegative: true },
          { id: 'tds-payable', label: 'TDS Payable (-)', amount: 0.0, isNegative: true },
        ],
      },
      {
        id: 'tax-receivable',
        label: 'Tax Receivable (+)',
        type: 'header',
        children: [
          { id: 'gst-receivable', label: 'GST Input Tax Credit (+)', amount: taxReceivable, isPositive: true },
          { id: 'tcs-receivable', label: 'TCS Receivable (+)', amount: 0.0, isPositive: true },
          { id: 'tds-receivable', label: 'TDS Receivable (+)', amount: 0.0, isPositive: true },
        ],
      },
      { id: 'opening-stock', label: 'Opening Stock (-)', amount: openingStock, isNegative: true, type: 'item' },
      { id: 'closing-stock', label: 'Closing Stock (+)', amount: closingStock, isPositive: true, type: 'item' },
      { id: 'opening-stock-fa', label: 'Opening Stock FA (-)', amount: 0.0, isNegative: true, type: 'item' },
      { id: 'closing-stock-fa', label: 'Closing Stock FA (+)', amount: 0.0, isPositive: true, type: 'item' },
      {
        id: 'gross-profit',
        label: grossProfit >= 0 ? 'Gross Profit' : 'Gross Loss',
        amount: grossProfit,
        isPositive: grossProfit >= 0,
        isNegative: grossProfit < 0,
        isTotalRow: true,
        type: 'total',
      },
      { id: 'other-income', label: 'Other Income (+)', amount: 0.0, isPositive: true, type: 'item' },
      {
        id: 'indirect-expenses',
        label: 'Indirect Expenses(-)',
        type: 'header',
        children: [
          ...indirectChildren,
          { id: 'loan-interest', label: 'Bank Charges & Loan Interest', amount: costOfFinancing, isNegative: true },
        ],
      },
      {
        id: 'net-profit',
        label: netProfit >= 0 ? 'Net Profit' : 'Net Loss',
        amount: netProfit,
        isPositive: netProfit >= 0,
        isNegative: netProfit < 0,
        isTotalRow: true,
        type: 'total',
      },
    ];
  }, [financialMetrics]);

  // Accounting Hierarchical Model
  const accountingData = useMemo(() => {
    const {
      totalSale,
      totalSaleReturn,
      totalPurchase,
      totalPurchaseReturn,
      openingStock,
      closingStock,
      directExpenses,
      indirectExpenses,
      costOfFinancing,
      categoryTotals,
      netProfit,
    } = financialMetrics;

    const netSales = totalSale - totalSaleReturn;
    const netPurchases = totalPurchase - totalPurchaseReturn;

    const realExpenseItems = Object.entries(categoryTotals)
      .filter(([cat]) => {
        const lower = cat.toLowerCase();
        return (
          !lower.includes('freight') &&
          !lower.includes('transport') &&
          !lower.includes('packing') &&
          !lower.includes('direct') &&
          !lower.includes('manufacturing') &&
          !lower.includes('wages') &&
          !lower.includes('bank') &&
          !lower.includes('interest') &&
          !lower.includes('loan')
        );
      })
      .map(([cat, amt]) => ({
        name: cat,
        amount: -amt,
        isNegative: true,
      }));

    const otherExpensesList = realExpenseItems.length > 0
      ? realExpenseItems
      : [
        { name: 'General Operating Expenses', amount: -Math.max(0, indirectExpenses - costOfFinancing), isNegative: true },
      ];

    return {
      incomes: {
        title: 'Incomes',
        total: totalSale,
        groups: [
          {
            key: 'saleAccounts',
            title: 'Sale Accounts',
            total: netSales,
            isPositive: netSales >= 0,
            items: [
              { name: 'Sale (Revenue) Account', amount: totalSale, isPositive: true },
              ...(totalSaleReturn > 0 ? [{ name: 'Sale Returns (Credit Notes)', amount: -totalSaleReturn, isNegative: true }] : []),
              { name: 'Additional Charges on Sale', amount: 0.0, isPositive: true },
            ],
          },
          {
            key: 'otherIncomesDirect',
            title: 'Other Incomes (Direct)',
            total: 0.0,
            isPositive: true,
            items: [
              { name: 'Payment-out Discount', amount: 0.0, isPositive: true },
              { name: 'Other Direct Incomes', amount: 0.0, isPositive: true },
            ],
          },
          {
            key: 'otherIncomesIndirect',
            title: 'Other Incomes (Indirect)',
            total: 0.0,
            isPositive: true,
            items: [
              { name: 'Profit on Sale of Assets', amount: 0.0, isPositive: true },
              { name: 'Appreciation on Assets', amount: 0.0, isPositive: true },
            ],
          },
        ],
      },
      expenses: {
        title: 'Expenses',
        total: -(netPurchases + directExpenses + indirectExpenses),
        groups: [
          {
            key: 'cogs',
            title: 'Cost of Goods Sold',
            total: -(netPurchases + openingStock - closingStock),
            isNegative: true,
            subGroups: [
              {
                key: 'purchaseAccounts',
                title: 'Purchase Accounts',
                total: -netPurchases,
                isNegative: true,
                items: [
                  { name: 'Purchase', amount: -totalPurchase, isNegative: true },
                  ...(totalPurchaseReturn > 0 ? [{ name: 'Purchase Returns (Debit Notes)', amount: totalPurchaseReturn, isPositive: true }] : []),
                  { name: 'Additional Charges on Purchase', amount: 0.0, isNegative: true },
                ],
              },
            ],
            standaloneItems: [
              { name: 'Opening Stock', amount: -openingStock, isNegative: true },
              { name: 'Closing Stock', amount: closingStock, isPositive: true },
            ],
          },
          {
            key: 'directExpenses',
            title: 'Direct Expenses',
            total: -directExpenses,
            isNegative: true,
            items: [
              { name: 'Freight & Transportation', amount: -directExpenses, isNegative: true },
              { name: 'Payment-in Discount', amount: 0.0, isNegative: true },
              { name: 'Manufacturing Expense', amount: 0.0, isNegative: true },
            ],
          },
          {
            key: 'indirectExpenses',
            title: 'Indirect Expenses',
            total: -indirectExpenses,
            isNegative: true,
            subGroups: [
              {
                key: 'costOfFinancing',
                title: 'Cost of Financing',
                total: -costOfFinancing,
                isNegative: true,
                items: [
                  { name: 'Bank Charges & Loan Interest', amount: -costOfFinancing, isNegative: true },
                  { name: 'Processing Fee for Loans', amount: 0.0, isNegative: true },
                ],
              },
              {
                key: 'otherExpenses',
                title: 'Other Expenses',
                total: -Math.max(0, indirectExpenses - costOfFinancing),
                isNegative: true,
                items: otherExpensesList,
              },
            ],
          },
        ],
      },
      netProfit: netProfit,
    };
  }, [financialMetrics]);

  // Format currency with Indian formatting
  const formatAmount = (amt, isNegative = false) => {
    if (amt === undefined || amt === null || isNaN(amt)) return '₹ 0.00';
    if (amt < 0 || isNegative) {
      return `- ₹ ${Math.abs(amt).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    return `₹ ${amt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const handleExportCSV = () => {
    let rows = [];
    if (viewMode === 'taxzilla') {
      rows = [
        ['PROFIT AND LOSS REPORT (taxzilla VIEW)'],
        [`Period: ${fromDate} to ${toDate}`],
        [],
        ['Particulars', 'Amount'],
      ];

      taxzillaData.forEach((row) => {
        if (row.type === 'header') {
          rows.push([row.label, '']);
          (row.children || []).forEach((c) => {
            rows.push([`  ${c.label}`, Number(c.amount || 0).toFixed(2)]);
          });
        } else {
          rows.push([row.label, Number(row.amount || 0).toFixed(2)]);
        }
      });
    } else {
      rows = [
        ['PROFIT AND LOSS REPORT (ACCOUNTING VIEW)'],
        [`Period: ${fromDate} to ${toDate}`],
        [],
        ['Particulars', 'Amount'],
        ['Incomes', ''],
      ];

      accountingData.incomes.groups.forEach((grp) => {
        rows.push([`  ${grp.title}`, Number(grp.total || 0).toFixed(2)]);
        grp.items.forEach((itm) => {
          rows.push([`    ${itm.name}`, Number(itm.amount || 0).toFixed(2)]);
        });
      });

      rows.push(['Expenses', '']);
      const cogs = accountingData.expenses.groups[0];
      rows.push([`  ${cogs.title}`, Number(cogs.total || 0).toFixed(2)]);
      cogs.subGroups[0].items.forEach((itm) => {
        rows.push([`    ${itm.name}`, Number(itm.amount || 0).toFixed(2)]);
      });
      cogs.standaloneItems.forEach((itm) => {
        rows.push([`    ${itm.name}`, Number(itm.amount || 0).toFixed(2)]);
      });

      const direct = accountingData.expenses.groups[1];
      rows.push([`  ${direct.title}`, Number(direct.total || 0).toFixed(2)]);
      direct.items.forEach((itm) => {
        rows.push([`    ${itm.name}`, Number(itm.amount || 0).toFixed(2)]);
      });

      const indirect = accountingData.expenses.groups[2];
      rows.push([`  ${indirect.title}`, Number(indirect.total || 0).toFixed(2)]);
      indirect.subGroups.forEach((sg) => {
        rows.push([`    ${sg.title}`, Number(sg.total || 0).toFixed(2)]);
        sg.items.forEach((itm) => {
          rows.push([`      ${itm.name}`, Number(itm.amount || 0).toFixed(2)]);
        });
      });

      rows.push([
        financialMetrics.netProfit >= 0 ? 'Net Profit (Incomes - Expenses)' : 'Net Loss (Expenses - Incomes)',
        Number(accountingData.netProfit || 0).toFixed(2),
      ]);
    }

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
      `Profit_and_Loss_Report_${viewMode}_${fromDate.replace(/\//g, '-')}_to_${toDate.replace(/\//g, '-')}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Profit & Loss Report to Excel/CSV!');
  };

  const handlePrint = () => {
    printPageReport();
  };

  return (
    <div className="flex-1 flex flex-col bg-white overflow-y-auto font-sans text-slate-800">
      {/* Print-specific style */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #printable-report-area, #printable-report-area * {
            visibility: visible;
          }
          #printable-report-area {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl flex items-center gap-2 animate-in fade-in duration-150">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* TOP FILTERS BAR */}
      <div className="no-print relative z-30">
        <ReportTopBarFilters
          period={period}
          onPeriodChange={handlePeriodChange}
          fromDate={fromDate}
          onFromDateChange={setFromDate}
          toDate={toDate}
          onToDateChange={setToDate}
          onRefresh={() => {
            setBackendReport(null);
            setStorageTick((t) => t + 1);
            showToast('Refreshed Profit & Loss data');
          }}
          isLoading={isLoading}
          onExportExcel={handleExportCSV}
          excelTitle="Download Excel Report"
          onPrint={handlePrint}
          printTitle="Print Report"
          extraActions={<span className="sr-only">Download Excel Report</span>}
        />

        {/* SUBTITLE FILTERS BAR */}
        <ReportSubtitleFilters
          title="PROFIT AND LOSS REPORT"
          subtitle={`Statement for period ${fromDate} to ${toDate}`}
          titleBadge={viewMode === 'taxzilla' ? 'Taxzilla View' : 'Accounting View'}
          titleAction={
            viewMode === 'Accounting' ? (
              <button
                type="button"
                onClick={toggleAllAccounts}
                className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-semibold cursor-pointer select-none transition"
              >
                {isAccountsCollapsed ? (
                  <>
                    <ChevronDown className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Expand all</span>
                  </>
                ) : (
                  <>
                    <ChevronUp className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Collapse all</span>
                  </>
                )}
              </button>
            ) : null
          }
          customFilters={[
            {
              type: 'select',
              label: 'View:',
              value: viewMode,
              onChange: (v) => setViewMode(v),
              options: [
                { value: 'taxzilla', label: 'taxzilla' },
                { value: 'Accounting', label: 'Accounting' },
              ],
            },
          ]}
          showingEntries={2}
          totalEntries={2}
          onResetFilters={() => {
            setPeriod('This Month');
            const presets = getLiveDatePresets();
            if (presets['This Month']) {
              setFromDate(presets['This Month'].startDisplay);
              setToDate(presets['This Month'].endDisplay);
            }
            setViewMode('taxzilla');
          }}
        />
      </div>

      {/* Financial Overview KPI Cards */}
      <div data-report-summary className="no-print px-6 py-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Net Sales (Revenue)</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-slate-800">
              {formatAmount(financialMetrics.netSales)}
            </span>
            <span className="text-[10px] text-slate-400">
              Gross: {formatAmount(financialMetrics.totalSale)}
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Net Purchases (Cost)</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-slate-800">
              {formatAmount(financialMetrics.netPurchases)}
            </span>
            <span className="text-[10px] text-slate-400">
              Gross: {formatAmount(financialMetrics.totalPurchase)}
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Expenses</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-[#e62e2d]">
              {formatAmount(financialMetrics.totalExpense)}
            </span>
            <span className="text-[10px] text-slate-400">
              Direct: {formatAmount(financialMetrics.directExpenses)}
            </span>
          </div>
        </div>

        <div className={`border rounded-lg p-3 flex flex-col justify-between transition-colors ${financialMetrics.netProfit >= 0
            ? 'bg-emerald-50/50 border-emerald-200 text-emerald-900'
            : 'bg-rose-50/50 border-rose-200 text-rose-900'
          }`}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider">
              {financialMetrics.netProfit >= 0 ? 'Net Profit' : 'Net Loss'}
            </span>
            <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold ${financialMetrics.netProfit >= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
              }`}>
              {financialMetrics.netProfit >= 0 ? (
                <TrendingUp className="w-3 h-3 text-emerald-600" />
              ) : (
                <TrendingDown className="w-3 h-3 text-rose-600" />
              )}
              {financialMetrics.netSales > 0
                ? `${Math.abs((financialMetrics.netProfit / financialMetrics.netSales) * 100).toFixed(1)}% margin`
                : '0.0% margin'}
            </span>
          </div>
          <div className="mt-1">
            <span className={`text-base font-bold font-mono ${financialMetrics.netProfit >= 0 ? 'text-[#0fa958]' : 'text-[#e62e2d]'
              }`}>
              {formatAmount(financialMetrics.netProfit)}
            </span>
          </div>
        </div>
      </div>

      {/* 3. STATEMENT TABLE CONTAINER */}
      <div id="printable-report-area" className="px-6 pb-8 flex-1">
        {/* Printable Header for Print Mode Only */}
        <div className="hidden print:block mb-4 border-b border-slate-300 pb-2">
          <h2 className="text-base font-bold text-slate-900">PROFIT AND LOSS STATEMENT</h2>
          <div className="text-xs text-slate-600">
            Period: {fromDate} To {toDate} | View: {viewMode}
          </div>
        </div>

        <div className="border border-slate-200 rounded overflow-x-auto overflow-y-hidden bg-white">
          <table className="w-full text-left text-xs border-collapse" style={{ minWidth: '780px' }}>
            {/* Table Header */}
            <thead>
              <tr className="bg-[#f1f3f5] border-b border-slate-200 text-slate-600 font-semibold text-xs select-none">
                <th
                  style={{ width: colWidths.particulars ? `${colWidths.particulars}px` : undefined, minWidth: '240px' }}
                  className="py-2.5 px-6 font-semibold relative group"
                >
                  Particulars
                  <ResizeHandle onMouseDown={(e) => handleResizeStart('particulars', e, 240)} />
                </th>
                <th
                  style={{ width: colWidths.amount ? `${colWidths.amount}px` : undefined, minWidth: '120px' }}
                  className="py-2.5 px-6 text-right font-semibold relative group"
                >
                  Amount
                  <ResizeHandle onMouseDown={(e) => handleResizeStart('amount', e, 120)} />
                </th>
              </tr>
            </thead>

            {/* ========================================================= */}
            {/* VIEW MODE 1: taxzilla VIEW                                  */}
            {/* ========================================================= */}
            {viewMode === 'taxzilla' && (
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {taxzillaData.map((row) => {
                  // Section Header Row (e.g. Direct Expenses(-), Tax Payable (-))
                  if (row.type === 'header') {
                    return (
                      <React.Fragment key={row.id}>
                        <tr className="bg-[#f8f9fa] border-y border-slate-100 text-slate-800 font-semibold">
                          <td className="py-2 px-6 font-semibold">{row.label}</td>
                          <td className="py-2 px-6 text-right"></td>
                        </tr>
                        {/* Sub-rows */}
                        {row.children.map((child) => (
                          <tr key={child.id} className="hover:bg-slate-50/60 transition">
                            <td className="py-2 pl-12 pr-6 text-slate-700">{child.label}</td>
                            <td
                              className={`py-2 px-6 text-right font-mono ${child.isNegative ? 'text-[#e62e2d]' : 'text-[#0fa958]'
                                }`}
                            >
                              {formatAmount(child.amount)}
                            </td>
                          </tr>
                        ))}
                      </React.Fragment>
                    );
                  }

                  // Total Highlight Row (Gross Profit & Net Profit)
                  if (row.isTotalRow) {
                    return (
                      <tr
                        key={row.id}
                        className="bg-[#f8f9fa] font-bold border-y border-slate-300 text-slate-900"
                      >
                        <td className="py-2.5 px-6 font-bold">{row.label}</td>
                        <td
                          className={`py-2.5 px-6 text-right font-bold font-mono text-xs ${row.isNegative ? 'text-[#e62e2d]' : 'text-[#0fa958]'
                            }`}
                        >
                          {formatAmount(row.amount)}
                        </td>
                      </tr>
                    );
                  }

                  // Normal item rows
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/60 transition">
                      <td className="py-2 px-6 text-slate-700">{row.label}</td>
                      <td
                        className={`py-2 px-6 text-right font-mono ${row.isNegative ? 'text-[#e62e2d]' : 'text-[#0fa958]'
                          }`}
                      >
                        {formatAmount(row.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            )}

            {/* ========================================================= */}
            {/* VIEW MODE 2: ACCOUNTING TREE VIEW                         */}
            {/* ========================================================= */}
            {viewMode === 'Accounting' && (
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {/* ---------------- 1. INCOMES ROOT ---------------- */}
                <tr className="bg-white font-bold text-slate-900">
                  <td className="py-2 px-4 flex items-center gap-1.5 font-bold">
                    <button
                      type="button"
                      onClick={() => toggleNode('incomes')}
                      className="p-0.5 text-[#1877f2] hover:bg-slate-100 rounded cursor-pointer"
                    >
                      {expandedNodes.incomes ? (
                        <ChevronUp className="w-3.5 h-3.5 stroke-[2.5]" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 stroke-[2.5]" />
                      )}
                    </button>
                    <span>{accountingData.incomes.title}</span>
                  </td>
                  <td className="py-2 px-6 text-right"></td>
                </tr>

                {expandedNodes.incomes && (
                  <>
                    {accountingData.incomes.groups.map((grp) => (
                      <React.Fragment key={grp.key}>
                        {/* Group Header (e.g., Sale Accounts) */}
                        <tr className="hover:bg-slate-50/60 transition text-slate-800">
                          <td className="py-2 pl-8 pr-6 flex items-center gap-1.5 font-medium">
                            <button
                              type="button"
                              onClick={() => toggleNode(grp.key)}
                              className="p-0.5 text-[#1877f2] hover:bg-slate-100 rounded cursor-pointer"
                            >
                              {expandedNodes[grp.key] ? (
                                <ChevronUp className="w-3.5 h-3.5 stroke-[2.5]" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 stroke-[2.5]" />
                              )}
                            </button>
                            <span>{grp.title}</span>
                          </td>
                          <td
                            className={`py-2 px-6 text-right font-mono ${grp.isPositive ? 'text-[#0fa958]' : 'text-[#e62e2d]'
                              }`}
                          >
                            {formatAmount(grp.total)}
                          </td>
                        </tr>

                        {/* Sub-items (when group is expanded) */}
                        {expandedNodes[grp.key] &&
                          grp.items.map((item, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/40 transition text-slate-700">
                              <td className="py-1.5 pl-14 pr-6 flex items-center gap-2">
                                <span className="text-slate-400 text-[10px] leading-none select-none">•</span>
                                <span>{item.name}</span>
                              </td>
                              <td
                                className={`py-1.5 px-6 text-right font-mono ${item.isPositive ? 'text-[#0fa958]' : 'text-[#e62e2d]'
                                  }`}
                              >
                                {formatAmount(item.amount)}
                              </td>
                            </tr>
                          ))}
                      </React.Fragment>
                    ))}
                  </>
                )}

                {/* ---------------- 2. EXPENSES ROOT ---------------- */}
                <tr className="bg-white font-bold text-slate-900 border-t border-slate-200">
                  <td className="py-2 px-4 flex items-center gap-1.5 font-bold">
                    <button
                      type="button"
                      onClick={() => toggleNode('expenses')}
                      className="p-0.5 text-[#1877f2] hover:bg-slate-100 rounded cursor-pointer"
                    >
                      {expandedNodes.expenses ? (
                        <ChevronUp className="w-3.5 h-3.5 stroke-[2.5]" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 stroke-[2.5]" />
                      )}
                    </button>
                    <span>{accountingData.expenses.title}</span>
                  </td>
                  <td className="py-2 px-6 text-right"></td>
                </tr>

                {expandedNodes.expenses && (
                  <>
                    {/* 2A. Cost of Goods Sold */}
                    <tr className="hover:bg-slate-50/60 transition text-slate-800">
                      <td className="py-2 pl-8 pr-6 flex items-center gap-1.5 font-medium">
                        <button
                          type="button"
                          onClick={() => toggleNode('cogs')}
                          className="p-0.5 text-[#1877f2] hover:bg-slate-100 rounded cursor-pointer"
                        >
                          {expandedNodes.cogs ? (
                            <ChevronUp className="w-3.5 h-3.5 stroke-[2.5]" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 stroke-[2.5]" />
                          )}
                        </button>
                        <span>Cost of Goods Sold</span>
                      </td>
                      <td className="py-2 px-6 text-right font-mono text-[#e62e2d]">
                        {formatAmount(accountingData.expenses.groups[0].total, true)}
                      </td>
                    </tr>

                    {expandedNodes.cogs && (
                      <>
                        {/* Purchase Accounts sub-group */}
                        <tr className="hover:bg-slate-50/40 transition text-slate-800">
                          <td className="py-1.5 pl-14 pr-6 flex items-center gap-1.5 font-medium">
                            <button
                              type="button"
                              onClick={() => toggleNode('purchaseAccounts')}
                              className="p-0.5 text-[#1877f2] hover:bg-slate-100 rounded cursor-pointer"
                            >
                              {expandedNodes.purchaseAccounts ? (
                                <ChevronUp className="w-3.5 h-3.5 stroke-[2.5]" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 stroke-[2.5]" />
                              )}
                            </button>
                            <span>Purchase Accounts</span>
                          </td>
                          <td className="py-1.5 px-6 text-right font-mono text-[#e62e2d]">
                            {formatAmount(
                              accountingData.expenses.groups[0].subGroups[0].total,
                              true
                            )}
                          </td>
                        </tr>

                        {expandedNodes.purchaseAccounts &&
                          accountingData.expenses.groups[0].subGroups[0].items.map((item, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/30 transition text-slate-700">
                              <td className="py-1.5 pl-20 pr-6 flex items-center gap-2">
                                <span className="text-slate-400 text-[10px] leading-none select-none">•</span>
                                <span>{item.name}</span>
                              </td>
                              <td className="py-1.5 px-6 text-right font-mono text-[#e62e2d]">
                                {formatAmount(item.amount, item.isNegative)}
                              </td>
                            </tr>
                          ))}

                        {/* Opening & Closing Stock under COGS */}
                        {accountingData.expenses.groups[0].standaloneItems.map((item, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/30 transition text-slate-700">
                            <td className="py-1.5 pl-14 pr-6 flex items-center gap-2">
                              <span className="text-slate-400 text-[10px] leading-none select-none">•</span>
                              <span>{item.name}</span>
                            </td>
                            <td
                              className={`py-1.5 px-6 text-right font-mono ${item.isPositive ? 'text-[#0fa958]' : 'text-[#e62e2d]'
                                }`}
                            >
                              {formatAmount(item.amount)}
                            </td>
                          </tr>
                        ))}
                      </>
                    )}

                    {/* 2B. Direct Expenses */}
                    <tr className="hover:bg-slate-50/60 transition text-slate-800">
                      <td className="py-2 pl-8 pr-6 flex items-center gap-1.5 font-medium">
                        <button
                          type="button"
                          onClick={() => toggleNode('directExpenses')}
                          className="p-0.5 text-[#1877f2] hover:bg-slate-100 rounded cursor-pointer"
                        >
                          {expandedNodes.directExpenses ? (
                            <ChevronUp className="w-3.5 h-3.5 stroke-[2.5]" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 stroke-[2.5]" />
                          )}
                        </button>
                        <span>Direct Expenses</span>
                      </td>
                      <td className="py-2 px-6 text-right font-mono text-[#e62e2d]">
                        {formatAmount(accountingData.expenses.groups[1].total)}
                      </td>
                    </tr>

                    {expandedNodes.directExpenses &&
                      accountingData.expenses.groups[1].items.map((item, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/30 transition text-slate-700">
                          <td className="py-1.5 pl-14 pr-6 flex items-center gap-2">
                            <span className="text-slate-400 text-[10px] leading-none select-none">•</span>
                            <span>{item.name}</span>
                          </td>
                          <td className="py-1.5 px-6 text-right font-mono text-[#e62e2d]">
                            {formatAmount(item.amount)}
                          </td>
                        </tr>
                      ))}

                    {/* 2C. Indirect Expenses */}
                    <tr className="hover:bg-slate-50/60 transition text-slate-800">
                      <td className="py-2 pl-8 pr-6 flex items-center gap-1.5 font-medium">
                        <button
                          type="button"
                          onClick={() => toggleNode('indirectExpenses')}
                          className="p-0.5 text-[#1877f2] hover:bg-slate-100 rounded cursor-pointer"
                        >
                          {expandedNodes.indirectExpenses ? (
                            <ChevronUp className="w-3.5 h-3.5 stroke-[2.5]" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 stroke-[2.5]" />
                          )}
                        </button>
                        <span>Indirect Expenses</span>
                      </td>
                      <td className="py-2 px-6 text-right font-mono text-[#e62e2d]">
                        {formatAmount(accountingData.expenses.groups[2].total)}
                      </td>
                    </tr>

                    {expandedNodes.indirectExpenses && (
                      <>
                        {/* Cost of Financing */}
                        <tr className="hover:bg-slate-50/40 transition text-slate-800">
                          <td className="py-1.5 pl-14 pr-6 flex items-center gap-1.5 font-medium">
                            <button
                              type="button"
                              onClick={() => toggleNode('costOfFinancing')}
                              className="p-0.5 text-[#1877f2] hover:bg-slate-100 rounded cursor-pointer"
                            >
                              {expandedNodes.costOfFinancing ? (
                                <ChevronUp className="w-3.5 h-3.5 stroke-[2.5]" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 stroke-[2.5]" />
                              )}
                            </button>
                            <span>Cost of Financing</span>
                          </td>
                          <td className="py-1.5 px-6 text-right font-mono text-[#e62e2d]">
                            {formatAmount(
                              accountingData.expenses.groups[2].subGroups[0].total,
                              true
                            )}
                          </td>
                        </tr>

                        {expandedNodes.costOfFinancing &&
                          accountingData.expenses.groups[2].subGroups[0].items.map((item, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/30 transition text-slate-700">
                              <td className="py-1.5 pl-20 pr-6 flex items-center gap-2">
                                <span className="text-slate-400 text-[10px] leading-none select-none">•</span>
                                <span>{item.name}</span>
                              </td>
                              <td className="py-1.5 px-6 text-right font-mono text-[#e62e2d]">
                                {formatAmount(item.amount)}
                              </td>
                            </tr>
                          ))}

                        {/* Other Expenses */}
                        <tr className="hover:bg-slate-50/40 transition text-slate-800">
                          <td className="py-1.5 pl-14 pr-6 flex items-center gap-1.5 font-medium">
                            <button
                              type="button"
                              onClick={() => toggleNode('otherExpenses')}
                              className="p-0.5 text-[#1877f2] hover:bg-slate-100 rounded cursor-pointer"
                            >
                              {expandedNodes.otherExpenses ? (
                                <ChevronUp className="w-3.5 h-3.5 stroke-[2.5]" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 stroke-[2.5]" />
                              )}
                            </button>
                            <span>Other Expenses</span>
                          </td>
                          <td className="py-1.5 px-6 text-right font-mono text-[#e62e2d]">
                            {formatAmount(
                              accountingData.expenses.groups[2].subGroups[1].total,
                              true
                            )}
                          </td>
                        </tr>

                        {expandedNodes.otherExpenses &&
                          accountingData.expenses.groups[2].subGroups[1].items.map((item, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/30 transition text-slate-700">
                              <td className="py-1.5 pl-20 pr-6 flex items-center gap-2">
                                <span className="text-slate-400 text-[10px] leading-none select-none">•</span>
                                <span>{item.name}</span>
                              </td>
                              <td className="py-1.5 px-6 text-right font-mono text-[#e62e2d]">
                                {formatAmount(item.amount)}
                              </td>
                            </tr>
                          ))}
                      </>
                    )}
                  </>
                )}

                {/* ---------------- BOTTOM NET PROFIT ROW ---------------- */}
                <tr className="bg-white font-bold border-t border-slate-300 text-slate-900">
                  <td className="py-3 px-6 font-bold text-xs">
                    {accountingData.netProfit >= 0
                      ? 'Net Profit (Incomes - Expenses)'
                      : 'Net Loss (Expenses - Incomes)'}
                  </td>
                  <td
                    className={`py-3 px-6 text-right font-bold font-mono text-xs ${accountingData.netProfit >= 0 ? 'text-[#0fa958]' : 'text-[#e62e2d]'
                      }`}
                  >
                    {formatAmount(accountingData.netProfit)}
                  </td>
                </tr>
              </tbody>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
