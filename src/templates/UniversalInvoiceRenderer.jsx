import React, { useMemo } from 'react';
import DocumentPages from '../documents/DocumentPages';
import { layoutLoaded, printLayout } from '../documents/documentService';
import { A4_WIDTH_PX } from '../documents/pageSetup';
import { isThermalTemplate, sampleToRecord, templatePreviewConfig } from './templateConfig';

/** A template drawn with the sample invoice by the document engine. */
export default function UniversalInvoiceRenderer({ invoice, config = {}, className = '', scale = 1 }) {
  const record = useMemo(() => sampleToRecord(invoice), [invoice]);
  const printConfig = useMemo(() => templatePreviewConfig(config, invoice), [config, invoice]);
  return (
    <div className={`universal-invoice-renderer ${className}`} style={{ width: A4_WIDTH_PX * scale }}>
      <DocumentPages record={record} type="sale" config={printConfig} printer={isThermalTemplate(config) ? 'thermal' : 'regular'} />
    </div>
  );
}

/** Prints the sample invoice with a template. */
export async function printTemplateSample(invoice, config) {
  try {
    const { layout } = await layoutLoaded(sampleToRecord(invoice), 'sale', { config: templatePreviewConfig(config, invoice), printer: isThermalTemplate(config) ? 'thermal' : 'regular' });
    await printLayout(layout);
  } catch (err) {
    window.alert(`The test page could not be printed: ${err?.message || 'unknown error'}`);
  }
}
