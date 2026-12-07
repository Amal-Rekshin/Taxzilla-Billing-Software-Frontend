/**
 * Writes the laid-out pages of a document into a PDF, shape by shape: every background, line, picture and word goes to
 * the exact place it has on the page. The text stays real text (it can be searched and copied).
 *
 * Text in a script the PDF fonts do not contain (Tamil, Hindi, …) is drawn as a sharp picture at the same place, so no
 * letter is ever lost.
 */
import { FONT_URLS } from './documentHtml';
import { createDocumentFrame, layoutBody, layoutCss, waitForAssets, writeFrame } from './documentLayout';
import { MM_TO_PX, fontSetup } from './pageSetup';

const PX_TO_PT = 72 / 96;
const fontData = new Map();

async function loadFont(url) {
  if (!fontData.has(url)) {
    fontData.set(url, (async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error('font');
      const bytes = new Uint8Array(await res.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(binary);
    })().catch((err) => {
      fontData.delete(url);
      throw err;
    }));
  }
  return fontData.get(url);
}

/** Registers the document fonts. Returns false when they cannot be loaded (the standard PDF fonts are used then). */
async function registerFonts(pdf, families) {
  try {
    for (const family of families) {
      const urls = FONT_URLS[family];
      const [regular, bold] = await Promise.all(urls.map(loadFont));
      pdf.addFileToVFS(`${family}-400.ttf`, regular);
      pdf.addFont(`${family}-400.ttf`, family, 'normal');
      pdf.addFileToVFS(`${family}-700.ttf`, bold);
      pdf.addFont(`${family}-700.ttf`, family, 'bold');
    }
    return true;
  } catch {
    return false;
  }
}

const parseColor = (value) => {
  const m = String(value || '').match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+%?))?/);
  if (!m) return null;
  const alpha = m[4] === undefined ? 1 : String(m[4]).endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
  return alpha === 0 ? null : [Math.round(+m[1]), Math.round(+m[2]), Math.round(+m[3])];
};

/** Letters the fonts shipped with documents contain: Latin (with accents), punctuation and currency signs. */
const EMBEDDED_OK = /^[ -~ -ɏ‐-‧‰-›₠-₿™−]+$/;
/** Letters the standard PDF fonts contain. */
const STANDARD_OK = /^[ -~ -ÿ]+$/;

class PageWriter {
  constructor(pdf, win, fontName, hasFonts) {
    this.pdf = pdf;
    this.win = win;
    this.fontName = fontName;
    this.hasFonts = hasFonts;
    this.ascents = new Map();
    this.canvas = win.document.createElement('canvas');
  }

  x(v) { return (v - this.origin.left) * PX_TO_PT; }

  y(v) { return (v - this.origin.top) * PX_TO_PT; }

  ascent(style) {
    const key = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    if (!this.ascents.has(key)) {
      const ctx = this.canvas.getContext?.('2d');
      let value = null;
      if (ctx) {
        ctx.font = key;
        const m = ctx.measureText('Hg');
        if (m.fontBoundingBoxAscent && m.fontBoundingBoxDescent) value = m.fontBoundingBoxAscent / (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent);
      }
      this.ascents.set(key, value ?? 0.8);
    }
    return this.ascents.get(key);
  }

  async page(el) {
    this.origin = el.getBoundingClientRect();
    await this.node(el);
  }

  async node(el) {
    const style = this.win.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return;
    this.box(el, style);
    if (el.tagName === 'IMG') {
      await this.image(el);
      return;
    }
    if (el.tagName?.toLowerCase() === 'svg') {
      await this.svg(el);
      return;
    }
    for (const child of Array.from(el.childNodes)) {
      if (child.nodeType === 3) this.text(child, style);
      else if (child.nodeType === 1) await this.node(child);
    }
  }

