import { Check, Download, ExternalLink, Mail, Printer, Send, TrendingUp, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import DocumentPages from '../../documents/DocumentPages';
import { escapeHtml } from '../../documents/documentFormat';
import { createReportPdf, layoutReport, printReport, saveBlob, tableDocument } from '../../documents/documentService';

export default function TablePrintOptionsModal({
  isOpen,
  onClose,
  reportTitle = 'Sale Report',
  records = [],
  totalAmount,
}) {
  // Step state: 'options' | 'preview'
  const [step, setStep] = useState('options');

  // Checkbox options state
  const [printOptions, setPrintOptions] = useState({
    // Column 1 (defaults: all checked)
    date: true,
    invoiceNo: true,
    partyName: true,
    total: true,
    paymentType: true,
    received: true,
    balance: true,
    // Column 2
    itemDetails: false,
    description: false,
    paymentStatus: false,
    orderNumber: false,
    phone: false,
    paymentBreakup: false,
    gstin: true, // checked in screenshot
    includeChart: false, // AI predictive sales trend chart
  });

  // Email PDF modal state
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState(reportTitle);
  const [toastMsg, setToastMsg] = useState('');

  const triggerToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  // Visible columns based on selected options in logical order matching screenshot
  const visibleColumns = useMemo(() => {
    const cols = [];
    if (printOptions.date) cols.push({ id: 'date', label: 'DATE', align: 'left' });
    if (printOptions.invoiceNo) cols.push({ id: 'invoiceNo', label: 'INVOICE NO.', align: 'left' });
    if (printOptions.orderNumber) cols.push({ id: 'orderNumber', label: 'ORDER NUMBER', align: 'left' });
    if (printOptions.partyName) cols.push({ id: 'partyName', label: 'PARTY NAME', align: 'left' });
    if (printOptions.phone) cols.push({ id: 'phone', label: "PARTY'S PHONE NO.", align: 'left' });
    if (printOptions.gstin) cols.push({ id: 'gstin', label: 'GSTIN', align: 'left' });
    if (printOptions.itemDetails) cols.push({ id: 'itemDetails', label: 'ITEM DETAILS', align: 'left' });
    if (printOptions.description) cols.push({ id: 'description', label: 'DESCRIPTION', align: 'left' });
    if (printOptions.total) cols.push({ id: 'total', label: 'TOTAL', align: 'right' });
    if (printOptions.paymentType) cols.push({ id: 'paymentType', label: 'PAYMENT TYPE', align: 'center' });
    if (printOptions.paymentBreakup) cols.push({ id: 'paymentBreakup', label: 'PAYMENT BREAKUP', align: 'left' });
    if (printOptions.received) cols.push({ id: 'received', label: 'RECEIVED / PAID', align: 'right' });
    if (printOptions.balance) cols.push({ id: 'balance', label: 'BALANCE DUE', align: 'right' });
    if (printOptions.paymentStatus) cols.push({ id: 'paymentStatus', label: 'PAYMENT STATUS', align: 'center' });
    return cols;
  }, [printOptions]);

  // State to toggle visual sales prediction chart in preview & PDF
  const [showTrendChart, setShowTrendChart] = useState(true);

  // Page orientation: always default to landscape to ensure wide fit for all columns
  const [pageOrientation, setPageOrientation] = useState('landscape');

  // Reset to 'options' step whenever modal opens, always defaulting to landscape & compact mode
  useEffect(() => {
    if (isOpen) {
      setStep('options');
      // setShowTrendChart(printOptions.includeChart ?? true);
      setPageOrientation('landscape');
    }
  }, [isOpen]);

  const toggleOption = (key) => {
    setPrintOptions((prev) => {
      const updated = {
        ...prev,
        [key]: !prev[key],
      };
      // if (key === 'includeChart') {
      //   setShowTrendChart(updated.includeChart);
      // }
      return updated;
    });
  };

  // Total amount calculation
  const totalSaleAmount = useMemo(() => {
    if (totalAmount !== undefined && totalAmount !== null) {
      return Number(totalAmount);
    }
    if (!isOpen) return 0; // nothing is shown while closed; a busy list has 13k+ rows
    return records.reduce((sum, row) => {
      const val = row.total ?? row.totalAmount ?? row.amount ?? 0;
      return sum + Number(val || 0);
    }, 0);
  }, [records, totalAmount, isOpen]);

  // Compute visual trend points from real records
  const trendPrediction = useMemo(() => {
    if (!isOpen || !records || records.length === 0) return null;
    const valid = records
      .map((r, i) => {
        let label = r.date ? String(r.date).split(',')[0].trim() : `Inv #${i + 1}`;
        if (/^\d{1,2}[/-]\d{1,2}/.test(label)) {
          const parts = label.split(/[/-]/);
          const day = parts[0];
          const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
          const mIdx = parseInt(parts[1], 10) - 1;
          if (mIdx >= 0 && mIdx < 12) {
            label = `${day} ${months[mIdx]}`;
          }
        }
        return {
          idx: i + 1,
          date: label,
          amount: Number(r.total ?? r.totalAmount ?? r.amount ?? 0),
        };
      })
      .filter((r) => r.amount > 0);

    if (valid.length === 0) return null;

    const total = valid.reduce((s, r) => s + r.amount, 0);
    const avg = Math.round(total / valid.length);
    const maxAmt = Math.max(...valid.map((p) => p.amount), 1000);

    return {
      points: valid,
      total,
      avg,
      maxAmt,
    };
  }, [records, isOpen]);

  // Clean SVG vector chart generator for print & PDF
  const generateTrendChartSvg = (trend, width = 640, height = 170) => {
    if (!trend || !trend.points || trend.points.length === 0) return '';
    const padL = 55;
    const padR = 25;
    const padT = 20;
    const padB = 32;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const maxY = Math.ceil(trend.maxAmt * 1.25) || 100;
    const pts = trend.points;
    const stepX = pts.length > 1 ? plotW / (pts.length - 1) : plotW;

    const coords = pts.map((p, i) => {
      const x = padL + i * stepX;
      const y = padT + plotH - (p.amount / maxY) * plotH;
      return { ...p, x, y };
    });

    let actualPath = '';
    let actualArea = '';
    if (coords.length > 0) {
      actualPath = `M ${coords.map((c) => `${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' L ')}`;
      const firstX = coords[0].x.toFixed(1);
      const lastX = coords[coords.length - 1].x.toFixed(1);
      const bottomY = (padT + plotH).toFixed(1);
      actualArea = `${actualPath} L ${lastX} ${bottomY} L ${firstX} ${bottomY} Z`;
    }

    const gridLines = [0, 0.5, 1].map((pct) => {
      const y = (padT + plotH * (1 - pct)).toFixed(1);
      const val = Math.round(maxY * pct);
      const valLabel = val >= 1000 ? `₹${(val / 1000).toFixed(0)}k` : `₹${val}`;
      return `
        <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="3 3" stroke-width="1" />
        <text x="${padL - 6}" y="${Number(y) + 3}" text-anchor="end" font-size="9" fill="#64748b" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif">${valLabel}</text>
      `;
    }).join('');

    const xLabels = coords.map((c, i) => {
      if (coords.length > 7 && i % 2 !== 0 && i !== coords.length - 1) return '';
      return `
        <text x="${c.x.toFixed(1)}" y="${height - 10}" text-anchor="middle" font-size="9" fill="#64748b" font-weight="500" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif">
          ${escapeHtml(c.date)}
        </text>
      `;
    }).join('');

    const circles = coords.map((c) => `
      <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3.5" fill="#0284c7" stroke="#ffffff" stroke-width="1.5" />
    `).join('');

    return `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
          <defs>
            <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#0284c7" stop-opacity="0.32"/>
              <stop offset="100%" stop-color="#0284c7" stop-opacity="0.0"/>
            </linearGradient>
          </defs>
          ${gridLines}
          ${actualArea ? `<path d="${actualArea}" fill="url(#actualGrad)" />` : ''}
          ${actualPath ? `<path d="${actualPath}" fill="none" stroke="#0284c7" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />` : ''}
          ${circles}
          ${xLabels}
        </svg>
    `;
  };

  // Value formatting helper for each cell
  const getCellValue = (colId, row) => {
    switch (colId) {
      case 'date':
        return row.date || '-';
      case 'invoiceNo':
        return row.docNo || row.invoiceNo || row.invoiceNum || row.id || '-';
      case 'orderNumber':
        return row.orderNo || row.orderNumber || row.poNo || '-';
      case 'partyName':
        return row.party || row.customerName || row.partyName || '-';
      case 'phone':
        return row.phone || row.mobileNumber || row.partyPhone || '-';
      case 'gstin':
        return row.gstin || row.partyGstin || '-';
      case 'itemDetails':
        if (Array.isArray(row.items) && row.items.length > 0) {
          return row.items.map((it) => `${it.name || it.itemName || 'Item'} (${it.quantity || it.qty || 1})`).join(', ');
        }
        return row.itemsCount ? `${row.itemsCount} items` : '-';
      case 'description':
        return row.description || row.notes || '-';
      case 'total': {
        const val = row.total ?? row.totalAmount ?? row.amount;
        if (val === undefined || val === null || val === '') return '';
        return `₹ ${Number(val).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      }
      case 'paymentType':
        return row.paymentType || row.paymentMode || 'Cash';
      case 'paymentBreakup':
        return row.paymentBreakup || (row.received ? `Rec: ₹${Number(row.received).toLocaleString('en-IN')}` : '-');
      case 'received': {
        const val = row.received ?? row.receivedAmount;
        if (val === undefined || val === null || val === '') return '';
        return `₹ ${Number(val).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      }
      case 'balance': {
        const val = row.balance ?? row.balanceAmount;
        if (val === undefined || val === null || val === '') return '';
        return `₹ ${Number(val).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      }
      case 'paymentStatus':
        return row.status || ((row.balance || 0) === 0 ? 'Paid' : 'Unpaid');
      default:
        return row[colId] || '-';
    }
  };

  /** The list as a report document: printed, previewed and saved with the firm's print settings. */
  // Built only while the dialog is open: closed, it is mounted under every list page (13k+ rows on a busy firm).
  const reportDoc = useMemo(
    () => (!isOpen ? null : {
      ...tableDocument({
        title: reportTitle,
        columns: visibleColumns.map(({ label, align }) => ({ label, align })),
        rows: records.map((row) => visibleColumns.map((col) => getCellValue(col.id, row))),
        summary: [{ label: 'Records', value: String(records.length) }, { label: 'Total', value: `₹ ${totalSaleAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` }],
        figureSvg: showTrendChart && trendPrediction ? generateTrendChartSvg(trendPrediction, pageOrientation === 'landscape' ? 1000 : 640) : '',
      }),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isOpen, reportTitle, visibleColumns, records, totalSaleAmount, showTrendChart, trendPrediction, pageOrientation],
  );
  const printing = useMemo(() => ({ orientation: pageOrientation === 'landscape' ? 'Landscape' : 'Portrait' }), [pageOrientation]);
  const [layout, setLayout] = useState(null);

  useEffect(() => {
    if (!isOpen || step !== 'preview') return undefined;
    let cancelled = false;
    layoutReport(reportDoc, printing)
      .then((job) => {
        if (!cancelled) setLayout(job.layout);
      })
      .catch((err) => triggerToast(err?.message || 'The preview could not be created.'));
    return () => {
      cancelled = true;
    };
  }, [isOpen, step, reportDoc, printing]);

  // 1. Print
  const handlePrint = () => printReport(reportDoc, printing).catch((err) => triggerToast(err?.message || 'The list could not be printed.'));

  // 2. Open PDF in a new tab (opened first, while the click still allows it)
  const handleOpenPdf = async () => {
    const tab = window.open('', '_blank');
    try {
      const { blob, fileName } = await createReportPdf(reportDoc, printing);
      if (tab && !tab.closed) tab.location.href = URL.createObjectURL(blob);
      else saveBlob(blob, fileName);
    } catch (err) {
      tab?.close?.();
      triggerToast(err?.message || 'The PDF could not be created.');
    }
  };

  // 3. Save PDF
  const handleSavePdf = async () => {
    try {
      const { blob, fileName } = await createReportPdf(reportDoc, printing);
      saveBlob(blob, fileName);
      triggerToast(`${fileName} downloaded`);
      return true;
    } catch (err) {
      triggerToast(err?.message || 'The PDF could not be created.');
      return false;
    }
  };

  // 4. Email PDF
  const handleSendEmail = async (e) => {
    e?.preventDefault();
    if (!emailTo.trim()) {
      triggerToast('Please enter an email address');
      return;
    }
    // A mail link cannot carry a file: the PDF is saved first so it can be attached.
    if (!(await handleSavePdf())) return;
    const bodyText = `Dear Customer,\n\nPlease find the ${reportTitle} attached.\nTotal: ₹ ${totalSaleAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n\nThank you`;
    const mailtoUrl = `mailto:${encodeURIComponent(emailTo)}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(bodyText)}`;
    window.location.href = mailtoUrl;

    setIsEmailModalOpen(false);
    triggerToast('PDF downloaded. Attach it to the email that just opened.');
  };

  if (!isOpen) return null;

  return (
    <>
      {/* ================= STEP 1: SELECT PRINT OPTIONS MODAL ================= */}
      {step === 'options' && (
        <div className="fixed inset-0 z-[99999] bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[480px] overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 flex items-center justify-between border-b border-slate-100">
              <h2 className="text-xl font-bold text-slate-800 tracking-tight">
                Select Print Options
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5 stroke-[2.2]" />
              </button>
            </div>

            {/* Checkbox Options Body (2 Columns) */}
            <div className="px-6 py-6">
              <div className="grid grid-cols-2 gap-x-8 gap-y-4">
                {/* Left Column */}
                <div className="flex flex-col space-y-4">
                  {[
                    { key: 'date', label: 'Date' },
                    { key: 'invoiceNo', label: 'Invoice No.' },
                    { key: 'partyName', label: 'Party Name' },
                    { key: 'total', label: 'Total' },
                    { key: 'paymentType', label: 'Payment Type' },
                    { key: 'received', label: 'Received/Paid' },
                    { key: 'balance', label: 'Balance Due' },
                  ].map((item) => {
                    const isChecked = !!printOptions[item.key];
                    return (
                      <label
                        key={item.key}
                        className="flex items-center gap-3 cursor-pointer select-none group"
                      >
                        <div
                          onClick={() => toggleOption(item.key)}
                          className={`w-5 h-5 rounded flex items-center justify-center transition-colors cursor-pointer ${
                            isChecked
                              ? 'bg-[#1890ff] text-white shadow-xs'
                              : 'border-2 border-slate-300 hover:border-slate-400 bg-white'
                          }`}
                        >
                          {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </div>
                        <span
                          onClick={() => toggleOption(item.key)}
                          className="text-sm font-medium text-slate-700 group-hover:text-slate-900 transition-colors"
                        >
                          {item.label}
                        </span>
                      </label>
                    );
                  })}
                </div>

                {/* Right Column */}
                <div className="flex flex-col space-y-4">
                  {[
                    { key: 'itemDetails', label: 'Item Details' },
                    { key: 'description', label: 'Description' },
                    { key: 'paymentStatus', label: 'Payment Status' },
                    { key: 'orderNumber', label: 'Order Number' },
                    { key: 'phone', label: "Party's Phone No." },
                    { key: 'paymentBreakup', label: 'Show Payment Breakup' },
                    { key: 'gstin', label: "Party's GSTIN" },
                  ].map((item) => {
                    const isChecked = !!printOptions[item.key];
                    return (
                      <label
                        key={item.key}
                        className="flex items-center gap-3 cursor-pointer select-none group"
                      >
                        <div
                          onClick={() => toggleOption(item.key)}
                          className={`w-5 h-5 rounded flex items-center justify-center transition-colors cursor-pointer ${
                            isChecked
                              ? 'bg-[#1890ff] text-white shadow-xs'
                              : 'border-2 border-slate-300 hover:border-slate-400 bg-white'
                          }`}
                        >
                          {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </div>
                        <span
                          onClick={() => toggleOption(item.key)}
                          className="text-sm font-medium text-slate-700 group-hover:text-slate-900 transition-colors"
                        >
                          {item.label}
                        </span>
                      </label>
                    );
                  })}

                  {/* <label className="flex items-center gap-3 cursor-pointer select-none group pt-2 border-t border-slate-100">
                    <div
                      onClick={() => toggleOption('includeChart')}
                      className={`w-5 h-5 rounded flex items-center justify-center transition-colors cursor-pointer ${
                        printOptions.includeChart
                          ? 'bg-[#7c3aed] text-white shadow-xs'
                          : 'border-2 border-slate-300 hover:border-slate-400 bg-white'
                      }`}
                    >
                      {printOptions.includeChart && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </div>
                    <span
                      onClick={() => toggleOption('includeChart')}
                      className="text-sm font-semibold text-purple-900 group-hover:text-purple-700 transition-colors flex items-center gap-1.5"
                    >
                      <TrendingUp className="w-3.5 h-3.5 text-purple-600" />
                      Include Trend Chart
                    </span>
                  </label> */}
                </div>
              </div>
            </div>

            {/* Modal Footer with Red "Get Print" button */}
            <div className="px-6 pb-6 pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setPageOrientation('landscape');
                              setStep('preview');
                }}
                className="bg-theme-purple hover:bg-theme-purple text-white font-bold text-sm px-7 py-2.5 rounded-full shadow-md hover:shadow-lg transition active:scale-95 cursor-pointer"
              >
                Get Print
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= STEP 2: PREVIEW MODAL ================= */}
      {step === 'preview' && (
        <div className="fixed inset-0 z-[99999] bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 lg:p-5 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-[98vw] 2xl:max-w-[1680px] xl:max-w-[1480px] h-[95vh] flex flex-col overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150">
            {/* Preview Modal Header */}
            <div className="px-5 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white shrink-0">
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                <h3 className="text-base font-bold text-slate-800">Preview</h3>
                <button
                  type="button"
                  onClick={() => setStep('options')}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                >
                  ← Edit Print Options
                </button>

                <div className="h-4 w-px bg-slate-200 hidden sm:block" />

                {/* Orientation Selector */}
                <div className="inline-flex items-center rounded-lg border border-slate-200 p-0.5 bg-slate-100 text-xs">
                  <button
                    type="button"
                    onClick={() => setPageOrientation('portrait')}
                    className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer flex items-center gap-1.5 ${
                      pageOrientation === 'portrait'
                        ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                    title="Portrait layout"
                  >
                    <span>📄 Portrait</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPageOrientation('landscape')}
                    className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer flex items-center gap-1.5 ${
                      pageOrientation === 'landscape'
                        ? 'bg-white text-blue-700 shadow-2xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                    title="Landscape layout (ideal for wide tables)"
                  >
                    <span>📑 Landscape</span>
                    {visibleColumns.length > 7 && (
                      <span className="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.2 rounded-full font-bold">
                        Fit All
                      </span>
                    )}
                  </button>
                </div>

                {trendPrediction && (
                  <button
                    type="button"
                    onClick={() => setShowTrendChart(!showTrendChart)}
                    className={`text-xs px-2.5 py-1 rounded-lg font-medium flex items-center gap-1.5 transition cursor-pointer border ${
                      showTrendChart
                        ? 'bg-sky-50 text-sky-700 border-sky-200'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <TrendingUp className="w-3.5 h-3.5 text-sky-600" />
                    <span>Sales Trend: {showTrendChart ? 'ON' : 'OFF'}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400 hidden md:inline">
                  {visibleColumns.length} columns • {records.length} records
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                  title="Close"
                >
                  <X className="w-4 h-4 stroke-[2.2]" />
                </button>
              </div>
            </div>

            {/* Pages, exactly as printed */}
            <div className="flex-1 overflow-auto bg-slate-200/60 p-3 sm:p-5">
              {layout ? <DocumentPages layout={layout} /> : <p className="text-center text-sm text-slate-500 p-8" role="status">Preparing the preview…</p>}
            </div>

            {/* Preview Modal Footer with 5 Action Buttons */}
            <div className="px-6 py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleOpenPdf}
                className="border border-[#e11d48] text-[#e11d48] hover:bg-rose-50 px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center gap-1.5 shadow-2xs"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open PDF</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="border border-[#e11d48] text-[#e11d48] hover:bg-rose-50 px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center gap-1.5 shadow-2xs"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>

              <button
                type="button"
                onClick={handleSavePdf}
                className="border border-[#e11d48] text-[#e11d48] hover:bg-rose-50 px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center gap-1.5 shadow-2xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Save PDF</span>
              </button>

              <button
                type="button"
                onClick={() => setIsEmailModalOpen(true)}
                className="border border-[#e11d48] text-[#e11d48] hover:bg-rose-50 px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition flex items-center gap-1.5 shadow-2xs"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Email PDF</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="bg-[#dc2626] hover:bg-[#b91c1c] text-white px-6 py-1.5 rounded-full text-xs font-semibold shadow-sm hover:shadow transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= EMAIL PDF MODAL ================= */}
      {isEmailModalOpen && (
        <div className="fixed inset-0 z-[100000] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-100">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6 border border-slate-100 space-y-4 animate-in zoom-in-95 duration-100">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Mail className="w-5 h-5 text-rose-600" />
                <h3 className="text-base font-bold text-slate-800">Email {reportTitle}</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEmailModalOpen(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4 stroke-[2.2]" />
              </button>
            </div>

            <form onSubmit={handleSendEmail} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Recipient Email <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  placeholder="client@example.com"
                  value={emailTo}
                  onChange={(e) => setEmailTo(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Subject
                </label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
                />
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-[11px] text-slate-600 space-y-1">
                <p><strong>Attachment:</strong> {reportTitle} (PDF)</p>
                <p><strong>Total Amount:</strong> ₹ {totalSaleAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
                <p><strong>Items:</strong> {records.length} transactions included</p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEmailModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-semibold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#dc2626] hover:bg-[#b91c1c] text-white rounded-lg text-xs font-semibold shadow-sm transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Report</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-[100001] bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2 border border-slate-700 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span>{toastMsg}</span>
        </div>
      )}
    </>
  );
}
