/**
 * Splits a document into pages.
 *
 * The blocks are laid out once, at their real size, in a hidden frame that contains nothing but the document. The pages
 * made here are what the preview shows, what the printer gets and what the PDF is written from, so the three cannot
 * differ. Without a layout engine (tests) everything stays on one page.
 */
import { blockHtml, documentBlocks, documentCss, footerHtml, pageHtml } from './documentHtml';
import { MM_TO_PX, pageSetup } from './pageSetup';

const FRAME_STYLE = 'position:fixed;left:-20000px;top:0;border:0;opacity:0;pointer-events:none;';
const FONT_WAIT_MS = 900;
const DOCUMENT_FONT_SPECS = ["400 10px 'TZ Inter'", "700 10px 'TZ Inter'", "400 10px 'TZ Roboto'", "700 10px 'TZ Roboto'"];
let fontsWarmed = false;

/** A hidden frame holding only the document. It has a real size: browsers do not lay out (or print) a 0 × 0 frame. */
export function createDocumentFrame(widthMm = 320, heightMm = 1200) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.setAttribute('tabindex', '-1');
  frame.dataset.taxzillaDocument = '1';
  frame.style.cssText = `${FRAME_STYLE}width:${Math.ceil(widthMm * MM_TO_PX) + 40}px;height:${Math.ceil(heightMm * MM_TO_PX)}px;`;
  document.body.appendChild(frame);
  return frame;
}

