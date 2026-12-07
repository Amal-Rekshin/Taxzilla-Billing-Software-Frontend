import { Info } from 'lucide-react';
import React from 'react';
import BarcodeSvg from './BarcodeSvg';

export default function BarcodePreviewCard({
  livePreviewData,
  labelSize,
  additionalFields,
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs flex flex-col justify-between">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
          <span>Preview</span>
          <Info className="w-3.5 h-3.5 text-slate-400 cursor-pointer" />
        </div>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
          {labelSize}
        </span>
      </div>

      {/* Centered Barcode Sticker Preview Graphic */}
      <div className="border-2 border-dashed border-slate-200 rounded-xl p-5 bg-slate-50/70 flex flex-col items-center justify-center text-center space-y-1.5 my-auto min-h-[190px]">
        {additionalFields.companyName && (
          <div className="text-xs font-bold text-slate-800 tracking-wide uppercase max-w-[200px] truncate">
            {livePreviewData.header || 'Header'}
          </div>
        )}

        {/* Real SVG Barcode Graphic */}
        <div className="py-1 flex flex-col items-center max-w-full">
          <BarcodeSvg
            value={livePreviewData.itemCode || 'TSH-002'}
            height={32}
            width={1.3}
            displayValue={false}
            className="max-w-[210px] h-8"
          />
          {additionalFields.itemCode && (
            <div className="text-[10px] font-mono font-bold text-slate-700 tracking-wider pt-0.5">
              {livePreviewData.itemCode || 'Item Code'}
            </div>
          )}
        </div>

        {additionalFields.mrp && livePreviewData.line1 && (
          <div className="text-[10px] text-slate-600 font-semibold max-w-[200px] truncate">
            {livePreviewData.line1}
          </div>
        )}
        {additionalFields.salePrice && livePreviewData.line2 && (
          <div className="text-[10px] text-slate-600 font-medium max-w-[200px] truncate">
            {livePreviewData.line2}
          </div>
        )}
        {additionalFields.line3 && livePreviewData.line3 && (
          <div className="text-[10px] text-slate-500 font-medium max-w-[200px] truncate">
            {livePreviewData.line3}
          </div>
        )}
        {additionalFields.line4 && livePreviewData.line4 && (
          <div className="text-[10px] text-slate-400 font-medium max-w-[200px] truncate">
            {livePreviewData.line4}
          </div>
        )}
      </div>

      <div className="text-center pt-2 text-[10px] text-slate-400 font-medium">
        Live rendered with genuine Code 128 symbology
      </div>
    </div>
  );
}
