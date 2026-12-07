/**
 * Extra fields of a document that have no database column of their own. They are stored in the document's
 * `customFieldsJson`; the server merges what a screen sends, so a screen that does not know a field never erases it.
 */
export const SUPPLY_TYPES = [
  { value: '', label: 'Regular' },
  { value: 'EXPORT', label: 'Export' },
  { value: 'SEZ', label: 'SEZ supply' },
  { value: 'DEEMED_EXPORT', label: 'Deemed export' },
];
export const IMPORT_TYPES = [
  { value: '', label: 'Not an import' },
  { value: 'IMPORT_GOODS', label: 'Import of goods' },
  { value: 'IMPORT_SERVICES', label: 'Import of services' },
];

const EXTRA_KEYS = ['vehicleNo', 'reverseCharge', 'supplyType', 'importType'];
const isAllowed = (list, v) => list.some((o) => o.value && o.value === v);

function parse(json) {
  if (!json || typeof json !== 'string') return {};
  try {
    const v = JSON.parse(json);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

/** The stored JSON as the fields the screens, prints and GST reports read. */
export function readDocumentExtras(customFieldsJson) {
  const c = parse(customFieldsJson);
  const supplyType = isAllowed(SUPPLY_TYPES, c.supplyType) ? c.supplyType : '';
  const importType = isAllowed(IMPORT_TYPES, c.importType) ? c.importType : '';
  const extras = {
    vehicleNo: typeof c.vehicleNo === 'string' ? c.vehicleNo : '',
    reverseCharge: c.reverseCharge === true,
    supplyType,
    importType,
  };
  if (supplyType === 'EXPORT' || supplyType === 'SEZ') extras.invoiceType = supplyType;
  if (supplyType === 'DEEMED_EXPORT') extras.isDeemedExport = true;
  if (importType) extras.billType = importType;
  return extras;
}

/** What a save sends: only the fields its screen has. An emptied field is sent as null, which removes it. */
export function writeDocumentExtras(voucher) {
  const out = typeof voucher?.customFieldsJson === 'string' ? parse(voucher.customFieldsJson) : {};
  EXTRA_KEYS.forEach((k) => {
    if (voucher?.[k] === undefined) return;
    const v = typeof voucher[k] === 'string' ? voucher[k].trim() : voucher[k];
    out[k] = v ? v : null;
  });
  return Object.keys(out).length > 0 ? JSON.stringify(out) : '';
}
