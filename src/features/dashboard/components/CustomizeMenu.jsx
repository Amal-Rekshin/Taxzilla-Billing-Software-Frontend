import React, { useState, useRef, useEffect } from 'react';
import { SlidersHorizontal, Check, X } from 'lucide-react';

/** Widgets the Customize menu can hide. Every id must also be in DashboardService.KNOWN_WIDGET_IDS (backend). */
export const WIDGET_CATALOG = [
  {
    category: 'KPI Cards',
    items: [
      { id: 'salesKpi', label: 'Sales KPI' },
      { id: 'purchasesKpi', label: 'Purchases KPI' },
      { id: 'receivableKpi', label: 'To Collect (Receivable)' },
      { id: 'payableKpi', label: 'To Pay (Payable)' },
      { id: 'cashBankKpi', label: 'Cash & Bank' },
      { id: 'profitKpi', label: 'Net Profit' },
      { id: 'gstPayableKpi', label: 'GST Payable' },
    ],
  },
  {
    category: 'Lists & Overview',
    items: [
      { id: 'overdueInvoices', label: 'Overdue Invoices' },
      { id: 'lowStock', label: 'Low Stock Alert' },
      { id: 'recentTransactions', label: 'Recent Transactions' },
      { id: 'billsToPay', label: 'Bills to Pay' },
      { id: 'dayBook', label: 'Day Book Strip' },
      { id: 'gstDueDates', label: 'GST Due Dates' },
    ],
  },
  {
    category: 'Interactive Charts',
    items: [
      { id: 'salesPurchaseTrend', label: 'Sales vs Purchases Trend' },
      { id: 'topItems', label: 'Top 5 Items' },
      { id: 'topCustomers', label: 'Top 5 Customers' },
      { id: 'paymentModes', label: 'Payment Modes' },
      { id: 'categorySales', label: 'Category Sales' },
    ],
  },
  {
    category: 'Actions & Banners',
    items: [
      { id: 'quickActions', label: 'Quick Actions' },
      { id: 'onboarding', label: 'Onboarding Checklist' },
      { id: 'announcements', label: 'Announcements Banner' },
      { id: 'planBanner', label: 'Plan Status Banner' },
    ],
  },
];

export function CustomizeMenu({ hiddenWidgets = [], onToggleWidget, onClose }) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);

  const handleClose = () => {
    setIsOpen(false);
    if (typeof onClose === 'function') {
      onClose();
    }
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsOpen(false);
        if (typeof onClose === 'function') {
          onClose();
        }
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, onClose]);

  const isVisible = (id) => {
    if (['salesPurchaseTrend', 'topItems', 'topCustomers', 'paymentModes', 'categorySales'].includes(id) && hiddenWidgets.includes('charts')) {
      return false;
    }
    return !hiddenWidgets.includes(id);
  };

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
        title="Customize which widgets are visible on your dashboard"
      >
        <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
        <span className="hidden sm:inline">Customize</span>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-xl border border-slate-200 z-50 p-3 animate-in fade-in zoom-in-95 duration-100">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
            <div>
              <h4 className="text-xs font-bold text-slate-900">Customize Dashboard</h4>
              <p className="text-[11px] text-slate-500">Show or hide widgets</p>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto space-y-3 pr-1 text-xs">
            {WIDGET_CATALOG.map((group) => (
              <div key={group.category} className="space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  {group.category}
                </span>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const checked = isVisible(item.id);
                    return (
                      <label
                        key={item.id}
                        onClick={(e) => {
                          e.preventDefault();
                          onToggleWidget(item.id);
                        }}
                        className="flex items-center justify-between p-1.5 rounded-lg hover:bg-slate-50 cursor-pointer select-none transition-colors"
                      >
                        <span className="text-slate-700 font-medium text-[11px]">{item.label}</span>
                        <div
                          className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${
                            checked
                              ? 'bg-brand-purple border-brand-purple text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
