/**
 * Report document: the one description of a report that Print and Download PDF both render.
 *
 *   {
 *     title, description,
 *     company:  { name, gstin }                       firm the report belongs to
 *     filters:  [[label, value]]                      selected period / firm / filters
 *     summary:  [{ label, value }]                    already formatted
 *     sections: [{ heading, columns: [{ label, align }], rows: [[cell]], footRows: [[cell]], emptyMessage }]
 *               cell = { text, colSpan?, align?, bold? }
 *     watermark, generatedAt
 *   }
 *
 * Two sources build it, so no report keeps a second copy of its data for printing:
 *  - rebuilt reports pass the column document they already export (fromColumnDocument);
 *  - every other report is read from the tables it rendered (extractDocumentFromDom). Those reports render every
 *    row of the filtered result (none of them paginates), so the document holds the complete report.
 */
import { columnAlign, formatColumnValue, formatRawValue } from '../utils/reportFormat';

const SKIP_SELECTOR = [
  'button',
  'svg',
  'img',
  'script',
  'style',
  'template',
  '.sr-only',
  '[aria-hidden="true"]',
  '[data-print-exclude]',
  'input[type="checkbox"]',
  'input[type="radio"]',
  'input[type="hidden"]',
].join(',');

const NUMERIC_RE = /^[-+(]?\s*(₹|rs\.?|inr)?\s*[-+]?[\d,]+(\.\d+)?\s*%?\)?\s*(dr|cr)?$/i;
const EMPTY_MESSAGE_RE = /\b(no|not any|nothing)\b.*\b(found|records?|data|transactions?|entries|items?|results?|available|to show|yet)\b|^loading/i;
const BLOCK_TAGS =new Set(['DIV', 'P', 'LI', 'UL', 'OL', 'BR', 'TR', 'SECTION', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6']);

const collapse = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

function isHidden(el) {
  if (!el || el.nodeType !== 1) return false;
  if (el.hidden) return true;
  if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function' || !el.isConnected) return false;
  // Only elements that can actually be hidden by a class are measured: keeps large tables fast.
  const cls = typeof el.className === 'string' ? el.className : '';
  if (!/hidden|invisible|print:/.test(cls) && !el.style?.display) return false;
  const style = window.getComputedStyle(el);
  return style.display === 'none' || style.visibility === 'hidden';
}

/** Visible text of a node: buttons, icons and screen-reader-only text are left out; form fields give their value. */
export function textOf(node) {
  if (!node) return '';
  if (node.nodeType === 3) return node.nodeValue || '';
  if (node.nodeType !== 1) return '';
  if (node.matches?.(SKIP_SELECTOR) || isHidden(node)) return '';
  const tag = node.tagName;
  if (tag === 'SELECT') return node.selectedOptions?.[0]?.textContent || node.value || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA') return node.value || '';
  let out = '';
  node.childNodes.forEach((child) => {
    const t = textOf(child);
    if (!t) return;
    out += child.nodeType === 1 && BLOCK_TAGS.has(child.tagName) ? ` ${t} ` : t;
  });
  return out;
}

function alignOf(el, text) {
  const cls = typeof el?.className === 'string' ? el.className : '';
  if (/(^|\s)text-right(\s|$)|justify-end/.test(cls)) return 'right';
  if (/(^|\s)text-center(\s|$)|justify-center/.test(cls)) return 'center';
  if (typeof window !== 'undefined' && el?.isConnected && typeof window.getComputedStyle === 'function') {
    const a = window.getComputedStyle(el).textAlign;
    if (a === 'right' || a === 'end') return 'right';
    if (a === 'center') return 'center';
  }
  return text && NUMERIC_RE.test(text) && /\d/.test(text) ? 'right' : 'left';
}

// Bold rows (totals, group headings) and bold cells print bold; semibold screen styling does not.
const isBold = (tr, td) =>
  /font-(bold|semibold|extrabold|black)/.test(String(tr?.className || '')) || /font-(bold|extrabold|black)/.test(String(td?.className || ''));

/**
 * Expands rows of cells (with colspan/rowspan) into a grid of slots. Each slot points at its source cell so that
 * colspans can be rebuilt after columns are dropped.
 */
function toGrid(rows, read) {
  const grid = [];
  rows.forEach((tr, r) => {
    grid[r] = grid[r] || [];
    let c = 0;
    Array.from(tr.cells || []).forEach((td) => {
      if (isHidden(td)) return;
      while (grid[r][c]) c += 1;
      const span = Math.max(1, Number(td.colSpan) || 1);
      const rowSpan = Math.max(1, Number(td.rowSpan) || 1);
      const cell = read(td, tr);
      for (let dr = 0; dr < rowSpan; dr += 1) {
        grid[r + dr] = grid[r + dr] || [];
        for (let dc = 0; dc < span; dc += 1) grid[r + dr][c + dc] = { cell, first: dc === 0 && dr === 0, dr };
      }
      c += span;
    });
  });
  return grid;
}

/** Rebuilds a row of cells from its slots, keeping only `keep` columns. Row-spanned repeats print empty. */
function rowFromSlots(slots, keep) {
  const out = [];
  let prev = null;
  keep.forEach((ci) => {
    const slot = slots[ci];
    if (!slot) {
      out.push({ text: '' });
      prev = null;
      return;
    }
    if (prev && prev.cell === slot.cell && slot.dr === prev.dr) {
      out[out.length - 1].colSpan = (out[out.length - 1].colSpan || 1) + 1;
      return;
    }
    out.push(slot.dr > 0 ? { text: '' } : { ...slot.cell });
    prev = slot;
  });
  return out;
}

function readCell(td, tr) {
  const text = collapse(textOf(td));
  return { text, align: alignOf(td, text), bold: isBold(tr, td) || td.tagName === 'TH' };
}

function sectionHeading(table) {
  const caption = table.caption ? collapse(textOf(table.caption)) : '';
  if (caption) return caption;
  const tagged = table.closest('[data-report-section]');
  if (tagged) return tagged.getAttribute('data-report-section');
  // Nearest heading just before the table (or before one of its wrappers).
  let node = table;
  for (let depth = 0; depth < 4 && node; depth += 1) {
    let sib = node.previousElementSibling;
    for (let i = 0; i < 3 && sib; i += 1) {
      const h = sib.matches('h1,h2,h3,h4,h5,h6') ? sib : sib.querySelector?.('h1,h2,h3,h4,h5,h6');
      if (h) {
        const t = collapse(textOf(h));
        if (t && t.length <= 120) return t;
      }
      sib = sib.previousElementSibling;
    }
    node = node.parentElement;
  }
  return '';
}

/** One rendered <table> as a document section, or null when it holds nothing to print. */
export function extractTable(table) {
  const headRows = table.tHead ? Array.from(table.tHead.rows) : [];
  const bodyRows = Array.from(table.tBodies || []).flatMap((tb) => Array.from(tb.rows));
  const footRows = table.tFoot ? Array.from(table.tFoot.rows) : [];
  if (headRows.length === 0 && bodyRows.length === 0) return null;

  const headGrid = toGrid(headRows, (td) => ({ text: collapse(textOf(td)), align: alignOf(td, '') }));
  const bodyGrid = toGrid(bodyRows, readCell);
  const footGrid = toGrid(footRows, (td, tr) => ({ ...readCell(td, tr), bold: true }));
  const width = Math.max(0, ...[...headGrid, ...bodyGrid, ...footGrid].map((r) => r.length));
  if (width === 0) return null;

  // Column label = the distinct header texts stacked above it ("Tax" + "CGST" -> "Tax – CGST").
  const labels = [];
  const headAlign = [];
  for (let c = 0; c < width; c += 1) {
    const parts = [];
    headGrid.forEach((row) => {
      const t = row[c]?.cell?.text;
      if (t && parts[parts.length - 1] !== t) parts.push(t);
    });
    labels[c] = parts.join(' – ');
    headAlign[c] = headGrid[headGrid.length - 1]?.[c]?.cell?.align;
  }

  // A single full-width cell saying there is nothing to show is an empty-state message, not data. Other full-width
  // rows (group headings such as "Assets") stay in the report.
  const isMessageRow = (slots) => {
    const cells = new Set(slots.filter(Boolean).map((s) => s.cell));
    if (width <= 1 || cells.size !== 1 || slots.length < width) return false;
    const text = [...cells][0].text;
    return !text || EMPTY_MESSAGE_RE.test(text);
  };
  const dataGrid = bodyGrid.filter((slots) => !isMessageRow(slots));
  const messageRows = bodyGrid.filter(isMessageRow);

  // Drop columns that carry no data: action buttons (Print / Share, ⋮), selection boxes, spacer columns. With no
  // rows at all, the labelled columns stay so the empty report still shows its layout.
  const keep = [];
  for (let c = 0; c < width; c += 1) {
    const hasData = [...dataGrid, ...footGrid].some((slots) => slots[c]?.first && slots[c].cell.text);
    if (!hasData && (dataGrid.length > 0 || !labels[c] || /^(actions?|options?)$/i.test(labels[c]))) continue;
    keep.push(c);
  }
  if (keep.length === 0) return null;

  const columns = keep.map((c) => {
    const sample = dataGrid.find((slots) => slots[c]?.first && slots[c].cell.text);
    return { label: labels[c] || '', align: headAlign[c] && headAlign[c] !== 'left' ? headAlign[c] : sample?.[c]?.cell.align || 'left' };
  });
  const rows = dataGrid.map((slots) => rowFromSlots(slots, keep)).filter((r) => r.some((cell) => cell.text));
  const foot = footGrid.map((slots) => rowFromSlots(slots, keep)).filter((r) => r.some((cell) => cell.text));
  const emptyMessage = rows.length === 0 ? collapse(messageRows[0]?.find(Boolean)?.cell.text) || 'No records for the selected filters.' : '';

  return { heading: sectionHeading(table), columns, rows, footRows: foot, emptyMessage };
}

/** Texts of the innermost elements of a card ("Total Cash-In", "₹ 1,200.00", "12 entries"), in order. */
function leafTexts(el, out = []) {
  if (!el || el.nodeType !== 1 || el.matches?.(SKIP_SELECTOR) || isHidden(el)) return out;
  const childElements = Array.from(el.children).filter((c) => !c.matches?.(SKIP_SELECTOR));
  const ownText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.nodeValue.trim());
  if (childElements.length === 0 || ownText) {
    const t = collapse(textOf(el));
    if (t) out.push(t);
    return out;
  }
  childElements.forEach((c) => leafTexts(c, out));
  return out;
}

/**
 * Label/value pairs from elements marked data-report-summary: totals and summary cards shown outside the tables.
 * Each child is one item, written either as "Label: value" or as a card whose first text is the label.
 */
export function extractSummary(root) {
  const out = [];
  root.querySelectorAll('[data-report-summary]').forEach((box) => {
    if (isHidden(box) || box.closest('[role="dialog"]')) return;
    Array.from(box.children).forEach((el) => {
      const text = collapse(textOf(el));
      if (!text) return;
      const m = text.match(/^([^:]{1,60}):\s*(.+)$/);
      if (m) {
        out.push({ label: m[1].trim(), value: m[2].trim() });
        return;
      }
      const parts = leafTexts(el);
      if (parts.length >= 2) out.push({ label: parts[0], value: parts.slice(1).join(' · ') });
    });
  });
  return out;
}

/** Reads a rendered report: every visible table outside dialogs, plus marked summary blocks. */
export function extractDocumentFromDom(root) {
  if (!root) return { sections: [], summary: [] };
  // Dialogs and [data-print-exclude] parts of the page are left out (an excluded root itself may still be read).
  const excluded = (t) => {
    const ex = t.closest('[role="dialog"], [data-print-exclude]');
    return Boolean(ex && ex !== root && root.contains(ex));
  };
  const tables = Array.from(root.querySelectorAll('table')).filter(
    (t) => !excluded(t) && !isHidden(t) && !(t.parentElement?.closest('table') && root.contains(t.parentElement.closest('table')))
  );
  const sections = tables.map(extractTable).filter(Boolean);
  return { sections, summary: extractSummary(root) };
}

/** Converts the column document rebuilt reports already export (utils/reportExport.js contract). */
export function fromColumnDocument(doc) {
  const columns = (doc.columns || []).filter((c) => c.export !== false);
  const rows = (doc.rows || []).map((row) =>
    columns.map((c) => ({ text: formatColumnValue(c, row), align: columnAlign(c) }))
  );
  const footRows = doc.totals
    ? [
        columns.map((c, i) => {
          if (i === 0) return { text: doc.totalsLabel || 'Total', bold: true };
          const v = doc.totals[c.key];
          return { text: v === undefined || v === null ? '' : formatRawValue(c, v), align: columnAlign(c), bold: true };
        }),
      ]
    : [];
  return {
    filters: (doc.meta || []).filter(([k]) => k !== 'Firm'),
    summary: doc.summary || [],
    sections: [
      {
        heading: '',
        columns: columns.map((c) => ({ label: c.label, align: columnAlign(c) })),
        rows,
        footRows,
        emptyMessage: rows.length ? '' : 'No records for the selected filters.',
      },
    ],
  };
}

/** True when the document has at least one data row in any section. */
export function documentHasRows(doc) {
  return Boolean(doc?.sections?.some((s) => s.rows.length > 0));
}

/** "Sale Invoices" + 2026-12-01 -> "Sale-Invoices-2026-12-01" (no extension). */
export function reportFileBase(title, date = new Date()) {
  const slug = String(title || 'Report')
    .replace(/[·•]/g, ' ')
    .replace(/&/g, 'and')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'Report';
  const pad = (n) => String(n).padStart(2, '0');
  return `${slug}-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
