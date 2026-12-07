import {
  ArrowLeftRight,
  ArrowRight,
  Barcode,
  Edit3,
  Filter,
  Info,
  Layers,
  Plus,
  Sparkles,
  Store,
  Trash2,
  X,
  Warehouse
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { getCatalogItemsForGodown } from '../../../data/catalogItems';
import { formatDateDisplay } from '../../../utils/dateUtils';
import itemsStorage from '../../../utils/itemsStorage';
import { formatGstinInput, formatPhoneInput, formatPincodeInput, getPhoneMaxLength, GSTIN_MAX_LENGTH, isValidGstin } from '../../../utils/validationUtils';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function GodownManagementView({ onNavigateToCreateSale }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState('manage'); // 'manage' | 'transfer'

  // Godowns List State (persisted in itemsStorage)
  const [godowns, setGodowns] = useState(() => itemsStorage.getGodowns());

  useEffect(() => {
    itemsStorage.syncFromBackend().then(() => {
      setGodowns(itemsStorage.getGodowns());
    }).catch(() => {});

    const handleUpdate = (e) => {
      const key = e.detail?.key;
      if (!key || key === itemsStorage.KEYS.GODOWNS || key === 'all' || key === 'godowns') {
        setGodowns(itemsStorage.getGodowns());
      }
    };
    window.addEventListener(itemsStorage.EVENT_NAME, handleUpdate);
    return () => window.removeEventListener(itemsStorage.EVENT_NAME, handleUpdate);
  }, []);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGodown, setEditingGodown] = useState(null);

  // Modal Form Inputs State
  const [godownType, setGodownType] = useState('Warehouse');
  const [godownName, setGodownName] = useState('');
  const [phoneNo, setPhoneNo] = useState('');
  const [emailId, setEmailId] = useState('');
  const [gstin, setGstin] = useState('');
  const [godownPincode, setGodownPincode] = useState('');
  const [godownAddress, setGodownAddress] = useState('');

  // Stock Transfer Form State
  const [transferDate, setTransferDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [fromGodown, setFromGodown] = useState('Main Godown');
  const [toGodown, setToGodown] = useState('Select');
  const [selectedItemName, setSelectedItemName] = useState('');
  const [quantityToTransfer, setQuantityToTransfer] = useState('');
  const [transferItemsList, setTransferItemsList] = useState([]);

  // Available items list for transfer dropdown dynamically from itemsStorage and catalog
  const sampleItems = React.useMemo(() => {
    const products = itemsStorage.getProducts() || [];
    const itemsMap = new Map();

    // 1. Add real products from itemsStorage
    products.forEach((p) => {
      if (!p || !p.name) return;
      const stockInThisGodown = typeof itemsStorage.getProductStock === 'function'
        ? itemsStorage.getProductStock(p, fromGodown)
        : (Number(p.qty ?? p.stock ?? 0));
      itemsMap.set(p.name.toLowerCase(), {
        id: p.id,
        code: p.code || p.itemCode || 'ITM-001',
        name: p.name,
        availableQty: stockInThisGodown,
      });
    });

    // 2. Add catalog items if not already present
    try {
      const catalog = getCatalogItemsForGodown(fromGodown, { onlyInStock: false }) || [];
      catalog.forEach((p) => {
        if (!p || !p.name) return;
        const key = p.name.toLowerCase();
        if (!itemsMap.has(key)) {
          itemsMap.set(key, {
            id: p.id,
            code: p.code || 'ITM-001',
            name: p.name,
            availableQty: p.stockInGodown ?? p.stock ?? 0,
          });
        }
      });
    } catch {}

    return Array.from(itemsMap.values());
  }, [godowns, fromGodown]);

  // Open Modal Helpers
  const handleOpenAddModal = () => {
    setEditingGodown(null);
    setGodownType('Warehouse');
    setGodownName('');
    setPhoneNo('');
    setEmailId('');
    setGstin('');
    setGodownPincode('');
    setGodownAddress('');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (godown) => {
    setEditingGodown(godown);
    setGodownType(godown.type || 'Warehouse');
    setGodownName(godown.name || '');
    setPhoneNo(godown.phone || '');
    setEmailId(godown.email || '');
    setGstin(godown.gstin || '');
    setGodownPincode(godown.pincode || '');
    setGodownAddress(godown.address || '');
    setIsModalOpen(true);
  };

  // Save Godown Handler
  const handleSaveGodown = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!godownName.trim()) {
      alert('Please enter a Godown Name');
      return;
    }

    if (gstin && gstin.trim() && !isValidGstin(gstin)) {
      alert(`Invalid GSTIN format: "${gstin}". GSTIN must be exactly 15 characters matching the GSTIN pattern (e.g. 29AABCU9603R1ZM).`);
      return;
    }

    let updated;
    if (editingGodown) {
      const godownRecord = {
        ...editingGodown,
        type: godownType,
        name: godownName,
        phone: phoneNo,
        email: emailId,
        gstin,
        pincode: godownPincode,
        address: godownAddress,
      };
      updated = await itemsStorage.saveGodown(godownRecord);
    } else {
      const newGodown = {
        type: godownType,
        name: godownName,
        phone: phoneNo,
        email: emailId,
        gstin,
        pincode: godownPincode,
        address: godownAddress,
        isDefault: false,
      };
      updated = await itemsStorage.saveGodown(newGodown);
    }

    setGodowns(updated);
    setIsModalOpen(false);
  };

  const handleDeleteGodown = async (id) => {
    if (confirm('Are you sure you want to delete this godown?')) {
      const updated = await itemsStorage.deleteGodown(id);
      setGodowns(updated);
    }
  };

  const handleCompleteTransfer = async () => {
    if (transferItemsList.length === 0) return;
    if (fromGodown === toGodown) {
      alert('Source and destination godowns cannot be the same');
      return;
    }

    const fromG = (godowns || []).find((g) => g.name === fromGodown);
    const toG = (godowns || []).find((g) => g.name === toGodown);

    const transferRecord = {
      transferNo: `TRF-${Date.now().toString().slice(-4)}`,
      date: transferDate,
      fromGodown,
      toGodown,
      fromGodownId: fromG?.id,
      toGodownId: toG?.id,
      items: transferItemsList,
      totalItems: transferItemsList.length,
      status: 'Completed',
    };

    // Apply stock transfer in itemsStorage & backend
    await itemsStorage.saveGodownTransfer(transferRecord);

    transferItemsList.forEach((itm) => {
      itemsStorage.transferStock(itm.name, fromGodown, toGodown, itm.transferQty);
    });

    alert(`Stock Transfer ${transferRecord.transferNo} recorded successfully!`);
    setTransferItemsList([]);
    setViewMode('manage');
  };

  // Stock Transfer Handlers
  const handleAddTransferItem = () => {
    if (!selectedItemName) return alert('Please select an item');
    if (!quantityToTransfer || parseFloat(quantityToTransfer) <= 0) {
      return alert('Please enter a valid quantity');
    }

    const itemObj = sampleItems.find((i) => i.name === selectedItemName) || {
      code: 'ITM-001',
      name: selectedItemName,
      availableQty: 100,
    };

    const maxAvail = itemObj.availableQty !== undefined ? Number(itemObj.availableQty) : 100;
    if (parseFloat(quantityToTransfer) > maxAvail && maxAvail > 0) {
      return alert(`Transfer quantity cannot exceed available quantity (${maxAvail})`);
    }

    const newItem = {
      id: Date.now(),
      itemId: itemObj.id,
      code: itemObj.code,
      name: itemObj.name,
      availableQty: itemObj.availableQty,
      transferQty: Math.min(parseFloat(quantityToTransfer), maxAvail > 0 ? maxAvail : parseFloat(quantityToTransfer)),
    };

    setTransferItemsList((prev) => [...prev, newItem]);
    setSelectedItemName('');
    setQuantityToTransfer('');
  };

  const handleRemoveTransferItem = (id) => {
    setTransferItemsList((prev) => prev.filter((i) => i.id !== id));
  };

  const InfoTag = () => (
    <Info className="w-3.5 h-3.5 text-slate-400 hover:text-slate-600 cursor-pointer inline ml-1" />
  );

  const filteredGodowns = godowns.filter((g) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      g.name?.toLowerCase().includes(term) ||
      g.type?.toLowerCase().includes(term) ||
      g.phone?.toLowerCase().includes(term) ||
      g.email?.toLowerCase().includes(term) ||
      g.address?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="flex-1 bg-slate-100/60 flex flex-col font-sans overflow-hidden">
      {/* Top Search & Actions Bar */}
      <TopNavbar
        searchValue={searchTerm}
        onSearchChange={(e) => setSearchTerm(e.target.value)}
        searchPlaceholder="Search Godowns..."
        onNavigateToSale={onNavigateToCreateSale}
      />

      {/* ----------------- VIEW MODE 1: MANAGE GODOWNS ----------------- */}
      {viewMode === 'manage' && (
        <div className="flex-1 flex flex-col overflow-y-auto">
          {/* Sub Title Bar with Action Buttons */}
          <div className="px-3 sm:px-6 pt-3 shrink-0">
          <PageSectionHeader
            icon={Warehouse}
            title="Manage Godowns"
            description="Manage godowns (warehouses) and the stock held at each location."
            actions={<>
              <button
                type="button"
                onClick={() => setViewMode('transfer')}
                className="bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100 font-bold text-xs px-3.5 py-1.5 rounded-md transition flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Transfer Stock</span>
              </button>
              <button
                type="button"
                onClick={handleOpenAddModal}
                className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-4 py-1.5 rounded-md shadow-xs transition flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Godown</span>
              </button>
            </>}
          />
          </div>

          <div className="p-6 space-y-4">  
            {/* Main Godown Status Card */}
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex items-center justify-between shadow-2xs">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-800">
                  Main Godown
                </span>
                <InfoTag />
                <span className="bg-amber-100 text-amber-800 text-[10px] font-extrabold px-2 py-0.5 rounded-full border border-amber-300">
                  MAIN GODOWN
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleOpenEditModal(godowns[0])}
                className="text-sky-600 hover:text-sky-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            </div>

            {/* Godowns Display List / Empty State */}
            {godowns.filter((g) => !g.isDefault).length === 0 ? (
              /* EMPTY STATE */
              <div className="bg-white rounded-xl border border-slate-200 p-12 text-center flex flex-col items-center justify-center space-y-4 shadow-2xs min-h-[45vh]">
                <div className="relative w-24 h-24 bg-sky-100 rounded-full flex items-center justify-center border border-sky-200 shadow-xs mb-1">
                  <Store className="w-10 h-10 text-sky-500" />
                  <Sparkles className="w-4 h-4 text-amber-400 absolute top-2 right-2 animate-bounce" />
                </div>

                <div className="space-y-1 max-w-sm">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Your godown list will appear here!
                  </h3>
                  <p className="text-xs text-slate-500 font-medium leading-relaxed">
                    Add your godowns and start transferring stock from one godown to another.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleOpenAddModal}
                  className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-6 py-2.5 rounded-full shadow-md transition transform active:scale-95 cursor-pointer flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add your first Godown</span>
                </button>
              </div>
            ) : (
              /* CREATED GODOWNS LIST */
              <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="p-3.5 border-b border-slate-200 font-bold text-xs text-slate-800 bg-slate-50 flex items-center justify-between">
                  <span>All Godowns ({filteredGodowns.length} of {godowns.length})</span>
                  {searchTerm && (
                    <span className="text-[11px] font-normal text-slate-500">
                      Filtering by: "{searchTerm}"
                    </span>
                  )}
                </div>
                {filteredGodowns.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No godowns match "{searchTerm}"
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {filteredGodowns.map((g) => (
                    <div
                      key={g.id}
                      className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50 transition"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 text-sm">
                            {g.name}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                            {g.type}
                          </span>
                        </div>
                        <p className="text-slate-500 text-[11px]">
                          Phone: {g.phone || 'N/A'} | Email: {g.email || 'N/A'}
                        </p>
                        {g.address && (
                          <p className="text-slate-500 text-[11px]">
                            Address: {g.address} ({g.pincode})
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(g)}
                          className="p-1.5 text-slate-600 hover:text-sky-600 rounded hover:bg-slate-100 transition cursor-pointer"
                          title="Edit Godown"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {!g.isDefault && (
                          <button
                            type="button"
                            onClick={() => handleDeleteGodown(g.id)}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-slate-100 transition cursor-pointer"
                            title="Delete Godown"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

        

      {/* ----------------- VIEW MODE 2: STOCK TRANSFER ----------------- */}
      {viewMode === 'transfer' && (
        <div className="flex-1 flex flex-col overflow-y-auto">
          {/* Sub Title Bar with Back to Manage Godowns */}
          <div className="px-3 sm:px-6 pt-3 shrink-0">
          <PageSectionHeader
            icon={ArrowLeftRight}
            title="Stock Transfer"
            description="Move stock between godowns and keep every location accurate."
            actions={<>
            <button
              type="button"
              onClick={() => setViewMode('manage')}
              className="bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100 font-bold text-xs px-4 py-1.5 rounded-full transition cursor-pointer"
            >
              Manage Godowns
            </button>
            </>}
          />
          </div>

          <div className="p-6 space-y-4">
            {/* Transfer Control Form Bar  */}
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-wrap items-center gap-4 shadow-2xs text-xs">
              {/* Transfer Date */}
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-500">
                  Transfer Date
                </label>
                <div className="relative w-36">
                  <input
                    type="date"
                    value={transferDate}
                    onChange={(e) => setTransferDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none"
                  />
                  {/* <Calendar className="w-3.5 h-3.5 text-sky-500 absolute right-2 top-2 pointer-events-none" /> */}
                </div>
              </div>

              {/* From Godown */}
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-500">
                  From
                </label>
                <select
                  value={fromGodown}
                  onChange={(e) => setFromGodown(e.target.value)}
                  className="bg-white border border-slate-300 rounded px-3 py-1.5 text-xs font-bold text-slate-800 outline-none cursor-pointer min-w-[130px]"
                >
                  {godowns.map((g) => (
                    <option key={g.id} value={g.name}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-4  text-slate-400">
                <ArrowRight className="w-4 h-4" />
              </div>

              {/* To Godown */}
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-500">
                  To
                </label>
                <select
                  value={toGodown}
                  onChange={(e) => {
                    if (e.target.value === 'ADD_NEW') {
                      handleOpenAddModal();
                    } else {
                      setToGodown(e.target.value);
                    }
                  }}
                  className="bg-white border border-sky-400 rounded px-3 py-1.5 text-xs font-bold text-sky-600 outline-none cursor-pointer min-w-[140px]"
                >
                  <option value="Select">+ Add Godown</option>
                  {godowns.map((g) => (
                    <option key={g.id} value={g.name}>
                      {g.name}
                    </option>
                  ))}
                  <option value="ADD_NEW">+ Create New Godown</option>
                </select>
              </div>

              {/* Item Name */}
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-500">
                  Item Name
                </label>
                <div className="relative w-48">
                  <select
                    value={selectedItemName}
                    onChange={(e) => setSelectedItemName(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded px-3 py-1.5 text-xs text-slate-800 outline-none cursor-pointer appearance-none pr-8 font-medium"
                  >
                    <option value="">Select item</option>
                    {sampleItems.map((item) => (
                      <option key={item.code} value={item.name}>
                        {item.name} (Qty: {item.availableQty})
                      </option>
                    ))}
                  </select>
                  <Barcode className="w-4 h-4 text-sky-500 absolute right-2 top-1.5 pointer-events-none" />
                </div>
              </div>

              {/* Quantity To Transfer */}
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-500">
                  Quantity To Transfer
                </label>
                {(() => {
                  const selObj = sampleItems.find((i) => i.name === selectedItemName);
                  const maxAvail = selObj?.availableQty;
                  return (
                    <input
                      type="number"
                      min="0"
                      max={maxAvail}
                      placeholder={maxAvail !== undefined ? `Max: ${maxAvail}` : 'e.g., 25'}
                      value={quantityToTransfer}
                      onChange={(e) => {
                        let val = e.target.value;
                        if (val !== '' && maxAvail !== undefined) {
                          const num = parseFloat(val);
                          if (!isNaN(num) && num > maxAvail) {
                            val = String(maxAvail);
                          }
                        }
                        setQuantityToTransfer(val);
                      }}
                      title={maxAvail !== undefined ? `Available: ${maxAvail}` : undefined}
                      className="bg-white border border-slate-300 rounded px-3 py-1.5 text-xs font-medium text-slate-800 outline-none w-32"
                    />
                  );
                })()}
              </div>

              {/* Add Item Button */}
              <div className="pt-4">
                <button
                  type="button"
                  onClick={handleAddTransferItem}
                  className="bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs px-4 py-1.5 rounded-md transition cursor-pointer"
                >
                  Add Item
                </button>
              </div>
            </div>

            {/* Transfer Items Table */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100/70 border-b border-slate-200 text-slate-500 font-bold text-[11px]">
                    <th className="p-3 w-10 text-center">#</th>
                    <th className="p-3">
                      <div className="flex items-center gap-1 cursor-pointer">
                        <span>ITEM CODE</span>
                        <Filter className="w-3 h-3 text-slate-400" />
                      </div>
                    </th>
                    <th className="p-3">
                      <div className="flex items-center gap-1 cursor-pointer">
                        <span>ITEM NAME</span>
                        <Filter className="w-3 h-3 text-slate-400" />
                      </div>
                    </th>
                    <th className="p-3 text-center">
                      <div className="flex items-center justify-center gap-1 cursor-pointer">
                        <span>AVAILABLE QTY</span>
                        <Filter className="w-3 h-3 text-slate-400" />
                      </div>
                    </th>
                    <th className="p-3 text-center">
                      <div className="flex items-center justify-center gap-1 cursor-pointer">
                        <span>QUANTITY TO TRANSFER</span>
                        <Filter className="w-3 h-3 text-slate-400" />
                      </div>
                    </th>
                    <th className="p-3 text-center">ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {transferItemsList.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="p-12 text-center">
                        {/* EMPTY STATE TABLE  */}
                        <div className="flex flex-col items-center justify-center space-y-3 max-w-sm mx-auto">
                          <div className="w-16 h-16 bg-sky-100 rounded-full flex items-center justify-center border border-sky-200 shadow-xs mb-1">
                            <Layers className="w-8 h-8 text-sky-500" />
                          </div>
                          <h3 className="text-sm font-extrabold text-slate-900">
                            Your selected items will appear here
                          </h3>
                          <p className="text-xs text-slate-500 font-medium">
                            Select items and transfer inventory from one godown to another easily!
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    transferItemsList.map((item, idx) => (
                      <tr key={item.id} className="hover:bg-slate-50 border-b border-slate-100">
                        <td className="p-3 text-center font-bold text-slate-600">
                          {idx + 1}
                        </td>
                        <td className="p-3 font-mono text-slate-700">
                          {item.code}
                        </td>
                        <td className="p-3 font-bold text-slate-900">
                          {item.name}
                        </td>
                        <td className="p-3 text-center font-semibold text-slate-700">
                          {item.availableQty}
                        </td>
                        <td className="p-3 text-center font-extrabold text-blue-600 text-sm">
                          {item.transferQty}
                        </td>
                        <td className="p-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveTransferItem(item.id)}
                            className="text-slate-400 hover:text-red-600 p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Transfer Confirmation Footer */}
            {transferItemsList.length > 0 && (
              <div className="mt-4 flex items-center justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                <div className="text-xs text-slate-600 font-semibold">
                  Items to Transfer: <span className="font-extrabold text-[#753c8d]">{transferItemsList.length}</span> ({fromGodown} → {toGodown})
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setTransferItemsList([]);
                      setViewMode('manage');
                    }}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-md transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleCompleteTransfer}
                    className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-6 py-2 rounded-md shadow-sm transition cursor-pointer"
                  >
                    Confirm &amp; Transfer Stock
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ----------------- MODAL: ADD / EDIT GODOWN ----------------- */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-300 w-full max-w-lg overflow-hidden my-auto font-sans">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-white">
              <h2 className="text-base font-extrabold text-slate-900">
                {editingGodown ? 'Edit Godown' : 'Add Godown'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveGodown} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Godown Type */}
                <div>
                  <label className="block text-[11px] font-semibold text-rose-600 mb-1">
                    Godown Type *
                  </label>
                  <select
                    value={godownType}
                    onChange={(e) => setGodownType(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-slate-400 cursor-pointer"
                  >
                    <option value="Select">Select</option>
                    <option value="Warehouse">Warehouse</option>
                    <option value="Store">Store</option>
                    <option value="Retail Shop">Retail Shop</option>
                    <option value="Transit Godown">Transit Godown</option>
                  </select>
                </div>

                {/* Godown Name */}
                <div>
                  <label className="block text-[11px] font-semibold text-rose-600 mb-1">
                    Godown Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Enter Godown Name"
                    value={godownName}
                    onChange={(e) => setGodownName(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-slate-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Phone No */}
                <div>
                  <label className="block text-[11px] font-semibold text-rose-600 mb-1">
                    Phone No *
                  </label>
                  <input
                    type="text"
                    inputMode="tel"
                    required
                    placeholder="+91 Phone No. (or 10 digits)"
                    value={phoneNo}
                    maxLength={getPhoneMaxLength(phoneNo)}
                    onChange={(e) => setPhoneNo(formatPhoneInput(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-slate-400"
                  />
                </div>

                {/* Email ID */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Email ID
                  </label>
                  <input
                    type="email"
                    placeholder="Email ID"
                    value={emailId}
                    onChange={(e) => setEmailId(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-slate-400"
                  />
                </div>
              </div>

              {/* Subheader: More Information */}
              <div className="pt-2 border-t border-slate-200">
                <h3 className="font-bold text-slate-800 text-xs mb-3">
                  More Information
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-3">
                    {/* GSTIN */}
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        GSTIN
                      </label>
                      <input
                        type="text"
                        placeholder="15-character GSTIN (e.g. 29AABCU9603R1ZM)"
                        maxLength={GSTIN_MAX_LENGTH}
                        value={gstin}
                        onChange={(e) => setGstin(formatGstinInput(e.target.value))}
                        className={`w-full bg-white border rounded px-3 py-2 text-xs font-mono font-medium outline-none uppercase ${
                          gstin && !isValidGstin(gstin)
                            ? 'border-amber-400 focus:border-rose-500 text-slate-900 bg-amber-50/20'
                            : 'border-slate-300 focus:border-slate-400 text-slate-800'
                        }`}
                      />
                      {gstin && !isValidGstin(gstin) && (
                        <span className="text-[10px] text-amber-600 mt-1 block">
                          {gstin.length < GSTIN_MAX_LENGTH
                            ? `GSTIN must be 15 characters (${gstin.length}/${GSTIN_MAX_LENGTH})`
                            : 'Invalid GSTIN pattern (e.g. 29AABCU9603R1ZM)'}
                        </span>
                      )}
                    </div>

                    {/* Godown Pincode */}
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Godown Pincode
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="Godown Pincode"
                        value={godownPincode}
                        maxLength={6}
                        onChange={(e) => setGodownPincode(formatPincodeInput(e.target.value))}
                        className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-slate-400"
                      />
                    </div>
                  </div>

                  {/* Godown Address */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Godown Address
                    </label>
                    <textarea
                      rows={4}
                      placeholder="Enter Address"
                      value={godownAddress}
                      onChange={(e) => setGodownAddress(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded p-2.5 text-xs text-slate-800 outline-none focus:border-slate-400 resize-none h-[104px]"
                    />
                  </div>
                </div>
              </div>

              {/* Modal Action Buttons */}
              <div className="pt-4 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs px-5 py-2 rounded-full border border-slate-300 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-7 py-2 rounded-full shadow-md transition transform active:scale-95 cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
