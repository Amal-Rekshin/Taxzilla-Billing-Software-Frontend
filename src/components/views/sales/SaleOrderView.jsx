import {
  ArrowRight,
  ClipboardCheck,
  ClipboardList,
  Edit2,
  Globe,
  Plus,
  Search,
  Sparkles,
  Store,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { formatDateDisplay } from '../../../utils/dateUtils';
import partiesStorage from '../../../utils/partiesStorage';
import salesStorage from '../../../utils/salesStorage';
import useFirmScopedCollection from '../../../hooks/useFirmScopedCollection';
import useOtherFirmGuard from '../../../hooks/useOtherFirmGuard';
import FirmFilter, { FirmFilterStatus } from '../../common/FirmFilter';
import { requireParty } from '../../../utils/partyValidation';
import CommonTableRowActions from '../../common/CommonTableRowActions';
import DataPagination from '../../common/DataPagination';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function SaleOrderView({ onNavigateToCreateSale, onNavigateToCreatePurchase, onNavigateToCreateSaleOrder }) {
  const { activeFirm } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('SALE_ORDERS'); // 'SALE_ORDERS' | 'ONLINE_ORDERS'
  // Firm filter: the active firm (default) reads salesStorage; All Firms / another firm loads that scope from the server.
  const [orderList, setOrderList, isLoadingOrders, ordersError, firmFilter] = useFirmScopedCollection(
    () => salesStorage.getSaleOrders(),
    [salesStorage.KEYS.SALE_ORDERS],
    null,
    'sales',
  );
  // Rows of another firm (All Firms / other-firm view) open only after switching the active firm to it.
  const { guard: guardFirm, dialog: firmSwitchDialog } = useOtherFirmGuard();
  const [showAddModal, setShowAddModal] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // New Order Form State
  const [newParty, setNewParty] = useState('');
  const [newTotal, setNewTotal] = useState('');
  const [newAdvance, setNewAdvance] = useState('');
  const [newDueDate, setNewDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return formatDateDisplay(d);
  });

  const filteredOrders = useMemo(() => {
    if (!searchTerm.trim()) return orderList;
    const term = searchTerm.toLowerCase();
    return orderList.filter(
      (o) =>
        o.partyName?.toLowerCase().includes(term) ||
        o.orderNo?.toLowerCase().includes(term) ||
        o.status?.toLowerCase().includes(term)
    );
  }, [orderList, searchTerm]);

  const totalItemsCount = filteredOrders.length;
  const totalPages = pageSize === 'all' ? 1 : Math.ceil(totalItemsCount / Number(pageSize)) || 1;

  const paginatedOrders = useMemo(() => {
    if (pageSize === 'all') return filteredOrders;
    const start = (currentPage - 1) * Number(pageSize);
    return filteredOrders.slice(start, start + Number(pageSize));
  }, [filteredOrders, currentPage, pageSize]);

  const handleDeleteOrder = (id, e) => {
    e.stopPropagation();
    if (window.confirm('Are you sure you want to delete this sale order?')) {
      const updated = salesStorage.deleteSaleOrder(id);
      setOrderList(updated);
    }
  };

  const handleConvertToSale = (row) => {
    const conversionData = {
      party: row.partyName || row.party,
      customerName: row.partyName || row.party,
      billingName: row.partyName || row.party,
      phoneNo: row.phone || '',
      poNo: row.orderNo || `SO-${row.id}`,
      orderNo: row.orderNo,
      date: row.date,
      total: row.total,
      advance: row.advance || 0,
      balance: row.balance !== undefined ? row.balance : row.total,
      rows: row.rows || row.items || [],
      sourceDocType: 'sale-order',
      sourceDocId: row.id,
      isConversion: true,
    };
    if (onNavigateToCreateSale) {
      onNavigateToCreateSale(conversionData);
    } else {
      window.dispatchEvent(new CustomEvent('taxzilla_navigate', { detail: { route: 'create-sale', data: conversionData } }));
    }
  };

  const handleCreateOrder = (e) => {
    e.preventDefault();
    // A customer is mandatory and must be an existing party of this firm (no "Cash Sale" default).
    const partyCheck = requireParty({ partyName: newParty, kind: 'customer' }, e.currentTarget);
    if (!partyCheck.ok) return;
    const tot = parseFloat(newTotal) || 0;
    const adv = parseFloat(newAdvance) || 0;
    const nextNum = orderList.length + 1;
    const newRecord = {
      id: Date.now(),
      orderNo: `SO-${String(nextNum).padStart(3, '0')}`,
      partyName: partyCheck.partyName,
      partyId: partyCheck.partyId,
      date: new Date().toLocaleDateString('en-GB'),
      dueDate: newDueDate,
      total: tot,
      advance: adv,
      balance: Math.max(0, tot - adv),
      status: adv >= tot && tot > 0 ? 'Completed' : 'Open',
      firm: activeFirm?.name || 'Main Branch',
      phone: '',
      itemsCount: 1,
    };
    const updated = salesStorage.saveSaleOrder(newRecord);
    setOrderList(updated);
    setShowAddModal(false);
    setNewParty('');
    setNewTotal('');
    setNewAdvance('');
  };

  return (
    <div className="flex-1 bg-slate-100/60 flex flex-col font-sans overflow-y-auto">
      {/* 1. Top App Header Bar */}
      <TopNavbar
        showSearch={false}
        searchValue={searchTerm}
        onSearchChange={(e) => {
          setSearchTerm(e.target.value);
          setCurrentPage(1);
        }}
        searchPlaceholder="Search Sale Orders..."
        onNavigateToSale={onNavigateToCreateSale}
        onNavigateToPurchase={onNavigateToCreatePurchase}
      />

      <div className="p-3 sm:p-4 md:p-6 space-y-4 max-w-[1920px] w-full mx-auto flex-1 flex flex-col">
        <PageSectionHeader
          icon={ClipboardCheck}
          title="Sale Orders"
          description="Take customer orders, track their status and convert them into invoices."
          tabs={[
            { id: 'SALE_ORDERS', label: 'Sale Orders', icon: ClipboardList, count: orderList.length },
            { id: 'ONLINE_ORDERS', label: 'Online Orders', icon: Globe },
          ]}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          tabsLabel="Order sources"
        />



        {/* 3. Main Content Area */}
        <div className="flex-1 flex flex-col">
          {activeTab === 'SALE_ORDERS' ? (
            <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden flex flex-col flex-1">
              {/* Header with Metric & Add Button */}
              <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="bg-purple-50/40 border border-purple-100 rounded-lg p-3 w-full sm:w-72 shadow-2xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-500">
                      Total Sale Orders ({filteredOrders.length})
                    </span>
                    <span className="bg-white border border-slate-200 text-slate-500 text-[10px] font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5 shadow-2xs">
                      <TrendingUp className="w-2.5 h-2.5 text-purple-600" />
                      <span className="text-[9px] font-semibold text-purple-600">Active</span>
                    </span>
                  </div>
                  <p className="text-xl font-bold text-slate-900">
                    ₹ {filteredOrders.reduce((acc, o) => acc + (parseFloat(o.total) || 0), 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </p>
                  <div className="flex items-center gap-2 pt-1 text-[11px] font-medium text-slate-600">
                    <span>Adv: <strong className="text-emerald-700">₹ {filteredOrders.reduce((acc, o) => acc + (parseFloat(o.advance) || 0), 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></span>
                    <span className="text-slate-300">|</span>
                    <span>Bal: <strong className="text-amber-700">₹ {filteredOrders.reduce((acc, o) => acc + (parseFloat(o.balance) || 0), 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></span>
                  </div>
                </div>

                {/* Firm filter + dedicated responsive search input */}
                <div className="flex flex-wrap items-center gap-3">
                  {firmSwitchDialog}
                  <FirmFilterStatus loading={isLoadingOrders} error={ordersError} />
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => {
                        setSearchTerm(e.target.value);
                        setCurrentPage(1);
                      }}
                      placeholder="Search Sale Orders by Party, Order No, Status..."
                      className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 placeholder:text-slate-400 shadow-2xs focus:border-[#753c8d] focus:ring-1 focus:ring-[#753c8d]/20 transition outline-none"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => (onNavigateToCreateSaleOrder ? onNavigateToCreateSaleOrder(null) : setShowAddModal(true))}
                    className="flex items-center justify-center gap-1.5 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-5 py-2.5 rounded-full shadow-sm transition cursor-pointer self-start sm:self-auto"
                  >
                    <Plus className="w-4 h-4 stroke-[3]" />
                    <span>Add Sale Order</span>
                  </button>
                </div>
              </div>

              {filteredOrders.length > 0 ? (
                <>
                  <div className="overflow-x-auto flex-1 min-w-0">
                    <table className="w-full min-w-[800px] text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                          <th className="py-3 px-4">Date</th>
                          <th className="py-3 px-4">Order No</th>
                          <th className="py-3 px-4">Party Name</th>
                          <th className="py-3 px-4">Due Date</th>
                          <th className="py-3 px-4 text-right">Total Amount</th>
                          <th className="py-3 px-4 text-right">Advance</th>
                          <th className="py-3 px-4 text-right">Balance</th>
                          <th className="py-3 px-4 text-center">Status</th>
                          <th className="py-3 px-4 text-center">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {paginatedOrders.map((row) => (
                          <tr
                            key={row.id}
                            onDoubleClick={() => guardFirm(row, () => (onNavigateToCreateSaleOrder ? onNavigateToCreateSaleOrder(row) : (onNavigateToCreateSale && onNavigateToCreateSale({ ...row, docNo: row.orderNo, party: row.partyName }))))}
                            className="hover:bg-purple-50/50 transition cursor-pointer select-none group"
                            title="Double-click to view and edit this sale order"
                          >
                            <td className="py-3.5 px-4 text-slate-600 font-medium">{row.date}</td>
                            <td className="py-3.5 px-4 font-mono font-bold text-[#753c8d] group-hover:underline">{row.orderNo}</td>
                            <td className="py-3.5 px-4 font-bold text-slate-800">{row.partyName}</td>
                            <td className="py-3.5 px-4 text-slate-500">{row.dueDate || row.date}</td>
                            <td className="py-3.5 px-4 text-right font-bold text-slate-900">
                              ₹ {Number(row.total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="py-3.5 px-4 text-right font-bold text-emerald-700">
                              ₹ {Number(row.advance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="py-3.5 px-4 text-right font-bold text-amber-700">
                              ₹ {Number(row.balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <span
                                className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${row.status === 'Completed'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-sky-100 text-sky-700'
                                  }`}
                              >
                                {row.status || 'Open'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => guardFirm(row, () => handleConvertToSale(row))}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold transition cursor-pointer ${row.status === 'Completed' || row.status === 'Converted'
                                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                    : 'text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200'
                                    }`}
                                  title={row.status === 'Completed' || row.status === 'Converted' ? 'Already converted' : 'Convert to Sale Invoice'}
                                >
                                  <Sparkles className="w-3 h-3 text-purple-600" />
                                  <span>{row.status === 'Completed' || row.status === 'Converted' ? 'Converted' : 'Convert'}</span>
                                </button>
                                <CommonTableRowActions
                                  row={row}
                                  docType="sale-order"
                                  onConvertToSale={() => handleConvertToSale(row)}
                                  onViewEdit={() => (onNavigateToCreateSaleOrder ? onNavigateToCreateSaleOrder(row) : setShowAddModal(true))}
                                  onDelete={(e) => handleDeleteOrder(row.id, e)}
                                />
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Standard Taxzilla Responsive DataPagination */}
                  <DataPagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    pageSize={pageSize}
                    totalItems={totalItemsCount}
                    onPageChange={setCurrentPage}
                    onPageSizeChange={(sz) => {
                      setPageSize(sz);
                      setCurrentPage(1);
                    }}
                    itemName="sale orders"
                    pageTotalSum={filteredOrders.reduce((acc, o) => acc + (parseFloat(o.total) || 0), 0)}
                  />
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-12 text-center my-auto">
                  <p className="text-xs text-slate-400 mb-4">No sale orders found.</p>
                  <button
                    type="button"
                    onClick={() => (onNavigateToCreateSaleOrder ? onNavigateToCreateSaleOrder(null) : setShowAddModal(true))}
                    className="bg-theme-purple hover:bg-theme-purple-dark text-white font-bold text-xs px-6 py-2.5 rounded-md shadow transition cursor-pointer"
                  >
                    Add Your First Sale Order
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center my-auto">
              <div className="relative mb-4 flex items-center justify-center">
                <div className="w-36 h-28 bg-teal-50/80 rounded-full absolute -z-0"></div>
                <div className="relative z-10 flex flex-col items-center space-y-2">
                  <div className="bg-amber-100/80 border border-amber-200 rounded-lg p-2.5 w-32 shadow-xs flex items-center gap-2">
                    <div className="w-6 h-6 rounded bg-rose-400 flex items-center justify-center text-white text-[10px] font-bold">
                      📦
                    </div>
                    <div className="space-y-1 flex-1">
                      <div className="w-full h-1.5 bg-amber-300/80 rounded"></div>
                      <div className="w-1/2 h-1 bg-amber-200 rounded"></div>
                    </div>
                  </div>
                  <div className="bg-teal-100/90 border border-teal-200 rounded-lg p-2.5 w-36 shadow-md flex items-center gap-2 -mt-1">
                    <div className="w-7 h-7 rounded bg-amber-500 flex items-center justify-center text-white text-xs font-bold">
                      🛒
                    </div>
                    <div className="space-y-1 flex-1">
                      <div className="w-full h-1.5 bg-teal-400 rounded"></div>
                      <div className="w-2/3 h-1 bg-teal-300 rounded"></div>
                    </div>
                  </div>
                </div>
              </div>
              <h3 className="text-sm font-bold text-slate-800 tracking-tight">No Online Orders</h3>
              <p className="text-xs text-slate-400 mt-1 mb-4">Create your online store to get orders online</p>
              <button
                type="button"
                className="flex items-center gap-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-6 py-2.5 rounded-full shadow transition cursor-pointer"
              >
                <Store className="w-4 h-4" />
                <span>Create Store</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* QUICK ADD SALE ORDER MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 font-sans">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800">New Sale Order</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateOrder} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Customer / Party Name</label>
                <input
                  type="text"
                  list="sale-order-parties"
                  data-party-field="customer"
                  aria-required="true"
                  placeholder="e.g. Apex Traders"
                  value={newParty}
                  onChange={(e) => setNewParty(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs outline-none focus:border-purple-600"
                  required
                />
                <datalist id="sale-order-parties">
                  {partiesStorage.getParties().map((p) => (
                    <option key={p.id || p.name} value={p.name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Total Order Value (₹)</label>
                <input
                  type="number"
                  placeholder="0.00"
                  value={newTotal}
                  onChange={(e) => setNewTotal(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs outline-none focus:border-purple-600"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Advance Received (₹)</label>
                <input
                  type="number"
                  placeholder="0.00"
                  value={newAdvance}
                  onChange={(e) => setNewAdvance(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs outline-none focus:border-purple-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Due / Delivery Date</label>
                <input
                  type="text"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs outline-none focus:border-purple-600"
                />
              </div>
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-600 font-semibold rounded-lg hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold px-5 py-2 rounded-lg shadow-sm transition"
                >
                  Save Order
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
