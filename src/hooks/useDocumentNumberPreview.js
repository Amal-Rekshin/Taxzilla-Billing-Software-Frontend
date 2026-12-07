import { useEffect, useRef } from 'react';
import { fetchNumberPreview } from '../utils/salesStorage';
import settingsStorage from '../utils/settingsStorage';

const REFRESH_DELAY_MS = 300;

/**
 * Keeps the number of a new document in step with the server's preview for the active firm.
 *
 * While {@code enabled} (a new document whose number the user has not typed over), it asks the server for the
 * next number when the screen opens, when the tab changes, and again whenever documents of the firm change,
 * the numbering settings change, the firm changes or the window regains focus. Nothing is reserved: the
 * server issues the final number on save (it may be later than the preview if someone else saved first).
 *
 * @param {object} p
 * @param {string} p.docType   backend type, e.g. "SALE_INVOICE", "PURCHASE_BILL"
 * @param {boolean} p.enabled  false for edits and for numbers typed by the user
 * @param {number} [p.offset]  0 for the first new tab, 1 for the second, …
 * @param {*} [p.tabKey]       anything identifying the current tab (refetch on change)
 * @param {(n: string) => void} p.onPreview called with the server's number when it arrives
 */
export default function useDocumentNumberPreview({ docType, enabled, offset = 0, tabKey, onPreview }) {
  const callback = useRef(onPreview);
  callback.current = onPreview;

  useEffect(() => {
    if (!enabled || !docType) return undefined;
    let cancelled = false;
    let timer = null;

    const run = () => {
      fetchNumberPreview(docType, offset).then((next) => {
        if (!cancelled && next) callback.current?.(next);
      });
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(run, REFRESH_DELAY_MS);
    };

    run();
    window.addEventListener('taxzilla_sales_data_updated', schedule);
    window.addEventListener('taxzilla_active_firm_changed', schedule);
    window.addEventListener('focus', schedule);
    const unsubscribeSettings = settingsStorage.subscribe(schedule);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener('taxzilla_sales_data_updated', schedule);
      window.removeEventListener('taxzilla_active_firm_changed', schedule);
      window.removeEventListener('focus', schedule);
      unsubscribeSettings?.();
    };
  }, [docType, enabled, offset, tabKey]);
}
