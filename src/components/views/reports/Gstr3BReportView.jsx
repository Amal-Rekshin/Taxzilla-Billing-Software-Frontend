import {
  Check
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ResizeHandle, useTableResize } from '../../../hooks/useTableResize';
import api from '../../../services/api';
import { formatDateDisplay, getLiveDatePresets, isDateInRange } from '../../../utils/dateUtils';
import { fetchAllPages } from '../../../utils/paginationUtils';
import partiesStorage, { mapBackendPartyToFrontend } from '../../../utils/partiesStorage';
import { documentTax } from '../../../utils/documentTax';
import salesStorage, { mapBackendTransactionToFrontend } from '../../../utils/salesStorage';
import { ReportTopBarFilters } from '../../common/CommonReportFilters';
import { printPageReport } from '../../../features/reports/actions/pageReport';

// Helper to check if a date falls into MM/YYYY range
function isDateInMonthRange(dateVal, fromMonthStr, toMonthStr) {
  if (!dateVal) return false;
  let year, month;
  if (typeof dateVal === 'string') {
    if (dateVal.includes('/')) {
      const parts = dateVal.split('/');
      if (parts.length === 3) {
        // DD/MM/YYYY
        year = parseInt(parts[2], 10);
        month = parseInt(parts[1], 10);
      }
    } else if (dateVal.includes('-')) {
      const parts = dateVal.split('-');
      if (parts.length >= 3) {
        // YYYY-MM-DD
        year = parseInt(parts[0], 10);
        month = parseInt(parts[1], 10);
      }
    }
  }

  if (!year || !month) {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return true;
    year = d.getFullYear();
    month = d.getMonth() + 1;
  }

  const parseMonthStr = (str) => {
    if (!str || !str.includes('/')) return null;
    const parts = str.split('/');
    return { month: parseInt(parts[0], 10), year: parseInt(parts[1], 10) };
  };

  const from = parseMonthStr(fromMonthStr);
  const to = parseMonthStr(toMonthStr);

  const currentIdx = year * 12 + month;
  const fromIdx = from ? from.year * 12 + from.month : -Infinity;
  const toIdx = to ? to.year * 12 + to.month : Infinity;

  return currentIdx >= fromIdx && currentIdx <= toIdx;
}

