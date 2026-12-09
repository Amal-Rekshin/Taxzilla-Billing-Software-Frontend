/** Item 10: pure helpers of the server-computed accounting reports (no figure is computed here). */
export const BASIS_PARTIAL = 'JOURNALS_AND_LOANS_ONLY';

const inr = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (v) => inr.format(Math.abs(Number(v || 0)));
export const num = (v) => Number(v || 0);

/** Groups the party accounts (code 1200 / 2100, key party:...) under one row each; other accounts stay as they are. */
export function groupPartyAccounts(rows, signed = (r) => num(r.balance)) {
  const out = [];
  const groups = new Map();
  for (const r of rows || []) {
    const isParty = String(r.accountKey || '').startsWith('party:') && (r.accountCode === '1200' || r.accountCode === '2100');
    if (!isParty) {
      out.push({ ...r, kind: 'account' });
      continue;
    }
    let g = groups.get(r.accountCode);
    if (!g) {
      g = {
        kind: 'group',
        accountKey: `group:${r.accountCode}`,
        accountCode: r.accountCode,
        accountName: r.accountCode === '1200' ? 'Sundry Debtors' : 'Sundry Creditors',
        accountType: r.accountType,
        value: 0,
        children: [],
      };
      groups.set(r.accountCode, g);
      out.push(g);
    }
    g.value += signed(r);
    g.children.push(r);
  }
  for (const g of groups.values()) g.children.sort((a, b) => String(a.accountName).localeCompare(String(b.accountName)));
  return out;
}

/** One line per row; cells are escaped for CSV. Opens as a spreadsheet in Excel. */
export function downloadCsv(filename, rows) {
  const text = rows
    .map((row) => row.map((cell) => {
      const str = String(cell ?? '');
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    }).join(','))
    .join('\n');
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
