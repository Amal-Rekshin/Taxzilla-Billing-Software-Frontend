/**
 * Column contract shared by ReportDataTable, ReportMobileDataCards and the exporters.
 *
 *   {
 *     key:      unique id (also the default row field)
 *     label:    header text
 *     type:     'text' | 'money' | 'number' | 'date' | 'status'   (default 'text')
 *     value:    (row) => raw value used for sorting and export     (default row[key])
 *     render:   (row) => node shown on screen                       (default formatted value)
 *     align:    'left' | 'right' | 'center'                         (money/number default right)
 *     sortable: boolean                                             (default true)
 *     mobile:   'title' | 'subtitle' | 'amount' | 'badge' | 'field' | 'hidden'   (default 'field')
 *     export:   boolean                                             (default true)
 *     minWidth: px for the table column
 *   }
 */
import { parseDate } from '../../../utils/dateUtils';
import { formatAmount, formatMoney } from '../../../utils/money';

export function columnValue(column, row) {
  if (typeof column.value === 'function') return column.value(row);
  return row?.[column.key];
}

export function columnAlign(column) {
  if (column.align) return column.align;
  return column.type === 'money' || column.type === 'number' ? 'right' : 'left';
}

/** Text shown for a value on screen and in PDF/print. */
export function formatColumnValue(column, row) {
  return formatRawValue(column, columnValue(column, row));
}

/** Formats an already-extracted value (used for totals, which have no row). */
export function formatRawValue(column, raw) {
  if (raw === null || raw === undefined || raw === '') return '—';
  if (column.type === 'money') return formatMoney(raw);
  if (column.type === 'number') {
    const n = Number(raw);
    return Number.isFinite(n) ? n.toLocaleString('en-IN') : String(raw);
  }
  return String(raw);
}

/** Value written to a spreadsheet cell: numbers stay numbers so totals and sorting work in Excel. */
export function exportCellValue(column, row) {
  const raw = columnValue(column, row);
  if (raw === null || raw === undefined) return '';
  if (column.type === 'money' || column.type === 'number') {
    const n = Number(raw);
    return Number.isFinite(n) ? n : '';
  }
  return String(raw);
}

/** Comparable key for sorting. */
export function sortKey(column, row) {
  const raw = columnValue(column, row);
  if (column.type === 'money' || column.type === 'number') {
    const n = Number(raw);
    return Number.isFinite(n) ? n : Number.NEGATIVE_INFINITY;
  }
  if (column.type === 'date') {
    const d = parseDate(raw);
    return d ? d.getTime() : Number.NEGATIVE_INFINITY;
  }
  return String(raw ?? '').toLowerCase();
}

export { formatAmount, formatMoney };
