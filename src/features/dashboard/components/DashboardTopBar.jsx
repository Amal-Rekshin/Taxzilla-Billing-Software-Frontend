import React, { useState, useEffect, useRef } from 'react';
import { Search, Plus, Calendar, FileText, User, Package, LayoutDashboard } from 'lucide-react';
import { DateRangeFilter } from './shared/DateRangeFilter';
import { CustomizeMenu } from './CustomizeMenu';
import { dashboardApi } from '../api/dashboardApi';
import { useAuth } from '../../../context/AuthContext';
import { formatCurrency } from '../utils/formatCurrency';
import PageSectionHeader from '../../../components/common/PageSectionHeader';

function getFinancialYearLabel() {
  const today = new Date();
  const currentMonth = today.getMonth() + 1; // 1-12
  const fyStartYear = currentMonth >= 4 ? today.getFullYear() : today.getFullYear() - 1;
  return `FY ${fyStartYear}-${String(fyStartYear + 1).slice(2)}`;
}

export function DashboardTopBar({
  range,
  from,
  to,
  onRangeChange,
  onNavigate,
  hiddenWidgets = [],
  onToggleWidget,
  onResetWidgets,
  onCustomizeClose,
  className = '',
}) {
  const auth = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchRef = useRef(null);
  const [fyLabel] = useState(getFinancialYearLabel);

  // Debounced search effect
  useEffect(() => {
    if (!searchQuery || searchQuery.trim().length < 2) {
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await dashboardApi.search(searchQuery);
        setSearchResults(res);
        setIsSearchOpen(true);
      } catch (err) {
        console.warn('Search error:', err);
      } finally {
        setIsSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Click outside search popup
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchResultClick = (type, _item) => {
    setIsSearchOpen(false);
    setSearchQuery('');
    if (typeof onNavigate === 'function') {
      if (type === 'party') onNavigate('/parties');
      else if (type === 'item') onNavigate('/items');
      else if (type === 'invoice') onNavigate('/sale-invoices');
    }
  };

  const canCreateSale = auth?.hasFirmPermission ? auth.hasFirmPermission('sales.create') : true;

  return (
    <PageSectionHeader
      icon={LayoutDashboard}
      title="Dashboard"
      description="Sales, purchases, cash and dues of the active firm at a glance."
      badge={
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold tracking-wide" title="Indian Financial Year (April - March)">
          <Calendar className="w-3 h-3 text-slate-500" />
          {fyLabel}
        </span>
      }
      actions={
      <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap justify-end">
        {/* Global Search Bar */}
        <div ref={searchRef} className="relative flex-1 basis-full sm:basis-auto min-w-0 sm:w-60 md:w-72">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                const val = e.target.value;
                setSearchQuery(val);
                if (!val || val.trim().length < 2) {
                  setSearchResults(null);
                  setIsSearching(false);
                }
              }}
              onFocus={() => searchResults && setIsSearchOpen(true)}
              placeholder="Search parties, items, invoices..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white focus:outline-hidden focus:border-brand-purple transition"
            />
          </div>

          {/* Search Results Dropdown */}
          {isSearchOpen && searchResults && (
            <div className="absolute left-0 right-0 mt-1.5 max-h-80 overflow-y-auto rounded-xl bg-white border border-slate-200 shadow-xl z-50 p-2 text-xs divide-y divide-slate-100">
              {isSearching ? (
                <div className="p-3 text-center text-slate-400">Searching...</div>
              ) : !searchResults.parties?.length && !searchResults.items?.length && !searchResults.invoices?.length ? (
                <div className="p-3 text-center text-slate-400">No results found</div>
              ) : (
                <>
                  {searchResults.parties?.length > 0 && (
                    <div className="py-1.5">
                      <p className="px-2 pb-1 text-[10px] font-bold uppercase text-slate-400">Parties</p>
                      {searchResults.parties.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleSearchResultClick('party', p)}
                          className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-50 text-left transition cursor-pointer"
                        >
                          <span className="flex items-center gap-2 font-medium text-slate-700">
                            <User className="w-3.5 h-3.5 text-brand-purple" />
                            {p.name}
                          </span>
                          <span className="text-[11px] text-slate-500 font-medium">Bal: {formatCurrency(p.balance)}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.items?.length > 0 && (
                    <div className="py-1.5">
                      <p className="px-2 pb-1 text-[10px] font-bold uppercase text-slate-400">Items</p>
                      {searchResults.items.map((i) => (
                        <button
                          key={i.id}
                          type="button"
                          onClick={() => handleSearchResultClick('item', i)}
                          className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-50 text-left transition cursor-pointer"
                        >
                          <span className="flex items-center gap-2 font-medium text-slate-700">
                            <Package className="w-3.5 h-3.5 text-brand-green" />
                            {i.name}
                          </span>
                          <span className="text-[11px] text-slate-500 font-medium">{formatCurrency(i.salePrice)}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.invoices?.length > 0 && (
                    <div className="py-1.5">
                      <p className="px-2 pb-1 text-[10px] font-bold uppercase text-slate-400">Invoices</p>
                      {searchResults.invoices.map((inv) => (
                        <button
                          key={inv.id}
                          type="button"
                          onClick={() => handleSearchResultClick('invoice', inv)}
                          className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-50 text-left transition cursor-pointer"
                        >
                          <span className="flex items-center gap-2 font-medium text-slate-700">
                            <FileText className="w-3.5 h-3.5 text-slate-400" />
                            {inv.number} — {inv.partyName}
                          </span>
                          <span className="text-[11px] text-slate-800 font-bold">{formatCurrency(inv.total)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Date Filter */}
        <DateRangeFilter range={range} from={from} to={to} onRangeChange={onRangeChange} />

        {/* Customize Widgets Menu */}
        <CustomizeMenu
          hiddenWidgets={hiddenWidgets}
          onToggleWidget={onToggleWidget}
          onReset={onResetWidgets}
          onClose={onCustomizeClose}
        />

        {/* + New Sale Primary Action */}
        {canCreateSale && (
          <button
            type="button"
            onClick={() => typeof onNavigate === 'function' && onNavigate('/create-sale')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-brand-purple text-white hover:bg-brand-purple-dark shadow-xs transition cursor-pointer"
            title="Create a new sales invoice"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>New Sale</span>
          </button>
        )}
      </div>
      }
      className={className}
    />
  );
}
