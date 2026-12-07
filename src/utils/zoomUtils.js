/**
 * Utility to apply font-size scaling across the application without altering screen/container dimensions.
 */
export const applyAppZoom = (level) => {
  if (!level) return;

  const percentStr = level.toString().includes('%') ? level.toString() : `${level}%`;
  const numericScale = parseFloat(percentStr) / 100;

  if (isNaN(numericScale)) return;

  // Reset any layout element zoom so screen/container dimensions stay at original size
  if (document.documentElement) {
    document.documentElement.style.zoom = '1';
  }
  if (document.body) {
    document.body.style.zoom = '1';
  }

  // Adjust root font size (16px base * numeric scale), scaling text-xs, text-sm, text-base, text-lg rem fonts
  const baseFontSize = 16 * numericScale;
  document.documentElement.style.fontSize = `${baseFontSize}px`;

  // Custom CSS variable for font scale
  document.documentElement.style.setProperty('--app-font-scale', numericScale.toString());

  // Save setting to sessionStorage
  try {
    sessionStorage.setItem('app_zoom_level', percentStr);
  } catch (e) {
    console.error('Failed to save zoom level to sessionStorage', e);
  }
};

export const getAppZoom = () => {
  try {
    return sessionStorage.getItem('app_zoom_level');
  } catch {
    return '100%';
  }
};

export default applyAppZoom;
