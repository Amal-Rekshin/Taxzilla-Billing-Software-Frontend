/**
 * supplyCheck.js
 * Checks, for a document being created, that the supply state is known so GST can be split
 * correctly. Used by the create forms to show a warning and to block saving.
 */

import { businessProfileService } from './businessProfile';
import partiesStorage from './partiesStorage';
import { classifySupply, describeUnknownSupply, resolveStateCode, getGstStateName } from './gstStates';

const NO_PARTY_NAMES = new Set(['', 'customer', 'cash sale', 'cash', 'vendor', 'supplier']);
const BLANK_STATE_LABELS = new Set(['', 'select', 'state', '-']);

export function isNamedParty(name) {
  return !NO_PARTY_NAMES.has(String(name ?? '').trim().toLowerCase());
}

function findParty({ partyId, partyName }) {
  let parties = [];
  try {
    parties = partiesStorage.getParties() || [];
  } catch {
    parties = [];
  }
  if (partyId) {
    const byId = parties.find((p) => p && String(p.id) === String(partyId));
    if (byId) return byId;
  }
  const wanted = String(partyName ?? '').trim().toLowerCase();
  if (!wanted) return null;
  return parties.find((p) => p && p.name && p.name.trim().toLowerCase() === wanted) || null;
}

/**
 * Evaluates the supply for the form's current state.
 * Returns { ok, type, message, companyStateCode, supplyStateCode } where `type` is
 * 'INTRA' | 'INTER' | 'UNKNOWN'. `ok` is false exactly when saving must be blocked.
 *
 * A sale with no named party (a cash sale) and no state chosen is supplied in the seller's own
 * state, which is the GST place-of-supply rule for an unregistered consumer.
 */
export function evaluateSupply({ stateOfSupply, partyName, partyId, company } = {}) {
  const seller = company || businessProfileService.getProfile();
  const rawState = String(stateOfSupply ?? '').trim();
  const chosen = BLANK_STATE_LABELS.has(rawState.toLowerCase()) ? '' : rawState;
  const named = isNamedParty(partyName) || Boolean(partyId);
  const party = named ? findParty({ partyId, partyName }) : null;

  if (chosen && !resolveStateCode(chosen)) {
    return {
      ok: false,
      type: 'UNKNOWN',
      message: `State of supply "${chosen}" is not a recognised GST state. Select a state from the list.`,
      companyStateCode: '',
      supplyStateCode: '',
    };
  }

  const result = classifySupply({
    company: seller,
    placeOfSupply: chosen,
    partyState: party?.state,
    partyStateCode: party?.stateCode,
    partyGstin: party?.gstin,
  });

  if (result.type === 'UNKNOWN' && result.reason === 'SUPPLY_STATE_UNKNOWN' && !named) {
    // Cash sale, no state chosen: supplied in the seller's own state.
    return { ok: true, type: 'INTRA', message: '', companyStateCode: result.companyStateCode, supplyStateCode: result.companyStateCode };
  }

  return {
    ok: result.type !== 'UNKNOWN',
    type: result.type,
    message: describeUnknownSupply(result),
    companyStateCode: result.companyStateCode,
    supplyStateCode: result.supplyStateCode,
  };
}

/** State name to preselect for a party: its saved state, else the state its GSTIN points to. */
export function defaultStateForParty(party) {
  if (!party) return '';
  const fromState = resolveStateCode(party.state) || resolveStateCode(party.stateCode);
  if (fromState) return getGstStateName(fromState);
  const fromGstin = resolveStateCode(String(party.gstin || '').slice(0, 2));
  return fromGstin ? getGstStateName(fromGstin) : '';
}
