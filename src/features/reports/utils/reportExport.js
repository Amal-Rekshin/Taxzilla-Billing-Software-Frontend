/**
 * Report export: Excel (.xlsx). Print and PDF go through documents/documentService.js.
 *
 * Every exporter takes the same document description, built by the report page from the rows it shows:
 *   {
 *     title:     'Sale Invoices'
 *     fileName:  'Sale_Invoices_01-11-2026_to_30-11-2026'   (no extension)
 *     meta:      [['Firm', 'Acme Traders'], ['Period', '01/11/2026 – 30/11/2026']]   (shown above the table)
 *     summary:   [{ label, value }]  (already formatted strings, e.g. the report's summary cards)
 *     columns:   report columns (see reportFormat.js); columns with export:false are skipped
 *     rows:      all filtered + sorted rows (not just the visible page)
 *     totals:    optional { [columnKey]: number } written as a final "Total" row
 *   }
 */
import { exportCellValue } from './reportFormat';

const exportable = (columns) => columns.filter((c) => c.export !== false);

export function safeFileName(name) {
  return String(name || 'Report')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '_')
    .slice(0, 120);
}

/** Rows of cells for a spreadsheet: title, meta, blank, header, data, totals. Exported for tests. */
export function buildSheetRows(doc) {
  const columns = exportable(doc.columns || []);
  const out = [];
  out.push([doc.title || 'Report']);
  (doc.meta || []).forEach(([k, v]) => out.push([k, v]));
  (doc.summary || []).forEach((s) => out.push([s.label, s.value]));
  out.push([]);
  out.push(columns.map((c) => c.label));
  (doc.rows || []).forEach((row) => out.push(columns.map((c) => exportCellValue(c, row))));
  if (doc.totals) {
    out.push(columns.map((c, i) => (i === 0 ? 'Total' : doc.totals[c.key] ?? '')));
  }
  return out;
}

export async function exportReportToExcel(doc) {
  const XLSX = await import('xlsx');
  const rows = buildSheetRows(doc);
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  const columns = exportable(doc.columns || []);
  sheet['!cols'] = columns.map((c) => ({ wch: Math.max(12, String(c.label).length + 4) }));

  // Two-decimal number format on money columns. Header row = title + meta + summary + blank line.
  const headerRowIndex = 1 + (doc.meta || []).length + (doc.summary || []).length + 1;
  columns.forEach((c, ci) => {
    if (c.type !== 'money') return;
    for (let ri = headerRowIndex + 1; ri < rows.length; ri += 1) {
      const ref = XLSX.utils.encode_cell({ r: ri, c: ci });
      if (sheet[ref] && typeof sheet[ref].v === 'number') sheet[ref].z = '#,##0.00';
    }
  });

  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, String(doc.title || 'Report').slice(0, 31).replace(/[\\/?*[\]:]/g, ' '));
  XLSX.writeFile(book, `${safeFileName(doc.fileName || doc.title)}.xlsx`);
}
