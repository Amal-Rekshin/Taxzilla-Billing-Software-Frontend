import { Check, Eye, Info, Printer, Settings, Barcode } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { itemsStorage } from '../../../../utils/itemsStorage';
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

export default function BarcodeGeneratorView() {
  const profile = getActiveBusinessProfile();
  const inventoryProducts = itemsStorage.getProducts() || [];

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
  const [itemsList, setItemsList] = useState([]);

  // Barcode Settings Drawer State
  const [isBarcodeSettingsOpen, setIsBarcodeSettingsOpen] = useState(false);
  const [printerType, setPrinterType] = useState('label'); // 'label' | 'regular'
  const [labelSize, setLabelSize] = useState('2 Labels (50×25mm)');

  // Custom Sizes created by user
  const [customSizes, setCustomSizes] = useState({});
  const [isCustomSizeModalOpen, setIsCustomSizeModalOpen] = useState(false);
  const [customSizeForm, setCustomSizeForm] = useState({
    name: '',
    printerType: 'label',
    widthMm: '50',
    heightMm: '25',
    cols: '2',
  });

  // Additional Fields Visibility
  const [additionalFields, setAdditionalFields] = useState({
    companyName: true,
    itemCode: true,
    salePrice: true,
    mrp: true,
    line3: true,
    line4: true,
  });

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
  const handleSelectInventoryItem = (selectedName) => {
    setItemName(selectedName);
    if (!selectedName) return;

    const matched = inventoryProducts.find((p) => p.name === selectedName);
    if (matched) {
      setItemCode(matched.code || `ITM-${matched.id || '001'}`);
      setNoOfLabels(matched.qty && matched.qty > 0 ? String(Math.min(matched.qty, 10)) : '2');
      setHeader(profile.businessName || 'Taxzilla Store');
      setLine1(matched.mrp ? `MRP: ₹ ${matched.mrp}` : `MRP: ₹ 100.00`);
      setLine2(matched.salesPrice ? `Sale Price: ${matched.salesPrice}` : `Sale Price: ₹ 100.00`);
      setLine3(matched.category ? `Category: ${matched.category}` : 'Made in India');
      setLine4(matched.unit ? `Unit: ${matched.unit}` : '');
    } else if (selectedName === 'Carlton London Footwear') {
      setItemCode('CLF-9901');
      setNoOfLabels('2');
      setHeader('Carlton London');
      setLine1('MRP: ₹ 2,499.00');
      setLine2('Size: UK 9');
      setLine3('Color: Tan Brown');
      setLine4('Article: CL-901');
    } else if (selectedName === 'India Gate Basmati Rice') {
      setItemCode('IGB-5005');
      setNoOfLabels('5');
      setHeader('India Gate');
      setLine1('MRP: ₹ 240.00');
      setLine2('Weight: 1 KG');
      setLine3('Batch: IGB-2026');
      setLine4('Exp: 10/2028');
    }
  };

  // Add Item to Barcode List
  const handleAddForBarcode = () => {
    const finalName = itemName.trim() || (itemCode.trim() ? `Item ${itemCode.trim()}` : '');
    const finalCode = itemCode.trim() || (finalName ? `SKU-${Date.now().toString().slice(-4)}` : '');

    if (!finalName && !finalCode) {
      showToast('Please select or enter an Item Name or Item Code.');
      return;
    }

    const newItem = {
      id: Date.now(),
      itemName: finalName,
      itemCode: finalCode || 'ITM-001',
      noOfLabels: String(Math.max(1, parseInt(noOfLabels, 10))),
      header: header.trim() || profile.businessName,
      line1: line1.trim(),
      line2: line2.trim(),
      line3: line3.trim(),
      line4: line4.trim(),
    };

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
  const livePreviewData = useMemo(() => {
    if (itemName || itemCode || header || line1 || line2 || line3 || line4) {
      return {
        itemName: itemName || 'Cotton T-Shirt Blue',
        itemCode: itemCode || 'TSH-002',
        header: header || profile.businessName || 'Header',
        line1: line1 || 'MRP: ₹ 599.00',
        line2: line2 || 'Size: L',
        line3: line3 || 'Made in India',
        line4: line4 || '',
      };
    }
    if (itemsList.length > 0) {
      return itemsList[0];
    }
    return {
      itemName: 'Cotton T-Shirt Blue',
      itemCode: 'TSH-002',
      header: 'Taxzilla Store',
      line1: 'MRP: ₹ 599.00',
      line2: 'Size: L',
      line3: 'Made in India',
      line4: '',
    };
  }, [itemName, itemCode, header, line1, line2, line3, line4, itemsList, profile.businessName]);

  // Execute Direct Print
  const handleGeneratePrint = () => {
    if (itemsList.length === 0) {
      showToast('Please add at least 1 item to generate barcode labels.');
      return;
    }

    printBarcodeLabels({
      stickers: unrolledStickers,
      printerType,
      currentSizeConfig,
      additionalFields,
      businessName: profile.businessName,
      onSuccess: () => {
        showToast('Generating barcodes & launching printer...');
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
        <div className="pt-4 border-t border-slate-200 flex items-center justify-between shrink-0">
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
              disabled={itemsList.length === 0}
              onClick={() => {
                if (itemsList.length === 0) {
                  showToast('Please add items to preview barcode sheet.');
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
              disabled={itemsList.length === 0}
              onClick={handleGeneratePrint}
              className={`px-8 py-2.5 font-extrabold text-xs rounded-full transition flex items-center gap-2 cursor-pointer shadow-sm ${
                itemsList.length > 0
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