  box(el, style) {
    const bg = parseColor(style.backgroundColor);
    const sides = ['Top', 'Right', 'Bottom', 'Left'].map((s) => ({ s, w: parseFloat(style[`border${s}Width`]) || 0, st: style[`border${s}Style`], c: parseColor(style[`border${s}Color`]) }));
    const drawn = sides.filter((b) => b.w > 0 && b.c && b.st !== 'none' && b.st !== 'hidden');
    if (!bg && drawn.length === 0) return;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const { pdf } = this;
    const [x, y, w, h] = [this.x(r.left), this.y(r.top), r.width * PX_TO_PT, r.height * PX_TO_PT];
    const radius = (parseFloat(style.borderTopLeftRadius) || 0) * PX_TO_PT;
    const uniform = drawn.length === 4 && drawn.every((b) => b.w === drawn[0].w && String(b.c) === String(drawn[0].c));
    if (bg) {
      pdf.setFillColor(...bg);
      if (radius > 0) pdf.roundedRect(x, y, w, h, radius, radius, 'F');
      else pdf.rect(x, y, w, h, 'F');
    }
    if (uniform && radius > 0) {
      const lw = drawn[0].w * PX_TO_PT;
      pdf.setDrawColor(...drawn[0].c);
      pdf.setLineWidth(lw);
      pdf.setLineDashPattern([], 0);
      pdf.roundedRect(x + lw / 2, y + lw / 2, w - lw, h - lw, radius, radius, 'S');
      return;
    }
    const collapsed = style.borderCollapse === 'collapse' && /^(TD|TH)$/.test(el.tagName);
    drawn.forEach((b) => {
      const lw = b.w * PX_TO_PT;
      // Shared table borders are drawn on the edge itself, other borders inside their box.
      const o = collapsed ? 0 : lw / 2;
      pdf.setDrawColor(...b.c);
      pdf.setLineWidth(lw);
      pdf.setLineDashPattern(b.st === 'dashed' ? [lw * 3, lw * 2] : [], 0);
      if (b.s === 'Top') pdf.line(x, y + o, x + w, y + o);
      else if (b.s === 'Bottom') pdf.line(x, y + h - o, x + w, y + h - o);
      else if (b.s === 'Left') pdf.line(x + o, y, x + o, y + h);
      else pdf.line(x + w - o, y, x + w - o, y + h);
    });
    pdf.setLineDashPattern([], 0);
  }

  /** The words of a text node, grouped into the lines the browser made of them. */
  lines(node) {
    const text = node.nodeValue;
    const range = node.ownerDocument.createRange();
    const out = [];
    const re = /\S+/g;
    let m;
    const push = (word, rect, start) => {
      const last = out[out.length - 1];
      if (last && Math.abs(last.top - rect.top) < 1.5 && rect.left >= last.right - 0.5) {
        const gapText = text.slice(last.end, start);
        last.text += / /.test(gapText) ? gapText.replace(/[^ ]/g, ' ') : gapText ? ' ' : '';
        last.text += word;
        last.right = rect.right;
      } else out.push({ text: word, top: rect.top, left: rect.left, right: rect.right, height: rect.height, end: 0 });
      out[out.length - 1].end = start + word.length;
    };
    while ((m = re.exec(text))) {
      range.setStart(node, m.index);
      range.setEnd(node, m.index + m[0].length);
      const rects = range.getClientRects ? Array.from(range.getClientRects()).filter((r) => r.width > 0) : [];
      if (rects.length === 1) push(m[0], rects[0], m.index);
      else if (rects.length > 1) {
        // A long word broken over lines: place it letter by letter.
        for (let i = 0; i < m[0].length; i += 1) {
          range.setStart(node, m.index + i);
          range.setEnd(node, m.index + i + 1);
          const r = range.getClientRects()[0];
          if (r) push(m[0][i], r, m.index + i);
        }
      }
    }
    return out;
  }

  text(node, style) {
    if (!node.nodeValue || !/\S/.test(node.nodeValue)) return;
    const color = parseColor(style.color) || [15, 23, 42];
    const size = parseFloat(style.fontSize) || 10;
    const bold = (parseInt(style.fontWeight, 10) || 400) >= 600;
    const upper = style.textTransform === 'uppercase';
    this.lines(node).forEach((line) => {
      const value = upper ? line.text.toUpperCase() : line.text;
      const width = line.right - line.left;
      const baseline = line.top + line.height * this.ascent(style);
      const embedded = this.hasFonts && /^TZ/.test(this.fontName);
      if (embedded ? EMBEDDED_OK.test(value) : STANDARD_OK.test(value)) {
        this.run(value, line.left, baseline, width, size, this.fontName, bold, color);
      } else if (this.hasFonts && EMBEDDED_OK.test(value)) {
        this.mixed(value, line, baseline, size, bold, color, style);
      } else this.picture(value, line, style, color);
    });
  }