export default function Gstr3BReportView() {
  const [period, setPeriod] = useState('This Month');
  const [fromDate, setFromDate] = useState(() => {
    const presets = getLiveDatePresets ? getLiveDatePresets() : {};
    return presets['This Month'] ? presets['This Month'].startDisplay : formatDateDisplay(new Date());
  });
  const [toDate, setToDate] = useState(() => {
    const presets = getLiveDatePresets ? getLiveDatePresets() : {};
    return presets['This Month'] ? presets['This Month'].endDisplay : formatDateDisplay(new Date());
  });
  const [selectedFirm, setSelectedFirm] = useState('ALL FIRMS');

  const [fromMonth, setFromMonth] = useState(() => {
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    return `${mm}/${now.getFullYear()}`;
  });
  const [toMonth, setToMonth] = useState(() => {
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    return `${mm}/${now.getFullYear()}`;
  });
  const [considerNonTaxAsExempted, setConsiderNonTaxAsExempted] = useState(true);
  const [toastMessage, setToastMessage] = useState('');

  const handlePeriodSelect = (val) => {
    setPeriod(val);
    const presets = getLiveDatePresets ? getLiveDatePresets() : {};
    const p = presets[val];
    if (p) {
      setFromDate(p.startDisplay);
      setToDate(p.endDisplay);
      if (p.startDisplay && p.startDisplay.includes('/')) {
        const parts = p.startDisplay.split('/');
        if (parts.length === 3) setFromMonth(`${parts[1]}/${parts[2]}`);
      }
      if (p.endDisplay && p.endDisplay.includes('/')) {
        const parts = p.endDisplay.split('/');
        if (parts.length === 3) setToMonth(`${parts[1]}/${parts[2]}`);
      }
    }
  };

  const handleFromDateChange = (val) => {
    setFromDate(val);
    if (val && val.includes('/')) {
      const parts = val.split('/');
      if (parts.length === 3) setFromMonth(`${parts[1]}/${parts[2]}`);
    }
  };

  const handleToDateChange = (val) => {
    setToDate(val);
    if (val && val.includes('/')) {
      const parts = val.split('/');
      if (parts.length === 3) setToMonth(`${parts[1]}/${parts[2]}`);
    }
  };

  // Database & live sync states
  const [dbInvoices, setDbInvoices] = useState([]);
  const [dbBills, setDbBills] = useState([]);
  const [dbParties, setDbParties] = useState([]);
  // Credit notes (sale returns) lower the output tax; debit notes (purchase returns) lower the ITC.
  const [dbSaleReturns, setDbSaleReturns] = useState([]);
  const [dbPurchaseReturns, setDbPurchaseReturns] = useState([]);
  // Expenses with GST: their input tax is in Table 4(A)(5); a blocked credit (section 17(5)) is reversed in 4(B)(1).
  const [dbExpenses, setDbExpenses] = useState([]);
  const [storageTick, setStorageTick] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  // Sync with live changes in salesStorage and partiesStorage
  useEffect(() => {
    const handleUpdate = () => setStorageTick((t) => t + 1);
    window.addEventListener(salesStorage.EVENT_NAME, handleUpdate);
    window.addEventListener(partiesStorage.EVENT_NAME, handleUpdate);
    return () => {
      window.removeEventListener(salesStorage.EVENT_NAME, handleUpdate);
      window.removeEventListener(partiesStorage.EVENT_NAME, handleUpdate);
    };
  }, []);

  // Fetch real database invoices and purchase bills
  useEffect(() => {
    let active = true;
    const fetchBackendData = async () => {
      try {
        setIsLoading(true);
        const [invRes, billRes, partyRes, saleRetRes, purRetRes, expRes] = await Promise.allSettled([
          fetchAllPages((q) => api.sales.listInvoices(q), { includeLines: true }),
          fetchAllPages((q) => api.purchases.listBills(q), { includeLines: true }),
          fetchAllPages((q) => api.parties.list(q)),
          fetchAllPages((q) => api.sales.listReturns(q), { includeLines: true }),
          fetchAllPages((q) => api.purchases.listReturns(q), { includeLines: true }),
          fetchAllPages((q) => api.expenses.list(q)),
        ]);

        if (active) {
          if (invRes.status === 'fulfilled' && Array.isArray(invRes.value)) {
            setDbInvoices(invRes.value.map(mapBackendTransactionToFrontend).filter(Boolean));
          }
          if (billRes.status === 'fulfilled' && Array.isArray(billRes.value)) {
            setDbBills(billRes.value.map(mapBackendTransactionToFrontend).filter(Boolean));
          }
          if (partyRes.status === 'fulfilled' && Array.isArray(partyRes.value)) {
            setDbParties(partyRes.value.map(mapBackendPartyToFrontend).filter(Boolean));
          }
          if (saleRetRes.status === 'fulfilled' && Array.isArray(saleRetRes.value)) {
            setDbSaleReturns(saleRetRes.value.map(mapBackendTransactionToFrontend).filter(Boolean));
          }
          if (purRetRes.status === 'fulfilled' && Array.isArray(purRetRes.value)) {
            setDbPurchaseReturns(purRetRes.value.map(mapBackendTransactionToFrontend).filter(Boolean));
          }
          if (expRes.status === 'fulfilled' && Array.isArray(expRes.value)) {
            setDbExpenses(expRes.value);
          }
        }
      } catch  {
        // Fallback to local storage
      } finally {
        if (active) setIsLoading(false);
      }
    };
    fetchBackendData();
    return () => { active = false; };
  }, [storageTick]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Section 1 Resizing (Unbounded)
  const { colWidths: sec1Widths, handleResizeStart: handleSec1Resize } = useTableResize(
    {
      nature: 380,
      taxableValue: 180,
      igst: 140,
      cgst: 140,
      sgst: 140,
      cess: 120,
    },
    'gstr3b_sec1_widths'
  );

  // Section 2 Resizing (Unbounded)
  const { colWidths: sec2Widths, handleResizeStart: handleSec2Resize } = useTableResize(
    {
      pos: 240,
      unregTaxable: 140,
      unregIgst: 140,
      compTaxable: 140,
      compIgst: 140,
      uinTaxable: 140,
      uinIgst: 140,
    },
    'gstr3b_sec2_widths'
  );

  // Section 3 Resizing (Unbounded)
  const { colWidths: sec3Widths, handleResizeStart: handleSec3Resize } = useTableResize(
    {
      details: 380,
      igst: 160,
      cgst: 160,
      sgst: 160,
      cess: 140,
    },
    'gstr3b_sec3_widths'
  );

  // Section 4 Resizing (Unbounded)
  const { colWidths: sec4Widths, handleResizeStart: handleSec4Resize } = useTableResize(
    {
      nature: 420,
      interState: 220,
      intraState: 220,
    },
    'gstr3b_sec4_widths'
  );

  // GSTR-3B Computation from real invoices, purchase bills, and parties
  const gstr3bData = useMemo(() => {
    // 1. Unified Sales Invoices
    const localInvoices = salesStorage.getSaleInvoices ? salesStorage.getSaleInvoices() : [];
    const invMap = new Map();
    localInvoices.forEach((inv) => invMap.set(String(inv.invoiceNo || inv.id), inv));
    dbInvoices.forEach((inv) => {
      const key = String(inv.invoiceNo || inv.id);
      invMap.set(key, { ...invMap.get(key), ...inv }); // the loaded copy carries the item lines
    });

    const filteredInvoices = Array.from(invMap.values()).filter((inv) => {
      const d = inv.date || inv.invoiceDate || inv.createdAt;
      if (fromDate && toDate && !isDateInRange(d, fromDate, toDate)) return false;
      return isDateInMonthRange(d, fromMonth, toMonth);
    });

    // 2. Unified Purchase Bills
    const localBills = salesStorage.getPurchaseBills ? salesStorage.getPurchaseBills() : [];
    const billMap = new Map();
    localBills.forEach((b) => billMap.set(String(b.billNo || b.id), b));
    dbBills.forEach((b) => {
      const key = String(b.billNo || b.id);
      billMap.set(key, { ...billMap.get(key), ...b });
    });

    const filteredBills = Array.from(billMap.values()).filter((b) => {
      const d = b.date || b.billDate || b.createdAt;
      if (fromDate && toDate && !isDateInRange(d, fromDate, toDate)) return false;
      return isDateInMonthRange(d, fromMonth, toMonth);
    });

    // 3. Parties lookup for GSTIN / State
    const localParties = partiesStorage.getParties ? partiesStorage.getParties() : [];
    const partiesLookup = new Map();
    [...localParties, ...dbParties].forEach((p) => {
      if (p.name) partiesLookup.set(p.name.trim().toLowerCase(), p);
      if (p.id) partiesLookup.set(String(p.id), p);
    });

    // =========================================================================
    // SECTION 1: OUTWARD SUPPLIES & INWARD LIABLE TO REVERSE CHARGE
    // =========================================================================
    let sec1TaxableRegular = 0;
    let sec1IgstRegular = 0;
    let sec1CgstRegular = 0;
    let sec1SgstRegular = 0;
    let sec1CessRegular = 0;

    let sec1TaxableZeroRated = 0;
    let sec1IgstZeroRated = 0;

    let sec1TaxableNilExempt = 0;
    let sec1NonGst = 0;

    filteredInvoices.forEach((inv) => {
      const isZeroRated = inv.isZeroRated || inv.invoiceType === 'EXPORT' || inv.invoiceType === 'SEZ';
      const isExempt = inv.isExempt || inv.taxRate === 0 || inv.taxPercent === '0';
      const isNonGst = inv.isNonGst;

      const totalAmt = Number(inv.total ?? inv.grandTotal ?? 0);
      const { tax: taxAmt, taxable: taxableVal, igst, cgst, sgst, cess } = documentTax(inv);

      if (isNonGst) {
        sec1NonGst += totalAmt;
      } else if (isZeroRated) {
        sec1TaxableZeroRated += taxableVal;
        sec1IgstZeroRated += igst;
      } else if (isExempt || (taxAmt === 0 && considerNonTaxAsExempted)) {
        sec1TaxableNilExempt += totalAmt;
      } else {
        sec1TaxableRegular += taxableVal;
        sec1IgstRegular += igst;
        sec1CgstRegular += cgst;
        sec1SgstRegular += sgst;
        sec1CessRegular += cess;
      }
    });

    // Credit notes issued in the period reduce the outward taxable value and tax of table 3.1(a).
    const inPeriod = (doc) => {
      if (String(doc.status || '').toUpperCase() === 'CANCELLED') return false;
      const d = doc.date || doc.invoiceDate || doc.createdAt;
      if (fromDate && toDate && !isDateInRange(d, fromDate, toDate)) return false;
      return isDateInMonthRange(d, fromMonth, toMonth);
    };
    dbSaleReturns.filter(inPeriod).forEach((cn) => {
      const t = documentTax(cn);
      if (t.tax === 0) return;
      sec1TaxableRegular -= t.taxable;
      sec1IgstRegular -= t.igst;
      sec1CgstRegular -= t.cgst;
      sec1SgstRegular -= t.sgst;
      sec1CessRegular -= t.cess;
    });

    // Inward supplies liable to reverse charge
    let sec1TaxableRcm = 0;
    let sec1IgstRcm = 0;
    let sec1CgstRcm = 0;
    let sec1SgstRcm = 0;
    let sec1CessRcm = 0;

    filteredBills.forEach((b) => {
      if (b.reverseCharge || b.isRcm) {
        const t = documentTax(b);
        sec1TaxableRcm += t.taxable;
        sec1IgstRcm += t.igst;
        sec1CgstRcm += t.cgst;
        sec1SgstRcm += t.sgst;
        sec1CessRcm += t.cess;
      }
    });

    // =========================================================================
    // SECTION 2: INTER-STATE SUPPLIES TO UNREGISTERED, COMPOSITION, UIN
    // =========================================================================
    const sec2StateMap = new Map();

    filteredInvoices.forEach((inv) => {
      const { igst, taxable } = documentTax(inv);
      const isInterState = igst > 0 || inv.isInterState;
      if (!isInterState) return;

      const partyName = inv.party || inv.partyName || '';
      const party = partiesLookup.get(partyName.trim().toLowerCase()) || {};
      const pos = inv.placeOfSupply || inv.stateOfSupply || party.state || party.stateName || 'Other Territory';

      if (!sec2StateMap.has(pos)) {
        sec2StateMap.set(pos, {
          pos,
          unregTaxable: 0,
          unregIgst: 0,
          compTaxable: 0,
          compIgst: 0,
          uinTaxable: 0,
          uinIgst: 0,
        });
      }
      const entry = sec2StateMap.get(pos);

      const gstin = inv.gstin || party.gstin || party.gstNumber || '';
      const partyType = (party.partyType || party.taxType || '').toUpperCase();

      if (partyType === 'COMPOSITION') {
        entry.compTaxable += taxable;
        entry.compIgst += igst;
      } else if (partyType === 'UIN' || partyType === 'EMBASSY') {
        entry.uinTaxable += taxable;
        entry.uinIgst += igst;
      } else if (!gstin || gstin.trim() === '' || partyType === 'UNREGISTERED' || partyType === 'CONSUMER') {
        entry.unregTaxable += taxable;
        entry.unregIgst += igst;
      }
    });

    const sec2Rows = Array.from(sec2StateMap.values());

    // =========================================================================
    // SECTION 3: ELIGIBLE INPUT TAX CREDIT (ITC)
    // =========================================================================
    let itcAllOtherIgst = 0;
    let itcAllOtherCgst = 0;
    let itcAllOtherSgst = 0;
    let itcAllOtherCess = 0;

    let itcImportGoodsIgst = 0;
    let itcImportServicesIgst = 0;

    filteredBills.forEach((b) => {
      const isImportGoods = b.isImportGoods || b.billType === 'IMPORT_GOODS';
      const isImportServices = b.isImportServices || b.billType === 'IMPORT_SERVICES';

      const { igst, cgst, sgst, cess } = documentTax(b);

      if (isImportGoods) {
        itcImportGoodsIgst += igst;
      } else if (isImportServices) {
        itcImportServicesIgst += igst;
      } else if (!b.reverseCharge && !b.isRcm) {
        itcAllOtherIgst += igst;
        itcAllOtherCgst += cgst;
        itcAllOtherSgst += sgst;
        itcAllOtherCess += cess;
      }
    });

    // Goods returned to suppliers (debit notes) reverse the credit taken on them.
    dbPurchaseReturns.filter(inPeriod).forEach((dn) => {
      if (dn.reverseCharge || dn.isRcm) return;
      const { igst, cgst, sgst, cess } = documentTax(dn);
      itcAllOtherIgst -= igst;
      itcAllOtherCgst -= cgst;
      itcAllOtherSgst -= sgst;
      itcAllOtherCess -= cess;
    });

    // Expenses: the tax split the server posted (taxCgst / taxSgst / taxIgst) is ITC available; when the credit is
    // blocked (section 17(5)) the same amount is reversed in 4(B)(1), so 4(C) equals the ledger's Input GST accounts.
    // Summed in paise so the result matches the ledger to the paisa.
    const paise = (v) => Math.round((Number(v) || 0) * 100);
    const exp = { igst: 0, cgst: 0, sgst: 0 };
    const blocked = { igst: 0, cgst: 0, sgst: 0 };
    dbExpenses.filter(inPeriod).forEach((e) => {
      const t = { igst: paise(e.taxIgst), cgst: paise(e.taxCgst), sgst: paise(e.taxSgst) };
      exp.igst += t.igst; exp.cgst += t.cgst; exp.sgst += t.sgst;
      if (e.itcEligible === false) { blocked.igst += t.igst; blocked.cgst += t.cgst; blocked.sgst += t.sgst; }
    });
    itcAllOtherIgst = (paise(itcAllOtherIgst) + exp.igst) / 100;
    itcAllOtherCgst = (paise(itcAllOtherCgst) + exp.cgst) / 100;
    itcAllOtherSgst = (paise(itcAllOtherSgst) + exp.sgst) / 100;
    const reversed175 = { igst: blocked.igst / 100, cgst: blocked.cgst / 100, sgst: blocked.sgst / 100, cess: 0 };

    // =========================================================================
    // SECTION 4: EXEMPT, NIL-RATED AND NON-GST INWARD SUPPLIES
    // =========================================================================
    let sec4ExemptInter = 0;
    let sec4ExemptIntra = 0;
    let sec4NonGstInter = 0;
    let sec4NonGstIntra = 0;

    filteredBills.forEach((b) => {
      const isExempt = b.isExempt || b.taxRate === 0 || b.taxPercent === '0';
      const isNonGst = b.isNonGst;
      const totalAmt = Number(b.total ?? b.grandTotal ?? 0);
      const taxAmt = Number(
        b.totalTax ?? b.tax ?? ((Number(b.cgst) || 0) + (Number(b.sgst) || 0) + (Number(b.igst) || 0))
      );
      const isInter = (Number(b.igst || 0) > 0) || b.isInterState;

      if (isNonGst) {
        if (isInter) sec4NonGstInter += totalAmt;
        else sec4NonGstIntra += totalAmt;
      } else if (isExempt || (taxAmt === 0 && considerNonTaxAsExempted)) {
        if (isInter) sec4ExemptInter += totalAmt;
        else sec4ExemptIntra += totalAmt;
      }
    });

    // Totals for KPI Cards
    const totalOutwardTaxable = sec1TaxableRegular + sec1TaxableZeroRated + sec1TaxableNilExempt;
    const totalOutputGst = (sec1IgstRegular + sec1IgstZeroRated) + (sec1CgstRegular + sec1SgstRegular) + sec1CessRegular;
    // (C) Net ITC = (A) ITC available - (B) ITC reversed.
    const net = {
      igst: (paise(itcAllOtherIgst + itcImportGoodsIgst + itcImportServicesIgst + sec1IgstRcm) - blocked.igst) / 100,
      cgst: (paise(itcAllOtherCgst + sec1CgstRcm) - blocked.cgst) / 100,
      sgst: (paise(itcAllOtherSgst + sec1SgstRcm) - blocked.sgst) / 100,
      cess: itcAllOtherCess + sec1CessRcm,
    };
    const totalItc = net.igst + net.cgst + net.sgst + net.cess;
    const netGstPayable = totalOutputGst - totalItc;

    return {
      sec1: {
        regular: { taxable: sec1TaxableRegular, igst: sec1IgstRegular, cgst: sec1CgstRegular, sgst: sec1SgstRegular, cess: sec1CessRegular },
        zeroRated: { taxable: sec1TaxableZeroRated, igst: sec1IgstZeroRated, cgst: 0, sgst: 0, cess: 0 },
        nilExempt: { taxable: sec1TaxableNilExempt, igst: 0, cgst: 0, sgst: 0, cess: 0 },
        rcm: { taxable: sec1TaxableRcm, igst: sec1IgstRcm, cgst: sec1CgstRcm, sgst: sec1SgstRcm, cess: sec1CessRcm },
        nonGst: { taxable: sec1NonGst, igst: 0, cgst: 0, sgst: 0, cess: 0 },
      },
      sec2Rows,
      sec3: {
        importGoods: { igst: itcImportGoodsIgst, cgst: 0, sgst: 0, cess: 0 },
        importServices: { igst: itcImportServicesIgst, cgst: 0, sgst: 0, cess: 0 },
        rcm: { igst: sec1IgstRcm, cgst: sec1CgstRcm, sgst: sec1SgstRcm, cess: sec1CessRcm },
        isd: { igst: 0, cgst: 0, sgst: 0, cess: 0 },
        allOther: { igst: itcAllOtherIgst, cgst: itcAllOtherCgst, sgst: itcAllOtherSgst, cess: itcAllOtherCess },
        reversed175,
        net,
      },
      sec4: {
        exemptInter: sec4ExemptInter,
        exemptIntra: sec4ExemptIntra,
        nonGstInter: sec4NonGstInter,
        nonGstIntra: sec4NonGstIntra,
      },
      totalOutwardTaxable,
      totalOutputGst,
      totalItc,
      netGstPayable,
    };
  }, [dbInvoices, dbBills, dbParties, dbSaleReturns, dbPurchaseReturns, dbExpenses, fromMonth, toMonth, fromDate, toDate, considerNonTaxAsExempted, storageTick]);

  const { sec1, sec2Rows, sec3, sec4, totalOutwardTaxable, totalOutputGst, totalItc, netGstPayable } = gstr3bData;

  const fmt = (val) => {
    if (!val || Number(val) === 0) return '0';
    return Math.round(Number(val)).toLocaleString('en-IN');
  };

  // Excel Export
  const handleExportExcel = () => {
    let csv = 'GSTR-3B Monthly Return Summary\n';
    csv += `From Month/Year: ${fromMonth}, To Month/Year: ${toMonth}\n`;
    csv += `Consider Non-Tax As Exempted: ${considerNonTaxAsExempted ? 'Yes' : 'No'}\n\n`;

    csv += '1. Details of outward supplies and inward supplies liable to reverse charge\n';
    csv += 'Nature Of Supplies,Total Taxable Value,Integrated Tax,Central Tax,State/UT Tax,Cess\n';
    csv += `"Outward taxable supplies (other than zero rated, nil rated and exempted)",${sec1.regular.taxable},${sec1.regular.igst},${sec1.regular.cgst},${sec1.regular.sgst},${sec1.regular.cess}\n`;
    csv += `"Outward taxable supplies (zero rated)",${sec1.zeroRated.taxable},${sec1.zeroRated.igst},0,0,0\n`;
    csv += `"Other outward supplies (nil rated, exempted)",${sec1.nilExempt.taxable},0,0,0,0\n`;
    csv += `"Inward supplies (liable to reverse charge)",${sec1.rcm.taxable},${sec1.rcm.igst},${sec1.rcm.cgst},${sec1.rcm.sgst},${sec1.rcm.cess}\n`;
    csv += `"Non-GST outward supplies",${sec1.nonGst.taxable},0,0,0,0\n\n`;

    csv += '2. Details of inter-State supplies made to unregistered persons, composition dealer and UIN holders\n';
    csv += 'Place Of Supply (State/UT),Supplies To Unreg (Taxable),Supplies To Unreg (IGST),Supplies To Comp (Taxable),Supplies To Comp (IGST),Supplies To UIN (Taxable),Supplies To UIN (IGST)\n';
    sec2Rows.forEach((r) => {
      csv += `"${r.pos}",${r.unregTaxable},${r.unregIgst},${r.compTaxable},${r.compIgst},${r.uinTaxable},${r.uinIgst}\n`;
    });
    csv += '\n';

    csv += '3. Details of eligible Input Tax Credit\n';
    csv += 'Details,Integrated Tax,Central Tax,State/UT Tax,Cess\n';
    csv += `"(A) ITC Available (whether in full or part) - (1) Import of goods",${sec3.importGoods.igst},0,0,0\n`;
    csv += `"(2) Import of services",${sec3.importServices.igst},0,0,0\n`;
    csv += `"(3) Inward supplies liable to reverse charge",${sec3.rcm.igst},${sec3.rcm.cgst},${sec3.rcm.sgst},${sec3.rcm.cess}\n`;
    csv += `"(4) Inward supplies from ISD",${sec3.isd.igst},0,0,0\n`;
    csv += `"(5) All other ITC",${sec3.allOther.igst},${sec3.allOther.cgst},${sec3.allOther.sgst},${sec3.allOther.cess}\n`;
    csv += `"(B) ITC Reversed - (1) As per rules 38, 42 & 43 of CGST Rules and section 17(5)",${sec3.reversed175.igst},${sec3.reversed175.cgst},${sec3.reversed175.sgst},${sec3.reversed175.cess}\n`;
    csv += `"(2) Others",0,0,0,0\n`;
    csv += `"(C) Net ITC Available (A) - (B)",${sec3.net.igst},${sec3.net.cgst},${sec3.net.sgst},${sec3.net.cess}\n`;
    csv += `"(D) Other Details - (1) ITC reclaimed which was reversed under Table 4(B)(2) in earlier tax period",0,0,0,0\n`;
    csv += `"(2) Others",0,0,0,0\n\n`;

    csv += '4. Details of exempt, nil-rated and non-GST inward supplies\n';
    csv += 'Nature Of Supplies,Inter-State Supplies,Intra-State Supplies\n';
    csv += `"From a supplier under composition scheme, Exempt and Nil rated supply",${sec4.exemptInter},${sec4.exemptIntra}\n`;
    csv += `"Non GST supply",${sec4.nonGstInter},${sec4.nonGstIntra}\n`;

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `GSTR3B_Report_${fromMonth.replace('/', '-')}_to_${toMonth.replace('/', '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported GSTR-3B Report to Excel/CSV!');
  };

  const handlePrint = () => {
    showToast('Preparing GSTR-3B report for print...');
    printPageReport();
  };

  return (
    <div className="flex-1 flex flex-col bg-white overflow-hidden font-sans text-slate-800">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl flex items-center gap-2 animate-in fade-in duration-150">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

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
        onRefresh={() => {
          setStorageTick((t) => t + 1);
          showToast('Refreshed GSTR-3B data from database');
        }}
        isLoading={isLoading}
        onExportExcel={handleExportExcel}
        excelTitle="Export GSTR-3B to Excel"
        onPrint={handlePrint}
        printTitle="Print GSTR-3B Report"
      />

      {/* KPI Overview Cards */}
      <div data-report-summary className="px-6 py-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 bg-white border-b border-slate-200">
        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Outward Taxable Value</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-slate-800">
              ₹ {fmt(totalOutwardTaxable)}
            </span>
            <span className="text-[10px] text-slate-400">
              Turnover in period
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Output Tax Liability</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-rose-700">
              ₹ {fmt(totalOutputGst)}
            </span>
            <span className="text-[10px] text-slate-400">
              IGST + CGST + SGST
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Eligible ITC (Credit)</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-base font-bold font-mono text-emerald-700">
              ₹ {fmt(totalItc)}
            </span>
            <span className="text-[10px] text-slate-400">
              Net ITC: purchases and expenses
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/90 rounded-lg p-3 flex flex-col justify-between">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Net GST Position</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className={`text-base font-bold font-mono ${netGstPayable > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
              ₹ {fmt(Math.abs(netGstPayable))}
            </span>
            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${netGstPayable > 0 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
              }`}>
              {netGstPayable > 0 ? 'Tax Payable' : 'Credit Available'}
            </span>
          </div>
        </div>
      </div>

      {/* SUB-HEADER: GSTR3 REPORT TITLE + CONSIDER NON-TAX AS EXEMPTED TOGGLE */}
      <div className="px-6 py-2.5 border-b border-slate-200 flex items-center justify-between bg-white select-none">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
          GSTR-3B MONTHLY RETURN SUMMARY
        </h2>

        {/* CONSIDER NON-TAX AS EXEMPTED Checkbox */}
        <label className="flex items-center gap-2 text-[11px] font-semibold uppercase text-slate-600 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={considerNonTaxAsExempted}
            onChange={(e) => setConsiderNonTaxAsExempted(e.target.checked)}
            className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
          />
          <span>CONSIDER NON-TAX AS EXEMPTED</span>
        </label>
      </div>

      {/* MAIN SECTIONS CONTAINER WITH SCROLL */}
      <div className="flex-1 overflow-x-auto overflow-y-auto p-6 space-y-8 bg-white">

        {/* ========================================================================= */}
        {/* SECTION 1: OUTWARD AND INWARD SUPPLIES LIABLE TO REVERSE CHARGE            */}
        {/* ========================================================================= */}
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-800">
            1. Details of outward supplies and inward supplies liable to reverse charge
          </h3>

          <div className="border border-slate-200 rounded overflow-x-auto">
            <table className="min-w-full w-max text-left text-xs border-collapse">
              <thead className="bg-[#f1f5f9] text-slate-700 font-semibold text-[11px] select-none border-b border-slate-200">
                <tr>
                  <th
                    style={{
                      width: sec1Widths.nature ? `${sec1Widths.nature}px` : undefined,
                      minWidth: sec1Widths.nature ? `${sec1Widths.nature}px` : '380px',
                    }}
                    className="py-2.5 px-3 border-r border-slate-200 relative group"
                  >
                    Nature Of Supplies
                    <ResizeHandle onMouseDown={(e) => handleSec1Resize('nature', e, 200)} />
                  </th>

                  <th
                    style={{
                      width: sec1Widths.taxableValue ? `${sec1Widths.taxableValue}px` : undefined,
                      minWidth: sec1Widths.taxableValue ? `${sec1Widths.taxableValue}px` : '180px',
                    }}
                    className="py-2.5 px-3 text-right border-r border-slate-200 relative group"
                  >
                    Total Taxable Value
                    <ResizeHandle onMouseDown={(e) => handleSec1Resize('taxableValue', e, 120)} />
                  </th>

                  <th
                    style={{
                      width: sec1Widths.igst ? `${sec1Widths.igst}px` : undefined,
                      minWidth: sec1Widths.igst ? `${sec1Widths.igst}px` : '140px',
                    }}
                    className="py-2.5 px-3 text-right border-r border-slate-200 relative group"
                  >
                    Integrated Tax
                    <ResizeHandle onMouseDown={(e) => handleSec1Resize('igst', e, 90)} />
                  </th>

                  <th
                    style={{
                      width: sec1Widths.cgst ? `${sec1Widths.cgst}px` : undefined,
                      minWidth: sec1Widths.cgst ? `${sec1Widths.cgst}px` : '140px',
                    }}
                    className="py-2.5 px-3 text-right border-r border-slate-200 relative group"
                  >
                    Central Tax
                    <ResizeHandle onMouseDown={(e) => handleSec1Resize('cgst', e, 90)} />
                  </th>

                  <th
                    style={{
                      width: sec1Widths.sgst ? `${sec1Widths.sgst}px` : undefined,
                      minWidth: sec1Widths.sgst ? `${sec1Widths.sgst}px` : '140px',
                    }}
                    className="py-2.5 px-3 text-right border-r border-slate-200 relative group"
                  >
                    State/UT Tax
                    <ResizeHandle onMouseDown={(e) => handleSec1Resize('sgst', e, 90)} />
                  </th>

                  <th
                    style={{
                      width: sec1Widths.cess ? `${sec1Widths.cess}px` : undefined,
                      minWidth: sec1Widths.cess ? `${sec1Widths.cess}px` : '120px',
                    }}
                    className="py-2.5 px-3 text-right relative group"
                  >
                    Cess
                    <ResizeHandle onMouseDown={(e) => handleSec1Resize('cess', e, 80)} />
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 text-slate-700 text-xs">
                {/* Row 1: Regular Outward Taxable Supplies */}
                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-2 px-3 border-r border-slate-100 text-[11px] text-slate-800 font-medium">
                    Outward taxable supplies (other than zero rated, nil rated and exempted)
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100 font-medium text-slate-900">
                    {fmt(sec1.regular.taxable)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">
                    {fmt(sec1.regular.igst)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">
                    {fmt(sec1.regular.cgst)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">
                    {fmt(sec1.regular.sgst)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono">
                    {fmt(sec1.regular.cess)}
                  </td>
                </tr>

                {/* Row 2: Zero Rated */}
                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-2 px-3 border-r border-slate-100 text-[11px] text-slate-800">
                    Outward taxable supplies (zero rated)
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">
                    {fmt(sec1.zeroRated.taxable)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">
                    {fmt(sec1.zeroRated.igst)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono">0</td>
                </tr>

                {/* Row 3: Nil Rated & Exempt */}
                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-2 px-3 border-r border-slate-100 text-[11px] text-slate-800">
                    Other outward supplies (nil rated, exempted)
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-medium border-r border-slate-100 text-slate-900">
                    {fmt(sec1.nilExempt.taxable)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono">0</td>
                </tr>

                {/* Row 4: RCM Inward Supplies */}
                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-2 px-3 border-r border-slate-100 text-[11px] text-slate-800">
                    Inward supplies (liable to reverse charge)
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">
                    {fmt(sec1.rcm.taxable)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">
                    {fmt(sec1.rcm.igst)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">
                    {fmt(sec1.rcm.cgst)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">
                    {fmt(sec1.rcm.sgst)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono">
                    {fmt(sec1.rcm.cess)}
                  </td>
                </tr>

                {/* Row 5: Non-GST */}
                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-2 px-3 border-r border-slate-100 text-[11px] text-slate-800">
                    Non-GST outward supplies
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">
                    {fmt(sec1.nonGst.taxable)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono">0</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* SECTION 2: INTER-STATE SUPPLIES TO UNREGISTERED / COMPOSITION / UIN       */}
        {/* ========================================================================= */}
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-800">
            2. Details of inter-State supplies made to unregistered persons, composition dealer and UIN holders
          </h3>

          <div className="border border-slate-200 rounded overflow-x-auto">
            <table className="min-w-full w-max text-left text-xs border-collapse">
              <thead className="bg-[#f1f5f9] text-slate-700 font-semibold text-[11px] select-none border-b border-slate-200">
                {/* Tier 1 Header */}
                <tr className="border-b border-slate-200">
                  <th
                    rowSpan={2}
                    style={{
                      width: sec2Widths.pos ? `${sec2Widths.pos}px` : undefined,
                      minWidth: sec2Widths.pos ? `${sec2Widths.pos}px` : '240px',
                    }}
                    className="py-2 px-3 border-r border-slate-200 align-middle relative group"
                  >
                    Place Of Supply (State/UT)
                    <ResizeHandle onMouseDown={(e) => handleSec2Resize('pos', e, 150)} />
                  </th>

                  <th colSpan={2} className="py-1 px-3 text-center border-r border-slate-200">
                    Supplies Made To Unregistered Persons
                  </th>

                  <th colSpan={2} className="py-1 px-3 text-center border-r border-slate-200">
                    Supplies Made To Composition Taxable Persons
                  </th>

                  <th colSpan={2} className="py-1 px-3 text-center">
                    Supplies Made To UIN Holders
                  </th>
                </tr>

                {/* Tier 2 Header */}
                <tr>
                  <th
                    style={{
                      width: sec2Widths.unregTaxable ? `${sec2Widths.unregTaxable}px` : undefined,
                      minWidth: sec2Widths.unregTaxable ? `${sec2Widths.unregTaxable}px` : '140px',
                    }}
                    className="py-1.5 px-3 text-right border-r border-slate-200 relative group font-normal text-[10px]"
                  >
                    Total Taxable Value
                    <ResizeHandle onMouseDown={(e) => handleSec2Resize('unregTaxable', e, 90)} />
                  </th>
                  <th
                    style={{
                      width: sec2Widths.unregIgst ? `${sec2Widths.unregIgst}px` : undefined,
                      minWidth: sec2Widths.unregIgst ? `${sec2Widths.unregIgst}px` : '140px',
                    }}
                    className="py-1.5 px-3 text-right border-r border-slate-200 relative group font-normal text-[10px]"
                  >
                    Amount Of Integrated Tax
                    <ResizeHandle onMouseDown={(e) => handleSec2Resize('unregIgst', e, 90)} />
                  </th>

                  <th
                    style={{
                      width: sec2Widths.compTaxable ? `${sec2Widths.compTaxable}px` : undefined,
                      minWidth: sec2Widths.compTaxable ? `${sec2Widths.compTaxable}px` : '140px',
                    }}
                    className="py-1.5 px-3 text-right border-r border-slate-200 relative group font-normal text-[10px]"
                  >
                    Total Taxable Value
                    <ResizeHandle onMouseDown={(e) => handleSec2Resize('compTaxable', e, 90)} />
                  </th>
                  <th
                    style={{
                      width: sec2Widths.compIgst ? `${sec2Widths.compIgst}px` : undefined,
                      minWidth: sec2Widths.compIgst ? `${sec2Widths.compIgst}px` : '140px',
                    }}
                    className="py-1.5 px-3 text-right border-r border-slate-200 relative group font-normal text-[10px]"
                  >
                    Amount Of Integrated Tax
                    <ResizeHandle onMouseDown={(e) => handleSec2Resize('compIgst', e, 90)} />
                  </th>

                  <th
                    style={{
                      width: sec2Widths.uinTaxable ? `${sec2Widths.uinTaxable}px` : undefined,
                      minWidth: sec2Widths.uinTaxable ? `${sec2Widths.uinTaxable}px` : '140px',
                    }}
                    className="py-1.5 px-3 text-right border-r border-slate-200 relative group font-normal text-[10px]"
                  >
                    Total Taxable Value
                    <ResizeHandle onMouseDown={(e) => handleSec2Resize('uinTaxable', e, 90)} />
                  </th>
                  <th
                    style={{
                      width: sec2Widths.uinIgst ? `${sec2Widths.uinIgst}px` : undefined,
                      minWidth: sec2Widths.uinIgst ? `${sec2Widths.uinIgst}px` : '140px',
                    }}
                    className="py-1.5 px-3 text-right relative group font-normal text-[10px]"
                  >
                    Amount Of Integrated Tax
                    <ResizeHandle onMouseDown={(e) => handleSec2Resize('uinIgst', e, 90)} />
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 text-slate-700 text-xs">
                {sec2Rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-400 italic font-medium">
                      No inter-state supplies to unregistered, composition or UIN persons found in this period.
                    </td>
                  </tr>
                ) : (
                  sec2Rows.map((row) => (
                    <tr key={row.pos} className="hover:bg-slate-50/60 transition">
                      <td className="py-2 px-3 border-r border-slate-100 text-[11px] font-medium text-slate-800">
                        {row.pos}
                      </td>
                      <td className="py-2 px-3 text-right font-mono border-r border-slate-100">
                        {fmt(row.unregTaxable)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono border-r border-slate-100">
                        {fmt(row.unregIgst)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono border-r border-slate-100">
                        {fmt(row.compTaxable)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono border-r border-slate-100">
                        {fmt(row.compIgst)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono border-r border-slate-100">
                        {fmt(row.uinTaxable)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        {fmt(row.uinIgst)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* SECTION 3: ELIGIBLE INPUT TAX CREDIT (ITC)                                */}
        {/* ========================================================================= */}
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-800">
            3. Details of eligible Input Tax Credit
          </h3>

          <div className="border border-slate-200 rounded overflow-x-auto">
            <table className="min-w-full w-max text-left text-xs border-collapse">
              <thead className="bg-[#f1f5f9] text-slate-700 font-semibold text-[11px] select-none border-b border-slate-200">
                <tr>
                  <th
                    style={{
                      width: sec3Widths.details ? `${sec3Widths.details}px` : undefined,
                      minWidth: sec3Widths.details ? `${sec3Widths.details}px` : '380px',
                    }}
                    className="py-2.5 px-3 border-r border-slate-200 relative group"
                  >
                    Details
                    <ResizeHandle onMouseDown={(e) => handleSec3Resize('details', e, 200)} />
                  </th>

                  <th
                    style={{
                      width: sec3Widths.igst ? `${sec3Widths.igst}px` : undefined,
                      minWidth: sec3Widths.igst ? `${sec3Widths.igst}px` : '160px',
                    }}
                    className="py-2.5 px-3 text-right border-r border-slate-200 relative group"
                  >
                    Integrated Tax
                    <ResizeHandle onMouseDown={(e) => handleSec3Resize('igst', e, 100)} />
                  </th>

                  <th
                    style={{
                      width: sec3Widths.cgst ? `${sec3Widths.cgst}px` : undefined,
                      minWidth: sec3Widths.cgst ? `${sec3Widths.cgst}px` : '160px',
                    }}
                    className="py-2.5 px-3 text-right border-r border-slate-200 relative group"
                  >
                    Central Tax
                    <ResizeHandle onMouseDown={(e) => handleSec3Resize('cgst', e, 100)} />
                  </th>

                  <th
                    style={{
                      width: sec3Widths.sgst ? `${sec3Widths.sgst}px` : undefined,
                      minWidth: sec3Widths.sgst ? `${sec3Widths.sgst}px` : '160px',
                    }}
                    className="py-2.5 px-3 text-right border-r border-slate-200 relative group"
                  >
                    State/UT Tax
                    <ResizeHandle onMouseDown={(e) => handleSec3Resize('sgst', e, 100)} />
                  </th>

                  <th
                    style={{
                      width: sec3Widths.cess ? `${sec3Widths.cess}px` : undefined,
                      minWidth: sec3Widths.cess ? `${sec3Widths.cess}px` : '140px',
                    }}
                    className="py-2.5 px-3 text-right relative group"
                  >
                    Cess
                    <ResizeHandle onMouseDown={(e) => handleSec3Resize('cess', e, 80)} />
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 text-slate-700 text-xs">
                {/* Category Header: (A) ITC Available */}
                <tr className="bg-slate-50/70 font-semibold text-slate-900 text-[11px]">
                  <td colSpan={5} className="py-2 px-3">
                    (A) ITC Available (whether in full or part)
                  </td>
                </tr>

                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-2 px-6 border-r border-slate-100 text-[11px] text-slate-700">
                    (1) Import of goods
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">{fmt(sec3.importGoods.igst)}</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono">0</td>
                </tr>

                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-2 px-6 border-r border-slate-100 text-[11px] text-slate-700">
                    (2) Import of services
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">{fmt(sec3.importServices.igst)}</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono">0</td>
                </tr>

                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-2 px-6 border-r border-slate-100 text-[11px] text-slate-700">
                    (3) Inward supplies liable to reverse charge (other than 1 & 2 above)
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">{fmt(sec3.rcm.igst)}</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">{fmt(sec3.rcm.cgst)}</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">{fmt(sec3.rcm.sgst)}</td>
                  <td className="py-2 px-3 text-right font-mono">{fmt(sec3.rcm.cess)}</td>
                </tr>

                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-2 px-6 border-r border-slate-100 text-[11px] text-slate-700">
                    (4) Inward supplies from ISD
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono">0</td>
                </tr>

                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-2 px-6 border-r border-slate-100 text-[11px] text-slate-700 font-medium">
                    (5) All other ITC (purchases and expenses)
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100 font-medium text-emerald-700">
                    {fmt(sec3.allOther.igst)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100 font-medium text-emerald-700">
                    {fmt(sec3.allOther.cgst)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100 font-medium text-emerald-700">
                    {fmt(sec3.allOther.sgst)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-medium text-emerald-700">
                    {fmt(sec3.allOther.cess)}
                  </td>
                </tr>

                {/* Category Header: (B) ITC Reversed */}
                <tr className="bg-slate-50/70 font-semibold text-slate-900 text-[11px]">
                  <td colSpan={5} className="py-2 px-3">
                    (B) ITC Reversed
                  </td>
                </tr>
                <tr className="hover:bg-slate-50/60 transition" data-testid="gstr3b-reversed175">
                  <td className="py-2 px-6 border-r border-slate-100 text-[11px] text-slate-700">
                    (1) As per rules 38, 42 &amp; 43 of CGST Rules and section 17(5)
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">{fmt(sec3.reversed175.igst)}</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">{fmt(sec3.reversed175.cgst)}</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">{fmt(sec3.reversed175.sgst)}</td>
                  <td className="py-2 px-3 text-right font-mono">{fmt(sec3.reversed175.cess)}</td>
                </tr>
                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-2 px-6 border-r border-slate-100 text-[11px] text-slate-700">
                    (2) Others
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono">0</td>
                </tr>

                <tr className="hover:bg-slate-50/60 transition font-semibold bg-emerald-50/40" data-testid="gstr3b-net">
                  <td className="py-2 px-6 border-r border-slate-100 text-[11px] text-slate-700">
                    (C) Net ITC Available (A) - (B)
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">{fmt(sec3.net.igst)}</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">{fmt(sec3.net.cgst)}</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">{fmt(sec3.net.sgst)}</td>
                  <td className="py-2 px-3 text-right font-mono">{fmt(sec3.net.cess)}</td>
                </tr>

                {/* Category Header: (D) Ineligible ITC */}
                <tr className="bg-slate-50/70 font-semibold text-slate-900 text-[11px]">
                  <td colSpan={5} className="py-2 px-3">
                    (D) Ineligible ITC
                  </td>
                </tr>

                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-2 px-6 border-r border-slate-100 text-[11px] text-slate-700">
                    (1) As per section 16(4) &amp; ITC restricted due to place-of-supply rules
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono">0</td>
                </tr>

                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-2 px-6 border-r border-slate-100 text-[11px] text-slate-700">
                    (2) Others
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">0</td>
                  <td className="py-2 px-3 text-right font-mono">0</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* SECTION 4: EXEMPT, NIL-RATED AND NON-GST INWARD SUPPLIES                  */}
        {/* ========================================================================= */}
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-800">
            4. Details of exempt, nil-rated and non-GST inward supplies
          </h3>

          <div className="border border-slate-200 rounded overflow-x-auto">
            <table className="min-w-full w-max text-left text-xs border-collapse">
              <thead className="bg-[#f1f5f9] text-slate-700 font-semibold text-[11px] select-none border-b border-slate-200">
                <tr>
                  <th
                    style={{
                      width: sec4Widths.nature ? `${sec4Widths.nature}px` : undefined,
                      minWidth: sec4Widths.nature ? `${sec4Widths.nature}px` : '420px',
                    }}
                    className="py-2.5 px-3 border-r border-slate-200 relative group"
                  >
                    Nature Of Supplies
                    <ResizeHandle onMouseDown={(e) => handleSec4Resize('nature', e, 200)} />
                  </th>

                  <th
                    style={{
                      width: sec4Widths.interState ? `${sec4Widths.interState}px` : undefined,
                      minWidth: sec4Widths.interState ? `${sec4Widths.interState}px` : '220px',
                    }}
                    className="py-2.5 px-3 text-right border-r border-slate-200 relative group"
                  >
                    Inter-State Supplies
                    <ResizeHandle onMouseDown={(e) => handleSec4Resize('interState', e, 120)} />
                  </th>

                  <th
                    style={{
                      width: sec4Widths.intraState ? `${sec4Widths.intraState}px` : undefined,
                      minWidth: sec4Widths.intraState ? `${sec4Widths.intraState}px` : '220px',
                    }}
                    className="py-2.5 px-3 text-right relative group"
                  >
                    Intra-State Supplies
                    <ResizeHandle onMouseDown={(e) => handleSec4Resize('intraState', e, 120)} />
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 text-slate-700 text-xs">
                {/* Row 1 */}
                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-2 px-3 border-r border-slate-100 text-[11px] text-slate-800">
                    From a supplier under composition scheme, Exempt and Nil rated supply
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">
                    {fmt(sec4.exemptInter)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">
                    {fmt(sec4.exemptIntra)}
                  </td>
                </tr>

                {/* Row 2 */}
                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-2 px-3 border-r border-slate-100 text-[11px] text-slate-800">
                    Non GST supply
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">
                    {fmt(sec4.nonGstInter)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-100">
                    {fmt(sec4.nonGstIntra)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  );
}
