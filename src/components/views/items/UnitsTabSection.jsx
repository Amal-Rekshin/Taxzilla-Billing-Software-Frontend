import { ChevronLeft, Edit2, MoreVertical, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';

export default function UnitsTabSection({
  unitList = [],
  selectedUnit,
  setSelectedUnit,
  conversions = {},
  setConversions,
  setUnitForm,
  setConversionForm,
  setModalType,
  dropdownOpenId,
  setDropdownOpenId,
  handleDeleteUnit,
  handleDeleteConversion,
  handleLoadStandardUnits,
  setEditingItem,
}) {
  const [unitSearch, setUnitSearch] = useState('');
  const [mobileView, setMobileView] = useState('list');
  const [seedingUnits, setSeedingUnits] = useState(false);
  const filteredUnits = (unitList || []).filter((u) => {
    if (!u) return false;
    const fName = String(u.fullName || u.name || '').toLowerCase();
    const sName = String(u.shortName || u.symbol || '').toLowerCase();
    const q = (unitSearch || '').trim().toLowerCase();
    return !q || fName.includes(q) || sName.includes(q);
  });
  const selectedUnitObj = (unitList || []).find(
    (u) => String(u.fullName || u.name || '').trim().toUpperCase() === String(selectedUnit || '').trim().toUpperCase()
  );
  const selectedConversions = (selectedUnit && conversions[String(selectedUnit).trim().toUpperCase()]) || conversions[selectedUnit] || [];

  return (
    <div className="flex h-full min-h-[550px] gap-3 relative">
      <div className={`h-full ${mobileView === 'list' ? 'flex w-full' : 'hidden'} md:flex md:w-72 lg:w-80 xl:w-88 2xl:w-96 bg-white border border-slate-200 rounded-sm flex-col shadow-2xs shrink-0`}>
        <div className="p-3 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-2 text-slate-400" />
            <input
              type="text"
              placeholder="Search Unit"
              value={unitSearch}
              onChange={(e) => setUnitSearch(e.target.value)}
              className="w-full bg-slate-100/80 border border-slate-200 rounded-full pl-8 pr-3 py-1 text-xs outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              if (setEditingItem) setEditingItem(null);
              setUnitForm({ fullName: '', shortName: '' });
              setModalType('ADD_UNIT');
            }}
            className="flex items-center gap-1 bg-[#f59e0b] hover:bg-[#e08e00] text-white font-bold text-xs px-3 py-1.5 rounded transition cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Units</span>
          </button>
        </div>

        <div className="grid grid-cols-2 px-4 py-2 text-[11px] font-bold text-slate-500 bg-slate-50 border-b border-slate-200 uppercase tracking-wider">
          <span>FULLNAME</span>
          <span className="text-right">SHORTNAME</span>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {filteredUnits.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 font-medium space-y-3">
              <p>{unitSearch.trim() ? 'No matching units found' : 'No units found'}</p>
              {!unitSearch.trim() && unitList.length === 0 && handleLoadStandardUnits && (
                <button
                  type="button"
                  disabled={seedingUnits}
                  onClick={async () => {
                    setSeedingUnits(true);
                    try {
                      await handleLoadStandardUnits();
                    } finally {
                      setSeedingUnits(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f7effa] hover:bg-[#efe0f5] text-[#753c8d] font-bold text-xs transition cursor-pointer disabled:opacity-60"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{seedingUnits ? 'Loading Units...' : 'Load Standard Units'}</span>
                </button>
              )}
            </div>
          ) : (
            filteredUnits.map((unit) => {
              const uName = unit.fullName || unit.name || '';
              const uShort = unit.shortName || unit.symbol || '';
              const isSelected = selectedUnit === uName;
              const menuKey = unit.id ? String(unit.id) : uName;

              return (
                <div
                  key={menuKey}
                  onClick={() => {
                    setSelectedUnit(uName);
                    setMobileView('detail');
                  }}
                  className={`w-full grid grid-cols-2 px-4 py-2.5 text-xs font-semibold text-left transition cursor-pointer relative ${
                    isSelected
                      ? 'bg-[#f7effa] text-slate-900 border-l-4 border-[#753c8d]'
                      : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span className="truncate">{uName}</span>
                  <div className="flex items-center justify-end gap-2 text-slate-600">
                    <span>{uShort}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDropdownOpenId(dropdownOpenId === menuKey ? null : menuKey);
                      }}
                      className="p-1 hover:bg-slate-200/50 rounded cursor-pointer"
                      title="More options"
                    >
                      <MoreVertical className="w-3.5 h-3.5 opacity-60 hover:opacity-100" />
                    </button>

                    {dropdownOpenId === menuKey && (
                      <div className="absolute right-4 top-8 w-24 bg-white border border-slate-200 rounded shadow-lg z-20 py-1 text-left text-xs">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (setEditingItem) setEditingItem(unit);
                            setUnitForm({
                              fullName: unit.fullName || unit.name || '',
                              shortName: unit.shortName || unit.symbol || '',
                            });
                            setModalType('EDIT_UNIT');
                            setDropdownOpenId(null);
                          }}
                          className="w-full px-3 py-1.5 hover:bg-slate-100 flex items-center gap-1.5 text-slate-700 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5 text-[#753c8d]" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteUnit(unit);
                          }}
                          className="w-full px-3 py-1.5 hover:bg-slate-100 flex items-center gap-1.5 text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-600" /> Delete
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className={`h-full flex-1 min-w-0 ${mobileView === 'detail' ? 'flex w-full' : 'hidden'} md:flex bg-white border border-slate-200 rounded-sm flex-col shadow-2xs`}>
        <div className="p-3.5 border-b border-slate-200 flex items-center justify-between bg-white gap-2 flex-wrap sm:flex-nowrap">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileView('list')}
              className="md:hidden flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer shrink-0 transition"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Units</span>
            </button>
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide truncate">
              {selectedUnit || 'Select a Unit'}
            </h3>
            {selectedUnitObj && (selectedUnitObj.shortName || selectedUnitObj.symbol) && (
              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-semibold">
                {selectedUnitObj.shortName || selectedUnitObj.symbol}
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={!selectedUnit}
            title={!selectedUnit ? 'Select or add a unit first' : 'Add unit conversion'}
            onClick={() => {
              setConversionForm({
                id: null,
                base: `1 ${selectedUnit || ''}`,
                rate: '1',
                targetUnitName: '',
                equals: '',
              });
              setModalType('ADD_CONVERSION');
            }}
            className="bg-[#753c8d] hover:bg-[#632d78] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold text-xs px-4 py-1.5 rounded transition cursor-pointer"
          >
            Add Conversion
          </button>
        </div>

        <div className="flex-1 flex flex-col">
          <div className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200 uppercase tracking-wider text-[11px] py-2.5 px-4 flex items-center justify-between">
            <span>CONVERSION</span>
            {selectedConversions.length > 0 && (
              <span className="text-[10px] font-semibold text-slate-400 normal-case">
                {selectedConversions.length} rule{selectedConversions.length === 1 ? '' : 's'}
              </span>
            )}
          </div>
          {selectedConversions.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-slate-500 text-xs font-medium gap-1">
              <span>{selectedUnit ? `No conversions added for ${selectedUnit}` : 'Select a unit from the left to view or add conversions'}</span>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {selectedConversions.map((conv) => (
                <div key={conv.id} className="py-3 px-4 flex items-center justify-between gap-3 text-xs font-semibold text-slate-800 hover:bg-slate-50/70 transition">
                  <span>{conv.base} = {conv.equals}</span>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setConversionForm({
                          id: conv.id,
                          base: conv.base || `1 ${selectedUnit}`,
                          rate: conv.rate != null ? String(conv.rate) : '',
                          targetUnitName: conv.targetUnitName || '',
                          equals: conv.equals || '',
                        });
                        setModalType('EDIT_CONVERSION');
                      }}
                      className="text-[#753c8d] hover:text-[#632d78] text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (handleDeleteConversion) {
                          handleDeleteConversion(conv.id);
                        } else {
                          setConversions({
                            ...conversions,
                            [selectedUnit]: selectedConversions.filter((c) => c.id !== conv.id),
                          });
                        }
                      }}
                      className="text-rose-500 hover:text-rose-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