  run(value, left, baseline, width, sizePx, font, bold, color) {
    const { pdf } = this;
    pdf.setFont(this.hasFonts || !/^TZ/.test(font) ? font : 'helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(sizePx * PX_TO_PT);
    pdf.setTextColor(...color);
    const natural = pdf.getTextWidth(value);
    const target = width * PX_TO_PT;
    // Exactly as wide as on the page: rounding differences are spread between the letters.
    const charSpace = value.length > 1 && natural > 0 && target > 0 ? Math.max(-0.6, Math.min(0.6, (target - natural) / (value.length - 1))) : 0;
    pdf.text(value, this.x(left), this.y(baseline), { charSpace });
  }

  /** A standard font has no ₹ sign: the sign comes from the document font, the rest stays as it is. */
  mixed(value, line, baseline, size, bold, color, style) {
    const ctx = this.canvas.getContext?.('2d');
    const parts = value.match(/[ -~ -ÿ]+|[^ -~ -ÿ]+/g) || [value];
    const total = line.right - line.left;
    if (!ctx || parts.length === 1) {
      this.run(value, line.left, baseline, total, size, 'TZInter', bold, color);
      return;
    }
    ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const widths = parts.map((p) => ctx.measureText(p).width);
    const scale = total / (widths.reduce((a, b) => a + b, 0) || total);
    let left = line.left;
    parts.forEach((p, i) => {
      const w = widths[i] * scale;
      this.run(p, left, baseline, w, size, STANDARD_OK.test(p) ? this.fontName : 'TZInter', bold, color);
      left += w;
    });
  }

  picture(value, line, style, color) {
    const scale = 4;
    const canvas = this.win.document.createElement('canvas');
    const pad = 2;
    const w = line.right - line.left;
    canvas.width = Math.max(1, Math.ceil((w + pad * 2) * scale));
    canvas.height = Math.max(1, Math.ceil((line.height + pad * 2) * scale));
    const ctx = canvas.getContext?.('2d');
    if (!ctx) return;
    ctx.scale(scale, scale);
    ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    ctx.fillStyle = `rgb(${color.join(',')})`;
    ctx.fillText(value, pad, pad + line.height * this.ascent(style));
    this.pdf.addImage(canvas.toDataURL('image/png'), 'PNG', this.x(line.left - pad), this.y(line.top - pad), (w + pad * 2) * PX_TO_PT, (line.height + pad * 2) * PX_TO_PT, undefined, 'FAST');
  }

  /** Places a picture keeping its proportions, as `object-fit: contain` does on the page. */
  place(source, natural, rect, format = 'PNG') {
    const scale = natural.w && natural.h ? Math.min(rect.width / natural.w, rect.height / natural.h) : 1;
    const w = natural.w ? natural.w * scale : rect.width;
    const h = natural.h ? natural.h * scale : rect.height;
    this.pdf.addImage(source, format, this.x(rect.left + (rect.width - w) / 2), this.y(rect.top + (rect.height - h) / 2), w * PX_TO_PT, h * PX_TO_PT, undefined, 'FAST');
  }

  async image(img) {
    const rect = img.getBoundingClientRect();
    if (!rect.width || !rect.height || !img.naturalWidth) return;
    try {
      // Redrawn at print quality (about 300 dpi), which also turns SVG / WebP pictures into something a PDF can hold.
      const scale = Math.min(1, (Math.max(rect.width, rect.height) * 4) / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = this.win.document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = scale < 1;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      this.place(canvas.toDataURL('image/png'), { w: canvas.width, h: canvas.height }, rect);
    } catch {
      /* a picture from another site that does not allow copying is left out */
    }
  }

  async svg(el) {
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    try {
      const source = new this.win.XMLSerializer().serializeToString(el);
      const img = new this.win.Image();
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
      await img.decode();
      const canvas = this.win.document.createElement('canvas');
      canvas.width = Math.round(rect.width * 3);
      canvas.height = Math.round(rect.height * 3);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      this.place(canvas.toDataURL('image/png'), { w: canvas.width, h: canvas.height }, rect);
    } catch {
      /* a chart that cannot be drawn is left out */
    }
  }
}

/** Builds the jsPDF document of a layout. */
export async function buildPdf(layout) {
  const { jsPDF } = await import('jspdf');
  const parts = layout.parts || [layout];
  const size = (p) => [p.width * MM_TO_PX * PX_TO_PT, p.height * MM_TO_PX * PX_TO_PT];
  const orient = (p) => (p.width > p.height ? 'landscape' : 'portrait');
  const pdf = new jsPDF({ unit: 'pt', format: size(parts[0]), orientation: orient(parts[0]), compress: true });
  pdf.setProperties({ title: layout.title || 'Document', creator: 'Taxzilla' });
  const families = [...new Set(['TZInter', ...parts.map((p) => fontSetup(p.config).pdf).filter((f) => f.startsWith('TZ'))])];
  const hasFonts = await registerFonts(pdf, families);

  const frame = createDocumentFrame(Math.max(...parts.map((p) => p.width)));
  try {
    const doc = writeFrame(frame, { css: layoutCss(layout), body: layoutBody(layout) });
    await waitForAssets(doc);
    let first = true;
    for (let i = 0; i < parts.length; i += 1) {
      const font = fontSetup(parts[i].config).pdf;
      const writer = new PageWriter(pdf, frame.contentWindow, font, hasFonts);
      for (const el of Array.from(doc.querySelectorAll(`.tzd-doc-${i} .tzd`))) {
        if (!first) pdf.addPage(size(parts[i]), orient(parts[i]));
        first = false;
        await writer.page(el);
      }
    }
    return pdf;
  } finally {
    frame.remove();
  }
}
