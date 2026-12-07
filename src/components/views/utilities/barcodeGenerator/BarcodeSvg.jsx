import JsBarcode from 'jsbarcode';
import React, { useEffect, useRef } from 'react';

/**
 * Reusable Code 128 Barcode SVG Component
 */
export default function BarcodeSvg({
  value,
  height = 30,
  width = 1.3,
  displayValue = false,
  className = '',
  style = {},
}) {
  const svgRef = useRef(null);

  useEffect(() => {
    if (!svgRef.current) return;
    const cleanText = String(value || 'ITEM-CODE').trim();
    if (!cleanText) return;
    try {
      JsBarcode(svgRef.current, cleanText, {
        format: 'CODE128',
        displayValue: displayValue,
        lineColor: '#0f172a',
        width: width,
        height: height,
        margin: 0,
        textMargin: 2,
        fontSize: 10,
        fontOptions: 'bold',
        font: 'monospace',
      });
    } catch (err) {
      console.warn('BarcodeSvg rendering warning:', err);
    }
  }, [value, height, width, displayValue]);

  return <svg ref={svgRef} className={className} style={style} />;
}
