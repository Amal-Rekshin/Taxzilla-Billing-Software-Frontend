import { useMemo } from 'react';
import settingsStorage from '../utils/settingsStorage';
import { useFirmSetting } from '../hooks/useFirmSettings';

export const COMMON_GST_RATES = [
  "None",
  "IGST@0%",
  "GST@0%",
  "IGST@0.25%",
  "GST@0.25%",
  "IGST@3%",
  "GST@3%",
  "IGST@5%",
  "GST@5%",
  "IGST@12%",
  "GST@12%",
  "IGST@18%",
  "GST@18%",
  "IGST@28%",
  "GST@28%",
  "IGST@40%",
  "GST@40%",
  "Exempt",
];

/**
 * Builds the GST rate dropdown list exclusively from the active firm's
 * Taxes & GST settings (`taxGroupsList` and `taxRatesList`), plus 'None' and 'Exempt'.
 */
export function buildActiveGstRatesList({ enableGst = true, taxGroupsList, taxRatesList } = {}) {
  if (enableGst === false) {
    return ['None', 'Exempt'];
  }
  const hasConfiguredGroups = Array.isArray(taxGroupsList);
  const hasConfiguredRates = Array.isArray(taxRatesList);
  if (!hasConfiguredGroups && !hasConfiguredRates) {
    return COMMON_GST_RATES;
  }
  const names = [];
  if (hasConfiguredGroups) {
    taxGroupsList.forEach((g) => {
      if (g?.name) names.push(String(g.name).trim());
    });
  }
  if (hasConfiguredRates) {
    taxRatesList.forEach((r) => {
      if (r?.name) names.push(String(r.name).trim());
    });
  }
  const unique = [...new Set(names.filter((n) => n && n !== 'None' && n !== 'Exempt'))];
  return ['None', ...unique, 'Exempt'];
}

/**
 * Returns dynamic list of GST rates configured in Taxes & GST settings
 * for the active firm/user (only what is stored on the Taxes & GST page).
 */
export const getActiveGstRates = (firmId) => {
  try {
    const settings = settingsStorage?.getSettings?.(firmId);
    if (!settings) return COMMON_GST_RATES;
    return buildActiveGstRatesList({
      enableGst: settings.enableGst !== false,
      taxGroupsList: settings.taxGroupsList,
      taxRatesList: settings.taxRatesList,
    });
  } catch {
    return COMMON_GST_RATES;
  }
};

/**
 * React hook returning the active firm's configured GST rates & tax groups.
 * Automatically updates when Taxes & GST settings change or when switching firms.
 */
export function useActiveGstRates() {
  const enableGst = useFirmSetting('enableGst', true);
  const taxGroupsList = useFirmSetting('taxGroupsList', null);
  const taxRatesList = useFirmSetting('taxRatesList', null);
  return useMemo(
    () => buildActiveGstRatesList({ enableGst: enableGst !== false, taxGroupsList, taxRatesList }),
    [enableGst, taxGroupsList, taxRatesList]
  );
}

/**
 * Extracts numeric tax percentage from tax string or value.
 * Supports strings like 'GST@18%', 'IGST@0.25%', '5%', '18', etc.
 * Returns 0 for 'None', 'Exempt', 'Exempted', 'Select', 'Sel', '', etc.
 */
export const getTaxRateNumber = (rateStr) => {
  if (!rateStr) return 0;
  const str = String(rateStr).trim();
  if (['none', 'exempt', 'exempted', 'select', 'sel'].includes(str.toLowerCase())) {
    return 0;
  }
  const match = str.match(/([0-9.]+)/);
  if (match) {
    return parseFloat(match[1]) || 0;
  }
  return 0;
};

export {
  DEFAULT_INDIAN_STATES,
  INDIAN_STATES,
  fetchIndianStates,
  getIndianStates,
  getStateCode,
  getStateName,
  isIndianState,
  useIndianStates,
} from './indianStates';
