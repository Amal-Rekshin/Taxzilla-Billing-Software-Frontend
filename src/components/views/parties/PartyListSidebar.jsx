import { useVirtualizer } from '@tanstack/react-virtual';
import { Contact, Filter, Search } from 'lucide-react';
import { useRef } from 'react';

/** Item 11: above this many parties only the rows in view are mounted (small lists render exactly as before). */
const PARTY_VIRTUALIZE_FROM = 300;
/** Fixed row height in the virtual list (fits name + phone), so nothing is measured and nothing shifts. */
const PARTY_ROW_HEIGHT = 60;

export default function PartyListSidebar({
  partySearchQuery,
  setPartySearchQuery,
  showPartyFilterPopover,
  setShowPartyFilterPopover,
  partyFilters,
  setPartyFilters,
  filteredParties = [],
  selectedPartyId,
  setSelectedPartyId,
  onSelectParty,
  className = '',
}) {
  const listRef = useRef(null);
  const virtualize = filteredParties.length > PARTY_VIRTUALIZE_FROM;
  const virtualizer = useVirtualizer({
    count: virtualize ? filteredParties.length : 0,
    getScrollElement: () => listRef.current,
    estimateSize: () => PARTY_ROW_HEIGHT,
    overscan: 10,
    getItemKey: (i) => filteredParties[i]?.id ?? i,
  });

  const renderParty = (p, rowProps = {}) => {
    const isSelected = p.id === selectedPartyId;
    const bal = parseFloat(p.balance || 0);
    const initial = (p.name || 'P').trim().charAt(0).toUpperCase();
    const isInactive = String(p.status || '').toLowerCase() === 'inactive';
    return (
      <div
        key={p.id}
        {...rowProps}
        onClick={() => {
          setSelectedPartyId(p.id);
          onSelectParty?.(p.id);
        }}
        className={`px-3.5 sm:px-4 py-2.5 sm:py-3 flex justify-between items-center gap-2.5 cursor-pointer transition ${
          isSelected
            ? 'bg-[#f7effa] border-l-4 border-[#753c8d] text-slate-900'
            : 'hover:bg-slate-50/90 text-slate-700 border-l-4 border-transparent'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
              isSelected
                ? 'bg-[#753c8d] text-white'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {initial}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className={`text-xs truncate ${isSelected ? 'font-bold text-slate-900' : 'font-semibold text-slate-800'}`}>
                {p.name}
              </span>
              {isInactive && (
                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-200 text-slate-600 shrink-0">
                  Inactive
                </span>
              )}
            </div>
            {p.phone && p.phone !== '-' && (
              <p className="text-[11px] text-slate-400 truncate mt-0.5">{p.phone}</p>
            )}
          </div>
        </div>
        <div className="text-right shrink-0">
          <span
            className={`text-xs font-bold tabular-nums ${
              bal > 0
                ? 'text-[#71a933]'
                : bal < 0
                ? 'text-rose-600'
                : 'text-slate-500'
            }`}
          >
            {p.balance || '0.00'}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className={`w-full md:w-72 lg:w-80 xl:w-[340px] border-r md:border border-slate-200/80 md:rounded-2xl md:shadow-xs flex flex-col bg-white shrink-0 h-full overflow-hidden ${className}`}>
      {/* Mobile-only Quick Search Input */}
      <div className="p-2.5 border-b border-slate-200 bg-white shrink-0 md:hidden">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 absolute left-3 text-slate-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Search Parties by Name, Phone..."
            value={partySearchQuery}
            onChange={(e) => setPartySearchQuery(e.target.value)}
            className="w-full bg-slate-50/80 border border-slate-300 rounded-full pl-9 pr-7 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#753c8d] focus:bg-white transition"
          />
          {partySearchQuery && (
            <button
              type="button"
              onClick={() => setPartySearchQuery('')}
              className="absolute right-2.5 text-slate-400 hover:text-slate-600 text-xs cursor-pointer p-0.5"
              aria-label="Clear search"
            >
              ×
            </button>
          )}
        </div>
      </div>

      {/* List Table Header with Filter Popover */}
      <div className="relative px-3.5 sm:px-4 py-2 bg-slate-50 border-b border-slate-200 flex justify-between items-center text-[11px] font-bold text-slate-600 select-none shrink-0">
        <div className="flex items-center justify-between w-full pr-3 sm:pr-4">
          <span className="tracking-tight text-slate-700">Party Name</span>
          <button
            type="button"
            onClick={() => setShowPartyFilterPopover(!showPartyFilterPopover)}
            className="p-1 rounded hover:bg-slate-200/60 transition cursor-pointer flex items-center justify-center"
            title="Filter parties"
          >
            <Filter className={`w-3.5 h-3.5 ${!partyFilters.all && (partyFilters.active || partyFilters.inactive || partyFilters.toReceive || partyFilters.toPay) ? 'text-rose-600 fill-rose-600' : 'text-rose-500 fill-rose-500 hover:text-rose-600'}`} />
          </button>
        </div>
        <span className="tracking-tight text-slate-700">Amount</span>

        {/* Filter Dropdown Modal */}
        {showPartyFilterPopover && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setShowPartyFilterPopover(false)}
            />
            <div className="absolute left-2 sm:left-10 top-full mt-1 z-50 w-52 max-w-[calc(100vw-1.5rem)] bg-white rounded-xl shadow-2xl border border-slate-200 p-3.5 space-y-3 animate-in fade-in zoom-in-95 duration-100">
              <div className="space-y-2 text-xs text-slate-800 font-medium">
                {/* All option */}
                <label className="flex items-center gap-2.5 cursor-pointer hover:text-slate-900 select-none">
                  <input
                    type="checkbox"
                    checked={partyFilters.all}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setPartyFilters({
                          all: true,
                          active: false,
                          inactive: false,
                          toReceive: false,
                          toPay: false,
                        });
                      } else {
                        setPartyFilters((prev) => ({ ...prev, all: false }));
                      }
                    }}
                    className="w-4 h-4 rounded text-theme-purple accent-theme-purple border-slate-300 focus:ring-0 cursor-pointer"
                  />
                  <span>All</span>
                </label>

                {/* Active */}
                <label className="flex items-center gap-2.5 cursor-pointer hover:text-slate-900 select-none">
                  <input
                    type="checkbox"
                    checked={partyFilters.active}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setPartyFilters((prev) => ({
                        ...prev,
                        active: checked,
                        all: false,
                      }));
                    }}
                    className="w-4 h-4 rounded text-theme-purple accent-theme-purple border-slate-300 focus:ring-0 cursor-pointer"
                  />
                  <span>Active</span>
                </label>

                {/* Inactive */}
                <label className="flex items-center gap-2.5 cursor-pointer hover:text-slate-900 select-none">
                  <input
                    type="checkbox"
                    checked={partyFilters.inactive}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setPartyFilters((prev) => ({
                        ...prev,
                        inactive: checked,
                        all: false,
                      }));
                    }}
                    className="w-4 h-4 rounded text-theme-purple accent-theme-purple border-slate-300 focus:ring-0 cursor-pointer"
                  />
                  <span>Inactive</span>
                </label>

                {/* To Receive */}
                <label className="flex items-center gap-2.5 cursor-pointer hover:text-slate-900 select-none">
                  <input
                    type="checkbox"
                    checked={partyFilters.toReceive}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setPartyFilters((prev) => ({
                        ...prev,
                        toReceive: checked,
                        all: false,
                      }));
                    }}
                    className="w-4 h-4 rounded text-theme-purple accent-theme-purple border-slate-300 focus:ring-0 cursor-pointer"
                  />
                  <span>To Receive</span>
                </label>

                {/* To Pay */}
                <label className="flex items-center gap-2.5 cursor-pointer hover:text-slate-900 select-none">
                  <input
                    type="checkbox"
                    checked={partyFilters.toPay}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setPartyFilters((prev) => ({
                        ...prev,
                        toPay: checked,
                        all: false,
                      }));
                    }}
                    className="w-4 h-4 rounded text-theme-purple accent-theme-purple border-slate-300 focus:ring-0 cursor-pointer"
                  />
                  <span>To Pay</span>
                </label>
              </div>

              {/* Actions: Clear and Apply buttons */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPartyFilters({
                      all: true,
                      active: false,
                      inactive: false,
                      toReceive: false,
                      toPay: false,
                    });
                    setShowPartyFilterPopover(false);
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setShowPartyFilterPopover(false)}
                  className="px-4 py-1.5 rounded-full bg-theme-purple hover:bg-theme-purple-dark text-white text-xs font-semibold shadow-xs transition cursor-pointer"
                >
                  Apply
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Parties Items Scroll List */}
      <div ref={listRef} className="flex-1 overflow-y-auto divide-y divide-slate-100 min-h-0">
        {filteredParties.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs font-medium">
            No parties added yet
          </div>
        ) : virtualize ? (
          <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }} data-testid="party-list-virtual">
            {virtualizer.getVirtualItems().map((v) =>
              renderParty(filteredParties[v.index], {
                'data-index': v.index,
                style: { position: 'absolute', top: 0, left: 0, width: '100%', height: PARTY_ROW_HEIGHT, transform: `translateY(${v.start}px)` },
              }))}
          </div>
        ) : (
          filteredParties.map((p) => renderParty(p))
        )}
      </div>

      {/* Contacts Import Banner */}
      <div className="p-2.5 sm:p-3 border-t border-slate-200 bg-white shrink-0 mt-auto">
        <div className="bg-emerald-50/80 border border-emerald-200/60 p-2.5 sm:p-3 rounded-lg flex items-center justify-between cursor-pointer hover:bg-emerald-100/70 transition gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-7 h-7 rounded-full bg-emerald-200/80 text-emerald-800 flex items-center justify-center shrink-0">
              <Contact className="w-4 h-4" />
            </div>
            <p className="text-[11px] text-slate-700 font-medium leading-tight flex-1 min-w-0">
              Easily convert your <span className="font-bold text-slate-900">Phone contacts</span> into parties
            </p>
          </div>
          <span className="text-sky-600 font-bold text-xs shrink-0">›</span>
        </div>
      </div>
    </div>
  );
}
