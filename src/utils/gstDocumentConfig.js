/**
 * Columns and colours of the GST Model Documents page. They are the document type's own print settings
 * (Settings → Print), so a change made on that page is what Print, PDF, email and reprint use everywhere.
 */
import { getDefaultColumnsForDocType } from './documentDataService';
import {
  getDocumentOverride,
  resetDocumentOverride,
  resolveEffectivePrintConfig,
  saveDocumentOverride,
  validatePrintConfig,
} from './printConfigurationResolver';

export async function loadDocConfig(docType, businessId = 'default') {
  const config = resolveEffectivePrintConfig(docType, businessId);
  return {
    columns: config.columns || getDefaultColumnsForDocType(docType),
    theme: config.theme,
    paperSize: config.paperSize,
    orientation: config.orientation,
  };
}

/** Saves the given settings for this document type. Throws with a plain message when they are not valid. */
export async function saveDocConfig(docType, config, businessId = 'default') {
  const errors = validatePrintConfig(config);
  if (errors.length) throw new Error(errors.join(' '));
  const { columns, theme, paperSize, orientation } = config;
  const changes = Object.fromEntries(Object.entries({ columns, theme, paperSize, orientation }).filter(([, v]) => v !== undefined));
  await saveDocumentOverride(docType, changes, businessId);
}

/** Back to the firm's general columns and colours. Other settings of the document type are kept. */
export async function resetDocConfig(docType, businessId = 'default') {
  const rest = { ...getDocumentOverride(docType, businessId) };
  ['columns', 'theme', 'orientation', 'paperSize'].forEach((key) => delete rest[key]);
  await resetDocumentOverride(docType, businessId);
  if (Object.keys(rest).length) await saveDocumentOverride(docType, rest, businessId);
  return loadDocConfig(docType, businessId);
}
