/**
 * colorPaletteGenerator.js
 * Automatic harmonious palette generator from a single base color
 * with WCAG 2.1 AA luminance & contrast checking.
 */

export function hexToRgb(hex) {
  if (!hex || typeof hex !== 'string') return { r: 0, g: 0, b: 0 };
  const cleanHex = hex.replace('#', '').trim();
  const fullHex = cleanHex.length === 3
    ? cleanHex.split('').map((c) => c + c).join('')
    : cleanHex;

  const num = parseInt(fullHex, 16);
  if (isNaN(num) || fullHex.length !== 6) return { r: 0, g: 0, b: 0 };

  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r, g, b) {
  const toHex = (c) => {
    const clamped = Math.max(0, Math.min(255, Math.round(c)));
    return clamped.toString(16).padStart(2, '0').toUpperCase();
  };
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Calculates relative luminance as defined by WCAG 2.1
 */
export function getRelativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const transform = (val) => {
    const s = val / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * transform(r) + 0.7152 * transform(g) + 0.0722 * transform(b);
}

/**
 * Calculates WCAG contrast ratio between two hex colors (1:1 to 21:1)
 */
export function getContrastRatio(hex1, hex2) {
  const lum1 = getRelativeLuminance(hex1);
  const lum2 = getRelativeLuminance(hex2);
  const brighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);
  return (brighter + 0.05) / (darker + 0.05);
}

/**
 * Checks contrast against WCAG AA standards (4.5:1 for body text, 3.0:1 for large/headers)
 */
export function checkColorContrast(colors = {}) {
  const warnings = [];

  const headerBg = colors.headerBg || colors.primary || '#753C8D';
  const headerText = colors.headerText || '#FFFFFF';
  const headerContrast = getContrastRatio(headerBg, headerText);

  if (headerContrast < 4.5) {
    warnings.push({
      field: 'headerText',
      ratio: headerContrast.toFixed(2),
      message: `Low contrast between Header Text (${headerText}) and Header Background (${headerBg}) — ${headerContrast.toFixed(2)}:1 (minimum 4.5:1 recommended).`,
    });
  }

  const textColor = colors.text || '#1E293B';
  const accentColor = colors.accent || '#F4ECF7';
  const accentContrast = getContrastRatio(accentColor, textColor);

  if (accentContrast < 4.5) {
    warnings.push({
      field: 'text',
      ratio: accentContrast.toFixed(2),
      message: `Low contrast between Body Text (${textColor}) and Accent Box (${accentColor}) — ${accentContrast.toFixed(2)}:1.`,
    });
  }

  return {
    isValid: warnings.length === 0,
    warnings,
    headerContrast: Number(headerContrast.toFixed(2)),
  };
}

/**
 * Generates a full 7-color harmonious palette from a single base color hex.
 */
export function generatePaletteFromBase(baseHex) {
  const rgb = hexToRgb(baseHex);

  // Darkened secondary
  const secondary = rgbToHex(rgb.r * 0.7, rgb.g * 0.65, rgb.b * 0.75);

  // Header background equals base
  const headerBg = baseHex.toUpperCase();

  // Header text chooses white or dark depending on background luminance
  const lum = getRelativeLuminance(baseHex);
  const headerText = lum > 0.4 ? '#0F172A' : '#FFFFFF';

  // Light tinted accent
  const accent = rgbToHex(
    rgb.r + (255 - rgb.r) * 0.9,
    rgb.g + (255 - rgb.g) * 0.9,
    rgb.b + (255 - rgb.b) * 0.9
  );

  // Border tinted
  const border = rgbToHex(
    rgb.r + (255 - rgb.r) * 0.8,
    rgb.g + (255 - rgb.g) * 0.8,
    rgb.b + (255 - rgb.b) * 0.8
  );

  // Clean dark slate text
  const text = '#1E293B';

  return {
    primary: baseHex.toUpperCase(),
    secondary,
    headerBg,
    headerText,
    accent,
    text,
    border,
  };
}
