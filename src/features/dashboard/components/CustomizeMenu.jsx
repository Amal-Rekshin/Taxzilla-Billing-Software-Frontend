import React, { useState, useRef, useEffect, useCallback } from 'react';
import { SlidersHorizontal, Check, X } from 'lucide-react';

/**
 * Persists hidden widget IDs per dashboard section in localStorage so Super Admin, Admin,
 * and Hierarchy overview panels can each toggle individual cards and sections immediately.
 */
export function useWidgetPreferences(storageKey) {
  const [hiddenWidgets, setHiddenWidgets] = useState(() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage?.getItem(storageKey) : null;
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const persist = useCallback(
    (next) => {
      try {
        if (typeof window !== 'undefined') {
          window.localStorage?.setItem(storageKey, JSON.stringify(next));
        }
      } catch {
        // Ignore storage quota/private-mode errors
      }
    },
    [storageKey]
  );

  const toggleWidget = useCallback(
    (id) => {
      setHiddenWidgets((prev) => {
        const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const resetWidgets = useCallback(() => {
    setHiddenWidgets([]);
    persist([]);
  }, [persist]);

  const isHidden = useCallback((id) => hiddenWidgets.includes(id), [hiddenWidgets]);

  return { hiddenWidgets, isHidden, toggleWidget, resetWidgets };
}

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

export function CustomizeMenu({
  hiddenWidgets = [],
  onToggleWidget,
  onReset,
  onClose,
  catalog = WIDGET_CATALOG,
  title = 'Customize Dashboard',
  subtitle = 'Show or hide widgets',
  buttonLabel = 'Customize',
}) {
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

  const catalogIds = catalog.flatMap((g) => g.items.map((i) => i.id));
  const hiddenCount = catalogIds.filter((id) => !isVisible(id)).length;

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        title="Customize which widgets are visible on your dashboard"
      >
        <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
        <span>{buttonLabel}</span>
        {hiddenCount > 0 && (
          <span className="px-1.5 py-0.2 rounded-full bg-purple-100 text-[#753C8D] text-[10px] font-bold">
            {hiddenCount} hidden
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-xl border border-slate-200 z-50 p-3 animate-in fade-in zoom-in-95 duration-100">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
            <div>
              <h4 className="text-xs font-bold text-slate-900">{title}</h4>
              <p className="text-[11px] text-slate-500">{subtitle}</p>
            </div>
            <div className="flex items-center gap-1">
              {typeof onReset === 'function' && hiddenCount > 0 && (
                <button
                  type="button"
                  onClick={onReset}
                  className="px-2 py-0.5 text-[11px] font-bold text-[#753C8D] hover:bg-purple-50 rounded-md cursor-pointer"
                >
                  Show all
                </button>
              )}
              <button
                type="button"
                onClick={handleClose}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto space-y-3 pr-1 text-xs">
            {catalog.map((group) => (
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
