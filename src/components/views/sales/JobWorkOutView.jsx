import {
  ChevronDown,
  Edit3,
  FileText,
  Image as ImageIcon,
  Plus,
  Printer,
  Search,
  Sparkles,
  Store,
  Trash2,
  X,
  Factory
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getCatalogItemsForGodown } from '../../../data/catalogItems';
import { getAvailableUnits } from '../../../data/units';
import useGodowns from '../../../hooks/useGodowns';
import { api } from '../../../services/api';
import { formatDateDisplay, formatDateInput } from '../../../utils/dateUtils';
import { fetchAllPages } from '../../../utils/paginationUtils';
import partiesStorage from '../../../utils/partiesStorage';
import salesStorage, { mapBackendJobWorkToFrontend } from '../../../utils/salesStorage';
import useFirmFilter from '../../../hooks/useFirmFilter';
import { useFirmScopedRecords } from '../../../hooks/useFirmScopedCollection';
import useOtherFirmGuard from '../../../hooks/useOtherFirmGuard';
import FirmFilter, { FirmFilterStatus } from '../../common/FirmFilter';
import { formatPhoneInput, getPhoneMaxLength } from '../../../utils/validationUtils';
import CommonTableRowActions from '../../common/CommonTableRowActions';
import DataPagination from '../../common/DataPagination';
import { printDocument } from '../../../documents/documentService';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';
import TableSkeletonRows from '../../common/TableSkeletonRows';

// Dynamic parties from centralized storage

const formatJobNo = (val) => {
  const raw = String(val ?? '1').trim();
  if (/^JOB-/i.test(raw)) return raw;
  return `JOB-${raw.padStart(3, '0')}`;
};

