import { Filter } from 'lucide-react';
import React from 'react';
import CommonTableColumnFilter from '../../../common/CommonTableColumnFilter';

export default function StockTable({
  items,
  onUpdateItem,
  selectedIds,
  onToggleSelectAll,
  onToggleSelect,
  colFilters = {},
  activeFilterCol = null,
  onOpenFilterCol,
  onApplyColFilter,
  onClearColFilter,
  onCloseFilterCol,
}) {
  const isAllSelected = items.length > 0 && selectedIds.length === items.length;

  const renderFilterButton = (colKey, title, filterType = 'text', options = []) => (
    <div className="relative inline-flex items-center">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenFilterCol?.(activeFilterCol === colKey ? null : colKey);
        }}
        className={`p-1 rounded hover:bg-slate-200 transition cursor-pointer ${
          colFilters[colKey] ? 'text-sky-600 font-extrabold bg-sky-100/60' : 'text-slate-400 hover:text-slate-600'
        }`}
        title={`Filter by ${title}`}
      >
        <Filter className="w-3 h-3" />
      </button>
      {activeFilterCol === colKey && (
        <CommonTableColumnFilter
          columnKey={colKey}
          title={title}
          filterType={filterType}
          options={options}
          currentFilter={colFilters[colKey]}
          onApply={(f) => onApplyColFilter?.(colKey, f)}
          onClear={() => onClearColFilter?.(colKey)}
          onClose={onCloseFilterCol}
        />
      )}
    </div>
  );

  return (
    <div className="flex-1 overflow-x-auto overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-2xs">
      <table className="w-full text-left text-xs border-collapse min-w-[1100px]">
        {/* Table Header */}
        <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-600 uppercase tracking-wider sticky top-0 z-10">
          <tr>
            <th className="py-2.5 px-3 border-r border-slate-200 w-10 text-center">
              <input
                type="checkbox"
                checked={isAllSelected}
                onChange={onToggleSelectAll}
                className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
              />
            </th>
            <th className="py-2.5 px-3 border-r border-slate-200 w-10 text-center">
              #
            </th>
            <th className="py-2.5 px-3 border-r border-slate-200 min-w-[220px]">
              <div className="flex items-center justify-between">
                <span>ITEM NAME*</span>
                {renderFilterButton('itemName', 'Item Name', 'text')}
              </div>
            </th>
            <th className="py-2.5 px-3 border-r border-slate-200 w-36">
              <div className="flex items-center justify-between">
                <span>OPENING QUANTITY</span>
                {renderFilterButton('openingQty', 'Opening Quantity', 'number')}
              </div>
            </th>
            <th className="py-2.5 px-3 border-r border-slate-200 w-36">
              <div className="flex items-center justify-between">
                <span>AT PRICE</span>
                {renderFilterButton('atPrice', 'At Price', 'number')}
              </div>
            </th>
            <th className="py-2.5 px-3 border-r border-slate-200 w-36">
              <div className="flex items-center justify-between">
                <span>AS OF DATE</span>
                {renderFilterButton('asOfDate', 'As Of Date', 'date')}
              </div>
            </th>
            <th className="py-2.5 px-3 border-r border-slate-200 w-44">
              <div className="flex items-center justify-between">
                <span>MIN. STOCK TO MAIN...</span>
                {renderFilterButton('minStock', 'Min Stock', 'number')}
              </div>
            </th>
            <th className="py-2.5 px-3 min-w-[200px]">
              <div className="flex items-center justify-between">
                <span>LOCATION</span>
                {renderFilterButton('location', 'Location', 'text')}
              </div>
            </th>
          </tr>
        </thead>

        {/* Table Body */}
        <tbody className="divide-y divide-slate-200 font-sans text-xs bg-white">
          {items.map((item, index) => {
            const isSelected = selectedIds.includes(item.id);
            return (
              <tr key={item.id} className="hover:bg-sky-50/40 transition">
                {/* Checkbox */}
                <td className="py-2 px-3 border-r border-slate-200 text-center">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => onToggleSelect(item.id)}
                    className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                  />
                </td>

                {/* Index */}
                <td className="py-2 px-3 border-r border-slate-200 text-center font-mono text-slate-500 font-medium">
                  {index + 1}
                </td>

                {/* Item Name */}
                <td className="p-1 border-r border-slate-200">
                  <input
                    type="text"
                    value={item.itemName}
                    onChange={(e) => onUpdateItem(item.id, 'itemName', e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs font-semibold text-slate-800 outline-none focus:border-sky-500"
                  />
                </td>

                {/* Opening Quantity */}
                <td className="p-1 border-r border-slate-200">
                  <input
                    type="number"
                    value={item.openingQty}
                    onChange={(e) => onUpdateItem(item.id, 'openingQty', e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs font-mono outline-none focus:border-sky-500"
                  />
                </td>

                {/* At Price */}
                <td className="p-1 border-r border-slate-200">
                  <div className="relative flex items-center">
                    <span className="absolute left-2.5 text-xs font-bold text-slate-500">₹</span>
                    <input
                      type="number"
                      value={item.atPrice}
                      onChange={(e) => onUpdateItem(item.id, 'atPrice', e.target.value)}
                      className="w-full border border-slate-300 rounded pl-6 pr-2.5 py-1 text-xs font-mono outline-none focus:border-sky-500 font-medium"
                    />
                  </div>
                </td>

                {/* As of Date */}
                <td className="p-1 border-r border-slate-200">
                  <input
                    type="text"
                    value={item.asOfDate}
                    onChange={(e) => onUpdateItem(item.id, 'asOfDate', e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs font-mono outline-none focus:border-sky-500 text-slate-700"
                  />
                </td>

                {/* Min Stock to Maintain */}
                <td className="p-1 border-r border-slate-200">
                  <input
                    type="number"
                    value={item.minStock}
                    onChange={(e) => onUpdateItem(item.id, 'minStock', e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs font-mono outline-none focus:border-sky-500"
                  />
                </td>

                {/* Location */}
                <td className="p-1">
                  <input
                    type="text"
                    value={item.location}
                    placeholder="---"
                    onChange={(e) => onUpdateItem(item.id, 'location', e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs outline-none focus:border-sky-500 placeholder:text-slate-400"
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
