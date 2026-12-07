/**
 * The report page now on screen. Reports with their own Print / PDF button call printPageReport(), which prints the
 * complete report through the page's report actions (one engine, one set of print settings, shared-report rules).
 */
import { printReport } from '../../../documents/documentService';
import { extractDocumentFromDom, reportFileBase } from './reportDocument';

let current = null;

/** Called by ReportActionsProvider; returns the function that unregisters it. */
export function registerPageReport(actions) {
  current = actions;
  return () => {
    if (current === actions) current = null;
  };
}

export async function printPageReport(title = 'Report', root = null) {
  if (current) return current.print();
  // Outside a report page: the tables of the visible page.
  const body = extractDocumentFromDom(root || document.querySelector('main') || document.body);
  try {
    await printReport({ title, filters: [], generatedAt: new Date(), fileBase: reportFileBase(title), ...body });
  } catch (err) {
    window.alert(`The report could not be printed: ${err?.message || 'unknown error'}`);
  }
  return undefined;
}
