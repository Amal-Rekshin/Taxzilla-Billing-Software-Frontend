import {
  Calculator,
  Check,
  ChevronDown,
  Download,
  FileText,
  Plus,
  Printer,
  Search,
  Send,
  Settings,
  Share2,
  Trash2,
  UserPlus,
  X
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getLiveCatalogItems } from '../../../data/catalogItems';
import { INDIAN_STATES } from '../../../data/indianStates';
import { DEFAULT_UNITS_LIST } from '../../../data/units';
import api from '../../../services/api';
import { accountsStorage } from '../../../utils/accountsStorage';
import businessProfileService from '../../../utils/businessProfile';
import {
  formatDateDisplay,
  formatToDisplayTime,
  getCurrentLocalDisplayTimeString
} from '../../../utils/dateUtils';
import itemsStorage from '../../../utils/itemsStorage';
import { numberToWordsInINR } from '../../../utils/numberToWords';
import partiesStorage from '../../../utils/partiesStorage';
import withDraftScope, { useUnsavedTabs } from '../../common/withDraftScope';
import salesStorage from '../../../utils/salesStorage';
import { ensureUniqueTabNumbers, getNextUniqueTabNumber } from '../../../utils/tabUtils';
import { GSTIN_MAX_LENGTH, formatGstinInput, formatPhoneInput, getPhoneMaxLength, isValidGstin } from '../../../utils/validationUtils';
import AppDatePicker from '../../common/AppDatePicker';
import AppTimePicker from '../../common/AppTimePicker';
import QuickCalculatorModal from '../../common/QuickCalculatorModal';
import { printDocument } from '../../../documents/documentService';
import ExpenseAttachmentsPanel, { commitExpenseAttachments, emptyAttachmentDraft, isSavedExpenseId } from './ExpenseAttachmentsPanel';

const DEFAULT_CATEGORIES = [
  'Office Rent & Maintenance',
  'Electricity & Power',
  'Freight & Transportation',
  'Staff Tea & Refreshments',
  'Packing Supplies',
  'Printing & Stationery',
  'Travel & Conveyance',
  'Internet & Telephone',
  'Repairs & Maintenance',
  'Advertising & Marketing',
  'Salaries & Wages',
  'Bank Charges & Interest',
  'Software & Subscriptions',
  'Professional & Legal Fees',
  'Other Expenses',
];

const COMMON_TAX_RATES = ['Select', '0%', '5%', '12%', '18%', '28%', 'Exempt'];

const createInitialRow = (id) => ({
  id,
  item: '',
  itemCode: '',
  hsn: '',
  description: '',
  qty: '1',
  unit: 'NOS',
  priceUnit: '',
  priceWithoutTax: true,
  discountPercent: '',
  discountAmount: 0,
  taxPercent: 'Select',
  taxAmount: 0,
  amount: 0,
});

const createInitialExpenseTab = (id, num = '1') => {
  const profile = businessProfileService.getProfile();
  const defaultState = profile?.state || profile?.stateName || '';

  return {
    id,
    title: `Expense #${num}`,
    isGstEnabled: false,
    expenseCategory: 'Office Rent & Maintenance',
    expenseNo: String(num),
    partyNameOrPhone: '',
    partyPhone: '',
    partyGstin: '',
    stateOfSupply: defaultState,
    reverseCharge: false,
    itcEligibility: 'Eligible',
    refBillNo: '',
    refBillDate: '',
    poNo: '',
    poDate: '',
    billDate: formatDateDisplay(new Date()),
    time: getCurrentLocalDisplayTimeString(),
    paymentTerms: 'Due on Receipt',
    dueDate: formatDateDisplay(new Date()),
    rows: [
      createInitialRow(1),
      createInitialRow(2),
    ],
    paymentType: 'Cash',
    bankAccountId: '',
    chequeRefNo: '',
    amountPaid: '',
    descriptionText: '',
    showDescription: false,
    termsText: '',
    showTerms: false,
    selectedImageName: '',
    selectedImageData: null,
    selectedDocName: '',
    selectedDocData: null,
    overallDiscountPercent: '',
    overallDiscountAmount: '',
    overallTaxRate: 'NONE',
    isRoundOff: true,
  };
};

