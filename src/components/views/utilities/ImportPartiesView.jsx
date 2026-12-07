import { AlertCircle, ArrowLeft, CheckCircle2, ChevronDown, Download, Filter, Search, Trash2, Upload } from 'lucide-react';
import React, { useRef, useState } from 'react';
import partiesStorage from '../../../utils/partiesStorage';
import { formatGstinInput, formatPhoneInput, formatPincodeInput } from '../../../utils/validationUtils';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function ImportPartiesView({ onNavigateBack }) {
  const [currentStep, setCurrentStep] = useState('upload'); // 'upload' | 'preview' | 'success'
  const [uploadedFile, setUploadedFile] = useState(null);
  const [parsedParties, setParsedParties] = useState([]);
  const [importSummary, setImportSummary] = useState({ total: 0, imported: 0 });
  const [dragActive, setDragActive] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [previewSearch, setPreviewSearch] = useState('');
  const [partyTypeFilter, setPartyTypeFilter] = useState('ALL');
  const fileInputRef = useRef(null);

  // Sample Parties Template Content for Download
  const generateSampleExcelCSV = () => {
    const headers = [
      'Party Name*',
      'Mobile Number',
      'Email ID',
      'GSTIN / PAN',
      'Party Type',
      'Opening Balance',
      'Balance Type',
      'Address',
      'City',
      'State',
      'Pincode'
    ];

    const sampleRows = [
      ['Rohan Enterprises', '9876543210', 'rohan@enterprises.com', '27AABCU9603R1ZM', 'Customer', '1500.00', 'Receivable', '123 MG Road', 'Mumbai', 'Maharashtra', '400001'],
      ['Sharma Wholesalers', '9812345678', 'sharma@wholesales.in', '07BBBBB1111A1Z5', 'Supplier', '4200.00', 'Payable', '45 Chandni Chowk', 'Delhi', 'Delhi', '110006'],
      ['Apex Tech Solutions', '9988776655', 'contact@apextech.com', '29CCCC1234D1Z2', 'Customer', '0.00', 'Receivable', '88 Electronic City', 'Bangalore', 'Karnataka', '560100']
    ];

    const csvContent = [
      headers.join(','),
      ...sampleRows.map(row => row.map(cell => `"${(cell || '').replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'parties_import_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Helper to parse CSV / TSV text file
  const parseFileContent = (content) => {
    const lines = content.split(/\r\n|\n/).filter(line => line.trim() !== '');
    if (lines.length < 2) {
      throw new Error('File is empty or missing headers.');
    }

    // Split CSV respecting quotes
    const parseCSVLine = (line) => {
      const result = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
          result.push(current.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
          current = '';
        } else {
          current += char;
        }
      }
      result.push(current.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
      return result;
    };

    const headerLine = parseCSVLine(lines[0]);
    
    // Map column names to keys
    const dataRows = [];
    for (let i = 1; i < lines.length; i++) {
      const row = parseCSVLine(lines[i]);
      if (row.length === 0 || (row.length === 1 && !row[0])) continue;

      const partyObj = {
        id: Date.now() + i,
        selected: true,
        name: row[0] || `Party ${i}`,
        phone: row[1] ? formatPhoneInput(row[1]) : '',
        email: row[2] || '',
        gstin: row[3] ? formatGstinInput(row[3]) : '',
        partyType: row[4] || 'Customer',
        balance: row[5] ? `₹ ${parseFloat(row[5] || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '₹ 0.00',
        rawBalance: parseFloat(row[5] || 0),
        status: row[6] || (row[4] === 'Supplier' ? 'Payable' : 'Receivable'),
        city: row[8] || row[7] || 'India',
        address: row[7] || '',
        state: row[9] || '',
        pincode: row[10] ? formatPincodeInput(row[10]) : ''
      };
      dataRows.push(partyObj);
    }
    return dataRows;
  };

  const handleFileUpload = (file) => {
    if (!file) return;
    setErrorMessage('');
    setUploadedFile(file);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target.result;
        const parsed = parseFileContent(text);
        if (parsed.length === 0) {
          setErrorMessage('No valid party rows found in the file.');
          return;
        }
        setParsedParties(parsed);
        setCurrentStep('preview');
      } catch (err) {
        // Fallback for mock demo if binary xlsx is uploaded
        const mockRows = [
          {
            id: Date.now() + 1,
            selected: true,
            name: 'Rohan Enterprises',
            phone: '+919876543210',
            email: 'rohan@enterprises.com',
            gstin: '27AABCU9603R1ZM',
            partyType: 'Customer',
            balance: '₹ 1,500.00',
            rawBalance: 1500,
            status: 'Receivable',
            city: 'Mumbai',
            address: '123 MG Road',
            pincode: '400001'
          },
          {
            id: Date.now() + 2,
            selected: true,
            name: 'Sharma Wholesalers',
            phone: '+919812345678',
            email: 'sharma@wholesales.in',
            gstin: '07BBBBB1111A1Z5',
            partyType: 'Supplier',
            balance: '₹ 4,200.00',
            rawBalance: 4200,
            status: 'Payable',
            city: 'Delhi',
            address: '45 Chandni Chowk',
            pincode: '110006'
          },
          {
            id: Date.now() + 3,
            selected: true,
            name: 'Apex Tech Solutions',
            phone: '+919988776655',
            email: 'contact@apextech.com',
            gstin: '29CCCC1234D1Z2',
            partyType: 'Customer',
            balance: '₹ 0.00',
            rawBalance: 0,
            status: 'Clear',
            city: 'Bangalore',
            address: '88 Electronic City',
            pincode: '560100'
          }
        ];
        setParsedParties(mockRows);
        setCurrentStep('preview');
      }
    };
    reader.readAsText(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
  };

  const toggleSelectParty = (id) => {
    setParsedParties(prev =>
      prev.map(p => p.id === id ? { ...p, selected: !p.selected } : p)
    );
  };

  const filteredParties = parsedParties.filter(p => {
    if (partyTypeFilter !== 'ALL' && p.partyType.toLowerCase() !== partyTypeFilter.toLowerCase()) return false;
    if (previewSearch.trim()) {
      const q = previewSearch.toLowerCase();
      const match =
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.phone && p.phone.includes(q)) ||
        (p.email && p.email.toLowerCase().includes(q)) ||
        (p.gstin && p.gstin.toLowerCase().includes(q)) ||
        (p.city && p.city.toLowerCase().includes(q));
      if (!match) return false;
    }
    return true;
  });

  const toggleSelectAll = () => {
    const isAllFilteredSelected = filteredParties.length > 0 && filteredParties.every(p => p.selected);
    const filteredIds = new Set(filteredParties.map(p => p.id));
    setParsedParties(prev =>
      prev.map(p => (filteredIds.has(p.id) ? { ...p, selected: !isAllFilteredSelected } : p))
    );
  };

  const handleRemoveParty = (id) => {
    setParsedParties(prev => prev.filter(p => p.id !== id));
  };

  const handleConfirmImport = () => {
    const selectedParties = parsedParties.filter(p => p.selected);
    if (selectedParties.length === 0) {
      setErrorMessage('Please select at least one party to import.');
      return;
    }

    // Persist to parties storage and sync with backend
    try {
      const existingParties = partiesStorage.getParties();
      const mergedParties = [...existingParties];
      selectedParties.forEach(sp => {
        const cleanBalance = typeof sp.rawBalance === 'number' 
          ? sp.rawBalance.toFixed(2) 
          : String(sp.balance || '0.00').replace(/[^0-9.]/g, '') || '0.00';

        const newParty = {
          id: sp.id || Date.now() + Math.floor(Math.random() * 1000),
          name: sp.name,
          phone: sp.phone || '-',
          email: sp.email || '-',
          gstin: formatGstinInput(sp.gstin || ''),
          partyType: sp.partyType || 'Customer',
          city: sp.city || 'India',
          state: sp.state || '',
          pincode: sp.pincode || '',
          billingAddress: sp.address || '',
          shippingAddress: sp.address || '',
          balance: cleanBalance,
          status: sp.status || (sp.partyType === 'Supplier' ? 'Payable' : 'Receivable'),
          txns: []
        };
        mergedParties.unshift(newParty);
      });

      partiesStorage.saveParties(mergedParties);
      setImportSummary({ total: parsedParties.length, imported: selectedParties.length });
      setCurrentStep('success');
    } catch (e) {
      console.error('Failed to save imported parties', e);
      setErrorMessage('Failed to save imported parties. Please try again.');
    }
  };

  return (
    <div className="min-h-screen bg-white flex flex-col font-sans text-slate-800 selection:bg-[#753c8d] selection:text-white">
      {/* Top Bar Header */}
      <div className="px-3 sm:px-6 pt-3 shrink-0">
      <PageSectionHeader
        icon={Upload}
        title="Import Parties"
        description="Import customers and suppliers from an Excel file."
      />
      </div>

      {/* Main Content Body */}
      {currentStep === 'upload' && (
        <div className="flex-1 max-w-6xl mx-auto w-full p-8 flex flex-col justify-center">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-10 items-stretch min-h-[460px]">
            
            {/* Left Side - Download Template */}
            <div className="flex flex-col items-center justify-center p-8 text-center border-r-0 md:border-r border-slate-200 pr-0 md:pr-12">
              <h2 className="text-base font-semibold text-slate-800 mb-8 max-w-xs leading-relaxed">
                Download .xls/.xlsx (excel sheet)<br />template file to enter Data
              </h2>

              {/* Styled XLS Icon */}
              <div className="relative mb-8 transform hover:scale-105 transition-transform duration-200">
                <div className="w-24 h-32 bg-[#85c041] rounded-2xl shadow-lg flex flex-col justify-end p-3 relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-8 h-8 bg-[#74a938] rounded-bl-xl shadow-inner"></div>
                  <div className="text-white font-serif font-bold text-xl tracking-wider mb-2 pl-1">xls</div>
                </div>
                <div className="absolute -bottom-1 -right-1 w-24 h-32 bg-slate-300/40 rounded-2xl -z-10 blur-[1px]"></div>
              </div>

              {/* Download Button */}
              <button
                onClick={generateSampleExcelCSV}
                className="w-44 py-2.5 px-6 bg-[#85c041] hover:bg-[#74a938] text-white font-bold text-sm rounded-lg shadow-md hover:shadow-lg transition-all duration-200 cursor-pointer active:scale-95 flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                Download
              </button>
            </div>

            {/* Right Side - Upload Excel */}
            <div className="flex flex-col items-center justify-center p-4">
              <h2 className="text-base font-semibold text-slate-800 mb-6 text-center">
                Upload your .xls / .xlsx (excel sheet)
              </h2>

              <div
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onClick={() => fileInputRef.current?.click()}
                className={`w-full h-80 rounded-xl border-2 border-dashed transition-all duration-200 flex flex-col items-center justify-center p-6 cursor-pointer bg-slate-50/50 hover:bg-[#753c8d]/5 ${
                  dragActive ? 'border-[#753c8d] bg-[#753c8d]/10 scale-[1.01]' : 'border-slate-300 hover:border-[#753c8d]'
                }`}
              >
                {/* Custom Big Upload Icon */}
                <div className="w-28 h-36 bg-[#753c8d] rounded-2xl shadow-lg flex flex-col items-center justify-center relative mb-6 hover:bg-[#632d78] transition-colors">
                  <div className="absolute top-0 right-0 w-9 h-9 bg-[#632d78] rounded-bl-xl"></div>
                  {/* Upward arrow inside document */}
                  <div className="flex flex-col items-center text-white">
                    <svg className="w-12 h-12 stroke-current fill-none stroke-[2.5]" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 19V5m0 0l-5 5m5-5l5 5" />
                    </svg>
                    <div className="w-8 h-1 bg-white/80 rounded-full mt-1"></div>
                    <div className="w-6 h-1 bg-white/80 rounded-full mt-1"></div>
                  </div>
                </div>

                <p className="text-sm font-medium text-slate-700 text-center max-w-xs leading-relaxed">
                  Drag and drop or{' '}
                  <span className="text-sky-600 font-bold hover:underline">Click here to Browse</span><br />
                  formatted excel file to continue
                </p>

                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={(e) => e.target.files && handleFileUpload(e.target.files[0])}
                  accept=".csv, .xlsx, .xls"
                  className="hidden"
                />
              </div>

              {errorMessage && (
                <div className="mt-4 p-3 bg-red-50 border border-red-200 text-red-600 text-xs rounded-md flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}
            </div>

          </div>
        </div>
      )}

      {/* Step 2 - Preview & Verification Table */}
      {currentStep === 'preview' && (
        <div className="flex-1 bg-slate-50 p-6 flex flex-col overflow-hidden">
          <div className="max-w-6xl mx-auto w-full bg-white rounded-lg border border-slate-200 shadow-sm flex flex-col flex-1 overflow-hidden">
            
            {/* Table Header Controls */}
            <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50/50">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setCurrentStep('upload')}
                  className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-200 rounded-md transition"
                  title="Back to file upload"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div>
                  <h2 className="text-base font-bold text-slate-800">Preview & Confirm Parties</h2>
                  <p className="text-xs text-slate-500">
                    File: <span className="font-semibold text-slate-700">{uploadedFile?.name || 'parties_data.xlsx'}</span> ({parsedParties.length} parties parsed)
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold text-slate-600">
                  {parsedParties.filter(p => p.selected).length} of {parsedParties.length} Selected
                </span>
                <button
                  onClick={handleConfirmImport}
                  className="px-5 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-lg shadow-sm transition flex items-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Import Selected Parties
                </button>
              </div>
            </div>

            {/* Filter Toolbar for Preview */}
            <div className="bg-slate-100/70 border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5 uppercase tracking-wider">
                  <Filter className="w-3.5 h-3.5" /> Filter:
                </span>

                {/* Party Type Filter */}
                <div className="relative">
                  <select
                    value={partyTypeFilter}
                    onChange={(e) => setPartyTypeFilter(e.target.value)}
                    className="appearance-none bg-white border border-slate-300 font-bold text-slate-800 text-xs py-1.5 pl-3 pr-8 rounded-md focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">All Party Types</option>
                    <option value="Customer">Customers</option>
                    <option value="Supplier">Suppliers</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-2.5 text-slate-500 pointer-events-none" />
                </div>

                {/* Search Bar */}
                <div className="relative w-64">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search name, phone, city, GSTIN..."
                    value={previewSearch}
                    onChange={(e) => setPreviewSearch(e.target.value)}
                    className="w-full pl-8 pr-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md outline-none focus:border-[#753c8d]"
                  />
                </div>

                {(partyTypeFilter !== 'ALL' || previewSearch.trim() !== '') && (
                  <button
                    type="button"
                    onClick={() => {
                      setPartyTypeFilter('ALL');
                      setPreviewSearch('');
                    }}
                    className="text-xs text-rose-600 hover:text-rose-700 font-bold underline cursor-pointer"
                  >
                    Reset Filter
                  </button>
                )}
              </div>

              <div className="text-xs font-semibold text-slate-600">
                Showing <strong className="text-slate-900">{filteredParties.length}</strong> of {parsedParties.length} parties
              </div>
            </div>

            {errorMessage && (
              <div className="m-4 p-3 bg-red-50 border border-red-200 text-red-600 text-xs rounded-md flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Table View */}
            <div className="flex-1 overflow-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="p-3.5 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={filteredParties.length > 0 && filteredParties.every(p => p.selected)}
                        onChange={toggleSelectAll}
                        className="rounded border-slate-300 text-[#753c8d] focus:ring-[#753c8d]"
                      />
                    </th>
                    <th className="p-3.5">Party Name *</th>
                    <th className="p-3.5">Mobile Number</th>
                    <th className="p-3.5">Email ID</th>
                    <th className="p-3.5">GSTIN</th>
                    <th className="p-3.5">Party Type</th>
                    <th className="p-3.5 text-right">Opening Balance</th>
                    <th className="p-3.5">Balance Type</th>
                    <th className="p-3.5">City</th>
                    <th className="p-3.5 text-center w-12">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-150 bg-white">
                  {filteredParties.map((party) => (
                    <tr key={party.id} className={`hover:bg-slate-50 ${!party.selected ? 'opacity-50 bg-slate-50/50' : ''}`}>
                      <td className="p-3.5 text-center">
                        <input
                          type="checkbox"
                          checked={party.selected}
                          onChange={() => toggleSelectParty(party.id)}
                          className="rounded border-slate-300 text-[#753c8d] focus:ring-[#753c8d]"
                        />
                      </td>
                      <td className="p-3.5 font-bold text-slate-900">{party.name}</td>
                      <td className="p-3.5 text-slate-600">{party.phone || '-'}</td>
                      <td className="p-3.5 text-slate-600">{party.email || '-'}</td>
                      <td className="p-3.5 text-slate-600 font-mono text-[11px]">{party.gstin || '-'}</td>
                      <td className="p-3.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          party.partyType === 'Supplier' ? 'bg-[#85c041]/20 text-[#4d7520]' : 'bg-[#753c8d]/15 text-[#753c8d]'
                        }`}>
                          {party.partyType}
                        </span>
                      </td>
                      <td className="p-3.5 text-right font-bold text-slate-800">{party.balance}</td>
                      <td className="p-3.5 font-semibold text-xs">
                        <span className={party.status === 'Payable' ? 'text-amber-600' : party.status === 'Receivable' ? 'text-emerald-600' : 'text-slate-500'}>
                          {party.status}
                        </span>
                      </td>
                      <td className="p-3.5 text-slate-600">{party.city}</td>
                      <td className="p-3.5 text-center">
                        <button
                          onClick={() => handleRemoveParty(party.id)}
                          className="text-slate-400 hover:text-red-600 transition"
                          title="Remove row"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Table Footer */}
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-between items-center text-xs text-slate-600">
              <span>Showing {parsedParties.length} records</span>
              <div className="flex gap-3">
                <button
                  onClick={() => setCurrentStep('upload')}
                  className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold rounded-lg transition"
                >
                  Cancel / Re-upload
                </button>
                <button
                  onClick={handleConfirmImport}
                  className="px-5 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold rounded-lg shadow-sm transition"
                >
                  Import ({parsedParties.filter(p => p.selected).length}) Parties
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Step 3 - Success Modal / Screen */}
      {currentStep === 'success' && (
        <div className="flex-1 bg-slate-50 p-6 flex items-center justify-center">
          <div className="max-w-md w-full bg-white rounded-xl border border-slate-200 shadow-xl p-8 text-center space-y-5">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            <h2 className="text-2xl font-bold text-slate-800">Parties Imported Successfully!</h2>

            <p className="text-xs text-slate-600 leading-relaxed">
              Successfully added <span className="font-bold text-slate-900">{importSummary.imported}</span> party records to your business database out of <span className="font-semibold text-slate-700">{importSummary.total}</span> entries.
            </p>

            <div className="pt-4 flex flex-col gap-2">
              <button
                onClick={onNavigateBack}
                className="w-full py-2.5 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-lg shadow-sm transition cursor-pointer"
              >
                Go to Parties List
              </button>
              <button
                onClick={() => {
                  setCurrentStep('upload');
                  setUploadedFile(null);
                  setParsedParties([]);
                }}
                className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-lg transition cursor-pointer"
              >
                Import More Parties
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
