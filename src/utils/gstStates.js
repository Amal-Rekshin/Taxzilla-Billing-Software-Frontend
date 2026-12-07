/**
 * gstStates.js
 * Single source of truth for GST state resolution on the frontend.
 *
 * The table maps each GST state / UT to its 2-digit code, canonical name and common aliases.
 * (The backend mirrors it in com.taxzilla.billing.common.GstStates, so both sides resolve the
 * same input to the same code.)
 *
 * Nothing in here guesses: every resolver returns '' when the input is not recognised, and
 * callers must surface that to the user instead of picking a default state.
 */

export const GST_STATES = [
  { code: '01', name: 'Jammu and Kashmir', aliases: ['Jammu & Kashmir', 'J&K', 'JK'] },
  { code: '02', name: 'Himachal Pradesh', aliases: ['HP'] },
  { code: '03', name: 'Punjab', aliases: ['PB'] },
  { code: '04', name: 'Chandigarh', aliases: ['CH'] },
  { code: '05', name: 'Uttarakhand', aliases: ['Uttaranchal', 'UK'] },
  { code: '06', name: 'Haryana', aliases: ['HR'] },
  { code: '07', name: 'Delhi', aliases: ['New Delhi', 'NCT of Delhi', 'DL'] },
  { code: '08', name: 'Rajasthan', aliases: ['RJ'] },
  { code: '09', name: 'Uttar Pradesh', aliases: ['UP'] },
  { code: '10', name: 'Bihar', aliases: ['BR'] },
  { code: '11', name: 'Sikkim', aliases: ['SK'] },
  { code: '12', name: 'Arunachal Pradesh', aliases: ['AR'] },
  { code: '13', name: 'Nagaland', aliases: ['NL'] },
  { code: '14', name: 'Manipur', aliases: ['MN'] },
  { code: '15', name: 'Mizoram', aliases: ['MZ'] },
  { code: '16', name: 'Tripura', aliases: ['TR'] },
  { code: '17', name: 'Meghalaya', aliases: ['ML'] },
  { code: '18', name: 'Assam', aliases: ['AS'] },
  { code: '19', name: 'West Bengal', aliases: ['WB'] },
  { code: '20', name: 'Jharkhand', aliases: ['JH'] },
  { code: '21', name: 'Odisha', aliases: ['Orissa', 'OD', 'OR'] },
  { code: '22', name: 'Chhattisgarh', aliases: ['Chattisgarh', 'CG'] },
  { code: '23', name: 'Madhya Pradesh', aliases: ['MP'] },
  { code: '24', name: 'Gujarat', aliases: ['GJ'] },
  { code: '25', name: 'Daman and Diu', aliases: ['DD'] },
  {
    code: '26',
    name: 'Dadra and Nagar Haveli and Daman and Diu',
    aliases: ['Dadra and Nagar Haveli', 'DN'],
  },
  { code: '27', name: 'Maharashtra', aliases: ['MH'] },
  { code: '29', name: 'Karnataka', aliases: ['KA'] },
  { code: '30', name: 'Goa', aliases: ['GA'] },
  { code: '31', name: 'Lakshadweep', aliases: ['LD'] },
  { code: '32', name: 'Kerala', aliases: ['KL'] },
  { code: '33', name: 'Tamil Nadu', aliases: ['Tamilnadu', 'TN'] },
  { code: '34', name: 'Puducherry', aliases: ['Pondicherry', 'PY'] },
  { code: '35', name: 'Andaman and Nicobar Islands', aliases: ['Andaman and Nicobar', 'AN'] },
  { code: '36', name: 'Telangana', aliases: ['TS', 'TG'] },
  { code: '37', name: 'Andhra Pradesh', aliases: ['AP'] },
  { code: '38', name: 'Ladakh', aliases: ['LA'] },
  { code: '97', name: 'Other Territory', aliases: [] },
];

const BY_CODE = new Map(GST_STATES.map((s) => [s.code, s]));

export const UT_WITHOUT_LEGISLATURE = new Set(['04', '25', '26', '31', '35', '38', '97']);

export function isUnionTerritoryWithoutLegislature(code) {
  if (!code) return false;
  const cleanCode = String(code).trim().padStart(2, '0');
  return UT_WITHOUT_LEGISLATURE.has(cleanCode);
}

