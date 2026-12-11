import { businessProfileService } from '../utils/businessProfile';
import { getResolvedServerThermal } from '../utils/printConfigurationResolver';
import settingsStorage, { getActiveFirmId } from '../utils/settingsStorage';

// Thermal settings are stored per firm in the server-side 'thermal' namespace.
export const DEFAULT_THERMAL_SETTINGS = {
  // Theme & Layout
  selectedTheme: 'theme1', // 'theme1' | 'theme2' | 'theme3' | 'theme4'
  makeThermalDefault: false,

  // Page Size
  pageSize: '2_INCH', // '2_INCH' | '3_INCH' | '4_INCH' | 'CUSTOM'
  customChars: 48,

  // Text Size & Printing Type
  textSize: 'Small', // 'Regular' | 'Small'
  printingType: 'Text Printing', // 'Text Printing' | 'Graphic Printing'
  useBoldStyling: true,
  autoCutPaper: false,
  openCashDrawer: false,
  extraLinesAtEnd: 0,
  numberOfCopies: 1,

  // Print Company Info / Header
  printCompanyName: true,
  companyName: '',
  printCompanyLogo: true,
  companyLogoUrl: '',
  printAddress: true,
  address: '',
  printEmail: true,
  email: '',
  printPhone: true,
  phone: '',
  printGstin: true,
  gstin: '',
  transactionName: 'Tax Invoice',

  // Item Table
  showSNo: true,
  showHsnSac: true,
  showUom: true,
  showMrp: true,
  showDescription: true,

  // Additional Item Details
  showBatchNo: true,
  showExpDate: true,
  showMfgDate: true,
  showSize: true,
  showModelNo: true,
  showSerialNo: true,

  // Totals & Taxes
  showTotalQuantity: true,
  amountWithDecimal: true,
  showReceivedAmount: true,
  showBalanceAmount: true,
  showCurrentPartyBalance: false,
  showTaxDetails: true,
  showYouSaved: true,
  printAmountGrouping: true,
  amountInWords: 'Indian', // 'Indian' | 'English' | 'None'

  // Footer
  printDescription: true,
  descriptionText: 'Thank you for your business! Visit again.',
  printTerms: true,
  termsText: 'Goods once sold cannot be returned without original receipt. Disputes subject to local jurisdiction.',
};

/** Effective thermal settings for a firm: defaults, then what the firm/user saved. */
export function getThermalSettings(firmId = getActiveFirmId()) {
  const serverSaved = getResolvedServerThermal(firmId);
  const saved = serverSaved || settingsStorage.getNamespace('thermal', null, firmId);
  // The profile in memory is the active firm's; another firm's receipt is never filled from it.
  const profile = firmId === getActiveFirmId() ? businessProfileService.getProfile() || {} : {};
  const base = {
    ...DEFAULT_THERMAL_SETTINGS,
    companyName: profile.businessName || '',
    address: profile.businessAddress || '',
    email: profile.email || '',
    phone: profile.phoneNumber || '',
    gstin: profile.gstin || '',
  };
  return { ...base, ...(saved && typeof saved === 'object' ? saved : {}) };
}
