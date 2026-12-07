import {
  Barcode,
  Printer,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import React, { useState } from 'react';
import BarcodeSvg from './BarcodeSvg';

export default function BarcodeSheetPreviewModal({
  isOpen,
  onClose,
  printerType,
  labelSize,
  currentSizeConfig,
  totalLabelsCount,
  unrolledStickers,
  additionalFields,
  onPrint,
}) {
  const [previewZoom, setPreviewZoom] = useState(1);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-100 text-[#753c8d] flex items-center justify-center">
              <Barcode className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                Barcode Sheet Print Preview
              </h2>
              <div className="flex items-center gap-2 text-[11px] text-slate-500 font-medium">
                <span>{printerType === 'label' ? 'Label Roll Printer' : 'A4 Sheet Printer'}</span>
                <span>•</span>
                <strong className="text-slate-700">{labelSize}</strong>
                <span>•</span>
                <span className="text-[#753c8d] font-bold">
                  {totalLabelsCount} Total Stickers
                </span>
              </div>
            </div>
          </div>

          {/* Controls: Zoom & Close */}
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-white border border-slate-200 rounded-lg p-0.5 shadow-2xs mr-2">
              <button
                type="button"
                onClick={() => setPreviewZoom((z) => Math.max(0.6, z - 0.15))}
                className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded transition cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 text-[11px] font-mono font-bold text-slate-700">
                {Math.round(previewZoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setPreviewZoom((z) => Math.min(1.8, z + 0.15))}
                className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded transition cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPreviewZoom(1)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded transition cursor-pointer ml-0.5"
                title="Reset Zoom"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body / Scrollable Canvas */}
        <div className="flex-1 bg-slate-100 p-8 overflow-auto flex justify-center items-start">
          <div
            style={{ transform: `scale(${previewZoom})`, transformOrigin: 'top center' }}
            className="transition-transform duration-100"
          >
            {/* Roll paper or A4 Sheet Paper simulation */}
            <div
              className={`bg-white shadow-xl border border-slate-300 p-6 ${
                printerType === 'label'
                  ? 'rounded-lg min-w-[340px] max-w-[560px]'
                  : 'rounded-sm w-[720px] min-h-[960px]'
              }`}
            >
              <div className="text-[10px] font-mono font-bold text-slate-400 mb-3 border-b border-dashed border-slate-200 pb-2 flex items-center justify-between">
                <span>
                  {printerType === 'label' ? 'CONTINUOUS THERMAL ROLL' : 'A4 DIE-CUT STICKER SHEET'}
                </span>
                <span>{labelSize}</span>
              </div>

              {/* Sticker Grid inside Preview */}
              <div
                className="grid gap-3 justify-center"
                style={{
                  gridTemplateColumns: `repeat(${currentSizeConfig.cols || 2}, minmax(0, 1fr))`,
                }}
              >
                {unrolledStickers.map((stk, idx) => (
                  <div
                    key={`${stk.id}-${idx}`}
                    className="border border-slate-200 rounded-md p-3 bg-white flex flex-col items-center justify-center text-center shadow-2xs hover:border-slate-400 transition"
                    style={{
                      minWidth: currentSizeConfig.widthMm ? `${currentSizeConfig.widthMm * 2.8}px` : '180px',
                      minHeight: currentSizeConfig.heightMm ? `${currentSizeConfig.heightMm * 2.8}px` : '90px',
                    }}
                  >
                    {additionalFields.companyName && stk.header && (
                      <div className="text-[10px] font-extrabold text-slate-900 tracking-wide uppercase max-w-[180px] truncate mb-0.5">
                        {stk.header}
                      </div>
                    )}

                    <BarcodeSvg
                      value={stk.itemCode || 'CODE'}
                      height={26}
                      width={1.2}
                      displayValue={false}
                      className="max-w-[180px] h-7 my-0.5"
                    />

                    {additionalFields.itemCode && (
                      <div className="text-[9px] font-mono font-bold text-slate-700 tracking-wider">
                        {stk.itemCode || 'ITM-001'}
                      </div>
                    )}

                    {additionalFields.mrp && stk.line1 && (
                      <div className="text-[9px] text-slate-700 font-bold max-w-[180px] truncate">
                        {stk.line1}
                      </div>
                    )}
                    {additionalFields.salePrice && stk.line2 && (
                      <div className="text-[9px] text-slate-600 font-medium max-w-[180px] truncate">
                        {stk.line2}
                      </div>
                    )}
                    {additionalFields.line3 && stk.line3 && (
                      <div className="text-[8.5px] text-slate-500 font-medium max-w-[180px] truncate">
                        {stk.line3}
                      </div>
                    )}
                    {additionalFields.line4 && stk.line4 && (
                      <div className="text-[8px] text-slate-400 font-medium max-w-[180px] truncate">
                        {stk.line4}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200 bg-white flex items-center justify-between shrink-0">
          <div className="text-xs text-slate-500">
            Rendering <strong>{unrolledStickers.length}</strong> stickers formatted for{' '}
            <strong>{currentSizeConfig.name}</strong>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 border border-slate-300 text-slate-700 font-bold text-xs rounded-lg hover:bg-slate-50 transition cursor-pointer"
            >
              Close
            </button>

            <button
              type="button"
              onClick={onPrint}
              className="px-6 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-extrabold text-xs rounded-lg shadow-sm transition flex items-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Barcode Sheet</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
