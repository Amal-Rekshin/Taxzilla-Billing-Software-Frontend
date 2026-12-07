import {
  CheckCircle2,
  Plus,
  Search,
  Sparkles,
  TrendingUp,
  Truck,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import salesStorage from '../../../utils/salesStorage';
import useFirmScopedCollection from '../../../hooks/useFirmScopedCollection';
import useOtherFirmGuard from '../../../hooks/useOtherFirmGuard';
import FirmFilter, { FirmFilterStatus } from '../../common/FirmFilter';
import settingsStorage from '../../../utils/settingsStorage';
import CommonTableRowActions from '../../common/CommonTableRowActions';
import DataPagination from '../../common/DataPagination';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function DeliveryChallanView({
  onNavigateToCreateSale,
  onNavigateToCreatePurchase,
  onNavigateToCreateDeliveryChallan,
  onNavigateToSettings,
  transactions = []
}) {
  const [searchTerm, setSearchTerm] = useState('');
  // Firm filter: the active firm (default) reads salesStorage; All Firms / another firm loads that scope from the server.
  const [localChallans, setLocalChallans, isLoadingChallans, challansError, firmFilter] = useFirmScopedCollection(
    () => salesStorage.getDeliveryChallans(),
    [salesStorage.KEYS.DELIVERY_CHALLANS],
    null,
    'sales',
  );
  // Rows of another firm (All Firms / other-firm view) open only after switching the active firm to it.
  const { guard: guardFirm, dialog: firmSwitchDialog } = useOtherFirmGuard();
  const [printAmount, setPrintAmount] = useState(() => settingsStorage.getSetting('printAmountDeliveryChallan', false));
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    const unsub = settingsStorage.subscribe((s) => {
      if (s && s.printAmountDeliveryChallan !== undefined) {
        setPrintAmount(s.printAmountDeliveryChallan);
      }
    });
    return unsub;
  }, []);

  const challanList = useMemo(() => {
    return transactions && transactions.length > 0 ? transactions : localChallans;
  }, [transactions, localChallans]);

  const filteredChallans = useMemo(() => {
    if (!searchTerm.trim()) return challanList;
    const term = searchTerm.toLowerCase();
    return challanList.filter(
      (c) =>
        c.partyName?.toLowerCase().includes(term) ||
        c.challanNo?.toLowerCase().includes(term) ||
        c.vehicleNo?.toLowerCase().includes(term) ||
        c.status?.toLowerCase().includes(term)
    );
  }, [challanList, searchTerm]);

  const totalItemsCount = filteredChallans.length;
  const totalPages = pageSize === 'all' ? 1 : Math.ceil(totalItemsCount / Number(pageSize)) || 1;

  const paginatedChallans = useMemo(() => {
    if (pageSize === 'all') return filteredChallans;
    const start = (currentPage - 1) * Number(pageSize);
    return filteredChallans.slice(start, start + Number(pageSize));
  }, [filteredChallans, currentPage, pageSize]);

  const handleDeleteChallan = async (id, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    if (window.confirm('Are you sure you want to delete this delivery challan?')) {
      const updated = await salesStorage.deleteDeliveryChallan(id);
      setLocalChallans(updated);
    }
  };

  const handleConvertToSale = (row) => {
    const conversionData = {
      party: row.partyName || row.party,
      customerName: row.partyName || row.party,
      billingName: row.partyName || row.party,
      phoneNo: row.phone || '',
      poNo: row.challanNo || `DC-${row.id}`,
      challanNo: row.challanNo,
      vehicleNo: row.vehicleNo,
      date: row.date,
      total: row.total || row.totalAmount,
      rows: row.rows || row.items || [],
      sourceDocType: 'challan',
      sourceDocId: row.id,
      isConversion: true,
    };
    if (onNavigateToCreateSale) {
      onNavigateToCreateSale(conversionData);
    } else {
      window.dispatchEvent(new CustomEvent('taxzilla_navigate', { detail: { route: 'create-sale', data: conversionData } }));
    }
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
        searchPlaceholder="Search Delivery Challans..."
        onNavigateToSale={onNavigateToCreateSale}
        onNavigateToPurchase={onNavigateToCreatePurchase}
        onNavigateToSettings={onNavigateToSettings}
      />

      {/* 2. Main Body Panel */}
      <div className="p-3 sm:p-4 md:p-6 space-y-4 max-w-[1920px] w-full mx-auto flex-1 flex flex-col">
        {/* Title & Action Row */}
        <PageSectionHeader
          icon={Truck}
          title="Delivery Challan"
          description="Track goods dispatched to customers and convert challans into invoices."
          actions={<>
          <button
            type="button"
            onClick={() => onNavigateToCreateDeliveryChallan && onNavigateToCreateDeliveryChallan(null)}
            className="flex items-center gap-1.5 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-5 py-2.5 rounded-full shadow-sm transition cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>Add Delivery Challan</span>
          </button>
          </>}
        />

        {/* Firm filter + dedicated responsive search input */}
        <div className="flex flex-wrap items-center gap-3">
          {firmSwitchDialog}
          <FirmFilterStatus loading={isLoadingChallans} error={challansError} />
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search Delivery Challans by Party, Challan No, Vehicle No..."
              className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 placeholder:text-slate-400 shadow-2xs focus:border-[#753c8d] focus:ring-1 focus:ring-[#753c8d]/20 transition outline-none"
            />
          </div>
        </div>

        {/* Content Box */}
        <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden flex flex-col flex-1">
          {/* Metric Card */}
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="bg-purple-50/40 border border-purple-100 rounded-lg p-3 w-full sm:w-72 shadow-2xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-500">
                  Total Challans ({filteredChallans.length})
                </span>
                <span className="bg-white border border-slate-200 text-slate-500 text-[10px] font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5 shadow-2xs">
                  <TrendingUp className="w-2.5 h-2.5 text-purple-600" />
                  <span className="text-[9px] font-semibold text-purple-600">Active</span>
                </span>
              </div>
              <p className="text-xl font-bold text-slate-900">
                ₹ {filteredChallans.reduce((acc, c) => acc + (parseFloat(c.total || c.totalAmount) || 0), 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </p>
              <div className="flex items-center gap-2 pt-1 text-[11px] font-medium text-slate-600">
                <span>Delivered: <strong className="text-emerald-700">{filteredChallans.filter(c => c.status === 'Delivered').length}</strong></span>
                <span className="text-slate-300">|</span>
                <span>In Transit: <strong className="text-sky-700">{filteredChallans.filter(c => c.status !== 'Delivered').length}</strong></span>
              </div>
            </div>
          </div>

          {filteredChallans.length > 0 ? (
            <>
              <div className="overflow-x-auto flex-1 min-w-0">
                <table className="w-full min-w-[760px] text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Challan No</th>
                      <th className="py-3 px-4">Party Name</th>
                      <th className="py-3 px-4">Vehicle / Transport No</th>
                      <th className="py-3 px-4">Due Date</th>
                      <th className="py-3 px-4 text-right">Total Value</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-center">PRINT / SHARE</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedChallans.map((row) => (
                      <tr
                        key={row.id}
                        onDoubleClick={() => guardFirm(row, () => onNavigateToCreateDeliveryChallan && onNavigateToCreateDeliveryChallan(row))}
                        className="hover:bg-purple-50/50 transition cursor-pointer select-none group"
                        title="Double-click to view and edit this challan"
                      >
                        <td className="py-3.5 px-4 text-slate-600 font-medium">{row.date}</td>
                        <td className="py-3.5 px-4 font-mono font-bold text-[#753c8d] group-hover:underline">
                          {row.challanNo}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-800">{row.partyName}</td>
                        <td className="py-3.5 px-4 text-slate-500 font-mono">{row.vehicleNo || '-'}</td>
                        <td className="py-3.5 px-4 text-slate-500">{row.dueDate || row.date}</td>
                        <td className="py-3.5 px-4 text-right font-bold text-slate-900">
                          {printAmount ? (
                            `₹ ${Number(row.total || row.totalAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                          ) : (
                            <span className="text-slate-400 font-normal italic text-[11px]" title="Amount display is disabled in General Settings">
                              — Hidden
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              row.status === 'Delivered'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-sky-100 text-sky-700'
                            }`}
                          >
                            {row.status || 'Delivered'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => guardFirm(row, () => handleConvertToSale(row))}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold transition cursor-pointer ${
                                row.status === 'Converted'
                                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                              }`}
                              title={row.status === 'Converted' ? 'Already converted' : 'Convert to Sale Invoice'}
                            >
                              <Sparkles className="w-3 h-3 text-emerald-600" />
                              <span>{row.status === 'Converted' ? 'Converted' : 'Convert'}</span>
                            </button>
                            <CommonTableRowActions
                              row={row}
                              docType="challan"
                              onConvertToSale={() => handleConvertToSale(row)}
                              onViewEdit={() => onNavigateToCreateDeliveryChallan && onNavigateToCreateDeliveryChallan(row)}
                              onDelete={(e) => handleDeleteChallan(row.id, e)}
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
                itemName="delivery challans"
                pageTotalSum={printAmount ? filteredChallans.reduce((acc, c) => acc + (parseFloat(c.total || c.totalAmount) || 0), 0) : null}
              />
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-50/40 my-auto">
              <div className="flex flex-col items-center justify-center space-y-4 max-w-md">
                <div className="relative flex items-center justify-center mb-3">
                  <div className="w-48 h-32 bg-sky-100/70 rounded-full absolute -z-0"></div>
                  <div className="relative z-10 flex flex-col items-center">
                    <div className="bg-white border-2 border-slate-800 rounded px-3 py-1 shadow-md mb-[-8px] z-20 flex flex-col items-center">
                      <span className="text-[10px] font-black text-slate-800 tracking-wider">CHALLAN</span>
                      <span className="text-[8px] font-bold text-emerald-500 border border-emerald-400 px-1 rounded-xs -mt-0.5">READY</span>
                    </div>
                    <div className="bg-emerald-100 border-2 border-slate-800 rounded-xl px-4 py-2.5 shadow-lg flex items-center gap-3 relative z-10">
                      <div className="w-8 h-8 rounded-full bg-emerald-500 flex items-center justify-center text-white">
                        <CheckCircle2 className="w-5 h-5 stroke-[2.5]" />
                      </div>
                      <Truck className="w-10 h-10 text-slate-800" />
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-600 font-medium max-w-xs leading-relaxed">
                  Make &amp; share delivery challan with your customers &amp; convert it to sale whenever you want.
                </p>

                <button
                  type="button" 
                  onClick={() => onNavigateToCreateDeliveryChallan && onNavigateToCreateDeliveryChallan(null)}
                  className="bg-theme-purple hover:bg-theme-purple-dark text-white font-bold text-xs px-6 py-2.5 rounded-md shadow-md hover:shadow-lg transition cursor-pointer mt-2" >
                  Add Your First Delivery Challan
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}