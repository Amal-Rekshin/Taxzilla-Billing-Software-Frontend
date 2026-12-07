import { Check, ChevronDown, Filter, Plus, MapPin } from 'lucide-react';
import React, { useState } from 'react';
import { formatPhoneInput, getPhoneMaxLength } from '../../../utils/validationUtils';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function TrackSalesmenView({ onEnableSync, onNavigateToCreateSale, onNavigateToCreatePurchase }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [syncEnabled, setSyncEnabled] = useState(true); // Default enabled so user can immediately use and filter
  const [performanceFilter, setPerformanceFilter] = useState('ALL');
  const [periodFilter, setPeriodFilter] = useState('This Month');

  const [salesmen, setSalesmen] = useState(() => {
    try {
      const raw = sessionStorage.getItem('taxzilla_salesmen');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const [showAddModal, setShowAddModal] = useState(false);
  const [newSalesman, setNewSalesman] = useState({ name: '', phone: '', commissionRate: '5' });

  const handleAddSalesman = (e) => {
    e.preventDefault();
    if (!newSalesman.name) return;
    const salesmanObj = {
      id: Date.now(),
      name: newSalesman.name,
      phone: newSalesman.phone || '',
      salesCount: 0,
      totalSales: '₹ 0.00',
      rawSales: 0,
      commission: '₹ 0.00',
      status: 'New'
    };
    const updated = [...salesmen, salesmanObj];
    setSalesmen(updated);
    try {
      sessionStorage.setItem('taxzilla_salesmen', JSON.stringify(updated));
    } catch {}
    setNewSalesman({ name: '', phone: '', commissionRate: '5' });
    setShowAddModal(false);
  };

  const filteredSalesmen = salesmen.filter((s) => {
    // 1. Performance Tier Filter
    if (performanceFilter === 'TOP' && s.rawSales < 100000) return false;
    if (performanceFilter === 'MODERATE' && (s.rawSales < 30000 || s.rawSales >= 100000)) return false;
    if (performanceFilter === 'LOW' && s.rawSales >= 30000) return false;
    if (performanceFilter === 'ZERO' && s.rawSales > 0) return false;

    // 2. Search Term Filter
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      const match = s.name.toLowerCase().includes(q) || s.phone.includes(q) || s.totalSales.toLowerCase().includes(q);
      if (!match) return false;
    }

    return true;
  });

  const isFiltered = performanceFilter !== 'ALL' || searchTerm.trim() !== '' || periodFilter !== 'This Month';

  return (
    <div className="flex-1 bg-white flex flex-col font-sans min-h-screen">
      {/* Top Navbar */}
      <TopNavbar
        searchValue={searchTerm}
        onSearchChange={(e) => setSearchTerm(e.target.value)}
        searchPlaceholder="Search Salesmen by Name, Phone..."
        onNavigateToSale={onNavigateToCreateSale}
        onNavigateToPurchase={onNavigateToCreatePurchase}
      />

      {/* View Title */}
      <div className="px-3 sm:px-8 pt-3 shrink-0">
      <PageSectionHeader
        icon={MapPin}
        title="Track Your Salesmen"
        description="See where your sales team is and how their visits and orders are going."
      />
      </div>

      {!syncEnabled ? (
        /* Sync Disabled Empty Screen */
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-white">
          <div className="relative mb-6">
            {/* Custom Sun/Router Yellow Graphic */}
            <div className="w-36 h-36 rounded-full bg-amber-100 flex items-center justify-center relative overflow-hidden shadow-inner">
              <div className="w-28 h-28 rounded-full bg-amber-200/60 flex items-center justify-center">
                <div className="w-20 h-10 bg-amber-600 rounded-t-xl relative flex items-center justify-center shadow-md">
                  {/* Antennas */}
                  <div className="absolute -top-4 left-4 w-1 h-5 bg-amber-700 rounded-full rotate-[-15deg]"></div>
                  <div className="absolute -top-4 right-4 w-1 h-5 bg-amber-700 rounded-full rotate-[15deg]"></div>
                  {/* WiFi Arcs */}
                  <div className="w-8 h-8 border-2 border-white border-b-0 rounded-full -mt-2"></div>
                </div>
              </div>
            </div>
          </div>

          <h2 className="text-lg font-bold text-slate-800 mb-2">Sync Disabled</h2>
          <p className="text-xs text-slate-500 max-w-sm leading-relaxed mb-6">
            Your Sync is disabled.<br />
            Data sharing is not possible without Sync. Please enable sync and return to this screen
          </p>

          <button
            onClick={() => setSyncEnabled(true)}
            className="px-6 py-2.5 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-full shadow-md transition cursor-pointer active:scale-95"
          >
            Enable Sync
          </button>
        </div>
      ) : (
        /* Sync Enabled Dashboard View */
        <div className="flex-1 p-8 bg-slate-50">
          <div className="max-w-5xl mx-auto bg-white border border-slate-200 rounded-lg shadow-sm p-6 space-y-6">
            {/* Top Toolbar with sync status & Add button */}
            <div className="flex flex-wrap justify-between items-center border-b border-slate-200 pb-4 gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 mb-1">
                  <Check className="w-3.5 h-3.5" /> Sync Enabled
                </span>
                <p className="text-xs text-slate-500">Salesmen tracking active. Track individual sales performance & commissions.</p>
              </div>
              <button
                onClick={() => setShowAddModal(true)}
                className="px-4 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-lg shadow-sm transition flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Salesman
              </button>
            </div>

            {/* Filter Controls Bar */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-bold text-slate-600 flex items-center gap-1">
                  <Filter className="w-3.5 h-3.5 text-slate-500" /> Filter:
                </span>

                {/* Period Filter */}
                <div className="relative">
                  <select
                    value={periodFilter}
                    onChange={(e) => setPeriodFilter(e.target.value)}
                    className="appearance-none bg-white border border-slate-300 font-bold text-slate-800 text-xs py-1.5 pl-3 pr-8 rounded-md focus:outline-none cursor-pointer"
                  >
                    <option value="This Month">This Month</option>
                    <option value="Last Month">Last Month</option>
                    <option value="This Quarter">This Quarter</option>
                    <option value="All Time">All Time</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-2.5 text-slate-500 pointer-events-none" />
                </div>

                {/* Performance Tier Filter */}
                <div className="relative">
                  <select
                    value={performanceFilter}
                    onChange={(e) => setPerformanceFilter(e.target.value)}
                    className="appearance-none bg-white border border-slate-300 font-bold text-slate-800 text-xs py-1.5 pl-3 pr-8 rounded-md focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">All Performance Tiers</option>
                    <option value="TOP">Top Performers (&gt; ₹ 1 Lakh)</option>
                    <option value="MODERATE">Moderate (&gt; ₹ 30K)</option>
                    <option value="LOW">Low (&lt; ₹ 30K)</option>
                    <option value="ZERO">Zero Sales (New)</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-2.5 text-slate-500 pointer-events-none" />
                </div>

                {isFiltered && (
                  <button
                    type="button"
                    onClick={() => {
                      setPerformanceFilter('ALL');
                      setPeriodFilter('This Month');
                      setSearchTerm('');
                    }}
                    className="text-xs text-rose-600 hover:text-rose-700 font-bold underline cursor-pointer"
                  >
                    Reset Filters
                  </button>
                )}
              </div>

              <div className="text-xs font-bold text-slate-600">
                Showing <strong className="text-slate-900">{filteredSalesmen.length}</strong> of {salesmen.length} Salesmen
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="p-3">Salesman Name</th>
                    <th className="p-3">Phone Number</th>
                    <th className="p-3 text-center">Total Invoices</th>
                    <th className="p-3 text-right">Total Sales</th>
                    <th className="p-3 text-right">Commission Earned</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-150">
                  {filteredSalesmen.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-900">{s.name}</td>
                      <td className="p-3 text-slate-600">{s.phone}</td>
                      <td className="p-3 text-center font-semibold text-slate-800">{s.salesCount}</td>
                      <td className="p-3 text-right font-bold text-slate-900">{s.totalSales}</td>
                      <td className="p-3 text-right font-bold text-emerald-600">{s.commission}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Add Salesman Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-800">Add New Salesman</h3>
            <form onSubmit={handleAddSalesman} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Salesman Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ramesh Kumar"
                  value={newSalesman.name}
                  onChange={(e) => setNewSalesman({ ...newSalesman, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs focus:outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
                <input
                  type="text"
                  placeholder="+91xxxxxxxxxx or 10-digit phone"
                  value={newSalesman.phone}
                  maxLength={getPhoneMaxLength(newSalesman.phone)}
                  onChange={(e) => setNewSalesman({ ...newSalesman, phone: formatPhoneInput(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs focus:outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Default Commission (%)</label>
                <input
                  type="number"
                  placeholder="5"
                  value={newSalesman.commissionRate}
                  onChange={(e) => setNewSalesman({ ...newSalesman, commissionRate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-md transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-md transition"
                >
                  Add Salesman
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