// "&" is spelled out so "Jammu & Kashmir" and "Jammu and Kashmir" are the same key.
const normalizeName = (value) =>
  String(value ?? '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const BY_NAME = new Map();
GST_STATES.forEach((s) => {
  [s.name, ...s.aliases].forEach((n) => {
    const key = normalizeName(n);
    if (key && !BY_NAME.has(key)) BY_NAME.set(key, s);
  });
});

// Names inside longer text ("Chennai, Tamil Nadu 600001"). Two-letter abbreviations are excluded
// here because they would match ordinary words; they only count as the whole input.
// Longest first so "Dadra and Nagar Haveli and Daman and Diu" beats "Daman and Diu".
const NAMES_LONGEST_FIRST = [...BY_NAME.entries()]
  .filter(([key]) => key.length > 3)
  .sort((a, b) => b[0].length - a[0].length);

/** True when `code` is a state code that exists in the table. */
export function isKnownStateCode(code) {
  return BY_CODE.has(String(code ?? '').trim());
}

/** Canonical state record ({ code, name, aliases }) for a 2-digit code, or null. */
export function getGstStateByCode(code) {
  return BY_CODE.get(String(code ?? '').trim()) || null;
}

/** Canonical state name for a 2-digit code, or '' when unknown. */
export function getGstStateName(code) {
  return getGstStateByCode(code)?.name || '';
}

/**
 * Resolves free text to a 2-digit state code. Order of precedence:
 *   1. a code in brackets, "Tamil Nadu (33)"
 *   2. a bare 2-digit code, "33"
 *   3. a leading code, "33 - Tamil Nadu"
 *   4. a state name or alias, "Tamil Nadu", "TN", "Pondicherry"
 * Returns '' when nothing in the table matches.
 */
export function resolveStateCode(input) {
  if (input === null || input === undefined) return '';
  const text = String(input).trim();
  if (!text) return '';

  const bracket = text.match(/\((\d{2})\)/);
  if (bracket) return isKnownStateCode(bracket[1]) ? bracket[1] : '';

  if (/^\d{2}$/.test(text)) return isKnownStateCode(text) ? text : '';

  const leading = text.match(/^(\d{2})\s*[-–:]\s*\S/);
  if (leading) return isKnownStateCode(leading[1]) ? leading[1] : '';

  const normalized = normalizeName(text);
  if (!normalized) return '';
  const exact = BY_NAME.get(normalized);
  if (exact) return exact.code;

  const padded = ` ${normalized} `;
  for (const [key, state] of NAMES_LONGEST_FIRST) {
    if (padded.includes(` ${key} `)) return state.code;
  }
  return '';
}

/** First two digits of a GSTIN when they are a real state code, else ''. */
export function stateCodeFromGstin(gstin) {
  const g = String(gstin ?? '').trim().toUpperCase();
  if (!/^\d{2}/.test(g)) return '';
  const code = g.slice(0, 2);
  return isKnownStateCode(code) ? code : '';
}

/**
 * Resolves the buyer's state of supply. Order: the place-of-supply text ((NN), bare code, name),
 * then the first two digits of the buyer's GSTIN, then the party's saved state code / name.
 * Returns { code, source } where source is 'place-of-supply' | 'gstin' | 'party-state' | 'unknown'.
 */
export function resolveSupplyState({ placeOfSupply, partyState, partyStateCode, partyGstin } = {}) {
  const fromPos = resolveStateCode(placeOfSupply);
  if (fromPos) return { code: fromPos, source: 'place-of-supply' };
  const fromGstin = stateCodeFromGstin(partyGstin);
  if (fromGstin) return { code: fromGstin, source: 'gstin' };
  const fromParty = resolveStateCode(partyStateCode) || resolveStateCode(partyState);
  if (fromParty) return { code: fromParty, source: 'party-state' };
  return { code: '', source: 'unknown' };
}

/**
 * Resolves the seller (company) state. The company GSTIN's first two digits win, then the saved
 * state code, then the saved state name.
 */
export function resolveCompanyState(company = {}) {
  const fromGstin = stateCodeFromGstin(company?.gstin);
  if (fromGstin) return { code: fromGstin, source: 'gstin' };
  const fromCode = resolveStateCode(company?.stateCode);
  if (fromCode) return { code: fromCode, source: 'state-code' };
  const fromName = resolveStateCode(company?.state) || resolveStateCode(company?.stateName);
  if (fromName) return { code: fromName, source: 'state-name' };
  return { code: '', source: 'unknown' };
}

/**
 * Decides the GST type for a (seller, buyer) pair.
 * Returns { type: 'INTRA' | 'INTER' | 'UNKNOWN', companyStateCode, supplyStateCode, reason }.
 * 'UNKNOWN' is never turned into INTRA: the caller has to ask for the missing state.
 */
export function classifySupply({ company, placeOfSupply, partyState, partyStateCode, partyGstin } = {}) {
  const seller = resolveCompanyState(company);
  const buyer = resolveSupplyState({ placeOfSupply, partyState, partyStateCode, partyGstin });
  if (!seller.code) {
    return { type: 'UNKNOWN', companyStateCode: '', supplyStateCode: buyer.code, reason: 'COMPANY_STATE_UNKNOWN' };
  }
  if (!buyer.code) {
    return { type: 'UNKNOWN', companyStateCode: seller.code, supplyStateCode: '', reason: 'SUPPLY_STATE_UNKNOWN' };
  }
  return {
    type: seller.code === buyer.code ? 'INTRA' : 'INTER',
    companyStateCode: seller.code,
    supplyStateCode: buyer.code,
    reason: 'OK',
  };
}

/** User-facing message for an UNKNOWN classification, or '' when the supply type is known. */
export function describeUnknownSupply(classification) {
  if (!classification || classification.type !== 'UNKNOWN') return '';
  if (classification.reason === 'COMPANY_STATE_UNKNOWN') {
    return 'Your company state is not set. Add your GSTIN or state in Company Profile so GST can be split correctly.';
  }
  return "State of supply is missing or not recognised. Select the buyer's state so the correct GST (CGST + SGST or IGST) is applied.";
}
