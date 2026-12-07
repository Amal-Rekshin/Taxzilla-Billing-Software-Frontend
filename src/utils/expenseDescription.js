/**
 * Human-readable expense descriptions. Expense records keep their form as JSON in the backend `notes` column, so a
 * raw description/notes value may be that JSON; it must never be shown to the user.
 */

/** Plain text only: '' for saved-form JSON that older records may carry in description / notes. */
export const plainText = (v) => {
  const t = typeof v === 'string' ? v.trim() : '';
  return t && !t.startsWith('{') && !t.startsWith('[') ? t : '';
};

/**
 * A readable description of an expense for the statement: what the user typed, else the items it was for
 * (e.g. "EB (1 NOS), Stationery"), else ''.
 */
export function describeExpense(exp = {}) {
  const typed = plainText(exp.description) || plainText(exp.notes);
  if (typed) return typed;
  const items = (Array.isArray(exp.items) && exp.items.length ? exp.items : exp.rows) || [];
  const names = items
    .map((it) => {
      const name = String(it?.item || it?.name || it?.itemName || '').trim();
      if (!name) return '';
      const qty = Number(it?.qty);
      const unit = String(it?.unit || '').trim();
      return qty > 0 && (qty !== 1 || unit) ? `${name} (${qty}${unit ? ` ${unit}` : ''})` : name;
    })
    .filter(Boolean);
  if (!names.length) return '';
  return names.length > 3 ? `${names.slice(0, 3).join(', ')} +${names.length - 3} more` : names.join(', ');
}

/**
 * One readable line for a stored expense description that may be the saved form JSON:
 * "Electricity & Power: EB (1 NOS) · EXP-0001". Plain text is returned as is; `fallback` when nothing is readable.
 * Same wording as the backend's ExpenseNotes.summary.
 */
export function summarizeExpenseText(raw, fallback = '') {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return fallback;
  if (!text.startsWith('{') && !text.startsWith('[')) return text;
  let form = null;
  try {
    form = JSON.parse(text);
  } catch {
    return fallback;
  }
  if (!form || typeof form !== 'object' || Array.isArray(form)) return fallback;
  const category = plainText(form.categoryName);
  const what = describeExpense({ description: form.description, items: form.items });
  let head = category && what && what.toLowerCase() !== category.toLowerCase() ? `${category}: ${what}` : what || category;
  if (!head) head = fallback;
  const no = plainText(form.expenseNo);
  return no && head ? `${head} · ${no}` : head;
}
