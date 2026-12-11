import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import React, { useState } from 'react';
import { exportFyTableExcel, exportFyTablePdf, formatMoney } from './fyUiHelpers';

const REPORT_TABS = [
  { id: 'trialBalance', label: 'Trial Balance' },
  { id: 'profitAndLoss', label: 'Profit & Loss' },
  { id: 'balanceSheet', label: 'Balance Sheet' },
  { id: 'cashFlow', label: 'Cash Flow' },
  { id: 'stockSummary', label: 'Stock Summary' },
  { id: 'customerOutstanding', label: 'Customer Outstanding' },
  { id: 'supplierOutstanding', label: 'Supplier Outstanding' },
  { id: 'generalLedger', label: 'General Ledger' },
  { id: 'gstSummary', label: 'GST Summary' },
];

export default function ClosingReportsViewer({ reports }) {
  const [activeTab, setActiveTab] = useState('trialBalance');
  const [exporting, setExporting] = useState(false);

  if (!reports) {
    return (
      <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg bg-slate-50/50">
        Generate Closing Reports to inspect Trial Balance, P&L, Balance Sheet, Cash Flow, Stock, Outstanding Receivables/Payables, General Ledger, and GST Summary.
      </div>
    );
  }

  const periodLabel = `${reports.fromDate} to ${reports.toDate}`;

  const getExportSpec = () => {
    switch (activeTab) {
      case 'trialBalance': {
        const rows = (reports.trialBalance?.accounts || []).map((a) => ({
          code: a.accountCode || '—',
          name: a.accountName,
          type: a.accountType,
          debit: Number(a.debit || 0),
          credit: Number(a.credit || 0),
          balance: Number(a.balance || 0),
        }));
        return {
          title: `Trial Balance (${reports.label})`,
          columns: [
            { key: 'code', label: 'Code', type: 'text' },
            { key: 'name', label: 'Account Name', type: 'text' },
            { key: 'type', label: 'Group', type: 'text' },
            { key: 'debit', label: 'Debit', type: 'money' },
            { key: 'credit', label: 'Credit', type: 'money' },
            { key: 'balance', label: 'Net Balance', type: 'money' },
          ],
          rows,
          totals: {
            debit: Number(reports.trialBalance?.totalDebit || 0),
            credit: Number(reports.trialBalance?.totalCredit || 0),
          },
        };
      }
      case 'stockSummary': {
        return {
          title: `Stock Summary (${reports.label})`,
          columns: [
            { key: 'itemName', label: 'Item Name', type: 'text' },
            { key: 'sku', label: 'SKU', type: 'text' },
            { key: 'categoryName', label: 'Category', type: 'text' },
            { key: 'closingQuantity', label: 'Closing Qty', type: 'number' },
            { key: 'unitCost', label: 'Avg Cost', type: 'money' },
            { key: 'totalValue', label: 'Valuation', type: 'money' },
          ],
          rows: reports.stockSummary || [],
          totals: { totalValue: Number(reports.totalStockValuation || 0) },
        };
      }
      case 'customerOutstanding':
      case 'supplierOutstanding': {
        const list = activeTab === 'customerOutstanding' ? reports.customerOutstanding : reports.supplierOutstanding;
        const total = activeTab === 'customerOutstanding' ? reports.totalCustomerOutstanding : reports.totalSupplierOutstanding;
        return {
          title: `${activeTab === 'customerOutstanding' ? 'Customer' : 'Supplier'} Outstanding (${reports.label})`,
          columns: [
            { key: 'partyName', label: 'Party Name', type: 'text' },
            { key: 'gstin', label: 'GSTIN', type: 'text' },
            { key: 'totalBilled', label: 'Total Billed', type: 'money' },
            { key: 'totalSettled', label: 'Settled', type: 'money' },
            { key: 'openDocumentCount', label: 'Open Docs', type: 'number' },
            { key: 'closingBalance', label: 'Outstanding', type: 'money' },
          ],
          rows: list || [],
          totals: { closingBalance: Number(total || 0) },
        };
      }
      case 'generalLedger': {
        return {
          title: `General Ledger (${reports.label})`,
          columns: [
            { key: 'accountCode', label: 'Code', type: 'text' },
            { key: 'accountName', label: 'Account', type: 'text' },
            { key: 'accountType', label: 'Type', type: 'text' },
            { key: 'openingBalance', label: 'Opening', type: 'money' },
            { key: 'periodDebit', label: 'Period Debit', type: 'money' },
            { key: 'periodCredit', label: 'Period Credit', type: 'money' },
            { key: 'closingBalance', label: 'Closing', type: 'money' },
          ],
          rows: reports.generalLedger || [],
        };
      }
      case 'gstSummary': {
        return {
          title: `GST Summary (${reports.label})`,
          columns: [
            { key: 'taxRate', label: 'Tax Rate %', type: 'number' },
            { key: 'taxableValue', label: 'Taxable Value', type: 'money' },
            { key: 'cgst', label: 'CGST', type: 'money' },
            { key: 'sgst', label: 'SGST', type: 'money' },
            { key: 'igst', label: 'IGST', type: 'money' },
            { key: 'totalTax', label: 'Total Tax', type: 'money' },
          ],
          rows: reports.gstSummary?.slabBreakdown || [],
        };
      }
      case 'profitAndLoss': {
        const pl = reports.profitAndLoss || {};
        return {
          title: `Profit & Loss (${reports.label})`,
          columns: [
            { key: 'item', label: 'Particulars', type: 'text' },
            { key: 'amount', label: 'Amount', type: 'money' },
          ],
          rows: [
            { item: 'Total Sales Revenue (Net)', amount: Number(pl.totalSales || 0) },
            { item: 'Less: Sales Returns / Credit Notes', amount: Number(pl.totalSaleReturns || 0) },
            { item: 'Total Purchases', amount: Number(pl.totalPurchases || 0) },
            { item: 'Less: Purchase Returns / Debit Notes', amount: Number(pl.totalPurchaseReturns || 0) },
            { item: 'Cost of Goods Sold (COGS)', amount: Number(pl.costOfGoodsSold || 0) },
            { item: 'Gross Profit', amount: Number(pl.grossProfit || 0) },
            { item: 'Direct Expenses', amount: Number(pl.directExpenses || 0) },
            { item: 'Indirect Expenses', amount: Number(pl.indirectExpenses || 0) },
            { item: 'Other Income', amount: Number(pl.otherIncome || 0) },
            { item: 'Net Profit / (Loss)', amount: Number(pl.netProfit || 0) },
          ],
        };
      }
      case 'cashFlow': {
        const cf = reports.cashFlow || {};
        return {
          title: `Cash Flow Statement (${reports.label})`,
          columns: [
            { key: 'item', label: 'Cash Flow Item', type: 'text' },
            { key: 'amount', label: 'Amount', type: 'money' },
          ],
          rows: [
            { item: 'Opening Cash & Bank', amount: Number(cf.openingCashAndBank || 0) },
            { item: 'Cash Receipts In', amount: Number(cf.cashReceiptsIn || 0) },
            { item: 'Cash Payments Out', amount: Number(cf.cashPaymentsOut || 0) },
            { item: 'Operating Expenses Out', amount: Number(cf.operatingExpensesOut || 0) },
            { item: 'Net Cash Flow', amount: Number(cf.netCashFlow || 0) },
            { item: 'Closing Cash & Bank', amount: Number(cf.closingCashAndBank || 0) },
          ],
        };
      }
      case 'balanceSheet':
      default: {
        const bs = reports.balanceSheet || {};
        const combined = [
          ...(bs.assets || []).map((r) => ({ side: 'ASSET', name: r.accountName, amount: Number(r.amount || 0) })),
          ...(bs.liabilities || []).map((r) => ({ side: 'LIABILITY', name: r.accountName, amount: Number(r.amount || 0) })),
          ...(bs.equity || []).map((r) => ({ side: 'EQUITY', name: r.accountName, amount: Number(r.amount || 0) })),
          { side: 'EQUITY', name: 'Current Period Net Profit / (Loss)', amount: Number(bs.netProfit || 0) },
        ];
        return {
          title: `Balance Sheet (${reports.label})`,
          columns: [
            { key: 'side', label: 'Category', type: 'text' },
            { key: 'name', label: 'Account', type: 'text' },
            { key: 'amount', label: 'Closing Amount', type: 'money' },
          ],
          rows: combined,
        };
      }
    }
  };

  const handleExport = async (format) => {
    setExporting(true);
    try {
      const spec = getExportSpec();
      if (format === 'pdf') {
        await exportFyTablePdf({
          title: spec.title,
          firmName: reports.firmName,
          periodLabel,
          columns: spec.columns,
          rows: spec.rows,
        });
      } else {
        await exportFyTableExcel({
          title: spec.title,
          firmName: reports.firmName,
          periodLabel,
          columns: spec.columns,
          rows: spec.rows,
          totals: spec.totals,
        });
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {REPORT_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeTab === t.id
                  ? 'bg-[#753c8d] text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={exporting}
            onClick={() => handleExport('pdf')}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-rose-600" />
            Export PDF
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => handleExport('excel')}
            className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Report Content */}
      <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
        {activeTab === 'trialBalance' && (
          <div>
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800">Trial Balance as of {reports.toDate}</span>
              <span className={`font-bold ${reports.trialBalance?.balanced ? 'text-emerald-700' : 'text-rose-700'}`}>
                Dr {formatMoney(reports.trialBalance?.totalDebit)} | Cr {formatMoney(reports.trialBalance?.totalCredit)} ({reports.trialBalance?.balanced ? 'Balanced' : 'Difference: ' + formatMoney(reports.trialBalance?.difference)})
              </span>
            </div>
            <div className="overflow-x-auto max-h-80">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <tr>
                    <th className="py-2 px-3">Code</th>
                    <th className="py-2 px-3">Account</th>
                    <th className="py-2 px-3">Group</th>
                    <th className="py-2 px-3 text-right">Debit</th>
                    <th className="py-2 px-3 text-right">Credit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(reports.trialBalance?.accounts || []).map((a) => (
                    <tr key={a.accountKey}>
                      <td className="py-2 px-3 font-mono text-slate-500">{a.accountCode || '—'}</td>
                      <td className="py-2 px-3 font-semibold text-slate-800">{a.accountName}</td>
                      <td className="py-2 px-3 text-slate-500">{a.accountType}</td>
                      <td className="py-2 px-3 text-right font-mono">{formatMoney(a.debit)}</td>
                      <td className="py-2 px-3 text-right font-mono">{formatMoney(a.credit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'profitAndLoss' && (
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {[
              ['Total Sales (Net)', reports.profitAndLoss?.totalSales],
              ['Total Purchases', reports.profitAndLoss?.totalPurchases],
              ['Cost of Goods Sold', reports.profitAndLoss?.costOfGoodsSold],
              ['Gross Profit', reports.profitAndLoss?.grossProfit],
              ['Direct Expenses', reports.profitAndLoss?.directExpenses],
              ['Indirect Expenses', reports.profitAndLoss?.indirectExpenses],
              ['Other Income', reports.profitAndLoss?.otherIncome],
              ['Net Profit / (Loss)', reports.profitAndLoss?.netProfit],
            ].map(([lbl, val]) => (
              <div key={lbl} className="p-3 rounded-lg border border-slate-200 bg-slate-50/70">
                <div className="text-[11px] text-slate-500 font-semibold">{lbl}</div>
                <div className="text-sm font-extrabold text-slate-900 mt-1">{formatMoney(val)}</div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'balanceSheet' && (
          <div className="p-4 space-y-3 text-xs">
            <div className="flex flex-wrap gap-3 justify-between items-center p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div><strong>Total Assets:</strong> {formatMoney(reports.balanceSheet?.totalAssets)}</div>
              <div><strong>Total Liabilities:</strong> {formatMoney(reports.balanceSheet?.totalLiabilities)}</div>
              <div><strong>Total Equity + Net Profit:</strong> {formatMoney(reports.balanceSheet?.totalEquity)}</div>
              <div className={reports.balanceSheet?.balanced ? 'text-emerald-700 font-bold' : 'text-rose-700 font-bold'}>
                {reports.balanceSheet?.balanced ? 'Balanced' : `Diff: ${formatMoney(reports.balanceSheet?.difference)}`}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <h4 className="font-bold text-slate-700 mb-2">Assets</h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {(reports.balanceSheet?.assets || []).map((r) => (
                    <div key={r.accountKey} className="px-3 py-2 flex justify-between">
                      <span>{r.accountName}</span>
                      <span className="font-mono font-semibold">{formatMoney(r.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h4 className="font-bold text-slate-700 mb-2">Liabilities & Equity</h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {[...(reports.balanceSheet?.liabilities || []), ...(reports.balanceSheet?.equity || [])].map((r) => (
                    <div key={r.accountKey} className="px-3 py-2 flex justify-between">
                      <span>{r.accountName}</span>
                      <span className="font-mono font-semibold">{formatMoney(r.amount)}</span>
                    </div>
                  ))}
                  <div className="px-3 py-2 flex justify-between bg-purple-50/60 font-bold text-[#753c8d]">
                    <span>Current FY Net Profit / (Loss)</span>
                    <span className="font-mono">{formatMoney(reports.balanceSheet?.netProfit)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'cashFlow' && (
          <div className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            {[
              ['Opening Cash & Bank', reports.cashFlow?.openingCashAndBank],
              ['Cash Receipts In', reports.cashFlow?.cashReceiptsIn],
              ['Cash Payments Out', reports.cashFlow?.cashPaymentsOut],
              ['Operating Expenses Out', reports.cashFlow?.operatingExpensesOut],
              ['Net Cash Flow', reports.cashFlow?.netCashFlow],
              ['Closing Cash & Bank', reports.cashFlow?.closingCashAndBank],
            ].map(([lbl, val]) => (
              <div key={lbl} className="p-3 rounded-lg border border-slate-200 bg-slate-50/70">
                <div className="text-[11px] text-slate-500 font-semibold">{lbl}</div>
                <div className="text-sm font-extrabold text-slate-900 mt-1">{formatMoney(val)}</div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'stockSummary' && (
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600">
                <tr>
                  <th className="py-2 px-3">Item</th>
                  <th className="py-2 px-3">Category</th>
                  <th className="py-2 px-3 text-right">Closing Qty</th>
                  <th className="py-2 px-3 text-right">Unit Cost</th>
                  <th className="py-2 px-3 text-right">Valuation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(reports.stockSummary || []).map((s) => (
                  <tr key={s.itemId}>
                    <td className="py-2 px-3 font-semibold text-slate-800">{s.itemName}</td>
                    <td className="py-2 px-3 text-slate-500">{s.categoryName || '—'}</td>
                    <td className="py-2 px-3 text-right font-mono">{s.closingQuantity}</td>
                    <td className="py-2 px-3 text-right font-mono">{formatMoney(s.unitCost)}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold">{formatMoney(s.totalValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {(activeTab === 'customerOutstanding' || activeTab === 'supplierOutstanding') && (
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600">
                <tr>
                  <th className="py-2 px-3">Party</th>
                  <th className="py-2 px-3">GSTIN</th>
                  <th className="py-2 px-3 text-right">Total Billed</th>
                  <th className="py-2 px-3 text-right">Settled</th>
                  <th className="py-2 px-3 text-right">Open Refs</th>
                  <th className="py-2 px-3 text-right">Closing Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {((activeTab === 'customerOutstanding' ? reports.customerOutstanding : reports.supplierOutstanding) || []).map((p) => (
                  <tr key={p.partyId}>
                    <td className="py-2 px-3 font-semibold text-slate-800">{p.partyName}</td>
                    <td className="py-2 px-3 font-mono text-slate-500">{p.gstin || '—'}</td>
                    <td className="py-2 px-3 text-right font-mono">{formatMoney(p.totalBilled)}</td>
                    <td className="py-2 px-3 text-right font-mono">{formatMoney(p.totalSettled)}</td>
                    <td className="py-2 px-3 text-right font-mono">{p.openDocumentCount}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold">{formatMoney(p.closingBalance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'generalLedger' && (
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600">
                <tr>
                  <th className="py-2 px-3">Account</th>
                  <th className="py-2 px-3">Group</th>
                  <th className="py-2 px-3 text-right">Opening</th>
                  <th className="py-2 px-3 text-right">Period Debit</th>
                  <th className="py-2 px-3 text-right">Period Credit</th>
                  <th className="py-2 px-3 text-right">Closing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(reports.generalLedger || []).map((g) => (
                  <tr key={g.accountKey}>
                    <td className="py-2 px-3 font-semibold text-slate-800">{g.accountName}</td>
                    <td className="py-2 px-3 text-slate-500">{g.accountType}</td>
                    <td className="py-2 px-3 text-right font-mono">{formatMoney(g.openingBalance)}</td>
                    <td className="py-2 px-3 text-right font-mono">{formatMoney(g.periodDebit)}</td>
                    <td className="py-2 px-3 text-right font-mono">{formatMoney(g.periodCredit)}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold">{formatMoney(g.closingBalance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'gstSummary' && (
          <div className="p-4 space-y-3 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500 font-semibold">Output GST Liability</div>
                <div className="text-sm font-extrabold text-slate-900 mt-1">{formatMoney(reports.gstSummary?.totalOutputTax)}</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500 font-semibold">Eligible Input Tax Credit</div>
                <div className="text-sm font-extrabold text-emerald-700 mt-1">{formatMoney(reports.gstSummary?.totalInputTaxCredit)}</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500 font-semibold">Blocked ITC (Sec 17(5))</div>
                <div className="text-sm font-extrabold text-amber-700 mt-1">{formatMoney(reports.gstSummary?.blockedExpenseItc)}</div>
              </div>
              <div className="p-3 rounded-lg bg-purple-50 border border-purple-200">
                <div className="text-[11px] text-[#753c8d] font-semibold">Net GST Payable</div>
                <div className="text-sm font-extrabold text-[#753c8d] mt-1">{formatMoney(reports.gstSummary?.netGstPayable)}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
