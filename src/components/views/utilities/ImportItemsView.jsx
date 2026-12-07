import {
  AlertCircle,
  Barcode,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  Filter,
  Info,
  Play,
  Plus,
  RefreshCw,
  ScanLine,
  Search,
  Settings,
  Trash2,
  Upload,
  X,
  FilePlus2,
  FileSpreadsheet,
  Boxes,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { useActiveGstRates } from '../../../data/taxRates';
import { itemsStorage } from '../../../utils/itemsStorage';
import PageSectionHeader from '../../common/PageSectionHeader';

// --- STANDARD BARCODE CATALOG (100 Mn+ Library Simulation) ---
const STANDARD_BARCODE_CATALOG = {
  '8905254108040': {
    itemName: 'Carlton London Footwear',
    category: 'Footwear',
    hsnCode: '64029190',
    defaultMrp: '1799',
    salePrice: '1799',
    purchasePrice: '1200',
    saleDiscount: '0',
    tax: '5%',
    incTax: false,
    baseUnit: 'Each',
    openingStock: '20',
    minStock: '5',
    location: 'Main Godown',
  },
  '8901030384752': {
    itemName: 'Dove Cream Beauty Bathing Bar 100g',
    category: 'Soaps, Shampoos and Bathroom Items',
    hsnCode: '34011110',
    defaultMrp: '65',
    salePrice: '60',
    purchasePrice: '48',
    saleDiscount: '0',
    tax: '18%',
    incTax: false,
    baseUnit: 'Pcs',
    openingStock: '50',
    minStock: '10',
    location: 'Main Godown',
  },
  '8901491101837': {
    itemName: 'Surf Excel Easy Wash Detergent Powder 1kg',
    category: 'Detergents and Washing Soaps',
    hsnCode: '34029099',
    defaultMrp: '145',
    salePrice: '140',
    purchasePrice: '115',
    saleDiscount: '0',
    tax: '18%',
    incTax: false,
    baseUnit: 'Kg',
    openingStock: '40',
    minStock: '10',
    location: 'Main Godown',
  },
  '8901058852219': {
    itemName: 'Cadbury Dairy Milk Silk Chocolate 150g',
    category: 'Chocolates and Toffees',
    hsnCode: '18063200',
    defaultMrp: '90',
    salePrice: '90',
    purchasePrice: '72',
    saleDiscount: '0',
    tax: '18%',
    incTax: false,
    baseUnit: 'Pcs',
    openingStock: '30',
    minStock: '5',
    location: 'Main Godown',
  },
  '8901764012234': {
    itemName: 'Coca Cola Soft Drink Pet Bottle 750ml',
    category: 'Cold Drinks and Beverages',
    hsnCode: '22021010',
    defaultMrp: '40',
    salePrice: '40',
    purchasePrice: '32',
    saleDiscount: '0',
    tax: '28%',
    incTax: false,
    baseUnit: 'Bottles',
    openingStock: '60',
    minStock: '12',
    location: 'Store 1',
  },
  '8901063013230': {
    itemName: 'Parle-G Gluco Biscuits 250g',
    category: 'Cereal, Namkeen and Snacks',
    hsnCode: '19053100',
    defaultMrp: '25',
    salePrice: '25',
    purchasePrice: '20',
    saleDiscount: '0',
    tax: '5%',
    incTax: false,
    baseUnit: 'Pack',
    openingStock: '100',
    minStock: '25',
    location: 'Main Godown',
  },
  '8901233024828': {
    itemName: 'Tata Tea Premium 500g',
    category: 'Cooking Items',
    hsnCode: '09024020',
    defaultMrp: '280',
    salePrice: '270',
    purchasePrice: '225',
    saleDiscount: '0',
    tax: '5%',
    incTax: false,
    baseUnit: 'Pack',
    openingStock: '35',
    minStock: '8',
    location: 'Main Godown',
  },
  '8901030012457': {
    itemName: 'Maggi 2-Minute Masala Noodles 70g',
    category: 'Ready to Eat',
    hsnCode: '19023010',
    defaultMrp: '14',
    salePrice: '14',
    purchasePrice: '11.2',
    saleDiscount: '0',
    tax: '12%',
    incTax: false,
    baseUnit: 'Pack',
    openingStock: '120',
    minStock: '20',
    location: 'Store 1',
  },
  '8904004400112': {
    itemName: 'Dolo 650mg Tablet 15s',
    category: 'Pain Analgesics',
    hsnCode: '30049099',
    defaultMrp: '34',
    salePrice: '34',
    purchasePrice: '27',
    saleDiscount: '0',
    tax: '12%',
    incTax: false,
    baseUnit: 'Strip',
    openingStock: '50',
    minStock: '10',
    location: 'Medical Section',
  },
  '8901117101234': {
    itemName: 'Crocin Advance 500mg Tablet 15s',
    category: 'Pain Analgesics',
    hsnCode: '30049099',
    defaultMrp: '22',
    salePrice: '22',
    purchasePrice: '17.5',
    saleDiscount: '0',
    tax: '12%',
    incTax: false,
    baseUnit: 'Strip',
    openingStock: '45',
    minStock: '10',
    location: 'Medical Section',
  },
  '8901234567890': {
    itemName: 'Aashirvaad Shudh Chakki Atta 10kg',
    category: 'Cooking Items',
    hsnCode: '11010000',
    defaultMrp: '460',
    salePrice: '440',
    purchasePrice: '390',
    saleDiscount: '0',
    tax: '5%',
    incTax: false,
    baseUnit: 'Pack',
    openingStock: '25',
    minStock: '5',
    location: 'Main Godown',
  },
  '8906001050012': {
    itemName: 'Fortune Sunlite Refined Sunflower Oil 1L',
    category: 'Cooking Items',
    hsnCode: '15121910',
    defaultMrp: '155',
    salePrice: '150',
    purchasePrice: '132',
    saleDiscount: '0',
    tax: '5%',
    incTax: false,
    baseUnit: 'Bottles',
    openingStock: '40',
    minStock: '10',
    location: 'Main Godown',
  },
  '8901030800001': {
    itemName: 'Colgate Strong Teeth Toothpaste 200g',
    category: 'Soaps, Shampoos and Bathroom Items',
    hsnCode: '33061020',
    defaultMrp: '120',
    salePrice: '115',
    purchasePrice: '95',
    saleDiscount: '0',
    tax: '18%',
    incTax: false,
    baseUnit: 'Pcs',
    openingStock: '60',
    minStock: '15',
    location: 'Store 1',
  },
  '8901088012345': {
    itemName: 'Dabur Pure Honey 500g',
    category: 'Immunity and Heath',
    hsnCode: '04090000',
    defaultMrp: '220',
    salePrice: '210',
    purchasePrice: '175',
    saleDiscount: '0',
    tax: '5%',
    incTax: false,
    baseUnit: 'Bottles',
    openingStock: '30',
    minStock: '5',
    location: 'Store 1',
  },
  '8901207010011': {
    itemName: "Haldiram's Nagpur Bhujia Sev 400g",
    category: 'Cereal, Namkeen and Snacks',
    hsnCode: '19059090',
    defaultMrp: '110',
    salePrice: '105',
    purchasePrice: '88',
    saleDiscount: '0',
    tax: '12%',
    incTax: false,
    baseUnit: 'Pack',
    openingStock: '50',
    minStock: '10',
    location: 'Main Godown',
  },
};

const INDUSTRY_CATEGORIES = {
  'Pharmaceuticals & Healthcare': [
    'Pain Analgesics',
    'Opthal',
    'Immunity and Heath',
    'Anti Infectives',
    'General Medical Items',
    'Vitamin Mineral Nutrients',
    'Anti Malarials',
  ],
  'FMCG, Grocery & Kirana': [
    'Detergents and Washing Soaps',
    'Chocolates and Toffees',
    'Cold Drinks and Beverages',
    'Pooja Items',
    'Soaps, Shampoos and Bathroom Items',
    'Cooking Items',
    'Baby Food and Care',
    'Dry Fruits',
    'Cereal, Namkeen and Snacks',
    'Ready to Eat',
  ],
  'Electronics & Hardware': [
    'Mobile Accessories',
    'Computer Peripherals',
    'Cables & Chargers',
    'Electrical Appliances',
    'Hand Tools & Hardware',
  ],
  'Apparel & Textiles': [
    'Mens Wear',
    'Womens Wear',
    'Kids Apparel',
    'Footwear',
    'Fabrics & Accessories',
  ],
};

const INITIAL_CATEGORIES_LIST = [
  'Pain Analgesics',
  'Opthal',
  'Detergents and Washing Soaps',
  'Chocolates and Toffees',
  'Cold Drinks and Beverages',
  'Pooja Items',
  'Soaps, Shampoos and Bathroom Items',
  'Cooking Items',
  'Baby Food and Care',
  'Immunity and Heath',
  'Anti Infectives',
  'Dry Fruits',
  'Cereal, Namkeen and Snacks',
  'Ready to Eat',
  'General Medical Items',
  'Vitamin Mineral Nutrients',
  'Anti Malarials',
  'Footwear',
  'Mobile Accessories',
];

const INITIAL_BRANDS_LIST = [
  'All',
  'RPG Life Sciences Ltd',
  'Captab Biotec',
  'Neumec Healthcare Pvt Ltd',
  'Agron Remedies Pvt Ltd',
  '3D Healthcare',
  'Intas Pharmaceuticals Ltd',
  'Hindustan Unilever Ltd',
  'Nestle India',
  'Cadbury Mondelez',
  'Tata Consumer Products',
  'Dabur India',
  'Britannia Industries',
  'Parle Products',
  'ITC Limited',
  'Carlton London',
];

const INITIAL_LIBRARY_ITEMS = [
  { id: 101, itemCode: '8904004400112', name: 'Coxineb 120mg Tablet', price: 116.0, category: 'Pain Analgesics', brand: 'RPG Life Sciences Ltd', hsn: '30049099', tax: '12%', unit: 'Strip' },
  { id: 102, itemCode: '8904004400113', name: 'Coxineb 90mg Tablet', price: 98.0, category: 'Pain Analgesics', brand: 'RPG Life Sciences Ltd', hsn: '30049099', tax: '12%', unit: 'Strip' },
  { id: 103, itemCode: '8904004400114', name: 'Coxinip-TH Tablet', price: 211.0, category: 'Pain Analgesics', brand: 'Captab Biotec', hsn: '30049099', tax: '12%', unit: 'Strip' },
  { id: 104, itemCode: '8904004400115', name: 'Paracim 650mg Tablet', price: 20.0, category: 'Pain Analgesics', brand: 'Neumec Healthcare Pvt Ltd', hsn: '30049099', tax: '12%', unit: 'Strip' },
  { id: 105, itemCode: '8904004400116', name: 'Paracin 1000mg Tablet', price: 22.12, category: 'Pain Analgesics', brand: 'Agron Remedies Pvt Ltd', hsn: '30049099', tax: '12%', unit: 'Strip' },
  { id: 106, itemCode: '8904004400117', name: 'Paracin 125mg Tablet', price: 9.46, category: 'Pain Analgesics', brand: '3D Healthcare', hsn: '30049099', tax: '12%', unit: 'Strip' },
  { id: 107, itemCode: '8904004400118', name: 'Paracin 250mg Syrup', price: 36.0, category: 'Pain Analgesics', brand: 'Intas Pharmaceuticals Ltd', hsn: '30049099', tax: '12%', unit: 'Bottles' },
  { id: 108, itemCode: '8904004400119', name: 'Paracin 500mg Tablet', price: 10.6, category: 'Pain Analgesics', brand: 'RPG Life Sciences Ltd', hsn: '30049099', tax: '12%', unit: 'Strip' },
  { id: 109, itemCode: '8904004400120', name: 'Paracin 650 Tablet', price: 20.15, category: 'Pain Analgesics', brand: 'Neumec Healthcare Pvt Ltd', hsn: '30049099', tax: '12%', unit: 'Strip' },
  { id: 110, itemCode: '8904004400121', name: 'Paracin Drop', price: 20.41, category: 'Pain Analgesics', brand: 'Agron Remedies Pvt Ltd', hsn: '30049099', tax: '12%', unit: 'Bottles' },
  { id: 116, itemCode: '8904004400127', name: 'Parflam Eye Drop', price: 90.0, category: 'Opthal', brand: 'RPG Life Sciences Ltd', hsn: '30049099', tax: '12%', unit: 'Bottles' },
  { id: 117, itemCode: '8904004400128', name: 'Parinose Eye Drop', price: 17.7, category: 'Opthal', brand: 'Captab Biotec', hsn: '30049099', tax: '12%', unit: 'Bottles' },
  { id: 118, itemCode: '8901491101837', name: 'Surf Excel Easy Wash 1Kg', price: 145.0, category: 'Detergents and Washing Soaps', brand: 'Hindustan Unilever Ltd', hsn: '34029099', tax: '18%', unit: 'Kg' },
  { id: 119, itemCode: '8901058852219', name: 'Cadbury Dairy Milk Silk 150g', price: 90.0, category: 'Chocolates and Toffees', brand: 'Cadbury Mondelez', hsn: '18063200', tax: '18%', unit: 'Pcs' },
  { id: 120, itemCode: '8901764012234', name: 'Coca Cola Pet Bottle 750ml', price: 40.0, category: 'Cold Drinks and Beverages', brand: 'Coca Cola', hsn: '22021010', tax: '28%', unit: 'Bottles' },
  { id: 121, itemCode: '8901233024828', name: 'Tata Premium Tea 500g', price: 280.0, category: 'Cooking Items', brand: 'Tata Consumer Products', hsn: '09024020', tax: '5%', unit: 'Pack' },
  { id: 122, itemCode: '8901207010011', name: 'California Almonds 500g', price: 450.0, category: 'Dry Fruits', brand: 'Tata Consumer Products', hsn: '08021200', tax: '12%', unit: 'Pack' },
  { id: 123, itemCode: '8901030384752', name: 'Dove Cream Beauty Bathing Bar 100g', price: 65.0, category: 'Soaps, Shampoos and Bathroom Items', brand: 'Hindustan Unilever Ltd', hsn: '34011110', tax: '18%', unit: 'Pcs' },
  { id: 124, itemCode: '8901063013230', name: 'Parle-G Gluco Biscuits 250g', price: 25.0, category: 'Cereal, Namkeen and Snacks', brand: 'Parle Products', hsn: '19053100', tax: '5%', unit: 'Pack' },
  { id: 125, itemCode: '8901030012457', name: 'Maggi 2-Minute Masala Noodles 70g', price: 14.0, category: 'Ready to Eat', brand: 'Nestle India', hsn: '19023010', tax: '12%', unit: 'Pack' },
  { id: 126, itemCode: '8901234567890', name: 'Aashirvaad Shudh Chakki Atta 10kg', price: 460.0, category: 'Cooking Items', brand: 'ITC Limited', hsn: '11010000', tax: '5%', unit: 'Pack' },
  { id: 127, itemCode: '8905254108040', name: 'Carlton London Footwear Oxford Shoes', price: 1799.0, category: 'Footwear', brand: 'Carlton London', hsn: '64029190', tax: '5%', unit: 'Each' },
];

export default function ImportItemsView({ onNavigateBack }) {
  const activeGstRates = useActiveGstRates();
  const navigate = useNavigate();

  // Current view phase: 'select' | 'excel-upload' | 'library' | 'sheet'
  const [currentPhase, setCurrentPhase] = useState('select');

  // Selected import method in Phase 1: 'barcode' | 'excel' | 'library'
  const [selectedMethod, setSelectedMethod] = useState('barcode');

  // Online status indicator
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Toast Notification state
  const [toast, setToast] = useState({ show: false, message: '', type: 'info' });
  const showToast = (message, type = 'info', duration = 4000) => {
    setToast({ show: true, message, type });
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = setTimeout(() => {
      setToast({ show: false, message: '', type: 'info' });
    }, duration);
  };
  const toastTimeoutRef = useRef(null);

  // Video Tutorial Modal state
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);
  const [videoActiveTab, setVideoActiveTab] = useState('barcode');

  // Available categories, units & godowns from storage
  const [categories, setCategories] = useState(() => {
    const stored = itemsStorage.getCategories()?.filter((c) => c.id !== 'not_in_any') || [];
    if (stored.length > 0) return stored;
    return INITIAL_CATEGORIES_LIST.map((name) => ({ id: name, name }));
  });

  const [registeredUnits, setRegisteredUnits] = useState(() => {
    const stored = itemsStorage.getUnits() || [];
    if (stored.length > 0) return stored;
    return [
      { fullName: 'Pieces', shortName: 'Pcs' },
      { fullName: 'Each', shortName: 'Each' },
      { fullName: 'Kilogram', shortName: 'Kg' },
      { fullName: 'Box', shortName: 'Box' },
      { fullName: 'Bottles', shortName: 'Bottles' },
      { fullName: 'Strip', shortName: 'Strip' },
      { fullName: 'Gram', shortName: 'Gms' },
      { fullName: 'Litre', shortName: 'Ltr' },
      { fullName: 'Pack', shortName: 'Pack' },
    ];
  });

  const [registeredGodowns, setRegisteredGodowns] = useState(() => {
    const stored = itemsStorage.getGodowns() || [];
    if (stored.length > 0) return stored;
    return [{ id: '1', name: 'Main Godown' }, { id: '2', name: 'Store 1' }];
  });

  useEffect(() => {
    const handleStorageUpdate = () => {
      const cats = itemsStorage.getCategories()?.filter((c) => c.id !== 'not_in_any') || [];
      if (cats.length > 0) setCategories(cats);
      const units = itemsStorage.getUnits() || [];
      if (units.length > 0) setRegisteredUnits(units);
      const godowns = itemsStorage.getGodowns() || [];
      if (godowns.length > 0) setRegisteredGodowns(godowns);
    };
    window.addEventListener(itemsStorage.EVENT_NAME, handleStorageUpdate);
    return () => window.removeEventListener(itemsStorage.EVENT_NAME, handleStorageUpdate);
  }, []);

  // Customize Table Drawer state
  const [isCustomizeDrawerOpen, setIsCustomizeDrawerOpen] = useState(false);
  const [setSalePriceEqualToMrp, setSetSalePriceEqualToMrp] = useState(() => {
    try {
      const stored = localStorage.getItem('taxzilla_import_items_mrp_sync');
      return stored !== null ? JSON.parse(stored) : true;
    } catch {
      return true;
    }
  });

  // Column visibility state with persistence
  const [columnVisibility, setColumnVisibility] = useState(() => {
    const defaultCols = {
      category: true,
      hsnCode: true,
      mrp: true,
      salePrice: true,
      purchasePrice: true,
      saleDiscount: true,
      taxRate: true,
      incTax: false,
      baseUnit: true,
      openingStock: true,
      minStock: true,
      location: true,
    };
    try {
      const saved = localStorage.getItem('taxzilla_import_items_columns');
      return saved ? { ...defaultCols, ...JSON.parse(saved) } : defaultCols;
    } catch {
      return defaultCols;
    }
  });

  const toggleColumn = (key) => {
    setColumnVisibility((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem('taxzilla_import_items_columns', JSON.stringify(next));
      } catch (e) {
        console.error(e);
      }
      return next;
    });
  };

  const handleToggleMrpSync = (val) => {
    setSetSalePriceEqualToMrp(val);
    try {
      localStorage.setItem('taxzilla_import_items_mrp_sync', JSON.stringify(val));
    } catch (e) {
      console.error(e);
    }
  };

  // Library State
  const [activeCategory, setActiveCategory] = useState('Pain Analgesics');
  const [activeBrand, setActiveBrand] = useState('All');
  const [librarySearch, setLibrarySearch] = useState('');
  const [categorySearch, setCategorySearch] = useState('');
  const [selectedIndustry, setSelectedIndustry] = useState('All Industries');
  const [showIndustryDropdown, setShowIndustryDropdown] = useState(false);
  const [selectedLibraryItems, setSelectedLibraryItems] = useState([]);
  const [libraryItemsList, setLibraryItemsList] = useState(INITIAL_LIBRARY_ITEMS);

  // Price Edit Modal State for Library Item
  const [editingPriceItem, setEditingPriceItem] = useState(null);
  const [newPriceValue, setNewPriceValue] = useState('');

  // Quick Barcode Scanner input state
  const [quickScanInput, setQuickScanInput] = useState('');
  const quickScanInputRef = useRef(null);

  // Drag and drop state for Excel Upload
  const [isDragActive, setIsDragActive] = useState(false);
  const fileInputRef = useRef(null);

  // Saving in progress state
  const [isSaving, setIsSaving] = useState(false);

  // Spreadsheet table rows data
  const createEmptyRow = (id) => ({
    id: id || Date.now() + Math.random(),
    itemCode: '',
    itemName: '',
    category: '',
    hsnCode: '',
    defaultMrp: '',
    salePrice: '',
    purchasePrice: '',
    saleDiscount: '',
    tax: '',
    incTax: false,
    baseUnit: 'Pcs',
    openingStock: '',
    minStock: '5',
    location: 'Main Godown',
    autoFilled: false,
  });

  const createInitialEmptyRows = () => [
    {
      id: 1,
      itemCode: '8905254108040',
      itemName: 'Carlton London Footwear',
      category: 'Footwear',
      hsnCode: '64029190',
      defaultMrp: '1799',
      salePrice: '1799',
      purchasePrice: '1200',
      saleDiscount: '0',
      tax: '5%',
      incTax: false,
      baseUnit: 'Each',
      openingStock: '20',
      minStock: '5',
      location: 'Main Godown',
      autoFilled: true,
    },
    {
      id: 2,
      itemCode: '',
      itemName: '',
      category: '',
      hsnCode: '',
      defaultMrp: '',
      salePrice: '',
      purchasePrice: '',
      saleDiscount: '',
      tax: '',
      incTax: false,
      baseUnit: 'Pcs',
      openingStock: '',
      minStock: '',
      location: 'Main Godown',
      autoFilled: false,
    },
    ...Array.from({ length: 10 }, (_, i) => createEmptyRow(i + 3)),
  ];

  const [tableRows, setTableRows] = useState(createInitialEmptyRows);

  // Search filter in sheet
  const [sheetSearch, setSheetSearch] = useState('');
  const sheetSearchInputRef = useRef(null);

  // Barcode beep audio synthesized effect
  const playScannerBeep = () => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1760, audioCtx.currentTime); // High pitch A6
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.08);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.09);
    } catch {
      // Audio not supported or blocked, graceful ignore
    }
  };

  // Barcode Lookup Helper
  const lookupBarcodeCatalog = (rawCode) => {
    if (!rawCode) return null;
    const cleanCode = String(rawCode).trim();
    if (STANDARD_BARCODE_CATALOG[cleanCode]) {
      return { ...STANDARD_BARCODE_CATALOG[cleanCode] };
    }
    const libMatch = libraryItemsList.find(
      (item) => String(item.itemCode || item.id) === cleanCode || String(item.name).toLowerCase() === cleanCode.toLowerCase()
    );
    if (libMatch) {
      return {
        itemName: libMatch.name,
        category: libMatch.category || 'General',
        hsnCode: libMatch.hsn || '30049099',
        defaultMrp: String(libMatch.price || 0),
        salePrice: String(libMatch.price || 0),
        purchasePrice: String((libMatch.price * 0.8).toFixed(2)),
        saleDiscount: '0',
        tax: libMatch.tax || '12%',
        incTax: false,
        baseUnit: libMatch.unit || 'Strip',
        openingStock: '15',
        minStock: '5',
        location: 'Main Godown',
      };
    }
    return null;
  };

  // Keyboard shortcuts listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (currentPhase !== 'sheet') return;

      // Ctrl+F / Cmd+F: Focus search in sheet
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        sheetSearchInputRef.current?.focus();
      }
      // Ctrl+S / Cmd+S: Save
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveItems(false);
      }
      // Ctrl+N / Cmd+N: Save & New
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleSaveItems(true);
      }
      // Ctrl+B / Cmd+B: Focus Quick Barcode Scanner
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        quickScanInputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentPhase, tableRows, isSaving]);

  // Handler for row cell changes (with MRP = Sale Price logic & Barcode auto-detection)
  const handleCellChange = (id, field, value) => {
    setTableRows((prev) =>
      prev.map((row) => {
        if (row.id === id) {
          const updatedRow = { ...row, [field]: value };

          // If MRP changed and MRP sync is on, update sale price
          if (field === 'defaultMrp' && setSalePriceEqualToMrp) {
            updatedRow.salePrice = value;
          }

          // If Item Code changed, check barcode catalog
          if (field === 'itemCode' && value.trim()) {
            const matched = lookupBarcodeCatalog(value);
            if (matched) {
              playScannerBeep();
              updatedRow.itemName = matched.itemName;
              updatedRow.category = matched.category;
              updatedRow.hsnCode = matched.hsnCode;
              updatedRow.defaultMrp = matched.defaultMrp;
              updatedRow.salePrice = matched.salePrice;
              updatedRow.purchasePrice = matched.purchasePrice;
              updatedRow.saleDiscount = matched.saleDiscount;
              updatedRow.tax = matched.tax;
              updatedRow.baseUnit = matched.baseUnit;
              updatedRow.openingStock = matched.openingStock;
              updatedRow.minStock = matched.minStock;
              updatedRow.location = matched.location;
              updatedRow.autoFilled = true;
            }
          }

          return updatedRow;
        }
        return row;
      })
    );
  };

  // Quick Barcode Scan Submit
  const handleQuickScanSubmit = (e) => {
    e.preventDefault();
    const barcode = quickScanInput.trim();
    if (!barcode) return;

    const matched = lookupBarcodeCatalog(barcode);
    playScannerBeep();

    if (matched) {
      // Check if already in table
      const existingIdx = tableRows.findIndex(
        (r) => r.itemCode.trim() === barcode || (r.itemName && r.itemName.toLowerCase() === matched.itemName.toLowerCase())
      );

      if (existingIdx >= 0) {
        // Increment opening stock
        setTableRows((prev) =>
          prev.map((r, i) =>
            i === existingIdx
              ? {
                  ...r,
                  openingStock: String((parseInt(r.openingStock, 10) || 0) + 1),
                }
              : r
          )
        );
        showToast(`Matched "${matched.itemName}". Increased opening stock to ${(parseInt(tableRows[existingIdx].openingStock, 10) || 0) + 1}.`, 'success');
      } else {
        // Find first empty row or append
        const emptyIdx = tableRows.findIndex((r) => !r.itemName.trim() && !r.itemCode.trim());
        const newRowData = {
          id: Date.now() + Math.random(),
          itemCode: barcode,
          ...matched,
          autoFilled: true,
        };

        if (emptyIdx >= 0) {
          setTableRows((prev) =>
            prev.map((r, i) => (i === emptyIdx ? { ...newRowData, id: r.id } : r))
          );
        } else {
          setTableRows((prev) => [newRowData, ...prev]);
        }
        showToast(`Auto-fetched details for "${matched.itemName}"!`, 'success');
      }
    } else {
      // Code not in catalog: add new row with barcode pre-filled
      const emptyIdx = tableRows.findIndex((r) => !r.itemName.trim() && !r.itemCode.trim());
      const customRow = {
        id: Date.now() + Math.random(),
        itemCode: barcode,
        itemName: '',
        category: '',
        hsnCode: '',
        defaultMrp: '',
        salePrice: '',
        purchasePrice: '',
        saleDiscount: '0',
        tax: '18%',
        incTax: false,
        baseUnit: 'Pcs',
        openingStock: '1',
        minStock: '5',
        location: 'Main Godown',
        autoFilled: false,
      };

      if (emptyIdx >= 0) {
        setTableRows((prev) =>
          prev.map((r, i) => (i === emptyIdx ? { ...customRow, id: r.id } : r))
        );
      } else {
        setTableRows((prev) => [customRow, ...prev]);
      }
      showToast(`Scanned code "${barcode}". Enter item name and details.`, 'info');
    }

    setQuickScanInput('');
    quickScanInputRef.current?.focus();
  };

  // Add Rows dynamically
  const handleAddRow = () => {
    setTableRows((prev) => [...prev, createEmptyRow(Date.now() + Math.random())]);
  };

  const handleAddMultipleRows = (count = 5) => {
    const newRows = Array.from({ length: count }, (_, i) => createEmptyRow(Date.now() + i + Math.random()));
    setTableRows((prev) => [...prev, ...newRows]);
    showToast(`Added ${count} new rows to sheet.`, 'info');
  };

  // Delete individual row
  const handleDeleteRow = (id) => {
    if (tableRows.length <= 1) {
      setTableRows([createEmptyRow(1)]);
      return;
    }
    setTableRows((prev) => prev.filter((r) => r.id !== id));
  };

  // Toggle library item selection
  const toggleLibraryItem = (id) => {
    setSelectedLibraryItems((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  // Toggle select all library items
  const toggleSelectAllLibrary = () => {
    if (selectedLibraryItems.length === filteredLibraryItems.length) {
      setSelectedLibraryItems([]);
    } else {
      setSelectedLibraryItems(filteredLibraryItems.map((i) => i.id));
    }
  };

  // Import selected library items into spreadsheet
  const handleImportLibraryItems = () => {
    const itemsToAdd = libraryItemsList.filter((i) =>
      selectedLibraryItems.includes(i.id)
    );
    if (itemsToAdd.length === 0) return;

    const newRows = itemsToAdd.map((item, idx) => ({
      id: Date.now() + idx + Math.random(),
      itemCode: item.itemCode || `300${Math.floor(100000 + Math.random() * 900000)}`,
      itemName: item.name,
      category: item.category || activeCategory,
      hsnCode: item.hsn || '30049099',
      defaultMrp: item.price.toString(),
      salePrice: item.price.toString(),
      purchasePrice: (item.price * 0.8).toFixed(2),
      saleDiscount: '0',
      tax: item.tax || '12%',
      incTax: false,
      baseUnit: item.unit || 'Strip',
      openingStock: '20',
      minStock: '5',
      location: 'Main Godown',
      autoFilled: true,
    }));

    // Remove placeholder empty rows if they exist at top
    setTableRows((prev) => {
      const activeRows = prev.filter((r) => r.itemName.trim() !== '');
      return [...newRows, ...activeRows];
    });

    setCurrentPhase('sheet');
    showToast(`Loaded ${newRows.length} items from Taxzilla Library! Review and save.`, 'success');
  };

  // Remove all rows handler
  const handleRemoveAll = () => {
    if (window.confirm('Are you sure you want to clear all rows from the table?')) {
      setTableRows(Array.from({ length: 12 }, (_, i) => createEmptyRow(i + 1)));
      showToast('All rows cleared from sheet.', 'info');
    }
  };

  // Continue action in Select Method Phase
  const handleContinueSelection = () => {
    if (selectedMethod === 'excel') {
      setCurrentPhase('excel-upload');
    } else if (selectedMethod === 'library') {
      setCurrentPhase('library');
    } else {
      setCurrentPhase('sheet');
    }
  };

  // Sample Excel/CSV Generation and Download
  const handleDownloadSample = (format = 'xlsx') => {
    const sampleHeaders = [
      'Item Code',
      'Item Name*',
      'Category',
      'HSN Code',
      'Default MRP',
      'Sale Price',
      'Purchase Price',
      'Sale Discount',
      'Tax Rate',
      'Tax Inclusive',
      'Base Unit',
      'Opening Stock',
      'Minimum Stock',
      'Item Location',
    ];

    const sampleData = [
      ['8905254108040', 'Carlton London Footwear Oxford', 'Footwear', '64029190', 1799, 1799, 1200, 0, '5%', 'N', 'Each', 20, 5, 'Main Godown'],
      ['8901030384752', 'Dove Cream Beauty Bathing Bar 100g', 'Soaps, Shampoos and Bathroom Items', '34011110', 65, 60, 48, 0, '18%', 'N', 'Pcs', 50, 10, 'Main Godown'],
      ['8901491101837', 'Surf Excel Easy Wash Detergent 1kg', 'Detergents and Washing Soaps', '34029099', 145, 140, 115, 0, '18%', 'N', 'Kg', 40, 10, 'Main Godown'],
      ['8901058852219', 'Cadbury Dairy Milk Silk 150g', 'Chocolates and Toffees', '18063200', 90, 90, 72, 0, '18%', 'N', 'Pcs', 30, 5, 'Store 1'],
      ['8904004400112', 'Dolo 650mg Tablet 15s', 'Pain Analgesics', '30049099', 34, 34, 27, 0, '12%', 'N', 'Strip', 50, 10, 'Main Godown'],
    ];

    if (format === 'csv') {
      const csvRows = [
        sampleHeaders.join(','),
        ...sampleData.map((row) =>
          row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
        ),
      ];
      const blob = new Blob(['\uFEFF' + csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Taxzilla_Items_Import_Template.csv';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } else {
      const wsData = [sampleHeaders, ...sampleData];
      const ws = XLSX.utils.aoa_to_sheet(wsData);
      ws['!cols'] = [
        { wch: 18 }, // Item Code
        { wch: 34 }, // Item Name
        { wch: 28 }, // Category
        { wch: 14 }, // HSN Code
        { wch: 14 }, // Default MRP
        { wch: 14 }, // Sale Price
        { wch: 16 }, // Purchase Price
        { wch: 14 }, // Sale Discount
        { wch: 12 }, // Tax Rate
        { wch: 14 }, // Tax Inclusive
        { wch: 12 }, // Base Unit
        { wch: 14 }, // Opening Stock
        { wch: 14 }, // Minimum Stock
        { wch: 16 }, // Item Location
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Items');
      XLSX.writeFile(wb, 'Taxzilla_Items_Import_Template.xlsx');
    }

    showToast(`Downloaded sample template (${format.toUpperCase()})!`, 'success');
  };

  // Real File Upload & Sheet Parsing (XLSX, XLS, CSV)
  const processUploadedFile = (file) => {
    if (!file) return;

    const fileExt = file.name.split('.').pop()?.toLowerCase();
    if (!['xlsx', 'xls', 'csv'].includes(fileExt)) {
      showToast('Please upload a valid Excel (.xlsx, .xls) or CSV file.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const rawJson = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

        if (!rawJson || rawJson.length < 2) {
          showToast('The uploaded file is empty or missing data rows.', 'error');
          return;
        }

        // Header mapping
        const headers = rawJson[0].map((h) => String(h || '').trim().toLowerCase());
        const findCol = (keywords) =>
          headers.findIndex((h) => keywords.some((kw) => h.includes(kw)));

        const codeIdx = findCol(['code', 'barcode', 'sku', 'ean', 'upc']);
        const nameIdx = findCol(['name', 'title', 'item', 'product']);
        const catIdx = findCol(['category', 'group', 'type']);
        const hsnIdx = findCol(['hsn', 'sac']);
        const mrpIdx = findCol(['mrp', 'maximum retail']);
        const saleIdx = findCol(['sale', 'selling', 'rate', 'price']);
        const purIdx = findCol(['purchase', 'buy', 'cost']);
        const discIdx = findCol(['discount', 'disc']);
        const taxIdx = findCol(['tax', 'gst']);
        const incTaxIdx = findCol(['inclusive', 'inc tax']);
        const unitIdx = findCol(['unit', 'uom']);
        const opStockIdx = findCol(['opening', 'stock', 'qty', 'quantity']);
        const minStockIdx = findCol(['minimum', 'min', 'low', 'reorder']);
        const locIdx = findCol(['location', 'godown', 'warehouse']);

        const parsedRows = [];
        for (let i = 1; i < rawJson.length; i++) {
          const row = rawJson[i];
          if (!row || row.every((c) => String(c).trim() === '')) continue;

          const name = nameIdx >= 0 ? String(row[nameIdx] || '').trim() : '';
          if (!name) continue; // Skip rows without name

          const code = codeIdx >= 0 ? String(row[codeIdx] || '').trim() : '';
          const category = catIdx >= 0 ? String(row[catIdx] || '').trim() : 'General';
          const hsn = hsnIdx >= 0 ? String(row[hsnIdx] || '').trim() : '';
          const mrp = mrpIdx >= 0 ? String(row[mrpIdx] || '').trim() : '';
          const sale = saleIdx >= 0 ? String(row[saleIdx] || '').trim() : mrp || '0';
          const pur = purIdx >= 0 ? String(row[purIdx] || '').trim() : '0';
          const disc = discIdx >= 0 ? String(row[discIdx] || '').trim() : '0';
          const taxRaw = taxIdx >= 0 ? String(row[taxIdx] || '').trim() : '0%';
          const tax = taxRaw.includes('%') ? taxRaw : `${taxRaw}%`;
          const incTaxRaw = incTaxIdx >= 0 ? String(row[incTaxIdx] || '').trim().toLowerCase() : 'no';
          const incTax = ['y', 'yes', 'true', '1'].includes(incTaxRaw);
          const unit = unitIdx >= 0 ? String(row[unitIdx] || '').trim() : 'Pcs';
          const opStock = opStockIdx >= 0 ? String(row[opStockIdx] || '').trim() : '0';
          const minStock = minStockIdx >= 0 ? String(row[minStockIdx] || '').trim() : '5';
          const loc = locIdx >= 0 ? String(row[locIdx] || '').trim() : 'Main Godown';

          parsedRows.push({
            id: Date.now() + i + Math.random(),
            itemCode: code,
            itemName: name,
            category: category || 'General',
            hsnCode: hsn,
            defaultMrp: mrp,
            salePrice: sale,
            purchasePrice: pur,
            saleDiscount: disc,
            tax: tax,
            incTax: incTax,
            baseUnit: unit || 'Pcs',
            openingStock: opStock,
            minStock: minStock,
            location: loc || 'Main Godown',
            autoFilled: true,
          });
        }

        if (parsedRows.length === 0) {
          showToast('No valid item rows with an Item Name were found in the file.', 'error');
          return;
        }

        setTableRows(parsedRows);
        setCurrentPhase('sheet');
        showToast(`Loaded ${parsedRows.length} items from "${file.name}"! Review and save.`, 'success');
      } catch (err) {
        console.error('Failed to parse excel file:', err);
        showToast('Error reading spreadsheet file: ' + (err.message || 'Invalid format'), 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleFileInputChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      processUploadedFile(file);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processUploadedFile(file);
    }
  };

  // Real Save Handlers (Persist to itemsStorage & Backend)
  const handleSaveItems = async (isSaveAndNew = false) => {
    const validRows = tableRows.filter((r) => r.itemName && r.itemName.trim() !== '');
    if (validRows.length === 0) {
      showToast('Please enter at least one item name to save.', 'warning');
      return;
    }

    setIsSaving(true);
    try {
      let savedCount = 0;
      for (const row of validRows) {
        const categoryName = (row.category || 'General').trim();
        const existingCats = itemsStorage.getCategories() || [];
        const catExists = existingCats.some((c) => c.name?.toLowerCase() === categoryName.toLowerCase());
        if (!catExists && categoryName) {
          try {
            itemsStorage.saveCategory(categoryName);
          } catch (e) {
            console.warn(e);
          }
        }

        const mrpNum = parseFloat(row.defaultMrp) || 0;
        const saleNum = parseFloat(row.salePrice) || mrpNum || 0;
        const purNum = parseFloat(row.purchasePrice) || 0;
        const discNum = parseFloat(row.saleDiscount) || 0;
        const stockNum = parseFloat(row.openingStock) || 0;
        const minStockNum = parseFloat(row.minStock) || 0;
        const taxRateNum = parseFloat(String(row.tax || '0').replace(/[^0-9.]/g, '')) || 0;

        const productPayload = {
          name: row.itemName.trim(),
          itemCode: row.itemCode ? row.itemCode.trim() : '',
          code: row.itemCode ? row.itemCode.trim() : '',
          category: categoryName,
          categories: [categoryName],
          hsn: row.hsnCode ? row.hsnCode.trim() : '',
          hsnSac: row.hsnCode ? row.hsnCode.trim() : '',
          mrp: mrpNum,
          defaultMrp: mrpNum,
          salesPrice: saleNum,
          salePrice: saleNum,
          price: saleNum,
          purchasePrice: purNum,
          saleDiscount: discNum,
          taxRate: taxRateNum,
          taxPercent: taxRateNum,
          priceIncludesTax: Boolean(row.incTax),
          unit: row.baseUnit || 'Pcs',
          openingStock: stockNum,
          stock: stockNum,
          qty: stockNum,
          currentStock: stockNum,
          minStock: minStockNum,
          lowStockAlert: minStockNum,
          itemLocation: row.location || 'Main Godown',
          type: 'Product',
        };

        await itemsStorage.saveProduct(productPayload);
        savedCount++;
      }

      showToast(`Successfully saved ${savedCount} item${savedCount > 1 ? 's' : ''} to inventory!`, 'success');

      if (isSaveAndNew) {
        setTableRows(createInitialEmptyRows());
      } else {
        setTimeout(() => {
          if (onNavigateBack) {
            onNavigateBack();
          } else {
            navigate('/items');
          }
        }, 1200);
      }
    } catch (err) {
      console.error('Failed to save imported items:', err);
      showToast('Failed to save items: ' + (err.message || 'Unknown error'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // Filtered rows for sheet search
  const filteredRows = useMemo(() => {
    if (!sheetSearch.trim()) return tableRows;
    const q = sheetSearch.toLowerCase();
    return tableRows.filter(
      (row) =>
        (row.itemCode && row.itemCode.toLowerCase().includes(q)) ||
        (row.itemName && row.itemName.toLowerCase().includes(q)) ||
        (row.category && row.category.toLowerCase().includes(q)) ||
        (row.hsnCode && row.hsnCode.toLowerCase().includes(q))
    );
  }, [tableRows, sheetSearch]);

  // Filtered library items
  const filteredLibraryItems = useMemo(() => {
    return libraryItemsList.filter((item) => {
      if (activeCategory && activeCategory !== 'All' && item.category !== activeCategory) {
        return false;
      }
      if (activeBrand !== 'All' && item.brand !== activeBrand) {
        return false;
      }
      if (librarySearch.trim()) {
        const q = librarySearch.toLowerCase();
        const match =
          item.name.toLowerCase().includes(q) ||
          (item.brand && item.brand.toLowerCase().includes(q)) ||
          (item.category && item.category.toLowerCase().includes(q)) ||
          (item.itemCode && item.itemCode.includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [libraryItemsList, activeCategory, activeBrand, librarySearch]);

  // Displayed categories in sidebar
  const displayedCategories = useMemo(() => {
    return INITIAL_CATEGORIES_LIST.filter((cat) => {
      if (categorySearch.trim() && !cat.toLowerCase().includes(categorySearch.toLowerCase())) {
        return false;
      }
      if (selectedIndustry !== 'All Industries') {
        const allowed = INDUSTRY_CATEGORIES[selectedIndustry] || [];
        if (!allowed.includes(cat)) return false;
      }
      return true;
    });
  }, [categorySearch, selectedIndustry]);

  return (
    <div className="flex-1 bg-[#F8FAFC] font-sans flex flex-col h-full overflow-hidden select-none relative">
      {/* GLOBAL TOAST NOTIFICATION */}
      {toast.show && (
        <div className="fixed top-14 right-5 z-[9999] animate-in fade-in slide-in-from-top-4 duration-200">
          <div
            className={`flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-xl text-xs font-bold border ${
              toast.type === 'success'
                ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                : toast.type === 'error'
                ? 'bg-rose-50 text-rose-900 border-rose-300'
                : toast.type === 'warning'
                ? 'bg-amber-50 text-amber-900 border-amber-300'
                : 'bg-sky-50 text-sky-900 border-sky-300'
            }`}
          >
            {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
            {toast.type === 'error' && <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />}
            {toast.type === 'warning' && <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />}
            {toast.type === 'info' && <Info className="w-4 h-4 text-sky-600 shrink-0" />}
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast({ show: false, message: '', type: 'info' })}
              className="ml-2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PHASE 1: SELECT IMPORT METHOD SCREEN                                      */}
      {/* ========================================================================= */}
      {currentPhase === 'select' && (
        <div className="flex-1 flex flex-col h-full overflow-hidden">
          {/* Top Title Bar */}
          <div className="px-3 sm:px-6 pt-3 shrink-0">
          <PageSectionHeader
            icon={Upload}
            title="Import Items"
            description="Bring your item catalogue into Taxzilla from a library or an Excel file."
            onBack={onNavigateBack}
            backLabel="Go back"
            actions={<>
              <button
                type="button"
                onClick={() => setIsVideoModalOpen(true)}
                className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-extrabold text-xs px-3.5 py-1.5 rounded-full flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
              >
                <Play className="w-3.5 h-3.5 fill-indigo-700" />
                <span>Video Tutorial</span>
              </button>
            </>}
            className="shrink-0"
          />
          </div>

          {/* Body Area */}
          <div className="flex-1 overflow-y-auto p-8 flex flex-col items-center justify-start max-w-5xl mx-auto w-full">
            <h2 className="text-2xl font-black text-slate-900 mb-8 tracking-tight">
              Select Import Method
            </h2>

            {/* Methods Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full mb-6">
              {/* Card 1: Import From Barcode (Recommended) */}
              <div
                onClick={() => setSelectedMethod('barcode')}
                className={`relative bg-white rounded-2xl p-8 flex flex-col items-center text-center transition cursor-pointer ${
                  selectedMethod === 'barcode'
                    ? 'border-2 border-sky-500 shadow-lg ring-4 ring-sky-500/10'
                    : 'border border-slate-200 hover:border-sky-300 shadow-2xs'
                }`}
              >
                {/* Recommended Badge */}
                <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-emerald-100 text-emerald-700 font-extrabold text-[10px] uppercase px-3 py-0.5 rounded-full tracking-wider">
                  RECOMMENDED
                </div>

                {/* Radio Selection Dot */}
                <div className="absolute top-4 right-4">
                  {selectedMethod === 'barcode' ? (
                    <div className="w-6 h-6 rounded-full bg-sky-500 text-white flex items-center justify-center font-bold shadow-2xs">
                      <div className="w-2.5 h-2.5 bg-white rounded-full" />
                    </div>
                  ) : (
                    <div className="w-6 h-6 rounded-full border-2 border-slate-300" />
                  )}
                </div>

                {/* Illustration Icon */}
                <div className="w-24 h-24 rounded-full bg-sky-100/80 text-sky-600 flex items-center justify-center mt-4 mb-4 shadow-inner">
                  <div className="relative">
                    <Barcode className="w-12 h-12 stroke-[1.5]" />
                    <div className="absolute -bottom-1 -right-1 bg-sky-500 text-white p-1 rounded-md">
                      <Search className="w-3 h-3" />
                    </div>
                  </div>
                </div>

                <h3 className="text-lg font-extrabold text-slate-900 mb-2">
                  Import From Barcode
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed max-w-xs">
                  Import item details by scanning barcodes. Taxzilla uses a library of
                  100 Mn+ standard barcodes to fetch all details of your items in seconds.
                </p>
              </div>

              {/* Card 2: Import From Excel */}
              <div
                onClick={() => setSelectedMethod('excel')}
                className={`relative bg-white rounded-2xl p-8 flex flex-col items-center text-center transition cursor-pointer ${
                  selectedMethod === 'excel'
                    ? 'border-2 border-sky-500 shadow-lg ring-4 ring-sky-500/10'
                    : 'border border-slate-200 hover:border-sky-300 shadow-2xs'
                }`}
              >
                {/* Radio Selection Dot */}
                <div className="absolute top-4 right-4">
                  {selectedMethod === 'excel' ? (
                    <div className="w-6 h-6 rounded-full bg-sky-500 text-white flex items-center justify-center font-bold shadow-2xs">
                      <div className="w-2.5 h-2.5 bg-white rounded-full" />
                    </div>
                  ) : (
                    <div className="w-6 h-6 rounded-full border-2 border-slate-300" />
                  )}
                </div>

                {/* Illustration Icon */}
                <div className="w-24 h-24 rounded-full bg-sky-100/80 text-sky-600 flex items-center justify-center mt-4 mb-4 shadow-inner">
                  <div className="w-12 h-14 bg-sky-500 text-white rounded-lg flex items-center justify-center text-xl font-black shadow">
                    X
                  </div>
                </div>

                <h3 className="text-lg font-extrabold text-slate-900 mb-2">
                  Import From Excel
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed max-w-xs">
                  Import item data from excel files in your system
                </p>
              </div>
            </div>

            {/* Separator Line with OR */}
            <div className="w-full flex items-center justify-center gap-4 my-6">
              <div className="flex-1 border-t border-slate-300" />
              <span className="text-xs font-bold text-slate-400 uppercase tracking-widest px-2">
                OR
              </span>
              <div className="flex-1 border-t border-slate-300" />
            </div>

            {/* Option 3: Import From Taxzilla Library */}
            <div
              onClick={() => setSelectedMethod('library')}
              className={`w-full bg-white rounded-2xl p-5 px-8 flex items-center justify-between transition cursor-pointer ${
                selectedMethod === 'library'
                  ? 'border-2 border-sky-500 shadow-md ring-4 ring-sky-500/10'
                  : 'border border-slate-200 hover:border-sky-300 shadow-2xs'
              }`}
            >
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Import From Taxzilla Library
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Import items from Taxzilla's database
                </p>
              </div>

              <div>
                {selectedMethod === 'library' ? (
                  <div className="w-6 h-6 rounded-full bg-sky-500 text-white flex items-center justify-center font-bold shadow-2xs">
                    <div className="w-2.5 h-2.5 bg-white rounded-full" />
                  </div>
                ) : (
                  <div className="w-6 h-6 rounded-full border-2 border-slate-300" />
                )}
              </div>
            </div>
          </div>

          {/* Bottom Action Footer Bar */}
          <div className="bg-white border-t border-slate-200 p-4 px-8 flex justify-end shrink-0 shadow-xs">
            <button
              type="button"
              onClick={handleContinueSelection}
              className="bg-[#753c8d] hover:bg-[#632d78] text-white font-extrabold text-sm py-3 px-10 rounded-full shadow-md transition cursor-pointer tracking-wide"
            >
              Continue
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PHASE 2: IMPORT FROM Taxzilla LIBRARY                                     */}
      {/* ========================================================================= */}
      {currentPhase === 'library' && (
        <div className="flex-1 flex flex-col h-full overflow-hidden bg-white">
          {/* Header Bar */}
          <div className="px-3 sm:px-6 pt-3 shrink-0">
          <PageSectionHeader
            icon={Boxes}
            title="Import From Taxzilla Library"
            description="Pick ready-made items from the Taxzilla library and add them to your catalogue."
            onBack={() => setCurrentPhase('select')}
            backLabel="Back to import methods"
            actions={<>
            <div className="text-xs font-semibold text-slate-500">
              Selected: <strong className="text-indigo-600">{selectedLibraryItems.length}</strong> items
            </div>
            </>}
            className="shrink-0"
          />
          </div>

          {/* Main Content Area */}
          <div className="flex-1 flex overflow-hidden">
            {/* Left Sidebar: Categories & Filter */}
            <div className="w-72 border-r border-slate-200 bg-slate-50/50 flex flex-col overflow-hidden shrink-0">
              {/* Top Search & Filter by Industry */}
              <div className="p-3 border-b border-slate-200 bg-white space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search category..."
                      value={categorySearch}
                      onChange={(e) => setCategorySearch(e.target.value)}
                      className="w-full pl-8 pr-2 py-1 text-xs border border-slate-200 rounded-md outline-none focus:border-sky-500 font-medium"
                    />
                  </div>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowIndustryDropdown(!showIndustryDropdown)}
                      className={`flex items-center gap-1 text-xs font-bold px-2 py-1 rounded transition cursor-pointer ${
                        selectedIndustry !== 'All Industries'
                          ? 'bg-sky-100 text-sky-800'
                          : 'text-sky-600 hover:bg-slate-100'
                      }`}
                      title="Filter by Industry"
                    >
                      <Filter className="w-3.5 h-3.5" />
                      <ChevronDown className="w-3 h-3" />
                    </button>

                    {showIndustryDropdown && (
                      <div className="absolute right-0 top-8 z-30 w-56 bg-white border border-slate-200 rounded-lg shadow-xl py-1 text-xs font-semibold text-slate-700 animate-in fade-in duration-150">
                        <div className="px-3 py-1.5 border-b border-slate-100 text-[10px] font-extrabold uppercase text-slate-400">
                          Select Industry
                        </div>
                        {['All Industries', ...Object.keys(INDUSTRY_CATEGORIES)].map((ind) => (
                          <button
                            key={ind}
                            type="button"
                            onClick={() => {
                              setSelectedIndustry(ind);
                              setShowIndustryDropdown(false);
                              if (ind === 'Pharmaceuticals & Healthcare') {
                                setActiveCategory('Pain Analgesics');
                              } else if (ind === 'FMCG, Grocery & Kirana') {
                                setActiveCategory('Detergents and Washing Soaps');
                              } else if (ind === 'Electronics & Hardware') {
                                setActiveCategory('Mobile Accessories');
                              } else if (ind === 'Apparel & Textiles') {
                                setActiveCategory('Footwear');
                              }
                            }}
                            className={`w-full text-left px-3 py-2 hover:bg-slate-50 transition cursor-pointer flex items-center justify-between ${
                              selectedIndustry === ind ? 'text-sky-600 font-bold bg-sky-50/50' : ''
                            }`}
                          >
                            <span>{ind}</span>
                            {selectedIndustry === ind && <span className="text-sky-600 text-xs font-bold">✓</span>}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {selectedIndustry !== 'All Industries' && (
                  <div className="flex items-center justify-between bg-sky-50 border border-sky-200 px-2.5 py-1 rounded text-[11px] text-sky-800 font-bold">
                    <span className="truncate">{selectedIndustry}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedIndustry('All Industries')}
                      className="text-rose-500 hover:text-rose-700 ml-1 text-xs cursor-pointer font-black"
                      title="Remove industry filter"
                    >
                      ×
                    </button>
                  </div>
                )}
              </div>

              {/* Category Title & Scrollable List */}
              <div className="p-3 bg-slate-100/60 border-b border-slate-200 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider flex justify-between items-center">
                <span>CATEGORY</span>
                <span className="text-[10px] font-bold text-slate-400">({displayedCategories.length})</span>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                {displayedCategories.length > 0 ? (
                  displayedCategories.map((cat) => {
                    const isActive = activeCategory === cat;
                    return (
                      <div
                        key={cat}
                        onClick={() => setActiveCategory(cat)}
                        className={`px-4 py-3 text-xs font-bold transition cursor-pointer flex items-center justify-between ${
                          isActive
                            ? 'bg-sky-100/70 text-sky-900 border-l-4 border-sky-600 font-extrabold'
                            : 'text-slate-700 hover:bg-slate-100/60'
                        }`}
                      >
                        <span>{cat}</span>
                        {isActive && <Check className="w-3.5 h-3.5 text-sky-600" />}
                      </div>
                    );
                  })
                ) : (
                  <div className="p-4 text-xs text-slate-400 text-center italic">
                    No categories found
                  </div>
                )}
              </div>
            </div>

            {/* Right Main Panel: Brands Tags + Items Table */}
            <div className="flex-1 flex flex-col overflow-hidden bg-white">
              {/* Select Brand Horizontal Tags */}
              <div className="p-4 border-b border-slate-200 space-y-2 bg-slate-50/20 shrink-0">
                <div className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                  SELECT BRAND
                </div>
                <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                  {INITIAL_BRANDS_LIST.map((brand) => {
                    const isSelected = activeBrand === brand;
                    return (
                      <button
                        key={brand}
                        type="button"
                        onClick={() => setActiveBrand(brand)}
                        className={`whitespace-nowrap px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                          isSelected
                            ? 'bg-rose-50 border-2 border-rose-500 text-rose-600 shadow-2xs'
                            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {brand}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setActiveBrand('All')}
                    className="whitespace-nowrap px-4 py-1.5 rounded-full text-xs font-extrabold text-sky-600 bg-white border border-slate-200 hover:bg-sky-50 transition cursor-pointer"
                  >
                    Reset Brand
                  </button>
                </div>
              </div>

              {/* Select Items Header + Search Bar */}
              <div className="px-6 py-3 border-b border-slate-200 flex items-center justify-between bg-white shrink-0">
                <h2 className="text-sm font-extrabold text-slate-900">
                  Select Items to import
                </h2>
                <div className="relative w-64">
                  <input
                    type="text"
                    placeholder="Search Items or Barcodes"
                    value={librarySearch}
                    onChange={(e) => setLibrarySearch(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs outline-none focus:border-sky-500"
                  />
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                </div>
              </div>

              {/* Items List Table */}
              <div className="flex-1 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider sticky top-0 z-10">
                    <tr>
                      <th className="py-2.5 px-4 border-r border-slate-200 w-12 text-center">
                        <input
                          type="checkbox"
                          checked={
                            selectedLibraryItems.length === filteredLibraryItems.length &&
                            filteredLibraryItems.length > 0
                          }
                          onChange={toggleSelectAllLibrary}
                          className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                        />
                      </th>
                      <th className="py-2.5 px-4 border-r border-slate-200">
                        ITEM NAME
                      </th>
                      <th className="py-2.5 px-4 border-r border-slate-200 w-36">
                        BARCODE
                      </th>
                      <th className="py-2.5 px-4 border-r border-slate-200 w-36">
                        BRAND
                      </th>
                      <th className="py-2.5 px-4 text-right pr-6 w-36">
                        SALE PRICE
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-800">
                    {filteredLibraryItems.length > 0 ? (
                      filteredLibraryItems.map((item) => {
                        const isChecked = selectedLibraryItems.includes(item.id);
                        return (
                          <tr
                            key={item.id}
                            onClick={() => toggleLibraryItem(item.id)}
                            className={`hover:bg-sky-50/50 transition cursor-pointer ${
                              isChecked ? 'bg-sky-50/70' : ''
                            }`}
                          >
                            <td className="py-3 px-4 border-r border-slate-200 text-center" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleLibraryItem(item.id)}
                                className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                              />
                            </td>
                            <td className="py-3 px-4 border-r border-slate-200 font-semibold">
                              {item.name}
                            </td>
                            <td className="py-3 px-4 border-r border-slate-200 font-mono text-[11px] text-slate-600">
                              {item.itemCode || '---'}
                            </td>
                            <td className="py-3 px-4 border-r border-slate-200 text-slate-500">
                              {item.brand || '---'}
                            </td>
                            <td
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingPriceItem(item);
                                setNewPriceValue(item.price.toString());
                              }}
                              className="py-3 px-4 text-right pr-6 font-mono font-bold text-sky-700 underline decoration-dashed underline-offset-4 hover:bg-sky-100/70 transition cursor-pointer"
                              title="Click to edit sale price"
                            >
                              ₹ {item.price.toFixed(2)}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={5} className="py-12 text-center text-slate-400 italic">
                          No items match your active search or category filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* MODIFY SALE PRICE POPUP MODAL */}
              {editingPriceItem && (
                <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
                  <div className="bg-white rounded-xl shadow-2xl border border-slate-300 w-full max-w-sm overflow-hidden font-sans">
                    <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 bg-slate-50">
                      <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                        Modify Sale Price
                      </h3>
                      <button
                        type="button"
                        onClick={() => setEditingPriceItem(null)}
                        className="text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="p-5 space-y-4 text-xs">
                      <div>
                        <div className="text-xs font-semibold text-slate-500 mb-1">
                          Item Name
                        </div>
                        <div className="text-sm font-extrabold text-slate-900">
                          {editingPriceItem.name}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Sale Price (₹)
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">
                            ₹
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min={0.01}
                            value={newPriceValue}
                            onChange={(e) => setNewPriceValue(e.target.value)}
                            autoFocus
                            className="w-full border border-sky-400 rounded-lg pl-7 pr-3 py-2 text-xs font-bold text-slate-900 outline-none focus:bg-white bg-sky-50/20"
                          />
                        </div>
                      </div>

                      <div className="pt-2 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingPriceItem(null)}
                          className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-lg border border-slate-200 transition cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const val = parseFloat(newPriceValue);
                            if (!isNaN(val) && val >= 0) {
                              setLibraryItemsList((prev) =>
                                prev.map((i) =>
                                  i.id === editingPriceItem.id ? { ...i, price: val } : i
                                )
                              );
                              showToast(`Updated price for "${editingPriceItem.name}" to ₹ ${val.toFixed(2)}`, 'success');
                            }
                            setEditingPriceItem(null);
                          }}
                          className="px-5 py-2 bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-xs rounded-lg shadow cursor-pointer transition"
                        >
                          Update Price
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Bottom Action Bar for Library Import */}
              <div className="p-4 border-t border-slate-200 bg-white flex justify-between items-center shrink-0 shadow-xs">
                <div className="text-xs text-slate-500 font-medium">
                  {selectedLibraryItems.length} items chosen for import
                </div>
                <button
                  type="button"
                  disabled={selectedLibraryItems.length === 0}
                  onClick={handleImportLibraryItems}
                  className="bg-[#753c8d] hover:bg-[#632d78] disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold text-sm py-2.5 px-8 rounded-full shadow-md transition cursor-pointer tracking-wide"
                >
                  Import Selected Items ({selectedLibraryItems.length})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PHASE 3: IMPORT ITEMS FROM EXCEL FILE                                     */}
      {/* ========================================================================= */}
      {currentPhase === 'excel-upload' && (
        <div className="flex-1 flex flex-col h-full overflow-hidden bg-white">
          {/* Header Bar with Back Arrow */}
          <div className="px-3 sm:px-6 pt-3 shrink-0">
          <PageSectionHeader
            icon={FileSpreadsheet}
            title="Import Items From Excel File"
            description="Upload an Excel file, map its columns and review the items before importing."
            onBack={() => setCurrentPhase('select')}
            backLabel="Back to import methods"
            actions={<>
              <button
                type="button"
                onClick={() => handleDownloadSample('xlsx')}
                className="border border-[#85c041] text-[#85c041] hover:bg-[#85c041]/10 font-bold text-xs px-4 py-1.5 rounded-full transition cursor-pointer shadow-2xs flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Sample Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadSample('csv')}
                className="border border-slate-300 text-slate-700 hover:bg-slate-50 font-bold text-xs px-4 py-1.5 rounded-full transition cursor-pointer shadow-2xs flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Sample CSV</span>
              </button>
            </>}
            className="shrink-0"
          />
          </div>

          {/* Main Split Layout: Steps on Left + Drag Drop Box on Right */}
          <div className="flex-1 flex overflow-hidden">
            {/* Left Side: Steps to Import */}
            <div className="w-1/2 p-8 border-r border-slate-200 overflow-y-auto space-y-6">
              <h2 className="text-base font-extrabold text-slate-900 text-center uppercase tracking-wider">
                Steps to Import
              </h2>

              {/* Step 1 */}
              <div className="space-y-3">
                <div className="text-xs font-black text-rose-500 uppercase tracking-widest text-center">
                  STEP 1
                </div>
                <p className="text-xs font-medium text-slate-700 text-center">
                  Create an Excel file with the following column format.
                </p>

                <div className="flex justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => handleDownloadSample('xlsx')}
                    className="border border-[#85c041] text-[#85c041] hover:bg-[#85c041]/10 font-bold text-xs px-5 py-2 rounded-full transition cursor-pointer shadow-2xs flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Excel Template</span>
                  </button>
                </div>

                {/* Table Format Preview Graphic Box */}
                <div className="mt-4 border border-slate-300 rounded-lg overflow-x-auto shadow-2xs bg-white text-[10px]">
                  <div className="bg-[#753c8d] text-white font-bold grid grid-cols-10 divide-x divide-[#632d78] text-center py-2 px-1 min-w-[650px]">
                    <span className="truncate">Item Code</span>
                    <span className="truncate">Item Name*</span>
                    <span className="truncate">Category</span>
                    <span className="truncate">HSN</span>
                    <span className="truncate">Sale Price</span>
                    <span className="truncate">Pur Price</span>
                    <span className="truncate">Opening Qty</span>
                    <span className="truncate">Min Qty</span>
                    <span className="truncate">Location</span>
                    <span className="truncate">Tax Rate</span>
                  </div>
                  <div className="divide-y divide-slate-100 font-mono text-slate-600 min-w-[650px]">
                    {[
                      { code: '8905254108040', name: 'Carlton Shoes', cat: 'Footwear', hsn: '64029190', sale: '1799', pur: '1200', op: '20', min: '5', loc: 'Main Godown', tax: '5%' },
                      { code: '8901030384752', name: 'Dove Soap 100g', cat: 'Soaps', hsn: '34011110', sale: '60', pur: '48', op: '50', min: '10', loc: 'Main Godown', tax: '18%' },
                      { code: '8901491101837', name: 'Surf Excel 1kg', cat: 'Detergent', hsn: '34029099', sale: '140', pur: '115', op: '40', min: '10', loc: 'Main Godown', tax: '18%' },
                      { code: '8901058852219', name: 'Cadbury Silk 150g', cat: 'Chocolates', hsn: '18063200', sale: '90', pur: '72', op: '30', min: '5', loc: 'Store 1', tax: '18%' },
                      { code: '8904004400112', name: 'Dolo 650mg 15s', cat: 'Healthcare', hsn: '30049099', sale: '34', pur: '27', op: '50', min: '10', loc: 'Main Godown', tax: '12%' },
                    ].map((r, i) => (
                      <div key={i} className="grid grid-cols-10 divide-x divide-slate-100 text-center py-1.5 px-1 bg-slate-50/50">
                        <span className="truncate">{r.code}</span>
                        <span className="truncate font-semibold">{r.name}</span>
                        <span className="truncate">{r.cat}</span>
                        <span className="truncate">{r.hsn}</span>
                        <span className="truncate">{r.sale}</span>
                        <span className="truncate">{r.pur}</span>
                        <span className="truncate">{r.op}</span>
                        <span className="truncate">{r.min}</span>
                        <span className="truncate">{r.loc}</span>
                        <span className="truncate">{r.tax}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Step 2 */}
              <div className="space-y-2 pt-4">
                <div className="text-xs font-black text-rose-500 uppercase tracking-widest text-center">
                  STEP 2
                </div>
                <div className="flex items-center justify-center gap-2 text-xs font-medium text-slate-700 text-center">
                  <Upload className="w-4 h-4 text-slate-500" />
                  <span>
                    Upload the file (<strong>.xlsx, .xls, or .csv</strong>) by dragging it into the box or clicking Upload.
                  </span>
                </div>
              </div>

              {/* Step 3 */}
              <div className="space-y-2 pt-4">
                <div className="text-xs font-black text-rose-500 uppercase tracking-widest text-center">
                  STEP 3
                </div>
                <p className="text-xs font-medium text-slate-700 text-center">
                  Verify the imported items in the spreadsheet view, make any price adjustments, and click Save.
                </p>
              </div>
            </div>

            {/* Right Side: Upload File Drag & Drop Box */}
            <div className="w-1/2 p-8 flex flex-col items-center justify-center bg-slate-50/40">
              <div className="w-full max-w-lg space-y-4">
                <h3 className="text-xs font-extrabold text-slate-700 text-center">
                  Upload your <strong>.xlsx / .xls / .csv (Excel / Spreadsheet)</strong>
                </h3>

                {/* Dashed Dropzone Box */}
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-12 flex flex-col items-center justify-center text-center space-y-4 transition cursor-pointer ${
                    isDragActive
                      ? 'border-emerald-500 bg-emerald-50/50 scale-[1.01]'
                      : 'border-sky-400 bg-sky-50/20 hover:border-sky-500 hover:bg-sky-50/40'
                  }`}
                >
                  <div className={`w-16 h-16 rounded-full flex items-center justify-center transition ${isDragActive ? 'bg-emerald-100 text-emerald-600' : 'bg-sky-100 text-sky-500'}`}>
                    <Upload className="w-8 h-8 stroke-[1.5]" />
                  </div>

                  <div className="space-y-1">
                    <div className="text-sm font-extrabold text-slate-800">
                      {isDragActive ? 'Drop your Excel file here!' : 'Drag & Drop Excel or CSV file here'}
                    </div>
                    <div className="text-xs font-semibold text-slate-400">or browse from your computer</div>
                  </div>

                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileInputChange}
                    accept=".xlsx, .xls, .csv"
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                    className="bg-[#753c8d] hover:bg-[#632d78] text-white font-extrabold text-xs py-2.5 px-8 rounded-full shadow-md transition cursor-pointer flex items-center gap-2"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Upload File</span>
                  </button>

                  <p className="text-[11px] text-slate-400">
                    Supports Microsoft Excel (.xlsx, .xls) and Comma-Separated Values (.csv)
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PHASE 4: ADD ITEMS SPREADSHEET TABLE SCREEN                              */}
      {/* ========================================================================= */}
      {currentPhase === 'sheet' && (
        <div className="flex-1 flex flex-col h-full overflow-hidden bg-white">
          {/* Top Title Bar */}
          <div className="px-3 sm:px-6 pt-3 shrink-0">
          <PageSectionHeader
            icon={FilePlus2}
            title="Add Items"
            description="Review and complete the items before saving them to your catalogue."
            onBack={() => setCurrentPhase('select')}
            backLabel="Back to import methods"
            actions={<>
              {/* Online / Offline Status Pill */}
              {isOnline ? (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-extrabold px-3 py-1 rounded-full flex items-center gap-1.5 shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>ONLINE: BARCODE AUTODETECT ACTIVE</span>
                </div>
              ) : (
                <div className="bg-rose-50 border border-rose-200 text-rose-600 text-[11px] font-extrabold px-3 py-1 rounded-full flex items-center gap-1.5 shadow-2xs">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>OFFLINE: LOCAL DATABASE ACTIVE</span>
                </div>
              )}

              {/* Close Button */}
              <button
                type="button"
                onClick={() => {
                  const filledCount = tableRows.filter((r) => r.itemName.trim() !== '').length;
                  if (filledCount > 0) {
                    if (window.confirm(`You have ${filledCount} unsaved item(s) in the table. Return to method selection?`)) {
                      setCurrentPhase('select');
                    }
                  } else {
                    setCurrentPhase('select');
                  }
                }}
                className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-full transition cursor-pointer"
                title="Close sheet"
              >
                <X className="w-5 h-5" />
              </button>
            </>}
            className="shrink-0"
          />
          </div>

          {/* Subheader Toolbar: Quick Scanner + Search + Add Rows + Customize Table */}
          <div className="bg-white border-b border-slate-200 px-6 py-2.5 flex items-center justify-between gap-4 shrink-0 flex-wrap">
            <div className="flex items-center gap-3">
              {/* Quick Barcode Scanner Bar */}
              <form onSubmit={handleQuickScanSubmit} className="relative w-80">
                <input
                  ref={quickScanInputRef}
                  type="text"
                  placeholder="Scan barcode or type code... [Enter]"
                  value={quickScanInput}
                  onChange={(e) => setQuickScanInput(e.target.value)}
                  className="w-full border-2 border-indigo-400 rounded-lg pl-9 pr-14 py-1.5 text-xs outline-none focus:border-indigo-600 font-mono font-bold bg-indigo-50/20 text-indigo-900 placeholder:font-normal placeholder:text-slate-400"
                />
                <ScanLine className="w-4 h-4 absolute left-3 top-2 text-indigo-600" />
                <span className="absolute right-2 top-1.5 text-[9px] font-bold text-indigo-600 bg-indigo-100 px-1.5 py-0.5 rounded">
                  SCAN
                </span>
              </form>

              {/* Search within sheet */}
              <div className="relative w-64">
                <input
                  ref={sheetSearchInputRef}
                  type="text"
                  placeholder="Filter rows [Ctrl+F]"
                  value={sheetSearch}
                  onChange={(e) => setSheetSearch(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg pl-8 pr-3 py-1.5 text-xs outline-none focus:border-sky-500 font-medium"
                />
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-slate-400" />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAddRow}
                className="flex items-center gap-1 text-xs font-bold text-sky-700 hover:text-sky-800 bg-sky-50 hover:bg-sky-100 transition cursor-pointer px-3 py-1.5 rounded-lg border border-sky-200 shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Row</span>
              </button>

              <button
                type="button"
                onClick={() => handleAddMultipleRows(5)}
                className="flex items-center gap-1 text-xs font-bold text-slate-700 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 transition cursor-pointer px-3 py-1.5 rounded-lg border border-slate-200 shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add 5 Rows</span>
              </button>

              <button
                type="button"
                onClick={handleRemoveAll}
                className="flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-rose-600 transition cursor-pointer px-3 py-1.5 rounded-lg border border-slate-200 hover:border-slate-300 bg-white"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All</span>
              </button>

              <button
                type="button"
                onClick={() => setIsCustomizeDrawerOpen(true)}
                className="flex items-center gap-1 text-xs font-bold text-slate-700 hover:text-sky-600 transition cursor-pointer px-3 py-1.5 rounded-lg border border-slate-200 hover:border-slate-300 bg-white shadow-2xs"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Customize Table</span>
              </button>
            </div>
          </div>

          {/* Main Spreadsheet Grid Table with Dynamic Columns */}
          <div className="flex-1 overflow-x-auto overflow-y-auto bg-slate-50/30">
            <table className="w-full text-left text-xs border-collapse min-w-[1350px]">
              <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-300 text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-3 border-r border-slate-200 w-10 text-center">
                    #
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-200 w-40">
                    ITEM CODE / BARCODE
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-200 min-w-[240px]">
                    ITEM NAME<span className="text-rose-500">*</span>
                  </th>
                  {columnVisibility.category && (
                    <th className="py-2.5 px-3 border-r border-slate-200 w-36">
                      CATEGORY
                    </th>
                  )}
                  {columnVisibility.hsnCode && (
                    <th className="py-2.5 px-3 border-r border-slate-200 w-28">
                      HSN CODE
                    </th>
                  )}
                  {columnVisibility.mrp && (
                    <th className="py-2.5 px-3 border-r border-slate-200 w-32 text-right">
                      DEFAULT MRP(₹)
                    </th>
                  )}
                  {columnVisibility.salePrice && (
                    <th className="py-2.5 px-3 border-r border-slate-200 w-32 text-right">
                      SALE PRICE(₹)
                    </th>
                  )}
                  {columnVisibility.purchasePrice && (
                    <th className="py-2.5 px-3 border-r border-slate-200 w-32 text-right">
                      PURCHASE PRICE(₹)
                    </th>
                  )}
                  {columnVisibility.saleDiscount && (
                    <th className="py-2.5 px-3 border-r border-slate-200 w-28 text-right">
                      SALE DISCOUNT
                    </th>
                  )}
                  {columnVisibility.taxRate && (
                    <th className="py-2.5 px-3 border-r border-slate-200 w-28 text-center">
                      TAX(%)
                    </th>
                  )}
                  {columnVisibility.incTax && (
                    <th className="py-2.5 px-3 border-r border-slate-200 w-24 text-center">
                      INC TAX
                    </th>
                  )}
                  {columnVisibility.baseUnit && (
                    <th className="py-2.5 px-3 border-r border-slate-200 w-32 text-center">
                      BASE UNIT
                    </th>
                  )}
                  {columnVisibility.openingStock && (
                    <th className="py-2.5 px-3 border-r border-slate-200 w-32 text-right">
                      OPENING STOCK
                    </th>
                  )}
                  {columnVisibility.minStock && (
                    <th className="py-2.5 px-3 border-r border-slate-200 w-28 text-right">
                      MIN STOCK
                    </th>
                  )}
                  {columnVisibility.location && (
                    <th className="py-2.5 px-3 border-r border-slate-200 text-center w-36">
                      LOCATION
                    </th>
                  )}
                  <th className="py-2.5 px-3 text-center w-12 pr-4">
                    DEL
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200 bg-white font-sans text-xs">
                {filteredRows.map((row, index) => (
                  <tr key={row.id} className="hover:bg-sky-50/40 transition group">
                    {/* Row Index */}
                    <td className="py-1.5 px-3 border-r border-slate-200 text-center text-slate-400 font-mono font-medium">
                      {index + 1}
                    </td>

                    {/* Item Code / Barcode with Auto-fetch badge */}
                    <td className="p-1 border-r border-slate-200">
                      <div className="relative flex items-center">
                        <input
                          type="text"
                          value={row.itemCode}
                          placeholder={index === 1 && !row.itemCode ? 'Enter Barcode' : ''}
                          onChange={(e) =>
                            handleCellChange(row.id, 'itemCode', e.target.value)
                          }
                          className="w-full px-2 py-1 outline-none text-xs font-mono rounded focus:bg-sky-100/50 focus:border focus:border-sky-400"
                        />
                        {row.autoFilled && row.itemCode && (
                          <span
                            title="Auto-filled from barcode catalog"
                            className="absolute right-1.5 text-emerald-600 text-[10px] font-black pointer-events-none"
                          >
                            ✓
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Item Name */}
                    <td className="p-1 border-r border-slate-200">
                      <input
                        type="text"
                        value={row.itemName}
                        placeholder={
                          index === 1 ? 'E.g. India Gate Basmati Rice, 10kg' : ''
                        }
                        onChange={(e) =>
                          handleCellChange(row.id, 'itemName', e.target.value)
                        }
                        className="w-full px-2 py-1 outline-none text-xs font-semibold text-slate-800 rounded focus:bg-sky-100/50 focus:border focus:border-sky-400 placeholder:text-slate-300 placeholder:font-normal"
                      />
                    </td>

                    {/* Category Dropdown */}
                    {columnVisibility.category && (
                      <td className="p-1 border-r border-slate-200">
                        <select
                          value={row.category}
                          onChange={(e) =>
                            handleCellChange(row.id, 'category', e.target.value)
                          }
                          className="w-full px-2 py-1 outline-none text-xs text-slate-700 bg-transparent rounded cursor-pointer focus:bg-sky-100/50"
                        >
                          <option value="">Select Category</option>
                          {categories.map((c) => (
                            <option key={c.id || c.name} value={c.name}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </td>
                    )}

                    {/* HSN Code */}
                    {columnVisibility.hsnCode && (
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="text"
                          value={row.hsnCode}
                          onChange={(e) =>
                            handleCellChange(row.id, 'hsnCode', e.target.value)
                          }
                          className="w-full px-2 py-1 outline-none text-xs font-mono rounded focus:bg-sky-100/50 focus:border focus:border-sky-400"
                        />
                      </td>
                    )}

                    {/* Default MRP */}
                    {columnVisibility.mrp && (
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="number"
                          step="0.01"
                          value={row.defaultMrp}
                          onChange={(e) =>
                            handleCellChange(row.id, 'defaultMrp', e.target.value)
                          }
                          className="w-full px-2 py-1 text-right outline-none text-xs font-mono font-medium rounded focus:bg-sky-100/50 focus:border focus:border-sky-400"
                        />
                      </td>
                    )}

                    {/* Sale Price */}
                    {columnVisibility.salePrice && (
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="number"
                          step="0.01"
                          value={row.salePrice}
                          onChange={(e) =>
                            handleCellChange(row.id, 'salePrice', e.target.value)
                          }
                          className="w-full px-2 py-1 text-right outline-none text-xs font-mono font-medium rounded focus:bg-sky-100/50 focus:border focus:border-sky-400 text-sky-900 font-bold"
                        />
                      </td>
                    )}

                    {/* Purchase Price */}
                    {columnVisibility.purchasePrice && (
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="number"
                          step="0.01"
                          value={row.purchasePrice}
                          onChange={(e) =>
                            handleCellChange(row.id, 'purchasePrice', e.target.value)
                          }
                          className="w-full px-2 py-1 text-right outline-none text-xs font-mono font-medium rounded focus:bg-sky-100/50 focus:border focus:border-sky-400"
                        />
                      </td>
                    )}

                    {/* Sale Discount */}
                    {columnVisibility.saleDiscount && (
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="text"
                          value={row.saleDiscount}
                          onChange={(e) =>
                            handleCellChange(row.id, 'saleDiscount', e.target.value)
                          }
                          className="w-full px-2 py-1 text-right outline-none text-xs font-mono rounded focus:bg-sky-100/50 focus:border focus:border-sky-400"
                        />
                      </td>
                    )}

                    {/* Tax Dropdown */}
                    {columnVisibility.taxRate && (
                      <td className="p-1 border-r border-slate-200">
                        <select
                          value={row.tax}
                          onChange={(e) =>
                            handleCellChange(row.id, 'tax', e.target.value)
                          }
                          className="w-full px-2 py-1 outline-none text-xs text-center text-slate-700 bg-transparent rounded cursor-pointer focus:bg-sky-100/50"
                        >
                          <option value="">Select Tax</option>
                          {activeGstRates.map((rate) => (
                            <option key={rate} value={rate}>
                              {rate}
                            </option>
                          ))}
                        </select>
                      </td>
                    )}

                    {/* Inc Tax Checkbox */}
                    {columnVisibility.incTax && (
                      <td className="p-1 border-r border-slate-200 text-center">
                        <input
                          type="checkbox"
                          checked={row.incTax}
                          onChange={(e) =>
                            handleCellChange(row.id, 'incTax', e.target.checked)
                          }
                          className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                        />
                      </td>
                    )}

                    {/* Base Unit Dropdown */}
                    {columnVisibility.baseUnit && (
                      <td className="p-1 border-r border-slate-200">
                        <select
                          value={row.baseUnit}
                          onChange={(e) =>
                            handleCellChange(row.id, 'baseUnit', e.target.value)
                          }
                          className="w-full px-2 py-1 outline-none text-xs text-center text-slate-700 bg-transparent rounded cursor-pointer focus:bg-sky-100/50"
                        >
                          <option value="">Select Unit</option>
                          {registeredUnits.map((u, i) => (
                            <option key={i} value={u.shortName || u.fullName}>
                              {u.fullName ? `${u.fullName} (${u.shortName})` : u.shortName}
                            </option>
                          ))}
                        </select>
                      </td>
                    )}

                    {/* Opening Stock */}
                    {columnVisibility.openingStock && (
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="number"
                          value={row.openingStock}
                          onChange={(e) =>
                            handleCellChange(row.id, 'openingStock', e.target.value)
                          }
                          className="w-full px-2 py-1 text-right outline-none text-xs font-mono font-medium rounded focus:bg-sky-100/50 focus:border focus:border-sky-400"
                        />
                      </td>
                    )}

                    {/* Minimum Stock */}
                    {columnVisibility.minStock && (
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="number"
                          value={row.minStock}
                          onChange={(e) =>
                            handleCellChange(row.id, 'minStock', e.target.value)
                          }
                          className="w-full px-2 py-1 text-right outline-none text-xs font-mono rounded focus:bg-sky-100/50 focus:border focus:border-sky-400"
                        />
                      </td>
                    )}

                    {/* Location */}
                    {columnVisibility.location && (
                      <td className="p-1 border-r border-slate-200">
                        <select
                          value={row.location}
                          onChange={(e) =>
                            handleCellChange(row.id, 'location', e.target.value)
                          }
                          className="w-full px-2 py-1 text-xs text-center text-slate-700 bg-transparent rounded cursor-pointer focus:bg-sky-100/50 outline-none"
                        >
                          {registeredGodowns.map((g) => (
                            <option key={g.id || g.name} value={g.name}>
                              {g.name}
                            </option>
                          ))}
                        </select>
                      </td>
                    )}

                    {/* Delete Row Action */}
                    <td className="p-1 text-center pr-3">
                      <button
                        type="button"
                        onClick={() => handleDeleteRow(row.id)}
                        className="text-slate-300 hover:text-rose-600 transition p-1 rounded hover:bg-rose-50 cursor-pointer"
                        title="Delete row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Bottom Footer Bar */}
          <div className="bg-slate-50 border-t border-slate-200 p-3 px-6 flex items-center justify-between shrink-0 flex-wrap gap-3">
            {/* Watch Video Link */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">
                Learn how to automatically add items using barcode
              </span>
              <button
                type="button"
                onClick={() => setIsVideoModalOpen(true)}
                className="bg-sky-100 hover:bg-sky-200 text-sky-700 font-extrabold text-xs px-3 py-1 rounded-full flex items-center gap-1.5 transition cursor-pointer"
              >
                <Play className="w-3 h-3 fill-sky-700" />
                <span>Watch Video</span>
              </button>
            </div>

            {/* Save Buttons */}
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500 font-semibold mr-2">
                {tableRows.filter((r) => r.itemName.trim() !== '').length} item(s) ready to save
              </span>

              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSaveItems(true)}
                className="bg-white hover:bg-[#753c8d]/10 text-[#753c8d] border-2 border-[#753c8d] font-extrabold text-xs py-2 px-6 rounded-full cursor-pointer shadow-2xs transition disabled:opacity-50"
              >
                Save & New [Ctrl+N]
              </button>

              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSaveItems(false)}
                className="bg-[#753c8d] hover:bg-[#632d78] text-white font-extrabold text-xs py-2 px-8 rounded-full cursor-pointer shadow-md transition disabled:opacity-50 flex items-center gap-2"
              >
                {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : null}
                <span>{isSaving ? 'Saving...' : 'Save [Ctrl+S]'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CUSTOMIZE ITEM TABLE SLIDE-OVER DRAWER                                    */}
      {/* ========================================================================= */}
      {isCustomizeDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-xs flex justify-end">
          <div className="w-80 bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-200 font-sans text-xs text-slate-700">
            <div>
              {/* Drawer Header */}
              <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h2 className="text-sm font-extrabold text-slate-900">
                  Customize Item Table
                </h2>
                <button
                  type="button"
                  onClick={() => setIsCustomizeDrawerOpen(false)}
                  className="text-slate-400 hover:text-slate-600 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Drawer Content */}
              <div className="p-5 space-y-6">
                {/* Section 1: Sale Price Handling */}
                <div className="space-y-3">
                  <h3 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider text-slate-600">
                    Sale Price Handling
                  </h3>
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={setSalePriceEqualToMrp}
                      onChange={(e) => handleToggleMrpSync(e.target.checked)}
                      className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                    />
                    <span className="font-semibold text-slate-800 text-xs">
                      Set Sale Price Equal To MRP
                    </span>
                    <Info className="w-3.5 h-3.5 text-slate-400" />
                  </label>
                  <p className="text-[11px] text-slate-400 leading-normal pl-6">
                    When enabled, entering Default MRP automatically populates the Sale Price.
                  </p>
                </div>

                <hr className="border-slate-200" />

                {/* Section 2: Fields List (Column Toggles) */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider text-slate-600">
                      Visible Columns
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        const allOn = {
                          category: true,
                          hsnCode: true,
                          mrp: true,
                          salePrice: true,
                          purchasePrice: true,
                          saleDiscount: true,
                          taxRate: true,
                          incTax: true,
                          baseUnit: true,
                          openingStock: true,
                          minStock: true,
                          location: true,
                        };
                        setColumnVisibility(allOn);
                        localStorage.setItem('taxzilla_import_items_columns', JSON.stringify(allOn));
                      }}
                      className="text-[11px] text-sky-600 hover:underline font-bold"
                    >
                      Show All
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {[
                      { key: 'category', label: 'Category' },
                      { key: 'hsnCode', label: 'HSN Code' },
                      { key: 'mrp', label: 'Default MRP' },
                      { key: 'salePrice', label: 'Sale Price' },
                      { key: 'purchasePrice', label: 'Purchase Price' },
                      { key: 'saleDiscount', label: 'Sale Discount' },
                      { key: 'taxRate', label: 'Tax Rate (%)' },
                      { key: 'incTax', label: 'Tax Inclusive' },
                      { key: 'baseUnit', label: 'Base Unit' },
                      { key: 'openingStock', label: 'Opening Stock' },
                      { key: 'minStock', label: 'Minimum Stock' },
                      { key: 'location', label: 'Godown Location' },
                    ].map((field) => (
                      <label
                        key={field.key}
                        className="flex items-center gap-2.5 cursor-pointer hover:bg-slate-50 p-1 rounded transition"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(columnVisibility[field.key])}
                          onChange={() => toggleColumn(field.key)}
                          className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                        />
                        <span className="font-medium text-slate-800 text-xs">
                          {field.label}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setIsCustomizeDrawerOpen(false);
                  showToast('Customized columns saved successfully!', 'success');
                }}
                className="w-full bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs py-2 rounded-lg shadow cursor-pointer transition text-center"
              >
                Apply Customization
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIDEO TUTORIAL & QUICK GUIDE MODAL                                        */}
      {/* ========================================================================= */}
      {isVideoModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden font-sans flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <Play className="w-5 h-5 text-indigo-600 fill-indigo-600" />
                <h3 className="text-sm font-extrabold text-slate-900">
                  Taxzilla Import Items Video Guide & Tutorial
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsVideoModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5">
              {/* Tabs */}
              <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
                {[
                  { id: 'barcode', label: '1. Barcode Scanning' },
                  { id: 'excel', label: '2. Excel / CSV Import' },
                  { id: 'library', label: '3. Taxzilla Library' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setVideoActiveTab(tab.id)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                      videoActiveTab === tab.id
                        ? 'bg-[#753c8d] text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Video Player Graphic Placeholder */}
              <div className="relative aspect-video rounded-xl overflow-hidden bg-slate-900 flex flex-col items-center justify-center text-white border border-slate-800 shadow-inner group">
                <div className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center group-hover:scale-110 transition cursor-pointer">
                  <Play className="w-8 h-8 fill-white ml-1" />
                </div>
                <p className="mt-3 text-xs font-bold text-slate-300">
                  {videoActiveTab === 'barcode'
                    ? 'Watch: How to scan barcodes and auto-detect 100M+ products'
                    : videoActiveTab === 'excel'
                    ? 'Watch: How to format and bulk import items via Excel'
                    : 'Watch: How to pick pre-configured products from Taxzilla Library'}
                </p>
                <span className="text-[10px] text-slate-400">Duration: 2 mins 45 secs</span>
              </div>

              {/* Step Explanations */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                {videoActiveTab === 'barcode' && (
                  <>
                    <h4 className="font-extrabold text-slate-900">How Barcode Auto-detection works:</h4>
                    <ul className="list-disc list-inside space-y-1 text-slate-600 leading-relaxed">
                      <li>Plug in any standard USB or Bluetooth handheld barcode scanner to your computer.</li>
                      <li>Scan items into the <strong>Quick Scan Bar</strong> or directly into the table cells.</li>
                      <li>Taxzilla checks standard EAN-13, UPC, and FMCG codes and automatically fills Item Name, HSN, MRP, and Tax rate!</li>
                      <li>Press <code>Ctrl+S</code> anytime to save all products directly to inventory.</li>
                    </ul>
                  </>
                )}

                {videoActiveTab === 'excel' && (
                  <>
                    <h4 className="font-extrabold text-slate-900">How to bulk import via Excel:</h4>
                    <ul className="list-disc list-inside space-y-1 text-slate-600 leading-relaxed">
                      <li>Download the official sample Excel template using the green <strong>Download Sample</strong> button.</li>
                      <li>Paste your items, ensuring each row has an Item Name and Sale Price.</li>
                      <li>Drag and drop the saved file into the upload zone to parse and review.</li>
                    </ul>
                  </>
                )}

                {videoActiveTab === 'library' && (
                  <>
                    <h4 className="font-extrabold text-slate-900">How to use Taxzilla Pre-Catalogued Library:</h4>
                    <ul className="list-disc list-inside space-y-1 text-slate-600 leading-relaxed">
                      <li>Select your business industry (Healthcare, FMCG, Electronics, Apparel).</li>
                      <li>Browse categories or search by brand name.</li>
                      <li>Click any sale price to customize it for your store, select items, and import!</li>
                    </ul>
                  </>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setIsVideoModalOpen(false)}
                className="bg-[#753c8d] hover:bg-[#632d78] text-white font-extrabold text-xs px-6 py-2 rounded-full cursor-pointer shadow-md transition"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