// Interactive Searchable Category Select Dropdown Component
function CategorySelectDropdown({
  value,
  onChange,
  options = [],
  onAddNew,
  isGstMode = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        if (searchInputRef.current) {
          searchInputRef.current.focus();
        }
      }, 50);
      return () => clearTimeout(timer);
    } else {
      setSearchQuery('');
    }
  }, [isOpen]);

  const filteredOptions = useMemo(() => {
    const all = Array.from(new Set((options || []).filter(Boolean)));
    if (!searchQuery.trim()) return all;
    const q = searchQuery.toLowerCase().trim();
    return all.filter((cat) => cat.toLowerCase().includes(q));
  }, [options, searchQuery]);

  return (
    <div
      ref={containerRef}
      className={`relative select-none ${
        isGstMode
          ? `border rounded-md p-2 bg-white transition-all ${
              isOpen ? 'border-blue-500 ring-1 ring-blue-100 shadow-xs' : 'border-slate-300 hover:border-slate-400'
            }`
          : `border-2 rounded-lg p-2 bg-white shadow-2xs transition-all ${
              isOpen ? 'border-blue-600 ring-2 ring-blue-100' : 'border-blue-500 hover:border-blue-600'
            }`
      }`}
    >
      <label
        className={`absolute px-1 bg-white pointer-events-none z-10 ${
          isGstMode
            ? '-top-2 left-2 text-[10px] font-semibold text-slate-500'
            : '-top-2.5 left-2.5 text-[10px] font-bold text-blue-600'
        }`}
      >
        Expense Category <span className="text-rose-500">*</span>
      </label>

      <div className="flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="flex-1 flex items-center justify-between gap-1 text-left outline-none cursor-pointer min-w-0 py-0.5 group"
          title="Click to view and select category"
        >
          <span
            className={`text-xs truncate ${
              isGstMode ? 'font-medium' : 'font-semibold'
            } ${value ? 'text-slate-800' : 'text-slate-400'}`}
          >
            {value || 'Select category...'}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-blue-500 shrink-0 transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onAddNew();
          }}
          className="text-blue-600 hover:text-blue-700 p-0.5 rounded hover:bg-blue-50 text-[10px] font-bold shrink-0 cursor-pointer"
          title="Add New Category"
        >
          + Add
        </button>
      </div>

      {/* Floating Category Menu */}
      {isOpen && (
        <div
          className="absolute left-0 top-[calc(100%+6px)] w-full min-w-[280px] bg-white border border-slate-200 rounded-lg shadow-2xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150"
          style={{ minWidth: '100%' }}
        >
          {/* Search Box */}
          <div className="p-2 border-b border-slate-100 bg-slate-50/80">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search category or type new..."
                className="w-full bg-white border border-slate-200 rounded-md pl-8 pr-7 py-1.5 text-xs text-slate-800 placeholder-slate-400 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-100"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setIsOpen(false);
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    if (filteredOptions.length > 0) {
                      onChange(filteredOptions[0]);
                      setIsOpen(false);
                    } else if (searchQuery.trim()) {
                      onAddNew(searchQuery.trim());
                      setIsOpen(false);
                    }
                  }
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSearchQuery('');
                  }}
                  className="absolute right-2 text-slate-400 hover:text-slate-600 p-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* List Header */}
          <div className="px-3 py-1 bg-slate-50/60 border-b border-slate-100 flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            <span>Categories ({filteredOptions.length})</span>
            {value && <span className="text-blue-600 truncate max-w-[130px]">Current: {value}</span>}
          </div>

          {/* List Items */}
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-50">
            {filteredOptions.length === 0 ? (
              <div className="p-4 text-center">
                <p className="text-xs text-slate-500 mb-2">
                  No matching category for <span className="font-semibold text-slate-700">"{searchQuery}"</span>
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsOpen(false);
                    onAddNew(searchQuery.trim());
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-md text-xs font-bold transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add "{searchQuery.trim()}"
                </button>
              </div>
            ) : (
              filteredOptions.map((cat) => {
                const isSelected = (value || '').trim().toLowerCase() === cat.trim().toLowerCase();
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      onChange(cat);
                      setIsOpen(false);
                      setSearchQuery('');
                    }}
                    className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between transition cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50/90 text-blue-700 font-bold'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 font-medium'
                    }`}
                  >
                    <span className="truncate">{cat}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0 ml-2" />}
                  </button>
                );
              })
            )}
          </div>

          {/* Bottom Add Category Button */}
          <div className="p-2 bg-slate-50 border-t border-slate-100">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsOpen(false);
                onAddNew(searchQuery.trim() || '');
              }}
              className="w-full py-1.5 px-3 flex items-center justify-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-700 hover:bg-blue-100/50 rounded-md transition cursor-pointer border border-dashed border-blue-200"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Add New Category</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Interactive Searchable Party Select Dropdown Component
function PartySelectDropdown({
  value,
  onChange,
  parties = [],
  onAddNew,
  isGstMode = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        if (searchInputRef.current) {
          searchInputRef.current.focus();
        }
      }, 50);
      return () => clearTimeout(timer);
    } else {
      setSearchQuery('');
    }
  }, [isOpen]);

  const filteredParties = useMemo(() => {
    const list = Array.isArray(parties) ? parties : [];
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase().trim();
    return list.filter(
      (p) =>
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.phone && p.phone.toLowerCase().includes(q)) ||
        (p.gstin && p.gstin.toLowerCase().includes(q))
    );
  }, [parties, searchQuery]);

  return (
    <div
      ref={containerRef}
      className={`relative select-none ${
        isGstMode
          ? `border rounded-md p-2 bg-white transition-all ${
              isOpen ? 'border-blue-500 ring-1 ring-blue-100 shadow-xs' : 'border-slate-300 hover:border-slate-400'
            }`
          : `border rounded-lg p-2 bg-white transition-all ${
              isOpen ? 'border-blue-500 ring-1 ring-blue-100' : 'border-slate-300 hover:border-slate-400'
            }`
      }`}
    >
      <label
        className={`absolute px-1 bg-white pointer-events-none z-10 ${
          isGstMode
            ? '-top-2 left-2 text-[10px] font-semibold text-slate-500'
            : '-top-2.5 left-2.5 text-[10px] font-semibold text-slate-500'
        }`}
      >
        {isGstMode ? (
          <>
            Search Vendor / Party <span className="text-rose-500">*</span>
          </>
        ) : (
          'Paid To / Vendor (Optional)'
        )}
      </label>

      <div className="flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="flex-1 flex items-center justify-between gap-1 text-left outline-none cursor-pointer min-w-0 py-0.5 group"
          title="Click to select party"
        >
          <span
            className={`text-xs truncate ${
              isGstMode ? 'font-semibold' : 'font-medium'
            } ${value ? 'text-slate-800' : 'text-slate-400'}`}
          >
            {value || (isGstMode ? 'Type name or phone...' : 'Cash / Vendor Name...')}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-blue-600' : ''
            }`}
          />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onAddNew();
          }}
          className={`${
            isGstMode
              ? 'text-blue-600 hover:text-blue-700 text-[10px] font-bold shrink-0 px-1'
              : 'text-slate-500 hover:text-blue-600 p-0.5 rounded text-[10px] font-bold shrink-0'
          } cursor-pointer`}
          title="Add New Party"
        >
          {isGstMode ? '+ Add' : '+ Party'}
        </button>
      </div>

      {/* Floating Party Menu */}
      {isOpen && (
        <div
          className="absolute left-0 top-[calc(100%+6px)] w-full min-w-[280px] bg-white border border-slate-200 rounded-lg shadow-2xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150"
          style={{ minWidth: '100%' }}
        >
          {/* Search Box */}
          <div className="p-2 border-b border-slate-100 bg-slate-50/80">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name or phone..."
                className="w-full bg-white border border-slate-200 rounded-md pl-8 pr-7 py-1.5 text-xs text-slate-800 placeholder-slate-400 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-100"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setIsOpen(false);
                  }
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSearchQuery('');
                  }}
                  className="absolute right-2 text-slate-400 hover:text-slate-600 p-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Quick Cash Option */}
          <div className="px-2 pt-1 border-b border-slate-100">
            <button
              type="button"
              onClick={() => {
                onChange('Cash');
                setIsOpen(false);
                setSearchQuery('');
              }}
              className={`w-full text-left px-2.5 py-1.5 text-xs rounded flex items-center justify-between transition cursor-pointer mb-1 ${
                value === 'Cash'
                  ? 'bg-emerald-50 text-emerald-800 font-bold'
                  : 'hover:bg-slate-100 text-slate-800 font-semibold'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Cash Expense
              </span>
              {value === 'Cash' && <Check className="w-3.5 h-3.5 text-emerald-600" />}
            </button>
          </div>

          {/* Party List */}
          <div className="max-h-52 overflow-y-auto divide-y divide-slate-50">
            {filteredParties.length === 0 ? (
              <div className="p-3 text-center text-xs text-slate-400 italic">
                {searchQuery ? `No parties matching "${searchQuery}"` : 'No saved parties'}
              </div>
            ) : (
              filteredParties.map((p, idx) => {
                const isSelected = (value || '').toLowerCase() === (p.name || '').toLowerCase();
                return (
                  <button
                    key={p.id || idx}
                    type="button"
                    onClick={() => {
                      onChange(p.name);
                      setIsOpen(false);
                      setSearchQuery('');
                    }}
                    className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between transition cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50 text-blue-700 font-bold'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <div>
                      <div className="font-semibold text-slate-800">{p.name}</div>
                      <div className="text-[10px] text-slate-400">
                        {p.phone && p.phone !== '-' ? p.phone : ''}
                        {p.phone && p.phone !== '-' && p.gstin ? ' • ' : ''}
                        {p.gstin ? `GST: ${p.gstin}` : ''}
                      </div>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0 ml-2" />}
                  </button>
                );
              })
            )}
          </div>

          {/* Footer Add Party */}
          <div className="p-2 bg-slate-50 border-t border-slate-100">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsOpen(false);
                onAddNew();
              }}
              className="w-full py-1.5 px-3 flex items-center justify-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-700 hover:bg-blue-100/50 rounded-md transition cursor-pointer border border-dashed border-blue-200"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>+ Add New Party</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function AddExpenseFullPage({ onClose, onSave, editData = null }) {
  // 1. Multi-tab management
  const [tabs, setTabs] = useState(() => {
    if (editData) {
      const expNo = String(editData.expenseNo || editData.docNo || '1').replace(/^EXP-0*/i, '');
      const rawRows = editData.items || editData.rows || [];
      const formattedRows = rawRows.length > 0 ? rawRows.map((r, i) => {
        const qtyVal = parseFloat(r.qty) || 1;
        const rateVal = parseFloat(r.priceUnit || r.pricePerUnit || r.rate || r.amount || 0);
        const discPct = r.discountPercent || '';
        const discAmt = parseFloat(r.discountAmount || 0);
        const taxRate = r.taxPercent ? (String(r.taxPercent).includes('%') ? r.taxPercent : `${r.taxPercent}%`) : 'Select';
        const taxAmt = parseFloat(r.taxAmount || 0);
        const totAmt = parseFloat(r.amount || (qtyVal * rateVal));

        return {
          id: r.id || i + 1,
          item: r.item || r.name || editData.categoryName || 'Expense Item',
          itemCode: r.itemCode || r.code || '',
          hsn: r.hsn || r.hsnSac || '',
          description: r.description || '',
          qty: String(qtyVal),
          unit: r.unit || 'NOS',
          priceUnit: String(rateVal || ''),
          priceWithoutTax: r.priceWithoutTax !== false,
          discountPercent: discPct,
          discountAmount: discAmt,
          taxPercent: taxRate,
          taxAmount: taxAmt,
          amount: totAmt,
        };
      }) : [
        {
          id: 1,
          item: editData.categoryName || 'General Expense',
          itemCode: '',
          hsn: '',
          description: editData.description || '',
          qty: '1',
          unit: 'NOS',
          priceUnit: String(parseFloat(editData.total || editData.amount || 0)),
          priceWithoutTax: true,
          discountPercent: '',
          discountAmount: 0,
          taxPercent: 'Select',
          taxAmount: 0,
          amount: parseFloat(editData.total || editData.amount || 0),
        }
      ];

      return [
        {
          ...createInitialExpenseTab(1, expNo),
          id: 1,
          title: `Edit Expense #${expNo}`,
          isGstEnabled: Boolean(editData.isGst || editData.isGstEnabled),
          expenseCategory: editData.categoryName || editData.category || 'Office Rent & Maintenance',
          expenseNo: expNo,
          partyNameOrPhone: editData.partyName || editData.party || '',
          partyPhone: editData.phoneNo || editData.phone || '',
          partyGstin: editData.partyGstin || editData.gstin || '',
          stateOfSupply: editData.stateOfSupply || '',
          reverseCharge: Boolean(editData.reverseCharge),
          itcEligibility: editData.itcEligibility || 'Eligible',
          refBillNo: editData.refBillNo || editData.billNo || '',
          refBillDate: editData.refBillDate || '',
          poNo: editData.poNo || '',
          poDate: editData.poDate || '',
          billDate: editData.date ? formatDateDisplay(editData.date) : formatDateDisplay(new Date()),
          time: editData.time ? formatToDisplayTime(editData.time) : getCurrentLocalDisplayTimeString(),
          paymentType: editData.paymentType || editData.type || 'Cash',
          bankAccountId: editData.bankAccountId || editData.accountId || '',
          chequeRefNo: editData.chequeRefNo || '',
          amountPaid: editData.amountPaid !== undefined ? String(editData.amountPaid) : '',
          descriptionText: editData.description || editData.notes || '',
          showDescription: Boolean(editData.description || editData.notes),
          termsText: editData.terms || '',
          showTerms: Boolean(editData.terms),
          rows: formattedRows,
          originalRecordId: editData.id,
        }
      ];
    }
    const saved = ensureUniqueTabNumbers(salesStorage.getExpenseDraftTabs(), 'Expense #');
    if (saved && Array.isArray(saved) && saved.length > 0) return saved;
    return [createInitialExpenseTab(1, '1')];
  });

  const [activeTabId, setActiveTabId] = useState(() => (tabs && tabs[0]?.id) || 1);

  // Sync draft tabs to storage cache
  useEffect(() => {
    // A saved expense being edited is never a draft: it would come back as a "new" expense.
    if (!editData && tabs && tabs.length > 0) {
      salesStorage.saveExpenseDraftTabs(tabs);
    }
  }, [tabs, editData]);

  // Current active tab object
  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0] || createInitialExpenseTab(1, '1');

  // Attachment drafts per tab (files to upload / attachments to remove when the expense is saved).
  const [attachmentDrafts, setAttachmentDrafts] = useState({});
  useUnsavedTabs(tabs, Object.values(attachmentDrafts).some((d) => d.pending.length > 0 || d.removedIds.length > 0));
  const currentAttachmentDraft = attachmentDrafts[currentTab.id] || emptyAttachmentDraft();
  const updateCurrentAttachmentDraft = (fn) => setAttachmentDrafts((prev) => ({
    ...prev,
    [currentTab.id]: fn(prev[currentTab.id] || emptyAttachmentDraft()),
  }));

  // Scoped updater for active tab
  const updateCurrentTab = (updates) => {
    setTabs((prev) =>
      prev.map((t) => {
        if (t.id === currentTab.id) {
          const applied = typeof updates === 'function' ? updates(t) : updates;
          return { ...t, ...applied };
        }
        return t;
      })
    );
  };

  // Values from current active tab
  const {
    isGstEnabled = false,
    expenseCategory = 'Office Rent & Maintenance',
    expenseNo = '1',
    partyNameOrPhone = '',
    partyPhone = '',
    partyGstin = '',
    stateOfSupply = '',
    reverseCharge = false,
    itcEligibility = 'Eligible',
    refBillNo = '',
    refBillDate = '',
    poNo = '',
    poDate = '',
    billDate = formatDateDisplay(new Date()),
    time = getCurrentLocalDisplayTimeString(),
    paymentTerms = 'Due on Receipt',
    dueDate = formatDateDisplay(new Date()),
    rows = [],
    paymentType = 'Cash',
    bankAccountId = '',
    chequeRefNo = '',
    amountPaid = '',
    descriptionText = '',
    showDescription = false,
    termsText = '',
    showTerms = false,
    selectedImageName = '',
    selectedImageData = null,
    selectedDocName = '',
    selectedDocData = null,
    overallDiscountPercent = '',
    overallDiscountAmount = '',
    overallTaxRate = 'NONE',
    isRoundOff = true,
  } = currentTab;

  // Active business profile for State detection (Intra vs Inter-state)
  const [businessProfile, setBusinessProfile] = useState(() => businessProfileService.getProfile());
  useEffect(() => {
    setBusinessProfile(businessProfileService.getProfile());
  }, []);

  // Parties & Accounts
  const [partiesList, setPartiesList] = useState(() => partiesStorage.getParties());
  useEffect(() => {
    const handlePartiesUpdate = () => setPartiesList(partiesStorage.getParties());
    window.addEventListener(partiesStorage.EVENT_NAME, handlePartiesUpdate);
    return () => window.removeEventListener(partiesStorage.EVENT_NAME, handlePartiesUpdate);
  }, []);

  const [bankAccounts, setBankAccounts] = useState(() => accountsStorage.getBankAccounts());
  useEffect(() => {
    accountsStorage.syncFromBackend().then(() => {
      setBankAccounts(accountsStorage.getBankAccounts());
    });
    const handleAccUpdate = () => setBankAccounts(accountsStorage.getBankAccounts());
    window.addEventListener(accountsStorage.EVENT_NAME, handleAccUpdate);
    return () => window.removeEventListener(accountsStorage.EVENT_NAME, handleAccUpdate);
  }, []);

  // Catalog items for autocomplete (filtered strictly to Services for Expense section)
  const [catalogItems, setCatalogItems] = useState(() => getLiveCatalogItems());
  useEffect(() => {
    const handleUpdate = () => {
      setCatalogItems(getLiveCatalogItems());
    };
    handleUpdate();
    window.addEventListener(itemsStorage.EVENT_NAME, handleUpdate);
    window.addEventListener('taxzilla_sales_data_updated', handleUpdate);
    return () => {
      window.removeEventListener(itemsStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener('taxzilla_sales_data_updated', handleUpdate);
    };
  }, []);

  const serviceCatalogItems = useMemo(() => {
    const fromCatalog = (catalogItems || []).filter(
      (ci) => ci.isService || (ci.type && ci.type.toLowerCase() === 'service') || (ci.category && ci.category.toLowerCase() === 'services')
    );
    const directServices = (itemsStorage.getServices ? itemsStorage.getServices() : []).map((s) => {
      const rawPrice = s.salePrice ?? s.salesPrice ?? s.price ?? s.charge ?? s.rate ?? 0;
      const priceNum = parseFloat(String(rawPrice).replace(/[^0-9.]/g, '')) || 0;
      const hsnVal = s.sac || s.hsnSac || s.hsn || '';
      return {
        id: s.id,
        name: s.name,
        code: s.code || s.itemCode || '',
        itemCode: s.code || s.itemCode || '',
        hsn: hsnVal,
        hsnSac: hsnVal,
        sac: hsnVal,
        category: s.category || s.itemCategory || 'Services',
        salePrice: priceNum,
        salesPrice: priceNum,
        price: priceNum,
        purchasePrice: parseFloat(String(s.purchasePrice || 0).replace(/[^0-9.]/g, '')) || 0,
        unit: s.unit || s.unitName || 'NOS',
        taxPercent: s.taxPercent !== undefined ? String(s.taxPercent).replace(/[^0-9.]/g, '') : (s.taxRate !== undefined ? String(s.taxRate).replace(/[^0-9.]/g, '') : '18'),
        description: s.description || s.name || '',
        isService: true,
        type: 'Service',
      };
    });

    const seen = new Set();
    const result = [];
    [...fromCatalog, ...directServices].forEach((item) => {
      if (!item || !item.name) return;
      const key = (item.name || '').trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(item);
      }
    });
    return result;
  }, [catalogItems]);

  // Dynamic Categories
  const [customCategories, setCustomCategories] = useState(DEFAULT_CATEGORIES);
  // Saved categories by lower-case name: { id, itcEligible } (a category's default ITC eligibility, section 17(5)).
  const [categoryMeta, setCategoryMeta] = useState({});
  useEffect(() => {
    api.expenses.listCategories().then((res) => {
      if (Array.isArray(res) && res.length > 0) {
        const names = res.map((c) => c.name || c).filter(Boolean);
        setCustomCategories(() => Array.from(new Set([...DEFAULT_CATEGORIES, ...names])));
        setCategoryMeta(Object.fromEntries(res.filter((c) => c && c.name && c.id)
          .map((c) => [c.name.trim().toLowerCase(), { id: c.id, itcEligible: c.itcEligible !== false }])));
      }
    }).catch(() => {});
  }, []);

  // Table Column Visibility State
  const [visibleColumns, setVisibleColumns] = useState({
    itemCode: false,
    hsn: true,
    description: true,
    unit: true,
    priceWithoutTax: true,
    discount: true,
    tax: true,
  });

  // UI Modals & Popovers
  const [showCalculator, setShowCalculator] = useState(false);
  const [showColumnSettings, setShowColumnSettings] = useState(false);
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [showAddPartyModal, setShowAddPartyModal] = useState(false);
  const [newPartyForm, setNewPartyForm] = useState({
    name: '',
    phone: '',
    gstin: '',
    state: businessProfile?.state || '',
    address: '',
  });
  const [showAddPaymentModal, setShowAddPaymentModal] = useState(false);
  const [newAccountForm, setNewAccountForm] = useState({
    name: '',
    accountNumber: '',
    bankName: '',
    ifsc: '',
  });
  const [showShareDropdown, setShowShareDropdown] = useState(false);
  const [showMoreHeaderFields, setShowMoreHeaderFields] = useState(false);

  // Autocomplete dropdown state for row item
  const [activeItemSuggestRowId, setActiveItemSuggestRowId] = useState(null);
  const itemInputRefs = useRef({});

  // Scoped setters
  const setIsGstEnabled = (val) =>
    updateCurrentTab((t) => ({ isGstEnabled: typeof val === 'function' ? val(t.isGstEnabled) : val }));
  // Choosing a category applies its default ITC eligibility (the user can still change it for this expense).
  const setExpenseCategory = (val) => {
    const meta = categoryMeta[String(val || '').trim().toLowerCase()];
    updateCurrentTab(meta ? { expenseCategory: val, itcEligibility: meta.itcEligible ? 'Eligible' : 'Ineligible' } : { expenseCategory: val });
  };
  const setExpenseNo = (val) => updateCurrentTab({ expenseNo: val });
  const setPartyNameOrPhone = (val) => updateCurrentTab({ partyNameOrPhone: val });
  const setPartyPhone = (val) => updateCurrentTab({ partyPhone: val });
  const setPartyGstin = (val) => updateCurrentTab({ partyGstin: val });
  const setStateOfSupply = (val) => updateCurrentTab({ stateOfSupply: val });
  const setReverseCharge = (val) =>
    updateCurrentTab((t) => ({ reverseCharge: typeof val === 'function' ? val(t.reverseCharge) : val }));
  const setItcEligibility = (val) => updateCurrentTab({ itcEligibility: val });
  const setRefBillNo = (val) => updateCurrentTab({ refBillNo: val });
  const setPoNo = (val) => updateCurrentTab({ poNo: val });
  const setBillDate = (val) => updateCurrentTab({ billDate: val });
  const setTime = (val) => updateCurrentTab({ time: val });
  const setPaymentTerms = (val) => updateCurrentTab({ paymentTerms: val });
  const setDueDate = (val) => updateCurrentTab({ dueDate: val });
  const setPaymentType = (val) => updateCurrentTab({ paymentType: val });
  const setBankAccountId = (val) => updateCurrentTab({ bankAccountId: val });
  const setChequeRefNo = (val) => updateCurrentTab({ chequeRefNo: val });
  const setAmountPaid = (val) => updateCurrentTab({ amountPaid: val });
  const setDescriptionText = (val) => updateCurrentTab({ descriptionText: val });
  const setShowDescription = (val) =>
    updateCurrentTab((t) => ({ showDescription: typeof val === 'function' ? val(t.showDescription) : val }));
  const setTermsText = (val) => updateCurrentTab({ termsText: val });
  const setShowTerms = (val) =>
    updateCurrentTab((t) => ({ showTerms: typeof val === 'function' ? val(t.showTerms) : val }));
  const setOverallDiscountPercent = (val) => updateCurrentTab({ overallDiscountPercent: val });
  const setOverallDiscountAmount = (val) => updateCurrentTab({ overallDiscountAmount: val });
  const setOverallTaxRate = (val) => updateCurrentTab({ overallTaxRate: val });
  const setIsRoundOff = (val) =>
    updateCurrentTab((t) => ({ isRoundOff: typeof val === 'function' ? val(t.isRoundOff) : val }));

  const setRows = (newRowsOrUpdater) => {
    updateCurrentTab((t) => ({
      rows: typeof newRowsOrUpdater === 'function' ? newRowsOrUpdater(t.rows) : newRowsOrUpdater,
    }));
  };

  // Add / Delete / Modify Row Handlers
  const handleAddRow = () => {
    setRows((prev) => [
      ...prev,
      createInitialRow(Date.now() + Math.random()),
    ]);
  };

  const handleDeleteRow = (id) => {
    setRows((prev) => {
      if (prev.length > 1) {
        return prev.filter((r) => r.id !== id);
      }
      return [createInitialRow(Date.now())];
    });
  };

  const handleRowChange = (id, field, value) => {
    setRows((prevRows) =>
      prevRows.map((row) => {
        if (row.id !== id) return row;
        let updated = { ...row, [field]: value };

        // If user typed/pasted an exact match for a service name, auto-populate service details
        if (field === 'item' && value && value.trim()) {
          const clean = value.trim().toLowerCase();
          const matched = serviceCatalogItems.find(
            (s) => (s.name || '').trim().toLowerCase() === clean
          );
          if (matched) {
            const rawRate = (matched.purchasePrice && Number(matched.purchasePrice) > 0)
              ? matched.purchasePrice
              : (matched.salePrice || matched.salesPrice || matched.price || matched.rate || matched.purchasePrice || 0);
            const autoRate = parseFloat(String(rawRate).replace(/[^0-9.]/g, '')) || 0;
            const hsnVal = matched.sac || matched.hsnSac || matched.hsn || matched.code || matched.itemCode || '';
            const rawTaxRate = matched.taxPercent !== undefined && matched.taxPercent !== null && matched.taxPercent !== '' ? matched.taxPercent : (matched.taxRate ?? '');
            const taxRateNum = parseFloat(String(rawTaxRate).replace(/[^0-9.]/g, '')) || 0;

            if (autoRate > 0) updated.priceUnit = String(autoRate);
            if (hsnVal) updated.hsn = hsnVal;
            if (matched.unit || matched.unitName) updated.unit = matched.unit || matched.unitName;
            if (taxRateNum > 0) updated.taxPercent = `${taxRateNum}%`;
            else if (rawTaxRate === '0' || rawTaxRate === 0 || rawTaxRate === '0%') updated.taxPercent = '0%';
            if (!updated.description || updated.description === row.item) {
              updated.description = matched.description || matched.name;
            }
          }
        }

        const qty = parseFloat(updated.qty) || 0;
        const rate = parseFloat(updated.priceUnit) || 0;
        const isWithoutTax = updated.priceWithoutTax !== false;

        let taxRateNum = 0;
        if (updated.taxPercent && updated.taxPercent !== 'Select' && updated.taxPercent !== 'Exempt') {
          taxRateNum = parseFloat(String(updated.taxPercent).replace(/[^0-9.]/g, '')) || 0;
        }

        let baseTotal = qty * rate;
        let discAmt = 0;

        if (field === 'discountPercent') {
          const pct = parseFloat(value) || 0;
          discAmt = pct > 0 ? (baseTotal * pct) / 100 : 0;
          updated.discountAmount = discAmt ? discAmt.toFixed(2) : 0;
        } else if (field === 'discountAmount') {
          discAmt = parseFloat(value) || 0;
          updated.discountPercent = baseTotal > 0 && discAmt > 0 ? ((discAmt / baseTotal) * 100).toFixed(1) : '';
        } else {
          if (updated.discountPercent) {
            discAmt = (baseTotal * (parseFloat(updated.discountPercent) || 0)) / 100;
            updated.discountAmount = discAmt ? discAmt.toFixed(2) : 0;
          } else if (updated.discountAmount) {
            discAmt = parseFloat(updated.discountAmount) || 0;
          }
        }

        let taxable = Math.max(0, baseTotal - discAmt);
        let taxAmt = 0;
        let finalRowAmount = 0;

        if (isWithoutTax) {
          taxAmt = (taxable * taxRateNum) / 100;
          finalRowAmount = taxable + taxAmt;
        } else {
          // Inclusive of tax
          taxable = taxRateNum > 0 ? taxable / (1 + taxRateNum / 100) : taxable;
          taxAmt = baseTotal - taxable;
          finalRowAmount = baseTotal - discAmt;
        }

        updated.taxAmount = taxAmt ? parseFloat(taxAmt.toFixed(2)) : 0;
        updated.amount = finalRowAmount ? parseFloat(finalRowAmount.toFixed(2)) : 0;

        return updated;
      })
    );
  };

  // Autocomplete Select Item Handler (Services)
  const handleSelectCatalogItem = (rowId, item) => {
    setActiveItemSuggestRowId(null);
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;

        // Resolve rate: for services/expenses, price is in salePrice/salesPrice/price or purchasePrice
        const rawRate = (item.purchasePrice && Number(item.purchasePrice) > 0)
          ? item.purchasePrice
          : (item.salePrice || item.salesPrice || item.price || item.rate || item.purchasePrice || 0);
        const rate = parseFloat(String(rawRate).replace(/[^0-9.]/g, '')) || 0;
        const qty = parseFloat(r.qty) || 1;

        let resolvedTax = 'Select';
        const rawTaxRate = item.taxPercent !== undefined && item.taxPercent !== null && item.taxPercent !== '' ? item.taxPercent : (item.taxRate ?? '');
        const taxRateNum = parseFloat(String(rawTaxRate).replace(/[^0-9.]/g, '')) || 0;
        if (taxRateNum > 0) {
          resolvedTax = `${taxRateNum}%`;
        } else if (rawTaxRate === '0' || rawTaxRate === 0 || rawTaxRate === '0%') {
          resolvedTax = '0%';
        } else if (String(rawTaxRate).toLowerCase() === 'exempt') {
          resolvedTax = 'Exempt';
        }

        const isWithoutTax = r.priceWithoutTax !== false;

        let baseTotal = qty * rate;
        let discPct = parseFloat(r.discountPercent) || 0;
        let discAmt = discPct > 0 ? (baseTotal * discPct) / 100 : (parseFloat(r.discountAmount) || 0);
        let taxable = Math.max(0, baseTotal - discAmt);
        let taxAmt = 0;
        let finalAmount = 0;

        if (isWithoutTax) {
          taxAmt = taxRateNum > 0 ? (taxable * taxRateNum) / 100 : 0;
          finalAmount = taxable + taxAmt;
        } else {
          taxable = taxRateNum > 0 ? taxable / (1 + taxRateNum / 100) : taxable;
          taxAmt = baseTotal - taxable;
          finalAmount = baseTotal - discAmt;
        }

        const hsnVal = item.sac || item.hsnSac || item.hsn || item.code || item.itemCode || '';

        return {
          ...r,
          item: item.name || '',
          itemCode: item.code || item.itemCode || '',
          hsn: hsnVal,
          description: item.description || item.name || r.description || '',
          unit: item.unit || item.unitName || 'NOS',
          priceUnit: String(rate),
          discountPercent: r.discountPercent || '',
          discountAmount: discAmt ? discAmt.toFixed(2) : 0,
          taxPercent: resolvedTax,
          taxAmount: taxAmt ? parseFloat(taxAmt.toFixed(2)) : 0,
          amount: parseFloat(finalAmount.toFixed(2)),
          isService: true,
        };
      })
    );
  };

  // Handle party selection
  const handleSelectParty = (pName) => {
    setPartyNameOrPhone(pName);
    const matched = partiesList.find((p) => p.name === pName);
    if (matched) {
      if (matched.phone && matched.phone !== '-') {
        setPartyPhone(matched.phone);
      }
      if (matched.gstin) {
        setPartyGstin(matched.gstin);
      }
      if (matched.state) {
        setStateOfSupply(matched.state);
      }
    }
  };

  // Calculations & Totals
  const calculatedTotals = useMemo(() => {
    let totalQty = 0;
    let subtotal = 0;
    let totalTax = 0;
    let totalDiscount = 0;

    rows.forEach((r) => {
      totalQty += parseFloat(r.qty) || 0;
      totalDiscount += parseFloat(r.discountAmount) || 0;
      totalTax += parseFloat(r.taxAmount) || 0;
      subtotal += parseFloat(r.amount) || 0;
    });

    let overallDiscAmt = 0;
    if (overallDiscountAmount) {
      overallDiscAmt = parseFloat(overallDiscountAmount) || 0;
    } else if (overallDiscountPercent) {
      overallDiscAmt = (subtotal * (parseFloat(overallDiscountPercent) || 0)) / 100;
    }

    const afterDiscount = Math.max(0, subtotal - overallDiscAmt);

    let overallTaxAmt = 0;
    if (overallTaxRate && overallTaxRate !== 'NONE') {
      const rate = parseFloat(overallTaxRate.replace(/[^0-9.]/g, '')) || 0;
      overallTaxAmt = (afterDiscount * rate) / 100;
    }

    const combinedTax = totalTax + overallTaxAmt;
    const rawTotal = afterDiscount + overallTaxAmt;

    const roundOffDiff = isRoundOff ? Math.round(rawTotal) - rawTotal : 0;
    const finalTotal = isRoundOff ? Math.round(rawTotal) : rawTotal;

    // GST Breakdown based on supply state vs business state
    const bizState = (businessProfile?.state || businessProfile?.stateName || '').trim().toLowerCase();
    const supplyState = (stateOfSupply && stateOfSupply !== 'Select' ? stateOfSupply : bizState).trim().toLowerCase();
    const isIntraState = !isGstEnabled || bizState === supplyState;
    // Without both states the tax cannot be split into CGST/SGST or IGST; the total is the same.
    const isSupplyKnown = Boolean(bizState && supplyState);

    const cgst = isIntraState ? combinedTax / 2 : 0;
    const sgst = isIntraState ? combinedTax / 2 : 0;
    const igst = !isIntraState ? combinedTax : 0;

    const parsedPaid = amountPaid !== '' ? parseFloat(amountPaid) || 0 : (paymentType === 'Credit / Pay Later' ? 0 : finalTotal);
    const balanceDue = Math.max(0, finalTotal - parsedPaid);

    return {
      totalQty,
      totalDiscount: totalDiscount.toFixed(2),
      subtotal: subtotal.toFixed(2),
      totalTax: combinedTax.toFixed(2),
      overallTaxAmt: overallTaxAmt.toFixed(2),
      overallDiscAmt: overallDiscAmt.toFixed(2),
      cgst: cgst.toFixed(2),
      sgst: sgst.toFixed(2),
      igst: igst.toFixed(2),
      isIntraState,
      isSupplyKnown,
      roundOffDiff: roundOffDiff.toFixed(2),
      finalTotal: finalTotal.toFixed(2),
      finalTotalNum: finalTotal,
      paidAmount: parsedPaid.toFixed(2),
      balanceDue: balanceDue.toFixed(2),
      inWords: numberToWordsInINR(finalTotal),
    };
  }, [
    rows,
    overallDiscountAmount,
    overallDiscountPercent,
    overallTaxRate,
    isRoundOff,
    isGstEnabled,
    stateOfSupply,
    businessProfile,
    amountPaid,
    paymentType,
  ]);

  // Tab Handlers
  const handleAddNewTab = () => {
    const nextNum = getNextUniqueTabNumber(tabs);
    const newId = Date.now();
    const newTab = createInitialExpenseTab(newId, String(nextNum));
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newId);
  };

  const handleCloseTab = (tabIdToClose, e) => {
    if (e) e.stopPropagation();
    if (tabs.length === 1) {
      if (onClose) onClose({ discardDraft: true });
      return;
    }
    const remaining = tabs.filter((t) => t.id !== tabIdToClose);
    setTabs(remaining);
    if (activeTabId === tabIdToClose) {
      setActiveTabId(remaining[remaining.length - 1].id);
    }
  };

  // Build current expense object for saving, sharing, and printing
  const buildCurrentExpenseRecord = () => {
    const expNumClean = expenseNo?.startsWith('EXP-') ? expenseNo : `EXP-${String(expenseNo).padStart(4, '0')}`;
    const validItems = rows.filter((r) => r.item.trim() || r.amount > 0);

    const paidNum = parseFloat(calculatedTotals.paidAmount) || 0;
    const finalTotalNum = parseFloat(calculatedTotals.finalTotal) || 0;
    let paymentStatus = 'Paid';
    if (paidNum <= 0) paymentStatus = 'Unpaid';
    else if (paidNum < finalTotalNum) paymentStatus = 'Partial';

    return {
      id: currentTab.originalRecordId || Date.now(),
      expenseNo: expNumClean,
      docNo: expNumClean,
      billNumber: expNumClean,
      billNo: expNumClean,
      date: billDate,
      time,
      categoryName: expenseCategory || 'General Expense',
      category: expenseCategory || 'General Expense',
      partyName: partyNameOrPhone || 'Cash',
      party: partyNameOrPhone || 'Cash',
      phoneNo: partyPhone || '',
      partyGstin: partyGstin || '',
      stateOfSupply: stateOfSupply || '',
      // Ledger: Input CGST + SGST (INTRA) or Input IGST (INTER); empty when the states are not known (server derives).
      gstSupplyType: calculatedTotals.isSupplyKnown ? (calculatedTotals.isIntraState ? 'INTRA' : 'INTER') : '',
      isGst: Boolean(isGstEnabled),
      isGstEnabled: Boolean(isGstEnabled),
      reverseCharge: Boolean(reverseCharge),
      itcEligibility,
      refBillNo: refBillNo || '',
      refBillDate: refBillDate || '',
      poNo: poNo || '',
      poDate: poDate || '',
      paymentTerms,
      dueDate,
      paymentType,
      bankAccountId,
      chequeRefNo: (paymentType === 'Cheque' || paymentType === 'Bank Transfer' || paymentType === 'UPI / QR') ? chequeRefNo : '',
      items: validItems.length > 0 ? validItems : rows,
      rows: validItems.length > 0 ? validItems : rows,
      subtotal: parseFloat(calculatedTotals.subtotal) || 0,
      discountAmount: parseFloat(calculatedTotals.totalDiscount) + parseFloat(calculatedTotals.overallDiscAmt),
      taxAmount: parseFloat(calculatedTotals.totalTax) || 0,
      total: finalTotalNum,
      amount: finalTotalNum,
      amountPaid: paidNum,
      balance: parseFloat(calculatedTotals.balanceDue) || 0,
      status: paymentStatus,
      description: descriptionText || '',
      notes: descriptionText || '',
      terms: termsText || '',
      imageAttachment: selectedImageName,
      imageData: selectedImageData,
      docAttachment: selectedDocName,
      docData: selectedDocData,
    };
  };

  // Save Expense Handler
  const handleSave = async (options = {}) => {
    const { andNew = false, andPrint = false } = options;

    if (!expenseCategory.trim()) {
      alert('Please select or specify an Expense Category');
      return;
    }

    const expenseRecord = buildCurrentExpenseRecord();

    // 1. Save in local reactive storage and sync directly to PostgreSQL database
    try {
      await salesStorage.saveExpense(expenseRecord);
    } catch (e) {
      alert(`Could not save the expense: ${e?.message || 'unknown error'}. Your changes were not saved.`);
      return;
    }

    // Attachments: removals and new files are applied now that the expense exists on the server.
    const attachmentDraft = attachmentDrafts[currentTab.id];
    if (attachmentDraft && (attachmentDraft.pending.length > 0 || attachmentDraft.removedIds.length > 0)) {
      const { failed } = await commitExpenseAttachments(expenseRecord.id, attachmentDraft);
      if (!isSavedExpenseId(expenseRecord.id)) {
        alert('The expense was saved only on this device, so its attachments could not be uploaded. Open it again once it is saved on the server.');
      } else if (failed.length > 0) {
        alert(`The expense was saved, but some attachments could not be updated:\n${failed.join('\n')}`);
      }
    }
    setAttachmentDrafts((prev) => {
      const next = { ...prev };
      delete next[currentTab.id];
      return next;
    });

    if (andPrint) {
      printDocument({ ...expenseRecord, linesLoaded: true }, 'expense', { afterSave: true });
    }

    if (andNew) {
      alert(`Expense ${expenseRecord.expenseNo} saved successfully!`);
      const nextNum = getNextUniqueTabNumber(tabs);
      const newId = Date.now();
      const freshTab = createInitialExpenseTab(newId, String(nextNum));
      setTabs((prev) => prev.map((t) => (t.id === currentTab.id ? freshTab : t)));
      return;
    }

    if (tabs.length > 1) {
      alert(`Expense ${expenseRecord.expenseNo} of ₹ ${expenseRecord.total} saved successfully!`);
      const remaining = tabs.filter((t) => t.id !== currentTab.id);
      setTabs(remaining);
      setActiveTabId(remaining[remaining.length - 1].id);
    } else {
      if (!editData) salesStorage.clearExpenseDraftTabs();
      if (onSave) {
        onSave(expenseRecord);
      } else {
        alert(`Expense ${expenseRecord.expenseNo} of ₹ ${expenseRecord.total} saved successfully!`);
        if (onClose) onClose();
      }
    }
  };

  // Add Category Modal opener with optional initial name
  const handleOpenAddCategoryModal = (initialName = '') => {
    if (typeof initialName === 'string' && initialName.trim()) {
      setNewCategoryName(initialName.trim());
    } else {
      setNewCategoryName('');
    }
    setShowAddCategoryModal(true);
  };

  // Add Category Handler
  const handleAddNewCategory = () => {
    if (!newCategoryName.trim()) return;
    const cat = newCategoryName.trim();
    if (!customCategories.includes(cat)) {
      setCustomCategories((prev) => [...prev, cat]);
      api.expenses.createCategory(cat).catch(() => {});
    }
    setExpenseCategory(cat);
    setNewCategoryName('');
    setShowAddCategoryModal(false);
  };

  // Add Party Handler
  const handleAddNewParty = () => {
    if (!newPartyForm.name.trim()) {
      alert('Party name is required');
      return;
    }
    const createdParty = {
      id: `party-${Date.now()}`,
      name: newPartyForm.name.trim(),
      phone: newPartyForm.phone.trim() || '-',
      gstin: newPartyForm.gstin.trim() || '',
      state: newPartyForm.state || '',
      address: newPartyForm.address.trim() || '',
      balance: 0,
    };
    partiesStorage.saveParty(createdParty);
    setPartyNameOrPhone(createdParty.name);
    if (createdParty.phone !== '-') setPartyPhone(createdParty.phone);
    if (createdParty.gstin) setPartyGstin(createdParty.gstin);
    if (createdParty.state) setStateOfSupply(createdParty.state);

    setNewPartyForm({
      name: '',
      phone: '',
      gstin: '',
      state: businessProfile?.state || '',
      address: '',
    });
    setShowAddPartyModal(false);
  };

  // Add Account / Payment Type Handler
  const handleAddNewAccount = () => {
    if (!newAccountForm.name.trim()) return;
    const newAcc = {
      id: `acc-${Date.now()}`,
      name: newAccountForm.name.trim(),
      bank: newAccountForm.bankName.trim() || newAccountForm.name.trim(),
      acNo: newAccountForm.accountNumber.trim() || 'N/A',
      ifsc: newAccountForm.ifsc.trim() || 'N/A',
      balance: 0,
      type: 'BANK',
    };
    setBankAccounts((prev) => [...prev, newAcc]);
    setBankAccountId(newAcc.id);
    setNewAccountForm({ name: '', accountNumber: '', bankName: '', ifsc: '' });
    setShowAddPaymentModal(false);
  };

  // Share handlers
  const handleShareWhatsApp = () => {
    const exp = buildCurrentExpenseRecord();
    const text = `Taxzilla Expense Voucher\nVoucher No: ${exp.expenseNo}\nDate: ${exp.date}\nCategory: ${exp.categoryName}\nParty: ${exp.partyName}\nTotal Amount: ₹ ${exp.total}\nStatus: ${exp.status}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
    setShowShareDropdown(false);
  };

  const handleShareEmail = () => {
    const exp = buildCurrentExpenseRecord();
    const subject = `Expense Voucher - ${exp.expenseNo}`;
    const body = `Dear Team,\n\nPlease find the details for Expense Voucher ${exp.expenseNo}:\nDate: ${exp.date}\nCategory: ${exp.categoryName}\nParty: ${exp.partyName}\nTotal: ₹ ${exp.total}\n\nRegards,\n${businessProfile?.businessName || 'Taxzilla'}`;
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setShowShareDropdown(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-white flex flex-col font-sans text-slate-800 overflow-y-auto animate-in fade-in duration-150">
      
      {/* 1. TOP TABS BAR */}
      <div className="bg-slate-100 border-b border-slate-200 px-4 pt-2 flex items-center justify-between select-none shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                onClick={() => setActiveTabId(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-t-lg text-xs font-semibold cursor-pointer border-t border-x border-slate-200 transition select-none ${
                  isActive
                    ? 'bg-white text-slate-900 border-b-0 shadow-2xs font-bold'
                    : 'bg-slate-200/60 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <span>{tab.title}</span>
                <button
                  type="button"
                  onClick={(e) => handleCloseTab(tab.id, e)}
                  className="text-slate-400 hover:text-slate-700 hover:bg-slate-300/50 rounded p-0.5 transition cursor-pointer"
                  title="Close Tab"
                >
                  ✕
                </button>
              </div>
            );
          })}

          {/* Plus Add Tab */}
          <button
            type="button"
            onClick={handleAddNewTab}
            className="w-5 h-5 bg-blue-600 hover:bg-blue-700 text-white rounded-full flex items-center justify-center text-xs ml-1 transition cursor-pointer shrink-0 shadow-2xs"
            title="Add Expense Tab"
          >
            <Plus className="w-3 h-3 stroke-[3]" />
          </button>
        </div>

        {/* Top Right Controls */}
        <div className="flex items-center gap-3 pb-1 text-slate-500">
          <button
            type="button"
            title="Print / Preview Voucher"
            onClick={() => printDocument({ ...buildCurrentExpenseRecord(), linesLoaded: true }, 'expense')}
            className="hover:text-blue-600 transition cursor-pointer p-1 rounded hover:bg-slate-200"
          >
            <Printer className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Calculator"
            onClick={() => setShowCalculator(true)}
            className="hover:text-blue-600 transition cursor-pointer p-1 rounded hover:bg-slate-200"
          >
            <Calculator className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Table Columns & Form Settings"
            onClick={() => setShowColumnSettings(true)}
            className="hover:text-blue-600 transition cursor-pointer p-1 rounded hover:bg-slate-200"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close"
            className="hover:text-rose-600 hover:bg-rose-50 rounded p-1 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. SUB HEADER: TITLE & GST TOGGLE */}
      <div className="px-6 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-5">
          <h1 className="text-base font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Expense</span>
            <span className="text-[11px] font-normal text-slate-400">| Voucher & Payment</span>
          </h1>

          {/* GST Toggle Switch */}
          <div className="flex items-center gap-2.5 select-none bg-slate-50 border border-slate-200 px-3 py-1 rounded-full">
            <span className="text-xs font-semibold text-slate-700">GST Mode</span>
            <button
              type="button"
              onClick={() => setIsGstEnabled(!isGstEnabled)}
              className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors duration-200 ease-in-out cursor-pointer ${
                isGstEnabled ? 'bg-blue-600 justify-end' : 'bg-slate-300 justify-start'
              }`}
            >
              <div className="w-4 h-4 rounded-full bg-white shadow-md transform transition-transform" />
            </button>
            <span className={`text-[10px] font-bold ${isGstEnabled ? 'text-blue-600' : 'text-slate-400'}`}>
              {isGstEnabled ? 'ON (Tax Invoice)' : 'OFF'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowMoreHeaderFields(!showMoreHeaderFields)}
          className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
        >
          <span>{showMoreHeaderFields ? 'Hide Details' : '+ More Header Details (Ref/PO/Terms)'}</span>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showMoreHeaderFields ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {/* 3. FORM HEADER SECTION */}
      <div className="px-6 py-4 bg-white border-b border-slate-100 shrink-0">
        {!isGstEnabled ? (
          /* GST OFF: VIEW */
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-6">
              
              {/* Left Column: Category & Optional Party Selection */}
              <div className="flex flex-wrap items-center gap-4">
                {/* Expense Category box */}
                <div className="w-80">
                  <CategorySelectDropdown
                    value={expenseCategory}
                    onChange={setExpenseCategory}
                    options={customCategories}
                    onAddNew={handleOpenAddCategoryModal}
                    isGstMode={false}
                  />
                </div>

                {/* Optional Vendor/Party box */}
                <div className="w-72">
                  <PartySelectDropdown
                    value={partyNameOrPhone}
                    onChange={handleSelectParty}
                    parties={partiesList}
                    onAddNew={() => setShowAddPartyModal(true)}
                    isGstMode={false}
                  />
                </div>
              </div>

              {/* Right Column: Expense No, Date, Time */}
              <div className="space-y-1.5 text-xs text-slate-700">
                <div className="flex items-center justify-end gap-3">
                  <span className="text-slate-400 font-medium">Expense No</span>
                  <input
                    type="text"
                    value={expenseNo}
                    onChange={(e) => setExpenseNo(e.target.value)}
                    className="w-28 text-right font-bold text-slate-900 border-b border-slate-200 outline-none focus:border-blue-500 font-mono"
                  />
                </div>

                <div className="flex items-center justify-end gap-3">
                  <span className="text-slate-400 font-medium">Date:</span>
                  <div className="flex items-center justify-end">
                    <AppDatePicker
                      value={billDate}
                      onChange={(d) => setBillDate(d)}
                      outputFormat="DD/MM/YYYY"
                      align="right"
                      className="font-medium text-slate-800"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3">
                  <span className="text-slate-400 font-medium">Time:</span>
                  <div className="flex items-center justify-end">
                    <AppTimePicker
                      value={time}
                      onChange={(t) => setTime(t)}
                      outputFormat="12h"
                      align="right"
                      className="font-medium text-slate-800"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Expandable fields (Ref No, PO No, Due Date) */}
            {showMoreHeaderFields && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-1 md:grid-cols-4 gap-4 animate-in fade-in duration-150">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-1">Vendor Bill / Ref No.</label>
                  <input
                    type="text"
                    value={refBillNo}
                    onChange={(e) => setRefBillNo(e.target.value)}
                    placeholder="e.g. INV-9821"
                    className="w-full text-xs p-1.5 bg-white border border-slate-200 rounded outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-1">Payment Terms</label>
                  <select
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    className="w-full text-xs p-1.5 bg-white border border-slate-200 rounded outline-none cursor-pointer"
                  >
                    <option value="Due on Receipt">Due on Receipt</option>
                    <option value="Net 15">Net 15</option>
                    <option value="Net 30">Net 30</option>
                    <option value="Net 60">Net 60</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-1">Due Date</label>
                  <AppDatePicker
                    value={dueDate}
                    onChange={(d) => setDueDate(d)}
                    outputFormat="DD/MM/YYYY"
                    className="w-full text-xs p-1.5 bg-white border border-slate-200 rounded font-medium"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-1">PO Number</label>
                  <input
                    type="text"
                    value={poNo}
                    onChange={(e) => setPoNo(e.target.value)}
                    placeholder="Optional PO No."
                    className="w-full text-xs p-1.5 bg-white border border-slate-200 rounded outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            )}
          </div>
        ) : (
          /* GST ON: FULL TAX VOUCHER HEADER */
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              
              {/* Column 1: Party Details */}
              <div className="space-y-2.5">
                <PartySelectDropdown
                  value={partyNameOrPhone}
                  onChange={handleSelectParty}
                  parties={partiesList}
                  onAddNew={() => setShowAddPartyModal(true)}
                  isGstMode={true}
                />

                <div className="grid grid-cols-2 gap-2">
                  <div className="relative border border-slate-300 rounded-md p-1.5 bg-white">
                    <label className="block text-[9px] font-semibold text-slate-400">Phone No.</label>
                    <input
                      type="text"
                      value={partyPhone}
                      onChange={(e) => setPartyPhone(formatPhoneInput(e.target.value))}
                      placeholder="+91..."
                      maxLength={getPhoneMaxLength(partyPhone)}
                      className="w-full text-xs text-slate-800 bg-transparent outline-none font-mono"
                    />
                  </div>
                  <div className="relative border border-slate-300 rounded-md p-1.5 bg-white">
                    <label className="block text-[9px] font-semibold text-slate-400">Party GSTIN</label>
                    <input
                      type="text"
                      value={partyGstin}
                      onChange={(e) => setPartyGstin(formatGstinInput(e.target.value))}
                      placeholder="15-character GSTIN"
                      maxLength={GSTIN_MAX_LENGTH}
                      className="w-full text-xs text-slate-800 bg-transparent outline-none font-mono font-bold uppercase"
                    />
                    {partyGstin && !isValidGstin(partyGstin) && (
                      <span className="text-[9px] text-amber-600 block mt-0.5">
                        {partyGstin.length < GSTIN_MAX_LENGTH ? `${partyGstin.length}/${GSTIN_MAX_LENGTH} chars` : 'Invalid GSTIN'}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Column 2: Expense Category, Supply State & Compliance */}
              <div className="space-y-2.5">
                <CategorySelectDropdown
                  value={expenseCategory}
                  onChange={setExpenseCategory}
                  options={customCategories}
                  onAddNew={handleOpenAddCategoryModal}
                  isGstMode={true}
                />

                <div className="grid grid-cols-2 gap-2">
                  <div className="relative border border-slate-300 rounded-md p-1.5 bg-white">
                    <label className="block text-[9px] font-semibold text-slate-400">Place of Supply</label>
                    <select
                      value={stateOfSupply}
                      onChange={(e) => setStateOfSupply(e.target.value)}
                      className="w-full text-xs text-slate-800 bg-transparent outline-none cursor-pointer"
                    >
                      <option value="">Select state</option>
                      {INDIAN_STATES.map((st) => {
                        const code = st.code || '';
                        const name = st.name || st;
                        return (
                          <option key={code || name} value={name}>
                            {name} {code ? `(${code})` : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="relative border border-slate-300 rounded-md p-1.5 bg-white">
                    <label className="block text-[9px] font-semibold text-slate-400">ITC Eligibility</label>
                    <select
                      value={itcEligibility}
                      onChange={(e) => setItcEligibility(e.target.value)}
                      className="w-full text-xs text-slate-800 bg-transparent outline-none cursor-pointer font-semibold"
                    >
                      <option value="Eligible">Eligible for ITC</option>
                      <option value="Ineligible">Ineligible (blocked, section 17(5))</option>
                    </select>
                    {(() => {
                      const meta = categoryMeta[String(expenseCategory || '').trim().toLowerCase()];
                      const wanted = itcEligibility !== 'Ineligible';
                      if (!meta || meta.itcEligible === wanted) return null;
                      return (
                        <button
                          type="button"
                          data-testid="itc-category-default"
                          onClick={() => api.expenses.updateCategory(meta.id, { itcEligible: wanted })
                            .then(() => setCategoryMeta((m) => ({ ...m, [String(expenseCategory).trim().toLowerCase()]: { ...meta, itcEligible: wanted } })))
                            .catch(() => {})}
                          className="mt-1 text-[10px] font-semibold text-theme-purple hover:underline cursor-pointer"
                        >
                          Make this the default for {expenseCategory}
                        </button>
                      );
                    })()}
                  </div>
                </div>

                <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={reverseCharge}
                    onChange={(e) => setReverseCharge(e.target.checked)}
                    className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span className="font-medium text-[11px]">Reverse Charge (RCM) Applicable</span>
                </label>
              </div>

              {/* Column 3: Numbers & Dates */}
              <div className="space-y-1.5 text-xs text-slate-700">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-medium">Expense No</span>
                  <input
                    type="text"
                    value={expenseNo}
                    onChange={(e) => setExpenseNo(e.target.value)}
                    className="w-32 text-right font-bold text-slate-900 border-b border-slate-200 outline-none font-mono"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-medium">Date & Time:</span>
                  <div className="flex items-center gap-2">
                    <AppDatePicker
                      value={billDate}
                      onChange={(d) => setBillDate(d)}
                      outputFormat="DD/MM/YYYY"
                      align="right"
                      className="font-medium text-slate-800"
                    />
                    <AppTimePicker
                      value={time}
                      onChange={(t) => setTime(t)}
                      outputFormat="12h"
                      align="right"
                      className="font-medium text-slate-800"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-medium">Vendor Bill No:</span>
                  <input
                    type="text"
                    value={refBillNo}
                    onChange={(e) => setRefBillNo(e.target.value)}
                    placeholder="Inv / Bill No"
                    className="w-32 text-right text-xs text-slate-800 border-b border-slate-200 outline-none"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-medium">Payment Terms:</span>
                  <select
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    className="text-xs text-slate-800 bg-transparent outline-none cursor-pointer"
                  >
                    <option value="Due on Receipt">Due on Receipt</option>
                    <option value="Net 15">Net 15</option>
                    <option value="Net 30">Net 30</option>
                    <option value="Net 60">Net 60</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 4. ITEMS & SERVICES TABLE */}
      <div className="flex-1 overflow-x-auto px-6 py-4">
        <table className="w-full text-left text-xs border border-slate-200 border-collapse">
          <thead className="bg-[#f8fafc] text-slate-700 font-bold border-b border-slate-200 uppercase select-none">
            <tr>
              <th className="py-2.5 px-3 w-10 text-center border-r border-slate-200">#</th>
              <th className="py-2.5 px-3 min-w-[220px] border-r border-slate-200">ITEM / SERVICE</th>
              
              {visibleColumns.hsn && (
                <th className="py-2.5 px-3 w-28 border-r border-slate-200">HSN/SAC</th>
              )}

              {visibleColumns.description && (
                <th className="py-2.5 px-3 min-w-[160px] border-r border-slate-200">DESCRIPTION</th>
              )}

              <th className="py-2.5 px-3 w-20 text-right border-r border-slate-200">QTY</th>

              {visibleColumns.unit && (
                <th className="py-2.5 px-3 w-24 border-r border-slate-200 text-center">UNIT</th>
              )}

              <th className="py-2.5 px-3 w-36 text-right border-r border-slate-200">
                PRICE/UNIT
                <span className="block text-[9px] text-slate-400 font-normal">
                  {visibleColumns.priceWithoutTax ? 'Without Tax' : 'With Tax'}
                </span>
              </th>

              {visibleColumns.discount && (
                <th className="py-2.5 px-3 w-32 border-r border-slate-200 text-center">
                  DISCOUNT
                  <div className="flex justify-between text-[9px] text-slate-400 font-normal mt-0.5">
                    <span>%</span>
                    <span>AMOUNT</span>
                  </div>
                </th>
              )}

              {visibleColumns.tax && (
                <th className="py-2.5 px-3 w-36 border-r border-slate-200 text-center">
                  TAX
                  <div className="flex justify-between text-[9px] text-slate-400 font-normal mt-0.5">
                    <span>% RATE</span>
                    <span>AMOUNT</span>
                  </div>
                </th>
              )}

              <th className="py-2.5 px-3 w-28 text-right border-r border-slate-200">AMOUNT</th>
              
              <th className="py-2.5 px-2 w-8 text-center text-slate-400">
                <button
                  type="button"
                  onClick={() => setShowColumnSettings(true)}
                  className="hover:text-blue-600 transition cursor-pointer p-0.5"
                  title="Configure Columns"
                >
                  <Settings className="w-3.5 h-3.5 mx-auto" />
                </button>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-slate-800">
            {rows.map((row, idx) => {
              const q = (row.item || '').trim().toLowerCase();
              const matchingSuggestions = activeItemSuggestRowId === row.id
                ? (q
                    ? serviceCatalogItems.filter((ci) =>
                        (ci.name || '').toLowerCase().includes(q) ||
                        (ci.code || ci.itemCode || '').toLowerCase().includes(q) ||
                        (ci.hsn || ci.sac || ci.hsnSac || '').toLowerCase().includes(q)
                      )
                    : serviceCatalogItems
                  ).slice(0, 15)
                : [];

              return (
                <tr key={row.id} className="hover:bg-slate-50/50 transition">
                  <td className="py-2 px-3 text-center border-r border-slate-100 font-mono text-slate-500">
                    {idx + 1}
                  </td>

                  {/* ITEM WITH AUTOCOMPLETE - SERVICES ONLY */}
                  <td className="py-2 px-3 border-r border-slate-100 relative">
                    <input
                      ref={(el) => (itemInputRefs.current[row.id] = el)}
                      type="text"
                      value={row.item}
                      onFocus={() => setActiveItemSuggestRowId(row.id)}
                      onChange={(e) => {
                        handleRowChange(row.id, 'item', e.target.value);
                        setActiveItemSuggestRowId(row.id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && matchingSuggestions.length > 0) {
                          e.preventDefault();
                          handleSelectCatalogItem(row.id, matchingSuggestions[0]);
                        }
                      }}
                      onBlur={() => setTimeout(() => setActiveItemSuggestRowId(null), 300)}
                      placeholder="Item name / service..."
                      className="w-full bg-transparent outline-none text-xs text-slate-800 font-medium"
                    />

                    {/* Catalog Autocomplete Suggestions Dropdown - Services Only */}
                    {activeItemSuggestRowId === row.id && (
                      <div className="absolute left-0 top-full mt-1 z-30 bg-white border border-slate-200 rounded-lg shadow-xl py-1 min-w-[320px] max-h-60 overflow-y-auto">
                        <div className="px-3 py-1.5 text-[10px] font-bold text-slate-500 bg-slate-50 border-b border-slate-100 uppercase tracking-wider flex items-center justify-between">
                          <span>Services ({serviceCatalogItems.length})</span>
                          <span className="text-[9px] text-slate-400 font-normal">Click to select</span>
                        </div>
                        {matchingSuggestions.length > 0 ? (
                          matchingSuggestions.map((item) => (
                            <div
                              key={item.id || item.name}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                handleSelectCatalogItem(row.id, item);
                              }}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                handleSelectCatalogItem(row.id, item);
                              }}
                              className="px-3 py-2 hover:bg-purple-50 cursor-pointer flex items-center justify-between text-xs border-b border-slate-50 last:border-0 transition"
                            >
                              <div className="min-w-0 pr-2">
                                <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                                  <span className="truncate">{item.name}</span>
                                  <span className="text-[9px] px-1.5 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded font-bold">Service</span>
                                </div>
                                <div className="text-[10px] text-slate-400 flex items-center gap-2 mt-0.5">
                                  {(item.sac || item.hsnSac || item.hsn) && (
                                    <span>SAC: <span className="font-mono text-slate-600">{item.sac || item.hsnSac || item.hsn}</span></span>
                                  )}
                                  {item.category && <span>• {item.category}</span>}
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="font-mono font-bold text-slate-800">
                                  ₹ {Number(item.purchasePrice || item.salePrice || item.salesPrice || item.price || 0).toFixed(2)}
                                </div>
                                <div className="text-[10px] text-slate-400">{item.unit || 'NOS'}</div>
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="px-3 py-3 text-center text-xs text-slate-400">
                            No service items found{q ? ` matching "${row.item}"` : ''}
                          </div>
                        )}
                      </div>
                    )}
                  </td>

                  {/* HSN CODE */}
                  {visibleColumns.hsn && (
                    <td className="py-2 px-3 border-r border-slate-100">
                      <input
                        type="text"
                        value={row.hsn}
                        onChange={(e) => handleRowChange(row.id, 'hsn', e.target.value)}
                        placeholder="HSN/SAC"
                        className="w-full bg-transparent outline-none font-mono text-xs text-slate-700"
                      />
                    </td>
                  )}

                  {/* DESCRIPTION */}
                  {visibleColumns.description && (
                    <td className="py-2 px-3 border-r border-slate-100">
                      <input
                        type="text"
                        value={row.description}
                        onChange={(e) => handleRowChange(row.id, 'description', e.target.value)}
                        placeholder="Narration..."
                        className="w-full bg-transparent outline-none text-xs text-slate-600"
                      />
                    </td>
                  )}

                  {/* QTY */}
                  <td className="py-2 px-3 border-r border-slate-100 text-right">
                    <input
                      type="number"
                      step="1"
                      min="0"
                      value={row.qty}
                      onChange={(e) => handleRowChange(row.id, 'qty', e.target.value)}
                      placeholder="1"
                      className="w-full bg-transparent outline-none text-right font-mono text-xs text-slate-800 font-semibold"
                    />
                  </td>

                  {/* UNIT */}
                  {visibleColumns.unit && (
                    <td className="py-2 px-2 border-r border-slate-100 text-center">
                      <select
                        value={row.unit || 'NOS'}
                        onChange={(e) => handleRowChange(row.id, 'unit', e.target.value)}
                        className="bg-transparent outline-none text-xs text-slate-700 cursor-pointer font-medium"
                      >
                        {DEFAULT_UNITS_LIST.slice(0, 15).map((u) => (
                          <option key={u.value} value={u.value}>
                            {u.value}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}

                  {/* PRICE/UNIT */}
                  <td className="py-2 px-3 border-r border-slate-100 text-right">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={row.priceUnit}
                      onChange={(e) => handleRowChange(row.id, 'priceUnit', e.target.value)}
                      placeholder="0.00"
                      className="w-full bg-transparent outline-none text-right font-mono text-xs text-slate-800 font-semibold"
                    />
                  </td>

                  {/* DISCOUNT */}
                  {visibleColumns.discount && (
                    <td className="py-2 px-3 border-r border-slate-100">
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          step="any"
                          value={row.discountPercent}
                          onChange={(e) => handleRowChange(row.id, 'discountPercent', e.target.value)}
                          placeholder="%"
                          className="w-12 bg-transparent outline-none text-center font-mono text-xs"
                        />
                        <span className="text-slate-300">|</span>
                        <input
                          type="number"
                          step="0.01"
                          value={row.discountAmount || ''}
                          onChange={(e) => handleRowChange(row.id, 'discountAmount', e.target.value)}
                          placeholder="₹"
                          className="w-14 bg-transparent outline-none text-right font-mono text-xs text-slate-700"
                        />
                      </div>
                    </td>
                  )}

                  {/* TAX */}
                  {visibleColumns.tax && (
                    <td className="py-2 px-3 border-r border-slate-100">
                      <div className="flex items-center justify-between gap-1">
                        <select
                          value={row.taxPercent || 'Select'}
                          onChange={(e) => handleRowChange(row.id, 'taxPercent', e.target.value)}
                          className="bg-transparent outline-none text-xs text-slate-700 cursor-pointer font-medium"
                        >
                          {COMMON_TAX_RATES.map((rate) => (
                            <option key={rate} value={rate}>
                              {rate === 'Select' ? 'Select' : `GST @ ${rate}`}
                            </option>
                          ))}
                        </select>
                        <span className="font-mono text-slate-600 font-semibold">
                          {row.taxAmount ? row.taxAmount.toFixed(2) : '0'}
                        </span>
                      </div>
                    </td>
                  )}

                  {/* AMOUNT */}
                  <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 border-r border-slate-100">
                    {row.amount ? row.amount.toFixed(2) : '0'}
                  </td>

                  {/* DELETE ROW */}
                  <td className="py-2 px-1 text-center">
                    <button
                      type="button"
                      onClick={() => handleDeleteRow(row.id)}
                      className="text-slate-300 hover:text-rose-500 transition cursor-pointer p-0.5 rounded"
                      title="Delete row"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>

          {/* TABLE FOOTER SUMMARY */}
          <tfoot>
            <tr className="bg-[#f8fafc] font-bold text-xs border-t border-slate-200">
              <td colSpan={visibleColumns.hsn ? (visibleColumns.description ? 4 : 3) : (visibleColumns.description ? 3 : 2)} className="py-2.5 px-3">
                <button
                  type="button"
                  onClick={handleAddRow}
                  className="px-3.5 py-1 border border-purple-300 text-[#753c8d] hover:bg-[#f7effa] rounded text-xs font-semibold transition cursor-pointer shadow-2xs"
                >
                  + ADD ROW
                </button>
              </td>
              <td className="py-2.5 px-3 text-right font-bold text-slate-700">TOTAL</td>
              <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                {calculatedTotals.totalQty}
              </td>
              {visibleColumns.unit && <td></td>}
              {visibleColumns.discount && (
                <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                  {calculatedTotals.totalDiscount}
                </td>
              )}
              {visibleColumns.tax && (
                <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                  {calculatedTotals.totalTax}
                </td>
              )}
              <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                {calculatedTotals.subtotal}
              </td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* 5. LOWER SECTION: PAYMENT, ATTACHMENTS & TOTALS */}
      <div className="px-6 py-4 bg-white border-t border-slate-200 grid grid-cols-1 lg:grid-cols-2 gap-8 shrink-0">
        
        {/* Left Side: Payment Type, Account, & Attachments */}
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
            
            {/* Payment Type */}
            <div className="relative border border-slate-300 rounded-md p-2 bg-white">
              <label className="absolute -top-2 left-2 px-1 bg-white text-[10px] font-semibold text-slate-500">
                Payment Type
              </label>
              <select
                value={paymentType}
                onChange={(e) => setPaymentType(e.target.value)}
                className="w-full text-xs text-slate-800 bg-transparent outline-none cursor-pointer font-semibold"
              >
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
                <option value="UPI / QR">UPI / QR</option>
                <option value="Credit Card">Credit Card</option>
                <option value="Credit / Pay Later">Credit / Pay Later (Unpaid)</option>
              </select>
            </div>

            {/* Bank Account Selector (if non-cash) */}
            {paymentType !== 'Cash' && paymentType !== 'Credit / Pay Later' && (
              <div className="relative border border-slate-300 rounded-md p-2 bg-white">
                <label className="absolute -top-2 left-2 px-1 bg-white text-[10px] font-semibold text-slate-500">
                  Paid From Account
                </label>
                <select
                  value={bankAccountId}
                  onChange={(e) => setBankAccountId(e.target.value)}
                  className="w-full text-xs text-slate-800 bg-transparent outline-none cursor-pointer font-medium"
                >
                  <option value="">Select Account</option>
                  {bankAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.bank || acc.name} {acc.acNo && acc.acNo !== 'N/A' ? `(${acc.acNo.slice(-4)})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Reference No or Paid Amount if Cheque or Credit */}
          {(paymentType === 'Cheque' || paymentType === 'Bank Transfer' || paymentType === 'UPI / QR') && (
            <div className="max-w-lg relative border border-slate-300 rounded-md p-2 bg-white animate-in fade-in duration-150">
              <label className="absolute -top-2 left-2 px-1 bg-white text-[10px] font-semibold text-slate-500">
                {paymentType === 'Cheque' ? 'Cheque No. *' : 'UTR / Transaction Reference No.'}
              </label>
              <input
                type="text"
                placeholder={paymentType === 'Cheque' ? 'Enter Cheque Number' : 'Enter UTR or UPI Ref ID'}
                value={chequeRefNo}
                onChange={(e) => setChequeRefNo(e.target.value)}
                className="w-full text-xs text-slate-800 bg-transparent outline-none font-mono font-semibold"
              />
            </div>
          )}

          {/* Partial / Paid Amount & Balance Due */}
          <div className="max-w-lg flex items-center gap-4 text-xs">
            <div className="flex-1 relative border border-slate-300 rounded-md p-1.5 bg-white">
              <label className="block text-[9px] font-semibold text-slate-400">Amount Paid (₹)</label>
              <input
                type="number"
                step="0.01"
                placeholder={calculatedTotals.finalTotal}
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                className="w-full text-xs text-slate-800 font-mono font-bold bg-transparent outline-none"
              />
            </div>
            <div className="flex-1 p-2 bg-slate-50 border border-slate-200 rounded-md">
              <div className="text-[9px] font-semibold text-slate-400">Balance Due</div>
              <div className={`font-mono font-bold text-xs ${parseFloat(calculatedTotals.balanceDue) > 0 ? 'text-rose-600' : 'text-slate-700'}`}>
                ₹ {calculatedTotals.balanceDue}
              </div>
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowAddPaymentModal(true)}
              className="text-[#753c8d] hover:underline text-[11px] font-semibold cursor-pointer"
            >
              + Add Bank / Payment Account
            </button>
          </div>

          {/* Expandable Narration, Terms, and Attachments */}
          <div className="space-y-3 pt-2">
            
            {/* Description / Narration */}
            {!showDescription ? (
              <button
                type="button"
                onClick={() => setShowDescription(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded text-xs text-slate-600 hover:bg-slate-50 transition cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                <span>+ ADD DESCRIPTION / NARRATION</span>
              </button>
            ) : (
              <div className="relative border border-slate-300 rounded-md p-2 bg-white max-w-lg">
                <div className="flex justify-between items-center mb-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase">Narration / Notes</label>
                  <button
                    type="button"
                    onClick={() => {
                      setDescriptionText('');
                      setShowDescription(false);
                    }}
                    className="text-slate-400 hover:text-slate-700 text-xs"
                  >
                    ✕
                  </button>
                </div>
                <textarea
                  value={descriptionText}
                  onChange={(e) => setDescriptionText(e.target.value)}
                  placeholder="Enter detailed expense notes, purpose, or remarks..."
                  rows={2}
                  className="w-full text-xs text-slate-800 outline-none"
                />
              </div>
            )}

            {/* Terms and Conditions */}
            {!showTerms ? (
              <button
                type="button"
                onClick={() => setShowTerms(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded text-xs text-slate-600 hover:bg-slate-50 transition cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                <span>+ ADD TERMS & CONDITIONS</span>
              </button>
            ) : (
              <div className="relative border border-slate-300 rounded-md p-2 bg-white max-w-lg">
                <div className="flex justify-between items-center mb-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase">Terms & Conditions</label>
                  <button
                    type="button"
                    onClick={() => {
                      setTermsText('');
                      setShowTerms(false);
                    }}
                    className="text-slate-400 hover:text-slate-700 text-xs"
                  >
                    ✕
                  </button>
                </div>
                <textarea
                  value={termsText}
                  onChange={(e) => setTermsText(e.target.value)}
                  placeholder="Payment terms, validity, agreement details..."
                  rows={2}
                  className="w-full text-xs text-slate-800 outline-none"
                />
              </div>
            )}

            {/* Attachments: stored on the server per firm; applied when the expense is saved */}
            <ExpenseAttachmentsPanel
              expenseId={currentTab.originalRecordId}
              draft={currentAttachmentDraft}
              onChange={updateCurrentAttachmentDraft}
            />
          </div>
        </div>

        {/* Right Side: Totals, Discounts, Tax Breakdown & Round Off */}
        <div className="space-y-3 max-w-sm ml-auto w-full text-xs font-medium">
          
          {/* Subtotal */}
          <div className="flex items-center justify-between text-slate-600">
            <span>Subtotal</span>
            <span className="font-mono font-bold text-slate-800 text-sm">₹ {calculatedTotals.subtotal}</span>
          </div>

          {/* Overall Discount */}
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Discount</span>
            <div className="flex items-center gap-2">
              <input
                type="number"
                placeholder="(%)"
                value={overallDiscountPercent}
                onChange={(e) => {
                  setOverallDiscountPercent(e.target.value);
                  setOverallDiscountAmount('');
                }}
                className="w-16 px-2 py-1 border border-slate-300 rounded text-right outline-none font-mono"
              />
              <input
                type="number"
                placeholder="(₹)"
                value={overallDiscountAmount}
                onChange={(e) => {
                  setOverallDiscountAmount(e.target.value);
                  setOverallDiscountPercent('');
                }}
                className="w-24 px-2 py-1 border border-slate-300 rounded text-right outline-none font-mono font-semibold"
              />
            </div>
          </div>

          {/* Overall Tax */}
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Overall Tax</span>
            <div className="flex items-center gap-3">
              <select
                value={overallTaxRate}
                onChange={(e) => setOverallTaxRate(e.target.value)}
                className="px-2 py-1 border border-slate-300 rounded text-xs bg-white outline-none cursor-pointer"
              >
                <option value="NONE">NONE</option>
                <option value="5%">GST @ 5%</option>
                <option value="12%">GST @ 12%</option>
                <option value="18%">GST @ 18%</option>
                <option value="28%">GST @ 28%</option>
              </select>
              <span className="font-mono text-slate-700 w-16 text-right font-bold">
                {calculatedTotals.overallTaxAmt}
              </span>
            </div>
          </div>

          {/* GST Breakdown (when GST ON and Tax > 0) */}
          {isGstEnabled && parseFloat(calculatedTotals.totalTax) > 0 && (
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md space-y-1.5 text-[11px]">
              <div className="flex justify-between font-semibold text-slate-500 uppercase">
                <span>GST Breakdown</span>
                <span>{!calculatedTotals.isSupplyKnown ? 'State not set' : calculatedTotals.isIntraState ? 'Intra-State (CGST + SGST)' : 'Inter-State (IGST)'}</span>
              </div>
              {calculatedTotals.isSupplyKnown && calculatedTotals.isIntraState ? (
                <>
                  <div className="flex justify-between text-slate-700">
                    <span>CGST</span>
                    <span className="font-mono font-bold">₹ {calculatedTotals.cgst}</span>
                  </div>
                  <div className="flex justify-between text-slate-700">
                    <span>SGST</span>
                    <span className="font-mono font-bold">₹ {calculatedTotals.sgst}</span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between text-slate-700">
                  <span>{calculatedTotals.isSupplyKnown ? 'IGST' : 'GST'}</span>
                  <span className="font-mono font-bold">₹ {calculatedTotals.totalTax}</span>
                </div>
              )}
            </div>
          )}

          {/* Round Off */}
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isRoundOff}
                onChange={(e) => setIsRoundOff(e.target.checked)}
                className="w-3.5 h-3.5 text-blue-600 rounded"
              />
              <span>Round Off</span>
            </label>
            <input
              type="text"
              readOnly
              value={calculatedTotals.roundOffDiff}
              className="w-20 px-2 py-1 bg-slate-50 border border-slate-200 rounded text-right font-mono text-slate-500 outline-none"
            />
          </div>

          {/* Grand Total */}
          <div className="flex items-center justify-between pt-3 border-t-2 border-slate-200">
            <span className="text-base font-bold text-slate-900">Total</span>
            <input
              type="text"
              readOnly
              value={`₹ ${calculatedTotals.finalTotal}`}
              className="w-48 px-3 py-2 bg-[#f7effa] border-2 border-[#753c8d] rounded-lg text-right font-mono font-extrabold text-lg text-[#753c8d] outline-none"
            />
          </div>

          {/* Total in Words */}
          {calculatedTotals.inWords && (
            <div className="text-[11px] text-slate-500 text-right italic font-normal">
              {calculatedTotals.inWords}
            </div>
          )}
        </div>
      </div>

      {/* 6. BOTTOM ACTIONS BAR */}
      <div className="px-6 py-3 bg-white border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={() => printDocument({ ...buildCurrentExpenseRecord(), linesLoaded: true }, 'expense')}
          className="flex items-center gap-1.5 px-4 py-2 border border-slate-300 rounded-md text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5 text-slate-500" />
          <span>Print Voucher</span>
        </button>

        <div className="flex items-center gap-3">
          {/* Share Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowShareDropdown(!showShareDropdown)}
              className="flex items-center gap-1.5 px-4 py-2 border border-slate-300 rounded-md text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 text-slate-500" />
              <span>Share</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {showShareDropdown && (
              <div className="absolute right-0 bottom-full mb-1 z-30 bg-white border border-slate-200 rounded-lg shadow-xl py-1 min-w-[160px] text-xs">
                <button
                  type="button"
                  onClick={handleShareWhatsApp}
                  className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700"
                >
                  <Send className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Share via WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={handleShareEmail}
                  className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700"
                >
                  <FileText className="w-3.5 h-3.5 text-sky-600" />
                  <span>Share via Email</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    printDocument({ ...buildCurrentExpenseRecord(), linesLoaded: true }, 'expense');
                    setShowShareDropdown(false);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700 border-t border-slate-100"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  <span>Download / Print PDF</span>
                </button>
              </div>
            )}
          </div>

          {/* Save & New */}
          <button
            type="button"
            onClick={() => handleSave({ andNew: true })}
            className="px-5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-md transition cursor-pointer"
          >
            Save & New
          </button>

          {/* Save & Print */}
          <button
            type="button"
            onClick={() => handleSave({ andPrint: true })}
            className="px-5 py-2 bg-[#f7effa] hover:bg-purple-100 text-[#753c8d] border border-purple-200 font-bold text-xs rounded-md transition cursor-pointer"
          >
            Save & Print
          </button>

          {/* Primary Save */}
          <button
            type="button"
            onClick={() => handleSave()}
            className="px-8 py-2 bg-[#753c8d] hover:bg-[#5e2f73] text-white font-bold text-xs rounded-md shadow-md hover:shadow-lg transition cursor-pointer active:scale-95"
          >
            Save
          </button>
        </div>
      </div>

      {/* MODAL 1: ADD CATEGORY MODAL */}
      {showAddCategoryModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-sm w-full p-5 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">Add Expense Category</h3>
              <button
                type="button"
                onClick={() => setShowAddCategoryModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Category Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="e.g. Courier & Postage"
                className="w-full text-xs p-2 border border-slate-300 rounded-lg outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddCategoryModal(false)}
                className="px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddNewCategory}
                className="px-5 py-1.5 text-xs font-bold bg-[#753c8d] hover:bg-[#5e2f73] text-white rounded-lg shadow-sm"
              >
                Save Category
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: ADD PARTY MODAL */}
      {showAddPartyModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">Add New Vendor / Party</h3>
              <button
                type="button"
                onClick={() => setShowAddPartyModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Party Name *</label>
                <input
                  type="text"
                  value={newPartyForm.name}
                  onChange={(e) => setNewPartyForm({ ...newPartyForm, name: e.target.value })}
                  placeholder="e.g. Acme Supplies Corp"
                  className="w-full p-2 border border-slate-300 rounded-lg outline-none focus:border-blue-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={newPartyForm.phone}
                    maxLength={getPhoneMaxLength(newPartyForm.phone)}
                    onChange={(e) => setNewPartyForm({ ...newPartyForm, phone: formatPhoneInput(e.target.value) })}
                    placeholder="+91..."
                    className="w-full p-2 border border-slate-300 rounded-lg outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">GSTIN</label>
                  <input
                    type="text"
                    value={newPartyForm.gstin}
                    maxLength={GSTIN_MAX_LENGTH}
                    onChange={(e) => setNewPartyForm({ ...newPartyForm, gstin: formatGstinInput(e.target.value) })}
                    placeholder="15-character GSTIN (e.g. 29AABCU9603R1ZM)"
                    className="w-full p-2 border border-slate-300 rounded-lg outline-none focus:border-blue-500 font-mono uppercase"
                  />
                  {newPartyForm.gstin && !isValidGstin(newPartyForm.gstin) && (
                    <span className="text-xs text-amber-600 block mt-1">
                      {newPartyForm.gstin.length < GSTIN_MAX_LENGTH
                        ? `GSTIN must be 15 characters (${newPartyForm.gstin.length}/${GSTIN_MAX_LENGTH})`
                        : 'Invalid GSTIN pattern (e.g. 29AABCU9603R1ZM)'}
                    </span>
                  )}
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">State (Place of Supply)</label>
                <select
                  value={newPartyForm.state}
                  onChange={(e) => setNewPartyForm({ ...newPartyForm, state: e.target.value })}
                  className="w-full p-2 border border-slate-300 rounded-lg outline-none cursor-pointer bg-white"
                >
                  <option value="">Select state</option>
                  {INDIAN_STATES.map((st) => (
                    <option key={st.code || st.name} value={st.name}>
                      {st.name} {st.code ? `(${st.code})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Address</label>
                <textarea
                  value={newPartyForm.address}
                  onChange={(e) => setNewPartyForm({ ...newPartyForm, address: e.target.value })}
                  placeholder="Street, City, Pincode"
                  rows={2}
                  className="w-full p-2 border border-slate-300 rounded-lg outline-none focus:border-blue-500"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddPartyModal(false)}
                className="px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddNewParty}
                className="px-5 py-1.5 text-xs font-bold bg-[#753c8d] hover:bg-[#5e2f73] text-white rounded-lg shadow-sm"
              >
                Save Party
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: ADD BANK / PAYMENT ACCOUNT */}
      {showAddPaymentModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-sm w-full p-5 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">Add Bank Account</h3>
              <button
                type="button"
                onClick={() => setShowAddPaymentModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Account Display Name *</label>
                <input
                  type="text"
                  value={newAccountForm.name}
                  onChange={(e) => setNewAccountForm({ ...newAccountForm, name: e.target.value })}
                  placeholder="e.g. HDFC Current A/C"
                  className="w-full p-2 border border-slate-300 rounded-lg outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Bank Name</label>
                <input
                  type="text"
                  value={newAccountForm.bankName}
                  onChange={(e) => setNewAccountForm({ ...newAccountForm, bankName: e.target.value })}
                  placeholder="e.g. HDFC Bank"
                  className="w-full p-2 border border-slate-300 rounded-lg outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Account Number</label>
                <input
                  type="text"
                  value={newAccountForm.accountNumber}
                  onChange={(e) => setNewAccountForm({ ...newAccountForm, accountNumber: e.target.value })}
                  placeholder="e.g. 50200012345678"
                  className="w-full p-2 border border-slate-300 rounded-lg outline-none focus:border-blue-500 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">IFSC Code</label>
                <input
                  type="text"
                  value={newAccountForm.ifsc}
                  onChange={(e) => setNewAccountForm({ ...newAccountForm, ifsc: e.target.value.toUpperCase() })}
                  placeholder="e.g. HDFC0001234"
                  className="w-full p-2 border border-slate-300 rounded-lg outline-none focus:border-blue-500 font-mono uppercase"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddPaymentModal(false)}
                className="px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddNewAccount}
                className="px-5 py-1.5 text-xs font-bold bg-[#753c8d] hover:bg-[#5e2f73] text-white rounded-lg shadow-sm"
              >
                Save Account
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: COLUMN CONFIGURATION MODAL */}
      {showColumnSettings && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-sm w-full p-5 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Settings className="w-4 h-4 text-[#753c8d]" />
                <span>Configure Table Columns</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowColumnSettings(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <label className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={visibleColumns.hsn}
                  onChange={(e) => setVisibleColumns({ ...visibleColumns, hsn: e.target.checked })}
                  className="w-4 h-4 text-blue-600 rounded"
                />
                <span className="font-semibold text-slate-700">HSN / SAC Code Column</span>
              </label>

              <label className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={visibleColumns.description}
                  onChange={(e) => setVisibleColumns({ ...visibleColumns, description: e.target.checked })}
                  className="w-4 h-4 text-blue-600 rounded"
                />
                <span className="font-semibold text-slate-700">Description / Narration Column</span>
              </label>

              <label className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={visibleColumns.unit}
                  onChange={(e) => setVisibleColumns({ ...visibleColumns, unit: e.target.checked })}
                  className="w-4 h-4 text-blue-600 rounded"
                />
                <span className="font-semibold text-slate-700">Unit Column (NOS, PCS, etc.)</span>
              </label>

              <label className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={visibleColumns.discount}
                  onChange={(e) => setVisibleColumns({ ...visibleColumns, discount: e.target.checked })}
                  className="w-4 h-4 text-blue-600 rounded"
                />
                <span className="font-semibold text-slate-700">Discount Column (% and ₹)</span>
              </label>

              <label className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={visibleColumns.tax}
                  onChange={(e) => setVisibleColumns({ ...visibleColumns, tax: e.target.checked })}
                  className="w-4 h-4 text-blue-600 rounded"
                />
                <span className="font-semibold text-slate-700">Tax Column (GST % and Amount)</span>
              </label>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowColumnSettings(false)}
                className="px-5 py-1.5 text-xs font-bold bg-[#753c8d] hover:bg-[#5e2f73] text-white rounded-lg shadow-sm"
              >
                Apply Settings
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QUICK CALCULATOR MODAL */}
      {showCalculator && (
        <QuickCalculatorModal
          isOpen={showCalculator}
          onClose={() => setShowCalculator(false)}
        />
      )}
    </div>
  );
}

export default withDraftScope(AddExpenseFullPage, { key: 'expense', clearDraft: () => salesStorage.clearExpenseDraftTabs(), keepsDraft: true });