export function writeFrame(frame, { css, body, title = '' }) {
  const doc = frame.contentDocument || frame.contentWindow?.document;
  if (!doc) throw new Error('The document could not be prepared in this browser.');
  doc.open();
  doc.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title></title><style>html,body{margin:0;padding:0;background:#fff}${css}</style></head><body>${body}</body></html>`);
  doc.close();
  doc.title = title;
  return doc;
}

const withTimeout = (promise, ms) => Promise.race([Promise.resolve(promise).catch(() => null), new Promise((r) => setTimeout(r, ms))]);

/** Waits for the fonts and pictures of a document, because both change the sizes. */
export async function waitForAssets(doc) {
  const jobs = [];
  if (doc.fonts?.load) {
    if (!fontsWarmed) {
      DOCUMENT_FONT_SPECS.forEach((f) => jobs.push(doc.fonts.load(f, 'A₹0').catch(() => null)));
      fontsWarmed = true;
    }
    if (doc.fonts.ready) jobs.push(doc.fonts.ready);
  }
  Array.from(doc.images || []).forEach((img) => {
    if (img.complete) return;
    jobs.push(new Promise((resolve) => {
      img.addEventListener('load', resolve, { once: true });
      img.addEventListener('error', resolve, { once: true });
    }));
  });
  // Nothing to wait for without a layout engine (tests run without one).
  if (!doc.fonts || jobs.length === 0) return;
  await withTimeout(Promise.all(jobs), FONT_WAIT_MS);
}

const heightOf = (el) => el.getBoundingClientRect().height;

/**
 * Makes a table fit its page: smaller padding and slightly smaller text, then breaking long words, then smaller text
 * again. Numbers are broken only when nothing else is left. Nothing is ever cut off.
 */
function fitTable(table, maxWidth) {
  const overflow = () => table.getBoundingClientRect().width > maxWidth + 0.5 || table.scrollWidth > maxWidth + 1;
  if (!maxWidth || !overflow()) return;
  const base = parseFloat(table.ownerDocument.defaultView.getComputedStyle(table).fontSize) || 9;
  const setSize = (size) => {
    table.style.fontSize = `${size}px`;
    table.querySelectorAll('.s').forEach((el) => { el.style.fontSize = `${Math.max(5, size - 1)}px`; });
  };
  const shrink = (from, to) => {
    for (let size = from; size >= to && overflow(); size -= 0.5) setSize(size);
  };
  table.classList.add('tight');
  shrink(base, Math.max(6, base - 2));
  if (!overflow()) return;
  table.classList.add('break');
  shrink(base, 5.5);
  if (!overflow()) return;
  table.classList.add('break-all');
  if (!overflow()) return;
  table.style.tableLayout = 'fixed';
  table.style.width = '100%';
}

/** Fixes the measured column widths, so every page of the table has the same columns. */
function freezeColumns(table) {
  const cells = Array.from(table.tHead?.rows?.[0]?.cells || []);
  const widths = cells.map((c) => c.getBoundingClientRect().width);
  const total = widths.reduce((a, b) => a + b, 0);
  if (!total) return;
  const doc = table.ownerDocument;
  const group = doc.createElement('colgroup');
  widths.forEach((w) => {
    const col = doc.createElement('col');
    col.style.width = `${w}px`;
    group.appendChild(col);
  });
  table.insertBefore(group, table.firstChild);
  cells.forEach((c) => { c.style.width = ''; });
  table.style.tableLayout = 'fixed';
  table.style.width = `${total}px`;
}

/** A row taller than a whole page is cut into several rows at a word boundary. */
function splitTallRows(table, limit) {
  let guard = 0;
  for (let i = 0; i < table.tBodies[0].rows.length && guard < 200; i += 1) {
    const row = table.tBodies[0].rows[i];
    if (heightOf(row) <= limit) continue;
    const walker = row.ownerDocument.createTreeWalker(row, 4);
    let longest = null;
    while (walker.nextNode()) if (!longest || walker.currentNode.nodeValue.length > longest.nodeValue.length) longest = walker.currentNode;
    const text = longest?.nodeValue || '';
    if (text.length < 40) continue;
    const cut = text.lastIndexOf(' ', Math.floor(text.length / 2)) > 10 ? text.lastIndexOf(' ', Math.floor(text.length / 2)) : Math.floor(text.length / 2);
    const path = [];
    for (let n = longest; n !== row; n = n.parentNode) path.unshift(Array.prototype.indexOf.call(n.parentNode.childNodes, n));
    const next = row.cloneNode(true);
    const target = path.reduce((n, idx) => n.childNodes[idx], next);
    longest.nodeValue = text.slice(0, cut);
    const keep = target;
    const all = next.ownerDocument.createTreeWalker(next, 4);
    const others = [];
    while (all.nextNode()) if (all.currentNode !== keep) others.push(all.currentNode);
    others.forEach((n) => { n.nodeValue = ''; });
    keep.nodeValue = text.slice(cut).trim();
    row.after(next);
    guard += 1;
    i -= 1;
  }
}

/** Turns measured blocks into pages (arrays of HTML). */
function paginate(root, capacity, config) {
  const pages = [[]];
  let used = 0;
  const repeat = config.repeatTableHeaders !== false;
  const newPage = () => {
    pages.push([]);
    used = 0;
  };
  const place = (html, h) => {
    pages[pages.length - 1].push(html);
    used += h;
  };
  const fits = (h) => used + h <= capacity + 0.5;
  const blocks = Array.from(root.children);

  blocks.forEach((block, index) => {
    const h = heightOf(block);
    const inner = block.firstElementChild;
    if (inner?.matches('table[data-split]')) {
      const table = inner;
      const rows = Array.from(table.tBodies[0]?.rows || []);
      const headH = table.tHead ? heightOf(table.tHead) : 0;
      const pad = h - heightOf(table);
      if (fits(h)) return place(block.outerHTML, h);
      const open = table.cloneNode(false).outerHTML.replace(/<\/table>$/i, '');
      const cols = table.querySelector('colgroup')?.outerHTML || '';
      let chunk = [];
      let chunkH = 0;
      let first = true;
      const flush = () => {
        if (!chunk.length) return;
        const withHead = first || repeat;
        place(blockHtml(`${open}${cols}${withHead && table.tHead ? table.tHead.outerHTML : ''}<tbody>${chunk.join('')}</tbody></table>`), chunkH + (withHead ? headH : 0) + pad);
        first = false;
        chunk = [];
        chunkH = 0;
      };
      rows.forEach((row, ri) => {
        const rh = heightOf(row);
        const head = chunk.length === 0 && (first || repeat) ? headH : 0;
        const base = chunk.length ? chunkH + (first || repeat ? headH : 0) : head;
        // The last row keeps the totals row with it, so a page never starts with the totals alone.
        const nextIsTotal = rows[ri + 1]?.classList.contains('sum') && ri + 2 === rows.length ? heightOf(rows[ri + 1]) : 0;
        if (used + base + rh + nextIsTotal > capacity + 0.5 && (chunk.length || used > 0)) {
          // Blank filler rows are not worth another page.
          if (row.dataset.empty) return;
          if (chunk.length) flush();
          newPage();
        } 
        chunk.push(row.outerHTML);
        chunkH += rh;
      });
      flush();
      return undefined;
    }
    // A heading stays with the first rows of what follows it.
    const next = blocks[index + 1];
    const lead = inner?.dataset.keep && next ? Math.min(heightOf(next), 80) : 0;
    if (fits(h + lead)) return place(block.outerHTML, h);
    const parts = inner?.dataset.flow ? Array.from(inner.children) : [];
    if (parts.length > 1 && h > capacity * 0.6) {
      // A long text runs on over the pages, line by line.
      parts.forEach((part) => {
        const ph = heightOf(part);
        if (!fits(ph) && used > 0) newPage();
        place(part.outerHTML, ph);
      });
      return undefined;
    }
    if (used > 0) newPage();
    place(block.outerHTML, h);
    return undefined;
  });
  return pages.map((p) => p.join(''));
}

/** Layout without measuring: the whole document on one page. Shown until the real pages are ready. */
export function quickLayout(model, config, options = {}) {
  const html = documentBlocks(model, config, options).map(blockHtml).join('');
  const page = pageSetup(config);
  return { css: documentCss(config), pages: [pageHtml(html, footerHtml(config, 1, 1, model), model.watermark)], width: page.width, height: page.height, title: titleText(model), config, quick: true };
}

const titleText = (model) => [model.title, model.docNo].filter(Boolean).join(' - ');

/**
 * Lays a document out.
 * @returns {Promise<{ css, pages: string[], width, height, title, config }>}  sizes in millimetres
 */
export async function layoutDocument(model, config, options = {}) {
  const page = pageSetup(config);
  const css = documentCss(config);
  const frame = createDocumentFrame(page.width);
  try {
    const blocks = documentBlocks(model, config, options);
    const footer = footerHtml(config, 88, 88, model);
    const doc = writeFrame(frame, { css, body: `<div class="tzd"><div class="in" id="flow">${blocks.map(blockHtml).join('')}</div><div id="foot" style="position:relative;height:200px">${footer}</div></div>` });
    await waitForAssets(doc);
    const flow = doc.getElementById('flow');
    const contentWidth = (page.width - page.left - page.right) * MM_TO_PX;
    if (heightOf(flow) > 0) {
      const footEl = doc.querySelector('#foot .ft');
      const footH = footEl ? heightOf(footEl) + 6 : 0;
      const capacity = (page.height - page.top - page.bottom) * MM_TO_PX - footH;
      flow.querySelectorAll('table[data-split]').forEach((table) => {
        fitTable(table, contentWidth);
        freezeColumns(table);
        splitTallRows(table, capacity - (table.tHead ? heightOf(table.tHead) : 0) - 20);
      });
      const pages = paginate(flow, capacity, config);
      return {
        css, width: page.width, height: page.height, title: titleText(model), config,
        pages: pages.map((html, i) => pageHtml(html, footerHtml(config, i + 1, pages.length, model), model.watermark)),
      };
    }
    return quickLayout(model, config, options);
  } finally {
    frame.remove();
  }
}

/** Several documents, or several copies, as one job. All pages must have the same paper. */
export function joinLayouts(layouts) {
  const list = layouts.filter(Boolean);
  if (list.length === 0) return null;
  return list.length === 1 ? list[0] : { ...list[0], parts: list, pages: list.flatMap((l) => l.pages) };
}

/** The pages as elements: `.tzd` holds one page each. Layouts with different styles keep their own style scope. */
export function layoutBody(layout) {
  const parts = layout.parts || [layout];
  return parts.map((part, i) => `<div class="tzd-doc tzd-doc-${i}">${part.pages.map((html) => `<div class="tzd"><div class="pg">${html}</div></div>`).join('')}</div>`).join('');
}

/** Limits a document's style sheet to the pages inside `scope`. */
export const scopeCss = (css, scope) => css.replace(/(^|\}|,)\s*\.tzd(?=[\s,{.:])/g, (m, lead) => `${lead}\n${scope} .tzd`);

export function layoutCss(layout) {
  const parts = layout.parts || [layout];
  if (parts.length === 1) return parts[0].css;
  // One style sheet per document, limited to its own pages (font faces stay global).
  return parts.map((part, i) => scopeCss(part.css, `.tzd-doc-${i}`)).join('\n');
}

/** Style of the print job: the page is the paper itself, so the browser adds no margins, headers or footers. */
export function printCss(layout) {
  const parts = layout.parts || [layout];
  const size = (p) => `${round(p.width)}mm ${round(p.height)}mm`;
  return `${parts.map((p, i) => `@page doc${i}{size:${size(p)};margin:0}.tzd-doc-${i}{page:doc${i}}`).join('')}
@page{size:${size(layout)};margin:0}
html,body{margin:0;padding:0}
.tzd{break-after:page;page-break-after:always;break-inside:avoid}
.tzd-doc:last-child .tzd:last-child{break-after:auto;page-break-after:auto}
@media print{.tzd .pg{height:calc(${round(layout.height)}mm - 0.4mm)}}`;
}
const round = (n) => Math.round(n * 100) / 100;
