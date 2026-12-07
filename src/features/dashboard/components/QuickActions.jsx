import React from 'react';
import {
  FilePlus,
  ShoppingBag,
  ArrowDownLeft,
  ArrowUpRight,
  UserPlus,
  PackagePlus,
  Receipt,
  MonitorCheck
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';

export function QuickActions({ onNavigate, className = '' }) {
  const auth = useAuth();

  const hasPerm = (perm) => {
    if (typeof auth?.hasFirmPermission === 'function') {
      return auth.hasFirmPermission(perm);
    }
    return true;
  };

  const actions = [
    {
      id: 'new-sale',
      label: 'New Sale',
      icon: FilePlus,
      route: '/create-sale',
      perm: 'sales.create',
      color: 'text-brand-purple bg-brand-purple-bg border-brand-purple-border/60 hover:border-brand-purple',
    },
    {
      id: 'new-purchase',
      label: 'New Purchase',
      icon: ShoppingBag,
      route: '/purchase-bills',
      perm: 'purchase.create',
      color: 'text-brand-green bg-brand-green-bg border-brand-green-border/60 hover:border-brand-green',
    },
    {
      id: 'payment-in',
      label: 'Payment-In',
      icon: ArrowDownLeft,
      route: '/payment-in',
      perm: 'accounting.create',
      color: 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:border-emerald-400',
    },
    {
      id: 'payment-out',
      label: 'Payment-Out',
      icon: ArrowUpRight,
      route: '/payment-out',
      perm: 'accounting.create',
      color: 'text-rose-700 bg-rose-50 border-rose-200 hover:border-rose-400',
    },
    {
      id: 'add-party',
      label: 'Add Party',
      icon: UserPlus,
      route: '/parties',
      perm: 'parties.create',
      color: 'text-blue-700 bg-blue-50 border-blue-200 hover:border-blue-400',
    },
    {
      id: 'add-item',
      label: 'Add Item',
      icon: PackagePlus,
      route: '/items',
      perm: 'inventory.create',
      color: 'text-amber-700 bg-amber-50 border-amber-200 hover:border-amber-400',
    },
    {
      id: 'add-expense',
      label: 'Add Expense',
      icon: Receipt,
      route: '/add-expense',
      perm: 'purchase.create',
      color: 'text-indigo-700 bg-indigo-50 border-indigo-200 hover:border-indigo-400',
    },
    {
      id: 'pos',
      label: 'POS Billing',
      icon: MonitorCheck,
      route: '/taxzilla-pos',
      perm: 'sales.create',
      color: 'text-teal-700 bg-teal-50 border-teal-200 hover:border-teal-400',
    },
  ];

  const visibleActions = actions.filter((a) => hasPerm(a.perm));

  if (visibleActions.length === 0) return null;

  return (
    <div className={`w-full overflow-x-auto pb-1 scrollbar-none ${className}`}>
      <div className="flex items-center gap-2 sm:gap-3 min-w-max py-0.5">
        {visibleActions.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.id}
              type="button"
              onClick={() => typeof onNavigate === 'function' && onNavigate(action.route)}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold shadow-2xs transition-all hover:shadow-xs active:scale-98 cursor-pointer ${action.color}`}
            >
              <Icon className="w-4 h-4" />
              <span>{action.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
