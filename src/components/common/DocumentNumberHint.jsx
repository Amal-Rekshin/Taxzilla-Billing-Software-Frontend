import { useEffect, useState } from 'react';
import { DOCUMENT_NUMBER_ASSIGNED_EVENT } from '../../utils/salesStorage';

const HINT =
  'Preview of the next number. The final number is assigned when you save; if another document is saved with this number first, the next free number is used. Type over it to use your own number.';

/** Small "Auto" marker next to a new document's number while it is the server preview. */
export default function DocumentNumberHint({ auto }) {
  if (!auto) return null;
  return (
    <span
      title={HINT}
      aria-label="Number is an automatic preview"
      className="ml-1.5 inline-flex shrink-0 items-center rounded border border-sky-200 bg-sky-50 px-1 py-px text-[9px] font-bold uppercase tracking-wide text-sky-700"
    >
      Auto
    </span>
  );
}

/**
 * App-wide notice shown when a saved document received a different number than the one previewed
 * (someone else saved the previewed number first). Mounted once in the app shell.
 */
export function DocumentNumberNotice() {
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    let timer = null;
    const onAssigned = (e) => {
      const d = e.detail || {};
      setNotice(d);
      clearTimeout(timer);
      timer = setTimeout(() => setNotice(null), 8000);
    };
    window.addEventListener(DOCUMENT_NUMBER_ASSIGNED_EVENT, onAssigned);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(DOCUMENT_NUMBER_ASSIGNED_EVENT, onAssigned);
    };
  }, []);

  if (!notice) return null;
  return (
    <div
      role="status"
      className="fixed bottom-4 right-4 z-[1100] max-w-sm rounded-lg border border-sky-200 bg-white px-4 py-3 text-xs text-slate-700 shadow-xl"
    >
      <div className="flex items-start justify-between gap-3">
        <p>
          <span className="font-bold text-slate-900">{notice.label} saved as {notice.assignedNumber}.</span>{' '}
          The number shown before saving ({notice.requestedNumber}) was a preview; the next free number in this
          firm was assigned when it was saved.
        </p>
        <button
          type="button"
          onClick={() => setNotice(null)}
          aria-label="Dismiss"
          className="text-slate-400 hover:text-slate-700"
        >
          ×
        </button>
      </div>
    </div>
  );
}
