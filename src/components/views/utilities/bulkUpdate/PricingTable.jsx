import { Filter } from 'lucide-react';
import React from 'react';
import { useActiveGstRates } from '../../../../data/taxRates';
import CommonTableColumnFilter from '../../../common/CommonTableColumnFilter';

export default function PricingTable({
  items,
  categories = [],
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
  const activeGstRates = useActiveGstRates();
  const isAllSelected = items.length > 0 && selectedIds.length === items.length;

  const categoryOptions = categories.filter(
    (c) => c.id !== 'not_in_any' && c.name !== 'Items not in any Category'
  );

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
      <table className="w-full text-left text-xs border-collapse min-w-[1300px]">
        {/* Table Header with Filter Icons */}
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
            <th className="py-2.5 px-3 border-r border-slate-200 min-w-[180px]">
              <div className="flex items-center justify-between">
                <span>ITEM NAME*</span>
                {renderFilterButton('itemName', 'Item Name', 'text')}
              </div>
            </th>
            <th className="py-2.5 px-3 border-r border-slate-200 min-w-[180px]">
              <div className="flex items-center justify-between">
                <span>CATEGORY</span>
                {renderFilterButton('category', 'Category', 'multiselect', categoryOptions.map(c => c.name))}
              </div>
            </th>
            <th className="py-2.5 px-3 border-r border-slate-200 w-32">
              <div className="flex items-center justify-between">
                <span>ITEM HSN</span>
                {renderFilterButton('hsn', 'Item HSN', 'text')}
              </div>
            </th>
            <th className="py-2.5 px-3 border-r border-slate-200 w-36">
              <div className="flex items-center justify-between">
                <span>PURCHASE PR...</span>
                {renderFilterButton('purchasePrice', 'Purchase Price', 'number')}
              </div>
            </th>
            <th className="py-2.5 px-3 border-r border-slate-200 w-32">
              <div className="flex items-center justify-between">
                <span>TAX TYPE</span>
                {renderFilterButton('purchaseTaxType', 'Purchase Tax Type', 'multiselect', ['Excluded', 'Included'])}
              </div>
            </th>
            <th className="py-2.5 px-3 border-r border-slate-200 w-36">
              <div className="flex items-center justify-between">
                <span>SALE PRICE</span>
                {renderFilterButton('salePrice', 'Sale Price', 'number')}
              </div>
            </th>
            <th className="py-2.5 px-3 border-r border-slate-200 w-32">
              <div className="flex items-center justify-between">
                <span>TAX TYPE</span>
                {renderFilterButton('saleTaxType', 'Sale Tax Type', 'multiselect', ['Excluded', 'Included'])}
              </div>
            </th>
            <th className="py-2.5 px-3 border-r border-slate-200 w-36">
              <div className="flex items-center justify-between">
                <span>DISCOUNT ON ...</span>
                {renderFilterButton('discountValue', 'Discount', 'number')}
              </div>
            </th>
            <th className="py-2.5 px-3 border-r border-slate-200 w-36">
              <div className="flex items-center justify-between">
                <span>DISCOUNT TYPE</span>
                {renderFilterButton('discountType', 'Discount Type', 'multiselect', ['Percentage', 'Amount'])}
              </div>
            </th>
            <th className="py-2.5 px-3 w-36">
              <div className="flex items-center justify-between">
                <span>TAX RATE</span>
                {renderFilterButton('taxRate', 'Tax Rate', 'multiselect', ['None', '5%', '12%', '18%', '28%'])}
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

                {/* category */}
                <td className="p-1 border-r border-slate-200">
                  <select
                    value={item.category || ''}
                    onChange={(e) => onUpdateItem(item.id, 'category', e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs font-semibold text-slate-800 outline-none focus:border-sky-500 bg-white cursor-pointer"
                  >
                    <option value="">Select Category</option>
                    {categoryOptions.map((cat) => (
                      <option key={cat.id || cat.name} value={cat.name}>
                        {cat.name}
                      </option>
                    ))}
                    {item.category && !categoryOptions.some((c) => c.name === item.category) && (
                      <option value={item.category}>{item.category}</option>
                    )}
                  </select>
                </td>

                {/* Item HSN */}
                <td className="p-1 border-r border-slate-200">
                  <input
                    type="text"
                    value={item.hsn}
                    placeholder="---"
                    onChange={(e) => onUpdateItem(item.id, 'hsn', e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs font-mono outline-none focus:border-sky-500 placeholder:text-slate-400"
                  />
                </td>

                {/* Purchase Price */}
                <td className="p-1 border-r border-slate-200">
                  <div className="relative flex items-center">
                    <span className="absolute left-2.5 text-xs font-bold text-slate-500">₹</span>
                    <input
                      type="number"
                      value={item.purchasePrice}
                      onChange={(e) => onUpdateItem(item.id, 'purchasePrice', e.target.value)}
                      className="w-full border border-slate-300 rounded pl-6 pr-2.5 py-1 text-xs font-mono outline-none focus:border-sky-500 font-medium"
                    />
                  </div>
                </td>

                {/* Tax Type (Purchase) */}
                <td className="p-1 border-r border-slate-200">
                  <select
                    value={item.purchaseTaxType}
                    onChange={(e) => onUpdateItem(item.id, 'purchaseTaxType', e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1 text-xs text-slate-700 bg-white outline-none cursor-pointer"
                  >
                    <option value="Excluded">Excluded</option>
                    <option value="Included">Included</option>
                  </select>
                </td>

                {/* Sale Price */}
                <td className="p-1 border-r border-slate-200">
                  <div className="relative flex items-center">
                    <span className="absolute left-2.5 text-xs font-bold text-slate-500">₹</span>
                    <input
                      type="number"
                      value={item.salePrice}
                      onChange={(e) => onUpdateItem(item.id, 'salePrice', e.target.value)}
                      className="w-full border border-slate-300 rounded pl-6 pr-2.5 py-1 text-xs font-mono outline-none focus:border-sky-500 font-bold"
                    />
                  </div>
                </td>

                {/* Tax Type (Sale) */}
                <td className="p-1 border-r border-slate-200">
                  <select
                    value={item.saleTaxType}
                    onChange={(e) => onUpdateItem(item.id, 'saleTaxType', e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1 text-xs text-slate-700 bg-white outline-none cursor-pointer"
                  >
                    <option value="Excluded">Excluded</option>
                    <option value="Included">Included</option>
                  </select>
                </td>

                {/* Discount On */}
                <td className="p-1 border-r border-slate-200">
                  <input
                    type="text"
                    value={item.discountValue}
                    onChange={(e) => onUpdateItem(item.id, 'discountValue', e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1 text-xs font-mono outline-none focus:border-sky-500"
                  />
                </td>

                {/* Discount Type */}
                <td className="p-1 border-r border-slate-200">
                  <select
                    value={item.discountType}
                    onChange={(e) => onUpdateItem(item.id, 'discountType', e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1 text-xs text-slate-700 bg-white outline-none cursor-pointer"
                  >
                    <option value="Percentage">Percentage</option>
                    <option value="Amount">Amount</option>
                  </select>
                </td>

                {/* Tax Rate */}
                <td className="p-1">
                  <select
                    value={item.taxRate}
                    onChange={(e) => onUpdateItem(item.id, 'taxRate', e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1 text-xs text-slate-700 bg-white outline-none cursor-pointer"
                  >
                    {activeGstRates.map((rate) => (
                      <option key={rate} value={rate}>
                        {rate}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
