import {
  CreditCard,
  Receipt,
  Search,
  ShieldCheck,
  TrendingUp
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import { TableSortIcon, useTableSort } from '../../../hooks/useTableSort';
import { useAssignedFirms } from '../../../hooks/useAssignedFirms';
import api from '../../../services/api';
import { getLiveDatePresets, isDateInRange, parseDate } from '../../../utils/dateUtils';
import { fetchAllPages } from '../../../utils/paginationUtils';
import partiesStorage, { mapBackendPartyToFrontend } from '../../../utils/partiesStorage';
import { documentTax } from '../../../utils/documentTax';
import salesStorage, { mapBackendTransactionToFrontend } from '../../../utils/salesStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import { printPageReport } from '../../../features/reports/actions/pageReport';

// Helper to check if a date falls into the given Financial Year (April 1 to March 31)
function isDateInFinancialYear(dateVal, fyString) {
  if (!dateVal) return false;
  const d = parseDate(dateVal);
  if (!d) return true;

  let startYear = parseInt(String(fyString).split('-')[0], 10);
  if (isNaN(startYear)) return true;

  const fyStart = new Date(startYear, 3, 1, 0, 0, 0, 0); // April 1
  const fyEnd = new Date(startYear + 1, 2, 31, 23, 59, 59, 999); // March 31

  return d >= fyStart && d <= fyEnd;
}

export default function Gstr9ReportView() {
  const fyOptions = useMemo(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();
    const startYear = curMonth >= 3 ? curYear : curYear - 1;
    const options = [];
    for (let i = 0; i < 4; i++) {
      const sy = startYear - i;
      const ey = sy + 1;
      const shortEy = String(ey).slice(-2);
      options.push({
        value: `${sy}-${shortEy}`,
        label: `FY ${sy} - ${ey}`
      });
    }
    return options;
  }, []);

  const [financialYear, setFinancialYear] = useState(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();
    const startYear = curMonth >= 3 ? curYear : curYear - 1;
    return `${startYear}-${String(startYear + 1).slice(-2)}`;
  });
  const [period, setPeriod] = useState('This Year');
  const [fromDate, setFromDate] = useState(() => {
    const startYear = parseInt(financialYear.split('-')[0], 10) || new Date().getFullYear();
    return `01/04/${startYear}`;
  });
  const [toDate, setToDate] = useState(() => {
    const startYear = parseInt(financialYear.split('-')[0], 10) || new Date().getFullYear();
    return `31/03/${startYear + 1}`;
  });
  const { firmFilterOptionsUpper } = useAssignedFirms();
  const firmOptions = firmFilterOptionsUpper;

  const handlePeriodSelect = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets ? getLiveDatePresets() : {};
    const p = presets[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
      if (p.startDisplay && p.startDisplay.includes('/')) {
        const yr = parseInt(p.startDisplay.split('/')[2], 10);
        if (!isNaN(yr)) {
          setFinancialYear(`${yr}-${String(yr + 1).slice(-2)}`);
        }
      }
    }
  };

  const handleFromDateChange = (val) => {
    setFromDate(val);
    if (val && val.includes('/')) {
      const yr = parseInt(val.split('/')[2], 10);
      if (!isNaN(yr)) {
        setFinancialYear(`${yr}-${String(yr + 1).slice(-2)}`);
      }
    }
  };

  const handleToDateChange = (val) => {
    setToDate(val);
  };
  const [selectedFirm, setSelectedFirm] = useState('ALL FIRMS');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('outward'); // 'outward' | 'itc' | 'tax-paid'
  const [toastMessage, setToastMessage] = useState('');

  // Database & live sync states
  const [dbInvoices, setDbInvoices] = useState([]);
  const [dbBills, setDbBills] = useState([]);
  const [dbParties, setDbParties] = useState([]);
  const [storageTick, setStorageTick] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Sync with live changes in salesStorage & partiesStorage
  useEffect(() => {
    const handleUpdate = () => setStorageTick((t) => t + 1);
    window.addEventListener(salesStorage.EVENT_NAME, handleUpdate);
    window.addEventListener(partiesStorage.EVENT_NAME, handleUpdate);
    return () => {
      window.removeEventListener(salesStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener(partiesStorage.EVENT_NAME, handleUpdate);
    };
  }, []);

  // Fetch real database records from backend API
  useEffect(() => {
    let active = true;
    const fetchBackendData = async () => {
      try {
        setIsLoading(true);
        const [invRes, billsRes, partiesRes] = await Promise.allSettled([
          api.sales ? fetchAllPages((q) => api.sales.listInvoices(q), { includeLines: true }) : Promise.resolve([]),
          api.purchases ? fetchAllPages((q) => api.purchases.listBills(q), { includeLines: true }) : Promise.resolve([]),
          api.parties ? fetchAllPages((q) => api.parties.list(q)) : Promise.resolve([]),
        ]);

        if (active) {
          if (invRes.status === 'fulfilled' && Array.isArray(invRes.value)) {
            setDbInvoices(invRes.value.map(mapBackendTransactionToFrontend).filter(Boolean));
          }
          if (billsRes.status === 'fulfilled' && Array.isArray(billsRes.value)) {
            setDbBills(billsRes.value.map(mapBackendTransactionToFrontend).filter(Boolean));
          }
          if (partiesRes.status === 'fulfilled' && Array.isArray(partiesRes.value)) {
            setDbParties(partiesRes.value.map(mapBackendPartyToFrontend).filter(Boolean));
          }
        }
      } catch (err) {
        console.warn('Failed to load backend GSTR-9 data, fallback to storage:', err);
      } finally {
        if (active) setIsLoading(false);
      }
    };

    fetchBackendData();
    return () => {
      active = false;
    };
  }, [storageTick]);

  // Combine DB & Local Storage Invoices and Bills
  const allInvoices = useMemo(() => {
    const map = new Map();
    const localInvoices = salesStorage.getSaleInvoices ? salesStorage.getSaleInvoices() : [];
    (localInvoices || []).forEach((inv) => {
      if (inv) map.set(inv.id || inv.invoiceNo || `inv-${Math.random()}`, inv);
    });
    (dbInvoices || []).forEach((inv) => {
      if (inv) {
        const key = inv.id || inv.invoiceNo || `db-inv-${Math.random()}`;
        map.set(key, { ...map.get(key), ...inv });
      }
    });
    return Array.from(map.values());
  }, [dbInvoices, storageTick]);

  const allPurchases = useMemo(() => {
    const map = new Map();
    const localBills = salesStorage.getPurchaseBills ? salesStorage.getPurchaseBills() : [];
    (localBills || []).forEach((b) => {
      if (b) map.set(b.id || b.billNo || `bill-${Math.random()}`, b);
    });
    (dbBills || []).forEach((b) => {
      if (b) {
        const key = b.id || b.billNo || `db-bill-${Math.random()}`;
        map.set(key, { ...map.get(key), ...b });
      }
    });
    return Array.from(map.values());
  }, [dbBills, storageTick]);

  // Parties lookup
  const partiesMap = useMemo(() => {
    const map = {};
    const localParties = partiesStorage.getParties ? partiesStorage.getParties() : [];
    [...localParties, ...(dbParties || [])].forEach((p) => {
      if (p && p.name) {
        map[p.name.trim().toLowerCase()] = p;
      }
    });
    return map;
  }, [dbParties, storageTick]);

  const { colWidths, handleResizeStart } = useTableResize(
    {
      nature: 340,
      taxableValue: 160,
      cgst: 130,
      sgst: 130,
      igst: 130,
      cess: 110,
      totalTax: 150,
    },
    'gstr9_table_widths'
  );

  // Invoices & Purchases filtered for the selected Financial Year and date range
  const fyInvoices = useMemo(() => {
    return allInvoices.filter((inv) => {
      if (fromDate && toDate && !isDateInRange(inv.date || inv.invoiceDate || inv.createdAt, fromDate, toDate)) return false;
      return isDateInFinancialYear(inv.date, financialYear);
    });
  }, [allInvoices, financialYear, fromDate, toDate]);

  const fyPurchases = useMemo(() => {
    return allPurchases.filter((b) => {
      if (fromDate && toDate && !isDateInRange(b.date || b.billDate || b.createdAt, fromDate, toDate)) return false;
      return isDateInFinancialYear(b.date, financialYear);
    });
  }, [allPurchases, financialYear, fromDate, toDate]);

  // Dynamic Table 4: Outward Supplies where tax is payable
  const outwardSuppliesData = useMemo(() => {
    let b2cTaxable = 0, b2cCgst = 0, b2cSgst = 0, b2cIgst = 0, b2cCess = 0;
    let b2bTaxable = 0, b2bCgst = 0, b2bSgst = 0, b2bIgst = 0, b2bCess = 0;
    let exportTaxable = 0, exportIgst = 0;
    let sezTaxable = 0, sezIgst = 0;
    let deemedTaxable = 0, deemedIgst = 0;
    let advancesTaxable = 0, advancesCgst = 0, advancesSgst = 0, advancesIgst = 0;
    let rcmTaxable = 0, rcmCgst = 0, rcmSgst = 0, rcmIgst = 0, rcmCess = 0;

    fyInvoices.forEach((inv) => {
      const partyName = inv.party || inv.partyName || '';
      const partyObj = partiesMap[partyName.trim().toLowerCase()] || {};
      const gstin = inv.gstin || partyObj.gstin || partyObj.gstNumber || '';
      const isRegistered = Boolean(gstin && gstin.trim().length >= 10);
      const isExport = Boolean(inv.invoiceType?.toLowerCase().includes('export') || inv.isExport);
      const isSez = Boolean(inv.isSez || inv.invoiceType?.toLowerCase().includes('sez'));
      const isDeemed = Boolean(inv.isDeemedExport);
      const isAdvance = Boolean(inv.isAdvance);

      const { taxable: invTaxable, igst: invIgst, cgst: invCgst, sgst: invSgst, cess: invCess } = documentTax(inv);

      if (isExport) {
        exportTaxable += invTaxable;
        exportIgst += (invIgst || invCgst + invSgst);
      } else if (isSez) {
        sezTaxable += invTaxable;
        sezIgst += (invIgst || invCgst + invSgst);
      } else if (isDeemed) {
        deemedTaxable += invTaxable;
        deemedIgst += (invIgst || invCgst + invSgst);
      } else if (isAdvance) {
        advancesTaxable += invTaxable;
        advancesCgst += invCgst;
        advancesSgst += invSgst;
        advancesIgst += invIgst;
      } else if (isRegistered) {
        b2bTaxable += invTaxable;
        b2bCgst += invCgst;
        b2bSgst += invSgst;
        b2bIgst += invIgst;
        b2bCess += invCess;
      } else {
        b2cTaxable += invTaxable;
        b2cCgst += invCgst;
        b2cSgst += invSgst;
        b2cIgst += invIgst;
        b2cCess += invCess;
      }
    });

    // Inward RCM from purchases
    fyPurchases.forEach((b) => {
      if (b.isRcm || b.reverseCharge) {
        const t = documentTax(b);
        rcmTaxable += t.taxable;
        rcmIgst += t.igst;
        rcmCgst += t.cgst;
        rcmSgst += t.sgst;
        rcmCess += t.cess;
      }
    });

    return [
      {
        id: '4A',
        code: '4A',
        nature: 'Supplies made to un-registered persons (B2C)',
        taxableValue: b2cTaxable,
        cgst: b2cCgst,
        sgst: b2cSgst,
        igst: b2cIgst,
        cess: b2cCess,
        totalTax: b2cCgst + b2cSgst + b2cIgst + b2cCess,
      },
      {
        id: '4B',
        code: '4B',
        nature: 'Supplies made to registered persons (B2B)',
        taxableValue: b2bTaxable,
        cgst: b2bCgst,
        sgst: b2bSgst,
        igst: b2bIgst,
        cess: b2bCess,
        totalTax: b2bCgst + b2bSgst + b2bIgst + b2bCess,
      },
      {
        id: '4C',
        code: '4C',
        nature: 'Zero rated supply (Export) on payment of tax',
        taxableValue: exportTaxable,
        cgst: 0,
        sgst: 0,
        igst: exportIgst,
        cess: 0,
        totalTax: exportIgst,
      },
      {
        id: '4D',
        code: '4D',
        nature: 'Supply to SEZ on payment of tax',
        taxableValue: sezTaxable,
        cgst: 0,
        sgst: 0,
        igst: sezIgst,
        cess: 0,
        totalTax: sezIgst,
      },
      {
        id: '4E',
        code: '4E',
        nature: 'Deemed Exports',
        taxableValue: deemedTaxable,
        cgst: 0,
        sgst: 0,
        igst: deemedIgst,
        cess: 0,
        totalTax: deemedIgst,
      },
      {
        id: '4F',
        code: '4F',
        nature: 'Advances on which tax has been paid but invoice not issued',
        taxableValue: advancesTaxable,
        cgst: advancesCgst,
        sgst: advancesSgst,
        igst: advancesIgst,
        cess: 0,
        totalTax: advancesCgst + advancesSgst + advancesIgst,
      },
      {
        id: '4G',
        code: '4G',
        nature: 'Inward supplies on which tax is to be paid on reverse charge',
        taxableValue: rcmTaxable,
        cgst: rcmCgst,
        sgst: rcmSgst,
        igst: rcmIgst,
        cess: rcmCess,
        totalTax: rcmCgst + rcmSgst + rcmIgst + rcmCess,
      },
    ];
  }, [fyInvoices, fyPurchases, partiesMap]);

  // Dynamic Table 6: Input Tax Credit Details
  const itcSuppliesData = useMemo(() => {
    let regularTaxable = 0, regularCgst = 0, regularSgst = 0, regularIgst = 0, regularCess = 0;
    let rcmUnregTaxable = 0, rcmUnregCgst = 0, rcmUnregSgst = 0, rcmUnregIgst = 0;
    let rcmRegTaxable = 0, rcmRegCgst = 0, rcmRegSgst = 0, rcmRegIgst = 0;
    let importGoodsTaxable = 0, importGoodsIgst = 0;
    let importServicesTaxable = 0, importServicesIgst = 0;
    let isdIgst = 0, isdCgst = 0, isdSgst = 0;

    fyPurchases.forEach((b) => {
      const partyName = b.partyName || b.party || '';
      const partyObj = partiesMap[partyName.trim().toLowerCase()] || {};
      const gstin = b.gstin || partyObj.gstin || partyObj.gstNumber || '';
      const isRegistered = Boolean(gstin && gstin.trim().length >= 10);
      const isRcm = Boolean(b.isRcm || b.reverseCharge);
      const isImport = Boolean(b.isImport || b.billType?.toLowerCase().includes('import'));

      const { taxable: bTaxable, tax: bTax, igst: bIgst, cgst: bCgst, sgst: bSgst, cess: bCess } = documentTax(b);

      if (isImport) {
        importGoodsTaxable += bTaxable;
        importGoodsIgst += (bIgst || bTax);
      } else if (isRcm) {
        if (isRegistered) {
          rcmRegTaxable += bTaxable;
          rcmRegCgst += bCgst;
          rcmRegSgst += bSgst;
          rcmRegIgst += bIgst;
        } else {
          rcmUnregTaxable += bTaxable;
          rcmUnregCgst += bCgst;
          rcmUnregSgst += bSgst;
          rcmUnregIgst += bIgst;
        }
      } else {
        regularTaxable += bTaxable;
        regularCgst += bCgst;
        regularSgst += bSgst;
        regularIgst += bIgst;
        regularCess += bCess;
      }
    });

    const totalAvailedCgst = regularCgst + rcmUnregCgst + rcmRegCgst;
    const totalAvailedSgst = regularSgst + rcmUnregSgst + rcmRegSgst;
    const totalAvailedIgst = regularIgst + rcmUnregIgst + rcmRegIgst + importGoodsIgst + importServicesIgst;
    const totalAvailedCess = regularCess;

    return [
      {
        id: '6A',
        code: '6A',
        nature: 'Total amount of input tax credit availed through FORM GSTR-3B',
        taxableValue: 0,
        cgst: totalAvailedCgst,
        sgst: totalAvailedSgst,
        igst: totalAvailedIgst,
        cess: totalAvailedCess,
        totalTax: totalAvailedCgst + totalAvailedSgst + totalAvailedIgst + totalAvailedCess,
      },
      {
        id: '6B',
        code: '6B',
        nature: 'Inward supplies (other than imports and inward supplies liable to RCM)',
        taxableValue: regularTaxable,
        cgst: regularCgst,
        sgst: regularSgst,
        igst: regularIgst,
        cess: regularCess,
        totalTax: regularCgst + regularSgst + regularIgst + regularCess,
      },
      {
        id: '6C',
        code: '6C',
        nature: 'Inward supplies received from unregistered persons liable to RCM',
        taxableValue: rcmUnregTaxable,
        cgst: rcmUnregCgst,
        sgst: rcmUnregSgst,
        igst: rcmUnregIgst,
        cess: 0,
        totalTax: rcmUnregCgst + rcmUnregSgst + rcmUnregIgst,
      },
      {
        id: '6D',
        code: '6D',
        nature: 'Inward supplies received from registered persons liable to RCM',
        taxableValue: rcmRegTaxable,
        cgst: rcmRegCgst,
        sgst: rcmRegSgst,
        igst: rcmRegIgst,
        cess: 0,
        totalTax: rcmRegCgst + rcmRegSgst + rcmRegIgst,
      },
      {
        id: '6E',
        code: '6E',
        nature: 'Import of goods (including supplies from SEZ)',
        taxableValue: importGoodsTaxable,
        cgst: 0,
        sgst: 0,
        igst: importGoodsIgst,
        cess: 0,
        totalTax: importGoodsIgst,
      },
      {
        id: '6F',
        code: '6F',
        nature: 'Import of services (excluding inward supplies from SEZ)',
        taxableValue: importServicesTaxable,
        cgst: 0,
        sgst: 0,
        igst: importServicesIgst,
        cess: 0,
        totalTax: importServicesIgst,
      },
      {
        id: '6G',
        code: '6G',
        nature: 'Input Tax Credit received from ISD',
        taxableValue: 0,
        cgst: isdCgst,
        sgst: isdSgst,
        igst: isdIgst,
        cess: 0,
        totalTax: isdCgst + isdSgst + isdIgst,
      },
    ];
  }, [fyPurchases, partiesMap]);

  // Dynamic Table 9: Tax Paid Details
  const taxPaidData = useMemo(() => {
    // Total Output Tax Liability
    const totalOutwardIgst = outwardSuppliesData.reduce((acc, r) => acc + (r.igst || 0), 0);
    const totalOutwardCgst = outwardSuppliesData.reduce((acc, r) => acc + (r.cgst || 0), 0);
    const totalOutwardSgst = outwardSuppliesData.reduce((acc, r) => acc + (r.sgst || 0), 0);
    const totalOutwardCess = outwardSuppliesData.reduce((acc, r) => acc + (r.cess || 0), 0);

    // Available ITC (from 6A)
    const itc6A = itcSuppliesData.find((r) => r.id === '6A') || { igst: 0, cgst: 0, sgst: 0, cess: 0 };
    const itcIgst = itc6A.igst || 0;
    const itcCgst = itc6A.cgst || 0;
    const itcSgst = itc6A.sgst || 0;

    const igstThroughItc = Math.min(totalOutwardIgst, itcIgst);
    const igstInCash = Math.max(0, totalOutwardIgst - igstThroughItc);

    const cgstThroughItc = Math.min(totalOutwardCgst, itcCgst);
    const cgstInCash = Math.max(0, totalOutwardCgst - cgstThroughItc);

    const sgstThroughItc = Math.min(totalOutwardSgst, itcSgst);
    const sgstInCash = Math.max(0, totalOutwardSgst - sgstThroughItc);

    const cessInCash = totalOutwardCess;

    return [
      {
        id: '9A',
        code: 'Integrated Tax',
        nature: 'Integrated Tax (IGST)',
        taxableValue: totalOutwardIgst,
        cgst: 0,
        sgst: 0,
        igst: igstThroughItc,
        cess: 0,
        totalTax: igstInCash, // Paid in cash
      },
      {
        id: '9B',
        code: 'Central Tax',
        nature: 'Central Tax (CGST)',
        taxableValue: totalOutwardCgst,
        cgst: cgstThroughItc, // Paid through ITC
        sgst: 0,
        igst: 0,
        cess: 0,
        totalTax: cgstInCash, // Paid in cash
      },
      {
        id: '9C',
        code: 'State Tax',
        nature: 'State / UT Tax (SGST)',
        taxableValue: totalOutwardSgst,
        cgst: 0,
        sgst: sgstThroughItc, // Paid through ITC
        igst: 0,
        cess: 0,
        totalTax: sgstInCash, // Paid in cash
      },
      {
        id: '9D',
        code: 'Cess',
        nature: 'GST Compensation Cess',
        taxableValue: totalOutwardCess,
        cgst: 0,
        sgst: 0,
        igst: 0,
        cess: 0,
        totalTax: cessInCash, // Paid in cash
      },
    ];
  }, [outwardSuppliesData, itcSuppliesData]);

  // Overall FY aggregates for KPI cards
  const kpiStats = useMemo(() => {
    const annualTurnover = outwardSuppliesData.reduce((acc, r) => acc + (r.taxableValue || 0), 0);
    const totalOutputTax = outwardSuppliesData.reduce((acc, r) => acc + (r.totalTax || 0), 0);
    const itc6A = itcSuppliesData.find((r) => r.id === '6A');
    const totalEligibleItc = itc6A ? itc6A.totalTax : 0;
    const netTaxPaidCash = taxPaidData.reduce((acc, r) => acc + (r.totalTax || 0), 0);

    return {
      annualTurnover,
      totalOutputTax,
      totalEligibleItc,
      netTaxPaidCash,
    };
  }, [outwardSuppliesData, itcSuppliesData, taxPaidData]);

  const currentDataset = useMemo(() => {
    if (activeTab === 'itc') return itcSuppliesData;
    if (activeTab === 'tax-paid') return taxPaidData;
    return outwardSuppliesData;
  }, [activeTab, outwardSuppliesData, itcSuppliesData, taxPaidData]);

  const filteredData = useMemo(() => {
    if (!searchQuery.trim()) return currentDataset;
    const q = searchQuery.toLowerCase();
    return currentDataset.filter(
      (item) => item.nature.toLowerCase().includes(q) || item.code.toLowerCase().includes(q)
    );
  }, [currentDataset, searchQuery]);

  const { sortConfig, handleSort, sortItems } = useTableSort();
  const sortedData = sortItems(filteredData);

  // Totals
  const totals = useMemo(() => {
    return filteredData.reduce(
      (acc, r) => ({
        taxableValue: acc.taxableValue + (r.taxableValue || 0),
        cgst: acc.cgst + (r.cgst || 0),
        sgst: acc.sgst + (r.sgst || 0),
        igst: acc.igst + (r.igst || 0),
        cess: acc.cess + (r.cess || 0),
        totalTax: acc.totalTax + (r.totalTax || 0),
      }),
      { taxableValue: 0, cgst: 0, sgst: 0, igst: 0, cess: 0, totalTax: 0 }
    );
  }, [filteredData]);

  const fmt = (val) => {
    if (val === null || val === undefined || isNaN(val)) return '₹0.00';
    return `₹ ${Number(val).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  // Export to CSV
  const handleExportCSV = () => {
    const rows = [
      ['FORM GSTR-9 - ANNUAL GST RETURN REPORT'],
      [`Financial Year: FY ${financialYear} | Firm: ${selectedFirm} | Section: ${activeTab.toUpperCase()}`],
      [],
      ['Code', 'Nature of Supplies', 'Taxable Value (INR)', 'CGST (INR)', 'SGST (INR)', 'IGST (INR)', 'Cess (INR)', 'Total Tax / Cash (INR)'],
      ...sortedData.map((r) => [
        r.code,
        r.nature,
        r.taxableValue,
        r.cgst,
        r.sgst,
        r.igst,
        r.cess,
        r.totalTax,
      ]),
      [],
      ['TOTAL', '', totals.taxableValue, totals.cgst, totals.sgst, totals.igst, totals.cess, totals.totalTax],
    ];

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      rows
        .map((e) =>
          e
            .map((cell) => {
              const str = String(cell ?? '');
              return str.includes(',') || str.includes('"') ? `"${str.replace(/"/g, '""')}"` : str;
            })
            .join(',')
        )
        .join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `GSTR9_Annual_Return_FY_${financialYear}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported GSTR-9 Annual Report to Excel!');
  };

  const handlePrint = () => {
    showToast('Preparing GSTR-9 Annual Report for print...');
    printPageReport();
  };

  return (
    <div className="flex-1 bg-slate-50 flex flex-col font-sans overflow-hidden">
      {/* TOP FILTERS BAR */}
      <ReportTopBarFilters
        period={period}
        onPeriodChange={handlePeriodSelect}
        fromDate={fromDate}
        onFromDateChange={handleFromDateChange}
        toDate={toDate}
        onToDateChange={handleToDateChange}
        selectedFirm={selectedFirm}
        onFirmChange={setSelectedFirm}
        firmOptions={firmOptions}
        onRefresh={() => {
          setStorageTick((t) => t + 1);
          showToast('Refreshed GSTR-9 Annual Report data from database');
        }}
        isLoading={isLoading}
        onExportExcel={handleExportCSV}
        excelTitle="Export GSTR-9 to Excel"
        onPrint={handlePrint}
        printTitle="Print GSTR-9 Report"
      />

      {/* SUB-HEADER: SEARCH BAR */}
      <div className="bg-white border-b border-slate-200 px-6 py-2.5 flex items-center justify-between">
        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search table entries..."
            className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-800 outline-none focus:bg-white focus:border-[#753c8d]"
          />
        </div>
      </div>

      <div className="p-6 flex-1 flex flex-col space-y-4 overflow-y-auto">
        {/* KPI Summary Cards */}
        <div data-report-summary className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-semibold uppercase tracking-wider">Total Annual Turnover</span>
              <TrendingUp className="w-4 h-4 text-sky-600" />
            </div>
            <p className="text-xl font-bold text-slate-900 tracking-tight">{fmt(kpiStats.annualTurnover)}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Aggregate taxable &amp; exempt supplies</p>
          </div>

          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-semibold uppercase tracking-wider">Total Output Tax</span>
              <Receipt className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-xl font-bold text-emerald-600 tracking-tight">{fmt(kpiStats.totalOutputTax)}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Tax payable across B2B, B2C, RCM</p>
          </div>

          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-semibold uppercase tracking-wider">Total Eligible ITC</span>
              <ShieldCheck className="w-4 h-4 text-purple-600" />
            </div>
            <p className="text-xl font-bold text-purple-700 tracking-tight">{fmt(kpiStats.totalEligibleItc)}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Availed in GSTR-3B during year</p>
          </div>

          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-xs font-semibold uppercase tracking-wider">Net Tax Paid in Cash</span>
              <CreditCard className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-xl font-bold text-amber-600 tracking-tight">{fmt(kpiStats.netTaxPaidCash)}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Discharged through electronic cash ledger</p>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
          <button
            type="button"
            onClick={() => setActiveTab('outward')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${activeTab === 'outward'
                ? 'bg-sky-50 text-sky-700 border border-sky-200 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
          >
            Table 4: Outward Supplies (Tax Payable)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('itc')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${activeTab === 'itc'
                ? 'bg-sky-50 text-sky-700 border border-sky-200 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
          >
            Table 6: Input Tax Credit (ITC) Details
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tax-paid')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${activeTab === 'tax-paid'
                ? 'bg-sky-50 text-sky-700 border border-sky-200 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
          >
            Table 9: Tax Paid as Declared in Returns
          </button>
        </div>

        {/* Main Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden flex-1 flex flex-col">
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs font-sans">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] tracking-wider border-b border-slate-200 font-bold sticky top-0 z-10">
                <tr>
                  <th
                    style={{ width: colWidths.nature }}
                    className="py-3 px-4 relative select-none"
                    onClick={() => handleSort('nature')}
                  >
                    <div className="flex items-center gap-1.5 cursor-pointer">
                      <span>Nature of Supplies</span>
                      <TableSortIcon field="nature" sortConfig={sortConfig} />
                    </div>
                    <ResizeHandle onResizeStart={(e) => handleResizeStart('nature', e)} />
                  </th>
                  <th
                    style={{ width: colWidths.taxableValue }}
                    className="py-3 px-4 text-right relative select-none"
                    onClick={() => handleSort('taxableValue')}
                  >
                    <div className="flex items-center justify-end gap-1.5 cursor-pointer">
                      <span>Taxable Value</span>
                      <TableSortIcon field="taxableValue" sortConfig={sortConfig} />
                    </div>
                    <ResizeHandle onResizeStart={(e) => handleResizeStart('taxableValue', e)} />
                  </th>
                  <th
                    style={{ width: colWidths.cgst }}
                    className="py-3 px-4 text-right relative select-none"
                    onClick={() => handleSort('cgst')}
                  >
                    <div className="flex items-center justify-end gap-1.5 cursor-pointer">
                      <span>Central Tax (CGST)</span>
                      <TableSortIcon field="cgst" sortConfig={sortConfig} />
                    </div>
                    <ResizeHandle onResizeStart={(e) => handleResizeStart('cgst', e)} />
                  </th>
                  <th
                    style={{ width: colWidths.sgst }}
                    className="py-3 px-4 text-right relative select-none"
                    onClick={() => handleSort('sgst')}
                  >
                    <div className="flex items-center justify-end gap-1.5 cursor-pointer">
                      <span>State Tax (SGST)</span>
                      <TableSortIcon field="sgst" sortConfig={sortConfig} />
                    </div>
                    <ResizeHandle onResizeStart={(e) => handleResizeStart('sgst', e)} />
                  </th>
                  <th
                    style={{ width: colWidths.igst }}
                    className="py-3 px-4 text-right relative select-none"
                    onClick={() => handleSort('igst')}
                  >
                    <div className="flex items-center justify-end gap-1.5 cursor-pointer">
                      <span>Integrated Tax (IGST)</span>
                      <TableSortIcon field="igst" sortConfig={sortConfig} />
                    </div>
                    <ResizeHandle onResizeStart={(e) => handleResizeStart('igst', e)} />
                  </th>
                  <th
                    style={{ width: colWidths.cess }}
                    className="py-3 px-4 text-right relative select-none"
                    onClick={() => handleSort('cess')}
                  >
                    <div className="flex items-center justify-end gap-1.5 cursor-pointer">
                      <span>Cess</span>
                      <TableSortIcon field="cess" sortConfig={sortConfig} />
                    </div>
                    <ResizeHandle onResizeStart={(e) => handleResizeStart('cess', e)} />
                  </th>
                  <th
                    style={{ width: colWidths.totalTax }}
                    className="py-3 px-4 text-right relative select-none"
                    onClick={() => handleSort('totalTax')}
                  >
                    <div className="flex items-center justify-end gap-1.5 cursor-pointer">
                      <span>{activeTab === 'tax-paid' ? 'Paid in Cash' : 'Total Tax'}</span>
                      <TableSortIcon field="totalTax" sortConfig={sortConfig} />
                    </div>
                    <ResizeHandle onResizeStart={(e) => handleResizeStart('totalTax', e)} />
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {sortedData.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3 px-4 font-medium text-slate-900">
                      <span className="font-bold text-sky-700 mr-2">[{row.code}]</span>
                      <span>{row.nature}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-medium text-slate-800">
                      {fmt(row.taxableValue)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-700">{fmt(row.cgst)}</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-700">{fmt(row.sgst)}</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-700">{fmt(row.igst)}</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-700">{fmt(row.cess)}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                      {fmt(row.totalTax)}
                    </td>
                  </tr>
                ))}
                {sortedData.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No records found matching your search.
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot className="bg-slate-50 font-bold border-t border-slate-200 text-slate-800">
                <tr>
                  <td className="py-3 px-4">Total ({sortedData.length} lines)</td>
                  <td className="py-3 px-4 text-right font-mono text-slate-900">{fmt(totals.taxableValue)}</td>
                  <td className="py-3 px-4 text-right font-mono text-slate-800">{fmt(totals.cgst)}</td>
                  <td className="py-3 px-4 text-right font-mono text-slate-800">{fmt(totals.sgst)}</td>
                  <td className="py-3 px-4 text-right font-mono text-slate-800">{fmt(totals.igst)}</td>
                  <td className="py-3 px-4 text-right font-mono text-slate-800">{fmt(totals.cess)}</td>
                  <td className="py-3 px-4 text-right font-mono text-sky-700">{fmt(totals.totalTax)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-[9999] bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2 border border-slate-700 animate-in fade-in">
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
