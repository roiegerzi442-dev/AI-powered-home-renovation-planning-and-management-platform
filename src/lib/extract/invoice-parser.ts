import { DEFAULT_VAT_RATE } from "../money";
import type { Quote } from "../schemas";
import { amountsInLine, parseQuoteDocument, type ParsedDocument } from "./quote-parser";

/**
 * Deterministic (non-AI) invoice parser: builds on the quote parser and adds invoice header facts and cross-checks.
 * Everything returned is a CANDIDATE; the user reviews and confirms before it touches any financial record.
 */
export type ParsedInvoice = ParsedDocument & {
  invoiceNumber: string | null; invoiceDate: string | null; vendor: string | null;
  subtotalAgorot: number | null; vatAmountAgorot: number | null;
};

const clean = (s: string) => s.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/[״“”]/g, '"').replace(/\s+/g, " ").trim();
const iso = (d: string, m: string, y: string) => `${y.length === 2 ? `20${y}` : y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;

export function parseInvoiceDocument(raw: string, rate = DEFAULT_VAT_RATE): ParsedInvoice {
  const lines = raw.split(/\r?\n/).map(clean).filter(Boolean);
  // Header/identity lines (invoice no., dates, tax IDs, phones) carry numbers that are not prices.
  const HEADER = /(חשבונית|מס['"]?\s*חשבונית|תאריך|date|ח\.?פ|עוסק|ע\.?מ\b|טל(?:פון)?[.:]?|פקס|ת\.?ד|כתובת|\d{1,2}[./-]\d{1,2}[./-]\d{2,4})/i;
  const base = parseQuoteDocument(lines.filter((l) => !HEADER.test(l)).join("\n"), rate);
  let invoiceNumber: string | null = null, invoiceDate: string | null = null, vendor: string | null = null;
  let subtotal: number | null = null, vatAmount: number | null = null;

  for (const line of lines) {
    if (!invoiceNumber) {
      const n = line.match(/(?:חשבונית(?:\s*מס)?(?:\s*\/?\s*קבלה)?|מס['"]?\s*חשבונית|מספר\s*חשבונית)\D{0,12}(\d{3,})/);
      if (n) invoiceNumber = n[1];
    }
    if (!invoiceDate && /תאריך|date/i.test(line)) {
      const d = line.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
      if (d) invoiceDate = iso(d[1], d[2], d[3]);
    }
    if (!vendor && /בע"?מ|עוסק|ח\.?פ|ע\.?מ/.test(line) && /[\u05d0-\u05ea]{2,}/.test(line)) vendor = line.replace(/(עוסק\s*(מורשה|פטור)?|ח\.?פ\.?|ע\.?מ\.?)\s*:?\s*\d*/g, "").replace(/\d{5,}/g, "").trim() || null;
    const a = amountsInLine(line);
    if (a.length) {
      if (/(סה"?כ|סך\s*הכל)?\s*(לפני|ללא|before)\s*מע"?מ/.test(line)) subtotal = a[a.length - 1];
      else if (/^מע"?מ(?=[\s:\-\d]|$)/.test(line) && !/כולל|לא|ללא/.test(line)) vatAmount = a[a.length - 1];
    }
  }
  if (!vendor) { const first = lines.slice(0, 4).find((l) => /[\u05d0-\u05ea]{3,}/.test(l) && !/חשבונית|תאריך|קבלה|מקור/.test(l)); vendor = first ?? null; }
  if (!invoiceDate) { const d = clean(raw).match(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/); if (d) invoiceDate = iso(d[1], d[2], d[3]); }

  const warnings = [...base.warnings];
  const itemsSum = base.items.reduce((s, i) => s + i.totalAgorot, 0);
  const close = (x: number, y: number) => Math.abs(x - y) <= Math.max(100, y * 0.01);
  let vat = base.vat;
  // Header cross-checks: subtotal + VAT should equal the stated total; the VAT amount reveals the VAT basis of the line amounts.
  if (subtotal !== null && vatAmount !== null && base.statedTotalAgorot !== null && !close(subtotal + vatAmount, base.statedTotalAgorot))
    warnings.push('סכום "לפני מע"מ" ועוד המע"מ אינו תואם לסה"כ שצוין — יש לבדוק את המסמך.');
  if (subtotal !== null && itemsSum > 0) {
    if (close(itemsSum, subtotal)) { if (vat === "unspecified") vat = "excluded"; }
    else if (base.statedTotalAgorot !== null && close(itemsSum, base.statedTotalAgorot) && vat === "unspecified") vat = "included";
  }
  if (!invoiceNumber) warnings.push("לא זוהה מספר חשבונית — יש לוודא שהמסמך הוא חשבונית מס.");
  return { ...base, vat, warnings, invoiceNumber, invoiceDate, vendor, subtotalAgorot: subtotal, vatAmountAgorot: vatAmount };
}

const tokens = (s: string) => new Set(clean(s).replace(/[^\u05d0-\u05eaA-Za-z0-9\s]/g, " ").split(" ").filter((t) => t.length > 1));
const jaccard = (a: Set<string>, b: Set<string>) => { const i = [...a].filter((x) => b.has(x)).length; return i / (a.size + b.size - i || 1); };

/** Links parsed invoice lines to contract items: by BOQ key when the contract has it, else by description similarity (>=0.5). */
export function matchInvoiceToQuote(items: ParsedDocument["items"], quote: Pick<Quote, "items">) {
  return items.map((it) => {
    const byKey = it.boqKey ? quote.items.find((q) => q.boqKey === it.boqKey) : undefined;
    if (byKey) return { ...it, boqKey: byKey.boqKey, matchedBy: "key" as const };
    const t = tokens(it.description);
    let best: { key: string | null; score: number } = { key: null, score: 0 };
    for (const q of quote.items) { const s = jaccard(t, tokens(q.description)); if (q.boqKey && s > best.score) best = { key: q.boqKey, score: s }; }
    return best.score >= 0.5 ? { ...it, boqKey: best.key, matchedBy: "text" as const } : { ...it, boqKey: null, matchedBy: null };
  });
}

/** Warns when the invoice's vendor shares no words with the contractor of the contract being reconciled. */
export function vendorMismatchWarning(vendor: string | null, contractor: string): string | null {
  if (!vendor) return null;
  const a = tokens(vendor), b = tokens(contractor);
  return jaccard(a, b) === 0 ? `שם הספק בחשבונית ("${vendor}") שונה מהקבלן בחוזה ("${contractor}") — יש לוודא שהחשבונית שייכת לפרויקט.` : null;
}
