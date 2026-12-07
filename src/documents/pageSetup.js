/** Paper, margins and fonts of a print configuration. Shared by preview, print and PDF. */

export const PAPER_MM = {
  A4: [210, 297],
  A5: [148, 210],
  LETTER: [215.9, 279.4],
  LEGAL: [215.9, 355.6],
};
export const MM_TO_PX = 96 / 25.4;

const clamp = (v, min, max, fallback) => {
  const n = Number(v);
  return v === null || v === undefined || v === '' || !Number.isFinite(n) ? fallback : Math.min(max, Math.max(min, n));
};

/** { width, height, top, right, bottom, left } in millimetres. */
export function pageSetup(config = {}) {
  const name = String(config.paperSize || 'A4').toUpperCase();
  let [w, h] = PAPER_MM[name] || PAPER_MM.A4;
  if (name === 'CUSTOM') {
    w = clamp(config.customWidth, 50, 600, 210);
    h = clamp(config.customHeight, 50, 900, 297);
  }
  if (String(config.orientation || 'Portrait').toLowerCase() === 'landscape' && name !== 'CUSTOM') [w, h] = [h, w];
  // A margin may never eat the page: each is limited to a third of its side.
  return {
    width: w,
    height: h,
    top: clamp(config.topMargin, 0, h / 3, 10) + clamp(config.extraSpacePdf, 0, h / 3, 0),
    right: clamp(config.rightMargin, 0, w / 3, 10),
    bottom: clamp(config.bottomMargin, 0, h / 3, 10),
    left: clamp(config.leftMargin, 0, w / 3, 10),
  };
}

/** The font of a configuration: what the page uses, and the name the PDF writer uses for the same shapes. */
export function fontSetup(config = {}) {
  const first = String(config.fontFamily || config.defaultFont || 'Inter').split(',')[0].replace(/["']/g, '').trim().toLowerCase();
  if (first === 'roboto') return { css: "'TZ Roboto', 'TZ Inter', sans-serif", pdf: 'TZRoboto' };
  if (first === 'arial' || first === 'helvetica') return { css: "Arial, Helvetica, 'TZ Inter', sans-serif", pdf: 'helvetica' };
  if (first.startsWith('times')) return { css: "'Times New Roman', Times, 'TZ Inter', serif", pdf: 'times' };
  if (first.startsWith('courier')) return { css: "'Courier New', Courier, 'TZ Inter', monospace", pdf: 'courier' };
  return { css: "'TZ Inter', sans-serif", pdf: 'TZInter' };
}

export const A4_WIDTH_PX = Math.round(210 * MM_TO_PX);
