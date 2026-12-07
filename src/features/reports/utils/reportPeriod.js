import { getLiveDatePresets } from '../../../utils/dateUtils';

/** Period presets offered by every dated report, in the order users pick them. */
export const PERIOD_PRESETS = [
  'Today',
  'Yesterday',
  'This Week',
  'This Month',
  'Previous Month',
  'This Quarter',
  'Previous Quarter',
  'This Financial Year',
  'Previous Financial Year',
  'All Dates',
  'Custom',
];

/** ISO yyyy-mm-dd range of a preset ('' = open end). */
export function presetRange(preset, presets = getLiveDatePresets()) {
  const p = presets[preset];
  return { from: p?.startInput || '', to: p?.endInput || '' };
}

/** Validation shared by dated reports. Returns an error message or null. */
export function validateDateRange({ from, to }) {
  if (from && to && from > to) return 'The start date is after the end date.';
  return null;
}