export default function JobWorkOutView({ onNavigateToCreateSale, onNavigateToCreatePurchase }) {
  const location = useLocation();
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedChallanDetails, setSelectedChallanDetails] = useState(null);
  const [editingChallan, setEditingChallan] = useState(null);
  // Stored Job Challans State (persisted in database, synced in salesStorage)
  const [jobChallans, setJobChallans] = useState(() => (salesStorage.getJobWorkOuts ? salesStorage.getJobWorkOuts() : []));
  const [isLoading, setIsLoading] = useState(() => {
    const initial = salesStorage.getJobWorkOuts ? salesStorage.getJobWorkOuts() : [];
    return initial.length === 0;
  });

  // Firm filter: the active firm (default) keeps the rows above; All Firms / another firm loads that scope from the
  // server. Rows of another firm open only after switching the active firm to it.
  const firmFilter = useFirmFilter('sales');
  const scopedChallans = useFirmScopedRecords(firmFilter.scope, [salesStorage.KEYS.JOB_WORK_OUT]);
  const visibleChallans = firmFilter.scope ? scopedChallans.records : jobChallans;
  const isLoadingRecords = firmFilter.scope ? scopedChallans.loading : isLoading;
  const showSkeleton = isLoadingRecords && visibleChallans.length === 0;
  const { guard: guardFirm, dialog: firmSwitchDialog } = useOtherFirmGuard();

  const loadJobChallans = async () => {
    try {
      setIsLoading(true);
      if (typeof salesStorage.syncJobWorkOuts === 'function') {
        const mapped = await salesStorage.syncJobWorkOuts();
        setJobChallans(Array.isArray(mapped) ? mapped : []);
      } else {
        const rows = await fetchAllPages((q) => api.jobWorkOut.list(q));
        const mapped = rows.filter(Boolean).map((row) => mapBackendJobWorkToFrontend(row));
        setJobChallans(mapped);
        salesStorage.setJobWorkOuts(mapped);
      }
    } catch (err) {
      console.warn('[JobWorkOutView] Failed to load from database:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadJobChallans();
  }, []);

  useEffect(() => {
    const handleUpdate = (e) => {
      const targetKey = salesStorage.KEYS?.JOB_WORK_OUT || 'jobWorkOut';
      if (!e.detail || e.detail.key === targetKey || e.detail.key === 'all') {
        setJobChallans(salesStorage.getJobWorkOuts ? salesStorage.getJobWorkOuts() : []);
      }
    };
    window.addEventListener('taxzilla_sales_data_updated', handleUpdate);
    return () => window.removeEventListener('taxzilla_sales_data_updated', handleUpdate);
  }, []);

  // Auto-open create modal if navigated with create=true or event
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('create') === 'true' || location.state?.openCreate) {
      resetForm();
      setIsModalOpen(true);
    }
  }, [location.search, location.state]);

  useEffect(() => {
    const handleOpenEvent = () => {
      resetForm();
      setIsModalOpen(true);
    };
    window.addEventListener('taxzilla_open_create_job_work_out', handleOpenEvent);
    return () => window.removeEventListener('taxzilla_open_create_job_work_out', handleOpenEvent);
  }, []);

  // Form State
  const [jobId, setJobId] = useState(() => {
    const existing = (salesStorage.getJobWorkOuts ? salesStorage.getJobWorkOuts() : []) || [];
    return Math.max(...existing.map((c) => Number(c.id) || 0), 0) + 1;
  });
  const [partyName, setPartyName] = useState('');
  const [billingName, setBillingName] = useState('');
  const [phoneNo, setPhoneNo] = useState('');
  const [status, setStatus] = useState('In Progress');
  const [invoiceDate, setInvoiceDate] = useState(() => formatDateInput(new Date()));
  const [deliveryDate, setDeliveryDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return formatDateInput(d);
  });
  const { godowns } = useGodowns();
  const [selectedGodown, setSelectedGodown] = useState('Main Godown');

  // Party Dropdown
  const [showPartyDropdown, setShowPartyDropdown] = useState(false);
  const partyDropdownRef = useRef(null);

  // Finished Good State & Dropdown
  const [finishedGood, setFinishedGood] = useState('');
  const [finishedQty, setFinishedQty] = useState('1');
  const [finishedUnit, setFinishedUnit] = useState('None');
  const [showFinishedGoodDropdown, setShowFinishedGoodDropdown] = useState(false);
  const finishedGoodDropdownRef = useRef(null);

  // Raw Material Table Rows State
  const [rawMaterials, setRawMaterials] = useState([
    { id: 1, name: '', qty: '0', unit: 'None', price: '0' },
    { id: 2, name: '', qty: '0', unit: 'None', price: '0' },
  ]);
  const [activeRawMaterialDropdown, setActiveRawMaterialDropdown] = useState(null); // rowId
  const rawMaterialDropdownRef = useRef(null);

  // Additional Costs State
  const [additionalCosts, setAdditionalCosts] = useState([]);

  // Description & Attachments
  const [description, setDescription] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [docFile, setDocFile] = useState(null);
  const imageInputRef = useRef(null);
  const docInputRef = useRef(null);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (partyDropdownRef.current && !partyDropdownRef.current.contains(e.target)) {
        setShowPartyDropdown(false);
      }
      if (finishedGoodDropdownRef.current && !finishedGoodDropdownRef.current.contains(e.target)) {
        setShowFinishedGoodDropdown(false);
      }
      if (rawMaterialDropdownRef.current && !rawMaterialDropdownRef.current.contains(e.target)) {
        setActiveRawMaterialDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const availableUnits = [
    { value: 'None', label: 'None' },
    ...getAvailableUnits()
  ];

  // Party selection handler
  const handleSelectParty = (party) => {
    setPartyName(party.name);
    setBillingName(party.billingName || party.name);
    setPhoneNo(party.phone || '');
    setShowPartyDropdown(false);
  };

  // Raw Material Handlers
  const handleAddRawMaterialRow = () => {
    setRawMaterials((prev) => [
      ...prev,
      { id: Date.now(), name: '', qty: '0', unit: 'None', price: '0' },
    ]);
  };

  const handleRawMaterialChange = (id, field, val) => {
    setRawMaterials((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: val } : row))
    );
  };

  const handleSelectRawMaterialSuggestion = (rowId, itm) => {
    setRawMaterials((prev) =>
      prev.map((row) => {
        if (row.id === rowId) {
          return {
            ...row,
            name: itm.name,
            price: String(itm.purchasePrice || itm.salePrice || 0),
            unit: itm.unit || 'PIECES',
            qty: row.qty === '0' || !row.qty ? '1' : row.qty,
          };
        }
        return row;
      })
    );
    setActiveRawMaterialDropdown(null);
  };

  const handleRemoveRawMaterialRow = (id) => {
    if (rawMaterials.length <= 1) {
      setRawMaterials([{ id: Date.now(), name: '', qty: '0', unit: 'None', price: '0' }]);
      return;
    }
    setRawMaterials((prev) => prev.filter((row) => row.id !== id));
  };

  // Additional Costs Handlers
  const handleAddAdditionalCost = () => {
    setAdditionalCosts((prev) => [
      ...prev,
      { id: Date.now(), name: 'Labour / Processing Charges', amount: '0' },
    ]);
  };

  const handleAdditionalCostChange = (id, field, val) => {
    setAdditionalCosts((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: val } : row))
    );
  };

  const handleRemoveAdditionalCost = (id) => {
    setAdditionalCosts((prev) => prev.filter((row) => row.id !== id));
  };

  // Calculation Utilities
  const calculateRowCost = (qty, price) => {
    const q = parseFloat(qty) || 0;
    const p = parseFloat(price) || 0;
    return q * p;
  };

  const totalRawMaterialCost = rawMaterials.reduce((acc, row) => {
    return acc + calculateRowCost(row.qty, row.price);
  }, 0);

  const totalAdditionalCost = additionalCosts.reduce((acc, row) => {
    return acc + (parseFloat(row.amount) || 0);
  }, 0);

  const grandTotalCost = totalRawMaterialCost + totalAdditionalCost;

  const resetForm = async () => {
    setEditingChallan(null);
    try {
      const nextNo = await api.jobWorkOut.getNextNumber();
      setJobId(nextNo || 'JOB-001');
    } catch {
      const existing = (salesStorage.getJobWorkOuts ? salesStorage.getJobWorkOuts() : []) || [];
      const nextJobId = Math.max(...existing.map((c) => Number(c.id) || 0), 0) + 1;
      setJobId(`JOB-${String(nextJobId).padStart(3, '0')}`);
    }
    setPartyName('');
    setBillingName('');
    setPhoneNo('');
    setStatus('In Progress');
    setSelectedGodown('Main Godown');
    setInvoiceDate(formatDateInput(new Date()));
    const d = new Date();
    d.setDate(d.getDate() + 7);
    setDeliveryDate(formatDateInput(d));
    setFinishedGood('');
    setFinishedQty('1');
    setFinishedUnit('None');
    setRawMaterials([
      { id: Date.now(), name: '', qty: '0', unit: 'None', price: '0' },
      { id: Date.now() + 1, name: '', qty: '0', unit: 'None', price: '0' },
    ]);
    setAdditionalCosts([]);
    setDescription('');
    setImageFile(null);
    setDocFile(null);
  };

  const handleOpenCreateModal = () => {
    resetForm();
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (challan) => guardFirm(challan, () => openEditModalInActiveFirm(challan));
  const openEditModalInActiveFirm = (challan) => {
    if (!challan) return;
    setEditingChallan(challan);
    setJobId(challan.jobNo || challan.id);
    setPartyName(challan.partyName || '');
    setBillingName(challan.billingName || challan.partyName || '');
    setPhoneNo(challan.phoneNo && challan.phoneNo !== '-' ? challan.phoneNo : '');
    setStatus(challan.status || 'In Progress');
    setSelectedGodown(challan.godown || 'Main Godown');
    setInvoiceDate(formatDateInput(challan.invoiceDate) || formatDateInput(new Date()));
    setDeliveryDate(formatDateInput(challan.deliveryDate) || '');
    setFinishedGood(challan.finishedGood || '');
    setFinishedQty(String(challan.finishedQty || 1));
    setFinishedUnit(challan.finishedUnit || 'None');
    setRawMaterials(
      Array.isArray(challan.rawMaterials) && challan.rawMaterials.length > 0
        ? challan.rawMaterials.map((r, i) => ({
            id: r.id || Date.now() + i,
            name: r.name || '',
            qty: String(r.qty || '0'),
            unit: r.unit || 'None',
            price: String(r.price || '0'),
          }))
        : [
            { id: Date.now(), name: '', qty: '0', unit: 'None', price: '0' },
            { id: Date.now() + 1, name: '', qty: '0', unit: 'None', price: '0' },
          ]
    );
    setAdditionalCosts(
      Array.isArray(challan.additionalCosts)
        ? challan.additionalCosts.map((c, i) => ({
            id: c.id || Date.now() + i,
            name: c.name || 'Labour / Processing Cost',
            amount: String(c.amount || '0'),
          }))
        : []
    ); 
    setDescription(challan.description || '');
    setImageFile(null);
    setDocFile(null);
    setSelectedChallanDetails(null);
    setIsModalOpen(true);
  };

  useEffect(() => {
    const incoming = location.state?.editData;
    if (!incoming) return;
    if (incoming.isDuplicate) {
      openEditModalInActiveFirm(incoming);
      setEditingChallan(null);
      setStatus('In Progress');
      setInvoiceDate(formatDateInput(new Date()));
      api.jobWorkOut.getNextNumber()
        .then((nextNo) => { if (nextNo) setJobId(nextNo); })
        .catch(() => setJobId(`JOB-${Date.now().toString().slice(-4)}`));
    } else if (incoming.id || incoming.jobNo) {
      openEditModalInActiveFirm(incoming);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  // Handle Save (Create or Update in PostgreSQL Database)
  const handleSaveChallan = async (e) => {
    e.preventDefault();
    if (!partyName.trim()) {
      alert('Please enter or select a Party Name.');
      return;
    }

    const jobNoToUse = editingChallan
      ? formatJobNo(editingChallan.jobNo || editingChallan.id)
      : formatJobNo(jobId);

    const challanData = {
      id: editingChallan ? editingChallan.id : undefined,
      jobNo: jobNoToUse,
      partyName: partyName.trim(),
      billingName: billingName.trim() || partyName.trim(),
      phoneNo: phoneNo.trim() || '-',
      godown: selectedGodown || 'Main Godown',
      invoiceDate: invoiceDate || formatDateInput(new Date()),
      deliveryDate: deliveryDate || null,
      finishedGood: finishedGood.trim() || 'Custom Finished Product',
      finishedQty: parseFloat(finishedQty) || 1,
      finishedUnit: finishedUnit || 'None',
      rawMaterials: rawMaterials.map((r) => ({
        ...r,
        name: r.name || 'Raw Material',
        qty: r.qty || '0',
        price: r.price || '0',
      })),
      additionalCosts: additionalCosts.map((c) => ({
        ...c,
        amount: c.amount || '0',
      })),
      totalRawMaterialCost,
      totalAdditionalCost,
      totalCost: grandTotalCost,
      grandTotalCost,
      total: grandTotalCost,
      description: description.trim(),
      imageName: imageFile ? imageFile.name : (editingChallan?.imageName || null),
      docName: docFile ? docFile.name : (editingChallan?.docName || null),
      status: status || editingChallan?.status || 'In Progress',
    };

    // Store data in PostgreSQL Database via Spring Boot API
    try {
      const isExistingUuid = editingChallan?.id && typeof editingChallan.id === 'string' && /^[0-9a-fA-F-]{36}$/.test(editingChallan.id);
      if (isExistingUuid) {
        await api.jobWorkOut.update(editingChallan.id, challanData);
      } else {
        await api.jobWorkOut.create(challanData);
      }
      await loadJobChallans();
    } catch (err) {
      console.warn('Database save notice, syncing storage client:', err);
      const updated = await salesStorage.saveJobWorkOut(challanData);
      setJobChallans(updated);
    }

    setIsModalOpen(false);
    setEditingChallan(null);
    resetForm();
  };

  const handleDeleteChallan = async (id) => {
    if (window.confirm('Are you sure you want to delete this Job Work Out Challan?')) {
      try {
        if (id && typeof id === 'string' && /^[0-9a-fA-F-]{36}$/.test(id)) {
          await api.jobWorkOut.delete(id);
        }
      } catch (err) {
        console.warn('Database delete notice:', err);
      }
      const updated = await salesStorage.deleteJobWorkOut(id);
      setJobChallans(updated);
      if (selectedChallanDetails?.id === id) {
        setSelectedChallanDetails(null);
      }
    }
  };

  // Filtered challans based on search
  const filteredJobChallans = visibleChallans.filter((c) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      c.partyName?.toLowerCase().includes(term) ||
      c.jobNo?.toLowerCase().includes(term) ||
      c.billingName?.toLowerCase().includes(term) ||
      c.finishedGood?.toLowerCase().includes(term) ||
      c.phoneNo?.includes(term) ||
      c.id?.toString().includes(term)
    );
  });

  const totalItemsCount = filteredJobChallans.length;
  const totalPages = pageSize === 'all' ? 1 : Math.ceil(totalItemsCount / Number(pageSize)) || 1;

  const paginatedJobChallans = React.useMemo(() => {
    if (pageSize === 'all') return filteredJobChallans;
    const start = (currentPage - 1) * Number(pageSize);
    return filteredJobChallans.slice(start, start + Number(pageSize));
  }, [filteredJobChallans, currentPage, pageSize]);

  return (
    <div className="flex-1 bg-slate-100/60 flex flex-col font-sans overflow-hidden">
      {/* 1. Top Navbar / Search Bar */}
      <TopNavbar
        showSearch={false}
        searchValue={searchTerm}
        onSearchChange={(e) => {
          setSearchTerm(e.target.value);
          setCurrentPage(1);
        }}
        searchPlaceholder="Search Job Work Challans..."
        onNavigateToSale={onNavigateToCreateSale}
        onNavigateToPurchase={onNavigateToCreatePurchase}
      />

      {/* 2. Sub Title Bar */}
      <div className="p-3 sm:p-4 md:p-6 pb-0 max-w-[1920px] w-full mx-auto shrink-0 space-y-3">
        <PageSectionHeader
          icon={Factory}
          title="Job Work Out (Challan)"
          badge={<>
            {showSkeleton ? (
              <span
                aria-label="Loading job work out count"
                className="inline-block h-4 w-14 rounded-full bg-purple-100/80 animate-pulse"
              />
            ) : (
              <span className="bg-purple-100 text-[#753c8d] text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                {visibleChallans.length} Total
              </span>
            )}
          </>}
          description="Send material out for job work and track the returning goods."
          actions={<>
          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-4 py-2 rounded-full shadow-xs transition flex items-center gap-1.5 cursor-pointer active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>Job Work Out</span>
          </button>
          </>}
          className="shrink-0"
        />

        {/* Dedicated Responsive Search Input */}
        <div className="flex flex-wrap items-center gap-3">
          {firmSwitchDialog}
          <FirmFilterStatus loading={firmFilter.scope ? scopedChallans.loading && !showSkeleton : false} error={firmFilter.scope ? scopedChallans.error : null} />
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search Job Work Challans by Party, Job ID, Finished Good..."
              className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 placeholder:text-slate-400 shadow-2xs focus:border-[#753c8d] focus:ring-1 focus:ring-[#753c8d]/20 transition outline-none"
            />
          </div>
        </div>
      </div>

      {/* 3. Main Content Display Area */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-6 max-w-[1920px] w-full mx-auto">
        {!showSkeleton && visibleChallans.length === 0 ? (
          /* EMPTY STATE */
          <div className="h-full min-h-[70vh] flex flex-col items-center justify-center text-center my-auto">
            <div className="space-y-4 max-w-md flex flex-col items-center">
              {/* Illustration Circle Icon */}
              <div className="relative w-28 h-28 bg-[#753c8d]/10 rounded-full flex items-center justify-center border border-[#753c8d]/20 shadow-xs mb-2">
                <Store className="w-12 h-12 text-[#753c8d]" />
                <Sparkles className="w-5 h-5 text-[#85c041] absolute top-2 right-2 animate-bounce" />
              </div>

              <div className="space-y-1">
                <h2 className="text-base font-extrabold text-slate-900">
                  Add your first job work out challan
                </h2>
                <p className="text-xs text-slate-500 font-medium">
                  Track finished goods, raw material dispatches, and processing costs seamlessly.
                </p>
                <p className="text-xs text-slate-500 font-medium">
                  Click below to create your first challan now!
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-6 py-2.5 rounded-full shadow-md hover:shadow-lg transition transform active:scale-95 cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Job Work Out</span>
              </button>
            </div>
          </div>
        ) : (
          /* SAVED JOB WORK OUT CHALLANS LIST TABLE */
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 font-bold text-xs text-slate-800 bg-slate-50 flex items-center justify-between">
              {showSkeleton ? (
                <span className="h-3.5 w-48 bg-slate-200/80 rounded animate-pulse inline-block" />
              ) : (
                <span>
                  Total Job Work Out Challans: {filteredJobChallans.length} of {visibleChallans.length}
                </span>
              )}
              {searchTerm && !showSkeleton && (
                <span className="text-[11px] font-normal text-slate-500">
                  Filtering by: "{searchTerm}"
                </span>
              )}
            </div>
            {!showSkeleton && filteredJobChallans.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No job work out challans match "{searchTerm}"
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-bold text-[11px] uppercase tracking-wider">
                      <th className="p-3">Job ID</th>
                      <th className="p-3">Party Name</th>
                      <th className="p-3">Invoice Date</th>
                      <th className="p-3">Delivery Date</th>
                      <th className="p-3">Finished Good</th>
                      <th className="p-3 text-center">Status</th>
                      <th className="p-3 text-right">Total Est. Cost</th>
                      <th className="p-3 text-center">PRINT / SHARE</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {showSkeleton ? (
                      <TableSkeletonRows columns={8} rows={6} label="Loading job work out challans" />
                    ) : (
                      paginatedJobChallans.map((c) => (
                      <tr
                        key={c.id}
                        onClick={() => setSelectedChallanDetails(c)}
                        className="hover:bg-purple-50/20 transition cursor-pointer"
                      >
                        <td className="p-3 font-mono font-bold text-slate-900">
                          {c.jobNo || `#${c.id}`}
                        </td>
                        <td className="p-3">
                          <div className="font-bold text-slate-800">{c.partyName}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{c.phoneNo}</div>
                        </td>
                        <td className="p-3 text-slate-600 font-medium">
                          {formatDateDisplay(c.invoiceDate) || c.invoiceDate}
                        </td>
                        <td className="p-3 text-slate-600 font-medium">
                          {formatDateDisplay(c.deliveryDate) || c.deliveryDate}
                        </td>
                        <td className="p-3 font-medium text-slate-700">
                          <div className="font-semibold text-slate-800">{c.finishedGood}</div>
                          <div className="text-[10px] text-slate-500">
                            Qty: {c.finishedQty} {c.finishedUnit !== 'None' ? c.finishedUnit : ''}
                          </div>
                        </td>
                        <td className="p-3 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                              c.status === 'Completed'
                                ? 'bg-emerald-100 text-emerald-700'
                                : c.status === 'Cancelled'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {c.status || 'In Progress'}
                          </span>
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-slate-900">
                          ₹ {Number(c.totalCost ?? c.grandTotalCost ?? 0).toFixed(2)}
                        </td>
                        <td className="p-3 text-center" onClick={(e) => e.stopPropagation()}>
                          <CommonTableRowActions
                            row={{
                              ...c,
                              docNo: c.jobNo || `#${c.id}`,
                              total: Number(c.totalCost ?? c.grandTotalCost ?? 0),
                              balance: 0,
                              party: c.partyName,
                              date: c.invoiceDate,
                              dueDate: c.deliveryDate,
                            }}
                            docType="jobwork"
                            onViewEdit={() => handleOpenEditModal(c)}
                            onPreview={() => setSelectedChallanDetails(c)}
                            onDelete={() => handleDeleteChallan(c.id)}
                          />
                        </td>
                      </tr>
                    ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Standard Taxzilla Responsive DataPagination */}
              <DataPagination
                currentPage={currentPage}
                totalPages={totalPages}
                pageSize={pageSize}
                totalItems={totalItemsCount}
                isLoading={showSkeleton}
                onPageChange={setCurrentPage}
                onPageSizeChange={(sz) => {
                  setPageSize(sz);
                  setCurrentPage(1);
                }}
                itemName="job work challans"
                pageTotalSum={filteredJobChallans.reduce((acc, c) => acc + (parseFloat(c.totalCost ?? c.grandTotalCost ?? 0) || 0), 0)}
              />
            </>
          )}
        </div>
      )}
      </div>

      {/* 4. FORM MODAL (Job Work Out Challan)  */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-300 w-full max-w-4xl overflow-hidden my-auto max-h-[95vh] flex flex-col font-sans">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-white">
              <div className="flex items-center gap-3">
                <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                  {editingChallan
                    ? `Edit Job Work Out (${editingChallan.jobNo || `#${editingChallan.id}`})`
                    : 'Job Work Out (Challan)'}
                </h2>
                {editingChallan && (
                  <span className="px-2.5 py-0.5 bg-purple-100 text-[#753c8d] text-[10px] font-extrabold rounded-full">
                    Editing Mode
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsModalOpen(false);
                  setEditingChallan(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-600 transition cursor-pointer rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleSaveChallan} className="p-6 overflow-y-auto space-y-5 text-xs">
              {/* Top Party & Date Row */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* Party Name with Autocomplete */}
                  <div className="relative" ref={partyDropdownRef}>
                    <label className="block text-[11px] font-bold text-sky-600 mb-1">
                      Party Name *
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        required
                        placeholder="Search or Select Party"
                        value={partyName}
                        onFocus={() => setShowPartyDropdown(true)}
                        onChange={(e) => {
                          setPartyName(e.target.value);
                          setShowPartyDropdown(true);
                        }}
                        className="w-full bg-white border border-sky-400 focus:ring-2 focus:ring-sky-100 rounded px-3 py-1.5 text-xs font-semibold text-slate-900 outline-none"
                      />
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2 pointer-events-none" />
                    </div>

                    {showPartyDropdown && (
                      <div className="absolute left-0 top-full mt-1 w-full bg-white border border-slate-200 rounded-md shadow-xl z-50 p-1 text-xs">
                        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 py-1">
                          Select Party
                        </div>
                        <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto">
                          {partiesStorage.getParties().filter(
                            (p) =>
                              !partyName ||
                              (p.name && p.name.toLowerCase().includes(partyName.toLowerCase())) ||
                              (p.phone && p.phone.includes(partyName))
                          ).map((p, idx) => (
                            <div
                              key={p.id || idx}
                              onClick={() => handleSelectParty(p)}
                              className="p-2 hover:bg-sky-50 flex items-center justify-between cursor-pointer rounded transition"
                            >
                              <div>
                                <div className="font-bold text-slate-800">{p.name}</div>
                                <div className="text-[10px] text-slate-400">{p.phone && p.phone !== '-' ? p.phone : 'No phone'}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Billing Name */}
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Billing Name(Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Billing Name"
                      value={billingName}
                      onChange={(e) => setBillingName(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-sky-400"
                    />
                  </div>

                  {/* Phone No */}
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Phone No.
                    </label>
                    <input
                      type="text"
                      inputMode="tel"
                      placeholder="+91 Phone No. (or 10 digits)"
                      value={phoneNo}
                      maxLength={getPhoneMaxLength(phoneNo)}
                      onChange={(e) => setPhoneNo(formatPhoneInput(e.target.value))}
                      className="w-full bg-white border border-slate-300 rounded px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-sky-400"
                    />
                  </div>
                </div>

                {/* Right Metadata Column */}
                <div className="md:col-span-4 space-y-2 text-right text-xs">
                  <div className="flex items-center justify-end gap-4">
                    <span className="text-slate-500 font-medium">Job ID</span>
                    <span className="font-bold text-slate-900 w-36 text-right font-mono">
                      {editingChallan
                        ? formatJobNo(editingChallan.jobNo || editingChallan.id)
                        : formatJobNo(jobId)}
                    </span>
                  </div>
                  <div className="flex items-center justify-end gap-3">
                    <span className="text-slate-500 font-medium">Invoice Date</span>
                    <div className="relative w-36">
                      <input
                        type="date"
                        value={invoiceDate}
                        onChange={(e) => setInvoiceDate(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded px-2.5 py-1 text-xs font-semibold text-slate-800 text-center outline-none focus:border-sky-400 cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-3">
                    <span className="text-slate-500 font-medium">Delivery Date</span>
                    <div className="relative w-36">
                      <input
                        type="date"
                        value={deliveryDate}
                        onChange={(e) => setDeliveryDate(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded px-2.5 py-1 text-xs font-semibold text-slate-800 text-center outline-none focus:border-sky-400 cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-3">
                    <span className="text-slate-500 font-medium">Status</span>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="w-36 bg-white border border-slate-200 rounded px-2.5 py-1 text-xs font-semibold text-slate-800 outline-none focus:border-sky-400 cursor-pointer"
                    >
                      <option value="In Progress">In Progress</option>
                      <option value="Completed">Completed</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-end gap-3">
                    <span className="text-slate-500 font-medium">Godown</span>
                    <select
                      value={selectedGodown}
                      onChange={(e) => setSelectedGodown(e.target.value)}
                      className="w-36 bg-white border border-slate-200 rounded px-2.5 py-1 text-xs font-semibold text-slate-800 outline-none focus:border-sky-400 cursor-pointer"
                    >
                      {godowns.map((g) => (
                        <option key={g.id || g.name} value={g.name}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Finished Good Section */}
              <div className="bg-slate-50/60 border border-slate-200/80 rounded-lg p-3.5 space-y-2.5">
                <h3 className="font-bold text-slate-800 text-xs">Finished Good</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* Finished Good Input with catalog autocomplete */}
                  <div className="relative" ref={finishedGoodDropdownRef}>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Finished Good *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Item name"
                      value={finishedGood}
                      onFocus={() => setShowFinishedGoodDropdown(true)}
                      onChange={(e) => {
                        setFinishedGood(e.target.value);
                        setShowFinishedGoodDropdown(true);
                      }}
                      className="w-full bg-white border border-slate-300 rounded px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-sky-400"
                    />

                    {showFinishedGoodDropdown && (
                      <div className="absolute left-0 top-full mt-1 w-full bg-white border border-slate-200 rounded-md shadow-xl z-50 p-1 text-xs max-h-48 overflow-y-auto">
                        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 py-1 flex justify-between items-center border-b border-slate-100">
                          <span>Select Item</span>
                          <span className="text-[9px] font-semibold text-slate-500">Stock ({selectedGodown})</span>
                        </div>
                        {getCatalogItemsForGodown(selectedGodown, { onlyInStock: !finishedGood }).filter(
                          (i) => !finishedGood || i.name.toLowerCase().includes(finishedGood.toLowerCase())
                        ).map((itm, idx) => (
                          <div
                            key={idx}
                            onClick={() => {
                              setFinishedGood(itm.name);
                              if (itm.unit && itm.unit !== '-') setFinishedUnit(itm.unit);
                              setShowFinishedGoodDropdown(false);
                            }}
                            className="p-1.5 hover:bg-sky-50 cursor-pointer rounded transition flex items-center justify-between font-semibold text-slate-800"
                          >
                            <span>{itm.name}</span>
                            <span className={`text-[10px] font-bold ${itm.stockColor}`}>
                              {itm.stockInGodown ?? itm.stock} {itm.unit}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Quantity *
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={finishedQty}
                      onChange={(e) => setFinishedQty(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-sky-400"
                    />
                  </div>  

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Units
                    </label>
                    <div className="relative">
                      <select
                        value={finishedUnit}
                        onChange={(e) => setFinishedUnit(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded px-3 py-1.5 text-xs font-medium text-slate-800 outline-none cursor-pointer appearance-none pr-6"
                      >
                        {availableUnits.map((u) => (
                          <option key={u.value} value={u.value}>
                            {u.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-2 pointer-events-none" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Raw Material Section */}
              <div className="space-y-2.5">
                <h3 className="font-bold text-slate-800 text-xs">Raw material</h3>

                <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold text-[11px] uppercase tracking-wider">
                        <th className="p-2.5 w-10 text-center">#</th>
                        <th className="p-2.5 min-w-[200px]">RAW MATERIAL</th>
                        <th className="p-2.5 w-24 text-right">QTY</th>
                        <th className="p-2.5 w-32">UNIT</th>
                        <th className="p-2.5 w-36 text-right">PURCHASE PRICE/UNIT</th>
                        <th className="p-2.5 w-36 text-right">ESTIMATED COST</th>
                        <th className="p-2.5 w-10 text-center"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rawMaterials.map((row, idx) => {
                        const rowEstCost = calculateRowCost(row.qty, row.price);
                        return (
                          <tr key={row.id} className="hover:bg-slate-50/50">
                            <td className="p-2.5 text-center font-bold text-slate-500">
                              {idx + 1}
                            </td>

                            {/* Raw Material input with suggestion dropdown */}
                            <td className="p-2 relative">
                              <input
                                type="text"
                                placeholder="Select or type material"
                                value={row.name}
                                onFocus={() => setActiveRawMaterialDropdown(row.id)}
                                onChange={(e) => {
                                  handleRawMaterialChange(row.id, 'name', e.target.value);
                                  setActiveRawMaterialDropdown(row.id);
                                }}
                                className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:border-sky-400 focus:bg-white rounded px-2 py-1 outline-none font-medium"
                              />

                              {activeRawMaterialDropdown === row.id && (
                                <div
                                  ref={rawMaterialDropdownRef}
                                  className="absolute left-2 top-full mt-1 w-80 bg-white border border-slate-200 rounded-md shadow-xl z-50 p-1 text-xs max-h-48 overflow-y-auto"
                                >
                                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 py-1 flex justify-between items-center border-b border-slate-100">
                                    <span>Raw Material Suggestions</span>
                                    <span className="text-[9px] font-semibold text-slate-500">Stock ({selectedGodown})</span>
                                  </div>
                                  {getCatalogItemsForGodown(selectedGodown, { onlyInStock: !row.name }).filter(
                                    (i) => !row.name || i.name.toLowerCase().includes(row.name.toLowerCase())
                                  ).map((itm, iIdx) => (
                                    <div
                                      key={iIdx}
                                      onClick={() => handleSelectRawMaterialSuggestion(row.id, itm)}
                                      className="p-1.5 hover:bg-sky-50 cursor-pointer rounded transition flex items-center justify-between"
                                    >
                                      <span className="font-semibold text-slate-800">{itm.name}</span>
                                      <div className="flex items-center gap-2">
                                        <span className="text-[10px] font-mono text-slate-500">
                                          ₹{itm.purchasePrice || itm.salePrice}
                                        </span>
                                        <span className={`text-[10px] font-bold ${itm.stockColor}`}>
                                          {itm.stockInGodown ?? itm.stock} {itm.unit}
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>

                            {/* QTY */}
                            <td className="p-2">
                              <input
                                type="number"
                                min="0"
                                step="1"
                                placeholder="0"
                                value={row.qty}
                                onChange={(e) => handleRawMaterialChange(row.id, 'qty', e.target.value)}
                                className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:border-sky-400 focus:bg-white rounded px-2 py-1 outline-none text-right font-medium"
                              />
                            </td>

                            {/* UNIT */}
                            <td className="p-2">
                              <select
                                value={row.unit}
                                onChange={(e) => handleRawMaterialChange(row.id, 'unit', e.target.value)}
                                className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:border-sky-400 focus:bg-white rounded px-2 py-1 outline-none cursor-pointer font-medium"
                              >
                                {availableUnits.map((u) => (
                                  <option key={u.value} value={u.value}>
                                    {u.label}
                                  </option>
                                ))}
                              </select>
                            </td>

                            {/* PURCHASE PRICE/UNIT */}
                            <td className="p-2 text-right">
                              <input
                                type="number"
                                placeholder="0"
                                value={row.price}
                                onChange={(e) => handleRawMaterialChange(row.id, 'price', e.target.value)}
                                className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:border-sky-400 focus:bg-white rounded px-2 py-1 outline-none text-right font-medium"
                              />
                            </td>

                            {/* ESTIMATED COST */}
                            <td className="p-2.5 text-right font-mono font-bold text-slate-800">
                              {Number(rowEstCost || 0).toFixed(2)}
                            </td>

                            {/* Trash Delete Row */}
                            <td className="p-2 text-center">
                              {rawMaterials.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveRawMaterialRow(row.id)}
                                  className="text-slate-400 hover:text-rose-600 transition p-1 cursor-pointer"
                                  title="Delete material"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {/* Add Row Button & Total Row Footer */}
                  <div className="p-3 border-t border-slate-200 flex items-center justify-between bg-slate-50/50">
                    <button
                      type="button"
                      onClick={handleAddRawMaterialRow}
                      className="text-sky-600 hover:text-sky-700 font-bold text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Row</span>
                    </button>

                    <div className="font-bold text-xs text-slate-800 font-mono">
                      TOTAL: ₹ {Number(totalRawMaterialCost || 0).toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Additional Cost Section */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={handleAddAdditionalCost}
                    className="flex items-center gap-1.5 bg-sky-50 border border-sky-300 text-sky-600 hover:bg-sky-100 font-bold px-3 py-1.5 rounded-full transition cursor-pointer text-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Additional Cost</span>
                  </button>
                </div>

                {additionalCosts.length > 0 && (
                  <div className="space-y-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
                    {additionalCosts.map((cost) => (
                      <div
                        key={cost.id}
                        className="flex items-center gap-3 bg-white p-2 border border-slate-200 rounded"
                      >
                        <input
                          type="text"
                          placeholder="Cost Name (e.g. Labour / Transport)"
                          value={cost.name}
                          onChange={(e) => handleAdditionalCostChange(cost.id, 'name', e.target.value)}
                          className="flex-1 bg-transparent border-b border-slate-200 px-2 py-1 outline-none text-xs font-semibold"
                        />
                        <div className="flex items-center gap-1">
                          <span className="text-slate-400 font-bold">₹</span>
                          <input
                            type="number"
                            placeholder="0"
                            value={cost.amount}
                            onChange={(e) => handleAdditionalCostChange(cost.id, 'amount', e.target.value)}
                            className="w-28 bg-transparent border-b border-slate-200 px-2 py-1 text-right font-bold text-xs outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveAdditionalCost(cost.id)}
                          className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                          title="Remove cost"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Description & Upload Boxes */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-1">
                <div className="md:col-span-6">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Description
                  </label>
                  <textarea
                    rows={4}
                    placeholder="Write your description here"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded p-2.5 text-xs text-slate-800 outline-none focus:border-sky-400 resize-none"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Add Image
                  </label>
                  <label className="border-2 border-dashed border-slate-300 hover:border-slate-400 rounded-xl h-24 flex flex-col items-center justify-center cursor-pointer bg-slate-50 hover:bg-slate-100 transition text-slate-500">
                    <ImageIcon className="w-5 h-5 mb-1 text-slate-400" />
                    <span className="text-[11px] font-semibold truncate max-w-[140px] px-2">
                      {imageFile ? imageFile.name : (editingChallan?.imageName || 'Upload Image')}
                    </span>
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Add Document
                  </label>
                  <label className="border-2 border-dashed border-slate-300 hover:border-slate-400 rounded-xl h-24 flex flex-col items-center justify-center cursor-pointer bg-slate-50 hover:bg-slate-100 transition text-slate-500">
                    <FileText className="w-5 h-5 mb-1 text-slate-400" />
                    <span className="text-[11px] font-semibold truncate max-w-[140px] px-2">
                      {docFile ? docFile.name : (editingChallan?.docName || 'Upload Document')}
                    </span>
                    <input
                      ref={docInputRef}
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx"
                      className="hidden"
                      onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              </div>

              {/* Bottom Total Banner & Save Button Footer */}
              <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
                <div className="bg-amber-50 border border-amber-200 text-amber-900 px-4 py-2 rounded-lg font-bold text-xs font-mono">
                  Total Estimated Cost (Raw Material + Additional Cost) = ₹ {Number(grandTotalCost || 0).toFixed(2)}
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setIsModalOpen(false);
                      setEditingChallan(null);
                    }}
                    className="px-5 py-2 border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold rounded-lg transition cursor-pointer text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-8 py-2.5 rounded-lg shadow-md transition transform active:scale-95 cursor-pointer"
                  >
                    {editingChallan ? 'Update Challan' : 'Save Challan'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. VIEW CHALLAN DETAILS MODAL */}
      {selectedChallanDetails && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-300 w-full max-w-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col font-sans text-xs">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-3">
                <h3 className="font-extrabold text-sm text-slate-900">
                  {selectedChallanDetails.jobNo} Details
                </h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                    selectedChallanDetails.status === 'Completed'
                      ? 'bg-emerald-100 text-emerald-700'
                      : selectedChallanDetails.status === 'Cancelled'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {selectedChallanDetails.status}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => printDocument({
                    ...selectedChallanDetails,
                    docNo: selectedChallanDetails.jobNo,
                    total: Number(selectedChallanDetails.totalCost ?? selectedChallanDetails.grandTotalCost ?? 0),
                  }, 'jobwork')}
                  className="px-3 py-1.5 bg-slate-700 hover:bg-slate-800 text-white font-bold rounded-lg transition cursor-pointer flex items-center gap-1.5 shadow-2xs text-xs active:scale-95"
                  title="Print Job Work Out Challan"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleOpenEditModal(selectedChallanDetails);
                  }}
                  className="px-3 py-1.5 bg-[#753c8d] hover:bg-[#623275] text-white font-bold rounded-lg transition cursor-pointer flex items-center gap-1.5 shadow-2xs text-xs active:scale-95"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Challan</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedChallanDetails(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 transition cursor-pointer rounded-lg hover:bg-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4 overflow-y-auto">
              {/* Party & Date Details */}
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div>
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Party Name</div>
                  <div className="font-bold text-slate-800 text-xs">{selectedChallanDetails.partyName}</div>
                  <div className="text-[11px] text-slate-500">{selectedChallanDetails.phoneNo}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Timeline</div>
                  <div className="text-slate-700 font-medium">Invoice Date: {formatDateDisplay(selectedChallanDetails.invoiceDate) || selectedChallanDetails.invoiceDate}</div>
                  <div className="text-slate-700 font-medium">Delivery Date: {formatDateDisplay(selectedChallanDetails.deliveryDate) || selectedChallanDetails.deliveryDate || '-'}</div>
                </div>
              </div>

              {/* Finished Good */}
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-[10px] text-slate-400 uppercase font-bold mb-1">Finished Good</div>
                <div className="font-bold text-slate-900 text-sm">{selectedChallanDetails.finishedGood}</div>
                <div className="text-slate-600 text-xs mt-0.5">
                  Quantity: <span className="font-bold text-slate-800">{selectedChallanDetails.finishedQty}</span> {selectedChallanDetails.finishedUnit !== 'None' ? selectedChallanDetails.finishedUnit : ''}
                </div>
              </div>

              {/* Raw Materials Table */}
              <div>
                <div className="text-[10px] text-slate-400 uppercase font-bold mb-1.5">Raw Materials Used</div>
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold text-[10px] uppercase">
                      <tr>
                        <th className="p-2">Material</th>
                        <th className="p-2 text-right">Qty</th>
                        <th className="p-2">Unit</th>
                        <th className="p-2 text-right">Price/Unit</th>
                        <th className="p-2 text-right">Estimated Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedChallanDetails.rawMaterials?.map((r, i) => (
                        <tr key={i}>
                          <td className="p-2 font-medium text-slate-800">{r.name}</td>
                          <td className="p-2 text-right font-medium">{r.qty}</td>
                          <td className="p-2 text-slate-500">{r.unit}</td>
                          <td className="p-2 text-right font-mono font-medium">₹{r.price}</td>
                          <td className="p-2 text-right font-mono font-bold text-slate-900">
                            ₹{(parseFloat(r.qty) * parseFloat(r.price) || 0).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Additional Costs if present */}
              {selectedChallanDetails.additionalCosts?.length > 0 && (
                <div>
                  <div className="text-[10px] text-slate-400 uppercase font-bold mb-1.5">Additional Processing Costs</div>
                  <div className="space-y-1">
                    {selectedChallanDetails.additionalCosts.map((c, i) => (
                      <div key={i} className="flex justify-between p-2 bg-slate-50 rounded border border-slate-200">
                        <span className="font-medium text-slate-700">{c.name}</span>
                        <span className="font-mono font-bold text-slate-900">₹{parseFloat(c.amount || 0).toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Description */}
              {selectedChallanDetails.description && (
                <div className="text-slate-600 bg-amber-50/50 p-2.5 rounded border border-amber-200 text-xs">
                  <span className="font-bold text-amber-900">Notes: </span>
                  {selectedChallanDetails.description}
                </div>
              )}

              {/* Total Summary */}
              <div className="flex justify-between items-center p-3 bg-purple-50 rounded-lg border border-purple-200">
                <span className="font-bold text-slate-800 text-xs">Total Estimated Cost:</span>
                <span className="font-mono font-extrabold text-sm text-[#753c8d]">
                  ₹ {Number(selectedChallanDetails?.totalCost ?? selectedChallanDetails?.grandTotalCost ?? 0).toFixed(2)}
                </span>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-between items-center">
              <button
                type="button"
                onClick={() => handleDeleteChallan(selectedChallanDetails.id)}
                className="px-4 py-2 text-rose-600 hover:bg-rose-50 border border-rose-200 font-bold rounded-lg transition cursor-pointer flex items-center gap-1.5 text-xs active:scale-95"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedChallanDetails(null)}
                  className="px-5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-lg transition cursor-pointer text-xs"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleOpenEditModal(selectedChallanDetails);
                  }}
                  className="px-5 py-2 bg-[#753c8d] hover:bg-[#623275] text-white font-bold rounded-lg transition cursor-pointer flex items-center gap-1.5 shadow-sm text-xs active:scale-95"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Challan</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}