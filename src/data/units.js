/**
 * units.js
 * Comprehensive master list of measurement units for billing, sales, purchases, and items in Taxzilla.
 * Follows standard GST UQC (Unit Quantity Code) guidelines.
 */

export const DEFAULT_UNITS_LIST = [
  { value: 'NOS', label: 'NOS (Numbers)', shortName: 'Nos', fullName: 'NUMBERS' },
  { value: 'PCS', label: 'PCS (Pieces)', shortName: 'Pcs', fullName: 'PIECES' },
  { value: 'BOX', label: 'BOX (Boxes)', shortName: 'Box', fullName: 'BOX' },
  { value: 'BAG', label: 'BAG (Bags)', shortName: 'Bag', fullName: 'BAGS' },
  { value: 'BTL', label: 'BTL (Bottles)', shortName: 'Btl', fullName: 'BOTTLES' },
  { value: 'BUN', label: 'BUN (Bundles)', shortName: 'Bdl', fullName: 'BUNDLES' },
  { value: 'CAN', label: 'CAN (Cans)', shortName: 'Can', fullName: 'CANS' },
  { value: 'CTN', label: 'CTN (Cartons)', shortName: 'Ctn', fullName: 'CARTONS' },
  { value: 'CBM', label: 'CBM (Cubic Meters)', shortName: 'Mtq', fullName: 'CUBIC METER' },
  { value: 'DAY', label: 'DAY (Days)', shortName: 'Day', fullName: 'DAY' },
  { value: 'DOZ', label: 'DOZ (Dozens)', shortName: 'Dzn', fullName: 'DOZENS' },
  { value: 'GMS', label: 'GMS (Grams)', shortName: 'Gm', fullName: 'GRAMMES' },
  { value: 'HRS', label: 'HRS (Hours)', shortName: 'Hur', fullName: 'HOUR' },
  { value: 'KG', label: 'KG (Kilograms)', shortName: 'Kg', fullName: 'KILOGRAMS' },
  { value: 'KGS', label: 'KGS (Kilograms)', shortName: 'Kgs', fullName: 'KILOGRAMS' },
  { value: 'KMS', label: 'KMS (Kilometers)', shortName: 'Kmt', fullName: 'KILOMETER' },
  { value: 'LTR', label: 'LTR (Liters)', shortName: 'Ltr', fullName: 'LITRE' },
  { value: 'MLS', label: 'MLS (Milliliters)', shortName: 'Ml', fullName: 'MILILITRE' },
  { value: 'MTR', label: 'MTR (Meters)', shortName: 'Mtr', fullName: 'METERS' },
  { value: 'PAC', label: 'PAC (Packs)', shortName: 'Pac', fullName: 'PACKS' },
  { value: 'PKT', label: 'PKT (Packets)', shortName: 'Pkt', fullName: 'PACKETS' },
  { value: 'PRS', label: 'PRS (Pairs)', shortName: 'Prs', fullName: 'PAIRS' },
  { value: 'QTL', label: 'QTL (Quintal)', shortName: 'Qtl', fullName: 'QUINTAL' },
  { value: 'ROL', label: 'ROL (Rolls)', shortName: 'Rol', fullName: 'ROLLS' },
  { value: 'SER', label: 'SER (Services)', shortName: 'Ser', fullName: 'SERVICE' },
  { value: 'SET', label: 'SET (Sets)', shortName: 'Set', fullName: 'SET' },
  { value: 'SQF', label: 'SQF (Square Feet)', shortName: 'Sqf', fullName: 'SQUARE FEET' },
  { value: 'SQM', label: 'SQM (Square Meters)', shortName: 'Sqm', fullName: 'SQUARE METERS' },
  { value: 'TBS', label: 'TBS (Tablets)', shortName: 'Tbs', fullName: 'TABLETS' },
  { value: 'TUB', label: 'TUB (Tubes)', shortName: 'Tub', fullName: 'TUBES' },
  { value: 'UNT', label: 'UNT (Units)', shortName: 'Unt', fullName: 'UNITS' },
  { value: 'NONE', label: 'NONE', shortName: 'None', fullName: 'NONE' },
];

/**
 * Normalizes legacy values like 'NO...' or lowercase into a valid unit
 */
export function normalizeUnit(unitVal) {
  if (!unitVal) return 'NOS';
  const trimmed = String(unitVal).trim();
  if (trimmed === 'NO...' || trimmed === 'N' || trimmed.toUpperCase() === 'NUMBERS') {
    return 'NOS';
  }
  const match = DEFAULT_UNITS_LIST.find(
    (u) =>
      u.value.toUpperCase() === trimmed.toUpperCase() ||
      u.shortName.toUpperCase() === trimmed.toUpperCase() ||
      u.fullName.toUpperCase() === trimmed.toUpperCase()
  );
  return match ? match.value : trimmed.toUpperCase();
}

import itemsStorage from '../utils/itemsStorage';

/**
 * Returns merged units from DEFAULT_UNITS_LIST and any custom units added in storage
 */
export function getAvailableUnits() {
  try {
    const stored = itemsStorage.getUnits();
    if (Array.isArray(stored)) {
      const customUnits = stored
        .filter((u) => u && (u.shortName || u.fullName || u.name))
        .map((u) => ({
          value: (u.shortName || u.fullName || u.name || '').toUpperCase(),
          label: `${(u.shortName || u.name || '').toUpperCase()} (${u.fullName || u.name || ''})`,
          shortName: u.shortName || u.name || '',
          fullName: u.fullName || u.name || '',
        }));

      // Merge without duplicates
      const seen = new Set();
      const merged = [];
      [...DEFAULT_UNITS_LIST, ...customUnits].forEach((item) => {
        const key = item.value.toUpperCase();
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(item);
        }
      });
      return merged;
    }
  } catch (e) {}
  return DEFAULT_UNITS_LIST;
}

export default DEFAULT_UNITS_LIST;
