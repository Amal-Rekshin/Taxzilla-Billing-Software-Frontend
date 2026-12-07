import { ArrowRight, Building2, ChevronDown, X, Store } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { formatPhoneInput, getPhoneMaxLength } from '../../../utils/validationUtils';
import DocumentPages from '../../../documents/DocumentPages';
import { standardPrintConfig } from '../../../utils/printConfigurationResolver';
import { sampleRecord } from '../settings/print/previewRecords';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function SetUpBusinessView({ onNavigateBack }) {
  const [companyName, setCompanyName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [businessCategory, setBusinessCategory] = useState('');
  const [zoomScale, setZoomScale] = useState(0.85);
  const sample = useMemo(() => sampleRecord('sale'), []);
  const config = useMemo(() => ({ ...standardPrintConfig('sale'), companyName: companyName || 'Your Company Name', phoneText: phoneNumber }), [companyName, phoneNumber]);

  return (
    <div className="flex-1 bg-white font-sans flex flex-col h-full overflow-hidden select-none">
      {/* Top Header Bar */}
      <div className="px-3 sm:px-6 pt-3 shrink-0">
      <PageSectionHeader
        icon={Store}
        title="Set Up My Business on"
        badge={<>
          {' '}
            <span className="text-[#EF4444] inline-flex items-center gap-1">
              <span className="text-theme-purple">Taxzilla</span>
            </span>
        </>}
        description="Get your business set up on Taxzilla in a few guided steps."
        actions={<>
        <button
          type="button"
          onClick={onNavigateBack}
          className="text-slate-400 hover:text-slate-700 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
        </>}
        className="shrink-0"
      />
      </div>

      {/* Main Content Split Screen (Scrollable at high zoom) */}
      <div className="flex-1 flex flex-col xl:flex-row overflow-y-auto p-4 md:p-6 gap-6 bg-slate-50/50">
        {/* Left Side: Business Details Form */}
        <div className="w-full xl:w-1/2 bg-white rounded-xl border border-slate-200 shadow-2xs p-5 md:p-6 flex flex-col justify-between shrink-0">
          <div className="space-y-6">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <Building2 className="w-5 h-5 text-slate-700" />
              <h2 className="text-base font-extrabold text-slate-900">
                Enter Business Details
              </h2>
            </div>

            <div className="space-y-4">
              {/* Company Name & Phone Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Company Name<span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full border border-sky-400 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:bg-white bg-sky-50/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Phone Number<span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    inputMode="tel"
                    placeholder="+91 Phone No. (or 10 digits)"
                    value={phoneNumber}
                    maxLength={getPhoneMaxLength(phoneNumber)}
                    onChange={(e) => setPhoneNumber(formatPhoneInput(e.target.value))}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              {/* Choose Business Category */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Choose Business Category<span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <select
                    value={businessCategory}
                    onChange={(e) => setBusinessCategory(e.target.value)}
                    className="w-full border border-sky-400 rounded-lg px-3 py-2.5 text-xs font-bold text-slate-800 bg-white appearance-none cursor-pointer outline-none"
                  >
                    <option value="" disabled>--Select--</option>
                    <option value="Accounting & CA">Accounting & CA</option>
                    <option value="Retail Store">Retail Store</option>
                    <option value="FMCG & Wholesale">FMCG & Wholesale</option>
                    <option value="Electronics & Mobiles">Electronics & Mobiles</option>
                    <option value="Textiles & Garments">Textiles & Garments</option>
                    <option value="Pharma & Healthcare">Pharma & Healthcare</option>
                    <option value="Services & Consulting">Services & Consulting</option>
                  </select>
                  <ChevronDown className="w-4 h-4 absolute right-3 top-3 text-sky-600 pointer-events-none" />
                </div>
              </div>
            </div>
          </div>

          {/* Form Bottom Actions */}
          <div className="pt-6 mt-6 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onNavigateBack}
              className="px-6 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs rounded-full transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => alert('Business details saved!')}
              className="px-8 py-2.5 bg-[#753c8d] hover:bg-[#632d78] text-white font-extrabold text-xs rounded-full shadow-md transition cursor-pointer flex items-center gap-1.5"
            >
              <span>Next</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right Side: Sample Tax Invoice Preview (Template 3 Model Only) */}
        <div className="w-full xl:w-1/2 bg-white rounded-xl border border-slate-200 shadow-2xs p-4 md:p-6 flex flex-col overflow-hidden min-h-[580px]">
          {/* Header Controls */}
          <div className="flex flex-wrap items-center justify-between pb-3 mb-3 border-b border-slate-200 gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-extrabold text-slate-800">
                Sample Tax Invoice
              </h2>
              <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-purple-100 text-[#753c8d]">
                Live Preview
              </span>
            </div>

            {/* Zoom Controls */}
            <div className="flex items-center bg-slate-100 rounded-lg p-0.5 text-[11px] font-bold">
              <button
                type="button"
                title="Zoom Out"
                onClick={() => setZoomScale((z) => Math.max(0.5, Math.round((z - 0.1) * 10) / 10))}
                className="px-2 py-1 hover:bg-white rounded transition text-slate-700 font-bold cursor-pointer"
              >
                −
              </button>
              <span className="px-1 text-[10px] text-slate-600 min-w-[34px] text-center font-mono font-bold">
                {Math.round(zoomScale * 100)}%
              </span>
              <button
                type="button"
                title="Zoom In"
                onClick={() => setZoomScale((z) => Math.min(1.2, Math.round((z + 0.1) * 10) / 10))}
                className="px-2 py-1 hover:bg-white rounded transition text-slate-700 font-bold cursor-pointer"
              >
                +
              </button>
              <button
                type="button"
                title="Fit to Window"
                onClick={() => setZoomScale(0.8)}
                className="px-2 py-1 hover:bg-white rounded transition text-slate-500 hover:text-slate-800 text-[10px] cursor-pointer"
              >
                Fit
              </button>
              <button
                type="button"
                title="Reset (100%)"
                onClick={() => setZoomScale(1)}
                className="px-2 py-1 hover:bg-white rounded transition text-slate-500 hover:text-slate-800 text-[10px] cursor-pointer"
              >
                100%
              </button>
            </div>
          </div>

          {/* Scrollable & Zoom-Safe Canvas with Template 3 Invoice Only */}
          <div className="flex-1 overflow-x-auto overflow-y-auto bg-slate-100/70 p-4 rounded-xl border border-slate-200 flex justify-center items-start">
            <div
              style={{
                transform: zoomScale !== 1 ? `scale(${zoomScale})` : undefined,
                transformOrigin: 'top center',
                transition: 'transform 0.15s ease-out',
                width: '860px',
                minWidth: '860px',
              }}
              className="shrink-0 shadow-sm"
            >
<DocumentPages record={sample} type="sale" printer="regular" config={config} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
