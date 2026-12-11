import { Barcode, Maximize2, Minimize2, Search, Trash2 } from 'lucide-react';
import React from 'react';

export default function BarcodeItemsTable({
  itemsList,
  filteredItemsList,
  itemListSearch,
  setItemListSearch,
  totalLabelsCount,
  isTableExpanded,
  setIsTableExpanded,
  onUpdateItemLabels,
  onRemoveItem,
  onClearAll,
}) {
  return (
    <div
      className={`bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden transition-all duration-200 ${
        isTableExpanded ? 'fixed inset-6 z-40 flex flex-col' : ''
      }`}
    >
      <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-white gap-4">
        <div className="flex items-center gap-4 flex-wrap">
          <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-2">
            <span>Item List</span>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold">
              {filteredItemsList.length} items ({totalLabelsCount} labels total)
            </span>
          </h3>

          {itemsList.length > 0 && (
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search barcode items..."
                value={itemListSearch}
                onChange={(e) => setItemListSearch(e.target.value)}
                className="w-full pl-8 pr-2 py-1 text-xs border border-slate-200 rounded-md outline-none focus:border-sky-500 font-medium"
              />
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          {itemsList.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="text-[11px] font-bold text-slate-400 hover:text-rose-600 transition flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear All</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsTableExpanded(!isTableExpanded)}
            className="text-slate-400 hover:text-slate-700 transition cursor-pointer p-1 rounded hover:bg-slate-100"
            title={isTableExpanded ? 'Minimize Table' : 'Maximize Table'}
          >
            {isTableExpanded ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Table Header & Rows */}
      <div className="overflow-x-auto">
      <div className="min-w-[820px]">
      <div className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-600 uppercase tracking-wider grid grid-cols-12 divide-x divide-slate-200 py-2.5 px-4 text-left">
        <span className="col-span-2">Item Name</span>
        <span className="col-span-1">Item Code</span>
        <span className="col-span-2 text-center">No of Labels</span>
        <span className="col-span-2">Header</span>
        <span className="col-span-1">Line 1</span>
        <span className="col-span-1">Line 2</span>
        <span className="col-span-1">Line 3</span>
        <span className="col-span-1">Line 4</span>
        <span className="col-span-1 text-center">Action</span>
      </div>

      {/* Table Body or Empty State */}
      {filteredItemsList.length > 0 ? (
        <div
          className={`divide-y divide-slate-100 font-sans text-xs ${
            isTableExpanded ? 'flex-1 overflow-y-auto' : 'max-h-72 overflow-y-auto'
          }`}
        >
          {filteredItemsList.map((item) => (
            <div
              key={item.id}
              className="grid grid-cols-12 divide-x divide-slate-100 py-2.5 px-4 items-center hover:bg-slate-50/70 transition"
            >
              <span className="col-span-2 font-bold text-slate-900 truncate pr-2">
                {item.itemName}
              </span>
              <span className="col-span-1 font-mono font-semibold text-slate-700 truncate pr-2">
                {item.itemCode || '-'}
              </span>
              <div className="col-span-2 flex items-center justify-center gap-1.5 px-2">
                <button
                  type="button"
                  onClick={() => onUpdateItemLabels(item.id, -1)}
                  className="w-5 h-5 rounded border border-slate-300 flex items-center justify-center text-slate-600 hover:bg-slate-100 font-bold text-xs cursor-pointer"
                  title="Decrease"
                >
                  -
                </button>
                <span className="font-mono font-bold text-slate-800 w-8 text-center">
                  {item.noOfLabels}
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateItemLabels(item.id, 1)}
                  className="w-5 h-5 rounded border border-slate-300 flex items-center justify-center text-slate-600 hover:bg-slate-100 font-bold text-xs cursor-pointer"
                  title="Increase"
                >
                  +
                </button>
              </div>
              <span className="col-span-2 text-slate-700 truncate pr-2 font-medium">
                {item.header}
              </span>
              <span className="col-span-1 text-slate-600 truncate pr-2">
                {item.line1 || '-'}
              </span>
              <span className="col-span-1 text-slate-600 truncate pr-2">
                {item.line2 || '-'}
              </span>
              <span className="col-span-1 text-slate-500 truncate pr-2">
                {item.line3 || '-'}
              </span>
              <span className="col-span-1 text-slate-400 truncate pr-2">
                {item.line4 || '-'}
              </span>
              <div className="col-span-1 text-center">
                <button
                  type="button"
                  onClick={() => onRemoveItem(item)}
                  className="text-rose-500 hover:text-rose-700 text-xs font-bold cursor-pointer transition"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-12 flex flex-col items-center justify-center text-center space-y-3">
          <div className="w-20 h-16 text-slate-400 flex items-center justify-center relative">
            <Barcode className="w-16 h-12 stroke-[1.5]" />
          </div>
          <p className="text-xs text-slate-400 font-medium max-w-xs">
            {itemListSearch
              ? 'No barcode items matched your search filter.'
              : 'Added items for Barcode generation will appear here.'}
          </p>
        </div>
      )}
      </div>
      </div>
    </div>
  );
}
