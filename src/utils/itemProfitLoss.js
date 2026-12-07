import { isDateInRange } from './dateUtils';

const parse = (d) => {
  const m = String(d || '').match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  const iso = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return iso ? new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])) : null;
};

/**
 * Profit and loss per item for a period.
 * Sales, purchases and returns are the line totals (with tax); tax payable / receivable take the tax back out. Stock is
 * valued at the item's purchase price: closing = today's stock with later movements undone, opening = closing with the
 * period's movements undone. Manufacturing and consumption costs are not stored per item, so they stay 0.
 */
export function buildItemProfitLoss(products, movements, fromDate, toDate) {
  const rows = new Map();
  const byName = new Map();
  const blank = (id, itemName) => ({
    id, itemName, sale: 0, saleReturn: 0, purchase: 0, purchaseReturn: 0, openingStock: 0, closingStock: 0,
    taxReceivable: 0, taxPayable: 0, mfgCost: 0, consumptionCost: 0, netProfitLoss: 0,
    unitCost: 0, stockNow: 0, netAfter: 0, netIn: 0,
  });
  (products || []).forEach((p) => {
    if (!p?.name) return;
    const row = blank(p.id, p.name);
    row.unitCost = Number(p.purchasePrice || 0);
    row.stockNow = Number(p.currentStock ?? p.qty ?? 0) || 0;
    rows.set(String(p.id), row);
    byName.set(p.name.trim().toLowerCase(), row);
  });

  const end = parse(toDate);
  (movements || []).forEach((m) => {
    if (!m.itemName && !m.itemId) return;
    const nameKey = m.itemName.toLowerCase();
    let row = (m.itemId && rows.get(m.itemId)) || byName.get(nameKey);
    if (!row) {
      row = blank(m.itemId || `name-${nameKey}`, m.itemName);
      rows.set(String(row.id), row);
      byName.set(nameKey, row);
    }
    const signedQty = m.direction === 'in' ? m.qty : -m.qty;
    const day = parse(m.date);
    if (end && day && day > end) row.netAfter += signedQty;
    if (fromDate && toDate && !isDateInRange(m.date, fromDate, toDate)) return;
    row.netIn += signedQty;
    if (m.type === 'Sale') { row.sale += m.amount; row.taxPayable += m.tax; }
    if (m.type === 'Sale Return') { row.saleReturn += m.amount; row.taxPayable -= m.tax; }
    if (m.type === 'Purchase') { row.purchase += m.amount; row.taxReceivable += m.tax; }
    if (m.type === 'Purchase Return') { row.purchaseReturn += m.amount; row.taxReceivable -= m.tax; }
  });

  const money = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
  return Array.from(rows.values()).map(({ unitCost, stockNow, netAfter, netIn, ...r }) => {
    const closingQty = Math.max(0, stockNow - netAfter);
    const openingQty = Math.max(0, closingQty - netIn);
    const closingStock = money(closingQty * unitCost);
    const openingStock = money(openingQty * unitCost);
    return {
      ...r,
      openingStock,
      closingStock,
      netProfitLoss: money(
        r.sale - r.saleReturn - r.taxPayable - (r.purchase - r.purchaseReturn - r.taxReceivable) + closingStock - openingStock
      ),
    };
  });
}
