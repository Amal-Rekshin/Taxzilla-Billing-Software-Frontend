import {
  Check,
  ChevronDown,
  Plus,
  Search,
  Share2,
  SlidersHorizontal,
  Trash2,
  X
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useActiveGstRates } from "../../../data/taxRates";
import { formatDateDisplay } from "../../../utils/dateUtils";
import itemsStorage from "../../../utils/itemsStorage";
import settingsStorage from "../../../utils/settingsStorage";
import AppMonthPicker from "../../common/AppMonthPicker";
import { checkHsn } from '../../../utils/gstValidation';

const STANDARD_ADDITIONAL_CHARGES = [
  "Labour Charges",
  "Electricity Charges",
  "Packaging Charges",
  "Transportation / Freight",
  "Machinery Maintenance",
  "Job Work Charges",
  "Fuel & Gas Charges",
  "Factory Overheads",
  "Loading / Unloading",
  "Other Charges",
];

export default function ItemModals({
  modalType,
  setModalType,
  productForm,
  setProductForm,
  handleSaveProduct,
  adjustType,
  setAdjustType,
  adjustQty,
  setAdjustQty,
  handleAdjustItem,
  adjustGodown,
  setAdjustGodown,
  selectedGodown,
  selectedProduct,
  serviceForm,
  setServiceForm,
  handleSaveService,
  categoryForm,
  setCategoryForm,
  handleSaveCategory,
  unitForm,
  setUnitForm,
  handleSaveUnit,
  conversionForm,
  setConversionForm,
  handleSaveConversion,
  isCategoryDropdownOpen,
  setIsCategoryDropdownOpen,
  modalCategorySearch,
  setModalCategorySearch,
  categories,
  setCategories,
  unitList,
  selectedUnit,
}) {
  const taxRates = useActiveGstRates();

  const [selectUnit, setSelectUnit] = useState(false);
  const categoryDropdownRef = useRef(null);
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");

  // Close category dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        categoryDropdownRef.current &&
        !categoryDropdownRef.current.contains(event.target)
      ) {
        setIsCategoryDropdownOpen(false);
        setIsAddingCategory(false);
      }
    };
    if (isCategoryDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isCategoryDropdownOpen, setIsCategoryDropdownOpen]);

  // Derive selected category list (supports array or comma-separated string)
  const selectedCategories = useMemo(() => {
    if (Array.isArray(productForm.categories)) {
      return productForm.categories.filter(Boolean);
    }
    if (Array.isArray(productForm.category)) {
      return productForm.category.filter(Boolean);
    }
    if (typeof productForm.category === "string" && productForm.category.trim()) {
      return productForm.category
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
    return [];
  }, [productForm.categories, productForm.category]);

  const updateSelectedCategories = (nextCategories) => {
    const uniqueList = Array.from(
      new Set(nextCategories.map((s) => s.trim()).filter(Boolean))
    );
    setProductForm((prev) => ({
      ...prev,
      categories: uniqueList,
      category: uniqueList.join(", "),
    }));
  };

  const handleToggleCategory = (catName) => {
    if (selectedCategories.includes(catName)) {
      updateSelectedCategories(selectedCategories.filter((c) => c !== catName));
    } else {
      updateSelectedCategories([...selectedCategories, catName]);
    }
  };

  const handleSelectAllCategories = (catsToSelect) => {
    const names = catsToSelect.map((c) => c.name);
    const merged = Array.from(new Set([...selectedCategories, ...names]));
    updateSelectedCategories(merged);
  };

  const handleClearAllCategories = () => {
    updateSelectedCategories([]);
  };

  const handleAddNewCategories = (namesString) => {
    const str = (namesString !== undefined ? namesString : newCategoryName).trim();
    if (!str) return;

    const items = str
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (items.length === 0) return;

    const newCatsToAdd = [];
    const newCatNames = [];

    items.forEach((name) => {
      const existing = categories.find(
        (c) => c.name.toLowerCase() === name.toLowerCase()
      );
      if (existing) {
        newCatNames.push(existing.name);
      } else {
        const newCat = {
          id: `cat_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          name: name,
          count: 0,
        };
        try {
          itemsStorage.saveCategory(newCat);
        } catch (e) {
          console.warn(e);
        }
        newCatsToAdd.push(newCat);
        newCatNames.push(newCat.name);
      }
    });

    if (newCatsToAdd.length > 0) {
      setCategories([...categories, ...newCatsToAdd]);
    }

    updateSelectedCategories([...selectedCategories, ...newCatNames]);
    setNewCategoryName("");
    setIsAddingCategory(false);
    setModalCategorySearch("");
  };

  const filteredModalCategories = useMemo(() => {
    return (categories || [])
      .filter((c) => c.id !== "not_in_any")
      .filter((c) =>
        (c.name || "").toLowerCase().includes((modalCategorySearch || "").toLowerCase())
      );
  }, [categories, modalCategorySearch]);

  const [itemSettings, setItemSettings] = useState(() => settingsStorage.getSettings());
  useEffect(() => {
    return settingsStorage.subscribe((updated) => {
      setItemSettings((prev) => ({ ...prev, ...updated }));
    });
  }, []);

  const itemSections = useMemo(() => {
    if (productForm.itemType === "Service") {
      return ["Pricing", "Online Store"];
    }
    const secs = ["Pricing"];
    if (itemSettings.stockMaintenance !== false) {
      secs.push("Stock");
    }
    secs.push("Online Store");
    if (itemSettings.manufacturing) {
      secs.push("Manufacturing");
    }
    return secs;
  }, [productForm.itemType, itemSettings.manufacturing, itemSettings.stockMaintenance]);

  const handleMrpChange = (val) => {
    const disc = parseFloat(productForm.discMrpSale) || 0;
    const mrpVal = parseFloat(val) || 0;
    const updates = { mrp: val };
    if (itemSettings.calcSalePriceMrpDisc && mrpVal > 0) {
      updates.salesPrice = (mrpVal - (mrpVal * disc / 100)).toFixed(2);
    }
    setProductForm((prev) => ({ ...prev, ...updates }));
  };

  const handleDiscMrpSaleChange = (val) => {
    const disc = parseFloat(val) || 0;
    const mrpVal = parseFloat(productForm.mrp) || 0;
    const updates = { discMrpSale: val };
    if (itemSettings.calcSalePriceMrpDisc && mrpVal > 0) {
      updates.salesPrice = (mrpVal - (mrpVal * disc / 100)).toFixed(2);
    }
    setProductForm((prev) => ({ ...prev, ...updates }));
  };

  const currentStepIdx = Math.max(0, itemSections.indexOf(productForm.activeTab || "Pricing"));
  const isFirstStep = currentStepIdx === 0;
  const isLastStep = currentStepIdx === itemSections.length - 1;

  const handleNextStep = () => {
    if (isFirstStep && (!productForm.name || !productForm.name.trim())) {
      alert("Please enter the Item Name first.");
      return;
    }
    if (!isLastStep) {
      const nextTab = itemSections[currentStepIdx + 1];
      setProductForm((prev) => ({ ...prev, activeTab: nextTab }));
    }
  };

  const handlePrevStep = () => {
    if (!isFirstStep) {
      const prevTab = itemSections[currentStepIdx - 1];
      setProductForm((prev) => ({ ...prev, activeTab: prevTab }));
    }
  };

  const handleFormSubmit = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!productForm.name || !productForm.name.trim()) {
      alert("Please enter the Item Name first.");
      return;
    }
    handleSaveProduct(e);
  };

  return (
    <>
      {/* 1. ADD / EDIT PRODUCT MODAL */}
      {(modalType === "ADD_PRODUCT" || modalType === "EDIT_PRODUCT") && (
        <div className="fixed inset-0 z-[999999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-lg shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 text-xs font-sans my-auto">
            <div className="px-6 py-3 border-b border-slate-200 flex items-center justify-between bg-white shrink-0">
              <div className="flex items-center gap-6">
                <h3 className="font-bold text-base text-slate-800">
                  {modalType === "EDIT_PRODUCT" ? "Edit Item" : "Add Item"}
                </h3>
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1 rounded-full text-xs font-semibold">
                  <span
                    className={
                      productForm.itemType === "Product"
                        ? "text-[#753c8d] font-bold"
                        : "text-slate-500"
                    }
                  >
                    Product
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextType = productForm.itemType === "Product" ? "Service" : "Product";
                      setProductForm({
                        ...productForm,
                        itemType: nextType,
                        activeTab: nextType === "Service" && (productForm.activeTab === "Stock" || productForm.activeTab === "Manufacturing") ? "Pricing" : productForm.activeTab
                      });
                    }}
                    className={`w-9 h-4 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${productForm.itemType === "Product"
                      ? "bg-[#753c8d] justify-start"
                      : "bg-[#753c8d] justify-end"
                      }`}
                  >
                    <div className="bg-white w-3 h-3 rounded-full shadow-md transform transition-transform" />
                  </button>
                  <span
                    className={
                      productForm.itemType === "Service"
                        ? "text-[#753c8d] font-bold"
                        : "text-slate-500"
                    }
                  >
                    Service
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 text-slate-500">
                {/* <button
                  type="button"
                  className="hover:text-slate-800 p-1 cursor-pointer"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button> */}
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  className="hover:text-slate-800 p-1 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleFormSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                <div className="grid grid-cols-12 gap-4 items-center">
                  <div className="col-span-3 relative pt-1">
                    <div className="relative">
                      <input
                        type="text"
                        required
                        placeholder={productForm.itemType === 'Service' ? "Service Name *" : "Item Name *"}
                        value={productForm.name}
                        onChange={(e) =>
                          setProductForm({ ...productForm, name: e.target.value })
                        }
                        className="w-full border-2 border-slate-300 rounded px-3 py-2 text-xs font-semibold outline-none text-slate-800"
                      />
                    </div>
                  </div>

                  <div className="col-span-2 relative">
                    <div className="relative flex items-center">
                      <input
                        type="text"
                        placeholder={productForm.itemType === 'Service' ? "Service HSN" : "Item HSN"}
                        value={productForm.hsn}
                        onChange={(e) =>
                          setProductForm({ ...productForm, hsn: e.target.value })
                        }
                        className="w-full border border-slate-300 rounded px-3 py-2 text-xs outline-none focus:border-[#753c8d]"
                      />
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5" />
                    </div>
                    {/* Advisory only: an unusual HSN is flagged but never blocks saving the item. */}
                    {checkHsn(productForm.hsn).warning && (
                      <p data-testid="hsn-warning" role="status" className="mt-1 text-[10px] font-semibold text-amber-600">
                        {checkHsn(productForm.hsn).warning}
                      </p>
                    )}
                  </div>

                  <div className="col-span-3">
                    <button
                      onClick={() => setSelectUnit(true)}
                      type="button"
                      className="w-full bg-purple-50 text-[#753c8d] border border-purple-200 hover:bg-purple-100 rounded px-3 py-2 text-xs font-bold outline-none transition cursor-pointer"
                    >
                      {productForm.unit && productForm.unit !== 'NONE' ? `Unit: ${productForm.unit}` : 'Select Unit'}
                    </button>
                  </div>

                  {selectUnit && (
                    <div className="fixed inset-0 z-100 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
                      <div className="absolute z-20 top-1/2 left-1/2 w-100 items-center transform -translate-x-1/2 -translate-y-1/2 bg-white border border-slate-200 rounded-lg shadow-xl p-4 space-y-4 font-sans">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <h4 className="font-bold text-slate-800 text-sm">
                            Select Unit
                          </h4>
                          <button
                            type="button"
                            onClick={() => setSelectUnit(false)}
                            className="text-slate-400 hover:text-slate-600 font-bold text-xs cursor-pointer p-1"
                          >
                            ✕
                          </button>
                        </div>
                        <div>
                          <label className="block text-slate-600 font-semibold mb-1">
                            BASE UNIT
                          </label>
                          <div className="relative">
                            <select
                              value={productForm.unit || "NONE"}
                              onChange={(e) =>
                                setProductForm({
                                  ...productForm,
                                  unit: e.target.value,
                                })
                              }
                              className="w-full bg-slate-50 font-bold text-xs py-2 px-3 rounded border border-purple-200 outline-none cursor-pointer appearance-none pr-8 focus:border-[#753c8d]"
                            >
                              <option value="NONE">None</option>
                              {unitList.map((u) => (
                                <option key={u.fullName} value={u.shortName}>
                                  {u.fullName} ({u.shortName})
                                </option>
                              ))}
                            </select>
                            <ChevronDown className="w-3.5 h-3.5 text-[#753c8d] absolute right-2.5 top-2.5 pointer-events-none" />
                          </div>
                        </div>
                        <div>
                          <label className="block text-slate-600 font-semibold mb-1">
                            SECONDARY UNIT
                          </label>
                          <div className="relative">
                            <select
                              value={productForm.secondaryUnit || "NONE"}
                              onChange={(e) =>
                                setProductForm({
                                  ...productForm,
                                  secondaryUnit: e.target.value,
                                })
                              }
                              className="w-full bg-slate-50 font-bold text-xs py-2 px-3 rounded border border-purple-200 outline-none cursor-pointer appearance-none pr-8 focus:border-[#753c8d]"
                            >
                              <option value="NONE">None</option>
                              {unitList.map((u) => (
                                <option key={u.fullName} value={u.shortName}>
                                  {u.fullName} ({u.shortName})
                                </option>
                              ))}
                            </select>
                            <ChevronDown className="w-3.5 h-3.5 text-[#753c8d] absolute right-2.5 top-2.5 pointer-events-none" />
                          </div>
                        </div>
                        <div className="flex justify-end pt-2">
                          <button
                            type="button"
                            onClick={() => setSelectUnit(false)}
                            className="bg-[#753c8d] hover:bg-[#632d78] text-white font-semibold text-xs px-4 py-2 rounded cursor-pointer transition shadow-2xs"
                          >
                            Done
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="col-span-4 flex items-center justify-end">
                    <label className="flex items-center gap-1.5 text-[#753c8d] hover:text-[#632d78] font-semibold text-xs hover:underline cursor-pointer">
                      <Share2 className="w-4 h-4" />
                      <span>{productForm.image ? "Change Image" : "+ Add Item Image"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = () => {
                              setProductForm({ ...productForm, image: reader.result });
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-12 gap-4 items-center">
                  <div className="col-span-4 relative" ref={categoryDropdownRef}>
                    <div
                      onClick={() =>
                        setIsCategoryDropdownOpen(!isCategoryDropdownOpen)
                      }
                      className={`relative cursor-pointer border rounded px-3 py-1.5 bg-white flex items-center justify-between min-h-[38px] transition shadow-2xs ${isCategoryDropdownOpen
                        ? "border-[#753c8d] ring-1 ring-[#753c8d]/20"
                        : "border-slate-300 hover:border-slate-400"
                        }`}
                    >
                      <label className="absolute -top-2 left-2 bg-white px-1 text-[10px] font-semibold text-slate-500">
                        Category {selectedCategories.length > 0 ? `(${selectedCategories.length})` : ""}
                      </label>

                      {/* Chips Display */}
                      <div className="flex-1 flex items-center gap-1.5 flex-wrap overflow-hidden pr-2">
                        {selectedCategories.length === 0 ? (
                          <span className="text-xs text-slate-400 font-normal">
                            Select Category
                          </span>
                        ) : (
                          <>
                            {selectedCategories.slice(0, 2).map((cat) => (
                              <span
                                key={cat}
                                className="inline-flex items-center gap-1 bg-purple-50 text-[#753c8d] border border-purple-200/80 px-2 py-0.5 rounded text-[11px] font-semibold max-w-[110px]"
                              >
                                <span className="truncate">{cat}</span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleToggleCategory(cat);
                                  }}
                                  className="text-purple-400 hover:text-rose-600 cursor-pointer ml-0.5 shrink-0"
                                  title={`Remove ${cat}`}
                                >
                                  <X className="w-2.5 h-2.5" />
                                </button>
                              </span>
                            ))}
                            {selectedCategories.length > 2 && (
                              <span
                                className="inline-flex items-center bg-slate-100 text-slate-700 font-bold px-1.5 py-0.5 rounded text-[10px] shrink-0 border border-slate-200"
                                title={selectedCategories.slice(2).join(", ")}
                              >
                                +{selectedCategories.length - 2} more
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {selectedCategories.length > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleClearAllCategories();
                            }}
                            className="p-0.5 text-slate-400 hover:text-rose-500 rounded cursor-pointer transition"
                            title="Clear all categories"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-slate-500 transition-transform ${isCategoryDropdownOpen ? "rotate-180" : ""
                            }`}
                        />
                      </div>
                    </div>

                    {isCategoryDropdownOpen && (
                      <div className="absolute top-12 left-0 w-80 bg-white border border-slate-200 rounded-xl shadow-2xl z-50 p-3 space-y-2.5 font-sans">
                        {/* Dropdown Header & Quick Select/Clear */}
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-xs text-slate-800">
                              Select Categories
                            </span>
                            <span className="text-[10px] bg-purple-100 text-[#753c8d] font-bold px-1.5 py-0.2 rounded-full">
                              {selectedCategories.length}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() => handleSelectAllCategories(filteredModalCategories)}
                              className="text-[#753c8d] hover:text-[#632d78] font-semibold cursor-pointer"
                            >
                              Select All
                            </button>
                            <span className="text-slate-300">|</span>
                            <button
                              type="button"
                              onClick={handleClearAllCategories}
                              className="text-slate-500 hover:text-rose-600 font-semibold cursor-pointer"
                            >
                              Clear
                            </button>
                          </div>
                        </div>

                        {/* Search Bar */}
                        <div className="relative flex items-center border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus-within:bg-white focus-within:border-[#753c8d] transition">
                          <Search className="w-3.5 h-3.5 text-slate-400 mr-2 shrink-0" />
                          <input
                            type="text"
                            placeholder="Search or enter category..."
                            value={modalCategorySearch}
                            onChange={(e) =>
                              setModalCategorySearch(e.target.value)
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                if (modalCategorySearch.trim()) {
                                  handleAddNewCategories(modalCategorySearch.trim());
                                }
                              }
                            }}
                            className="w-full bg-transparent outline-none text-xs text-slate-800 placeholder-slate-400 font-medium"
                          />
                          {modalCategorySearch && (
                            <button
                              type="button"
                              onClick={() => setModalCategorySearch("")}
                              className="text-slate-400 hover:text-slate-600 ml-1 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Inline Add New Category Box */}
                        {isAddingCategory ? (
                          <div className="p-2.5 bg-purple-50/70 border border-purple-200/80 rounded-lg space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-[#753c8d]">
                                Add New Category
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setIsAddingCategory(false);
                                  setNewCategoryName("");
                                }}
                                className="text-slate-400 hover:text-slate-600 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                autoFocus
                                placeholder="e.g. Snacks, Beverages"
                                value={newCategoryName}
                                onChange={(e) => setNewCategoryName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleAddNewCategories(newCategoryName);
                                  }
                                }}
                                className="flex-1 bg-white border border-purple-300 rounded px-2.5 py-1 text-xs text-slate-800 outline-none focus:border-[#753c8d]"
                              />
                              <button
                                type="button"
                                onClick={() => handleAddNewCategories(newCategoryName)}
                                disabled={!newCategoryName.trim()}
                                className="bg-[#753c8d] disabled:opacity-50 hover:bg-[#632d78] text-white font-bold text-xs px-2.5 py-1 rounded transition cursor-pointer"
                              >
                                Add
                              </button>
                            </div>
                            <p className="text-[10px] text-slate-500">
                              Tip: Comma-separate to add multiple categories at once.
                            </p>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between pt-0.5">
                            <button
                              type="button"
                              onClick={() => setIsAddingCategory(true)}
                              className="flex items-center gap-1.5 text-[#753c8d] hover:text-[#632d78] font-bold text-xs py-0.5 cursor-pointer transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5 text-[#753c8d] stroke-[2.5]" />
                              <span>Add New Category</span>
                            </button>
                            {modalCategorySearch.trim() &&
                              !categories.some(
                                (c) =>
                                  c.name.toLowerCase() ===
                                  modalCategorySearch.trim().toLowerCase()
                              ) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAddNewCategories(modalCategorySearch.trim())
                                  }
                                  className="text-[11px] font-bold text-emerald-600 hover:text-emerald-700 cursor-pointer"
                                >
                                  + Add "{modalCategorySearch.trim()}"
                                </button>
                              )}
                          </div>
                        )}

                        {/* Checklist of Categories */}
                        <div className="max-h-48 overflow-y-auto space-y-1 pt-1 border-t border-slate-100">
                          {filteredModalCategories.length === 0 ? (
                            <div className="py-4 text-center text-xs text-slate-400">
                              No categories found
                              {modalCategorySearch.trim() && (
                                <div className="mt-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleAddNewCategories(modalCategorySearch.trim())
                                    }
                                    className="text-[#753c8d] font-bold hover:underline cursor-pointer"
                                  >
                                    Click here to add "{modalCategorySearch.trim()}"
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : (
                            filteredModalCategories.map((c) => {
                              const isChecked = selectedCategories.includes(c.name);
                              return (
                                <div
                                  key={c.id || c.name}
                                  onClick={() => handleToggleCategory(c.name)}
                                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-slate-50 cursor-pointer transition-colors select-none ${isChecked ? "bg-purple-50/50" : ""
                                    }`}
                                >
                                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                                    <div
                                      className={`w-4 h-4 rounded border flex items-center justify-center transition-colors shrink-0 ${isChecked
                                        ? "bg-[#753c8d] border-[#753c8d] text-white"
                                        : "border-slate-300 bg-white hover:border-slate-400"
                                        }`}
                                    >
                                      {isChecked && (
                                        <Check className="w-3 h-3 stroke-[3]" />
                                      )}
                                    </div>
                                    <span
                                      className={`text-xs truncate ${isChecked
                                        ? "text-[#753c8d] font-bold"
                                        : "text-slate-700 font-medium"
                                        }`}
                                    >
                                      {c.name}
                                    </span>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>

                        {/* Dropdown Footer */}
                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                          <span className="text-[11px] text-slate-500 font-medium">
                            {selectedCategories.length} selected
                          </span>
                          <button
                            type="button"
                            onClick={() => setIsCategoryDropdownOpen(false)}
                            className="bg-[#753c8d] hover:bg-[#632d78] text-white font-semibold text-xs px-4 py-1.5 rounded-md shadow-xs cursor-pointer transition"
                          >
                            Done
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="col-span-4 flex items-center gap-2 border border-slate-300 rounded px-2.5 py-1.5 bg-white">
                    <input
                      type="text"
                      placeholder={productForm.itemType === 'Service' ? "Service Code" : "Item Code"}
                      value={productForm.code}
                      onChange={(e) =>
                        setProductForm({ ...productForm, code: e.target.value })
                      }
                      className="flex-1 border-none outline-none text-xs text-slate-800 font-medium px-1"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setProductForm({
                          ...productForm,
                          code: `${Math.floor(10000000000 + Math.random() * 90000000000)}`,
                        })
                      }
                      className="bg-purple-50 hover:bg-purple-100 text-[#753c8d] text-[11px] font-bold px-3 py-1 rounded-full border border-purple-200 transition cursor-pointer"
                    >
                      Assign Code
                    </button>
                  </div>
                </div>

                {/* Tracking Inputs: Batch Tracking & Serial No Tracking */}
                {productForm.itemType !== "Service" && (itemSettings.batchNo !== false || itemSettings.serialNoImei !== false) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 text-xs">
                    {itemSettings.batchNo !== false && (
                      <div className="flex flex-col gap-1">
                        <label className="flex items-center gap-1.5 text-slate-700 font-semibold select-none">
                          <span>{itemSettings.batchLabel || 'Batch Tracking'}</span>
                          <span className="text-slate-400 text-[10px] border border-slate-300 rounded-full w-3.5 h-3.5 flex items-center justify-center font-serif" title="Batch tracking number auto-entered in invoices and bills">i</span>
                        </label>
                        <div className="relative flex items-center border border-slate-300 rounded px-2.5 py-1.5 bg-white focus-within:border-[#753c8d] focus-within:ring-1 focus-within:ring-purple-200 shadow-2xs">
                          <input
                            type="text"
                            placeholder={`Enter ${itemSettings.batchLabel || 'Batch No'} (e.g. BATCH-01)`}
                            value={productForm.batchNo || ""}
                            onChange={(e) =>
                              setProductForm({
                                ...productForm,
                                batchNo: e.target.value,
                                trackingType: e.target.value ? "batch" : productForm.serialNo ? "serial" : "none"
                              })
                            }
                            className="w-full border-none outline-none text-xs text-slate-800 font-medium"
                          />
                          {productForm.batchNo && (
                            <button
                              type="button"
                              onClick={() => setProductForm({ ...productForm, batchNo: "" })}
                              className="text-slate-400 hover:text-slate-600 cursor-pointer p-0.5"
                              title="Clear batch"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {itemSettings.serialNoImei !== false && (
                      <div className="flex flex-col gap-1">
                        <label className="flex items-center gap-1.5 text-slate-700 font-semibold select-none">
                          <span>{itemSettings.serialLabel || 'Serial No. Tracking'}</span>
                          <span className="text-slate-400 text-[10px] border border-slate-300 rounded-full w-3.5 h-3.5 flex items-center justify-center font-serif" title="Serial tracking number auto-entered in invoices and bills">i</span>
                        </label>
                        <div className="relative flex items-center border border-slate-300 rounded px-2.5 py-1.5 bg-white focus-within:border-[#753c8d] focus-within:ring-1 focus-within:ring-purple-200 shadow-2xs">
                          <input
                            type="text"
                            placeholder={`Enter ${itemSettings.serialLabel || 'Serial No'} (e.g. SN-10293)`}
                            value={productForm.serialNo || ""}
                            onChange={(e) =>
                              setProductForm({
                                ...productForm,
                                serialNo: e.target.value,
                                trackingType: e.target.value ? "serial" : productForm.batchNo ? "batch" : "none"
                              })
                            }
                            className="w-full border-none outline-none text-xs text-slate-800 font-medium"
                          />
                          {productForm.serialNo && (
                            <button
                              type="button"
                              onClick={() => setProductForm({ ...productForm, serialNo: "" })}
                              className="text-slate-400 hover:text-slate-600 cursor-pointer p-0.5"
                              title="Clear serial"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 4-Step Stepper Component styled with Brand Theme Purple */}
                <div className="py-4 px-6 bg-purple-50/40 border border-purple-100 rounded-xl my-1 shadow-2xs">
                  <div className="relative flex items-center justify-between max-w-2xl mx-auto">
                    {/* Connecting Solid Purple Line through the center */}
                    <div className="absolute top-[18px] left-6 right-6 -translate-y-1/2 h-[2.5px] bg-[#753c8d] -z-0" />

                    {/* Step Circles */}
                    {itemSections.map((secName, idx) => {
                      const stepNum = idx + 1;
                      const isActive = productForm.activeTab === secName;
                      const isPast = currentStepIdx > idx;

                      return (
                        <button
                          key={secName}
                          type="button"
                          onClick={() => setProductForm((prev) => ({ ...prev, activeTab: secName }))}
                          className="relative z-10 flex flex-col items-center group cursor-pointer outline-none"
                        >
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm text-white transition-all shadow-sm ${isActive
                              ? "bg-[#753c8d] ring-4 ring-purple-200/90 scale-110 shadow-md"
                              : isPast
                                ? "bg-[#753c8d] opacity-95"
                                : "bg-[#753c8d] opacity-75 group-hover:opacity-100"
                              }`}
                          >
                            {stepNum}
                          </div>
                          <span
                            className={`mt-2 text-[11px] font-bold tracking-tight transition-colors ${isActive
                              ? "text-[#753c8d]"
                              : "text-slate-600 group-hover:text-slate-900"
                              }`}
                          >
                            {secName}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 1. PRICING TAB  */}
                {productForm.activeTab === "Pricing" && (
                  <div className="space-y-4">
                    {/* MRP Section */}
                    {itemSettings.mrpPrice !== false && (
                      <div className="bg-slate-50/70 rounded-md border border-slate-200 p-4 space-y-3">
                        <h4 className="font-bold text-slate-800 text-xs">{itemSettings.mrpLabel || 'MRP'}</h4>
                        <div className="flex flex-wrap items-center gap-4">
                          <div className="relative w-44">
                            <input
                              type="number"
                              step="0.01"
                              min={0.01}
                              placeholder={itemSettings.mrpLabel || 'MRP'}
                              value={productForm.mrp}
                              onChange={(e) => handleMrpChange(e.target.value)}
                              className="w-full bg-white border border-slate-300 rounded px-3 py-1.5 text-xs outline-none focus:border-[#753c8d]"
                            />
                            <span className="absolute right-2 top-2 text-slate-400 text-[10px] border border-slate-300 rounded-full w-3.5 h-3.5 flex items-center justify-center font-serif">i</span>
                          </div>

                          <div className="w-52">
                            <input
                              type="number"
                              step="0.01"
                              min={0.01}
                              placeholder={`Disc. On ${itemSettings.mrpLabel || 'MRP'} For Sale (%)`}
                              value={productForm.discMrpSale}
                              onChange={(e) => handleDiscMrpSaleChange(e.target.value)}
                              className="w-full bg-white border border-slate-300 rounded px-3 py-1.5 text-xs outline-none focus:border-[#753c8d]"
                            />
                          </div>

                          <div className="w-56">
                            <input
                              type="number"
                              step="0.01"
                              min={0.01}
                              placeholder={`Disc. On ${itemSettings.mrpLabel || 'MRP'} For Wholesale (%)`}
                              value={productForm.discMrpWholesale}
                              onChange={(e) => setProductForm({ ...productForm, discMrpWholesale: e.target.value })}
                              className="w-full bg-white border border-slate-300 rounded px-3 py-1.5 text-xs outline-none focus:border-[#753c8d]"
                            />
                          </div>

                          {productForm.itemType !== "Service" && (
                            <label className="flex items-center gap-2 cursor-pointer text-slate-700 text-xs select-none">
                              <input
                                type="checkbox"
                                checked={productForm.calculateTaxOnMrp}
                                onChange={(e) => setProductForm({ ...productForm, calculateTaxOnMrp: e.target.checked })}
                                className="rounded border-slate-300 text-[#753c8d] focus:ring-purple-500 accent-[#753c8d]"
                              />
                              <span>Calculate Tax based on {itemSettings.mrpLabel || 'MRP'}</span>
                            </label>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Sale Price Section */}
                    <div className="bg-slate-50/70 rounded-md border border-slate-200 p-4 space-y-3">
                      <h4 className="font-bold text-slate-800 text-xs">Sale Price</h4>
                      <div className="flex items-center gap-4">
                        <div className="flex items-center border border-slate-300 rounded overflow-hidden bg-white w-56">
                          <input
                            type="number"
                            step="0.01"
                            min={0.01}
                            placeholder="Sale Price"
                            value={productForm.salesPrice}
                            onChange={(e) =>
                              setProductForm({
                                ...productForm,
                                salesPrice: e.target.value,
                              })
                            }
                            className="w-full px-3 py-1.5 outline-none text-xs"
                          />
                          <select
                            value={productForm.salesTaxType}
                            onChange={(e) =>
                              setProductForm({
                                ...productForm,
                                salesTaxType: e.target.value,
                              })
                            }
                            className="bg-slate-50 text-slate-600 border-l border-slate-200 px-2 py-1.5 text-[11px] outline-none cursor-pointer"
                          >
                            <option value="Without Tax">Without Tax</option>
                            <option value="With Tax">With Tax</option>
                          </select>
                        </div>

                        <div className="flex items-center border border-slate-300 rounded overflow-hidden bg-white w-64">
                          <input
                            type="number"
                            placeholder="Disc. On Sale Pric..."
                            value={productForm.discountVal}
                            min={0}
                            onChange={(e) =>
                              setProductForm({
                                ...productForm,
                                discountVal: e.target.value,
                              })
                            }
                            className="w-full px-3 py-1.5 outline-none text-xs"
                          />
                          <select
                            value={productForm.discountType}
                            onChange={(e) =>
                              setProductForm({
                                ...productForm,
                                discountType: e.target.value,
                              })
                            }
                            className="bg-slate-50 text-slate-600 border-l border-slate-200 px-2 py-1.5 text-[11px] outline-none cursor-pointer"
                          >
                            <option value="Percentage">Percentage</option>
                            <option value="Amount">Amount</option>
                          </select>
                        </div>
                      </div>

                      {/* Wholesale Price Section */}
                      {itemSettings.wholesalePrice !== false && (
                        <div className="pt-2 border-t border-slate-200/70 space-y-2">
                          <h4 className="font-bold text-slate-800 text-xs">Wholesale Price</h4>
                          <div className="flex items-center gap-4">
                            <div className="flex items-center border border-slate-300 rounded overflow-hidden bg-white w-56">
                              <input
                                type="number"
                                step="0.01"
                                min={0.01}
                                placeholder="Wholesale Price"
                                value={productForm.wholesalePrice}
                                onChange={(e) =>
                                  setProductForm({
                                    ...productForm,
                                    wholesalePrice: e.target.value,
                                  })
                                }
                                className="w-full px-3 py-1.5 outline-none text-xs"
                              />
                              <select
                                value={productForm.wholesaleTaxType}
                                onChange={(e) =>
                                  setProductForm({
                                    ...productForm,
                                    wholesaleTaxType: e.target.value,
                                  })
                                }
                                className="bg-slate-50 text-slate-600 border-l border-slate-200 px-2 py-1.5 text-[11px] outline-none cursor-pointer"
                              >
                                <option value="Without Tax">Without Tax</option>
                                <option value="With Tax">With Tax</option>
                              </select>
                            </div>

                            <div className="relative w-56">
                              <input
                                type="number"
                                placeholder="Minimum Wholesale Qty"
                                value={productForm.minWholesaleQty}
                                onChange={(e) =>
                                  setProductForm({
                                    ...productForm,
                                    minWholesaleQty: e.target.value,
                                  })
                                }
                                className="w-full bg-white border border-slate-300 rounded px-3 py-1.5 text-xs outline-none focus:border-[#753c8d]"
                              />
                              <span className="absolute right-2 top-2 text-slate-400 text-[10px] border border-slate-300 rounded-full w-3.5 h-3.5 flex items-center justify-center font-serif">i</span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Purchase Price & Taxes Section (For Service: Only Taxes) */}
                    {productForm.itemType === "Service" ? (
                      <div className="bg-slate-50/70 rounded-md border border-slate-200 p-4 space-y-3">
                        <h4 className="font-bold text-slate-800 text-xs">
                          Taxes
                        </h4>
                        <div className="relative w-64 pt-1">
                          <select
                            value={productForm.taxRate}
                            onChange={(e) =>
                              setProductForm({
                                ...productForm,
                                taxRate: e.target.value,
                              })
                            }
                            className="w-full border border-slate-300 rounded px-3 py-1.5 text-xs outline-none bg-white text-slate-700 cursor-pointer"
                          >
                            {taxRates.map((rate) => (
                              <option key={rate} value={rate}>
                                {rate}
                              </option>
                            ))}
                          </select>
                          <label className="absolute -top-1.5 left-2 bg-white px-1 text-[10px] text-slate-500 font-semibold">
                            Tax Rate
                          </label>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-4">
                        <div className="bg-slate-50/70 rounded-md border border-slate-200 p-4 space-y-3">
                          <h4 className="font-bold text-slate-800 text-xs">
                            Purchase Price
                          </h4>
                          <div className="flex items-center border border-slate-300 rounded overflow-hidden bg-white w-56">
                            <input
                              type="number"
                              step="0.01"
                              min={0.01}
                              placeholder="Purchase Price"
                              value={productForm.purchasePrice}
                              onChange={(e) =>
                                setProductForm({
                                  ...productForm,
                                  purchasePrice: e.target.value,
                                })
                              }
                              className="w-full px-3 py-1.5 outline-none text-xs"
                            />
                            <select
                              value={productForm.purchaseTaxType}
                              onChange={(e) =>
                                setProductForm({
                                  ...productForm,
                                  purchaseTaxType: e.target.value,
                                })
                              }
                              className="bg-slate-50 text-slate-600 border-l border-slate-200 px-2 py-1.5 text-[11px] outline-none cursor-pointer"
                            >
                              <option value="Without Tax">Without Tax</option>
                              <option value="With Tax">With Tax</option>
                            </select>
                          </div>
                        </div>

                        <div className="bg-slate-50/70 rounded-md border border-slate-200 p-4 space-y-3">
                          <h4 className="font-bold text-slate-800 text-xs">
                            Taxes
                          </h4>
                          <div className="relative w-64 pt-1">
                            <select
                              value={productForm.taxRate}
                              onChange={(e) =>
                                setProductForm({
                                  ...productForm,
                                  taxRate: e.target.value,
                                })
                              }
                              className="w-full border border-slate-300 rounded px-3 py-1.5 text-xs outline-none bg-white text-slate-700 cursor-pointer"
                            >
                              {taxRates.map((rate) => (
                                <option key={rate} value={rate}>
                                  {rate}
                                </option>
                              ))}
                            </select>
                            <label className="absolute -top-1.5 left-2 bg-white px-1 text-[10px] text-slate-500 font-semibold">
                              Tax Rate
                            </label>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 2. STOCK TAB */}
                {productForm.activeTab === "Stock" && (
                  <div className="space-y-4 pt-2 font-sans">
                    {/* Stock per Godown Distribution */}
                    <div className="bg-slate-50 border border-slate-200 rounded p-3 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-700">Stock per Godown</span>
                        <span className="text-[11px] text-slate-500 font-medium">
                          Allocated: <strong className="text-slate-800">{Object.values(productForm.godownStock || {}).reduce((a, b) => a + Number(b || 0), 0)}</strong> / Total: <strong className="text-slate-800">{productForm.qty || 0}</strong>
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-3">
                        {(itemsStorage.getGodowns())?.map((g) => {
                          const val = productForm.godownStock && productForm.godownStock[g.name] !== undefined
                            ? productForm.godownStock[g.name]
                            : "";
                          return (
                            <div key={g.name} className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-600 block truncate">{g.name}</label>
                              <input
                                type="number"
                                min="0"
                                placeholder="0"
                                value={val}
                                onChange={(e) => {
                                  const newGVal = Number(e.target.value) || 0;
                                  const currentGStock = { ...(productForm.godownStock || {}) };
                                  currentGStock[g.name] = newGVal;
                                  const newTotal = Object.values(currentGStock).reduce((a, b) => a + Number(b || 0), 0);
                                  setProductForm({
                                    ...productForm,
                                    godownStock: currentGStock,
                                    qty: newTotal
                                  });
                                }}
                                className="w-full border border-slate-200 rounded px-2.5 py-1.5 text-xs font-semibold bg-white outline-none focus:border-[#753c8d]"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div>

                      {/* At Price */}
                      <div className="relative">
                        <input
                          type="number"
                          step="1"
                          min={1}
                          placeholder="At Price"
                          value={productForm.atPrice || ""}
                          onChange={(e) =>
                            setProductForm({
                              ...productForm,
                              atPrice: e.target.value,
                            })
                          }
                          className="w-full border border-slate-300 rounded px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-[#753c8d] bg-white placeholder-slate-400"
                        />
                      </div>

                      {/* As Of Date */}
                      <div className="relative mt-5 border border-slate-300 rounded px-3 py-1.5 flex items-center justify-between bg-white focus-within:border-[#753c8d]">
                        <label className="absolute -top-2.5 left-2 bg-white px-1 text-[10px] font-bold text-slate-500">
                          As Of Date
                        </label>
                        <input
                          type="date"
                          value={productForm.asOfDate ? (productForm.asOfDate.includes('/') ? productForm.asOfDate.split('/').reverse().join('-') : productForm.asOfDate) : new Date().toISOString().split('T')[0]}
                          onChange={(e) =>
                            setProductForm({
                              ...productForm,
                              asOfDate: e.target.value,
                            })
                          }
                          className="w-full outline-none text-xs font-semibold text-slate-800 bg-transparent"
                        />
                        {/* <Calendar className="w-4 h-4 text-slate-400 shrink-0 pointer-events-none" /> */}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-4">
                      {/* Min Stock To Maintain */}
                      <div className="relative">
                        <input
                          type="number"
                          min="0"
                          placeholder="Min Stock To Maintain"
                          value={productForm.minStock || ""}
                          onChange={(e) =>
                            setProductForm({
                              ...productForm,
                              minStock: e.target.value,
                            })
                          }
                          className="w-full border border-slate-300 rounded px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-[#753c8d] bg-white placeholder-slate-400"
                        />
                      </div>

                      {/* Location */}
                      <div className="relative">
                        <input
                          type="text"
                          placeholder="Location"
                          value={productForm.location || ""}
                          onChange={(e) =>
                            setProductForm({
                              ...productForm,
                              location: e.target.value,
                            })
                          }
                          className="w-full border border-slate-300 rounded px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-[#753c8d] bg-white placeholder-slate-400"
                        />
                      </div>
                    </div>

                    {/* Additional Product Attributes */}
                    <div className="bg-slate-50 border border-slate-200 rounded p-3 space-y-3">
                      <span className="text-xs font-bold text-slate-700 block">Item Tracking Attributes (Auto-filled in Invoices)</span>
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                        <div>
                          <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">Model No.</label>
                          <input
                            type="text"
                            placeholder="Model No"
                            value={productForm.modelNo || ""}
                            onChange={(e) =>
                              setProductForm({
                                ...productForm,
                                modelNo: e.target.value,
                              })
                            }
                            className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#753c8d] bg-white placeholder-slate-400"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">Size</label>
                          <input
                            type="text"
                            placeholder="Size"
                            value={productForm.size || ""}
                            onChange={(e) =>
                              setProductForm({
                                ...productForm,
                                size: e.target.value,
                              })
                            }
                            className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#753c8d] bg-white placeholder-slate-400"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">Count</label>
                          <input
                            type="number"
                            placeholder="0"
                            value={productForm.count || ""}
                            onChange={(e) =>
                              setProductForm({
                                ...productForm,
                                count: e.target.value,
                              })
                            }
                            className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#753c8d] bg-white placeholder-slate-400"
                          />
                        </div>
                        {itemSettings.mfgDate !== false && (
                          <div>
                            <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">{itemSettings.mfgLabel || 'Mfg Date'}</label>
                            <AppMonthPicker
                              value={productForm.mfgDate || ""}
                              placeholder="MM/YYYY"
                              showIcon={true}
                              onChange={(val) =>
                                setProductForm({
                                  ...productForm,
                                  mfgDate: val,
                                })
                              }
                              className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-semibold text-slate-800 outline-none focus:border-[#753c8d] bg-white"
                            />
                          </div>
                        )}
                        {itemSettings.expDate !== false && (
                          <div>
                            <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">{itemSettings.expLabel || 'Exp Date'}</label>
                            <AppMonthPicker
                              value={productForm.expDate || ""}
                              placeholder="MM/YYYY"
                              showIcon={true}
                              onChange={(val) =>
                                setProductForm({
                                  ...productForm,
                                  expDate: val,
                                })
                              }
                              className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-semibold text-slate-800 outline-none focus:border-[#753c8d] bg-white"
                            />
                          </div>
                        )}
                        <div>
                          <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">
                            {itemSettings.itemCustomField_1 || 'Color'}
                          </label>
                          <input
                            type="text"
                            placeholder={itemSettings.itemCustomField_1 || 'Color'}
                            value={productForm.customField1 || ""}
                            onChange={(e) =>
                              setProductForm({
                                ...productForm,
                                customField1: e.target.value,
                              })
                            }
                            className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#753c8d] bg-white placeholder-slate-400"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">
                            {itemSettings.itemCustomField_2 || 'Brand'}
                          </label>
                          <input
                            type="text"
                            placeholder={itemSettings.itemCustomField_2 || 'Brand'}
                            value={productForm.customField2 || ""}
                            onChange={(e) =>
                              setProductForm({
                                ...productForm,
                                customField2: e.target.value,
                              })
                            }
                            className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#753c8d] bg-white placeholder-slate-400"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. ONLINE STORE TAB  */}
                {productForm.activeTab === "Online Store" && (
                  <div className="pt-2 space-y-4 font-sans">
                    <div className="grid grid-cols-12 gap-4">
                      <div className="col-span-3">
                        <div className="relative">
                          <input
                            type="number"
                            step="0.01"
                            min={0.01}
                            placeholder="Online Store Price"
                            value={productForm.onlinePrice || ""}
                            onChange={(e) =>
                              setProductForm({
                                ...productForm,
                                onlinePrice: e.target.value,
                              })
                            }
                            className="w-full border border-slate-300 rounded px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-[#753c8d] bg-white placeholder-slate-400"
                          />
                        </div>
                      </div>

                      <div className="col-span-3">
                        <div className="relative">
                          <input
                            type="text"
                            placeholder="Description"
                            value={productForm.description || ""}
                            onChange={(e) =>
                              setProductForm({
                                ...productForm,
                                description: e.target.value,
                              })
                            }
                            className="w-full border border-slate-300 rounded px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-[#753c8d] bg-white placeholder-slate-400"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 4. MANUFACTURING TAB  */}
                {productForm.activeTab === "Manufacturing" && (
                  <div className="space-y-4 pt-2 font-sans">
                    <div className="text-xs font-bold text-slate-800">
                      Raw Material
                    </div>

                    {/* Raw Material Table */}
                    <div className="border border-slate-200 rounded overflow-x-auto bg-white">
                      <table className="w-full text-xs text-left">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                            <th className="py-2.5 px-3 w-10 text-center border-r border-slate-200">#</th>
                            <th className="py-2.5 px-3 border-r border-slate-200">RAW MATERIAL</th>
                            <th className="py-2.5 px-3 w-28 text-center border-r border-slate-200">QTY</th>
                            <th className="py-2.5 px-3 w-32 text-center border-r border-slate-200">UNIT</th>
                            <th className="py-2.5 px-3 w-44 text-right border-r border-slate-200">PURCHASE PRICE/UNIT (₹)</th>
                            <th className="py-2.5 px-3 w-40 text-right border-r border-slate-200">ESTIMATED COST (₹)</th>
                            <th className="py-2.5 px-2 w-12 text-center">ACTION</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(productForm.rawMaterials || []).map((row, idx) => {
                            const qty = Number(row.qty) || 0;
                            const purchasePrice = Number(row.purchasePrice) || 0;
                            const estCost = qty * purchasePrice;
                            return (
                              <tr key={row.id || idx} className="hover:bg-slate-50/50">
                                <td className="py-2 px-3 text-center text-slate-500 font-semibold border-r border-slate-200">
                                  {idx + 1}
                                </td>
                                <td className="py-1.5 px-2 border-r border-slate-200">
                                  <input
                                    type="text"
                                    placeholder="Select or enter item"
                                    value={row.name || ""}
                                    onChange={(e) => {
                                      const next = [...(productForm.rawMaterials || [])];
                                      next[idx] = { ...next[idx], name: e.target.value };
                                      setProductForm({ ...productForm, rawMaterials: next });
                                    }}
                                    className="w-full px-2 py-1 outline-none text-xs text-slate-800 bg-transparent"
                                  />
                                </td>
                                <td className="py-1.5 px-2 border-r border-slate-200 text-center">
                                  <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    placeholder=""
                                    value={row.qty || ""}
                                    onChange={(e) => {
                                      const next = [...(productForm.rawMaterials || [])];
                                      const newQty = e.target.value;
                                      const p = Number(next[idx].purchasePrice) || 0;
                                      next[idx] = {
                                        ...next[idx],
                                        qty: newQty,
                                        estimatedCost: (Number(newQty) || 0) * p,
                                      };
                                      setProductForm({ ...productForm, rawMaterials: next });
                                    }}
                                    className="w-full text-center px-2 py-1 outline-none text-xs text-slate-800 bg-transparent"
                                  />
                                </td>
                                <td className="py-1.5 px-2 border-r border-slate-200 text-center">
                                  <div className="relative">
                                    <select
                                      value={row.unit || "None"}
                                      onChange={(e) => {
                                        const next = [...(productForm.rawMaterials || [])];
                                        next[idx] = { ...next[idx], unit: e.target.value };
                                        setProductForm({ ...productForm, rawMaterials: next });
                                      }}
                                      className="w-full bg-transparent text-xs text-slate-700 outline-none cursor-pointer appearance-none text-center pr-4"
                                    >
                                      <option value="None">None</option>
                                      {unitList.map((u) => (
                                        <option key={u.fullName} value={u.shortName}>
                                          {u.shortName}
                                        </option>
                                      ))}
                                    </select>
                                    <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1 top-1.5 pointer-events-none" />
                                  </div>
                                </td>
                                <td className="py-1.5 px-2 border-r border-slate-200 text-right">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min={0.01}
                                    value={row.purchasePrice === 0 ? "0" : row.purchasePrice || ""}
                                    onChange={(e) => {
                                      const next = [...(productForm.rawMaterials || [])];
                                      const p = e.target.value;
                                      const q = Number(next[idx].qty) || 0;
                                      next[idx] = {
                                        ...next[idx],
                                        purchasePrice: p,
                                        estimatedCost: q * (Number(p) || 0),
                                      };
                                      setProductForm({ ...productForm, rawMaterials: next });
                                    }}
                                    className="w-full text-right px-2 py-1 outline-none text-xs text-slate-800 bg-transparent"
                                  />
                                </td>

                                <td className="py-2 px-3 text-right text-slate-700 font-semibold border-r border-slate-200">
                                  {estCost.toFixed(2)}
                                </td>
                                <td className="py-1.5 px-2 text-center">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const current = productForm.rawMaterials || [];
                                      const next = current.filter((_, i) => i !== idx);
                                      setProductForm({
                                        ...productForm,
                                        rawMaterials: next.length > 0 ? next : [
                                          { id: Date.now(), name: "", qty: "", unit: "None", purchasePrice: 0, estimatedCost: 0 }
                                        ],
                                      });
                                    }}
                                    className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer inline-flex items-center justify-center"
                                    title="Delete row"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* + Add Row button & Subtotal */}
                    <div className="flex items-center justify-between text-xs pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          const current = productForm.rawMaterials || [];
                          const next = [
                            ...current,
                            {
                              id: Date.now(),
                              name: "",
                              qty: "",
                              unit: "None",
                              purchasePrice: 0,
                              estimatedCost: 0,
                            },
                          ];
                          setProductForm({ ...productForm, rawMaterials: next });
                        }}
                        className="inline-flex items-center gap-1.5 text-[#753c8d] hover:text-[#632d78] font-bold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Add Row</span>
                      </button>

                      <div className="text-slate-700 font-bold text-xs">
                        TOTAL: ₹{" "}
                        {(productForm.rawMaterials || [])
                          .reduce(
                            (acc, r) =>
                              acc + (Number(r.qty) || 0) * (Number(r.purchasePrice) || 0),
                            0
                          )
                          .toFixed(2)}
                      </div>
                    </div>

                    {/* Additional Cost Section or Action */}
                    {!(productForm.showAdditionalCosts ||
                      (productForm.additionalCosts && productForm.additionalCosts.length > 0)) ? (
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setProductForm({
                              ...productForm,
                              showAdditionalCosts: true,
                              additionalCostPaymentType: productForm.additionalCostPaymentType || "Cash",
                              additionalCosts: [
                                { id: Date.now(), name: "", amount: "" },
                                { id: Date.now() + 1, name: "", amount: "" },
                              ],
                            });
                          }}
                          className="inline-flex items-center gap-1.5 text-[#753c8d] hover:text-[#632d78] font-bold text-xs bg-purple-50/70 border border-purple-200 px-3 py-1.5 rounded cursor-pointer transition hover:bg-purple-100/70"
                        >
                          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                          <span>Add Additional Cost</span>
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2 pt-2">
                        <div className="flex items-center justify-between">
                          <div className="text-xs font-bold text-slate-800">
                            Additional Cost
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setProductForm({
                                ...productForm,
                                showAdditionalCosts: false,
                                additionalCosts: [],
                              });
                            }}
                            className="text-slate-400 hover:text-rose-600 text-xs font-semibold cursor-pointer transition"
                            title="Remove Additional Cost Section"
                          >
                            Remove
                          </button>
                        </div>

                        {/* Additional Cost Table */}
                        <div className="border border-slate-200 rounded overflow-x-auto bg-white">
                          <table className="w-full text-xs text-left">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                <th className="py-2.5 px-3 w-10 text-center border-r border-slate-200">#</th>
                                <th className="py-2.5 px-3 border-r border-slate-200">CHARGES</th>
                                <th className="py-2.5 px-3 w-56 text-right border-r border-slate-200">ESTIMATED COST (₹)</th>
                                <th className="py-2.5 px-2 w-12 text-center">ACTION</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {(productForm.additionalCosts || []).map((row, idx) => {
                                return (
                                  <tr key={row.id || idx} className="hover:bg-slate-50/50 group">
                                    <td className="py-2 px-3 text-center text-slate-600 font-medium border-r border-slate-200 w-10">
                                      {idx + 1}
                                    </td>
                                    <td className="py-1 px-2 border-r border-slate-200">
                                      <div className="relative flex items-center">
                                        <select
                                          value={row.name || ""}
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            if (val === "__custom__") {
                                              const customTitle = prompt("Enter additional charge title (e.g. Electricity, Labour):");
                                              if (customTitle && customTitle.trim()) {
                                                const next = [...(productForm.additionalCosts || [])];
                                                next[idx] = { ...next[idx], name: customTitle.trim() };
                                                setProductForm({ ...productForm, additionalCosts: next });
                                              }
                                              return;
                                            }
                                            const next = [...(productForm.additionalCosts || [])];
                                            next[idx] = { ...next[idx], name: val };
                                            setProductForm({ ...productForm, additionalCosts: next });
                                          }}
                                          className="w-full bg-transparent text-xs text-slate-700 outline-none cursor-pointer appearance-none px-2 py-1.5 pr-6 font-medium"
                                        >
                                          <option value="">Select</option>
                                          {row.name && !STANDARD_ADDITIONAL_CHARGES.includes(row.name) && (
                                            <option value={row.name}>{row.name}</option>
                                          )}
                                          {STANDARD_ADDITIONAL_CHARGES.map((ch) => (
                                            <option key={ch} value={ch}>
                                              {ch}
                                            </option>
                                          ))}
                                          <option value="__custom__">+ Add Custom Charge...</option>
                                        </select>
                                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 pointer-events-none" />
                                      </div>
                                    </td>
                                    <td className="py-1 px-2 text-right border-r border-slate-200">
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        placeholder=""
                                        value={row.amount === 0 ? "0" : row.amount || ""}
                                        onChange={(e) => {
                                          const next = [...(productForm.additionalCosts || [])];
                                          next[idx] = { ...next[idx], amount: e.target.value };
                                          setProductForm({ ...productForm, additionalCosts: next });
                                        }}
                                        className="w-full text-right px-2 py-1.5 outline-none text-xs font-semibold text-slate-800 bg-transparent"
                                      />
                                    </td>
                                    <td className="py-1.5 px-2 text-center">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const next = (productForm.additionalCosts || []).filter((_, i) => i !== idx);
                                          setProductForm({
                                            ...productForm,
                                            additionalCosts: next.length > 0 ? next : [{ id: Date.now(), name: "", amount: "" }],
                                          });
                                        }}
                                        className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer inline-flex items-center justify-center"
                                        title="Delete row"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>

                          {/* Table Footer  */}
                          <div className="border-t border-slate-200 bg-white py-2 px-3 flex items-center justify-between text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                const current = productForm.additionalCosts || [];
                                const next = [
                                  ...current,
                                  { id: Date.now(), name: "", amount: "" },
                                ];
                                setProductForm({ ...productForm, additionalCosts: next });
                              }}
                              className="inline-flex items-center gap-1.5 text-[#753c8d] hover:text-[#632d78] font-bold cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                              <span>Add Row</span>
                            </button>

                            <div className="flex items-center gap-3">
                              <span className="text-slate-700 font-semibold text-xs">Payment Type</span>
                              <div className="relative">
                                <select
                                  value={productForm.additionalCostPaymentType || "Cash"}
                                  onChange={(e) =>
                                    setProductForm({
                                      ...productForm,
                                      additionalCostPaymentType: e.target.value,
                                    })
                                  }
                                  className="appearance-none bg-purple-50 hover:bg-purple-100 text-purple-900 font-semibold px-2.5 py-1 pr-6 rounded text-xs cursor-pointer border border-purple-200 outline-none focus:border-[#753c8d]"
                                >
                                  <option value="Cash">Cash</option>
                                  <option value="Bank">Bank</option>
                                  <option value="Cheque">Cheque</option>
                                  <option value="Online">Online</option>
                                  <option value="Credit">Credit</option>
                                </select>
                                <ChevronDown className="w-3 h-3 text-[#753c8d] absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none stroke-[2.5]" />
                              </div>

                              <div className="h-4 w-[1px] bg-slate-300 mx-1" />

                              <div className="text-slate-800 font-bold text-xs">
                                TOTAL: ₹{" "}
                                {(productForm.additionalCosts || [])
                                  .reduce((acc, c) => acc + (Number(c.amount) || 0), 0)
                                  .toFixed(2)}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Total Estimated Cost Banner  */}
                    <div className="flex justify-end pt-2">
                      <div className="bg-[#fef3c7]/60 border border-amber-200/80 rounded px-4 py-2 text-xs font-semibold text-slate-800">
                        Total Estimated Cost (Raw Material + Additional Cost) = ₹{" "}
                        {(
                          (productForm.rawMaterials || []).reduce(
                            (acc, r) =>
                              acc + (Number(r.qty) || 0) * (Number(r.purchasePrice) || 0),
                            0
                          ) +
                          (productForm.additionalCosts || []).reduce(
                            (acc, c) => acc + (Number(c.amount) || 0),
                            0
                          )
                        ).toFixed(2)}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer with Action buttons */}
              <div className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-between bg-slate-50/90 shrink-0">
                {/* Step indicator on the left */}
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#753c8d] text-white text-[10px] font-bold">
                    {currentStepIdx + 1}
                  </span>
                  <span>
                    Step {currentStepIdx + 1} of {itemSections.length}: <span className="text-[#753c8d] font-bold">{itemSections[currentStepIdx]}</span>
                  </span>
                </div>

                {/* Navigation and Save actions on the right */}
                <div className="flex items-center gap-2.5">
                  {!isFirstStep && (
                    <button
                      type="button"
                      onClick={handlePrevStep}
                      className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded bg-white hover:bg-slate-100 transition cursor-pointer text-xs"
                    >
                      ← Back
                    </button>
                  )}
                  {!isLastStep && (
                    <button
                      type="button"
                      onClick={handleNextStep}
                      className="px-4 py-2 border border-purple-200 text-[#753c8d] bg-purple-50 hover:bg-purple-100 font-bold rounded shadow-2xs transition cursor-pointer text-xs flex items-center gap-1.5"
                    >
                      <span>Next: {itemSections[currentStepIdx + 1]}</span>
                      <span>→</span>
                    </button>
                  )}
                  {modalType === "ADD_PRODUCT" && (
                    <button
                      type="button"
                      onClick={(e) => {
                        handleFormSubmit(e);
                        // Reset to empty for new entry
                        setTimeout(() => {
                          setProductForm({
                            itemType: 'Product',
                            name: '',
                            hsn: '',
                            code: `${Math.floor(10000000000 + Math.random() * 90000000000)}`,
                            category: 'General',
                            categories: ['General'],
                            unit: 'NONE',
                            secondaryUnit: 'NONE',
                            image: null,
                            trackingType: 'none',
                            mrp: '',
                            discMrpSale: '',
                            discMrpWholesale: '',
                            calculateTaxOnMrp: false,
                            salesPrice: '',
                            salesTaxType: 'Without Tax',
                            discountVal: '',
                            discountType: 'Percentage',
                            wholesalePrice: '',
                            wholesaleTaxType: 'Without Tax',
                            minWholesaleQty: '',
                            purchasePrice: '',
                            purchaseTaxType: 'Without Tax',
                            taxRate: 'None',
                            qty: 0,
                            atPrice: '',
                            asOfDate: formatDateDisplay(new Date()),
                            minStock: '',
                            location: '',
                            batchNo: '',
                            serialNo: '',
                            modelNo: '',
                            expDate: '',
                            mfgDate: '',
                            size: '',
                            count: '',
                            onlinePrice: '',
                            description: '',
                            rawMaterials: [
                              { id: 1, name: '', qty: '', unit: 'None', purchasePrice: 0, estimatedCost: 0 },
                              { id: 2, name: '', qty: '', unit: 'None', purchasePrice: 0, estimatedCost: 0 },
                            ],
                            additionalCosts: [],
                            additionalCostPaymentType: 'Cash',
                            showAdditionalCosts: false,
                            activeTab: 'Pricing'
                          });
                          // setModalType('ADD_PRODUCT');
                        }, 50);
                      }}
                      className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded bg-white hover:bg-slate-100 transition cursor-pointer text-xs"
                    >
                      Save & New
                    </button>
                  )}
                  <button
                    type="submit"
                    className="px-6 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold rounded shadow-sm transition cursor-pointer text-xs"
                  >
                    Save
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. ADJUST ITEM QUANTITY MODAL */}
      {modalType === "ADJUST_ITEM" && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-sm overflow-hidden border border-slate-200 text-xs font-sans">
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <h3 className="font-bold text-sm text-slate-800">
                Adjust Item Stock ({selectedProduct.name})
              </h3>
              <button
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAdjustItem} className="p-6 space-y-4">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Adjustment Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAdjustType("ADD")}
                    className={`py-2 rounded font-bold border transition ${adjustType === "ADD"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-slate-100 text-slate-700 border-slate-200"
                      }`}
                  >
                    + Add Stock
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjustType("REDUCE")}
                    className={`py-2 rounded font-bold border transition ${adjustType === "REDUCE"
                      ? "bg-rose-600 text-white border-rose-600"
                      : "bg-slate-100 text-slate-700 border-slate-200"
                      }`}
                  >
                    - Reduce Stock
                  </button>
                </div>
              </div>

              {/* Godown Selection for Adjustment */}
              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Target Godown
                </label>
                <div className="relative">
                  <select
                    value={adjustGodown || (selectedGodown !== 'All Godowns' ? selectedGodown : 'Main Godown')}
                    onChange={(e) => setAdjustGodown(e.target.value)}
                    className="w-full border border-slate-300 rounded px-3 py-2 outline-none focus:border-[#753c8d] font-semibold text-slate-800 bg-white cursor-pointer appearance-none pr-8"
                  >
                    {(itemsStorage.getGodowns() || []).map((g) => {
                      const gQty = itemsStorage.getProductStock(selectedProduct, g.name);
                      return (
                        <option key={g.id || g.name} value={g.name}>
                          {g.name} (Current Stock: {gQty})
                        </option>
                      );
                    })}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Quantity
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={adjustQty}
                  onChange={(e) => setAdjustQty(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2 outline-none focus:border-[#753c8d]"
                  placeholder="Enter quantity..."
                />
              </div>

              <div className="pt-4 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-semibold rounded cursor-pointer"
                >
                  Save Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. ADD SERVICE MODAL */}
      {modalType === "ADD_SERVICE" && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md overflow-hidden border border-slate-200 text-xs font-sans">
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <h3 className="font-bold text-sm text-slate-800">
                Add New Service
              </h3>
              <button
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveService} className="p-6 space-y-4">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Service Name *
                </label>
                <input
                  type="text"
                  required
                  value={serviceForm.name}
                  onChange={(e) =>
                    setServiceForm({ ...serviceForm, name: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded px-3 py-2 outline-none focus:border-[#753c8d]"
                  placeholder="e.g. Electrical Fitting"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">
                    Service Code
                  </label>
                  <input
                    type="text"
                    value={serviceForm.code}
                    onChange={(e) =>
                      setServiceForm({ ...serviceForm, code: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded px-3 py-2 outline-none focus:border-[#753c8d]"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">
                    SAC Code
                  </label>
                  <input
                    type="text"
                    value={serviceForm.sac}
                    onChange={(e) =>
                      setServiceForm({ ...serviceForm, sac: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded px-3 py-2 outline-none focus:border-[#753c8d]"
                    placeholder="998719"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Service Charge (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0.01}
                  required
                  value={serviceForm.price}
                  onChange={(e) =>
                    setServiceForm({ ...serviceForm, price: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded px-3 py-2 outline-none focus:border-[#753c8d]"
                  placeholder="0.00"
                />
              </div>

              <div className="pt-4 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-semibold rounded cursor-pointer"
                >
                  Save Service
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. ADD / EDIT CATEGORY MODAL */}
      {(modalType === "ADD_CATEGORY" || modalType === "EDIT_CATEGORY") && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-sm overflow-hidden border border-slate-200 text-xs font-sans">
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <h3 className="font-bold text-sm text-slate-800">
                {modalType === "EDIT_CATEGORY"
                  ? "Edit Category"
                  : "Add New Category"}
              </h3>
              <button
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCategory} className="p-6 space-y-4">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Category Name *
                </label>
                <input
                  type="text"
                  required
                  value={categoryForm.name}
                  onChange={(e) =>
                    setCategoryForm({ ...categoryForm, name: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded px-3 py-2 outline-none focus:border-[#753c8d]"
                  placeholder="e.g. Hardware"
                />
              </div>
              <div className="pt-4 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-semibold rounded cursor-pointer"
                >
                  Save Category
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. ADD / EDIT UNIT MODAL */}
      {(modalType === "ADD_UNIT" || modalType === "EDIT_UNIT") && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-sm overflow-hidden border border-slate-200 text-xs font-sans">
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <h3 className="font-bold text-sm text-slate-800">
                {modalType === "EDIT_UNIT" ? "Edit Unit" : "Add Unit"}
              </h3>
              <button
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveUnit} className="p-6 space-y-4">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={unitForm.fullName}
                  onChange={(e) =>
                    setUnitForm({ ...unitForm, fullName: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded px-3 py-2 outline-none focus:border-[#753c8d] uppercase"
                  placeholder="e.g. METERS"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Short Name *
                </label>
                <input
                  type="text"
                  required
                  value={unitForm.shortName}
                  onChange={(e) =>
                    setUnitForm({ ...unitForm, shortName: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded px-3 py-2 outline-none focus:border-[#753c8d]"
                  placeholder="e.g. Mtr"
                />
              </div>
              <div className="pt-4 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-semibold rounded cursor-pointer"
                >
                  {modalType === "EDIT_UNIT" ? "Update Unit" : "Save Unit"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. ADD / EDIT CONVERSION MODAL */}
      {(modalType === "ADD_CONVERSION" || modalType === "EDIT_CONVERSION") && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md overflow-hidden border border-slate-200 text-xs font-sans">
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <h3 className="font-bold text-sm text-slate-800">
                {modalType === "EDIT_CONVERSION" ? "Edit Unit Conversion" : "Add Unit Conversion"} ({selectedUnit})
              </h3>
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveConversion} className="p-6 space-y-4">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Base Unit Value
                </label>
                <input
                  type="text"
                  value={conversionForm.base || ""}
                  onChange={(e) =>
                    setConversionForm({
                      ...conversionForm,
                      base: e.target.value,
                    })
                  }
                  className="w-full border border-slate-300 rounded px-3 py-2 outline-none focus:border-[#753c8d]"
                  placeholder={`1 ${selectedUnit || "UNIT"}`}
                />
              </div>

              {Array.isArray(unitList) && unitList.length > 0 && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">
                      Conversion Rate
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.0001"
                      value={conversionForm.rate ?? ""}
                      onChange={(e) => {
                        const rateVal = e.target.value;
                        const tName = conversionForm.targetUnitName || "";
                        setConversionForm({
                          ...conversionForm,
                          rate: rateVal,
                          equals: tName && rateVal ? `${rateVal} ${tName}` : conversionForm.equals,
                        });
                      }}
                      className="w-full border border-slate-300 rounded px-3 py-2 outline-none focus:border-[#753c8d]"
                      placeholder="e.g. 50"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">
                      Secondary Unit
                    </label>
                    <select
                      value={conversionForm.targetUnitName || ""}
                      onChange={(e) => {
                        const tName = e.target.value;
                        const rateVal = conversionForm.rate || "1";
                        setConversionForm({
                          ...conversionForm,
                          targetUnitName: tName,
                          equals: tName ? `${rateVal} ${tName}` : conversionForm.equals,
                        });
                      }}
                      className="w-full border border-slate-300 rounded px-3 py-2 outline-none focus:border-[#753c8d] bg-white"
                    >
                      <option value="">-- Custom / Select --</option>
                      {unitList
                        .filter((u) => {
                          const uName = (u.fullName || u.name || "").trim().toUpperCase();
                          return uName && uName !== String(selectedUnit || "").trim().toUpperCase();
                        })
                        .map((u) => {
                          const uName = u.fullName || u.name;
                          const uShort = u.shortName || u.symbol;
                          return (
                            <option key={u.id || uName} value={uName}>
                              {uName} {uShort ? `(${uShort})` : ""}
                            </option>
                          );
                        })}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Equals To *
                </label>
                <input
                  type="text"
                  required
                  value={conversionForm.equals || ""}
                  onChange={(e) =>
                    setConversionForm({
                      ...conversionForm,
                      equals: e.target.value,
                    })
                  }
                  className="w-full border border-slate-300 rounded px-3 py-2 outline-none focus:border-[#753c8d]"
                  placeholder="e.g. 50 Kilograms"
                />
              </div>

              {(conversionForm.base || selectedUnit) && conversionForm.equals && (
                <div className="px-3 py-2 rounded-lg bg-[#f7effa] border border-[#e6d2ef] text-[#753c8d] font-bold text-xs">
                  Preview: {conversionForm.base || `1 ${selectedUnit}`} = {conversionForm.equals}
                </div>
              )}

              <div className="pt-4 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-semibold rounded cursor-pointer"
                >
                  {modalType === "EDIT_CONVERSION" ? "Update Conversion" : "Save Conversion"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
