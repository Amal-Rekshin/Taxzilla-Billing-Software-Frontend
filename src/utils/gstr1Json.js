/**
 * GSTR-1 JSON built from the firm's own sale invoices and sale returns (the rows shown on screen).
 * Amounts come from documentTax: the values the server stored. Nothing is invented: a firm without a GSTIN gets no file.
 */
import { resolveStateCode } from './gstStates';
import { documentTax, taxByRate } from './documentTax';

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
const validGstin = (v) => /^\d{2}[A-Z0-9]{13}$/i.test(String(v || '').trim());
// Interstate B2C invoices above this value are listed one by one (B2CL) instead of being summed (B2CS).
const B2CL_LIMIT = 100000;

function portalDate(doc) {
  const iso = String(doc.rawDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}-${iso[2]}-${iso[1]}`;
  const dmy = String(doc.date || '').match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  return dmy ? `${dmy[1].padStart(2, '0')}-${dmy[2].padStart(2, '0')}-${dmy[3]}` : '';
}

const itemsOf = (doc) =>
  taxByRate(doc).map((g, i) => ({
    num: i + 1,
    itm_det: { rt: g.rate, txval: round2(g.taxable), iamt: round2(g.igst), camt: round2(g.cgst), samt: round2(g.sgst), csamt: round2(g.cess) },
  }));

const pushTo = (map, key, value) => {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
};

function docRange(num, type, docs) {
  const numbers = docs.map((d) => String(d.invoiceNo || d.docNo || '')).filter(Boolean).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const cancelled = docs.filter((d) => /^cancel/i.test(String(d.status || ''))).length;
  return { doc_num: num, doc_typ: type, from: numbers[0], to: numbers[numbers.length - 1], totnum: docs.length, canc: cancelled, net_issue: docs.length - cancelled };
}

/**
 * @param {{gstin:string, period:string, invoices:Array, returns:Array, gstinOf:(doc)=>string}} input  period = MMYYYY
 */
export function buildGstr1Json({ gstin, period, invoices = [], returns = [], gstinOf = () => '' }) {
  const seller = String(gstin || '').trim().toUpperCase();
  if (!validGstin(seller)) throw new Error('Add your firm\'s GSTIN in Business Settings before downloading the GSTR-1 JSON.');
  const homeState = seller.slice(0, 2);
  const live = (d) => !/^cancel/i.test(String(d.status || ''));
  const posOf = (doc, partyGstin) => resolveStateCode(doc.placeOfSupplyStateCode) || (validGstin(partyGstin) ? partyGstin.slice(0, 2) : homeState);

  const b2b = new Map();
  const b2cl = new Map();
  const b2cs = new Map();
  const exp = new Map();
  const cdnr = new Map();

  const addB2cs = (doc, pos, sign) => {
    const inter = documentTax(doc).igst > 0 || pos !== homeState;
    taxByRate(doc).forEach((g) => {
      const key = `${pos}|${g.rate}|${inter}`;
      const e = b2cs.get(key) || { sply_ty: inter ? 'INTER' : 'INTRA', pos, typ: 'OE', rt: g.rate, txval: 0, iamt: 0, camt: 0, samt: 0, csamt: 0 };
      e.txval = round2(e.txval + sign * g.taxable);
      e.iamt = round2(e.iamt + sign * g.igst);
      e.camt = round2(e.camt + sign * g.cgst);
      e.samt = round2(e.samt + sign * g.sgst);
      e.csamt = round2(e.csamt + sign * g.cess);
      b2cs.set(key, e);
    });
  };

  invoices.filter(live).forEach((doc) => {
    const buyer = String(gstinOf(doc) || '').trim().toUpperCase();
    const pos = posOf(doc, buyer);
    const t = documentTax(doc);
    const base = { inum: String(doc.invoiceNo || doc.docNo || ''), idt: portalDate(doc), val: round2(t.total) };
    if (doc.supplyType === 'EXPORT') {
      const itms = taxByRate(doc).map((g) => ({ txval: round2(g.taxable), rt: g.rate, iamt: round2(g.igst), csamt: round2(g.cess) }));
      pushTo(exp, t.igst > 0 ? 'WPAY' : 'WOPAY', { ...base, itms });
    } else if (validGstin(buyer)) {
      const invTyp = doc.supplyType === 'SEZ' ? (t.igst > 0 ? 'SEWP' : 'SEWOP') : doc.supplyType === 'DEEMED_EXPORT' ? 'DE' : 'R';
      pushTo(b2b, buyer, { ...base, pos, rchrg: 'N', inv_typ: invTyp, itms: itemsOf(doc) });
    } else if (t.igst > 0 && t.total > B2CL_LIMIT) {
      const itms = itemsOf(doc).map(({ num, itm_det: d }) => ({ num, itm_det: { rt: d.rt, txval: d.txval, iamt: d.iamt, csamt: d.csamt } }));
      pushTo(b2cl, pos, { ...base, itms });
    } else {
      addB2cs(doc, pos, 1);
    }
  });

  returns.filter(live).forEach((doc) => {
    const buyer = String(gstinOf(doc) || '').trim().toUpperCase();
    const pos = posOf(doc, buyer);
    if (validGstin(buyer)) {
      pushTo(cdnr, buyer, {
        ntty: 'C', nt_num: String(doc.docNo || doc.invoiceNo || ''), nt_dt: portalDate(doc), val: round2(documentTax(doc).total),
        pos, rchrg: 'N', inv_typ: 'R', itms: itemsOf(doc),
      });
    } else {
      addB2cs(doc, pos, -1); // a return by an unregistered buyer lowers that month's B2C total
    }
  });

  const payload = { gstin: seller, fp: period, version: 'GSTR1_3.0.4', hash: 'hash' };
  if (b2b.size) payload.b2b = Array.from(b2b, ([ctin, inv]) => ({ ctin, inv }));
  if (b2cl.size) payload.b2cl = Array.from(b2cl, ([pos, inv]) => ({ pos, inv }));
  if (exp.size) payload.exp = Array.from(exp, ([exp_typ, inv]) => ({ exp_typ, inv }));
  if (b2cs.size) payload.b2cs = Array.from(b2cs.values());
  if (cdnr.size) payload.cdnr = Array.from(cdnr, ([ctin, nt]) => ({ ctin, nt }));
  const issued = [];
  if (invoices.length) issued.push(docRange(1, 'Invoices for outward supply', invoices));
  if (returns.length) issued.push(docRange(5, 'Credit Note', returns));
  if (issued.length) payload.doc_issue = { doc_det: issued.map(({ doc_num, doc_typ, ...r }) => ({ doc_num, doc_typ, docs: [{ num: 1, ...r }] })) };
  return payload;
}
