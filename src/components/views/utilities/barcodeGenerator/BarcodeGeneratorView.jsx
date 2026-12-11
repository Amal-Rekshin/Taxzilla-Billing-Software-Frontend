import { Check, Eye, Info, Printer, Settings, Barcode } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import api from '../../../../services/api';
import { itemsStorage, mapBackendItemToFrontend } from '../../../../utils/itemsStorage';
import {
  DEFAULT_LABEL_SIZES,
  getActiveBusinessProfile,
  printBarcodeLabels,
} from './barcodeConfig';
import BarcodeFormSection from './BarcodeFormSection';
import BarcodeItemsTable from './BarcodeItemsTable';
import BarcodePreviewCard from './BarcodePreviewCard';
import BarcodeSettingsDrawer from './BarcodeSettingsDrawer';
import BarcodeSheetPreviewModal from './BarcodeSheetPreviewModal';
import CustomLabelSizeModal from './CustomLabelSizeModal';
import PageSectionHeader from '../../../common/PageSectionHeader';

const BARCODE_PREFS_KEY = 'taxzilla_barcode_generator_prefs';
const BARCODE_ITEMS_KEY = 'taxzilla_barcode_generator_items';

function readStoredJson(key, fallback) {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage?.getItem(key) : null;
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export default function BarcodeGeneratorView() {
  const profile = getActiveBusinessProfile();
  const initialPrefs = useMemo(() => readStoredJson(BARCODE_PREFS_KEY, {}), []);
  const [inventoryProducts, setInventoryProducts] = useState(() => itemsStorage.getProducts() || []);
  const [loadingProducts, setLoadingProducts] = useState(false);

  // Form input states
  const [itemName, setItemName] = useState('');
  const [itemCode, setItemCode] = useState('');
  const [noOfLabels, setNoOfLabels] = useState('2');
  const [header, setHeader] = useState(profile.businessName || 'Taxzilla Store');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [line3, setLine3] = useState('');
  const [line4, setLine4] = useState('');

  // Search & Fullscreen
  const [itemListSearch, setItemListSearch] = useState('');
  const [isTableExpanded, setIsTableExpanded] = useState(false);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState(null);
  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  };

  // Items List
  const [itemsList, setItemsList] = useState(() => {
    const saved = readStoredJson(BARCODE_ITEMS_KEY, []);
    return Array.isArray(saved) ? saved : [];
  });

  // Barcode Settings Drawer State
  const [isBarcodeSettingsOpen, setIsBarcodeSettingsOpen] = useState(false);
  const [printerType, setPrinterType] = useState(initialPrefs?.printerType || 'label'); // 'label' | 'regular'
  const [labelSize, setLabelSize] = useState(initialPrefs?.labelSize || '2 Labels (50×25mm)');

  // Custom Sizes created by user
  const [customSizes, setCustomSizes] = useState(() => initialPrefs?.customSizes || {});
  const [isCustomSizeModalOpen, setIsCustomSizeModalOpen] = useState(false);
  const [customSizeForm, setCustomSizeForm] = useState({
    name: '',
    printerType: 'label',
    widthMm: '50',
    heightMm: '25',
    cols: '2',
  });

  // Additional Fields Visibility
  const [additionalFields, setAdditionalFields] = useState(() => ({
    companyName: true,
    itemCode: true,
    salePrice: true,
    mrp: true,
    line3: true,
    line4: true,
    ...(initialPrefs?.additionalFields || {}),
  }));

  // Sync inventory products from backend on mount & whenever items/firm update
  useEffect(() => {
    let active = true;
    const refreshFromMemory = () => {
      if (!active) return;
      const list = itemsStorage.getProducts() || [];
      setInventoryProducts(Array.isArray(list) ? list : []);
    };

    const loadProducts = async () => {
      setLoadingProducts(true);
      try {
        await itemsStorage.syncFromBackend?.();
        let products = itemsStorage.getProducts() || [];
        if (products.length === 0 && api?.items?.list) {
          const res = await api.items.list().catch(() => null);
          const rows = Array.isArray(res) ? res : res?.content || res?.items || [];
          if (rows.length > 0) {
            products = rows
              .filter((r) => r && r.type !== 'SERVICE')
              .map((r) => mapBackendItemToFrontend(r) || r)
              .filter(Boolean);
          }
        }
        if (active) {
          setInventoryProducts(Array.isArray(products) ? products : []);
        }
      } catch {
        refreshFromMemory();
      } finally {
        if (active) setLoadingProducts(false);
      }
    };

    loadProducts();
    window.addEventListener('taxzilla_items_data_updated', refreshFromMemory);
    window.addEventListener('taxzilla_active_firm_changed', loadProducts);
    return () => {
      active = false;
      window.removeEventListener('taxzilla_items_data_updated', refreshFromMemory);
      window.removeEventListener('taxzilla_active_firm_changed', loadProducts);
    };
  }, []);

  // Persist Barcode Settings & Queued Item List
  useEffect(() => {
    try {
      window.localStorage?.setItem(
        BARCODE_PREFS_KEY,
        JSON.stringify({ printerType, labelSize, customSizes, additionalFields })
      );
    } catch {
      // Ignore storage errors
    }
  }, [printerType, labelSize, customSizes, additionalFields]);

  useEffect(() => {
    try {
      window.localStorage?.setItem(BARCODE_ITEMS_KEY, JSON.stringify(itemsList));
    } catch {
      // Ignore storage errors
    }
  }, [itemsList]);

  const toggleField = (key) => {
    setAdditionalFields((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Preview Modal State
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);

  // Merged available sizes
  const allSizesConfig = useMemo(() => {
    return { ...DEFAULT_LABEL_SIZES, ...customSizes };
  }, [customSizes]);

  // Current active size configuration
  const currentSizeConfig = useMemo(() => {
    return (
      allSizesConfig[labelSize] ||
      allSizesConfig['2 Labels (50×25mm)'] || {
        name: labelSize,
        printerType: printerType,
        widthMm: 50,
        heightMm: 25,
        cols: 2,
        barcodeHeight: 28,
        barcodeWidth: 1.3,
      }
    );
  }, [allSizesConfig, labelSize, printerType]);

  // Filtered size options matching active printer type
  const availableSizesForPrinter = useMemo(() => {
    return Object.keys(allSizesConfig).filter(
      (key) => allSizesConfig[key].printerType === printerType
    );
  }, [allSizesConfig, printerType]);

  // Adjust labelSize if printer type changes and current size is not in that category
  useEffect(() => {
    const validSizes = Object.keys(allSizesConfig).filter(
      (k) => allSizesConfig[k].printerType === printerType
    );
    if (!validSizes.includes(labelSize) && validSizes.length > 0) {
      setLabelSize(validSizes[0]);
    }
  }, [printerType, allSizesConfig, labelSize]);

  // Total labels count across all added items
  const totalLabelsCount = useMemo(() => {
    return itemsList.reduce((sum, item) => sum + (parseInt(item.noOfLabels, 10) || 1), 0);
  }, [itemsList]);

  // Unrolled stickers for sheet rendering
  const unrolledStickers = useMemo(() => {
    const list = [];
    itemsList.forEach((item) => {
      const count = Math.max(1, parseInt(item.noOfLabels, 10) || 1);
      for (let i = 0; i < count; i++) {
        list.push({ ...item, instanceIndex: i + 1 });
      }
    });
    return list;
  }, [itemsList]);

  // Handle inventory item selection
  const handleSelectInventoryItem = (selected) => {
    if (!selected) {
      setItemName('');
      return;
    }

    const matched =
      typeof selected === 'object'
        ? selected
        : inventoryProducts.find((p) => p.name === selected || String(p.id) === String(selected));
    const selectedName = typeof selected === 'object' ? selected.name || '' : selected;
    setItemName(selectedName);

    if (matched) {
      const sku = matched.itemCode || matched.code || `ITM-${String(matched.id || '001').slice(0, 8)}`;
      const mrpNum = Number(matched.mrp || 0);
      const saleNum = Number(matched.salePrice ?? matched.salesPrice ?? matched.price ?? 0);
      const stockNum = Number(matched.qty ?? matched.stock ?? matched.currentStock ?? 0);

      setItemCode(sku);
      setNoOfLabels(stockNum > 0 ? String(Math.min(Math.round(stockNum), 20)) : '2');
      setHeader(profile.businessName || 'Taxzilla Store');
      setLine1(mrpNum > 0 ? `MRP: ₹ ${mrpNum.toFixed(2)}` : saleNum > 0 ? `MRP: ₹ ${saleNum.toFixed(2)}` : '');
      setLine2(
        saleNum > 0
          ? `Price: ₹ ${saleNum.toFixed(2)}`
          : matched.size
          ? `Size: ${matched.size}`
          : ''
      );
      setLine3(
        matched.category && matched.category !== 'General'
          ? matched.category
          : matched.unit
          ? `Unit: ${matched.unit}`
          : ''
      );
      setLine4(
        matched.batchNo
          ? `Batch: ${matched.batchNo}`
          : matched.expDate
          ? `Exp: ${matched.expDate}`
          : ''
      );
    }
  };

  const buildDraftItem = () => {
    const finalName = itemName.trim() || (itemCode.trim() ? `Item ${itemCode.trim()}` : '');
    const finalCode = itemCode.trim() || (finalName ? `SKU-${Date.now().toString().slice(-4)}` : '');
    if (!finalName && !finalCode) return null;
    return {
      id: Date.now(),
      itemName: finalName,
      itemCode: finalCode,
      noOfLabels: String(Math.max(1, parseInt(noOfLabels, 10) || 1)),
      header: header.trim() || profile.businessName || 'Taxzilla Store',
      line1: line1.trim(),
      line2: line2.trim(),
      line3: line3.trim(),
      line4: line4.trim(),
    };
  };

  // Add Item to Barcode List
  const handleAddForBarcode = () => {
    const newItem = buildDraftItem();
    if (!newItem) {
      showToast('Please select or enter an Item Name or Item Code.');
      return;
    }

    setItemsList((prev) => [...prev, newItem]);
    showToast(`Added "${newItem.itemName}" (${newItem.noOfLabels} labels)`);

    // Reset fields for convenient continuous entry
    setItemName('');
    setItemCode('');
    setNoOfLabels('2');
    setLine1('');
    setLine2('');
    setLine3('');
    setLine4('');
  };

  // Update item label count in table
  const handleUpdateItemLabels = (id, delta) => {
    setItemsList((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const current = parseInt(item.noOfLabels, 10) || 1;
          const updated = Math.max(1, current + delta);
          return { ...item, noOfLabels: String(updated) };
        }
        return item;
      })
    );
  };

  // Save Custom Size Modal
  const handleSaveCustomSize = (e) => {
    e.preventDefault();
    const name = customSizeForm.name.trim() || `Custom (${customSizeForm.widthMm}×${customSizeForm.heightMm}mm)`;
    const newConfig = {
      name,
      printerType: customSizeForm.printerType,
      widthMm: parseFloat(customSizeForm.widthMm) || 50,
      heightMm: parseFloat(customSizeForm.heightMm) || 25,
      cols: parseInt(customSizeForm.cols, 10) || 1,
      rollWidthMm: (parseFloat(customSizeForm.widthMm) || 50) * (parseInt(customSizeForm.cols, 10) || 1) + 4,
      gapMm: 2,
      barcodeHeight: Math.min(45, Math.max(18, (parseFloat(customSizeForm.heightMm) || 25) * 1.1)),
      barcodeWidth: parseFloat(customSizeForm.widthMm) > 60 ? 1.7 : 1.2,
    };

    setCustomSizes((prev) => ({ ...prev, [name]: newConfig }));
    setPrinterType(customSizeForm.printerType);
    setLabelSize(name);
    setIsCustomSizeModalOpen(false);
    showToast(`Custom size "${name}" saved!`);
  };

  // Filtered Items for search
  const filteredItemsList = itemsList.filter((item) => {
    if (!itemListSearch.trim()) return true;
    const q = itemListSearch.toLowerCase();
    return (
      (item.itemName && item.itemName.toLowerCase().includes(q)) ||
      (item.itemCode && item.itemCode.toLowerCase().includes(q)) ||
      (item.header && item.header.toLowerCase().includes(q)) ||
      (item.line1 && item.line1.toLowerCase().includes(q)) ||
      (item.line2 && item.line2.toLowerCase().includes(q))
    );
  });

  // Current item displayed in the right-side Live Preview
  const hasDraftInput = Boolean(
    itemName.trim() || itemCode.trim() || line1.trim() || line2.trim() || line3.trim() || line4.trim()
  );

  const livePreviewData = useMemo(() => {
    if (hasDraftInput) {
      return {
        itemName: itemName.trim() || 'Custom Item',
        itemCode: itemCode.trim() || 'ITEM-CODE',
        header: header.trim() || profile.businessName || 'Header',
        line1: line1.trim(),
        line2: line2.trim(),
        line3: line3.trim(),
        line4: line4.trim(),
      };
    }
    if (itemsList.length > 0) {
      return itemsList[0];
    }
    return {
      itemName: 'Sample Item',
      itemCode: 'TSH-002',
      header: header.trim() || profile.businessName || 'Taxzilla Store',
      line1: 'MRP: ₹ 599.00',
      line2: 'Size: L',
      line3: 'Made in India',
      line4: '',
    };
  }, [hasDraftInput, itemName, itemCode, header, line1, line2, line3, line4, itemsList, profile.businessName]);

  const ensureItemsForAction = () => {
    if (itemsList.length > 0) {
      return itemsList;
    }
    const draft = buildDraftItem();
    if (draft) {
      setItemsList([draft]);
      setItemName('');
      setItemCode('');
      setNoOfLabels('2');
      setLine1('');
      setLine2('');
      setLine3('');
      setLine4('');
      return [draft];
    }
    return [];
  };

  // Execute Direct Print
  const handleGeneratePrint = () => {
    const activeItems = ensureItemsForAction();
    if (activeItems.length === 0) {
      showToast('Please select or enter an item to generate barcode labels.');
      return;
    }

    const stickersToPrint = [];
    activeItems.forEach((item) => {
      const count = Math.max(1, parseInt(item.noOfLabels, 10) || 1);
      for (let i = 0; i < count; i++) {
        stickersToPrint.push({ ...item, instanceIndex: i + 1 });
      }
    });

    printBarcodeLabels({
      stickers: stickersToPrint,
      printerType,
      currentSizeConfig,
      additionalFields,
      businessName: profile.businessName,
      onSuccess: () => {
        showToast(`Preparing ${stickersToPrint.length} barcode labels for print...`);
      },
    });
  };

  return (
    <div className="flex-1 bg-[#F8FAFC] font-sans flex flex-col h-full overflow-hidden select-none relative">
      {/* Toast Alert Notification */}
      {toastMessage && (
        <div className="absolute top-4 right-6 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-lg shadow-lg flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-150">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Header Bar */}
      <div className="px-3 sm:px-6 pt-3 shrink-0">
      <PageSectionHeader
        icon={Barcode}
        title="Barcode Generator"
        badge={<>
          <span
            title="Generate and print standardized Code 128 retail and inventory barcode labels for thermal roll printers or A4 sticker sheets."
            className="cursor-pointer"
          >
            <Info className="w-4 h-4 text-slate-400 hover:text-slate-600 transition" />
          </span>
        </>}
        description="Generate and print barcode labels for your items."
        actions={<>
          <span>
            Printer:{' '}
            <strong className="text-slate-900 font-bold">
              {printerType === 'label' ? 'Label Printer' : 'Regular Printer'}
            </strong>
          </span>
          <span className="text-slate-300">|</span>
          <span>
            Size: <strong className="text-slate-900 font-bold">{labelSize}</strong>
          </span>
          <button
            type="button"
            onClick={() => setIsBarcodeSettingsOpen(true)}
            className="text-slate-600 hover:text-slate-900 transition cursor-pointer p-1.5 rounded-lg hover:bg-slate-100 ml-1 border border-slate-200 shadow-2xs"
            title="Barcode Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </>}
        className="shrink-0"
      />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 p-6 overflow-y-auto space-y-6 flex flex-col justify-between">
        <div className="space-y-6">
          {/* Top Grid: Enter Details Form (Left) + Live Preview Card (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <BarcodeFormSection
              itemName={itemName}
              setItemName={setItemName}
              itemCode={itemCode}
              setItemCode={setItemCode}
              noOfLabels={noOfLabels}
              setNoOfLabels={setNoOfLabels}
              header={header}
              setHeader={setHeader}
              line1={line1}
              setLine1={setLine1}
              line2={line2}
              setLine2={setLine2}
              line3={line3}
              setLine3={setLine3}
              line4={line4}
              setLine4={setLine4}
              inventoryProducts={inventoryProducts}
              loadingProducts={loadingProducts}
              onSelectInventoryItem={handleSelectInventoryItem}
              onAddForBarcode={handleAddForBarcode}
              businessName={profile.businessName}
            />

            <BarcodePreviewCard
              livePreviewData={livePreviewData}
              labelSize={labelSize}
              additionalFields={additionalFields}
            />
          </div>

          {/* Bottom Table Section: Item List */}
          <BarcodeItemsTable
            itemsList={itemsList}
            filteredItemsList={filteredItemsList}
            itemListSearch={itemListSearch}
            setItemListSearch={setItemListSearch}
            totalLabelsCount={totalLabelsCount}
            isTableExpanded={isTableExpanded}
            setIsTableExpanded={setIsTableExpanded}
            onUpdateItemLabels={handleUpdateItemLabels}
            onRemoveItem={(item) => {
              setItemsList((prev) => prev.filter((i) => i.id !== item.id));
              showToast(`Removed "${item.itemName}"`);
            }}
            onClearAll={() => setItemsList([])}
          />
        </div>

        {/* Bottom Action Footer Bar */}
        <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-500 font-semibold flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>
              Ready to print <strong>{totalLabelsCount}</strong> stickers across{' '}
              <strong>{itemsList.length}</strong> items
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={itemsList.length === 0 && !itemName.trim() && !itemCode.trim()}
              onClick={() => {
                const activeItems = ensureItemsForAction();
                if (activeItems.length === 0) {
                  showToast('Please add an item to preview barcode sheet.');
                  return;
                }
                setIsPreviewModalOpen(true);
              }}
              className="px-6 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-extrabold text-xs rounded-full shadow-2xs transition cursor-pointer flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Eye className="w-4 h-4 text-slate-500" />
              <span>Preview</span>
            </button>

            <button
              type="button"
              disabled={itemsList.length === 0 && !itemName.trim() && !itemCode.trim()}
              onClick={handleGeneratePrint}
              className={`px-8 py-2.5 font-extrabold text-xs rounded-full transition flex items-center gap-2 cursor-pointer shadow-sm ${
                itemsList.length > 0 || itemName.trim() || itemCode.trim()
                  ? 'bg-[#753c8d] hover:bg-[#632d78] text-white shadow-purple-200'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Printer className="w-4 h-4" />
              <span>Generate</span>
            </button>
          </div>
        </div>
      </div>

      {/* Barcode Sheet Print Preview Modal */}
      <BarcodeSheetPreviewModal
        isOpen={isPreviewModalOpen}
        onClose={() => setIsPreviewModalOpen(false)}
        printerType={printerType}
        labelSize={labelSize}
        currentSizeConfig={currentSizeConfig}
        totalLabelsCount={totalLabelsCount}
        unrolledStickers={unrolledStickers}
        additionalFields={additionalFields}
        onPrint={handleGeneratePrint}
      />

      {/* Barcode Settings Drawer */}
      <BarcodeSettingsDrawer
        isOpen={isBarcodeSettingsOpen}
        onClose={() => setIsBarcodeSettingsOpen(false)}
        printerType={printerType}
        setPrinterType={setPrinterType}
        labelSize={labelSize}
        setLabelSize={setLabelSize}
        availableSizesForPrinter={availableSizesForPrinter}
        additionalFields={additionalFields}
        toggleField={toggleField}
        onOpenCustomSizeModal={() => setIsCustomSizeModalOpen(true)}
        onSaveSettings={() => {
          setIsBarcodeSettingsOpen(false);
          showToast('Barcode settings updated successfully');
        }}
      />

      {/* Create Custom Label Size Modal */}
      <CustomLabelSizeModal
        isOpen={isCustomSizeModalOpen}
        onClose={() => setIsCustomSizeModalOpen(false)}
        customSizeForm={customSizeForm}
        setCustomSizeForm={setCustomSizeForm}
        onSaveCustomSize={handleSaveCustomSize}
      />
    </div>
  );
}
